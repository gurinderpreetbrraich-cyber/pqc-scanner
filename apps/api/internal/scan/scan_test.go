package scan

import (
	"context"
	"crypto/tls"
	"crypto/x509"
	"net"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

// Integration: a local Go TLS server (Go 1.24+ negotiates X25519MLKEM768 by
// default) must be reported quantum-safe.
func TestScanLocalQuantumSafeServer(t *testing.T) {
	srv := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	defer srv.Close()

	host, port, err := net.SplitHostPort(srv.Listener.Addr().String())
	if err != nil {
		t.Fatal(err)
	}
	pool := x509.NewCertPool()
	pool.AddCert(srv.Certificate())

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	rep, err := Scan(ctx, host, port, Options{AllowPrivate: true, RootCAs: pool})
	if err != nil {
		t.Fatal(err)
	}
	if !rep.QuantumSafeKE {
		t.Fatalf("expected quantum-safe key exchange, probes: %+v", rep.Probes)
	}
	if rep.Certificate == nil {
		t.Fatal("expected certificate info")
	}
	t.Logf("verdict=%q score=%d cert=%s", rep.Verdict, rep.Score, rep.Certificate.KeyDetail)
}

func TestGuardSSRFBlocksLoopback(t *testing.T) {
	err := guardSSRF(context.Background(), "localhost", false)
	if err == nil {
		t.Fatal("expected loopback to be refused")
	}
}

func TestEvidenceClassification(t *testing.T) {
	normal := Probe{Success: true, Group: "X25519"}
	timeout := Probe{Error: "i/o timeout"}
	for _, tc := range []struct {
		name              string
		browser, hybrid   Probe
		observed, partial bool
	}{
		{"timeout", normal, timeout, false, true},
		{"certificate failure", normal, Probe{Error: "x509: invalid certificate"}, false, true},
		{"internal error", normal, Probe{Error: "remote error: tls: internal error"}, false, true},
		{"negotiation alert", normal, Probe{Error: "remote error: tls: handshake failure"}, false, false},
		{"default hybrid", Probe{Success: true, Group: "X25519MLKEM768"}, timeout, true, false},
		{"partial positive", timeout, Probe{Success: true}, true, true},
		{"no connection", timeout, timeout, false, true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			var r Report
			r.assess(tc.browser, tc.hybrid)
			if r.QuantumSafeKE != tc.observed || r.Inconclusive != tc.partial || r.Comparable() == tc.partial {
				t.Fatalf("%+v", r)
			}
			f, _ := score(&r, tc.browser)
			if tc.partial && f[0].Title != "Measurement incomplete" {
				t.Fatalf("%+v", f)
			}
		})
	}
}

func TestLocalNonHybridNegotiation(t *testing.T) {
	srv := httptest.NewUnstartedServer(http.NotFoundHandler())
	srv.TLS = &tls.Config{MinVersion: tls.VersionTLS13, CurvePreferences: []tls.CurveID{tls.X25519}}
	srv.StartTLS()
	defer srv.Close()
	host, port, err := net.SplitHostPort(srv.Listener.Addr().String())
	if err != nil {
		t.Fatal(err)
	}
	pool := x509.NewCertPool()
	pool.AddCert(srv.Certificate())
	r, err := Scan(t.Context(), host, port, Options{AllowPrivate: true, RootCAs: pool})
	if err != nil {
		t.Fatal(err)
	}
	if !r.Comparable() || r.QuantumSafeKE || r.Probes[0].Group != "X25519" {
		t.Fatalf("unexpected assessment %+v", r)
	}
}
