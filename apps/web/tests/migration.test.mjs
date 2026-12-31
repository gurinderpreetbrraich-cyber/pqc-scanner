import { test } from "node:test";
import assert from "node:assert/strict";
import { checklist, planSections } from "../src/lib/migration.ts";

test("checklist preserves phase order and finding numbers without copying raw evidence", () => {
  const sections = planSections({ steps: [
    { phase: "Now", owner: "Platform", finding: 2, action: "Enable TLS 1.3." },
    { phase: "Now", owner: "Platform", finding: 1, action: "Review settings." },
    { phase: "Verify", owner: "Security", finding: 0, action: "Repeat the scan." },
  ] }, [
    { title: "X25519MLKEM768 not observed", evidence: "private.example" },
    { title: "TLS 1.3 not negotiated", evidence: "private issuer" },
  ]);
  assert.deepEqual(sections.map(s => s.phase), ["Now", "Verify"]);
  assert.equal(sections[0].items[0].detail.evidence, "private issuer");
  const text = checklist(sections);
  assert.match(text, /Finding 2.*Enable TLS 1.3.*negotiates TLS 1.3.*Finding 1.*negotiated group.*Verify/s);
  assert.doesNotMatch(text, /private|Finding 0/);
});

test("an incomplete report has one verification task and no inferred evidence", () => {
  const sections = planSections({ steps: [
    { phase: "Now", owner: "Platform", finding: 0, action: "Repeat measurement." },
  ] }, []);
  assert.equal(checklist(sections), "Now\n- [ ] Platform — Repeat measurement.");
});
