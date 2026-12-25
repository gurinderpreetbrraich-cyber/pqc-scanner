package scan

import (
	"fmt"
	"strings"
)

// score turns observed evidence into findings and a 0-100 posture score.
// The score is a communication aid, not a security guarantee; findings and
// evidence are the product.
func score(rep *Report, browser Probe) ([]Finding, int) {
	var findings []Finding
	points := 0

	// Key exchange — the harvest-now-decrypt-later question. 50 points.
	if rep.QuantumSafeKE {
		points += 50
		findings = append(findings, Finding{
			Severity: "good",
			Title:    "Post-quantum key exchange supported",
			Evidence: "Handshake succeeded offering only X25519MLKEM768 (hybrid X25519 + ML-KEM-768, FIPS 203).",
			Action:   "Confirm browsers negotiate it by default and check the origin/backend leg separately.",
		})
	} else if browser.Success {
		findings = append(findings, Finding{
			Severity: "warning",
			Title:    "Classical key exchange only — quantum-vulnerable",
			Evidence: "X25519MLKEM768-only handshake failed while a classical handshake succeeded. Recorded traffic could be decrypted by a future quantum computer (harvest now, decrypt later).",
			Action:   "Enable TLS 1.3 hybrid ML-KEM key exchange (upgrade TLS library/CDN settings); prioritise if data must stay secret for years.",
		})
	} else {
		findings = append(findings, Finding{
			Severity: "critical",
			Title:    "No successful TLS handshake",
			Evidence: "Browser-like probe failed: " + browser.Error,
			Action:   "Verify the host/port serves HTTPS and the certificate chain is valid.",
		})
	}

	// Protocol versions — hygiene/compliance. 20 points.
	legacy := []string{}
	tls12 := false
	for _, p := range rep.Probes {
		if (p.Name == "TLS 1.0" || p.Name == "TLS 1.1") && p.Success {
			legacy = append(legacy, p.Name)
		}
		if p.Name == "TLS 1.2" && p.Success {
			tls12 = true
		}
	}
	if browser.Success && strings.Contains(browser.Version, "1.3") {
		points += 12
		findings = append(findings, Finding{
			Severity: "good",
			Title:    "TLS 1.3 negotiated",
			Evidence: fmt.Sprintf("Browser-like probe negotiated %s with %s.", browser.Version, browser.Cipher),
		})
	} else if tls12 {
		points += 6
		findings = append(findings, Finding{
			Severity: "hygiene",
			Title:    "TLS 1.3 not negotiated",
			Evidence: "TLS 1.2 works but the browser-like probe did not negotiate TLS 1.3. Post-quantum key exchange requires TLS 1.3.",
			Action:   "Enable TLS 1.3 on the server/CDN.",
		})
	}
	if len(legacy) == 0 && browser.Success {
		points += 8
	} else if len(legacy) > 0 {
		findings = append(findings, Finding{
			Severity: "hygiene",
			Title:    "Legacy TLS still accepted: " + strings.Join(legacy, ", "),
			Evidence: "Handshake succeeded with " + strings.Join(legacy, " and ") + ". Deprecated by RFC 8996; fails common compliance baselines.",
			Action:   "Set minimum TLS version to 1.2 (prefer 1.3).",
		})
	}

	// Bulk cipher — Grover margin. 10 points.
	if browser.Success {
		switch {
		case strings.Contains(browser.Cipher, "AES_256") || strings.Contains(browser.Cipher, "CHACHA20"):
			points += 10
			findings = append(findings, Finding{
				Severity: "good",
				Title:    "Strong bulk cipher",
				Evidence: browser.Cipher + " retains comfortable margin against Grover-accelerated search.",
			})
		case strings.Contains(browser.Cipher, "AES_128"):
			points += 7
			findings = append(findings, Finding{
				Severity: "info",
				Title:    "AES-128 bulk cipher",
				Evidence: browser.Cipher + " is fine today; AES-256 gives more margin for long-lived data.",
				Action:   "Prefer AES-256-GCM where performance allows.",
			})
		default:
			findings = append(findings, Finding{
				Severity: "warning",
				Title:    "Unusual bulk cipher negotiated",
				Evidence: browser.Cipher,
				Action:   "Review cipher suite configuration; prefer AEAD suites (AES-GCM / ChaCha20-Poly1305).",
			})
		}
	}

	// Certificate — authentication migrates second. 20 points.
	if c := rep.Certificate; c != nil {
		switch {
		case c.DaysToExpiry < 0:
			findings = append(findings, Finding{
				Severity: "critical",
				Title:    "Certificate expired",
				Evidence: fmt.Sprintf("Leaf certificate expired %d days ago (issuer %s).", -c.DaysToExpiry, c.Issuer),
				Action:   "Renew immediately and automate renewal (ACME).",
			})
		case c.DaysToExpiry < 14:
			points += 5
			findings = append(findings, Finding{
				Severity: "warning",
				Title:    "Certificate expires soon",
				Evidence: fmt.Sprintf("Leaf certificate expires in %d days.", c.DaysToExpiry),
				Action:   "Renew now; automate with ACME and alert at 30/14/7 days.",
			})
		case c.DaysToExpiry < 30:
			points += 12
			findings = append(findings, Finding{
				Severity: "hygiene",
				Title:    "Certificate expiry within 30 days",
				Evidence: fmt.Sprintf("Leaf certificate expires in %d days.", c.DaysToExpiry),
				Action:   "Confirm automated renewal is working.",
			})
		default:
			points += 15
		}
		if strings.Contains(c.SignatureAlgo, "SHA1") || strings.Contains(c.KeyDetail, "RSA 1024") {
			findings = append(findings, Finding{
				Severity: "warning",
				Title:    "Weak certificate cryptography",
				Evidence: fmt.Sprintf("Key %s, signature %s.", c.KeyDetail, c.SignatureAlgo),
				Action:   "Reissue with ECDSA P-256 or RSA 3072+ and SHA-256+ signatures.",
			})
		} else {
			points += 5
			findings = append(findings, Finding{
				Severity: "info",
				Title:    "Classical certificate (expected today)",
				Evidence: fmt.Sprintf("Key %s, signature %s, issuer %s, expires in %d days. Browsers do not yet accept ML-DSA certificates on the public web.",
					c.KeyDetail, c.SignatureAlgo, c.Issuer, c.DaysToExpiry),
				Action:   "Track ML-DSA migration; authentication moves after key exchange.",
			})
		}
		if !c.OCSPStapled {
			findings = append(findings, Finding{
				Severity: "hygiene",
				Title:    "No OCSP stapling observed",
				Evidence: "Handshake carried no stapled OCSP response.",
				Action:   "Enable OCSP stapling for faster, more private revocation checking.",
			})
		}
	}

	if points > 100 {
		points = 100
	}
	return findings, points
}
