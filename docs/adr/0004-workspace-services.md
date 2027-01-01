# 0004 · Workspace services and paid planning

## Context
Customers need evidence-based next steps, questionnaire drafts and a way to
subscribe. Private measurements and customer questions should stay within
their intended scope.

## Decision
Use Clerk Billing for subscriptions in the same Clerk instance as sign-in.
Enable only after testing user and organization checkout in a development
instance with test payments. Verify merchant eligibility and currency support
before launch. Configure prices, renewal terms, trials, cancellation, invoice
settings and payment handling in Clerk. This release sets no price.

- Attach the exact Feature slug `ai_planning` to the paid plans for users
  and organizations. Enable each plan for the pricing table. Grant only
  trusted organization billing admins the ability to manage subscriptions.
- Set `CLERK_BILLING_ENABLED=true` on the API to expose checkout and enforce
  the entitlement. The server reads the signed `pla` and `fea` claims for the
  active scope. A user's plan never unlocks an organization's features.
  Use a fresh session token after plan changes. No client payment flag
  authorizes a paid request.
- Set `LLM_API_KEY` and `LLM_MODEL` only on the API, using an OpenAI model
  supporting strict JSON schema in Chat Completions. Only in explicit development mode with billing disabled,
  configuring these two variables permits AI planning for all scan operators.
  Without them, use template plans. Configure provider spending limits.
- Require persistent PostgreSQL for production. The API bootstraps the
  per-member preferences and append-only workspace activity tables. Test
  with an independent account and a second workspace before rollout.

## Data and failure behavior
Plans are requested explicitly. Only finding numbers, coarse categories and
severities go to the model. The model assigns owners, phases and ordering.
The API validates exact coverage, allowed values and urgent work. It joins
actions from the stored report, falling back to a deterministic plan on
failure. Incomplete reports only recommend verification. Questionnaire
drafting runs locally and never establishes compliance.

Preferences cover in-app regression and retry notices. They do not affect
monitor scheduling or public email subscriptions. Owners and admins can
read the latest 100 private activity events. Events include request status,
actor ID and, where available, opaque resource IDs. Recording is best effort,
not a compliance ledger. Configure database retention separately. Clerk
billing and membership changes remain in Clerk. Local PDF exports, copied
answers and browser-only actions are not server events.

## Release checks
With test payments, check purchase, cancellation and expiry separately for
a personal user and team. Refresh the session after each change and verify
access to AI planning follows the active entitlement. Confirm an unavailable
model produces a labeled fallback without disclosing report content.
