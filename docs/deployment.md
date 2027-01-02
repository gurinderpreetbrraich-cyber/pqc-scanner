# QNTM · Deployment and verification

The web project builds from `apps/web` on Vercel. The [Render blueprint](../render.yaml) builds the API from `apps/api`. Review the target environment before changing settings. This guide describes checks for an approved release.

## Configuration

| Location | Variable | Value to verify |
| --- | --- | --- |
| Web | `NEXT_PUBLIC_API_BASE_URL` | HTTPS origin of the corresponding API |
| Web | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Publishable key for the matching instance when enabling sign-in |
| API | `ALLOWED_ORIGINS` | Comma-separated web origins without spaces. The first supplies the web link base. |
| API | `PUBLIC_BASE_URL` | Public API origin for confirmation links |
| API | `DATABASE_URL` | Environment-specific PostgreSQL connection string |
| API | `CLERK_ISSUER`, `CLERK_JWT_KEY` | Matching Clerk issuer and public verification key for private workspaces |
| API | `CLERK_BILLING_ENABLED` | Keep explicitly set to `false` while sales are disabled |

Keep development credentials and data isolated from production. Store connection strings and server credentials in the hosting environment. Leave paid model credentials unset for template-only operation. Changing public Next.js environment variables requires a new web build.

## Release checks

1. Confirm CI passed on the intended revision. Before adopting production startup validation, verify `APP_ENV` and every required origin, Clerk and billing setting against the target API configuration.
2. Check `GET /healthz` on the API. Confirm the homepage and `/sample` load, the sample is labeled fictional, and pricing offers no live checkout.
3. Check `/dashboard`. Without a publishable key it should explain unavailable sign-in. With staging credentials, verify personal and team separation, role changes, private reports and standard planning.
4. Use only an authorized test domain for a network check. Public submissions publish report history. A successful hybrid handshake depends on the endpoint.
5. Verify print output and monitoring permissions. Record the web and API revisions together.

If checks fail, pause the rollout, restore the last compatible known-good release and verify health and workspace access again. Do not expose private results to work around authentication problems.
