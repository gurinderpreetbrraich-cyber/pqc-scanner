# Working Environment — LLMs, GitHub, Workflow
Prepared 2026-12-25. Goal: one connected loop from idea → issue → code → review → deploy → learn.

## The loop
1. Idea/validation learning → GitHub Issue (problem, evidence, acceptance criteria).
2. Branch `feat/<slug>` → build with AI pair → tests → PR.
3. CI (lint, typecheck, tests, vuln scan) + AI review + human (Gurinderpreet) approval.
4. Merge to main → preview/prod deploy automatically → Sentry/PostHog watch.
5. User feedback → new issues. Weekly retro note in docs/.

## Roles (who does what)
- Gurinderpreet: product owner. Approves scope, pricing, external actions, merges.
- Muse (this assistant): architect, teacher, builder, reviewer, validation partner.
- Coding agent in editor/terminal: day-to-day implementation pair.
- Second model for review: independent check on security-sensitive PRs.

## LLM tooling recommendation (Dec 2026 market)
- Primary coding agent: Claude Code (Claude Pro ~$20/mo) — strongest reputation for
  large careful multi-file changes and front-end work.
- Reviewer/second pair: Codex (ChatGPT Plus ~$20/mo) or GitHub Copilot Pro ($10/mo,
  best value inside GitHub/VS Code). Many heavy users build with one, review with another.
- Budget start: Copilot Pro $10 alone is respectable; add Claude Code when building daily.
- In-product AI (migration plans): provider-agnostic API, structured outputs, evals,
  templated fallback. Model choice benchmarked on our golden set, not vibes.
Verify current pricing before buying; this market changes monthly.

## MCP connections (agent ↔ tools)
Start with three, read-only where possible:
- GitHub MCP: issues, PRs, CI status, security alerts without leaving the editor.
- Context7: current version-specific library docs (kills invented APIs).
- Playwright MCP: agent drives a real browser to verify the web UI end-to-end.
Add later when needed: Sentry (prod errors), Postgres toolbox (read-only user),
Figma (if design files exist). Every extra server is permissions + attack surface;
earn its place. Config template: `.mcp.json.example`. Tokens never committed.

## GitHub setup (needs Gurinderpreet's account)
- Private repo initially: `pqc-scanner` (name TBD with product name).
- Branch protection on main: PR required, CI green, no force-push.
- Issues + Projects board: Backlog / Next / Building / Review / Done.
- Labels: area:api, area:web, area:ai, type:feature/bug/docs, priority.
- Dependabot + secret scanning + code scanning on.
- Environments: preview (per PR, Vercel) and production; secrets in GitHub/Vercel/Fly
  secret stores, never in repo.

## Local environment
- VS Code (or Cursor/Grok Build if preferred) + Go, ESLint, Prettier, Tailwind,
  GitHub Actions extensions. Devcontainer provided for identical setup anywhere.
- Docker Compose for Postgres. `make setup/test/lint/scan/dev` as the one interface.
- `.env.example` documents every variable; real values only in local `.env.local`.

## Quality gates (no compromises)
- Contract-first API (OpenAPI) → generated TS client; front/back cannot drift silently.
- Tests: Go table tests (scoring), integration (local TLS server), Playwright E2E
  (signup → scan → report), AI eval golden set.
- Security: SSRF guard, tenant isolation tests, govulncheck, npm audit, Dependabot.
- Observability: Sentry, structured logs, uptime + scan-success metrics, PostHog.
