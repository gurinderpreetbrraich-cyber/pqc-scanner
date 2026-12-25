# PQC Readiness Scanner — Monorepo

Post-quantum cryptography readiness for startups and SMEs: scan, score with evidence,
AI-generated migration plan, re-scan alerts, CBOM export.

## Layout
- `apps/api` — Go scanner engine + API + worker (modular monolith)
- `apps/web` — Next.js + TypeScript frontend (marketing, dashboard, reports)
- `packages/contracts` — OpenAPI contract; the single source of truth between front/back end
- `docs/` — product brief, tech-stack decision, ADRs, lessons
- `.github/` — CI workflows, issue/PR templates
- `.devcontainer/` — reproducible dev environment (Go, Node, Postgres client)

## Quick start
```bash
make setup     # check tool versions, install web deps (once apps/web exists)
make test      # Go tests + web checks
make scan HOST=cloudflare.com
make dev       # local Postgres + API + web (as they come online)
```

## Rules of the house
- Evidence first; observed vs unknown always separated.
- Never claim encryption is broken today.
- No hand-rolled cryptography. No secrets in repo. SSRF guard always on.
- Every change: branch → PR → CI green → review → merge. No direct pushes to main.
- AI agents read `AGENTS.md` before touching code.
