import Link from "next/link";
import { Console } from "@/components/console";
import { Report } from "@/components/report";
import type { ScanReport } from "@/lib/api";

export const metadata = {
  title: "Sample TLS report · QNTM",
  robots: { index: false, follow: false },
};

const sample: ScanReport = {
  host: "api.example.test",
  score: 89,
  quantum_safe_key_exchange: true,
  verdict:
    "This fictional endpoint supports hybrid key exchange and still accepts TLS 1.0.",
  findings: [
    {
      severity: "good",
      title: "Hybrid key exchange observed",
      evidence: "The hybrid-only handshake completed using X25519MLKEM768.",
    },
    {
      severity: "hygiene",
      title: "Retire legacy TLS",
      evidence: "The TLS 1.0 handshake completed.",
      action:
        "Review older clients and test a minimum TLS version of 1.2 before rolling out a change.",
    },
  ],
  probes: [
    {
      name: "Browser default",
      success: true,
      version: "TLS 1.3",
      group: "X25519MLKEM768",
    },
    {
      name: "Hybrid only",
      success: true,
      version: "TLS 1.3",
      group: "X25519MLKEM768",
    },
    {
      name: "Classical only",
      success: true,
      version: "TLS 1.3",
      group: "X25519",
    },
    { name: "TLS 1.0", success: true, version: "TLS 1.0" },
    { name: "TLS 1.1", success: false },
    { name: "TLS 1.2", success: true, version: "TLS 1.2" },
  ],
  unknowns: [
    "Internal traffic, stored data and other client configurations remain unverified.",
  ],
};
export default function Sample() {
  return (
    <Console scope="Fictional sample">
      <h1 className="my-6 font-semibold">
        Sample report · No network scan was performed.
      </h1>
      <Report report={sample} />
      <Link className="cta print:hidden" href="/#migration">
        Explore migration planning ↗
      </Link>
    </Console>
  );
}
