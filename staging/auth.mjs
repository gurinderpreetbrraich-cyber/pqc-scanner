import { createRemoteJWKSet, jwtVerify } from "jose";

export function developmentIssuer(key) {
  if (!/^pk_test_[A-Za-z0-9+/]+=*$/.test(key)) throw Error("Development key required");
  const domain = Buffer.from(key.slice(8), "base64").toString("utf8");
  if (!/^[a-z0-9-]+\.clerk\.accounts\.dev\$$/.test(domain)) throw Error("Expected Clerk Development");
  return "https://" + domain.slice(0,-1);
}

export function verifier(key, origin, keys) {
  const issuer = developmentIssuer(key);
  if (!origin || new URL(origin).origin !== origin) throw Error("Missing staging origin");
  const jwks = keys ?? createRemoteJWKSet(new URL("/.well-known/jwks.json", issuer));
  return async (token, expectedOrg) => {
    const {payload:p} = await jwtVerify(token, jwks, {
      algorithms:["RS256"], issuer, requiredClaims:["exp","iat","nbf","sub","sid","azp"]
    });
    if (p.azp !== origin || !p.sid || typeof p.sub !== "string" || !p.sub || (p.sts && p.sts !== "active")) throw Error("Session rejected");
    if (p.o && (!p.o.id || p.org_id || p.org_role)) throw Error("Ambiguous scope");
    const org = p.o?.id ?? p.org_id ?? "";
    const role = (p.o?.rol ?? p.org_role ?? "").replace(/^org:/,"");
    if (org !== expectedOrg || (org ? !org.startsWith("org_") || !role : role)) throw Error("Scope changed");
    const scope = org ? "o" : "u";
    const values = raw => (raw ?? "").split(",").map(v=>v.trim().split(":"))
      .filter(([s,v,...extra])=>[scope,"ou","uo"].includes(s) && v && !extra.length).map(([,v])=>v);
    if (org && !["admin","analyst","member","viewer"].includes(role)) throw Error("Unsupported role");
    const included = values(p.fea).includes("ai_planning");
    const admin = !org || role === "admin";
    const session = {
      buyer: org ? "organization" : "user",
      role: org ? role : "owner",
      admin,
      plan: values(p.pla).at(-1) ?? "free",
      included,
      canGenerate: included && (admin || role === "analyst")
    };
    return {scope:org ? "org:"+org : "user:"+p.sub, session};
  };
}

export function readiness(environment) {
  const billing = environment?.commerce_settings?.billing;
  const organizations = environment?.organization_settings?.enabled === true;
  const ready = scope => scope?.enabled === true && scope.has_paid_plans === true;
  return {organizations, user:ready(billing?.user), organization:organizations && ready(billing?.organization)};
}
