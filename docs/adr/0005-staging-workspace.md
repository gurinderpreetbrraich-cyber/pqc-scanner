# Private workspaces in Clerk Development

The standalone Node staging service has no production database or scanner.
Its API is documented separately in packages/contracts/staging.yaml. The web
application and its generated production client are unaffected.

Each request verifies a fresh development session and matches X-Workspace
against the signed organization. Only the signed user or organization ID
selects storage. Users in the same organization share reports. Members and
viewers can read and print. Admins, analysts and personal owners can also
create reports and standard plans, independent of billing.

Use a single staging instance. Each workspace stores up to three synthetic
reports in memory, expiring together 24 hours after the first creation or
earlier on sleep, restart or redeploy. Capacity is 500 workspaces. No report
uploads, arbitrary hostnames, real scans, external planning or paid requests.
This sandbox exercises the template rules on fixed examples. Production
uses the Go planner. Keep the sample expectations aligned when rules change.

Run npm ci, npm test and npm run build in staging. Keep the existing Render
root and Clerk Development configuration. After deployment, open /dashboard,
add an upgrade example, build a plan and print to PDF. Switch workspaces and
confirm the report is absent in a fresh workspace. Check the same organization
from a member account and verify read-only access. Use / for test checkout.
