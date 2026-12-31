import type { Finding } from "./api";
import type { components } from "./api-types";

type Plan = components["schemas"]["MigrationPlan"];

export function completionCheck(title: string) {
  if (title.startsWith("Legacy TLS still accepted:")) {
    return "Check that the listed legacy versions are rejected and supported clients still connect.";
  }
  switch (title) {
    case "TLS 1.3 not negotiated":
      return "Confirm that a fresh browser-like connection negotiates TLS 1.3.";
    case "X25519MLKEM768 not observed":
      return "Check the negotiated group on the same endpoint. Record any provider limitation if the result is unchanged.";
    case "Hybrid key exchange observed":
      return "Record separate evidence for the origin connection or mark it unverified.";
    case "Certificate expired":
    case "Certificate expires soon":
    case "Certificate expiry within 30 days":
      return "Check the served certificate expiry and record the next renewal date.";
    default:
      return "Compare the new measurement with the original evidence and document any remaining gap.";
  }
}

export function planSections(plan: Plan, findings: Finding[]) {
  const groups = new Map<string, Plan["steps"]>();
  for (const step of plan.steps) {
    const group = groups.get(step.phase) ?? [];
    group.push(step);
    groups.set(step.phase, group);
  }
  return Array.from(groups, ([phase, steps]) => ({
    phase,
    items: steps.map((step) => {
      const finding = step.finding > 0 ? findings[step.finding - 1] : undefined;
      return { ...step, detail: finding, check: finding ? completionCheck(finding.title) : undefined };
    }),
  }));
}

// Keep private report metadata and raw evidence out of the clipboard.
export function checklist(sections: ReturnType<typeof planSections>) {
  return sections.map(({ phase, items }) => [
    phase,
    ...items.map(({ owner, action, finding, check }) => {
      const ref = finding > 0 ? " · Finding " + finding : "";
      return "- [ ] " + owner + ref + " — " + action + (check ? "\n  " + check : "");
    }),
  ].join("\n")).join("\n\n");
}
