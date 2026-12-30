package scan

import (
	"strings"
	"testing"
	"time"
)

func TestScoreQuantumSafe(t *testing.T) {
	rep := &Report{
		QuantumSafeKE: true,
		Probes: []Probe{
			{Name: "browser-like (default groups)", Success: true, Version: "TLS 1.3", Cipher: "TLS_AES_256_GCM_SHA384"},
			{Name: "TLS 1.2", Success: true},
		},
		Certificate: &CertInfo{KeyDetail: "EC P-256", SignatureAlgo: "ECDSA-SHA256", Issuer: "Test CA", DaysToExpiry: 90, OCSPStapled: true},
	}
	findings, points := score(rep, rep.Probes[0])
	if points < 90 {
		t.Fatalf("expected high score, got %d (%v)", points, findings)
	}
}

func TestScoreClassicalOnly(t *testing.T) {
	rep := &Report{
		QuantumSafeKE: false,
		Probes: []Probe{
			{Name: "browser-like (default groups)", Success: true, Version: "TLS 1.3", Cipher: "TLS_AES_128_GCM_SHA256"},
			{Name: "TLS 1.0", Success: true},
			{Name: "TLS 1.2", Success: true},
		},
		Certificate: &CertInfo{KeyDetail: "RSA 2048 bits", SignatureAlgo: "SHA256-RSA", Issuer: "Test CA", DaysToExpiry: 10},
	}
	findings, points := score(rep, rep.Probes[0])
	if points >= 60 {
		t.Fatalf("expected low score, got %d", points)
	}
	joined := ""
	for _, f := range findings {
		joined += f.Title + "\n"
	}
	for _, want := range []string{"X25519MLKEM768 not observed", "Legacy TLS", "expires soon"} {
		if !strings.Contains(joined, want) {
			t.Fatalf("missing finding %q in:\n%s", want, joined)
		}
	}
	_ = time.Now
}
