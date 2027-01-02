"use client";

import { checklist, planSections } from "@/lib/migration";
import { useState } from "react";
import type { ScanReport } from "@/lib/api";
import type { components } from "@/lib/api-types";
import { workspaceRequest, type Token } from "@/lib/workspace";
import { draftAnswer, draftText } from "@/lib/questionnaire";

const primary = "bg-signal px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50 dark:text-zinc-950";
const secondary = "border border-rule px-4 py-2 text-sm font-medium hover:border-signal disabled:opacity-50";
type Plan = components["schemas"]["MigrationPlan"];
type Props = {
  report: ScanReport; id: string; getToken: Token; orgId?: string; canScan: boolean;
  settings?: components["schemas"]["WorkspaceSettings"];
};

function Planning({ report, id, getToken, orgId, settings }: Props) {
  const [done, setDone] = useState<number[]>([]);
  const [plan, setPlan] = useState<Plan>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copyStatus, setCopyStatus] = useState("");
  const sections = plan ? planSections(plan, report.findings) : [];
  async function copyPlan() {
    try {
      await navigator.clipboard.writeText(checklist(sections));
      setCopyStatus("Checklist copied without raw evidence.");
    } catch {
      setCopyStatus("Clipboard unavailable. Select the steps to copy them.");
    }
  }
  async function generate(ai: boolean) {
    setCopyStatus("");
    setDone([]);
    setPlan(undefined);
    setBusy(true);
    setError("");
    try {
      const result = await workspaceRequest<Plan>(getToken, "/" + encodeURIComponent(id) + "/plan", { orgId, payload: { ai } });
      setPlan(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Planning failed. Try the standard plan.");
    } finally { setBusy(false); }
  }
  return (
    <details id="migration-plan" className="mb-3 border border-rule p-4">
      <summary className="cursor-pointer font-semibold text-signal">Migration plan</summary>
      <p className="my-3 text-sm">The free standard plan groups recommendations by priority and suggests owners. It uses only this report and makes no AI requests.</p>
      <div className="flex flex-wrap gap-2 print:hidden">
        <button className={secondary} disabled={busy} onClick={() => generate(false)}>Build standard plan</button>
        {settings?.ai_enabled && settings.ai_entitled && !report.inconclusive &&
          <button className={primary} disabled={busy} onClick={() => generate(true)}>Schedule with AI</button>}
      </div>
      {!report.inconclusive && settings && (
        <p className="mt-2 text-xs leading-relaxed text-foreground/70">
          {!settings.ai_enabled ? "AI scheduling is unavailable on this deployment." :
            !settings.ai_entitled ? "AI scheduling requires a plan with AI planning. Ask your workspace admin about Billing." :
              "AI scheduling sends finding numbers, categories and severities to OpenAI. Report text and domain names stay out of the request."}
        </p>
      )}
      {busy && <p role="status">Preparing plan…</p>}
      {error && <p role="alert" className="mt-3 text-sm">{error}</p>}
      {plan && (
        <div className="mt-4">
          <h3 className="text-sm font-semibold">{{
            ai: "AI-assisted schedule · Actions from this report",
            template: "Standard schedule",
            inconclusive: "Verification needed before migration",
            fallback: "Standard schedule · AI result unavailable or invalid",
          }[plan.source]}</h3>
          <div className="mt-3 flex flex-wrap items-center gap-3 print:hidden">
            <button className={secondary} type="button" onClick={copyPlan}>Copy checklist</button>
            <span role="status" className="text-xs">{copyStatus}</span>
          </div>
          <p className="my-3 text-sm" role="status">{done.length} of {sections.reduce((n, s) => n + s.items.length, 0)} complete · Progress resets when you leave this report or rebuild the plan.</p>
          {sections.map(({ phase, items }) => (
            <section key={phase} className="mt-5 border-t border-rule pt-3">
              <h4 className="font-semibold text-signal">{phase} · {items.length}</h4>
              <ol className="divide-y divide-rule">
                {items.map((step) => (
                  <li key={step.finding} className="break-inside-avoid py-3 text-sm">
                    <p className="text-xs font-semibold">
                      {step.owner}{step.detail && <> · Finding {step.finding} · {step.detail.severity}</>}
                    </p>
                    <label className="my-2 flex items-start gap-3">
                      <input type="checkbox" className="mt-1 accent-signal" checked={done.includes(step.finding)}
                        onChange={() => setDone(old => old.includes(step.finding) ? old.filter(id => id !== step.finding) : [...old, step.finding])} />
                      {step.action}
                    </label>
                    {step.check && <p className="text-foreground/80"><strong>Verify</strong> · {step.check}</p>}
                    {step.detail && (
                      <details className="mt-2 text-xs">
                        <summary className="cursor-pointer text-signal">{step.detail.title} · Evidence</summary>
                        <p className="mt-1 wrap-anywhere">{step.detail.evidence || "No evidence recorded."}</p>
                      </details>
                    )}
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      )}
    </details>
  );
}

function Questionnaire({ report, id }: Pick<Props, "report" | "id">) {
  const [text, setText] = useState("");
  const [questions, setQuestions] = useState<string[]>([]);
  const [status, setStatus] = useState("");
  const drafts = questions.map((q) => draftAnswer(report, q));
  function change(value: string) {
    setQuestions([]);
    setStatus("");
    setText(value);
  }
  function prepare() {
    const rows = text.split(/\r?\n/).map((q) => q.trim()).filter(Boolean);
    if (rows.length > 50) { setStatus("Use up to 50 questions per batch."); return; }
    setQuestions(rows);
    setStatus("");
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(draftText(drafts, id));
      setStatus("Drafts copied for review.");
    } catch { setStatus("Clipboard unavailable. Select the draft text to copy it."); }
  }
  return (
    <details className="mb-3 border border-rule p-4 print:hidden">
      <summary className="cursor-pointer font-semibold text-signal">Enterprise questionnaire</summary>
      <p className="my-3 text-sm">Paste up to 50 questions, one per line. Matching happens in your browser. Review every draft before sharing.</p>
      <label className="text-sm font-semibold" htmlFor="questions">Customer questions</label>
      <textarea id="questions" rows={4} maxLength={20000} spellCheck={false} className="my-2 block w-full border border-rule bg-background p-3 text-sm" value={text}
        onChange={(e) => change(e.target.value)} placeholder="Which TLS versions were observed?" />
      <div className="flex flex-wrap gap-3">
        <button className={primary} disabled={!text.trim()} onClick={prepare}>Draft answers</button>
        {!text && <button className={secondary} onClick={() => change("Do you support hybrid post-quantum key exchange?\nWhich TLS versions were observed?\nHow is customer data encrypted at rest?")}>Try examples</button>}
        {drafts.length > 0 && <button className={secondary} onClick={copy}>Copy drafts</button>}
        {text && <button className={secondary} onClick={() => change("")}>Clear</button>}
      </div>
      <p role="status" className="mt-2 text-sm">{status}</p>
      {drafts.map((draft, index) => (
        <article className="mt-4 break-words border-t border-rule pt-4 text-sm" key={index}>
          <h3 className="font-semibold">{draft.question}</h3>
          {draft.review && <p className="mt-1 text-amber-700 dark:text-amber-300">Manual review needed</p>}
          <p className="my-2">{draft.text}</p>
          <p className="text-xs text-foreground/70">{draft.evidence}</p>
        </article>
      ))}
    </details>
  );
}

export function ReportTools(props: Props) {
  return (
    <>
      {props.canScan && <Planning {...props} />}
      <Questionnaire report={props.report} id={props.id} />
    </>
  );
}
