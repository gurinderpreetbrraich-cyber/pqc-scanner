import test from "node:test";
import assert from "node:assert/strict";
import {generateKeyPair, SignJWT} from "jose";
import {developmentIssuer,verifier} from "./auth.mjs";

const key = "pk_test_"+Buffer.from("example-app-123.clerk.accounts.dev$").toString("base64");
const origin="https://staging.example.org";
const {publicKey,privateKey}=await generateKeyPair("RS256");
const verify=verifier(key,origin,publicKey);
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
  assert.deepEqual(await verify(await sign({}),""),{buyer:"user",admin:true,plan:"free",included:false});
  for (const rol of ["admin","member"]) {
    const token=await sign({o:{id:"org_a",rol}});
    assert.deepEqual(await verify(token,"org_a"),{buyer:"organization",admin:rol==="admin",plan:"team",included:true});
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
