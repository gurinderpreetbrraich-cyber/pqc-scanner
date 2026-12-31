package httpapi

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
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
