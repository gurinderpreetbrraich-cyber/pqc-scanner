package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gurinderpreet/pqc-scanner/internal/scan"
)

func fakeScanner(ctx context.Context, host, port string) (*scan.Report, error) {
	return &scan.Report{
		Host: host, Port: port, Verdict: "Quantum-safe key exchange",
		Score: 97, QuantumSafeKE: true,
		Findings: []scan.Finding{{Severity: "good", Title: "PQ KE", Evidence: "probe ok"}},
		Unknowns: []string{"origin"},
	}, nil
}

func newTestServer() *httptest.Server {
	return httptest.NewServer(New(NewMemoryStore(), fakeScanner).Handler())
}

func TestCreateAndGetScan(t *testing.T) {
	srv := newTestServer()
	defer srv.Close()

	resp, err := http.Post(srv.URL+"/v1/scans", "application/json",
		strings.NewReader(`{"host":"Example.COM"}`))
	if err != nil {
		t.Fatal(err)
	}
	if resp.StatusCode != http.StatusAccepted {
		t.Fatalf("want 202, got %d", resp.StatusCode)
	}
	var accepted struct {
		ScanID string `json:"scan_id"`
		Status string `json:"status"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&accepted); err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	if accepted.ScanID == "" || accepted.Status != "queued" {
		t.Fatalf("bad accepted: %+v", accepted)
	}

	deadline := time.Now().Add(5 * time.Second)
	for {
		r, err := http.Get(srv.URL + "/v1/scans/" + accepted.ScanID)
		if err != nil {
			t.Fatal(err)
		}
		var body map[string]any
		_ = json.NewDecoder(r.Body).Decode(&body)
		r.Body.Close()
		if body["status"] == "complete" {
			if body["host"] != "example.com" || body["score"] != float64(97) {
				t.Fatalf("bad report: %v", body)
			}
			return
		}
		if time.Now().After(deadline) {
			t.Fatalf("scan never completed: %v", body)
		}
		time.Sleep(20 * time.Millisecond)
	}
}

func TestValidation(t *testing.T) {
	srv := newTestServer()
	defer srv.Close()
	bad := []string{
		`{"host":"https://example.com"}`,
		`{"host":"example.com/path"}`,
		`{"host":"127.0.0.1"}`,
		`{"host":"localhost"}`,
		`{"host":""}`,
		`{"host":"example.com","port":"22"}`,
		`{"host":"example.com","extra":1}`,
		`not json`,
	}
	for _, body := range bad {
		resp, err := http.Post(srv.URL+"/v1/scans", "application/json", strings.NewReader(body))
		if err != nil {
			t.Fatal(err)
		}
		resp.Body.Close()
		if resp.StatusCode != http.StatusBadRequest {
			t.Errorf("body %s: want 400, got %d", body, resp.StatusCode)
		}
	}
}

func TestNotFoundAndHealth(t *testing.T) {
	srv := newTestServer()
	defer srv.Close()
	resp, _ := http.Get(srv.URL + "/v1/scans/does-not-exist")
	resp.Body.Close()
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("want 404, got %d", resp.StatusCode)
	}
	resp, _ = http.Get(srv.URL + "/healthz")
	resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("want 200, got %d", resp.StatusCode)
	}
}

func TestFailedScan(t *testing.T) {
	s := New(NewMemoryStore(), func(ctx context.Context, host, port string) (*scan.Report, error) {
		return nil, errors.New("dial failed: internal detail")
	})
	srv := httptest.NewServer(s.Handler())
	defer srv.Close()
	resp, _ := http.Post(srv.URL+"/v1/scans", "application/json", strings.NewReader(`{"host":"example.com"}`))
	var accepted struct {
		ScanID string `json:"scan_id"`
	}
	_ = json.NewDecoder(resp.Body).Decode(&accepted)
	resp.Body.Close()
	deadline := time.Now().Add(5 * time.Second)
	for {
		r, _ := http.Get(srv.URL + "/v1/scans/" + accepted.ScanID)
		var body map[string]any
		_ = json.NewDecoder(r.Body).Decode(&body)
		r.Body.Close()
		if body["status"] == "failed" {
			if strings.Contains(body["error"].(string), "internal detail") {
				t.Fatal("internal error leaked to client")
			}
			return
		}
		if time.Now().After(deadline) {
			t.Fatalf("never failed: %v", body)
		}
		time.Sleep(20 * time.Millisecond)
	}
}

func TestRateLimit(t *testing.T) {
	s := New(NewMemoryStore(), fakeScanner)
	s.RateLimit = 2
	srv := httptest.NewServer(s.Handler())
	defer srv.Close()
	for i := 0; i < 3; i++ {
		resp, _ := http.Post(srv.URL+"/v1/scans", "application/json", strings.NewReader(`{"host":"example.com"}`))
		resp.Body.Close()
		want := http.StatusAccepted
		if i == 2 {
			want = http.StatusTooManyRequests
		}
		if resp.StatusCode != want {
			t.Fatalf("request %d: want %d got %d", i, want, resp.StatusCode)
		}
	}
}
