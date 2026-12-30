import { test } from "node:test";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import { reportPdf } from "../src/lib/report-pdf.ts";

const report = {
  host: "api.example.com", verdict: "Hybrid observed", score: 92, findings: [],
  unknowns: ["Origin connection"], scanned_at: "2026-12-30T12:00:00Z",
  probes: [{ name: "Default", success: true, group: "X25519MLKEM768" }],
};
const brand = { name: "Example Labs", color: "#16705f" };

test("report includes company metadata and a printable page", async () => {
  const doc = await PDFDocument.load(await reportPdf(report, brand));
  assert.equal(doc.getAuthor(), brand.name);
  assert.ok(doc.getTitle().includes(report.host));
  assert.equal(doc.getPageCount(), 1);
});

test("long reports and unbroken evidence paginate", async () => {
  const findings = Array.from({length: 20}, () => ({
    severity: "info", title: "Certificate", evidence: "x".repeat(250), action: "Review",
  }));
  const doc = await PDFDocument.load(await reportPdf({ ...report, findings, inconclusive: true }, brand));
  assert.ok(doc.getPageCount() > 1);
});
