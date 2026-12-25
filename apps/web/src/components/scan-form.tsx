"use client";

import { useState } from "react";
import { createScan, getScan, type ScanReport } from "@/lib/api";

type State = "idle" | "working" | "done" | "error";

export function ScanForm() {
  const [host, setHost] = useState("");
  const [state, setState] = useState<State>("idle");
  const [message, setMessage] = useState("");
  const [report, setReport] = useState<ScanReport | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const target = host.trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
    if (!target) return;
    setState("working");
    setMessage(`Scanning ${target}…`);
    setReport(null);
    try {
      const { scan_id } = await createScan(target);
      for (let i = 0; i < 40; i++) {
        await new Promise((r) => setTimeout(r, 1500));
        const result = await getScan(scan_id);
        if (result.status === "complete") {
          setReport(result);
          setState("done");
          setMessage("");
          return;
        }
        if (result.status === "failed") {
          throw new Error(
            "Scan failed — the host may not accept TLS connections on port 443.",
          );
        }
      }
      throw new Error("Scan timed out. Please try again.");
    } catch (err) {
      setState("error");
      setMessage(
        err instanceof Error
          ? err.message
          : "Something went wrong. Is the API running?",
      );
    }
  }

  return (
    <div className="w-full max-w-xl">
      <form onSubmit={onSubmit}>
        <div className="flex gap-2">
          <label className="sr-only" htmlFor="host">
            Domain to scan
          </label>
          <input
            id="host"
            value={host}
            onChange={(e) => setHost(e.target.value)}
            placeholder="yourcompany.com"
            inputMode="url"
            autoComplete="off"
            className="min-w-0 flex-1 rounded-lg border border-zinc-300 bg-white px-4 py-3 text-base text-zinc-900 placeholder-zinc-400 outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50 dark:focus:border-zinc-100"
          />
          <button
            type="submit"
            disabled={state === "working"}
            className="shrink-0 rounded-lg bg-zinc-900 px-5 py-3 font-medium text-white transition hover:bg-zinc-700 disabled:opacity-50 dark:bg-zinc-50 dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            {state === "working" ? "Scanning…" : "Run free scan"}
          </button>
        </div>
        <p className="mt-2 text-sm text-zinc-500">
          Only scan domains you own or are authorised to assess.
        </p>
      </form>

      {message && (
        <p
          role="status"
          className={`mt-3 rounded-lg px-4 py-3 text-sm ${
            state === "error"
              ? "bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-200"
              : "bg-zinc-100 text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
          }`}
        >
          {message}
        </p>
      )}

      {report && (
        <section
          aria-label={`Scan report for ${report.host}`}
          className="mt-6 rounded-xl border border-zinc-200 p-5 dark:border-zinc-800"
        >
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="font-semibold text-zinc-900 dark:text-zinc-50">
              {report.host}
            </h2>
            <p className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">
              {report.score}
              <span className="text-sm font-normal text-zinc-500">/100</span>
            </p>
          </div>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            {report.verdict}
          </p>
          <ul className="mt-4 space-y-3">
            {report.findings.map((f) => (
              <li key={f.title} className="text-sm">
                <span className="font-semibold uppercase tracking-wide text-zinc-500">
                  {f.severity}
                </span>{" "}
                <span className="font-medium text-zinc-900 dark:text-zinc-50">
                  {f.title}
                </span>
                <span className="block text-zinc-600 dark:text-zinc-400">
                  {f.evidence}
                  {f.action ? ` Action: ${f.action}` : ""}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs text-zinc-500">
            Unknowns: {report.unknowns.join("; ")}
          </p>
        </section>
      )}
    </div>
  );
}
