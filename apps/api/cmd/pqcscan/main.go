// Command pqcscan probes a public TLS endpoint for post-quantum readiness.
//
// Usage:
//
//	pqcscan [-json] [-allow-private] host[:port]
package main

import (
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"net"
	"os"
	"strings"
	"time"

	"github.com/gurinderpreet/pqc-scanner/internal/scan"
)

func main() {
	jsonOut := flag.Bool("json", false, "output JSON")
	allowPrivate := flag.Bool("allow-private", false, "allow private/loopback targets (local testing only)")
	flag.Parse()
	if flag.NArg() != 1 {
		fmt.Fprintln(os.Stderr, "usage: pqcscan [-json] [-allow-private] host[:port]")
		os.Exit(2)
	}
	target := flag.Arg(0)
	host, port := target, "443"
	if h, p, err := net.SplitHostPort(target); err == nil {
		host, port = h, p
	}
	host = strings.TrimPrefix(host, "https://")
	host = strings.TrimSuffix(host, "/")

	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()
	rep, err := scan.Scan(ctx, host, port, scan.Options{AllowPrivate: *allowPrivate})
	if err != nil {
		fmt.Fprintln(os.Stderr, "scan failed:", err)
		os.Exit(1)
	}

	if *jsonOut {
		enc := json.NewEncoder(os.Stdout)
		enc.SetIndent("", "  ")
		_ = enc.Encode(rep)
		return
	}

	fmt.Printf("\nPost-Quantum Readiness Scan — %s:%s\n", rep.Host, rep.Port)
	fmt.Printf("Scanned: %s\n", rep.ScannedAt.Format(time.RFC3339))
	fmt.Printf("Verdict: %s\n", rep.Verdict)
	if !rep.Inconclusive {
		fmt.Printf("Posture score: %d/100 (communication aid, not a guarantee)\n\n", rep.Score)
	}

	fmt.Println("Probes:")
	for _, p := range rep.Probes {
		status := "ok"
		if !p.Success {
			status = "failed"
		}
		line := fmt.Sprintf("  %-42s %s", p.Name, status)
		if p.Success {
			line += fmt.Sprintf("  %s  %s", p.Version, p.Cipher)
		}
		fmt.Println(line)
	}

	if c := rep.Certificate; c != nil {
		fmt.Printf("\nCertificate: %s | issuer %s | expires in %d days | chain %d | OCSP stapled %v | SCTs %d\n",
			c.KeyDetail, c.Issuer, c.DaysToExpiry, c.ChainLength, c.OCSPStapled, c.SCTCount)
	}

	fmt.Println("\nFindings:")
	for _, f := range rep.Findings {
		fmt.Printf("  [%s] %s\n      Evidence: %s\n", strings.ToUpper(f.Severity), f.Title, f.Evidence)
		if f.Action != "" {
			fmt.Printf("      Action:   %s\n", f.Action)
		}
	}

	fmt.Println("\nWhat this scan cannot prove:")
	for _, u := range rep.Unknowns {
		fmt.Println("  -", u)
	}
}
