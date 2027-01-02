import type { components } from "./api-types";
import type { DomainHistory } from "./api";

export type Entry = DomainHistory["scans"][number] & { host: string };
export type Token = () => Promise<string | null>;

export async function workspaceRequest<T>(
  getToken: Token,
  path: string,
  options: {
    host?: string; signal?: AbortSignal; orgId?: string; monitor?: boolean; remove?: boolean;
    resource?: "settings" | "audit";
    payload?: components["schemas"]["Preferences"] | components["schemas"]["PlanRequest"];
  } = {},
): Promise<T> {
  const token = await getToken();
  if (!token) throw new Error("Sign in again to continue.");
  const base = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8080";
  const resource = options.resource ?? (options.monitor ? "monitors" : "scans");
  const response = await fetch(`${base}/v1/workspace/${resource}${path}`, {
    method: options.remove ? "DELETE" : options.host || options.payload ? "POST" : "GET",
    body: JSON.stringify(options.payload ?? (options.host ? { host: options.host } : undefined)),
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(options.orgId ? { "X-Workspace": options.orgId } : {}),
    },
    cache: "no-store",
    redirect: "error",
    signal: options.signal,
  });
  if (response.status === 401) throw new Error("Your session expired. Sign in again.");
  if (response.status === 503) throw new Error("Private scans are unavailable. Please try again later.");
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error ?? "Could not load your workspace.");
  }
  if (response.status === 201 || response.status === 204) return undefined as T;
  return response.json();
}

// Count each host once. A failed or inconclusive latest scan cannot inherit
// an older result, even when a previous scan reported hybrid support.
export function overview(scans: Entry[]) {
  const hosts = new Map<string, Entry>();
  for (const row of scans) if (!hosts.has(row.host)) hosts.set(row.host, row);
  const latest = [...hosts.values()];
  const comparable = latest.filter((row) => row.status === "complete" && !row.inconclusive && row.score != null);
  return {
    hosts: latest.length,
    observed: comparable.filter((row) => row.quantum_safe_key_exchange).length,
    comparable: comparable.length,
    retry: latest.filter((row) => row.status === "failed" || row.inconclusive).length,
  };
}

export function resultLabel(row:Entry) {
  if(row.status!=="complete")return row.status;
  if(row.inconclusive||row.score==null)return "Inconclusive";
  return row.quantum_safe_key_exchange?"Hybrid":"Unconfirmed";
}

export function filterScans(rows:Entry[],query:string,filter:string){
  const term=query.trim().toLowerCase();
  return rows.filter(row=>row.host.toLowerCase().includes(term)&&(!filter||resultLabel(row)===filter));
}
