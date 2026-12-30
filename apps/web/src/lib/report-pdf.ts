import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { ScanReport } from "./api";

export type Brand = { name: string; color: string; logo?: Uint8Array };

export async function reportPdf(report: ScanReport, brand: Brand) {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const supported = new Set(regular.getCharacterSet());
  const safe = (text: string) => Array.from(text.replace(/\s+/g, " "), (c) =>
    supported.has(c.codePointAt(0)!) ? c : "?").join("");
  const company = brand.name.trim() || "PQC Scanner";
  const hex = /^#[0-9a-f]{6}$/i.test(brand.color) ? brand.color : "#0f766e";
  const channel = (i: number) => parseInt(hex.slice(i, i + 2), 16) / 255;
  const accent = rgb(channel(1), channel(3), channel(5));
  const ink = rgb(0.07, 0.12, 0.17);
  const gray = rgb(0.31, 0.36, 0.41);
  const line = rgb(0.84, 0.87, 0.88);
  const logo = brand.logo ? await doc.embedPng(brand.logo) : undefined;
  doc.setTitle(report.host + " | TLS readiness");
  doc.setAuthor(company);
  const left = 44, width = 507;
  let page: PDFPage;
  let y = 0;
  function start() {
    page = doc.addPage([595, 842]);
    page.drawRectangle({ x: 0, y: 834, width: 595, height: 8, color: accent });
    let x = left;
    if (logo) {
      const size = logo.scaleToFit(76, 32);
      page.drawImage(logo, { x, y: 786 - size.height / 2, ...size });
      x += size.width + 12;
    }
    const name = safe(company);
    const size = Math.min(16, (408 - x) / Math.max(1, bold.widthOfTextAtSize(name, 1)));
    page.drawText(name, { x, y: 781, font: bold, size, color: ink });
    page.drawText("PRIVATE   /   TLS REPORT", { x: 433, y: 782, font: bold, size: 9, color: gray });
    page.drawLine({ start: { x: left, y: 755 }, end: { x: left + width, y: 755 }, color: line });
    y = 723;
  }

  function ensure(space: number) {
    if (y - space < 60) start();
  }
  function paragraph(value: string, size = 11, font: PDFFont = regular, color = gray) {
    let row = "";
    const flush = () => {
      ensure(size + 5);
      page.drawText(row, { x: left, y, font, size, color });
      y -= size + 5;
      row = "";
    };
    for (const word of safe(value).split(" ")) {
      if (row && font.widthOfTextAtSize(row + " " + word, size) > width) flush();
      if (row) row += " ";
      for (const char of word) {
        if (font.widthOfTextAtSize(row + char, size) > width) flush();
        row += char;
      }
    }
    if (row) flush();
  }
  function heading(title: string) {
    ensure(88);
    y -= 15;
    page.drawRectangle({ x: left, y: y + 10, width: 32, height: 3, color: accent });
    y -= 10;
    paragraph(title, 15, bold, ink);
    y -= 5;
  }

  start();
  paragraph("POST-QUANTUM READINESS", 10, bold);
  y -= 5;
  paragraph(report.host, 23, bold, ink);
  if (report.scanned_at) paragraph("Measured " + new Date(report.scanned_at).toUTCString());
  y -= 13;
  paragraph(report.inconclusive ? "Inconclusive · Score withheld" : report.score + "/100   ·   TLS posture", 19, bold, ink);
  paragraph(report.verdict, 12);
  if (!report.inconclusive && report.change?.score_delta != null) {
    const delta = report.change.score_delta;
    paragraph("Change since previous comparable scan   " + (delta > 0 ? "+" : "") + delta + " points");
  }
  y -= 6;
  paragraph("This assessment covers the observed public TLS endpoint. It does not certify the organization or verify internal encryption.");
  if (report.findings.length) {
    heading("Findings and next steps");
    for (const finding of report.findings) {
      ensure(65);
      paragraph(finding.severity.toUpperCase() + "   /   " + finding.title, 11, bold, ink);
      paragraph(finding.evidence);
      if (finding.action) paragraph("Next step — " + finding.action, 11, regular, ink);
      y -= 10;
    }
  }
  if (report.probes?.length) {
    heading("Handshake evidence");
    for (const probe of report.probes) {
      ensure(40);
      paragraph(probe.name, 11, bold, ink);
      paragraph([probe.success ? "Completed" : "Incomplete", probe.version, probe.group, probe.cipher].filter(Boolean).join("   /   "));
      y -= 5;
    }
  }
  const cert = report.certificate;
  if (cert) {
    heading("Certificate");
    for (const [field, value] of [["Subject", cert.subject], ["Issuer", cert.issuer], ["Key", cert.key_detail], ["Signature", cert.signature_algorithm], ["Expires", cert.not_after]]) {
      if (value) paragraph(field + "   /   " + value);
    }
  }
  if (report.unknowns.length) {
    heading("Outside this assessment");
    for (const limit of report.unknowns) paragraph("•  " + limit);
  }
  const pages = doc.getPages();
  pages.forEach((sheet, index) => {
    sheet.drawLine({ start: { x: left, y: 53 }, end: { x: left + width, y: 53 }, color: line });
    sheet.drawText("PQC Scanner   /   Confidential", { x: left, y: 33, font: regular, size: 9, color: gray });
    sheet.drawText((index + 1) + " / " + pages.length, { x: 505, y: 33, font: bold, size: 9, color: gray });
  });
  return doc.save();
}
