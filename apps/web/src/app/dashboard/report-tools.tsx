"use client";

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
  admin: boolean;
  settings?: components["schemas"]["WorkspaceSettings"];
};

function Planning({ admin, report, id, getToken, orgId, settings }: Props) {
  const [plan, setPlan] = useState<Plan>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function generate(ai: boolean) {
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
    <details className="mb-3 border border-rule p-4">
      <summary className="cursor-pointer font-semibold text-signal">Migration plan</summary>
      <p className="my-3 text-sm">Turn report recommendations into proposed phases and owners. Verify each step before implementation.</p>
      <div className="flex flex-wrap gap-2 print:hidden">
        <button className={secondary} disabled={busy} onClick={() => generate(false)}>Build standard plan</button>
        {settings?.ai_enabled && settings.ai_entitled && !report.inconclusive &&
          <button className={primary} disabled={busy} onClick={() => generate(true)}>Schedule with AI</button>}
      </div>
      {!report.inconclusive && settings && (
        <div className="mt-2 text-xs leading-relaxed text-foreground/70">
          {!settings.ai_enabled ? "AI scheduling is unavailable on this deployment." :
            !settings.ai_entitled ? (admin && settings.billing ?
              <form action="/dashboard" method="get">
                <button name="billing" value="plans" className="font-medium text-signal underline">Review workspace plans for AI scheduling</button>
              </form> :
              "Ask your workspace admin about AI planning.") :
              "AI scheduling sends finding numbers, categories and severities to OpenAI. Report text and domain names stay out of the request."}
        </div>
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
          <ol>
            {plan.steps.map((step) => (
              <li key={step.finding} className="mt-3 border-t border-rule pt-3 text-sm">
                <span className="font-mono text-xs uppercase tracking-wider text-signal">{step.phase} · {step.owner}</span>
                <p className="my-1">{step.action}</p>
                {step.finding > 0 && <p className="text-xs text-foreground/70">Finding {step.finding} · {report.findings[step.finding - 1]?.title}</p>}
              </li>
            ))}
          </ol>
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
