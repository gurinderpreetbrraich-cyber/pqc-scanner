import type { ScanReport } from "@/lib/api";

const severityStyles: Record<string, string> = {
  good: "text-signal",
  info: "text-zinc-500",
  hygiene: "text-amber-600 dark:text-amber-400",
  warning: "text-orange-600 dark:text-orange-400",
  critical: "text-red-600 dark:text-red-400",
};

function ScoreReadout({ score }: { score: number }) {
  const color = score >= 80 ? "bg-signal" : score >= 50 ? "bg-amber-500" : "bg-red-500";
  return (
    <div className="shrink-0" aria-label={`Score ${score} of 100`}>
      <div className="font-mono text-6xl font-semibold leading-none tracking-tight">
        {score}
        <span className="text-lg font-normal text-zinc-400">/100</span>
      </div>
      <div className="mt-3 h-[3px] w-32 bg-rule" aria-hidden="true">
        <div className={`h-full ${color}`} style={{ width: `${score}%` }} />
      </div>
      <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-500">
        Posture score
      </p>
    </div>
  );
}

export function Report({ report }: { report: ScanReport }) {
  const cert = report.certificate;
  const partial = report.inconclusive;
  const probes = report.probes ?? [];
  const primary = probes[0];
  const observed = probes.filter((probe) => probe.success).length;
  const summary = [
    ["Default handshake", primary?.version ?? "Unconfirmed"],
    ["Negotiated group", primary?.group ?? "Unconfirmed"],
    ["Handshakes completed", probes.length ? `${observed} of ${probes.length}` : "No data"],
  ];
  return (
    <section aria-label={`Scan report for ${report.host}`} className="w-full">
      <div className="flex flex-col gap-6 border-t-2 border-foreground py-6 sm:flex-row sm:items-start sm:gap-8">
        {partial ? (
          <div className="shrink-0 border-l-2 border-amber-500 pl-3">
            <p className="font-mono text-xs uppercase tracking-wider text-amber-800 dark:text-amber-300">Inconclusive</p>
            <p className="mt-1 text-sm">Score withheld</p>
          </div>
        ) : <ScoreReadout score={report.score} />}
        <div className="min-w-0">
          <h2 className="break-all font-mono text-2xl font-semibold tracking-tight">
            {report.host}
          </h2>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{report.verdict}</p>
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
          <span className={`mt-3 block font-mono text-[11px] font-semibold uppercase tracking-[0.14em] ${
            report.quantum_safe_key_exchange
              ? severityStyles.good
              : severityStyles.warning
          }`}>
            {report.quantum_safe_key_exchange
              ? "Hybrid ML-KEM observed"
              : "Hybrid ML-KEM unconfirmed"}
          </span>
        </div>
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

      <h3 className="mt-10 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-500">Findings</h3>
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
                    <td className="px-4 py-2 font-mono text-xs text-zinc-600 dark:text-zinc-400">{p.cipher ?? "—"}</td>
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
              ["OCSP stapling", cert.ocsp_stapled ? "yes" : "no"],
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
