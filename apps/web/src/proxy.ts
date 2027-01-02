import { clerkFrontendApiProxy } from "@clerk/backend/proxy";

const host = "pqc-scanner-tau.vercel.app";

export const config = { matcher: "/__clerk/:path*" };

export async function proxy(request: Request) {
  const publishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  const secretKey = process.env.CLERK_SECRET_KEY;
  const unavailable = () =>
    new Response("Authentication unavailable", {
      status: 503,
      headers: { "Cache-Control": "private, no-store" },
    });
  if (
    process.env.VERCEL_ENV !== "production" ||
    request.headers.get("host") !== host ||
    new URL(request.url).origin !== "https://" + host ||
    !publishableKey?.startsWith("pk_live_") ||
    !secretKey?.startsWith("sk_live_")
  )
    return unavailable();

  // Trust only Vercel's client address and the configured public origin.
  const headers = new Headers(request.headers);
  const ip = headers.get("x-vercel-forwarded-for");
  if (!ip) return unavailable();
  for (const name of [
    "cf-connecting-ip",
    "x-real-ip",
    "forwarded",
    "connection",
  ])
    headers.delete(name);
  headers.set("x-forwarded-for", ip);
  headers.set("x-forwarded-host", host);
  headers.set("x-forwarded-proto", "https");
  const response = await clerkFrontendApiProxy(
    new Request(request, { headers }),
    {
      publishableKey,
      secretKey,
      proxyPath: "/__clerk",
      fapiUrl: "https://frontend-api.clerk.dev",
    },
  );
  if (response.status >= 500) return unavailable();
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
