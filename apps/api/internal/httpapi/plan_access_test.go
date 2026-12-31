package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gurinderpreet/pqc-scanner/internal/scan"
)

type planBudgetStore struct {
	*MemoryStore
	reservations []string
	outcome      string
}

func (s *planBudgetStore) ReservePlan(ctx context.Context, scope string) (bool, error) {
	s.reservations = append(s.reservations, scope)
	if s.outcome == "offline" {
		return false, errors.New("quota unavailable")
	}
	return s.outcome != "full", nil
}

func TestPlanAccessAndProviderBudget(t *testing.T) {
	const personal = "user_a"
	const team = "team:org_a"
	for _, tc := range []struct {
		name, role, feature, mode   string
		status, reservations, calls int
		source                      string
	}{
		{"personal Pro", "owner", "u:ai_planning", "", 200, 1, 1, "ai"},
		{"personal revoked", "owner", "o:ai_planning", "", 403, 0, 0, ""},
		{"admin", "admin", "o:ai_planning", "", 200, 1, 1, "ai"},
		{"analyst", "analyst", "ou:ai_planning", "", 200, 1, 1, "ai"},
		{"demoted member", "member", "o:ai_planning", "", 403, 0, 0, ""},
		{"viewer", "viewer", "o:ai_planning", "", 403, 0, 0, ""},
		{"personal feature only", "admin", "u:ai_planning", "", 403, 0, 0, ""},
		{"removed membership", "owner", "u:ai_planning", "stale", 403, 0, 0, ""},
		{"other workspace report", "admin", "o:ai_planning", "foreign", 404, 0, 0, ""},
		{"limit exhausted", "admin", "o:ai_planning", "full", 429, 1, 0, ""},
		{"quota unavailable", "admin", "o:ai_planning", "offline", 503, 1, 0, ""},
		{"provider failure", "admin", "o:ai_planning", "failure", 200, 1, 1, "fallback"},
		{"local mode", "owner", "", "local", 200, 0, 0, "template"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			scope, org := team, "org_a"
			if tc.role == "owner" {
				scope, org = personal, ""
			}
			id := (sessionClaims{Features: tc.feature}).identity(scope, org, tc.role)
			id.Actor = personal
			store := &planBudgetStore{MemoryStore: NewMemoryStore(), outcome: tc.mode}
			reportScope := scope
			if tc.mode == "foreign" {
				reportScope = personal
			}
			rec := &Record{ID: "report", Status: StatusComplete, Report: &scan.Report{AssessmentVersion: 1, Findings: []scan.Finding{{Title: "Certificate expired", Severity: "critical", Action: "Renew"}}}}
			if err := store.Create(context.WithValue(t.Context(), workspaceKey{}, reportScope), rec); err != nil {
				t.Fatal(err)
			}
			srv := New(store, nil)
			srv.Billing = true
			srv.Verify = func(string) (Identity, error) { return id, nil }
			calls := 0
			srv.Planner = func(ctx context.Context, tasks []task) ([]assignment, error) {
				calls++
				if len(store.reservations) != 1 {
					t.Fatal("dispatch before reservation")
				}
				if d, ok := ctx.Deadline(); !ok || time.Until(d) > 12*time.Second {
					t.Fatal("missing provider time limit")
				}
				if tc.mode == "failure" {
					return nil, errors.New("provider unavailable")
				}
				return []assignment{{1, "Now", "PKI"}}, nil
			}
			body := `{"ai":true}`
			if tc.mode == "local" {
				body = `{"ai":false}`
			}
			req := httptest.NewRequest("POST", "/v1/workspace/scans/report/plan", strings.NewReader(body))
			req.Header.Set("Content-Type", "application/json")
			req.Header.Set("Authorization", "Bearer fixture")
			if tc.mode == "stale" {
				org = "org_a"
			}
			req.Header.Set("X-Workspace", org)
			w := httptest.NewRecorder()
			srv.Handler().ServeHTTP(w, req)
			if w.Code != tc.status || len(store.reservations) != tc.reservations || calls != tc.calls {
				t.Fatalf("status=%d reservations=%v calls=%d response=%s", w.Code, store.reservations, calls, w.Body)
			}
			if tc.reservations > 0 && store.reservations[0] != scope {
				t.Fatal("wrong workspace charged")
			}
			if tc.source != "" {
				var got migration
				if json.Unmarshal(w.Body.Bytes(), &got) != nil || got.Source != tc.source {
					t.Fatalf("expected %s, got %s", tc.source, w.Body)
				}
			}
		})
	}
}
