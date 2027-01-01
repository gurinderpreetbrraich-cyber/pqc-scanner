package httpapi

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"slices"
	"sort"
	"strings"
	"time"

	"github.com/gurinderpreet/pqc-scanner/internal/scan"
)

type task struct {
	Finding  int    `json:"finding"`
	Category string `json:"category"`
	Severity string `json:"severity"`
}
type assignment struct {
	Finding int    `json:"finding"`
	Phase   string `json:"phase"`
	Owner   string `json:"owner"`
}
type step struct {
	assignment
	Action string `json:"action"`
}
type migration struct {
	Source string `json:"source"`
	Steps  []step `json:"steps"`
}
type Planner func(context.Context, []task) ([]assignment, error)

var phases = []string{"Now", "Next", "Later"}
var owners = []string{"Platform", "Security", "PKI", "Application"}

func category(title string) string {
	switch {
	case strings.Contains(title, "certificate") || strings.Contains(title, "Certificate") || strings.Contains(title, "OCSP"):
		return "certificate lifecycle"
	case strings.Contains(title, "Legacy TLS"):
		return "legacy protocols"
	case strings.Contains(title, "TLS 1.3"):
		return "protocol upgrade"
	case strings.Contains(title, "X25519MLKEM"):
		return "hybrid not observed"
	case strings.Contains(title, "Hybrid key exchange observed"):
		return "verify origin separately"
	case strings.Contains(title, "cipher"):
		return "cipher policy"
	default:
		return "review"
	}
}
func (s *Server) plan(w http.ResponseWriter, r *http.Request) {
	var req struct {
		AI *bool `json:"ai"`
	}
	if !decodeBody(w, r, &req) {
		return
	}
	if req.AI == nil {
		writeError(w, 400, "Choose a planning mode.")
		return
	}
	ctx := r.Context()
	if *req.AI && s.Billing && !member(ctx).AI {
		writeError(w, 403, "AI planning is not included in this workspace plan.")
		return
	}
	rec, ok, err := s.Store.Get(ctx, r.PathValue("scanId"))
	if err != nil {
		writeError(w, 503, "Report unavailable.")
		return
	}
	if !ok {
		writeError(w, 404, "Report not found.")
		return
	}
	if rec.Status != StatusComplete || rec.Report == nil {
		writeError(w, 400, "A completed report is required.")
		return
	}
	if *req.AI && s.Planner != nil && rec.Report.Comparable() && slices.ContainsFunc(rec.Report.Findings, func(f scan.Finding) bool { return f.Action != "" }) {
		var allowed bool
		if quota, ok := s.Store.(interface {
			ReservePlan(context.Context, string) (bool, error)
		}); ok {
			allowed, err = quota.ReservePlan(ctx, Workspace(ctx))
			if err != nil {
				writeError(w, 503, "Usage check unavailable. Use the standard plan.")
				return
			}
		} else {
			allowed = s.allow("plan:" + Workspace(ctx))
		}
		if !allowed {
			writeError(w, 429, "Planning limit reached. Use the standard plan.")
			return
		}
	}
	writeJSON(w, 200, s.buildPlan(ctx, rec.Report, *req.AI))
}

// Keep the original finding numbers even when a prerequisite moves earlier.
func templateSteps(rep *scan.Report, tasks []task) []step {
	needsHybrid := slices.ContainsFunc(tasks, func(t task) bool {
		return t.Category == "hybrid not observed"
	})
	steps := make([]step, 0, len(tasks)+1)
	for _, t := range tasks {
		f := rep.Findings[t.Finding-1]
		a := assignment{t.Finding, "Next", "Platform"}
		switch t.Category {
		case "certificate lifecycle":
			a.Owner = "PKI"
		case "cipher policy", "review":
			a.Owner = "Security"
		}
		switch {
		case t.Severity == "critical", t.Severity == "warning":
			a.Phase = "Now"
		case needsHybrid && f.Title == "TLS 1.3 not negotiated":
			a.Phase = "Now"
		case t.Severity == "info", t.Severity == "good":
			a.Phase = "Later"
		}
		steps = append(steps, step{a, f.Action})
	}
	// The final stable phase sort preserves this ordering within each phase.
	priority := func(s step) int {
		f := rep.Findings[s.Finding-1]
		switch {
		case f.Severity == "critical":
			return 0
		case needsHybrid && f.Title == "TLS 1.3 not negotiated":
			return 1
		default:
			return 2
		}
	}
	sort.SliceStable(steps, func(i, j int) bool { return priority(steps[i]) < priority(steps[j]) })
	return steps
}

