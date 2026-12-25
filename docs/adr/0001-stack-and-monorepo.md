# ADR 0001 — Stack and monorepo
Date: 2026-12-25. Status: accepted by Gurinderpreet.

## Context
Solo student founder building a PQC readiness scanner as a startup/product.
Needs: real ML-KEM TLS probing, fast product iteration, credibility with
security-conscious buyers, and deep learning along the way.

## Decision
- Monorepo: `apps/api` (Go), `apps/web` (Next.js/TypeScript), `packages/contracts` (OpenAPI).
- PostgreSQL, managed auth, background jobs, structured-output AI with evals.
- Modular monolith; no microservices/Kubernetes/Kafka.
- GitHub flow: issues → branches → PRs → CI → protected main → auto-deploy.
- AI agents follow `AGENTS.md`; MCP: GitHub + Context7 + Playwright to start.

## Consequences
- Go stdlib gives X25519MLKEM768 without OpenSSL version risk.
- Contract-first prevents front/back drift; generated client is never hand-edited.
- One repo = one CI, one history, easy agent context. Split only when scale demands.
