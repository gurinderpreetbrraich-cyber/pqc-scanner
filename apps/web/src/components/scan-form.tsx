"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createScan } from "@/lib/api";

type State = "idle" | "working" | "done" | "error";

export function ScanForm() {
  const [host, setHost] = useState("");
  const [state, setState] = useState<State>("idle");
  const [message, setMessage] = useState("");
  const router = useRouter();

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const target = host.trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
    if (!target) {
      setState("error");
      setMessage("Enter a domain such as example.com.");
      return;
    }
    setState("working");
    setMessage(`Scanning ${target}…`);
    try {
      const { scan_id } = await createScan(target);
      router.push(`/scans/${scan_id}`);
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
        <div className="flex flex-col gap-3 sm:flex-row">
          <label className="sr-only" htmlFor="host">
            Domain to scan
          </label>
          <input
            id="host"
            required
            spellCheck={false}
            autoCapitalize="none"
            value={host}
            onChange={(e) => setHost(e.target.value)}
            placeholder="yourcompany.com"
            inputMode="url"
            autoComplete="off"
            className="min-w-0 flex-1 border border-rule bg-transparent px-4 py-3.5 font-mono text-base outline-none transition-colors placeholder:text-zinc-400 focus:border-signal focus:ring-2 focus:ring-signal/30"
          />
          <button
            type="submit"
            disabled={state === "working"}
            className="shrink-0 bg-signal px-5 py-3.5 font-mono text-sm font-semibold uppercase tracking-[0.12em] text-white transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal disabled:opacity-50 dark:text-zinc-950"
          >
            {state === "working" ? "Scanning…" : "Run free scan"}
          </button>
        </div>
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

    </div>
  );
}
