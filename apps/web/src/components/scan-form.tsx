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
        <svg
          width="23"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth="1.7"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="10" />
          <ellipse cx="12" cy="12" rx="4.5" ry="10" />
          <path d="M2 12h20" />
        </svg>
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
          aria-describedby="note"
        />
        <button type="submit" disabled={state === "working"} className="btn">
          {state === "working" ? "Scanning…" : "Run free scan"}
        </button>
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
