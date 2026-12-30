# 0002 · Personal workspaces

## Context
Existing host history and emailed watch reports are public. A hostname or report link cannot establish ownership.

## Decision
Keep public URLs working. Use a separate workspace API for new private reports.
One verified Clerk issuer and user subject identify one personal workspace.
Do not accept tenant IDs from forms or URLs. Private rows live in a separate
Postgres table so a rolling deployment cannot expose them through older readers.
Filter reads, updates and comparisons by the verified workspace, including
background scans. The private API does not expose watch signup or public sharing.

## Deployment
1. Use a Clerk application with personal accounts enabled. Set CLERK_ISSUER
   to the exact session issuer HTTPS origin without a trailing slash. Set
   CLERK_JWT_KEY to the instance RSA **public** key in PEM form on the API.
   Use ALLOWED_ORIGINS for the exact comma-separated web origins, without spaces.
2. Configure DATABASE_URL for persistence. Apply the API release first. The
   existing schema initializer adds the private table and indexes. Older
   reports stay public. Do not assign them to the first user who scans a host.
3. Set NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY and NEXT_PUBLIC_API_BASE_URL at web
   build time. Never expose a Clerk secret key. Use HTTPS in production.
4. With two test accounts, verify sign-in, sign-out and isolation on an
   authorized domain before enabling customer access.

## Consequences
Missing API settings disable workspace requests. Invalid partial configuration
stops startup. Short-lived sessions are checked locally. Revocation takes effect
at token expiration. Update the pinned key when rotating Clerk signing keys.
Changing issuer creates a separate namespace. The private list covers the last
50 scans. Team membership, private alerts and retroactive conversion of public
reports are outside this decision.
