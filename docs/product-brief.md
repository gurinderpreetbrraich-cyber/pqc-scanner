# Post-Quantum Readiness Product — Brief v1
Prepared 2026-12-25 for Gurinderpreet. Direction chosen: optimize for startup/product.

## The bet
Large companies are migrating to post-quantum cryptography (PQC). Small and mid-sized companies — especially startups selling to enterprises, fintech/health/legal SaaS, and Indian firms serving overseas clients — have no security team, no inventory of where their cryptography lives, and no plain-English plan. Enterprise tools are priced for Fortune 500s. A focused, affordable, founder-friendly scanner + AI migration plan can own that gap.

## Who pays first (wedge)
1. Seed–Series B SaaS / AI startups facing enterprise security questionnaires.
2. Fintech, health, legal, HR-tech products holding long-lived sensitive data.
3. Agencies / dev shops that need to answer client PQC questions for many clients.
Avoid initially: banks/government/defense (long sales cycles, heavy compliance, trust barrier).

## Product v1 (MVP, 4–6 weeks)
- Enter a domain → scan TLS version, cipher suites, key-exchange groups (incl. hybrid X25519MLKEM768 detection where observable), certificate chain, signature algorithms, expiry.
- Optional: connect/upload a repo → detect crypto libraries and algorithm usage (RSA, ECDSA, ECDH, Ed25519, JWT signing, SSH keys).
- Output: quantum-risk score with evidence per finding, prioritized fix list, AI-generated plain-English migration plan, exportable report (PDF) + CycloneDX CBOM (JSON).
- Re-scan + alerts when posture changes (this is the subscription hook).
- Trust rules: never claim encryption is "broken today"; show evidence and confidence; no scanning of systems the user doesn't own/authorize.

## Why now
- NIST finalized ML-KEM (FIPS 203), ML-DSA (FIPS 204), SLH-DSA (FIPS 205) in Aug 2024.
- Big tech (Amazon, Google, Microsoft, Apple, Cloudflare, OpenAI, Anthropic, Oracle) publicly urged accelerating PQC migration in Dec 2026; several moved targets to 2027.
- NIST guidance: RSA/ECC deprecated after 2030, disallowed after 2035 — migration takes years, inventory is step one.
- "Harvest now, decrypt later" makes long-lived data urgent even before a quantum computer exists.

## Competition reality check
- Enterprise: SandboxAQ (~$50k+/yr), QuSecure (~$20k/mo), IBM Quantum Safe — not built for small teams.
- Startup-focused audits already exist around $1,500–$2,500 fixed fee; some free CLI scanners exist.
- Therefore differentiation cannot be "we scan TLS." It must be: affordable continuous monitoring + plain-English AI plan + questionnaire-ready evidence + a niche (e.g., Indian SaaS selling abroad) served better than anyone.

## Pricing hypothesis (test, don't assume)
- Free: 1 domain scan, summary score (lead generation).
- Starter: ₹2,499/mo or $29/mo — up to 10 domains, monthly re-scan, PDF + CBOM export.
- Growth: ₹7,999/mo or $99/mo — repo scans, alerts, team workspace, questionnaire answer pack.
- One-time audit report: ₹24,999 / $299 for teams that want a human-reviewed plan.
Validate willingness to pay before building billing.

## Validation before heavy building (2 weeks)
1. Talk to 10 founders/CTOs in target niche: "Has any customer/investor asked about quantum-safe encryption? What did you do?"
2. Landing page + free scan waitlist; measure signups from founder communities.
3. Manually deliver 3 free reports using scripts + AI; see if recipients act / ask for re-scan.
Kill/pivot signal: nobody has been asked, nobody cares, free report gets no follow-up.

## Build plan (learning alongside)
- Weeks 1–2: Python + networking/TLS fundamentals; build domain scanner CLI.
- Weeks 3–4: Web app (auth, scan history, report page), repo scanner basics.
- Week 5: AI migration-plan generation with evidence-grounded prompts; PDF/CBOM export.
- Week 6: Landing page, pricing page, launch to first 10 users; iterate.
Learn: TLS/PKI, cryptography basics (Shor, ML-KEM/ML-DSA), APIs, databases, background jobs, product analytics.

## Risks
- Trust: security product from an unknown founder — mitigate with transparency, evidence, open methodology, no fear-mongering.
- False positives/negatives — mitigate with confidence labels and "unknown" states.
- Slow urgency: many SMEs will defer — mitigate by tying to enterprise questionnaires, compliance deadlines, and vendor requirements.
- Incumbents moving downmarket — mitigate with niche focus and speed.
