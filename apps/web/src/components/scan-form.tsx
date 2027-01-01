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
    const target = host
      .trim()
      .replace(/^https?:\/\//, "")
      .replace(/\/.*$/, "");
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
        <div className="scan-field flex items-center gap-2">
          <label className="sr-only" htmlFor="host">
            Domain to scan
          </label>
          <svg
            width="21"
            height="21"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            className="ml-3 shrink-0 text-zinc-400"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="10" />
            <ellipse cx="12" cy="12" rx="4.5" ry="10" />
            <path d="M2 12h20" />
          </svg>
          <input
            aria-describedby="scope"
            id="host"
            required
            spellCheck={false}
            autoCapitalize="none"
            value={host}
            onChange={(e) => setHost(e.target.value)}
            placeholder="example.com"
            inputMode="url"
            autoComplete="off"
            className="min-w-0 flex-1 bg-transparent px-1 py-3 text-base outline-none placeholder:text-zinc-400"
          />
          <button
            type="submit"
            disabled={state === "working"}
            className="primary"
          >
            {state === "working" ? "Scanning…" : "Run free scan"}{" "}
            <span aria-hidden="true">→</span>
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
