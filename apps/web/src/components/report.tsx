"use client";

import { Highlight } from "./console";
import type { ScanReport } from "@/lib/api";

const severityStyles: Record<string, string> = {
  good: "text-signal",
  info: "text-zinc-500",
  hygiene: "text-amber-600 dark:text-amber-400",
  warning: "text-orange-600 dark:text-orange-400",
  critical: "text-red-600 dark:text-red-400",
};

export function Report({ report, planning = false }: { report: ScanReport; planning?: boolean }) {
  const cert = report.certificate;
  const partial = report.inconclusive || report.score == null;
  const priority = ["critical", "warning", "hygiene", "info"]
    .map(level => report.findings.find(f => f.severity === level && f.action))
    .find(Boolean);
  const probes = report.probes ?? [];
  const primary = probes[0];
  const observed = probes.filter((probe) => probe.success).length;
  const summary = [
    ["Default handshake", primary?.version ?? "Unconfirmed"],
    ["Negotiated group", primary?.group ?? "Unconfirmed"],
    ["Handshakes completed", probes.length ? `${observed} of ${probes.length}` : "No data"],
  ];
  return (
    <section aria-label={`Scan report for ${report.host}`} className="report">
      <h2 className="heading">{report.host}</h2>
      <Highlight report label="TLS posture score" value={partial ? undefined : report.score} total={100}
        caption={partial ? "Inconclusive · Score withheld" : report.quantum_safe_key_exchange ? "Hybrid ML-KEM observed" : "Hybrid ML-KEM unconfirmed"}>
        <small>↳ Recommended action</small>
        <div>
          <h3>{partial ? "Verify the endpoint" : priority?.title || "Review the evidence"}</h3>
          <p>{partial ? "Review the incomplete probes and retry before drawing conclusions." : priority?.action || report.verdict}</p>
        </div>
        {planning ? <button className="cta" onClick={() => {
          const plan = document.querySelector<HTMLDetailsElement>("#migration-plan");
          if (plan) { plan.open = true; plan.querySelector("summary")?.focus(); plan.scrollIntoView(); }
        }}>Open migration plan ↗</button> : <a className="cta" href="#findings">View findings ↓</a>}
      </Highlight>
      <div className="mb-6">
          <p className="font-medium">{report.verdict}</p>
          {report.scanned_at && (
            <p className="mt-1 font-mono text-xs text-zinc-500">
              Scanned {new Date(report.scanned_at).toISOString().slice(0, 16).replace("T", " ")} UTC
            </p>
          )}
          {!partial && report.change && (
            <p className={`mt-3 font-mono text-[11px] uppercase tracking-[0.14em] ${
              report.change.regression
                ? "text-red-600 dark:text-red-400"
                : "text-zinc-500"
            }`}>
              {report.change.regression ? "Regression" : "Change"} since{" "}
              {report.change.previous_scanned_at?.slice(0, 10)}: score{" "}
              {(report.change.score_delta ?? 0) >= 0 ? "+" : ""}
              {report.change.score_delta}
              {report.change.quantum_safe_change !== "unchanged" &&
                ` · hybrid observation ${report.change.quantum_safe_change}`}
            </p>
          )}
      </div>

      <dl className="grid divide-y divide-rule border border-rule bg-foreground/[0.025] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {summary.map(([label, value]) => (
          <div key={label} className="flex items-center justify-between gap-2 p-4 sm:block">
            <dt className="text-xs text-zinc-600 dark:text-zinc-400">{label}</dt>
            <dd className="break-all font-mono text-sm font-semibold sm:mt-2">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-400">
        This report covers one public TLS endpoint. The connection to the origin and internal systems remain unverified.
      </p>

      <h3 id="findings" className="mt-10 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-500">Findings</h3>
      <ul className="mt-2">
        {report.findings.map((f) => (
          <li key={f.title} className="break-inside-avoid border-b border-rule py-4 first:pt-0">
            <p className={`font-mono text-[11px] font-semibold uppercase tracking-[0.14em] ${severityStyles[f.severity] ?? severityStyles.info}`}>
              {f.severity}
            </p>
            <p className="mt-1 font-medium">{f.title}</p>
            <p className="mt-1.5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">{f.evidence}</p>
            {f.action && (
              <p className="mt-1.5 text-sm text-zinc-700 dark:text-zinc-300">
                <span className="font-medium">Action:</span> {f.action}
              </p>
            )}
          </li>
        ))}
      </ul>

      {report.probes && report.probes.length > 0 && (
        <>
          <h3 className="mt-10 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-500">Probe evidence</h3>
          <div tabIndex={0} role="region" aria-label="TLS probe results" className="mt-3 overflow-x-auto border border-rule print:overflow-visible">
            <table className="w-full text-left text-sm print:table-fixed print:break-all print:text-xs">
              <thead className="font-mono text-[11px] uppercase tracking-[0.14em] text-zinc-500">
                <tr>
                  <th className="px-4 py-2 font-medium">Probe</th>
                  <th className="px-4 py-2 font-medium">Result</th>
                  <th className="px-4 py-2 font-medium">TLS</th>
                  <th className="px-4 py-2 font-medium">Group</th>
                  <th className="px-4 py-2 font-medium">Cipher</th>
                </tr>
              </thead>
              <tbody>
                {report.probes.map((p) => (
                  <tr key={p.name} className="border-t border-rule">
                    <td className="px-4 py-2 text-zinc-700 dark:text-zinc-300">{p.name}</td>
                    <td className="px-4 py-2">
                      <span className={p.success ? "text-signal" : "text-zinc-600 dark:text-zinc-400"}>
                        {p.success ? "Completed" : "Incomplete"}
                      </span>
                    </td>
                    <td className="px-4 py-2 text-zinc-600 dark:text-zinc-400">{p.version ?? "—"}</td>
                    <td className="px-4 py-2 font-mono text-xs text-zinc-600 dark:text-zinc-400">{p.group ?? "—"}</td>
                    <td className="px-4 py-2 font-mono text-xs">{p.cipher ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {cert && (
        <>
          <h3 className="mt-10 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-500">Certificate</h3>
          <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-4 border border-rule p-5 text-sm sm:grid-cols-3">
            {[
              ["Key", `${cert.public_key_algorithm ?? ""} ${cert.key_detail ?? ""}`.trim()],
              ["Signature", cert.signature_algorithm],
              ["Issuer", cert.issuer],
              ["Expires in", cert.days_to_expiry != null ? `${cert.days_to_expiry} days` : undefined],
              ["Chain length", cert.chain_length],
              ["OCSP stapling", cert.ocsp_stapled == null ? undefined : cert.ocsp_stapled ? "yes" : "no"],
              ["SCTs", cert.sct_count],
            ].filter(([, v]) => v !== undefined && v !== "").map(([k, v]) => (
              <div key={k as string}>
                <dt className="text-xs uppercase tracking-wide text-zinc-500">{k}</dt>
                <dd className="mt-0.5 break-words text-zinc-800 dark:text-zinc-200">{v}</dd>
              </div>
            ))}
          </dl>
        </>
      )}

      <h3 className="mt-10 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-500">What this scan cannot prove</h3>
      <ul className="mt-3 space-y-2 text-sm text-zinc-600 dark:text-zinc-400">
        {report.unknowns.map((u) => (
          <li key={u} className="flex gap-3">
            <span className="font-mono text-signal" aria-hidden="true">—</span>
            <span>{u}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
