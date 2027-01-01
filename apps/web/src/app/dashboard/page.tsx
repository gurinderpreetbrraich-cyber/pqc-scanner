import type { Metadata } from "next";

import { Account } from "./account";

export const metadata: Metadata = {
  title: "Private workspace · PQC Scanner",
  robots: { index: false, follow: false },
};

export default function DashboardPage() {
  return (
    <main className="desk frame flex-1 pb-16">
      <Account />
    </main>
  );
}
