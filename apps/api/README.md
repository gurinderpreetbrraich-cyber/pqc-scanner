# PQC Scanner (prototype)

Post-quantum readiness scanner for public TLS endpoints. Go, standard library only.

## Run
```bash
go run ./cmd/pqcscan cloudflare.com
go run ./cmd/pqcscan -json example.com
```

## What it probes
- Browser-like handshake (default groups; Go 1.24+ prefers X25519MLKEM768)
- Post-quantum-only handshake (offering only X25519MLKEM768 proves hybrid ML-KEM support)
- Classical-only handshake (X25519)
- TLS 1.0 / 1.1 / 1.2 acceptance (legacy hygiene)
- Leaf certificate: key type/size, signature algorithm, issuer, expiry, chain length, OCSP stapling, SCT count

## Safety
- Refuses private/loopback/link-local targets by default (SSRF guard). `-allow-private` exists for local testing only.
- Evidence-first findings; explicit "unknowns" section; never claims encryption is broken today.

## Test
```bash
go test ./...
```

## Roadmap
API + worker (Go), Next.js dashboard, PostgreSQL, managed auth, AI migration plans with structured outputs/evals, repo scanning (tree-sitter), CycloneDX CBOM export, re-scan alerts. See product brief and tech-stack decision docs.
