# 0003 · Team workspaces and private monitoring

## Context
Personal scans must remain private when a customer joins or switches teams.
Weekly checks must never create public reports, even without an active session.

## Decision
Enable Organizations and personal accounts in Clerk. Use the organization
switcher to create teams, invite members and assign roles. Deploy the API
before the dashboard. Confirm the issuer, public key and allowed origins
described in ADR 0002. Use Clerk's standard session claims, including the
active organization ID and role. The API compares the signed organization
with the X-Workspace header on every team request. A stale selection fails
closed. Personal scopes remain unchanged. Role updates take effect when the
short-lived session token refreshes.

| Role | Read and export | Run scans | Manage monitors |
| --- | --- | --- | --- |
| Personal owner | Yes | Yes | Yes |
| org:admin | Yes | Yes | Yes |
| org:analyst | Yes | Yes | No |
| org:member or org:viewer | Yes | No | No |

Admin and member use the default roles. Provision optional analyst and viewer
roles in Clerk if needed. Clerk manages invitations and membership permissions.
Unknown roles are denied.

## Consequences
Private monitors run on startup and hourly scheduler ticks. Keep the worker
awake and configure PostgreSQL for persistence. Each tick claims at most 100
due monitors. A one-hour lease permits a retry after a worker failure.
The first check is due immediately, then weekly after a comparable result.
Failed and inconclusive checks retry at the next eligible tick. A stopped
monitor may finish an in-flight check. Scans and history are retained.
Dashboard alerts reflect the latest check against the preceding comparable
workspace scan. No private data is sent through public watch emails.
Stop monitors before deleting an organization in Clerk. Organization deletion
does not currently delete the workspace or automatically cancel its monitors.
