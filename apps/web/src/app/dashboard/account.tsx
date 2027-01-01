"use client";

import { ClerkProvider, OrganizationSwitcher, SignIn, UserButton, useAuth } from "@clerk/react";
import Link from "next/link";
import { Lattice } from "@/components/lattice";
import { Workspace } from "./workspace";

export function Account() {
  const key = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  if (!key) {
    return (
      <section className="hero">
        <div className="relative z-10">
          <p className="eyebrow">Private workspace</p>
          <h1>Private scans<br/>are unavailable</h1>
          <p className="mb-7 max-w-md leading-relaxed text-zinc-300">Sign-in hasn’t been configured for this deployment. Public scans publish the domain and its report. Keep confidential domains out of the public scanner.</p>
          <Link className="primary" href="/">Return to public scanner →</Link>
        </div>
        <Lattice/>
      </section>
    );
  }
  return (
    <ClerkProvider publishableKey={key} afterSignOutUrl="/dashboard">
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
          <p className="eyebrow mb-4">Private workspace</p>
          <h1 className="text-4xl font-semibold tracking-tight">Your TLS reports, in one place.</h1>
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
