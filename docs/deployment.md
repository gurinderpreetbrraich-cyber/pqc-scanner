# First paid workspace rollout

## Services

1. Build the web app from `apps/web` with the public HTTPS API origin in
   `NEXT_PUBLIC_API_BASE_URL` and the matching Clerk instance's
   `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`. Rebuild when changing either.
2. Run the Go API from `apps/api` behind HTTPS. The Fly and Render examples
   can sleep. Use an always-on worker for scheduled checks. Start with one
   instance and test scheduler behavior before scaling.
3. Set `APP_ENV=staging` or `production` explicitly. Supply a persistent
   `DATABASE_URL` with verified transport, backups and a tested restore.
   Startup creates missing tables under an advisory lock. Set
   `PUBLIC_BASE_URL` to the API origin and `ALLOWED_ORIGINS` to exact web
   origins separated by commas without spaces or trailing slashes.
   Set `CLERK_ISSUER` and `CLERK_JWT_KEY` (RSA public key) for this instance.
   Configure a verified sender and Resend before offering email watches.
4. Route traffic only after `GET /readyz` returns 204. A failed database
   ping returns 503. Use `/healthz` for liveness. Neither probes billing or AI.
   Alert on readiness failures, upstream error status and planner fallback logs.

## Paid access and provider checks

- Begin with `CLERK_BILLING_ENABLED=false` and no LLM credentials. Verify
  sign-in, workspace isolation and standard planning. See the
  [billing setup](adr/0004-workspace-services.md) before enabling checkout.
- Use a separate development Clerk instance with test payments for staging.
  Set `CLERK_BILLING_ENABLED=true`. Confirm the selected buyer types,
  merchant eligibility, pricing, cancellation and support terms before launch.
  Keep plans unpublished in production until checks pass.
- Configure an OpenAI project with restricted access and spending alerts.
  Store `LLM_API_KEY` and `LLM_MODEL` on the API only. From `apps/api`,
  `go test -tags providercheck -run '^TestOpenAIPreflight$' -count=1 ./internal/httpapi`
  makes **one billable request** with synthetic findings. Run deliberately
  before enabling checkout and after model or key changes. Normal CI skips it.
- Verify a free session gets 403 for AI planning. Test purchase as a user
  and as an organization admin. Verify the paid schedule source is `ai`,
  switch to an unpaid workspace and confirm denial, then check downgrade after
  the paid period ends. A signed session may retain access until token expiry.
- Each workspace gets ten provider attempts per UTC clock hour across replicas.
  Failures consume attempts. Calls have a 12-second deadline and a 2,048-token
  completion cap. Standard plans remain available without OpenAI. Watch total
  project spend independently of workspace limits.

## Incident response

Unpublish plans to stop new sales. To suspend generation remove **both**
LLM variables and restart, keeping billing enabled for subscription management.
Check fallback logs and verify standard planning. Restore service only after
preflight passes. Never switch a paid deployment to development mode.
