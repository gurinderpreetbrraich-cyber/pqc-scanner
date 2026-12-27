"use client";

import { useState } from "react";

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8080";

export function WatchForm({ host }: { host: string }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "working" | "done" | "error">("idle");
  const [message, setMessage] = useState("");

  async function subscribe(e: React.FormEvent) {
    e.preventDefault();
    setState("working");
    try {
      const res = await fetch(`${API_BASE}/v1/watches`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ host, email: email.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Subscription failed");
      setState("done");
      setMessage(data.message ?? "Check your email to confirm.");
    } catch (err) {
      setState("error");
      setMessage(err instanceof Error ? err.message : "Subscription failed");
    }
  }

  return (
    <section className="mt-12 border border-rule p-5 print:hidden">
      <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
        Weekly re-scan · regression alerts
      </h3>
      <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
        We re-scan <span className="font-mono">{host}</span> every week and
        email you only if posture regresses — score drop or ML-KEM lost.
        Double opt-in; unsubscribe in every alert.
      </p>
      {state === "done" ? (
        <p role="status" className="mt-4 font-mono text-sm text-signal">{message}</p>
      ) : (
        <form onSubmit={subscribe} className="mt-4 flex flex-col gap-3 sm:flex-row">
          <label className="sr-only" htmlFor="watch-email">Email for alerts</label>
          <input
            id="watch-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            className="min-w-0 flex-1 border border-rule bg-transparent px-4 py-3 font-mono text-base outline-none transition-colors placeholder:text-zinc-400 focus:border-signal focus:ring-2 focus:ring-signal/30"
          />
          <button
            type="submit"
            disabled={state === "working"}
            className="shrink-0 bg-signal px-5 py-3 font-mono text-sm font-semibold uppercase tracking-[0.12em] text-white transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal disabled:opacity-50 dark:text-zinc-950"
          >
            {state === "working" ? "Subscribing…" : "Watch this domain"}
          </button>
        </form>
      )}
      {state === "error" && (
        <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400">{message}</p>
      )}
    </section>
  );
}
