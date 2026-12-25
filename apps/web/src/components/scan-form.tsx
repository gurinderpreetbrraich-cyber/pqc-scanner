"use client";

import { useState } from "react";
import { createScan } from "@/lib/api";

export function ScanForm() {
  const [host, setHost] = useState("");
  const [state, setState] = useState<"idle" | "working" | "done" | "error">(
    "idle",
  );
  const [message, setMessage] = useState("");

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const target = host.trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
    if (!target) return;
    setState("working");
    setMessage("");
    try {
      const { scan_id } = await createScan(target);
      setState("done");
      setMessage(`Scan queued for ${target}. Report ID: ${scan_id}`);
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
    <form onSubmit={onSubmit} className="w-full max-w-xl">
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
      {message && (
        <p
          role="status"
          className={`mt-3 rounded-lg px-4 py-3 text-sm ${
            state === "error"
              ? "bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-200"
              : "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
          }`}
        >
          {message}
        </p>
      )}
    </form>
  );
}
