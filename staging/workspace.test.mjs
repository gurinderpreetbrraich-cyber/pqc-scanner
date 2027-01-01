import assert from "node:assert/strict";
import test from "node:test";
import { generateKeyPair, SignJWT } from "jose";
import { developmentIssuer, verifier } from "./auth.mjs";
import { privateHandler } from "./private.mjs";
import { workspaceStore } from "./workspace.mjs";

const key = "pk_test_" + Buffer.from("example-123.clerk.accounts.dev$").toString("base64");
const origin = "https://staging.example.org";
const { publicKey, privateKey } = await generateKeyPair("RS256");
const verify = verifier(key, origin, publicKey);

async function session(sub, org = "", rol = "member") {
  const token = await new SignJWT({
    azp: origin,
    sid: "test",
    sub,
    ...(org ? { o: { id: org, rol } } : {}),
  })
    .setProtectedHeader({ alg: "RS256" })
    .setIssuer(developmentIssuer(key))
    .setIssuedAt()
    .setNotBefore(0)
    .setExpirationTime("2m")
    .sign(privateKey);
  return { authorization: "Bearer " + token, "x-workspace": org };
}
const personal = await session("alice");
const admin = await session("alice", "org_a", "admin");
const member = await session("bob", "org_a");
const get = (handle, h) => handle("GET", "/workspace", h);
const post = (handle, h, path) => handle("POST", "/workspace/" + path, h);

test("private data is isolated by verified user or active organization", async () => {
  const handle = privateHandler(verify);
  assert.equal((await get(handle, {}))[0], 401);
  assert.equal((await get(handle, { ...admin, "x-workspace": "org_b" }))[0], 401);
  assert.equal((await get(handle, { ...personal, "x-workspace": "org_a" }))[0], 401);
  assert.equal((await post(handle, personal, "upgrade/report"))[0], 200);
  assert.equal((await post(handle, admin, "edge/report"))[0], 200);
  assert.deepEqual(
    (await get(handle, personal))[1].reports.map((r) => r.id),
    ["upgrade"],
  );
  assert.deepEqual(
    (await get(handle, member))[1].reports.map((r) => r.id),
    ["edge"],
  );
  for (const h of [await session("bob"), await session("alice", "org_b", "admin")]) {
    assert.deepEqual(await get(handle, h), [200, { reports: [] }]);
    assert.equal((await post(handle, h, "upgrade/plan"))[0], 404);
  }
  const [, state] = await handle("GET", "/session", personal);
  assert.equal(state.scope, undefined);
  assert.equal(state.sub, undefined);
});

test("analysts can plan without paid claims, readers cannot write, removal rejects stale selection", async () => {
  const handle = privateHandler(verify);
  const analyst = await session("bob", "org_a", "analyst");
  await post(handle, admin, "edge/report");
  const [status, { reports }] = await post(handle, analyst, "edge/plan");
  assert.equal(status, 200);
  assert.deepEqual(
    reports[0].steps.map((s) => s.finding),
    [1, 0],
  );
  for (const h of [member, await session("bob", "org_a", "viewer")]) {
    assert.equal((await get(handle, h))[1].reports[0].steps.length, 2);
    assert.equal((await post(handle, h, "edge/plan"))[0], 403);
    assert.equal((await post(handle, h, "upgrade/report"))[0], 403);
  }
  const removed = { ...(await session("bob")), "x-workspace": "org_a" };
  assert.equal((await get(handle, removed))[0], 401);
  assert.equal((await post(handle, removed, "edge/plan"))[0], 401);
});

test("fixed inputs, idempotent creation, critical and prerequisite order, incomplete guard", async () => {
  const handle = privateHandler(verify);
  assert.equal((await post(handle, personal, "unknown/report"))[0], 404);
  assert.equal((await post(handle, personal, "upgrade/ai"))[0], 404);
  for (let i = 0; i < 2; i++) await post(handle, personal, "upgrade/report");
  const [, data] = await post(handle, personal, "upgrade/plan");
  assert.equal(data.reports.length, 1);
  assert.deepEqual(
    data.reports[0].steps.map((s) => [s.finding, s.phase, s.owner]),
    [
      [3, "Now", "PKI"],
      [2, "Now", "Platform"],
      [1, "Now", "Platform"],
      [4, "Next", "Platform"],
      [0, "Verify", "Security"],
    ],
  );
  await post(handle, personal, "incomplete/report");
  const [, next] = await post(handle, personal, "incomplete/plan");
  assert.deepEqual(
    next.reports[0].steps.map((s) => s.phase),
    ["Verify"],
  );
});

test("expired workspaces release capacity without evicting other users", async () => {
  let time = 0;
  const handle = privateHandler(
    verify,
    workspaceStore(() => time, 1),
  );
  await post(handle, personal, "edge/report");
  assert.equal((await post(handle, admin, "edge/report"))[0], 503);
  assert.equal((await get(handle, personal))[1].reports.length, 1);
  time = 86400000;
  assert.equal((await get(handle, personal))[1].reports.length, 0);
  assert.equal((await post(handle, admin, "edge/report"))[0], 200);
});
