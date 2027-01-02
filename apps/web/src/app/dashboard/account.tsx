"use client";

import { ClerkProvider, OrganizationSwitcher, SignIn, UserButton, useAuth } from "@clerk/react";
import Link from "next/link";
import { Workspace } from "./workspace";

export function Account() {
  const key = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  if (!key) {
    return (
      <div className="py-12">
        <h1 className="heading">Private workspace<span>.</span></h1>
        <div className="panel">
          <h3>Private scans are unavailable</h3>
          <p className="my-5 max-w-xl">Sign-in hasn’t been configured for this deployment. Public scans publish the domain and report history. Keep confidential domains out of public scans.</p>
          <Link href="/sample" className="cta">Explore a sample report ↗</Link>
        </div>
      </div>
    );
  }
  return (
    <ClerkProvider publishableKey={key} proxyUrl={key.startsWith("pk_live_") ? "/__clerk" : undefined} afterSignOutUrl="/dashboard">
      <Session />
    </ClerkProvider>
  );
}

function Session() {
  const { isLoaded, isSignedIn, sessionId, userId, orgId, orgRole, getToken } = useAuth();
  if (!isLoaded) return <p className="py-16" role="status">Checking your session…</p>;
  if (!isSignedIn) {
    return (
      <div className="grid items-center gap-10 py-14 md:grid-cols-2">
        <div>
          <h1 className="heading">Your TLS reports, in one place.</h1>
          <p className="mt-4 max-w-sm leading-relaxed">Sign in to run private scans and compare results. Earlier public reports stay public.</p>
        </div>
        <SignIn routing="hash" withSignUp fallbackRedirectUrl="/dashboard" />
      </div>
    );
  }
  const role = orgId ? (orgRole ?? "member").replace(/^org:/, "") : "owner";
  return (
    <Workspace
      key={[userId, sessionId, orgId, role].join(":")}
      orgId={orgId ?? undefined}
      role={role}
      getToken={getToken}
      account={
        <div className="flex flex-wrap items-center gap-3">
          <OrganizationSwitcher afterSelectOrganizationUrl="/dashboard" afterSelectPersonalUrl="/dashboard" afterCreateOrganizationUrl="/dashboard" />
          <UserButton />
        </div>
      }
    />
  );
}
