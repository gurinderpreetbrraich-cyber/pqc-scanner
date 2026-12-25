package scan

import (
	"context"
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
