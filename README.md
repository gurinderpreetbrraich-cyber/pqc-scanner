# PQC Readiness Scanner — Monorepo

Assess public TLS endpoints, share evidence, compare results over time and
subscribe to weekly checks. Reports and host history are public. Only assess
domains you own or have permission to test.

## Layout
- `apps/api` — Go scanner engine + API + worker (modular monolith)
- `apps/web` — Next.js + TypeScript frontend (marketing, dashboard, reports)
- `packages/contracts` — OpenAPI contract; the single source of truth between front/back end
- `docs/` — product brief, tech-stack decision, ADRs, lessons
- `.github/` — CI workflows, issue/PR templates
- `.devcontainer/` — reproducible dev environment (Go, Node, Postgres client)

## Quick start

Use Go 1.26, Node.js 24 with npm, and a C compiler for Go race tests.

```bash
make setup        # download Go modules and install locked web dependencies
make dev-memory   # API and web with temporary in-memory data
```

Open http://localhost:3000. The API listens on port 8080. Stop both with
Ctrl+C. For persistent data use `make dev` with Docker Compose v2 supporting
`up --wait`. Stop PostgreSQL separately with `make db-down`. To connect an
existing local database, export DATABASE_URL and use `make dev-servers`.
Use local development credentials only. Email confirmation requires a
configured mail provider.

```bash
make lint            # Go vet, ESLint and TypeScript
make contract-check  # compare regenerated client types without editing them
make test            # all of the above, Go race tests and Next.js build
make scan HOST=your-authorized-domain.example
```

Set TEST_DATABASE_URL to a disposable Postgres database to include integration
tests locally. CI creates a fresh database for each run. If the contract
changes, run `npm run gen:api` in `apps/web` and commit the generated types.

## Rules of the house
- Evidence first; observed vs unknown always separated.
- Never claim encryption is broken today.
- No hand-rolled cryptography. No secrets in repo. SSRF guard always on.
- Every change: branch → PR → CI green → review → merge. No direct pushes to main.
- AI agents read `AGENTS.md` before touching code.
