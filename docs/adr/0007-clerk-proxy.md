# 0007 — Same-origin Clerk authentication

Vercel manages the parent domain, so QNTM cannot publish a Clerk DNS record
under it. Use Clerk's backend proxy on the production host at `/__clerk`.
Only that route sends the server credential to Clerk's fixed upstream.
Preview deployments must never receive live credentials.

Render verifies sessions offline with the public key and one exact issuer.
A path is permitted only for the configured application origin at `/__clerk`.
The issuer is part of workspace identifiers, so changing it later requires
a data migration plan. Billing remains independently disabled.
