import type { components, paths } from "./api-types";

export type ScanReport = components["schemas"]["ScanReport"];
export type Finding = components["schemas"]["Finding"];

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8080";

/** Start a scan. Types come from packages/contracts/openapi.yaml (gen:api). */
export async function createScan(host: string): Promise<{ scan_id: string }> {
  const res = await fetch(`${API_BASE}/v1/scans`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ host }),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as {
      error?: string;
    } | null;
    throw new Error(body?.error ?? `Scan request failed (${res.status})`);
  }
  return res.json();
}

export async function getScan(scanId: string): Promise<ScanReport> {
  const res = await fetch(`${API_BASE}/v1/scans/${scanId}`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Could not load scan (${res.status})`);
  return res.json();
}

export type DomainHistory =
  paths["/v1/domains/{host}/scans"]["get"]["responses"]["200"]["content"]["application/json"];

export async function getDomainHistory(host: string): Promise<DomainHistory> {
  const res = await fetch(`${API_BASE}/v1/domains/${encodeURIComponent(host)}/scans`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`History request failed (${res.status})`);
  return res.json();
}
