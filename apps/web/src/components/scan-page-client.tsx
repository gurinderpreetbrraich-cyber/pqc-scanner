"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getScan, getDomainHistory, type ScanReport, type DomainHistory } from "@/lib/api";
import { Report } from "@/components/report";
import { WatchForm } from "@/components/watch-form";

export function ScanPageClient({ scanId }: { scanId: string }) {
  const [report, setReport] = useState<ScanReport | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [history, setHistory] = useState<DomainHistory | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      for (let i = 0; i < 60 && !cancelled; i++) {
        try {
          const result = await getScan(scanId);
          if (result.status === "complete") {
            if (!cancelled) {
              setReport(result);
              getDomainHistory(result.host)
                .then((h) => { if (!cancelled) setHistory(h); })
                .catch(() => {});
            }
            return;
          }
          if (result.status === "failed") {
            if (!cancelled) setError("This scan failed — the host may not accept TLS on port 443.");
            return;
          }
        } catch {
          if (!cancelled) setError("Could not load this scan. It may not exist, or the API is waking up — refresh in a minute.");
          return;
        }
        await new Promise((r) => setTimeout(r, 2000));
      }
      if (!cancelled) setError("Scan is taking unusually long. Refresh to check again.");
    })();
    return () => { cancelled = true; };
  }, [scanId]);

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
      <div className="flex items-center justify-between print:hidden">
        <Link href="/" className="font-mono text-[11px] uppercase tracking-[0.12em] text-zinc-500 hover:text-signal">
          ← Run another scan
        </Link>
        {report && (
          <div className="flex gap-2">
            <button
              onClick={async () => {
                await navigator.clipboard.writeText(window.location.href);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
              className="border border-rule px-3 py-2 font-mono text-[11px] uppercase tracking-[0.12em] transition-colors hover:border-signal hover:text-signal focus-visible:outline-2 focus-visible:outline-signal"
            >
              {copied ? "Copied" : "Copy link"}
            </button>
            <button
              onClick={() => window.print()}
              className="border border-rule px-3 py-2 font-mono text-[11px] uppercase tracking-[0.12em] transition-colors hover:border-signal hover:text-signal focus-visible:outline-2 focus-visible:outline-signal"
            >
              Print / PDF
            </button>
          </div>
        )}
      </div>

      <div className="mt-8">
        {report ? (
          <>
            <Report report={report} />
            <WatchForm host={report.host} />
            {history && history.scans.length > 1 && (
              <section className="mt-12 print:hidden">
                <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
                  History · {history.host}
                </h3>
                <div className="mt-3">
                  {history.scans.map((entry) => (
                    <a
                      key={entry.scan_id}
                      href={`/scans/${entry.scan_id}`}
                      className={`grid grid-cols-[1fr_auto_auto] gap-4 border-b border-rule py-3 font-mono text-sm transition-colors hover:text-signal ${
                        entry.scan_id === scanId ? "text-signal" : ""
                      }`}
                    >
                      <span>{entry.created_at.slice(0, 16).replace("T", " ")} UTC</span>
                      <span>{entry.score != null ? `${entry.score}/100` : entry.status}</span>
                      <span className={entry.quantum_safe_key_exchange ? "text-signal" : "text-amber-600 dark:text-amber-400"}>
                        {entry.quantum_safe_key_exchange == null
                          ? "—"
                          : entry.quantum_safe_key_exchange
                            ? "ML-KEM"
                            : "classical"}
                      </span>
                    </a>
                  ))}
                </div>
              </section>
            )}
          </>
        ) : error ? (
          <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">
            {error}
          </p>
        ) : (
          <p role="status" className="text-zinc-500">
            Scanning… the free API may take up to a minute to wake.
          </p>
        )}
      </div>
    </main>
  );
}
