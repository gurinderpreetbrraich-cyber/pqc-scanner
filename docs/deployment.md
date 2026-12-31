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
  Keep production `LLM_API_KEY` and `LLM_MODEL` on the API only. Use the
  [isolated planning check](#isolated-planning-check) before enabling checkout.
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


## Isolated planning check

From the repository root with Go 1.26 and Bash, run
`bash apps/api/preflight.sh`. This checks the real planner client against a
simulated response. Go may download dependencies. No provider account,
Clerk session, database, customer report or running server is needed.

For an optional paid check of GPT-5.4 mini, use a separate
[OpenAI project](https://platform.openai.com/settings/organization/projects)
with API billing available. Restrict model access to `gpt-5.4-mini` and set
a low enforced spend limit where available. Alerts alone do not stop calls.
Create a short-lived restricted project key with Chat Completions write
access. Keep the key local and revoke it after the check.

Run `bash apps/api/preflight.sh --paid-once` from a trusted interactive
terminal. The script compiles the test and runs the mock first. Enter the
dedicated key at the hidden prompt to authorize one billable request.
Press Enter with an empty prompt to cancel. Never put the key in a command,
chat message, repository, CI, Render or Vercel for this check.

The client sends a fixed prompt and two synthetic task records (certificate
lifecycle and protocol upgrade) with storage disabled, a 12-second deadline
and a 2,048 completion token cap. The check accepts only a complete schedule
with valid owners, phases and immediate priority for critical work.
A PASS for TestOpenAIPreflight verifies the selected provider and credentials.
It does not exercise workspace billing, production credentials or user data.
A timeout can still incur a charge. Check project usage before retrying.
For HTTP 401/403 check the key, permissions and model access. For HTTP 429
check rate limits and available credit. Share only a redacted status or error.
