# QNTM · Working locally

Use Node 24, npm, Go 1.26 and Make. Use Docker Compose for local PostgreSQL and a C compiler for Go race tests. Read [the repository instructions](../AGENTS.md) and [web guidance](../apps/web/AGENTS.md) before editing.

## Start from the repository root

1. Run `make setup` to install locked dependencies.
2. Run `make dev-memory` for disposable local data or `make dev` for PostgreSQL.
3. Open `http://localhost:3000/sample` to inspect the fictional report without making a scan. The default API base is `http://localhost:8080`.
4. Leave Clerk unset to review the unavailable state. For authenticated testing, pair a development instance with a separate test database and the matching API verifier. See [deployment](deployment.md).

## Check a change

- Run `make test` from the root. It runs lint, type checking, contract verification, web tests, Go race tests and the Next.js build.
- For a focused UI pass, run `npm test`, `npm run lint`, `npm run typecheck` and `npm run build` in `apps/web`. Run `make contract-check` from the root.
- Follow the [visual review checklist](reference-board.md). Use fictional data in screenshots and avoid private domains, tokens and customer reports.
- For an API change, update the contract first, then run `npm run gen:api` in `apps/web`. Review the generated diff.

Use a feature branch and record test results and remaining limitations in the PR. Check CI on the latest commit. Keep release approval separate from review.