func (s *Server) buildPlan(ctx context.Context, rep *scan.Report, ai bool) migration {
	if !rep.Comparable() {
		return migration{"inconclusive", []step{{assignment{0, "Now", "Platform"}, "Check connectivity and certificate validity, then repeat the measurement before planning changes."}}}
	}
	tasks := []task{}
	for i, f := range rep.Findings {
		if strings.TrimSpace(f.Action) != "" {
			tasks = append(tasks, task{i + 1, category(f.Title), f.Severity})
		}
	}
	if len(tasks) == 0 {
		return migration{"template", []step{{assignment{0, "Verify", "Security"}, "No changes are listed in this report. Review the measurement scope and record any untested endpoints."}}}
	}
	steps := templateSteps(rep, tasks)
	source := "template"
	if ai {
		source = "fallback"
		if s.Planner != nil {
			ctx, cancel := context.WithTimeout(ctx, 12*time.Second)
			defer cancel()
			if result, err := s.Planner(ctx, tasks); err == nil && validSchedule(tasks, result) {
				source = "ai"
				for i, a := range result {
					steps[i] = step{a, rep.Findings[a.Finding-1].Action}
				}
			} else {
				reason := "invalid_schedule"
				if ctx.Err() != nil {
					reason = "cancelled_or_timed_out"
				} else if err != nil {
					reason = "provider_error"
				}
				slog.WarnContext(ctx, "planner fallback", "reason", reason)
			}
		}
	}
	sort.SliceStable(steps, func(i, j int) bool {
		return slices.Index(phases, steps[i].Phase) < slices.Index(phases, steps[j].Phase)
	})
	steps = append(steps, step{assignment{0, "Verify", "Security"}, "Repeat the scan on the same endpoint. Compare each finding with the original evidence and record unresolved items and untested connections."})
	return migration{source, steps}
}

func validSchedule(tasks []task, items []assignment) bool {
	if len(items) != len(tasks) {
		return false
	}
	pending := map[int]string{}
	for _, t := range tasks {
		pending[t.Finding] = t.Severity
	}
	for _, a := range items {
		sev, ok := pending[a.Finding]
		if !ok || !slices.Contains(phases, a.Phase) || !slices.Contains(owners, a.Owner) || (sev == "critical" && a.Phase != "Now") {
			return false
		}
		delete(pending, a.Finding)
	}
	return true
}

func OpenAIPlanner(key, model string) Planner {
	return plannerClient(&http.Client{CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}, key, model)
}
func plannerClient(client *http.Client, key, model string) Planner {
	return func(ctx context.Context, tasks []task) ([]assignment, error) {
		input, err := json.Marshal(tasks)
		if err != nil {
			return nil, err
		}
		schema := map[string]any{"type": "object", "additionalProperties": false, "required": []string{"steps"}, "properties": map[string]any{
			"steps": map[string]any{"type": "array", "items": map[string]any{"type": "object", "additionalProperties": false, "required": []string{"finding", "phase", "owner"}, "properties": map[string]any{
				"finding": map[string]string{"type": "integer"}, "owner": map[string]any{"type": "string", "enum": owners}, "phase": map[string]any{"type": "string", "enum": phases},
			}}}}}
		body, err := json.Marshal(map[string]any{"model": model, "store": false, "max_completion_tokens": 2048, "messages": []map[string]string{
			{"role": "system", "content": "Order the supplied TLS migration tasks by urgency and dependencies. Assign an owner and a phase to each finding exactly once. Critical work must be Now. Prefer protocol prerequisites before dependent changes."},
			{"role": "user", "content": string(input)}},
			"response_format": map[string]any{"type": "json_schema", "json_schema": map[string]any{"name": "migration_schedule", "strict": true, "schema": schema}}})
		if err != nil {
			return nil, err
		}
		req, err := http.NewRequestWithContext(ctx, "POST", "https://api.openai.com/v1/chat/completions", bytes.NewReader(body))
		if err != nil {
			return nil, err
		}
		req.Header.Set("Authorization", "Bearer "+key)
		req.Header.Set("Content-Type", "application/json")
		res, err := client.Do(req)
		if err != nil {
			return nil, err
		}
		defer res.Body.Close()
		var data struct {
			Choices []struct {
				Reason  string `json:"finish_reason"`
				Message struct {
					Content string `json:"content"`
				} `json:"message"`
			} `json:"choices"`
		}
		invalid := errors.New("planner response unavailable")
		if res.StatusCode != 200 {
			slog.WarnContext(ctx, "planner upstream error", "status", res.StatusCode)
			return nil, invalid
		}
		raw, err := io.ReadAll(io.LimitReader(res.Body, 65537))
		if err != nil || len(raw) > 65536 || json.Unmarshal(raw, &data) != nil || len(data.Choices) != 1 || data.Choices[0].Reason != "stop" {
			return nil, invalid
		}
		var result struct {
			Steps []assignment `json:"steps"`
		}
		d := json.NewDecoder(strings.NewReader(data.Choices[0].Message.Content))
		d.DisallowUnknownFields()
		if d.Decode(&result) != nil || d.Decode(new(any)) != io.EOF {
			return nil, invalid
		}
		return result.Steps, nil
	}
}
