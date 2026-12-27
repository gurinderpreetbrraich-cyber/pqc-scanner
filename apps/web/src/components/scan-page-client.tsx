"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getScan, type ScanReport } from "@/lib/api";
import { Report } from "@/components/report";

export function ScanPageClient({ scanId }: { scanId: string }) {
  const [report, setReport] = useState<ScanReport | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      for (let i = 0; i < 60 && !cancelled; i++) {
        try {
          const result = await getScan(scanId);
          if (result.status === "complete") {
            if (!cancelled) setReport(result);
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
        <Link href="/" className="text-sm text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-50">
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
              className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm dark:border-zinc-700"
            >
              {copied ? "Copied" : "Copy link"}
            </button>
            <button
              onClick={() => window.print()}
              className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm dark:border-zinc-700"
            >
              Print / PDF
            </button>
          </div>
        )}
      </div>

      <div className="mt-8">
        {report ? (
          <Report report={report} />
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
