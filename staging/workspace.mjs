// All inputs are canned examples. The server never resolves a target or calls a provider.
const examples = new Map([
  [
    "upgrade",
    {
      host: "gateway.example",
      scope: "One simulated public endpoint. Internal services are outside this example.",
      findings: [
        {
          title: "Hybrid exchange not observed",
          severity: "warning",
          evidence: "The hybrid-only connection returned a negotiation alert.",
          action: "Review hybrid support with the provider after enabling TLS 1.3.",
          check: "Record the negotiated group or the remaining limitation.",
        },
        {
          title: "TLS 1.3 not negotiated",
          severity: "hygiene",
          evidence: "The simulated browser negotiated TLS 1.2.",
          action: "Enable TLS 1.3 on the gateway.",
          check: "Confirm the browser negotiates TLS 1.3.",
          prerequisite: true,
        },
        {
          title: "Certificate expired",
          severity: "critical",
          evidence: "The example leaf certificate expired yesterday.",
          action: "Renew the certificate and automate renewal.",
          check: "Confirm the served certificate is valid and record the renewal date.",
          owner: "PKI",
        },
        {
          title: "Legacy protocol accepted",
          severity: "hygiene",
          evidence: "A simulated TLS 1.0 connection succeeded.",
          action: "Review client compatibility and require TLS 1.2 or later.",
          check: "Confirm old versions are rejected and supported clients connect.",
        },
      ],
    },
  ],
  [
    "edge",
    {
      host: "edge.example",
      scope: "The origin connection was not measured.",
      findings: [
        {
          title: "Hybrid exchange observed",
          severity: "good",
          evidence: "The simulated edge negotiated X25519MLKEM768.",
          action: "Review the connection from the edge to the origin separately.",
          check: "Record origin evidence or mark that connection unverified.",
        },
        {
          title: "TLS 1.3 negotiated",
          severity: "good",
          evidence: "The simulated browser negotiated TLS 1.3.",
        },
      ],
    },
  ],
  [
    "incomplete",
    {
      host: "pending.example",
      scope: "Insufficient evidence for migration recommendations.",
      incomplete: true,
      findings: [
        {
          title: "Measurement incomplete",
          severity: "unknown",
          evidence: "The simulated connection timed out.",
        },
      ],
    },
  ],
]);

function schedule(sample) {
  if (sample.incomplete)
    return [
      {
        finding: 0,
        phase: "Verify",
        owner: "Platform",
        action: "Check connectivity and repeat the measurement.",
        check: "Wait for a complete report before planning changes.",
      },
    ];
  const phases = ["Now", "Next", "Later"];
  const steps = sample.findings.flatMap((f, i) => {
    if (!f.action) return [];
    const phase =
      f.prerequisite || ["critical", "warning"].includes(f.severity)
        ? "Now"
        : f.severity === "hygiene"
          ? "Next"
          : "Later";
    return [{ finding: i + 1, phase, owner: f.owner ?? "Platform", action: f.action, check: f.check }];
  });
  const priority = (step) => {
    const f = sample.findings[step.finding - 1];
    return phases.indexOf(step.phase) * 3 + (f.severity === "critical" ? 0 : f.prerequisite ? 1 : 2);
  };
  steps.sort((a, b) => priority(a) - priority(b));
  steps.push({
    finding: 0,
    phase: "Verify",
    owner: "Security",
    action: "Repeat the assessment on the same endpoint.",
    check: "Compare the evidence and document unresolved items.",
  });
  return steps;
}

export function workspaceStore(now = Date.now, limit = 500) {
  const spaces = new Map();
  return ({ scope, session }, method, path) => {
    const time = now();
    for (const [id, space] of spaces) if (space.expires <= time) spaces.delete(id);
    let space = spaces.get(scope);
    const list = () => [200, { reports: space?.reports ?? [] }];
    if (method === "GET" && path === "/workspace") return list();
    const match = /^\/workspace\/([a-z]+)\/(report|plan)$/.exec(path);
    if (!match || !examples.has(match[1])) return [404, {}];
    if (method !== "POST") return [405, {}];
    if (!["owner", "admin", "analyst"].includes(session.role)) return [403, {}];
    const [, id, operation] = match;
    const sample = examples.get(id);
    const report = space?.reports.find((r) => r.id === id);
    if (operation === "plan") {
      if (!report) return [404, {}];
      report.steps ??= schedule(sample);
    } else if (!report) {
      if (!space) {
        if (spaces.size >= limit) return [503, {}];
        space = { reports: [], expires: time + 86400000 };
        spaces.set(scope, space);
      }
      const findings = sample.findings.map(({ title, severity, evidence }) => ({
        title,
        severity,
        evidence,
      }));
      space.reports.unshift({
        id,
        host: sample.host,
        created: new Date(time).toISOString(),
        scope: sample.scope,
        findings,
      });
    }
    return list();
  };
}
