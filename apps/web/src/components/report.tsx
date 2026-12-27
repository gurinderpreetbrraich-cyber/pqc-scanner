import type { ScanReport } from "@/lib/api";

const severityStyles: Record<string, string> = {
  good: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  info: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
  hygiene: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  warning: "bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300",
  critical: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
};

function ScoreRing({ score }: { score: number }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  const color = score >= 80 ? "#059669" : score >= 50 ? "#d97706" : "#dc2626";
  return (
    <div className="relative h-24 w-24 shrink-0" aria-label={`Score ${score} of 100`}>
      <svg viewBox="0 0 84 84" className="h-24 w-24 -rotate-90">
        <circle cx="42" cy="42" r={r} fill="none" strokeWidth="8" className="stroke-zinc-200 dark:stroke-zinc-800" />
        <circle
          cx="42" cy="42" r={r} fill="none" strokeWidth="8" strokeLinecap="round"
          stroke={color} strokeDasharray={c}
          strokeDashoffset={c - (score / 100) * c}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">{score}</span>
        <span className="text-[10px] uppercase tracking-wide text-zinc-500">/ 100</span>
      </div>
    </div>
  );
}

export function Report({ report }: { report: ScanReport }) {
  const cert = report.certificate;
  return (
    <section aria-label={`Scan report for ${report.host}`} className="w-full">
      <div className="flex items-center gap-5">
        <ScoreRing score={report.score} />
        <div className="min-w-0">
          <h2 className="truncate text-xl font-semibold text-zinc-900 dark:text-zinc-50">
            {report.host}
          </h2>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{report.verdict}</p>
          {report.scanned_at && (
            <p className="mt-1 text-xs text-zinc-500">
              Scanned {new Date(report.scanned_at).toLocaleString()}
            </p>
          )}
          <span className={`mt-2 inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${
            report.quantum_safe_key_exchange
              ? severityStyles.good
              : severityStyles.warning
          }`}>
            {report.quantum_safe_key_exchange
              ? "Hybrid ML-KEM key exchange"
              : "Classical key exchange only"}
          </span>
        </div>
      </div>

      <h3 className="mt-8 font-semibold text-zinc-900 dark:text-zinc-50">Findings</h3>
      <ul className="mt-3 space-y-3">
        {report.findings.map((f) => (
          <li key={f.title} className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${severityStyles[f.severity] ?? severityStyles.info}`}>
                {f.severity}
              </span>
              <span className="font-medium text-zinc-900 dark:text-zinc-50">{f.title}</span>
            </div>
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
          <h3 className="mt-8 font-semibold text-zinc-900 dark:text-zinc-50">Probe evidence</h3>
          <div className="mt-3 overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
            <table className="w-full text-left text-sm">
              <thead className="bg-zinc-50 text-zinc-500 dark:bg-zinc-900">
                <tr>
                  <th className="px-4 py-2 font-medium">Probe</th>
                  <th className="px-4 py-2 font-medium">Result</th>
                  <th className="px-4 py-2 font-medium">TLS</th>
                  <th className="px-4 py-2 font-medium">Cipher</th>
                </tr>
              </thead>
              <tbody>
                {report.probes.map((p) => (
                  <tr key={p.name} className="border-t border-zinc-200 dark:border-zinc-800">
                    <td className="px-4 py-2 text-zinc-700 dark:text-zinc-300">{p.name}</td>
                    <td className="px-4 py-2">
                      <span className={p.success ? "text-emerald-600 dark:text-emerald-400" : "text-zinc-400"}>
                        {p.success ? "accepted" : "rejected"}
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
          <h3 className="mt-8 font-semibold text-zinc-900 dark:text-zinc-50">Certificate</h3>
          <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-3 rounded-xl border border-zinc-200 p-4 text-sm sm:grid-cols-3 dark:border-zinc-800">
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

      <h3 className="mt-8 font-semibold text-zinc-900 dark:text-zinc-50">What this scan cannot prove</h3>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-zinc-600 dark:text-zinc-400">
        {report.unknowns.map((u) => (
          <li key={u}>{u}</li>
        ))}
      </ul>
    </section>
  );
}
