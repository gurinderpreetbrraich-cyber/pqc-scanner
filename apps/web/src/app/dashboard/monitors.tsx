"use client";

import { useEffect, useState } from "react";
import type { components } from "@/lib/api-types";
import { workspaceRequest, type Token } from "@/lib/workspace";

type Monitor = components["schemas"]["Monitor"];
const states = {
  scheduled: "First check pending",
  running: "Checking now",
  regression: "Regression detected",
  baseline: "Baseline recorded",
  stable: "No regression",
  retry: "Retry pending",
};

export function Monitors({ getToken, orgId, admin, open, preferences }: {
  preferences?: components["schemas"]["Preferences"];
  getToken: Token; orgId?: string; admin: boolean; open: (id: string) => void;
}) {
  const [items, setItems] = useState<Monitor[]>([]);
  const [host, setHost] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [version, refresh] = useState(0);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      try {
        const list = await workspaceRequest<Monitor[]>(getToken, "", { signal, orgId, monitor: true });
        if (!signal.aborted) {
          setItems(list);
          setReady(true);
          setError("");
        }
      } catch {
        if (!signal.aborted) {
          setReady(false);
          setItems([]);
          setError("Could not load private monitoring.");
        }
      }
    }
    void load();
    const timer = setInterval(load, 60000);
    return () => { clearInterval(timer); controller.abort(); };
  }, [getToken, orgId, version]);

  async function update(id?: string) {
    if (busy || (!id && !host.trim())) return;
    setBusy(true);
    try {
      await workspaceRequest<void>(getToken, id ? "/" + encodeURIComponent(id) : "", {
        orgId, monitor: true, remove: Boolean(id), host: id ? undefined : host.trim(),
      });
      if (!id) setHost("");
      refresh((n) => n + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Monitor update failed.");
    } finally {
      setBusy(false);
    }
  }

  const notices = items.filter((m) =>
    (m.state === "regression" && preferences?.regressions) ||
    (m.state === "retry" && preferences?.retries));
  return (
    <section aria-label="Private monitoring" className="my-6 border border-rule bg-signal/[0.03] p-5">
      <div className="flex items-center justify-between gap-4">
        <h2 className="font-semibold">Weekly monitoring</h2>
        <button className="text-sm text-signal hover:underline" onClick={() => refresh((n) => n + 1)}>Refresh status</button>
      </div>
      <p className="mt-1 text-sm text-foreground/70">Choose notification banners in Settings. The first check runs on the next hourly scheduler tick.</p>
      {admin && ready && (
        <form className="mt-4 flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); void update(); }}>
          <input className="min-w-0 flex-1 border border-rule bg-background px-3 py-2" value={host}
            aria-label="Authorized domain to monitor" placeholder="Authorized domain" onChange={(e) => setHost(e.target.value)}
            autoCapitalize="none" autoComplete="off" required />
          <button className="border border-signal px-4 py-2 text-sm font-semibold text-signal disabled:opacity-50" disabled={busy || !host.trim()}>Start monitoring</button>
        </form>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-300">{error}</p>}
      {ready && !items.length && <p className="mt-4 text-sm">No domains monitored yet.</p>}
      {notices.length > 0 && (
        <div role="status" className="mt-4 border-l-2 border-amber-500 bg-amber-500/10 p-3 text-sm">
          <strong>Monitoring notifications</strong>
          {notices.map((m) => <p className="break-all" key={m.id}>{m.host} · {states[m.state]}</p>)}
        </div>
      )}
      <ul>
        {items.map((item) => (
          <li key={item.id} className="mt-4 flex flex-wrap items-center gap-4 border-t border-rule pt-4 text-sm">
            <div className="mr-auto min-w-0">
              <p className="break-all font-semibold">{item.host}</p>
              <p className={item.state === "regression" ? "font-semibold text-red-700 dark:text-red-300" : "text-foreground/75"}>
                {states[item.state]}
                {item.state !== "running" && item.state !== "scheduled" && " · Due " + new Date(item.next_run).toLocaleString()}
              </p>
            </div>
            {item.scan_id && <button className="text-signal hover:underline" onClick={() => open(item.scan_id!)}>View report</button>}
            {admin && <button className="hover:underline" disabled={busy} onClick={() => {
              if (window.confirm("Stop weekly checks for " + item.host + "? Existing reports will remain.")) void update(item.id);
            }}>Stop</button>}
          </li>
        ))}
      </ul>
    </section>
  );
}
