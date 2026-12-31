# Web app (Next.js + TypeScript + Tailwind)

Marketing pages, free-scan flow, dashboard, report pages.

## Run
```bash
npm install
npm run dev        # http://localhost:3000
npm run lint && npm run typecheck && npm run build
```

## API contract
Types in `src/lib/api-types.ts` are generated from
`../../packages/contracts/openapi.yaml` — never hand-edit them.
Regenerate after contract changes:
```bash
npm run gen:api
```
`NEXT_PUBLIC_API_BASE_URL` points at the Go API (default http://localhost:8080).

## Clerk checkout rollout

Build with `NEXT_PUBLIC_CLERK_CHECKOUT=user` for personal plans,
`organization` for team plans or `both` after testing both buyer journeys.
Leaving it unset hides the dashboard pricing table. Rebuild to change it.
This controls presentation only. Unpublish plans in Clerk to stop purchases
through other surfaces. Configure matching billing permissions in Clerk and
keep the API entitlement check enabled.

On staging use Clerk test payments. Verify free, paid and expired access
with separate user and team accounts. After purchase the dashboard opens
Billing and requests fresh signed claims. If access is pending, check
Manage subscription and refresh the plan. Test the same return URL in an
unpaid workspace and verify it grants no access. Check that analysts can
generate eligible schedules but cannot see checkout, and that viewers cannot
generate schedules. Verify management still opens with AI offline.

Check [Clerk's supported countries](https://clerk.com/docs/guides/billing/overview)
against the merchant account before enabling sales. Keep checkout disabled
for unsupported merchants, including businesses based in India.
