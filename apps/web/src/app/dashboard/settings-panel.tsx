"use client";

import { useEffect, useState } from "react";
import { PricingTable, useClerk } from "@clerk/react";
import type { components } from "@/lib/api-types";
import { checkoutState, workspaceRequest, type Token } from "@/lib/workspace";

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
  const [loaded, setLoaded] = useState(-1);
  const checking = loaded !== version;
  const billing = data?.billing;
  useEffect(() => {
    if (!billing || busy || checking) return;
    const onFocus = () => refresh((v) => v + 1);
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [billing, busy, checking]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    workspaceRequest<Settings>(getToken, "", { orgId, resource: "settings", signal })
      .then((value) => { if (!signal.aborted) { setData(value); setError(""); } })
      .catch(() => { if (!signal.aborted) setError("Could not verify workspace settings. Please retry."); })
      .finally(() => { if (!signal.aborted) setLoaded(version); });
    return () => controller.abort();
  }, [getToken, orgId, version]);

  async function save(change: Partial<Preferences>) {
    if (!data || busy || checking) return;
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
  return { data, error, checking, busy: busy || checking, save, reload: () => refresh((v) => v + 1) };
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

function Billing({ data, orgId, reload, returning, checking, failed }: {
  data: Settings; orgId?: string; reload: () => void;
  returning: boolean; checking: boolean; failed: boolean;
}) {
  const clerk = useClerk();
  const state = checkoutState(data, process.env.NEXT_PUBLIC_CLERK_CHECKOUT, !!orgId, returning);
  const messages = {
    included: "AI scheduling is included in this workspace.",
    pending: "Access hasn’t updated yet. Check your subscription and refresh before attempting another purchase.",
    offline: "AI scheduling is offline. Standard planning remains available.",
    paused: "New subscriptions are paused for this workspace. Standard planning remains available.",
    available: "Standard planning is included. Choose a plan with AI planning to add scheduling and owner suggestions.",
  };
  return (
    <section aria-label="Subscription" className="space-y-4">
      <h3 className="font-semibold">{orgId ? "Organization" : "Personal"} plan · {data.plan}</h3>
      <p className="text-sm" role="status">
        {checking ? "Checking plan access…" : failed ? "Plan details may be out of date." : messages[state]}
      </p>
      <div className="flex flex-wrap gap-3">
        <button className={button} onClick={() => orgId ? clerk.openOrganizationProfile() : clerk.openUserProfile()}>Manage subscription</button>
        <button className={link} disabled={checking} onClick={reload}>Refresh plan</button>
      </div>
      {state === "available" && !failed && (
        <PricingTable for={orgId ? "organization" : "user"} newSubscriptionRedirectUrl="/dashboard?billing=return" />
      )}
    </section>
  );
}

export function SettingsPanel({ settings, getToken, orgId, admin, canScan, hasReport }: Connection & {
  settings: ReturnType<typeof useSettings>; admin: boolean; canScan: boolean; hasReport: boolean;
}) {
  const { data, save, busy, error, reload } = settings;
  const [intent] = useState(() => typeof window === "undefined" ? null :
    new URLSearchParams(window.location.search).get("billing"));
  const returning = intent === "return";
  const [panel, setPanel] = useState((returning || intent === "plans") && admin ? "Billing" : "");
  if (!data) return settings.checking ? <p role="status">Loading workspace settings…</p> : error ? <p role="alert">{error} <button className={link} onClick={reload}>Retry</button></p> : null;
  const prefs = data.preferences;
  const tabs = ["Settings", ...(admin ? ["Audit log", ...(data.billing ? ["Billing"] : [])] : [])];
  return (
    <div className="mb-6">
      <div className="flex flex-wrap items-center gap-4">
        <span className="mr-auto font-mono text-xs uppercase tracking-wider text-signal">{data.billing ? data.plan + " plan" : "Workspace"}</span>
        {tabs.map((item) => (
          <button key={item} className={link + " aria-expanded:underline"} aria-expanded={panel === item}
            onClick={() => setPanel(panel === item ? "" : item)}>{item}</button>
        ))}
      </div>
      {error && <p role="alert" className="mt-3 text-sm">{error}</p>}
      {tabs.includes(panel) && (
        <div className="mt-4 border border-rule p-5">
          {panel === "Audit log" && admin && <Audit getToken={getToken} orgId={orgId} />}
          {panel === "Billing" && admin && data.billing && <Billing returning={returning} checking={settings.checking} failed={!!error} data={data} orgId={orgId} reload={reload} />}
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
        <section className="mt-5 border-l-2 border-signal bg-signal/5 p-5" aria-label="Setup guide">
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
