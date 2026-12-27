# Reference board — PQC Readiness Scanner

References beat adjectives. Before designing a new page, pick the
reference below that matches the job, extract its pattern (not its
skin), and check the result against design-direction.md.

## North star
A precision instrument: lab readout, spec sheet, operations console.
Trust through measurement. If a reference makes the page feel like
marketing, it is the wrong reference for this product.

## References by job

### Landing / narrative structure
- **Interactive-demo SaaS landing pages** — pattern reference.
  Borrow: interactive demo card with replay, comparison table as
  persuasion, mono data labels, one moving moment per section,
  llms.txt + JSON-LD discovery.
  Do not borrow: purple gradients, pill buttons, centred oversized
  headlines, marquee announcement bar.
- **Linear** (linear.app) — restraint, hairline borders, keyboard-first
  product feel. Borrow: density discipline, muted palette with one accent.
- **Stripe** (stripe.com) — documentation-grade clarity.
  Borrow: precise typographic hierarchy, data presented as tables.

### Report / evidence pages
- **SSL Labs** (ssllabs.com/ssltest) — the incumbent TLS report.
  Borrow: grade + evidence depth, probe-by-probe transparency.
  Do not borrow: dense legacy tables, alarmist colour usage.
- **Mozilla Observatory** (developer.mozilla.org/observatory) —
  score + test-by-test findings. Borrow: pass/fail clarity.
- **Cloudflare Radar** (radar.cloudflare.com) — measurement aesthetic.
  Borrow: mono numerals, chart restraint, "what we measured" framing.

### Dashboard / history / monitoring (future)
- **Mobbin** (mobbin.com) — search: "monitoring dashboard",
  "activity timeline", "alert settings" before building these views.
- **Vercel dashboard** — deployment history rows, status dots, mono IDs.
- **Grafana** — time-series posture charts; borrow data density only,
  not visual style.

### Motion (one moving moment per page)
- **60fps.design** — pick easing/duration from real recordings.
  Our defaults: 150–250ms, ease-out for entrances, no bounce,
  nothing moves without a state change behind it.
- Current moving moment: landing-page probe replay. Report pages: none.

### Inspiration ceiling (use sparingly)
- **Awwwards** (awwwards.com) — for the single signature moment only.
  Award sites optimise for novelty; we optimise for trust.
- **Cosmos** (cosmos.so) — collect instrument/lab/spec-sheet imagery
  to keep the moodboard honest.
- **Refero Styles** (styles.refero.design) — extract tokens from a
  reference site before adapting its pattern.

## Tokens (current, from design-direction.md)
- Paper #faf9f6 / ink #16130e (dark: #0e0d0b / #ece7db)
- Signal teal #0f766e (dark #2dd4bf) — quantum-safe + primary action only
- Rule #e3ded2 (dark #2a2721) — hairlines structure every page
- Geist Sans prose, Geist Mono for every datum and micro-label
- Sharp corners, no shadows except functional focus rings
- Severity: good=teal, info=slate, hygiene=amber, warning=orange,
  critical=red — semantic only, never decorative

## Reviewer checklist (run before shipping any page)
1. No gradients, glassmorphism, sparkle icons, emoji tiles, pill badges
2. No invented numbers, logos, or testimonials — every stat is real
3. One moving moment maximum; motion only on state change
4. Mono for data, sans for prose, uppercase micro-labels for sections
5. Hairline rules instead of shadowed cards; left-aligned, asymmetric
6. Screenshot desktop + mobile + report; review before merging
7. Focus states visible, tap targets >= 44px, AA contrast, dark mode
8. Unknowns stated wherever a score or claim appears
