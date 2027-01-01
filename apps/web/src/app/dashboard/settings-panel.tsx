"use client";

import { useEffect, useState } from "react";
import { PricingTable, useClerk } from "@clerk/react";
import type { components } from "@/lib/api-types";
import { workspaceRequest, type Token } from "@/lib/workspace";

type Settings = components["schemas"]["WorkspaceSettings"];
type Preferences = Settings["preferences"];
type Activity = components["schemas"]["ActivityLog"];
type Connection = { getToken: Token; orgId?: string };
const link = "text-sm font-medium text-signal hover:underline";
const button = "border border-rule px-3 py-2 text-sm font-medium hover:border-signal disabled:opacity-50";

export function useSettings(getToken: Token, orgId?: string) {
  const [data, setData] = useState<Settings>();
  const [error, setError] = useState("");
  const [version, refresh] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    workspaceRequest<Settings>(getToken, "", { orgId, resource: "settings", signal })
      .then((value) => { if (!signal.aborted) { setData(value); setError(""); } })
      .catch(() => { if (!signal.aborted) setError("Could not load settings."); });
    return () => controller.abort();
  }, [getToken, orgId, version]);

  async function save(change: Partial<Preferences>) {
    if (!data || busy) return;
    setBusy(true);
    setData({ ...data, preferences: { ...data.preferences, ...change } });
    try {
      setData(await workspaceRequest<Settings>(getToken, "", {
        orgId, resource: "settings", payload: { ...data.preferences, ...change },
      }));
      setError("");
    } catch {
      setData(data);
      setError("Could not save your preferences. Please retry.");
    } finally { setBusy(false); }
  }
  return { data, error, busy, save, reload: () => refresh((v) => v + 1) };
}

function Audit({ getToken, orgId }: Connection) {
  const [log, setLog] = useState<Activity>();
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    workspaceRequest<Activity>(getToken, "", { orgId, resource: "audit", signal: controller.signal })
      .then(setLog).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [getToken, orgId]);
  if (error) return <p role="alert">Could not load workspace activity.</p>;
  if (!log) return <p role="status">Loading activity…</p>;
  return (
    <>
      <h3 className="font-semibold">Audit log</h3>
      <p className="my-2 text-sm text-foreground/70">Latest 100 workspace actions. All times UTC.</p>
      {!log.events.length && <p>No events recorded yet.</p>}
      <ol className="max-h-72 overflow-auto">
        {log.events.map((event, i) => (
          <li key={i} className="grid gap-1 border-t border-rule py-3 text-sm sm:grid-cols-[10rem_1fr_1fr]">
            <time dateTime={event.at}>{new Date(event.at).toISOString().slice(0, 16).replace("T", " ")}</time>
            <span className="break-all font-mono text-xs">{event.actor}</span>
            <span>{event.action} · HTTP {event.status}
              {event.resource && <small className="block break-all">{event.resource}</small>}
            </span>
          </li>
        ))}
      </ol>
    </>
  );
}

function Billing({ data, orgId, reload }: { data: Settings; orgId?: string; reload: () => void }) {
  const clerk = useClerk();
  return (
    <div className="space-y-4">
      <h3 className="font-semibold">{orgId ? "Organization" : "Personal"} plan · {data.plan}</h3>
      <p className="text-sm">{data.ai_entitled ? "AI planning included." : "Standard planning included. Choose a plan with AI planning for assisted scheduling."}</p>
      <div className="flex flex-wrap gap-3">
        <button className={button} onClick={() => orgId ? clerk.openOrganizationProfile() : clerk.openUserProfile()}>Manage subscription</button>
        <button className={link} onClick={reload}>Refresh plan</button>
      </div>
      {data.ai_enabled ? <PricingTable for={orgId ? "organization" : "user"} /> : <p>New subscriptions are unavailable while AI planning is offline.</p>}
    </div>
  );
}

export function SettingsPanel({ settings, getToken, orgId, admin, canScan, hasReport }: Connection & {
  settings: ReturnType<typeof useSettings>; admin: boolean; canScan: boolean; hasReport: boolean;
}) {
  const { data, save, busy, error, reload } = settings;
  const [panel, setPanel] = useState("");
  if (!data) return error ? <p role="alert">{error} <button className={link} onClick={reload}>Retry</button></p> : null;
  const prefs = data.preferences;
  const tabs = ["Settings", ...(admin ? ["Audit log", ...(data.billing ? ["Billing"] : [])] : [])];
  return (
    <div className="mb-6">
      <div className="surface flex flex-wrap items-center gap-4 p-4">
        <span className="mr-auto font-mono text-xs uppercase tracking-wider text-signal">{data.billing ? data.plan + " plan" : "Workspace"}</span>
        {tabs.map((item) => (
          <button key={item} className={link + " aria-expanded:underline"} aria-expanded={panel === item}
            onClick={() => setPanel(panel === item ? "" : item)}>{item}</button>
        ))}
      </div>
      {error && <p role="alert" className="mt-3 text-sm">{error}</p>}
      {panel && (
        <div className="mt-4 border border-rule p-5">
          {panel === "Audit log" && admin && <Audit getToken={getToken} orgId={orgId} />}
          {panel === "Billing" && admin && data.billing && <Billing data={data} orgId={orgId} reload={reload} />}
          {panel === "Settings" && (
            <div className="space-y-3 text-sm">
              <h3 className="text-base font-semibold">My notifications</h3>
              <p>Show these dashboard banners in this workspace. Monitoring and email subscriptions stay unchanged.</p>
              {(["regressions", "retries"] as const).map((key) => (
                <label key={key} className="flex items-center gap-2">
                  <input type="checkbox" className="size-4 accent-signal" checked={prefs[key]} disabled={busy}
                    onChange={(e) => save({ [key]: e.target.checked })} />
                  {key === "regressions" ? "Regression detected" : "Check needs a retry"}
                </label>
              ))}
              <button className={link} disabled={busy} onClick={() => save({ onboarded: !prefs.onboarded })}>
                {prefs.onboarded ? "Show setup guide" : "Hide setup guide"}
              </button>
            </div>
          )}
        </div>
      )}
      {!panel && !prefs.onboarded && (
        <section className="mt-5 rounded-r-xl border-l-2 border-signal bg-signal/5 p-5" aria-label="Setup guide">
          <div className="flex flex-wrap justify-between gap-3">
            <h2 className="font-semibold">{hasReport ? "Review your first results" : "Get started with this workspace"}</h2>
            <button className={link} disabled={busy} onClick={() => save({ onboarded: true })}>{hasReport ? "Finish setup" : "Dismiss"}</button>
          </div>
          <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm leading-relaxed">
            <li>{canScan ? <button className={link} onClick={() => document.getElementById("private-domain")?.focus()}>Scan a domain you’re authorized to assess.</button> : "Ask an analyst to scan an authorized domain."}</li>
            <li>Open a completed report to review its evidence and draft questionnaire answers.</li>
            <li>{admin ? "Start weekly monitoring and choose notification banners in Settings." : "Choose which monitoring notifications you want in Settings."}</li>
          </ol>
        </section>
      )}
    </div>
  );
}
