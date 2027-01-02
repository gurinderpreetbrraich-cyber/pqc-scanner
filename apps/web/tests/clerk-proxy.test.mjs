import assert from "node:assert/strict";
import test from "node:test";
import { proxy } from "../src/proxy.ts";

test("production Clerk transport", async (t) => {
  const host = "pqc-scanner-tau.vercel.app";
  const origin = "https://" + host;
  const req = (domain = host) =>
    new Request(origin + "/__clerk/v1/client?test=1", {
      method: "POST",
      body: "sample",
      headers: {
        host: domain,
        "x-vercel-forwarded-for": "192.0.2.1",
        "cf-connecting-ip": "invalid",
        "x-forwarded-host": "invalid",
        "x-forwarded-proto": "http",
        "Clerk-Secret-Key": "invalid",
      },
    });
  const fetchMock = t.mock.method(
    globalThis,
    "fetch",
    async () =>
      new Response(null, {
        status: 302,
        headers: { location: "https://frontend-api.clerk.dev/v1/next" },
      }),
  );
  const env = process.env;
  t.after(() => {
    process.env = env;
  });
  process.env = {
    ...env,
    VERCEL_ENV: "production",
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_live_" + "fixture",
    CLERK_SECRET_KEY: "",
  };
  assert.equal((await proxy(req())).status, 503);
  process.env.CLERK_SECRET_KEY = "sk_live_" + "fixture";
  assert.equal((await proxy(req("preview.example"))).status, 503);
  process.env.VERCEL_ENV = "preview";
  assert.equal((await proxy(req())).status, 503);
  assert.equal(fetchMock.mock.callCount(), 0);
  process.env.VERCEL_ENV = "production";
  const response = await proxy(req());
  assert.equal(response.status, 302);
  assert.equal(response.headers.get("location"), origin + "/__clerk/v1/next");
  assert.match(response.headers.get("cache-control"), /no-store/);
  const [url, init] = fetchMock.mock.calls[0].arguments;
  assert.equal(url, "https://frontend-api.clerk.dev/v1/client?test=1");
  assert.equal(init.redirect, "manual");
  assert.equal(init.method, "POST");
  assert.equal(await new Response(init.body).text(), "sample");
  assert.equal(
    init.headers.get("clerk-secret-key"),
    process.env.CLERK_SECRET_KEY,
  );
  assert.equal(init.headers.get("clerk-proxy-url"), origin + "/__clerk");
  assert.equal(init.headers.get("x-forwarded-for"), "192.0.2.1");
});
