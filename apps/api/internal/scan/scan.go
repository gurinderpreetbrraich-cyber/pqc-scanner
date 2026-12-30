// Package scan probes a public TLS endpoint and reports post-quantum readiness.
//
// Design rules (from the product brief):
//   - Evidence first: every finding cites what was actually observed.
//   - Observed vs unknown are reported separately; a domain scan never claims
//     a full cryptographic inventory.
//   - Never claim encryption is "broken today". Classical key exchange is
//     quantum-vulnerable (harvest-now-decrypt-later), not presently broken.
package scan

import (
	"context"
	"crypto/ecdsa"
	"crypto/ed25519"
	"crypto/rsa"
	"crypto/tls"
	"crypto/x509"
	"errors"
	"fmt"
	"net"
	"strings"
	"time"
)

type Probe struct {
	Group   string `json:"group,omitempty"`
	Name    string `json:"name"`
	Success bool   `json:"success"`
	Version string `json:"version,omitempty"`
	Cipher  string `json:"cipher,omitempty"`
	Error   string `json:"error,omitempty"`
}

type CertInfo struct {
	Subject       string    `json:"subject"`
	Issuer        string    `json:"issuer"`
	DNSNames      []string  `json:"dns_names,omitempty"`
	NotBefore     time.Time `json:"not_before"`
	NotAfter      time.Time `json:"not_after"`
	DaysToExpiry  int       `json:"days_to_expiry"`
	PublicKeyAlgo string    `json:"public_key_algorithm"`
	KeyDetail     string    `json:"key_detail"`
	SignatureAlgo string    `json:"signature_algorithm"`
	ChainLength   int       `json:"chain_length"`
	OCSPStapled   bool      `json:"ocsp_stapled"`
	SCTCount      int       `json:"sct_count"`
}

type Finding struct {
	Severity string `json:"severity"` // good | info | hygiene | warning | critical
	Title    string `json:"title"`
	Evidence string `json:"evidence"`
	Action   string `json:"action,omitempty"`
}

type Report struct {
	AssessmentVersion int       `json:"assessment_version,omitempty"`
	Inconclusive      bool      `json:"inconclusive"`
	Host              string    `json:"host"`
	Port              string    `json:"port"`
	ScannedAt         time.Time `json:"scanned_at"`
	QuantumSafeKE     bool      `json:"quantum_safe_key_exchange"`
	Verdict           string    `json:"verdict"`
	Score             int       `json:"score"` // 0-100, posture score, not a security guarantee
	Probes            []Probe   `json:"probes"`
	Certificate       *CertInfo `json:"certificate,omitempty"`
	Findings          []Finding `json:"findings"`
	Unknowns          []string  `json:"unknowns"`
}

type Options struct {
	AllowPrivate bool
	Timeout      time.Duration
	// RootCAs overrides the system roots (used by tests with a local CA).
	RootCAs *x509.CertPool
}

// guardSSRF resolves the host and refuses private/loopback/link-local targets
// unless explicitly allowed (local testing). A scanner must never be usable
// as an SSRF oracle against internal infrastructure or cloud metadata.
func guardSSRF(ctx context.Context, host string, allowPrivate bool) error {
	if allowPrivate {
		return nil
	}
	ips, err := net.DefaultResolver.LookupIP(ctx, "ip", host)
	if err != nil {
		return fmt.Errorf("resolve %s: %w", host, err)
	}
	if len(ips) == 0 {
		return fmt.Errorf("resolve %s: no addresses", host)
	}
	for _, ip := range ips {
		if ip.IsLoopback() || ip.IsPrivate() || ip.IsLinkLocalUnicast() ||
			ip.IsLinkLocalMulticast() || ip.IsMulticast() || ip.IsUnspecified() {
			return fmt.Errorf("refusing to scan non-public address %s for %s", ip, host)
		}
	}
	return nil
}

func probe(ctx context.Context, host, port, name string, cfg *tls.Config, timeout time.Duration) (Probe, *tls.ConnectionState) {
	p := Probe{Name: name}
	d := &net.Dialer{Timeout: timeout}
	conn, err := tls.DialWithDialer(d, "tcp", net.JoinHostPort(host, port), cfg)
	if err != nil {
		p.Error = err.Error()
		return p, nil
	}
	defer conn.Close()
	state := conn.ConnectionState()
	p.Success = true
	if state.CurveID != 0 {
		p.Group = state.CurveID.String()
	}
	p.Version = tls.VersionName(state.Version)
	p.Cipher = tls.CipherSuiteName(state.CipherSuite)
	return p, &state
}

func baseConfig(host string, roots *x509.CertPool) *tls.Config {
	return &tls.Config{
		ServerName: host,
		MinVersion: tls.VersionTLS12,
		NextProtos: []string{"h2", "http/1.1"},
		RootCAs:    roots,
	}
}

