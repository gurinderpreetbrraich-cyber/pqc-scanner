# Design direction — PQC Readiness Scanner

## Point of view
A precision instrument, not a marketing site. The product produces
evidence; the interface should feel like a lab readout: measured,
exact, calm. Trust through precision, not gloss.

## Rules
- One signal colour: deep teal (#0f766e light / #2dd4bf dark) used only
  for quantum-safe / primary action. Everything else is ink on paper.
- Warm paper background (#faf9f6), near-black ink (#16130e). No pure
  white, no gradients, no glassmorphism, no stock illustration.
- Typography does the work: Geist Sans for prose, Geist Mono for every
  datum (hostnames, ciphers, scores, labels). Uppercase mono micro-labels
  with letter-spacing mark sections like instrument engraving.
- Hairline rules (1px, low-contrast) structure the page; avoid cards
  with heavy shadows. Data sits in ruled rows, like a spec sheet.
- Left-aligned, asymmetric layout. Generous whitespace above sections,
  tight spacing inside data groups.
- Motion: none decorative. Only state feedback (focus rings, button
  press, loading). Respect prefers-reduced-motion.
- Severity colours are muted and semantic only: good=teal, info=slate,
  hygiene=amber, warning=orange, critical=red. Never decorative.
- Every number shown must be real (no fake stats, no invented logos).
- Focus states always visible; tap targets >= 44px; AA contrast.
