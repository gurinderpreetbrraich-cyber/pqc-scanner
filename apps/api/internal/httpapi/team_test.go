package httpapi_test

import (
	"context"
	"encoding/json"
	"net/http/httptest"
	"os"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/gurinderpreet/pqc-scanner/internal/httpapi"
	"github.com/gurinderpreet/pqc-scanner/internal/scan"
	"github.com/gurinderpreet/pqc-scanner/internal/store"
)

func TestTeamMonitoring(t *testing.T) {
	t.Run("memory", func(t *testing.T) { teams(t, httpapi.NewMemoryStore(), httpapi.NewMemoryMonitors()) })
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
		teams(t, pg, pg)
	})
}

func teams(t *testing.T, st httpapi.Store, m httpapi.MonitorStore) {
	var calls atomic.Int32
	s := httpapi.New(st, func(ctx context.Context, host, port string) (*scan.Report, error) {
		n := calls.Add(1)
		return &scan.Report{Host: host, Score: 100 - int(n)*10, AssessmentVersion: 1, QuantumSafeKE: true, Inconclusive: n == 3}, nil
	})
	s.Monitors = m
	prefix := time.Now().UTC().Format(time.RFC3339Nano)
	s.Verify = func(raw string) (httpapi.Identity, error) {
		org, role, _ := strings.Cut(raw, ":")
		return httpapi.Identity{Scope: prefix + org, Org: org, Role: role}, nil
	}
	h := s.Handler()
	const monitors = "/v1/workspace/monitors"
	const scans = "/v1/workspace/scans"
	req := func(user, org, method, path string, status int) string {
		t.Helper()
		r := httptest.NewRequest(method, path, strings.NewReader(`{"host":"portal.example.com"}`))
		if user != "" {
			r.Header.Set("Authorization", "Bearer "+user)
		}
		r.Header.Set("X-Workspace", org)
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if w.Code != status {
			t.Fatalf("%s %s %s got %d want %d %s", user, method, path, w.Code, status, w.Body.String())
		}
		return w.Body.String()
	}
	req("", "", "GET", monitors, 401)
	req("a:admin", "b", "GET", monitors, 403)
	req("a:member", "a", "POST", scans, 403)
	req("a:member", "a", "POST", monitors, 403)
	req("a:analyst", "a", "POST", monitors, 403)
	req("a:analyst", "a", "POST", scans, 202)
	deadline := time.Now().Add(4 * time.Second)
	for !strings.Contains(req("a:member", "a", "GET", scans, 200), `"complete"`) {
		if time.Now().After(deadline) {
			t.Fatal("team scan not shared")
		}
		time.Sleep(10 * time.Millisecond)
	}
	req("a:admin", "a", "POST", monitors, 201)
	req("a:admin", "a", "POST", monitors, 409)
	var wg sync.WaitGroup
	for range 3 {
		wg.Go(func() { s.RunDueMonitors(t.Context()) })
	}
	wg.Wait()
	if calls.Load() != 2 {
		t.Fatal("duplicate or missing scheduled run")
	}
	list := func(org string) httpapi.Monitor {
		var rows []httpapi.Monitor
		raw := req(org+":member", org, "GET", monitors, 200)
		if err := json.Unmarshal([]byte(raw), &rows); err != nil || len(rows) != 1 || strings.Contains(raw, prefix) {
			t.Fatal("bad monitor response", raw)
		}
		return rows[0]
	}
	a := list("a")
	if a.State != "regression" || time.Until(a.Next) < 6*24*time.Hour {
		t.Fatalf("incorrect result %+v", a)
	}
	req("a:member", "a", "GET", scans+"/"+a.ScanID, 200)
	req("b:admin", "b", "GET", scans+"/"+a.ScanID, 404)
	req("", "", "GET", "/v1/scans/"+a.ScanID, 404)
	if strings.Contains(req("b:member", "b", "GET", monitors, 200), a.ID) {
		t.Fatal("cross tenant list")
	}
	req("a:analyst", "a", "DELETE", monitors+"/"+a.ID, 403)
	req("b:admin", "b", "DELETE", monitors+"/"+a.ID, 404)
	req("b:admin", "b", "POST", monitors, 201)
	s.RunDueMonitors(t.Context())
	b := list("b")
	if b.State != "retry" || time.Until(b.Next) > time.Hour {
		t.Fatalf("expected retry %+v", b)
	}
	req("a:admin", "a", "DELETE", monitors+"/"+a.ID, 204)
	req("b:admin", "b", "DELETE", monitors+"/"+b.ID, 204)
	req("a:member", "a", "GET", scans+"/"+a.ScanID, 200)
}
