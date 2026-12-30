import type { Metadata } from "next";
import Link from "next/link";
import { Account } from "./account";

export const metadata: Metadata = {
  title: "Private workspace · PQC Scanner",
  robots: { index: false, follow: false },
};

export default function DashboardPage() {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-5 pb-16 sm:px-8">
      <header className="flex items-center justify-between border-b border-rule py-5 font-mono text-sm">
        <Link href="/" className="font-semibold">PQC<span className="text-signal">/</span>SCANNER</Link>
        <span className="flex items-center gap-2 text-xs text-signal">
          <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <rect x="3" y="8" width="14" height="10" rx="2" />
            <path d="M6 8V6a4 4 0 0 1 8 0v2M10 12v3" />
          </svg>
          Private workspace
        </span>
      </header>
      <Account />
    </main>
  );
}
