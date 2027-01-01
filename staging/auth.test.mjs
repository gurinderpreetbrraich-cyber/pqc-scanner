import test from "node:test";
import assert from "node:assert/strict";
import {generateKeyPair, SignJWT} from "jose";
import {developmentIssuer,verifier} from "./auth.mjs";

const key = "pk_test_"+Buffer.from("example-app-123.clerk.accounts.dev$").toString("base64");
const origin="https://staging.example.org";
const {publicKey,privateKey}=await generateKeyPair("RS256");
const authenticate=verifier(key,origin,publicKey);
const verify=async (...args)=>(await authenticate(...args)).session;
const sign=claims=>new SignJWT({azp:origin,sid:"session",sub:"user",pla:"u:free,o:team",fea:"o:ai_planning",...claims})
  .setProtectedHeader({alg:"RS256"}).setIssuer(developmentIssuer(key))
  .setIssuedAt().setNotBefore(0).setExpirationTime("2m").sign(privateKey);

test("rejects production and arbitrary issuers",()=>{
  assert.throws(()=>developmentIssuer(key.replace("test","live")));
  assert.throws(()=>developmentIssuer("pk_test_"+Buffer.from("example.org$").toString("base64")));
});
test("requires matching workspace and origin",async()=>{
  await assert.rejects(verify(await sign({azp:"https://other.example.org"}),""));
  await assert.rejects(verify(await sign({}),"org_a"));
  await assert.rejects(verify("invalid",""));
});
test("isolates buyer scopes and management roles",async()=>{
  assert.deepEqual(await verify(await sign({}),""),{buyer:"user",role:"owner",canGenerate:false,admin:true,plan:"free",included:false});
  for (const rol of ["admin","member"]) {
    const token=await sign({o:{id:"org_a",rol}});
    assert.deepEqual(await verify(token,"org_a"),{buyer:"organization",role:rol,canGenerate:rol==="admin",admin:rol==="admin",plan:"team",included:true});
  }
});

test("missing settings and disabled organizations cannot open checkout",async()=>{
  const {readiness}=await import("./auth.mjs");
  const plan={enabled:true,has_paid_plans:true};
  const env={commerce_settings:{billing:{user:plan,organization:plan}}};
  assert.equal(readiness(null).user,false);
  assert.equal(readiness(env).user,true);
  assert.equal(readiness(env).organization,false);
  env.organization_settings={enabled:true};
  assert.equal(readiness(env).organization,true);
  plan.has_paid_plans=false;
  assert.equal(readiness(env).user,false);
});

// Each refresh uses the same subject and session, with fresh signed claims.
// These are entitlement snapshots, independent of the payment provider's timing.
async function checkWorkspaces({personal, organization, features, userAI, orgAI}) {
  const claims = {pla: "u:" + personal + ",o:" + organization, fea: features};
  const userToken = await sign(claims);
  const orgToken = await sign({...claims, o: {id: "org_a", rol: "admin"}});
  assert.deepEqual(await verify(orgToken, "org_a"), {
    buyer: "organization", role: "admin", canGenerate: orgAI, admin: true, plan: organization, included: orgAI
  });
  assert.deepEqual(await verify(userToken, ""), {
    buyer: "user", role: "owner", canGenerate: userAI, admin: true, plan: personal, included: userAI
  });
}

const free = {
  personal: "free_user", organization: "free_org", features: undefined, userAI: false, orgAI: false
};
const both = {
  personal: "pro", organization: "team", features: "ou:ai_planning", userAI: true, orgAI: true
};

test("Team access ends without removing personal Pro, then Team returns", async () => {
  await checkWorkspaces(both);
  await checkWorkspaces({...both, organization: "free_org", features: "u:ai_planning", orgAI: false});
  await checkWorkspaces({...both, features: "uo:ai_planning"});
});

test("Pro access ends without removing Team, then both return to free", async () => {
  await checkWorkspaces({...both, features: "u:ai_planning,o:ai_planning"});
  await checkWorkspaces({...both, personal: "free_user", features: "o:ai_planning", userAI: false});
  await checkWorkspaces(free);
});

test("an incomplete upgrade or a paid label alone cannot grant AI", async () => {
  await checkWorkspaces(free);
  await checkWorkspaces({...both, features: "u:reports,o:reports", userAI: false, orgAI: false});
  await checkWorkspaces(both);
  await checkWorkspaces({...both, features: undefined, userAI: false, orgAI: false});
});

test("a previous workspace's session cannot verify a different workspace", async () => {
  const token = await sign({o: {id: "org_a", rol: "admin"}, fea: "ou:ai_planning"});
  await assert.rejects(verify(token, "org_b"), /Scope changed/);
  await assert.rejects(verify(token, ""), /Scope changed/);
  const pending = await sign({sts: "pending", pla: "u:pro", fea: "u:ai_planning"});
  await assert.rejects(verify(pending, ""), /Session rejected/);
});

test("organization roles separate billing from generation across role changes", async () => {
  for (const [role, admin, canGenerate] of [
    ["member", false, false], ["admin", true, true], ["member", false, false],
    ["analyst", false, true], ["viewer", false, false]
  ]) {
    for (const claims of [{o:{id:"org_a",rol:role}}, {org_id:"org_a",org_role:"org:"+role}]) {
      const result = await verify(await sign(claims), "org_a");
      assert.deepEqual(result, {buyer:"organization", role, plan:"team", included:true, admin, canGenerate});
      const free = await verify(await sign({...claims, pla:"o:free_org", fea:"u:ai_planning"}), "org_a");
      assert.equal(free.canGenerate, false);
    }
  }
});

test("unsupported organization roles cannot claim owner privileges", async () => {
  const token = await sign({o:{id:"org_a",rol:"owner"}});
  await assert.rejects(verify(token,"org_a"), /Unsupported role/);
});
