# Tech Stack Decision — PQC Readiness Scanner
Prepared 2026-12-25. Principle: no compromises on correctness, security, or credibility; ruthless simplicity everywhere else. One founder, student schedule — every technology must earn its place.

## The stack

### Scanner engine + API: Go (latest stable, 1.24+ minimum)
Why Go wins for this product:
- Standard library crypto/tls supports X25519MLKEM768 by default since Go 1.24, plus crypto/mlkem (FIPS 203) in stdlib. No OpenSSL version lottery.
- Goroutines make concurrent probing of many hosts/groups trivial and safe.
- Single static binary, fast startup, cheap to run, easy Docker deploy.
- Strong typing, excellent stdlib for networking, x509 certificate parsing, DNS.
- The language of cloud infrastructure (Kubernetes, Docker, Cloudflare tooling) — learning it compounds.
Rejected:
- Python: fastest to learn, but TLS probing depends on the system's OpenSSL (3.0 has no ML-KEM; 3.5+ does) and concurrency/packaging are weaker. Python stays for AI experiments/notebooks, not the core scanner.
- Node/TypeScript backend: great for product speed, but raw TLS ClientHello control is limited; you'd fight the runtime for the core feature.
- Rust: superb performance/safety, rustls+aws-lc-rs supports hybrid PQC, but learning curve would slow shipping by months. Revisit if scanner becomes a high-throughput infrastructure business.

### Frontend: Next.js + TypeScript + Tailwind CSS (+ shadcn/ui components)
- TypeScript end-to-end on the web side: type-safe API contracts shared with generated client.
- Next.js: marketing pages (SEO matters for "is my site quantum-safe" searches), dashboard, server components.
- Tailwind + shadcn/ui: professional UI fast, no design-system yak-shaving.
- Charts: lightweight (Recharts or plain SVG) — reports are the product, keep them crisp and printable.

### Database: PostgreSQL (managed, e.g., Neon or Supabase Postgres)
- Relational data: users, workspaces, domains, scans, findings, certificates, subscriptions.
- JSONB for raw scan evidence; proper columns for anything queried/reported.
- Migrations in code (golang-migrate / Atlas), never manual schema edits.
- Row-level security mindset: every query scoped by workspace; test tenant isolation.

### Background jobs: Go worker + Postgres-backed queue first (River), Redis only when needed
- Scans, re-scans, expiry alerts, report generation are jobs, not request handlers.
- Start with River (Postgres queue) to avoid operating Redis early; add Redis (Upstash) for rate limiting/cache when traffic demands.

### Auth: managed (Clerk or WorkOS)
- Security product cannot hand-roll auth. Managed auth = MFA, SSO later for enterprise questionnaires, fewer catastrophic mistakes.
- API keys for programmatic access, hashed at rest, scoped, revocable.

### AI layer: LLM API with structured outputs + evals (provider-agnostic)
- AI writes the plain-English migration plan from structured findings — never invents findings.
- Prompt = evidence JSON + strict schema output; validate output; fall back to templated report if AI fails.
- Eval set: golden scans with expected recommendations; regression-test prompts like code.
- Cache plans per finding-set hash to control cost.

### Repo/code scanning (phase 2): tree-sitter + Semgrep-style rules
- Parse code properly (AST), not regex-only. Detect crypto API usage, algorithm names, JWT/SSH config.
- Output CycloneDX 1.6 CBOM JSON for auditor/GRC compatibility.

### Infrastructure & DevOps
- Frontend: Vercel. Backend/worker: Fly.io or Render initially (Docker), path to AWS ECS/GCP Cloud Run when enterprise customers demand regions/VPC.
- Cloudflare in front: DNS, WAF, rate limiting, and yes — hybrid PQC TLS for our own site. Dogfood the product.
- GitHub + GitHub Actions CI: lint, typecheck, unit/integration tests, build, deploy on merge. No manual deploys.
- Docker everywhere; infrastructure documented as code where practical.
- Secrets in platform secret managers, never in repo. Dependabot + govulncheck + npm audit in CI.

### Observability & quality (non-negotiable)
- Structured logging, OpenTelemetry traces, Sentry errors, uptime checks, scan-success metrics.
- Tests: Go table tests for scoring rules; golden-file tests for reports; Playwright end-to-end for signup→scan→report; contract tests for API.
- Security: SSRF protection is existential for a scanner (block private IPs/metadata endpoints, DNS rebinding checks, timeouts, size caps), rate limits, audit log, least-privilege tokens.
- Accessibility + performance budgets on marketing/report pages.

### Payments: Razorpay (India) + Stripe (international) when charging
- Start with one based on first customers; design billing around subscriptions + one-time audits.
- GST/tax handling reviewed before first rupee/dollar.

### Analytics & growth tooling
- PostHog (product analytics + feature flags), Resend (transactional email), plain SEO content for PQC guides/checkers (free scan = lead magnet).

## What we will NOT do
- No microservices, no Kubernetes, no Kafka — modular monolith in Go until scale proves otherwise.
- No hand-rolled cryptography. Ever. Use stdlib/vetted libraries.
- No blockchain, no quantum hardware dependency, no AI-generated findings without evidence.
- No building billing/SSO/enterprise features before validation.

## Learning map (what Gurinderpreet learns)
Go + networking/TLS internals → TypeScript/React/Next.js → PostgreSQL/data modelling → APIs/auth/security (SSRF, tenancy) → queues/jobs → AI structured outputs/evals → DevOps/CI/observability → product analytics and pricing.
That is a full-stack + security + AI education inside one shippable product.
