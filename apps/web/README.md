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
