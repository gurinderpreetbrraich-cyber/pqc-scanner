package httpapi_test

import (
	"context"
	"encoding/json"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/gurinderpreet/pqc-scanner/internal/httpapi"
	"github.com/gurinderpreet/pqc-scanner/internal/scan"
	"github.com/gurinderpreet/pqc-scanner/internal/store"
)

func TestWorkspaceAccounts(t *testing.T) {
	t.Run("memory", func(t *testing.T) { accountFlows(t, httpapi.NewMemoryStore(), httpapi.NewMemoryAccounts()) })
	t.Run("postgres", func(t *testing.T) {
		url := os.Getenv("TEST_DATABASE_URL")
		if url == "" {
			t.Skip("set TEST_DATABASE_URL")
		}
		pg, err := store.New(t.Context(), url)
		if err != nil {
			t.Fatal(err)
		}
		defer pg.Close()
		accountFlows(t, pg, pg)
	})
}
func accountFlows(t *testing.T, st httpapi.Store, accounts httpapi.Accounts) {
	srv := httpapi.New(st, func(_ context.Context, host, port string) (*scan.Report, error) {
		return &scan.Report{Host: host, AssessmentVersion: 1, Findings: []scan.Finding{{Severity: "critical", Title: "Certificate expired", Action: "Renew"}}}, nil
	})
	srv.Accounts = accounts
	srv.Billing = true
	prefix := time.Now().Format(time.RFC3339Nano)
	srv.Verify = func(raw string) (httpapi.Identity, error) {
		org, actor, _ := strings.Cut(raw, "/")
		return httpapi.Identity{Org: org, Scope: prefix + org, Role: actor, Actor: "user_" + actor, Plan: "free"}, nil
	}
	h := srv.Handler()
	req := func(org, user, path, body string, want int) string {
		t.Helper()
		method := "GET"
		if body != "" {
			method = "POST"
		}
		r := httptest.NewRequest(method, "/v1/workspace/"+path, strings.NewReader(body))
		r.Header.Set("X-Workspace", org)
		r.Header.Set("Authorization", "Bearer "+org+"/"+user)
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if w.Code != want {
			t.Fatalf("%s %s got %d want %d %s", user, path, w.Code, want, w.Body.String())
		}
		return w.Body.String()
	}
	const pref = `{"onboarded":true,"retries":false,"regressions":true}`
	req("a", "member", "settings", pref, 200)
	req("a", "member", "settings", `{"onboarded":true}`, 400)
	for _, tc := range []struct {
		org, user string
		saved     bool
	}{{"a", "member", true}, {"a", "admin", false}, {"b", "member", false}} {
		if strings.Contains(req(tc.org, tc.user, "settings", "", 200), `"onboarded":true`) != tc.saved {
			t.Fatal("preferences leaked")
		}
	}
	req("a", "member", "audit", "", 403)
	var accepted struct {
		ID string `json:"scan_id"`
	}
	if err := json.Unmarshal([]byte(req("a", "admin", "scans", `{"host":"hidden.example.com"}`, 202)), &accepted); err != nil {
		t.Fatal(err)
	}
	report := "scans/" + accepted.ID
	deadline := time.Now().Add(3 * time.Second)
	for !strings.Contains(req("a", "member", report, "", 200), `"complete"`) {
		if time.Now().After(deadline) {
			t.Fatal("timeout")
		}
		time.Sleep(10 * time.Millisecond)
	}
	path := report + "/plan"
	req("a", "member", path, `{"ai":false}`, 403)
	req("a", "admin", path, `{"ai":true}`, 403)
	req("b", "admin", path, `{"ai":false}`, 404)
	if !strings.Contains(req("a", "analyst", path, `{"ai":false}`, 200), "Renew") {
		t.Fatal("plan missing")
	}
	audit := req("a", "admin", "audit", "", 200)
	for _, want := range []string{"preferences.updated", "access.denied", "plan.requested", "user_member", "report.read", accepted.ID} {
		if !strings.Contains(audit, want) {
			t.Fatalf("missing %s in %s", want, audit)
		}
	}
	if strings.Contains(audit, "hidden.example.com") || strings.Contains(audit, "onboarded") || strings.Contains(req("b", "admin", "audit", "", 200), "preferences.updated") {
		t.Fatal("event disclosure")
	}
}
