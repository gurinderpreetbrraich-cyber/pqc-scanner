"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Monitors } from "./monitors";
import { Report } from "@/components/report";
import type { ScanReport } from "@/lib/api";
import { overview, workspaceRequest, type Entry, type Token } from "@/lib/workspace";
import { SettingsPanel, useSettings } from "./settings-panel";
import { ReportTools } from "./report-tools";
import { ExportReport } from "./export-report";

const label = "font-mono text-[11px] uppercase tracking-[0.13em]";
const input = "min-w-0 border border-rule bg-background px-3 py-2.5 focus-visible:outline-2 focus-visible:outline-signal";
const action = "font-medium text-signal underline-offset-4 hover:underline disabled:opacity-50";

function message(error: unknown) {
  return error instanceof Error && !(error instanceof TypeError)
    ? error.message
    : "Connection interrupted. Check your network and retry.";
}

function result(row: Entry) {
  if (row.status !== "complete") return row.status;
  if (row.inconclusive) return "Inconclusive";
  return row.quantum_safe_key_exchange ? "Hybrid observed" : "Unconfirmed";
}

export function Workspace({ getToken, account, orgId, role }: {
  getToken: Token; account: ReactNode; orgId?: string; role: string;
}) {
  const settings = useSettings(getToken, orgId);
  const admin = role === "admin" || role === "owner";
  const canScan = admin || role === "analyst";
  const [rows, setRows] = useState<Entry[] | null>(null);
  const [host, setHost] = useState("");
  const [query, setQuery] = useState("");
  const [version, refresh] = useState(0);
  const [loadingError, setLoadingError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [busy, setBusy] = useState(false);
  const [selected, select] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const data = await workspaceRequest<{ scans: Entry[] }>(getToken, "", { signal, orgId });
        if (signal.aborted) return;
        setRows(data.scans);
        setLoadingError("");
        if (data.scans.some((row) => ["queued", "running"].includes(row.status))) {
          timer = setTimeout(load, 3000);
        }
      } catch (error) {
        if (!signal.aborted) {
          setRows(null);
          setLoadingError(message(error));
        }
      }
    }
    void load();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [getToken, version, orgId]);

  async function start(event: React.FormEvent) {
    event.preventDefault();
    if (!host.trim() || busy) return;
    setBusy(true);
    setSubmitError("");
    try {
      await workspaceRequest(getToken, "", { host: host.trim(), orgId });
      setQuery("");
      setHost("");
      refresh((n) => n + 1);
    } catch (error) {
      setSubmitError(message(error));
    } finally {
      setBusy(false);
    }
  }

  const stats = overview(rows ?? []);
  const filtered = rows?.filter((row) => row.host.includes(query.trim().toLowerCase()));

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6 pt-9 sm:pt-14 print:hidden">
        <div>
          <p className={label + " mb-2 text-signal"}>{orgId ? "Team" : "Personal"} · {role}</p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Workspace overview</h1>
        </div>
        {account}
      </div>
      {loadingError ? (
        <div role="alert">{loadingError} <button className={action} onClick={() => refresh((n) => n + 1)}>Retry</button></div>
      ) : !rows ? (
        <p role="status">Loading private scans…</p>
      ) : selected ? (
        <PrivateReport canScan={canScan} settings={settings.data} orgId={orgId} key={selected} id={selected} getToken={getToken} back={() => select(null)} />
      ) : (
        <>
          <SettingsPanel settings={settings} admin={admin} canScan={canScan} getToken={getToken} orgId={orgId}
            hasReport={rows.some((row) => row.status === "complete")} />
          {rows.length > 0 && (
              <dl className="my-8 grid divide-y divide-rule border border-rule sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                {[
                  ["Domains", stats.hosts, "Distinct hosts in recent scans"],
                  ["Hybrid observed", stats.comparable ? stats.observed + " / " + stats.comparable : "—", "Latest comparable results only"],
                  ["Needs retry", stats.retry, "Failed or inconclusive results"],
                ].map(([name, value, note]) => (
                  <div className="grid grid-cols-[1fr_auto] items-center gap-1 p-5 sm:block" key={name}>
                    <dt className={label}>{name}</dt>
                    <dd className="row-span-2 font-mono text-3xl font-semibold text-signal sm:my-3 sm:text-4xl">{value}</dd>
                    <dd className="text-xs text-foreground/70">{note}</dd>
                  </div>
                ))}
              </dl>
          )}
          {canScan ? <div className="surface mb-8 grid gap-5 p-6 lg:grid-cols-[1fr_1.25fr] lg:items-center">
            <div>
              <h2 className="text-lg font-semibold">Run a private scan</h2>
              <p className="mt-1 text-sm text-foreground/70">Only scan domains you own or have permission to assess. Results stay in your workspace.</p>
            </div>
            <form onSubmit={start} className="flex min-w-0 flex-col gap-2 sm:flex-row">
              <input id="private-domain" className={input + " flex-1"} aria-label="Domain to scan privately" value={host} required placeholder="api.example.com" autoCapitalize="none" autoComplete="off" spellCheck={false} onChange={(e) => setHost(e.target.value)} disabled={busy} />
              <button className="bg-signal px-5 py-3 text-sm font-semibold text-white disabled:opacity-50 dark:text-zinc-950" disabled={busy || !host.trim()}>{busy ? "Starting…" : "Scan privately"}</button>
            </form>
          </div> : <p className="border-y border-rule py-4 text-sm">Read-only access. You can view and export team reports.</p>}
          {submitError && <p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-300">{submitError}</p>}
          {rows.length === 0 ? (
            <div className="my-12 border border-dashed border-rule px-6 py-16 text-center">
              <h2 className="text-xl font-semibold">Your first report will appear here</h2>
              <p className="mt-2 text-sm text-foreground/70">Reports from this workspace will appear here. Public scans remain separate.</p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="mr-auto text-xl font-semibold">Recent scans</h2>
                <button className={action + " text-sm"} onClick={() => refresh((n) => n + 1)}>Refresh</button>
                <input aria-label="Filter by domain" placeholder="Filter by domain" className={input + " w-full text-sm sm:w-48"} value={query} onChange={(e) => setQuery(e.target.value)} />
              </div>
              <p className="my-3 text-xs text-foreground/70" role="status">Showing {filtered?.length} of {rows.length} scans{rows.length === 50 && " · Latest 50 only"}</p>
              <ul className="surface px-4">
                {filtered?.map((row) => (
                  <li key={row.scan_id} className="border-b border-rule last:border-0">
                    <button disabled={row.status !== "complete"} onClick={() => select(row.scan_id)}
                      className="grid w-full grid-cols-[1fr_auto] items-center gap-2 py-4 text-left enabled:hover:bg-signal/5 sm:grid-cols-[1fr_10rem_7rem_2rem]">
                      <span className="min-w-0 break-all font-medium">{row.host}
                        <time className="mt-1 block font-mono text-xs text-foreground/65" dateTime={row.created_at}>{row.created_at.slice(0, 16).replace("T", " ")} UTC</time>
                      </span>
                      <span className={"text-sm capitalize " + (row.quantum_safe_key_exchange ? "text-signal" : "")}>{result(row)}</span>
                      <span className="font-mono text-sm">
                        {row.score != null && !row.inconclusive ? (
                          <>
                            {row.score}/100
                            <span aria-hidden className="mt-1.5 block h-1 w-20 bg-rule">
                              <span className="block h-full bg-signal" style={{ width: row.score + "%" }} />
                            </span>
                          </>
                        ) : "No score"}
                      </span>
                      <span aria-hidden className="text-right text-signal">{row.status === "complete" && "→"}</span>
                    </button>
                  </li>
                ))}
              </ul>
              {!filtered?.length && <p className="py-5">No matching domains. <button className={action} onClick={() => setQuery("")}>Clear filter</button></p>}
            </>
          )}
          <Monitors preferences={settings.data?.preferences} getToken={getToken} orgId={orgId} admin={admin} open={select} />
        </>
      )}
    </>
  );
}

function PrivateReport({ id, getToken, back, orgId, canScan, settings }: { canScan: boolean; settings: ReturnType<typeof useSettings>["data"]; orgId?: string; id: string; getToken: Token; back: () => void }) {
  const [report, setReport] = useState<ScanReport | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    workspaceRequest<ScanReport>(getToken, "/" + encodeURIComponent(id), { signal, orgId })
      .then((data) => {
        if (data.status !== "complete") throw new Error("Report is not ready.");
        if (!signal.aborted) setReport(data);
      })
      .catch((err) => { if (!signal.aborted) setError(message(err)); });
    return () => controller.abort();
  }, [getToken, id, orgId]);
  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-6 flex justify-between text-sm print:hidden">
        <button className={action} onClick={back}>← Recent scans</button>
        {report && <button className={action} onClick={() => window.print()}>Print</button>}
      </div>
      {report && <p className="eyebrow mb-4 print:hidden">Report tools</p>}
      {report && <ReportTools report={report} id={id} getToken={getToken} orgId={orgId} canScan={canScan} settings={settings} />}
      {report && <ExportReport report={report} />}
      {error ? <p role="alert">{error}</p> : report ? <Report report={report} /> : <p role="status">Loading report…</p>}
    </div>
  );
}
