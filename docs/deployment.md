# Deployment

Goal: a public URL where real scans work (clean outbound TLS), at ~zero cost
until validation proves people care.

## Architecture
- Web (Next.js) -> Vercel (free Hobby tier), root directory `apps/web`
- API (Go) -> Fly.io (recommended) or Render free
- Env wiring: web needs `NEXT_PUBLIC_API_BASE_URL=https://<api-host>`;
  API needs `ALLOWED_ORIGINS=https://<web-host>`

## Option A: Fly.io (recommended)
Smallest machine ~$2.19/mo, covered by the $5/mo Free-plan usage allowance
(card required). Auto-suspend when idle keeps usage near zero; wake is fast.
1. Create account at fly.io, add card (Free plan).
2. Install flyctl, `fly auth login`.
3. In `apps/api`: `fly launch --no-deploy` (accept existing fly.toml,
   pick a unique app name), then `fly deploy`.
4. `curl https://<app>.fly.dev/healthz`

## Option B: Render free
No card. Free web service sleeps after 15 min idle; first request takes
~1 minute to wake. Fine for demos, weak for validation outreach.
1. Create account at render.com, connect GitHub.
2. New -> Blueprint -> select this repo (uses render.yaml).
3. Deploy; note the https://<name>.onrender.com URL.

## Web on Vercel
1. Create account at vercel.com with GitHub.
2. Import this repo; set Root Directory to `apps/web`.
3. Env: `NEXT_PUBLIC_API_BASE_URL` = API URL from above.
4. Deploy; then set the API's `ALLOWED_ORIGINS` to the Vercel URL and
   redeploy the API.

## Verify (the moment of truth)
```bash
curl -X POST https://<api>/v1/scans -H 'content-type: application/json' \
  -d '{"host":"cloudflare.com"}'
curl https://<api>/v1/scans/<scan_id>   # expect quantum_safe_key_exchange: true
```
Then scan our own web domain — dogfooding is the first report.
