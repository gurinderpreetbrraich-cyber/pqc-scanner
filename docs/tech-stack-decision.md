# QNTM · Technology decisions

| Boundary | Implementation | Reason |
| --- | --- | --- |
| Measurement | Go 1.26 API and scanner in [apps/api](../apps/api) | Keep TLS observations, network restrictions and scoring together. |
| Interface | Next.js App Router, React, strict TypeScript, Tailwind and scoped CSS | Share the report renderer and keep interactive behavior in client components. |
| Contract | [OpenAPI](../packages/contracts/openapi.yaml) and generated TypeScript types | Detect incompatible client changes with the contract check. |
| Storage | PostgreSQL for persistent data, memory for disposable local sessions | Test isolation and database behavior against PostgreSQL before release. |
| Identity | Clerk with server-side token verification | A role controls available actions. The server enforces access to each workspace. |
| Planning | Structured findings and a standard template | Users can prepare a checklist without paid model access. |
| Reports | Browser print and pdf-lib | Preserve report evidence and support organization branding. |
| Hosting | Vercel web and Render API | Keep web build variables separate from API credentials. |

## Boundaries for changes

Keep public and private requests separate. Private requests use a session token and the expected organization when applicable. Reset report state on workspace changes. Treat a missing issuer or key as unavailable private access.

Keep optional billing and model integrations independent from the scanner. Displayed prices do not activate subscriptions. Do not put server secrets in browser variables.

Read the [architecture decisions](adr/) for the history behind these choices and [the release guide](deployment.md) for environment checks.
