# AGENTS.md — instructions for AI coding agents (and humans)

## Project
Post-quantum readiness scanner. Go API/scanner (`apps/api`), Next.js/TypeScript web
(`apps/web`), PostgreSQL, OpenAPI contract in `packages/contracts`.

## Non-negotiables
1. Evidence first. Findings cite observed data; unknowns are explicit.
2. Never claim classical encryption is broken today. It is quantum-vulnerable
   (harvest-now-decrypt-later), not presently broken.
3. No hand-rolled cryptography. Go stdlib / vetted libraries only.
4. SSRF guard stays on: refuse private/loopback/link-local scan targets by default.
5. No secrets in code, logs, prompts, or commits. Use env vars; see `.env.example`.
6. Tenant isolation: every data query is workspace-scoped and tested.
7. AI generates explanations from structured findings only, with schema-validated
   output and a templated fallback. AI never invents findings.

## Workflow
- Branch per issue: `feat/<slug>`, `fix/<slug>`, `docs/<slug>`.
- Small PRs. Conventional commits. CI must be green: lint, typecheck, tests, build.
- Update `packages/contracts/openapi.yaml` first when the API changes; regenerate
  the TypeScript client; never hand-edit generated code.
- Add/adjust tests with every behaviour change. Scoring rules need table tests.
- Record architecture decisions in `docs/adr/` (short: context, decision, consequences).

## Commands
- `make test` — all tests
- `make lint` — Go vet + web lint/typecheck
- `make scan HOST=example.com` — run scanner CLI
- `make dev` — local stack

## Style
- Go: gofmt, small packages, errors wrapped with context, table-driven tests.
- TypeScript: strict mode, no `any` without justification, server components by default.
- Plain-English user-facing copy; no fear-selling; label uncertainty.
