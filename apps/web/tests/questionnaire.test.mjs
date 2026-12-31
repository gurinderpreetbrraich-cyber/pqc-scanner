import { test } from "node:test";
import assert from "node:assert/strict";
import { draftAnswer, draftText } from "../src/lib/questionnaire.ts";

const report = {
  host: "api.example.com", scanned_at: "2026-12-30T13:30:00Z", quantum_safe_key_exchange: true,
  findings: [{ title: "Hybrid key exchange observed" }],
  probes: [{ success: true, version: "TLS 1.3" }, { success: false, version: "TLS 1.0" }],
};

test("draft cites observed evidence without claiming a minimum version", () => {
  const tls = draftAnswer(report, "Do you enforce TLS 1.3?");
  assert.equal(tls.review, true);
  assert.match(tls.text, /TLS 1.3/);
  assert.doesNotMatch(tls.text, /TLS 1.0/);
  const pq = draftAnswer(report, "Is hybrid ML-KEM supported?");
  assert.match(pq.evidence, /Finding 1/);
  assert.match(pq.text, /api.example.com on 2026-12-30/);
  assert.match(draftText([pq], "scan-1"), /scan-1/);
});

test("broader controls, missing data and uncertain results need human review", () => {
  for (const question of ["Do you encrypt backups?", "Are all services PQC compliant?", "Who is the certificate issuer?", "Are signatures post-quantum?", "Unrelated question"]) {
    const row = draftAnswer(report, question);
    assert.equal(row.review, true);
    assert.doesNotMatch(row.text, /negotiated X25519/);
  }
  const partial = draftAnswer({ ...report, inconclusive: true }, "Do you support PQC?");
  assert.equal(partial.review, true);
  assert.match(partial.text, /inconclusive/);
});
