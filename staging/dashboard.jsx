import { useEffect, useState } from "react";

const examples = [
  ["upgrade", "Gateway upgrade"],
  ["edge", "Hybrid edge"],
  ["incomplete", "Incomplete measurement"],
];

async function request(getToken, orgId, path, signal) {
  const token = await getToken({ skipCache: true });
  if (!token) throw Error("Session expired. Refresh your session.");
  const response = await fetch("/workspace" + path, {
    method: path ? "POST" : "GET",
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000),
    redirect: "error",
    cache: "no-store",
    headers: { Authorization: "Bearer " + token, "X-Workspace": orgId || "" },
  });
  if (response.status === 401 || response.status === 403)
    throw Error("Workspace access changed. Refresh your session.");
  if (response.status === 404)
    throw Error("This example expired. Refresh the workspace and add it again.");
  if (!response.ok) throw Error("Workspace unavailable. Try refreshing later.");
  return (await response.json()).reports;
}

function Report({ report, canEdit, busy, save }) {
  const [message, setMessage] = useState("");
  async function copy() {
    const rows = report.steps.map((s) => {
      const ref = s.finding ? " · Finding " + s.finding : "";
      return "- [ ] " + s.phase + " · " + s.owner + ref + " — " + s.action + " " + s.check;
    });
    try {
      await navigator.clipboard.writeText(["PQC Scanner · Synthetic example", ...rows].join("\n"));
      setMessage("Checklist copied without raw evidence.");
    } catch {
      setMessage("Clipboard unavailable. Select the steps to copy them.");
    }
  }
  return (
    <article className="report">
      <div className="row">
        <div>
          <small>SYNTHETIC REPORT</small>
          <h2>{report.host}</h2>
        </div>
        <button className="action" onClick={() => window.print()}>
          Print / Save PDF
        </button>
      </div>
      <p>
        <time dateTime={report.created}>{new Date(report.created).toLocaleString()}</time> ·{" "}
        {report.scope}
      </p>
      <h3>Findings</h3>
      {report.findings.map((f, i) => (
        <div className="finding" key={f.title}>
          <span className={"tag " + f.severity}>{f.severity}</span>
          <div>
            <b>
              {i + 1}. {f.title}
            </b>
            <p>{f.evidence}</p>
          </div>
        </div>
      ))}
      <div className="row planTitle">
        <h3>Standard migration plan</h3>
        {report.steps ? (
          <button className="action" onClick={copy}>
            Copy checklist
          </button>
        ) : (
          canEdit && (
            <button className="action primary" disabled={busy} onClick={() => save(report.id, "plan")}>
              Build free plan
            </button>
          )
        )}
      </div>
      {message && <small role="status">{message}</small>}
      {!report.steps && (
        <p>
          {canEdit
            ? "Uses the findings above. No AI or external scans."
            : "An admin or analyst can prepare the shared plan."}
        </p>
      )}
      {["Now", "Next", "Later", "Verify"].map((phase) => {
        const items = report.steps?.filter((s) => s.phase === phase);
        return items?.length ? (
          <div key={phase}>
            <h4>{phase}</h4>
            {items.map((s) => (
              <div className="step" key={s.finding}>
                <strong>
                  {s.owner}
                  {s.finding > 0 && " · Finding " + s.finding}
                </strong>
                <div>{s.action}</div>
                <p>{s.check}</p>
              </div>
            ))}
          </div>
        ) : null;
      })}
    </article>
  );
}

export function Dashboard({ session, getToken, orgId, selected, select }) {
  const [reports, setReports] = useState([]);
  const [sample, setSample] = useState("upgrade");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);
  const canEdit = session.admin || session.role === "analyst";
  const report = reports.find((r) => r.id === selected) ?? reports[0];
  useEffect(() => {
    const controller = new AbortController();
    request(getToken, orgId, "", controller.signal)
      .then((rows) => {
        if (!controller.signal.aborted) setReports(rows);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy(false);
      });
    return () => controller.abort();
  }, [getToken, orgId]);

  async function save(id, operation) {
    setBusy(true);
    try {
      const rows = await request(getToken, orgId, "/" + id + "/" + operation);
      setReports(rows);
      select(id);
    } catch (e) {
      setReports([]);
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  if (error) return <p role="alert">{error}</p>;
  if (busy && !reports.length) return <p role="status">Loading private reports…</p>;
  return (
    <>
      <div className="overview">
        <div>
          <small>{orgId ? "Team workspace" : "Personal workspace"}</small>
          <b className="role">{session.role}</b>
        </div>
        <div>
          <small>Reports</small>
          <b>{reports.length}</b>
        </div>
        <div>
          <small>Plans ready</small>
          <b>{reports.filter((r) => r.steps).length}</b>
        </div>
      </div>
      <div className="grid">
        <aside>
          <h2>Reports</h2>
          {canEdit ? (
            <div className="picker">
              <label htmlFor="sample">Example scenario</label>
              <select id="sample" value={sample} onChange={(e) => setSample(e.target.value)}>
                {examples.map(([id, label]) => (
                  <option value={id} key={id}>
                    {label}
                  </option>
                ))}
              </select>
              <button className="action primary" disabled={busy} onClick={() => save(sample, "report")}>
                {reports.some((r) => r.id === sample) ? "Open example" : "Add example"}
              </button>
            </div>
          ) : (
            <p>Read-only access. You can view and print shared reports.</p>
          )}
          {reports.map((r) => (
            <button
              className="entry"
              key={r.id}
              aria-pressed={r === report}
              onClick={() => select(r.id)}
              disabled={busy}
            >
              <b>{r.host}</b>
              <small>{r.steps ? "Plan ready" : "Report only"}</small>
            </button>
          ))}
        </aside>
        {report ? (
          <Report key={report.id} report={report} canEdit={canEdit} busy={busy} save={save} />
        ) : (
          <article>
            <h2>No reports yet</h2>
            <p>
              {canEdit
                ? "Add an example to review findings and build a free plan."
                : "Ask your admin or analyst to add an example."}
            </p>
          </article>
        )}
      </div>
    </>
  );
}
