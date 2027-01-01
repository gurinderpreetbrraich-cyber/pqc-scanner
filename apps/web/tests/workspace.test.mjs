import { test } from "node:test";
import assert from "node:assert/strict";
import { checkoutState, overview, workspaceRequest } from "../src/lib/workspace.ts";

test("the latest scan of each host determines its status", () => {
  const full = { host: "a.example", status: "complete", score: 90, quantum_safe_key_exchange: true };
  assert.deepEqual(overview([
    { ...full, inconclusive: true }, full,
    { ...full, host: "b.example", status: "failed" },
    { ...full, host: "c.example", status: "running" },
    { ...full, host: "d.example", score: 0, quantum_safe_key_exchange: false },
    { ...full, host: "e.example" },
  ]), { hosts: 5, comparable: 2, observed: 1, retry: 2 });
});

test("no session means no request", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", () => assert.fail("unexpected network call"));
  await assert.rejects(workspaceRequest(async () => null, ""), /Sign in/);
  assert.equal(fetch.mock.callCount(), 0);
});

test("private creation uses bearer auth and never retries publicly", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(new URL(url).pathname, "/v1/workspace/scans");
    assert.equal(options.headers.Authorization, "Bearer fixture");
    assert.equal(options.cache, "no-store");
    assert.equal(options.redirect, "error");
    assert.equal(options.method, "POST");
    assert.deepEqual(JSON.parse(options.body), { host: "a.example" });
    return new Response("", { status: 401 });
  });
  await assert.rejects(workspaceRequest(async () => "fixture", "", { host: "a.example" }), /expired/);
  assert.equal(fetch.mock.callCount(), 1);
});

test("monitor requests bind to the expected organization", async (t) => {
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(options.headers["X-Workspace"], "org_team");
    requests.push([options.method, new URL(url).pathname]);
    return new Response(null, { status: options.method === "POST" ? 201 : 204 });
  });
  const token = async () => "test-session";
  await workspaceRequest(token, "", { orgId: "org_team", monitor: true, host: "api.example.org" });
  await workspaceRequest(token, "/id", { orgId: "org_team", monitor: true, remove: true });
  assert.deepEqual(requests, [
    ["POST", "/v1/workspace/monitors"],
    ["DELETE", "/v1/workspace/monitors/id"],
  ]);
});

test("planning and preferences send only requested fields to workspace routes", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(options.headers["X-Workspace"],"org_demo");
    calls.push([options.method,new URL(url).pathname,options.body]);
    return Response.json({});
  });
  const session = async () => "fixture";
  const prefs = { onboarded: true, regressions: false, retries: true };
  await workspaceRequest(session, "", { orgId: "org_demo", resource: "settings", payload: prefs });
  await workspaceRequest(session, "/id/plan", { orgId: "org_demo", payload: {ai:true} });
  await workspaceRequest(session, "", { orgId: "org_demo", resource: "audit" });
  assert.deepEqual(calls, [
    ["POST","/v1/workspace/settings",JSON.stringify(prefs)],
    ["POST","/v1/workspace/scans/id/plan",'{"ai":true}'],
    ["GET","/v1/workspace/audit",undefined],
  ]);
});

test("settings and paid generation bypass cached Clerk claims", async (t) => {
  const tokens = [];
  const getToken = async (options) => { tokens.push(options); return "fresh"; };
  t.mock.method(globalThis, "fetch", async (_, options) => {
    assert.equal(options.headers.Authorization, "Bearer fresh");
    assert.equal(options.headers["X-Workspace"], "org_paid");
    return Response.json({});
  });
  const orgId = "org_paid";
  await workspaceRequest(getToken, "", { resource: "settings", orgId });
  for (const ai of [true, false]) await workspaceRequest(getToken, "/id/plan", { payload: { ai }, orgId });
  assert.deepEqual(tokens, [{skipCache: true}, {skipCache: true}, undefined]);
});

test("abandoned refresh cannot send a token after switching workspaces", async (t) => {
  const controller = new AbortController();
  t.mock.method(globalThis, "fetch", () => assert.fail("stale request"));
  await assert.rejects(workspaceRequest(async () => {
    controller.abort();
    return "another-session";
  }, "", { resource: "settings", signal: controller.signal }), {name: "AbortError"});
});

test("checkout requires matching audience and server availability, return links never grant access", () => {
  const free = { billing: true, ai_enabled: true, ai_entitled: false };
  for (const org of [true, false]) {
    assert.equal(checkoutState(free, undefined, org, false), "paused");
    assert.equal(checkoutState(free, "both", org, false), "available");
    assert.equal(checkoutState(free, "user", org, false), org ? "paused" : "available");
    assert.equal(checkoutState(free, "organization", org, false), org ? "available" : "paused");
    assert.equal(checkoutState(free, "both", org, true), "pending");
    assert.equal(checkoutState({...free, ai_entitled: true}, "both", org, true), "included");
    assert.equal(checkoutState({...free, ai_enabled: false}, "both", org, false), "offline");
    assert.equal(checkoutState({...free, billing: false}, "both", org, false), "offline");
  }
});