// Scan runs the probe suite against host:port and builds a scored report.
func Scan(ctx context.Context, host, port string, opts Options) (*Report, error) {
	if port == "" {
		port = "443"
	}
	if opts.Timeout == 0 {
		opts.Timeout = 8 * time.Second
	}
	host = strings.TrimSpace(strings.ToLower(host))
	if host == "" {
		return nil, errors.New("host is required")
	}
	if err := guardSSRF(ctx, host, opts.AllowPrivate); err != nil {
		return nil, err
	}

	rep := &Report{Host: host, Port: port, ScannedAt: time.Now().UTC()}

	// 1. Browser-like probe: default groups (Go 1.24+ prefers X25519MLKEM768).
	browserCfg := baseConfig(host, opts.RootCAs)
	browserProbe, state := probe(ctx, host, port, "browser-like (default groups)", browserCfg, opts.Timeout)
	rep.Probes = append(rep.Probes, browserProbe)

	// 2. Post-quantum-only probe: success proves hybrid ML-KEM support.
	pqCfg := baseConfig(host, opts.RootCAs)
	pqCfg.MinVersion = tls.VersionTLS13
	pqCfg.CurvePreferences = []tls.CurveID{tls.X25519MLKEM768}
	pqProbe, _ := probe(ctx, host, port, "post-quantum only (X25519MLKEM768)", pqCfg, opts.Timeout)
	rep.Probes = append(rep.Probes, pqProbe)
	rep.assess(browserProbe, pqProbe)

	// 3. Classical-only probe: does the server still accept classical KE?
	classicalCfg := baseConfig(host, opts.RootCAs)
	classicalCfg.MinVersion = tls.VersionTLS13
	classicalCfg.CurvePreferences = []tls.CurveID{tls.X25519}
	classicalProbe, _ := probe(ctx, host, port, "classical only (X25519)", classicalCfg, opts.Timeout)
	rep.Probes = append(rep.Probes, classicalProbe)

	// 4. Legacy TLS probes (hygiene/compliance, not quantum).
	for _, v := range []struct {
		name string
		ver  uint16
	}{{"TLS 1.0", tls.VersionTLS10}, {"TLS 1.1", tls.VersionTLS11}, {"TLS 1.2", tls.VersionTLS12}} {
		cfg := baseConfig(host, opts.RootCAs)
		cfg.MinVersion = v.ver
		cfg.MaxVersion = v.ver
		// Legacy probing needs to observe what the server accepts; Go's
		// client still verifies certificates unless told not to. Keep
		// verification on: a failed verify is itself evidence, recorded
		// in the probe error.
		p, _ := probe(ctx, host, port, v.name, cfg, opts.Timeout)
		rep.Probes = append(rep.Probes, p)
	}

	if state != nil && len(state.PeerCertificates) > 0 {
		rep.Certificate = certInfo(state)
	}

	rep.Findings, rep.Score = score(rep, browserProbe)
	rep.Unknowns = []string{
		"Origin/backend connections behind a CDN or load balancer",
		"Internal encryption (databases, backups, queues) and code-level cryptography",
		"Vendor/supplier systems and private endpoints",
		"Other regions or addresses not probed in this scan",
	}
	return rep, nil
}

func certInfo(state *tls.ConnectionState) *CertInfo {
	leaf := state.PeerCertificates[0]
	ci := &CertInfo{
		Subject:       leaf.Subject.String(),
		Issuer:        leaf.Issuer.String(),
		DNSNames:      leaf.DNSNames,
		NotBefore:     leaf.NotBefore,
		NotAfter:      leaf.NotAfter,
		DaysToExpiry:  int(time.Until(leaf.NotAfter).Hours() / 24),
		PublicKeyAlgo: leaf.PublicKeyAlgorithm.String(),
		SignatureAlgo: leaf.SignatureAlgorithm.String(),
		ChainLength:   len(state.PeerCertificates),
		OCSPStapled:   len(state.OCSPResponse) > 0,
		SCTCount:      len(state.SignedCertificateTimestamps),
	}
	switch k := leaf.PublicKey.(type) {
	case *rsa.PublicKey:
		ci.KeyDetail = fmt.Sprintf("RSA %d bits", k.N.BitLen())
	case *ecdsa.PublicKey:
		ci.KeyDetail = "EC " + k.Curve.Params().Name
	case ed25519.PublicKey:
		ci.KeyDetail = "Ed25519"
	default:
		ci.KeyDetail = fmt.Sprintf("%T", leaf.PublicKey)
	}
	return ci
}

var _ = x509.Certificate{} // keep x509 referenced for future chain checks

// assess separates observing a group from having enough evidence to score.
// Go exposes peer alerts over TCP as net.OpError with a private TLS error.
// Only known negotiation alerts count. Unrecognized errors fail closed.
func (r *Report) assess(browser, hybrid Probe) {
	r.AssessmentVersion = 1
	r.QuantumSafeKE = hybrid.Success || (browser.Success && browser.Group == tls.X25519MLKEM768.String())
	rejected := hybrid.Error == "remote error: tls: handshake failure" ||
		hybrid.Error == "remote error: tls: protocol version not supported"
	r.Inconclusive = !browser.Success || (!r.QuantumSafeKE && !rejected)
	switch {
	case r.Inconclusive:
		r.Verdict = "Inconclusive measurement. Retry before comparing scores."
	case r.QuantumSafeKE:
		r.Verdict = "Hybrid X25519MLKEM768 observed on this endpoint"
	default:
		r.Verdict = "X25519MLKEM768 was not observed in this scan"
	}
}

// Comparable excludes partial measurements and older negative reports
// that did not distinguish network errors from negotiation failures.
func (r *Report) Comparable() bool {
	return r != nil && !r.Inconclusive && (r.QuantumSafeKE || r.AssessmentVersion > 0)
}
