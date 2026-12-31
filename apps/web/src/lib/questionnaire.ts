import type { ScanReport } from "./api";

export type Draft = { question: string; text: string; evidence: string; review: boolean };

export function draftAnswer(report: ScanReport, question: string): Draft {
  const q = question.toLowerCase();
  const endpoint = report.host + (report.scanned_at ? " on " + report.scanned_at.slice(0, 10) : "");
  const draft = (text: string, evidence: string, review = false) => ({ question, text, evidence, review });
  const unknown = (reason: string) => draft(reason, "Outside the verified scope of this report", true);
  if (/at rest|backup|database|internal|origin|all (systems|services|traffic|data)|policy|compli|certified|soc 2|iso 27001|vendor|supplier|inventory|roadmap|timeline|deadline|end.to.end|fips|audit/.test(q)) {
    return unknown("This endpoint measurement cannot establish an organization-wide control or commitment. Request supporting documentation from the control owner.");
  }
  if (report.inconclusive) {
    return draft("The measurement for " + endpoint + " was inconclusive. Repeat it before asserting support.", "Report verdict", true);
  }
  if (/post.quantum|quantum.safe|hybrid|ml.?kem|\bpqc\b/.test(q)) {
    if (/signature|certificate|signing/.test(q)) return unknown("Key exchange evidence cannot establish post-quantum authentication.");
    const observed = report.quantum_safe_key_exchange;
    const index = report.findings.findIndex((item) => /hybrid key exchange|x25519mlkem/i.test(item.title));
    return draft((observed ? "A verified TLS handshake negotiated X25519MLKEM768 at " :
      "This scan did not observe X25519MLKEM768 at ") + endpoint + ". This result applies only to the tested endpoint and time.",
      index >= 0 ? "Finding " + (index + 1) + " · " + report.findings[index].title : "Report verdict", !observed);
  }
  if (/certificate|issuer|expiry|expiration/.test(q)) {
    const cert = report.certificate;
    if (!cert?.issuer && !cert?.not_after && !cert?.signature_algorithm) return unknown("No certificate details were recorded.");
    const fields = [cert.issuer && "issuer " + cert.issuer, cert.not_after && "expiry " + cert.not_after,
      cert.signature_algorithm && "signature " + cert.signature_algorithm].filter(Boolean);
    return draft("Certificate observed at " + endpoint + " — " + fields.join(", ") + ".", "Certificate details");
  }
  if (/\btls\b|cipher|in transit|https/.test(q)) {
    const probes = report.probes ?? [];
    const versions = [...new Set(probes.filter((p) => p.success && p.version).map((p) => p.version))];
    if (!versions.length) return unknown("No completed TLS version measurements were recorded.");
    const first = probes[0];
    const cipher = first?.success && first.cipher ? " The default handshake negotiated " + first.cipher + "." : "";
    return draft("Completed handshakes at " + endpoint + " included " + versions.join(", ") + "." + cipher +
      " This does not establish the minimum version enforced across services.", "Handshake evidence", /require|minimum|disable|enforce|only/.test(q));
  }
  return unknown("No matching evidence was found. Obtain a response from the responsible team.");
}

export function draftText(drafts: Draft[], id: string) {
  return ["Draft for review · Report " + id, ...drafts.map((row) => [
    row.question, row.review ? "Manual review needed" : "Evidence-based draft", row.text, "Source — " + row.evidence,
  ].join("\n"))].join("\n\n");
}
