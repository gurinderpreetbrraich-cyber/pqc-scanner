import { ScanForm } from "@/components/scan-form";

const findings = [
  {
    severity: "Good",
    title: "Post-quantum key exchange supported",
    evidence:
      "Handshake succeeded offering only X25519MLKEM768 (hybrid X25519 + ML-KEM-768, FIPS 203).",
  },
  {
    severity: "Hygiene",
    title: "Legacy TLS still accepted: TLS 1.0, TLS 1.1",
    evidence:
      "Deprecated by RFC 8996; fails common compliance baselines. Set minimum TLS 1.2.",
  },
  {
    severity: "Info",
    title: "Classical certificate (expected today)",
    evidence:
      "EC P-256, ECDSA-SHA256. Browsers do not yet accept ML-DSA certificates; track migration.",
  },
];

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-6 py-16 sm:py-24">
      <p className="text-sm font-semibold uppercase tracking-widest text-zinc-500">
        Post-quantum readiness
      </p>
      <h1 className="mt-4 max-w-3xl text-4xl font-bold tracking-tight text-zinc-900 sm:text-5xl dark:text-zinc-50">
        Is your encryption ready for quantum computers?
      </h1>
      <p className="mt-5 max-w-2xl text-lg leading-relaxed text-zinc-600 dark:text-zinc-400">
        Attackers can record encrypted traffic today and decrypt it later.
        We scan your domain&apos;s TLS, prove whether hybrid ML-KEM key
        exchange is live, and give you an evidence-first migration plan —
        no fear-selling, no invented findings.
      </p>

      <div className="mt-10">
        <ScanForm />
      </div>

      <section aria-labelledby="sample" className="mt-20">
        <h2
          id="sample"
          className="text-xl font-semibold text-zinc-900 dark:text-zinc-50"
        >
          What a report looks like
        </h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          {findings.map((f) => (
            <article
              key={f.title}
              className="rounded-xl border border-zinc-200 p-5 dark:border-zinc-800"
            >
              <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                {f.severity}
              </p>
              <h3 className="mt-2 font-medium text-zinc-900 dark:text-zinc-50">
                {f.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                {f.evidence}
              </p>
            </article>
          ))}
        </div>
        <p className="mt-5 text-sm text-zinc-500">
          Every report separates what was observed from what a domain scan
          cannot prove — origin connections, internal encryption, and
          code-level cryptography are listed as unknowns, never guessed.
        </p>
      </section>

      <footer className="mt-auto pt-20 text-sm text-zinc-500">
        Built on NIST FIPS 203 (ML-KEM). Classical encryption is not broken
        today; it is quantum-vulnerable, and migration takes time.
      </footer>
    </main>
  );
}
