package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gurinderpreet/pqc-scanner/internal/scan"
)

type testTransport func(*http.Request) (*http.Response, error)

func (f testTransport) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func TestPlannerEvidenceAndFallback(t *testing.T) {
	rep := &scan.Report{Host: "private.example", AssessmentVersion: 1, Findings: []scan.Finding{
		{Title: "Certificate expired", Severity: "critical", Evidence: "private issuer", Action: "Renew certificate"},
		{Title: "Hybrid key exchange observed", Severity: "good", Action: "Review origin"},
	}}
	for _, tc := range []struct{ name, raw, want string }{
		{"valid", `{"steps":[{"finding":2,"phase":"Next","owner":"Platform"},{"finding":1,"phase":"Now","owner":"PKI"}]}`, "ai"},
		{"invented finding", `{"steps":[{"finding":3,"phase":"Next","owner":"Platform"},{"finding":1,"phase":"Now","owner":"PKI"}]}`, "fallback"},
		{"duplicate", `{"steps":[{"finding":1,"phase":"Now","owner":"PKI"},{"finding":1,"phase":"Now","owner":"PKI"}]}`, "fallback"},
		{"critical deferred", `{"steps":[{"finding":2,"phase":"Next","owner":"Platform"},{"finding":1,"phase":"Later","owner":"PKI"}]}`, "fallback"},
		{"extra content", `{"steps":[{"finding":2,"phase":"Next","owner":"Platform","claim":"all systems ready"},{"finding":1,"phase":"Now","owner":"PKI"}]}`, "fallback"},
		{"malformed", "{", "fallback"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			c := &http.Client{Transport: testTransport(func(r *http.Request) (*http.Response, error) {
				data, _ := io.ReadAll(r.Body)
				if strings.Contains(string(data), "private") || strings.Contains(string(data), "Renew certificate") {
					t.Fatal("unexpected disclosure")
				}
				b, _ := json.Marshal(map[string]any{"choices": []any{map[string]any{"finish_reason": "stop", "message": map[string]string{"content": tc.raw}}}})
				return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(string(b)))}, nil
			})}
			srv := New(NewMemoryStore(), nil)
			srv.Planner = plannerClient(c, "fixture", "fixture")
			v := srv.buildPlan(t.Context(), rep, true)
			if v.Source != tc.want || len(v.Steps) != 3 || v.Steps[0].Finding != 1 || v.Steps[0].Action != "Renew certificate" {
				t.Fatalf("%+v", v)
			}
		})
	}
	s := New(NewMemoryStore(), nil)
	s.Planner = func(context.Context, []task) ([]assignment, error) {
		t.Fatal("unexpected provider call")
		return nil, nil
	}
	if s.buildPlan(t.Context(), rep, false).Source != "template" {
		t.Fatal("expected local plan")
	}
	rep.Inconclusive = true
	if s.buildPlan(t.Context(), rep, true).Source != "inconclusive" {
		t.Fatal("partial evidence")
	}
}
func TestBillingScope(t *testing.T) {
	c := sessionClaims{Plan: "u:personal,o:team", Features: "u:ai_planning,o:other"}
	u := c.identity("user", "", "owner")
	org := c.identity("team", "org_x", "admin")
	if !u.AI || org.AI || org.Plan != "team" || u.Plan != "personal" {
		t.Fatal("scope mismatch")
	}
	c.Features = "o:ai_planning"
	if !c.identity("team", "org_x", "admin").AI || c.identity("user", "", "owner").AI {
		t.Fatal("organization entitlement mismatch")
	}
}

type offlineStore struct{ *MemoryStore }

func (offlineStore) Ping(ctx context.Context) error {
	if _, ok := ctx.Deadline(); !ok {
		panic("unbounded probe")
	}
	return errors.New("sensitive db error")
}
func TestDatabaseReadiness(t *testing.T) {
	h := New(offlineStore{NewMemoryStore()}, nil).Handler()
	for path, status := range map[string]int{"/readyz": 503, "/healthz": 200} {
		w := httptest.NewRecorder()
		h.ServeHTTP(w, httptest.NewRequest("GET", path, nil))
		if w.Code != status || strings.Contains(w.Body.String(), "sensitive") {
			t.Fatal(path, w)
		}
	}
}

func TestProviderLimits(t *testing.T) {
	for _, code := range []int{401, 429, 500, 200} {
		calls := 0
		client := &http.Client{Transport: testTransport(func(r *http.Request) (*http.Response, error) {
			calls++
			var body map[string]any
			if json.NewDecoder(r.Body).Decode(&body) != nil || body["store"] != false || body["max_completion_tokens"] != float64(2048) || r.Header.Get("Authorization") != "Bearer fixture" {
				t.Error("unexpected provider request")
			}
			return &http.Response{StatusCode: code, Body: io.NopCloser(strings.NewReader(`{"choices":[{"finish_reason":"stop","message":{"content":"{}"}}]}` + strings.Repeat(" ", 65536)))}, nil
		})}
		if _, err := plannerClient(client, "fixture", "model")(t.Context(), []task{{1, "review", "info"}}); err == nil || calls != 1 {
			t.Fatal("expected single failed attempt", code)
		}
	}
}

func TestSharedClerkClaims(t *testing.T) {
	for _, scope := range []string{"ou", "uo", "other", "uu", ""} {
		c := sessionClaims{Features: "u:other, " + scope + ":ai_planning", Plan: scope + ":plus"}
		for _, org := range []string{"", "org_test"} {
			id := c.identity("fixture", org, "admin")
			want := scope == "ou" || scope == "uo"
			if id.AI != want || (id.Plan == "plus") != want {
				t.Errorf("bad access for %q in %q", scope, org)
			}
		}
	}
}
