import type { Metadata } from "next";
import { Console } from "@/components/console";
import { Account } from "./account";

export const metadata: Metadata = {
  title: "Private workspace · QNTM",
  robots: { index: false, follow: false },
};

export default function DashboardPage() {
  return (
    <Console scope="Private workspace">
      <Account />
    </Console>
  );
}
