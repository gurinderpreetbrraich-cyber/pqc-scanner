import { ScanForm } from "@/components/scan-form";
import { ProbeDemo } from "@/components/probe-demo";
import { Lattice } from "@/components/lattice";

const probes = [
  ["01", "Browser-like", "What a modern browser negotiates by default"],
  ["02", "Post-quantum only", "Offers only X25519MLKEM768 — success proves hybrid ML-KEM"],
  ["03", "Classical only", "X25519 baseline for comparison"],
  ["04", "Legacy TLS", "TLS 1.0 / 1.1 / 1.2 acceptance, checked separately"],
];

const findings = [
  ["GOOD", "text-signal", "Post-quantum key exchange supported", "Handshake succeeded offering only X25519MLKEM768 (hybrid X25519 + ML-KEM-768, FIPS 203)."],
  ["HYGIENE", "text-amber-600 dark:text-amber-400", "Legacy TLS still accepted: TLS 1.0, TLS 1.1", "Deprecated by RFC 8996; fails common compliance baselines."],
  ["INFO", "text-zinc-500", "Classical certificate (expected today)", "Browsers do not yet accept ML-DSA certificates on the public web."],
];

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-6">
      <header className="sticky top-0 z-10 flex items-baseline justify-between border-b border-rule bg-background/90 py-4 backdrop-blur-sm">
        <span className="font-mono text-sm font-semibold tracking-tight">
          PQC<span className="text-signal">/</span>SCANNER
        </span>
        <nav className="hidden gap-6 font-mono text-[11px] uppercase tracking-[0.14em] text-zinc-500 sm:flex" aria-label="Sections">
          <a href="#method" className="transition-colors hover:text-signal">Method</a>
          <a href="#demo" className="transition-colors hover:text-signal">Demo</a>
          <a href="#compare" className="transition-colors hover:text-signal">Compare</a>
          <a href="#faq" className="transition-colors hover:text-signal">FAQ</a>
        </nav>
        <a href="/dashboard" className="font-mono text-xs font-semibold text-signal hover:underline">Dashboard ↗</a>
      </header>

      <section className="grid gap-10 py-16 sm:py-24 lg:grid-cols-[1.2fr_1fr] lg:gap-16">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-signal">
            Public TLS assessment · Port 443
          </p>
          <h1 className="mt-4 text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl">
            Does your domain negotiate <span className="text-signal">post-quantum</span> key exchange?
          </h1>
          <p className="mt-6 max-w-md leading-relaxed text-zinc-600 dark:text-zinc-400">
            See which TLS handshakes complete, inspect your certificate and
            get a report that separates observed results from open questions.
          </p>
        </div>
        <div className="lg:pt-14">
          <ScanForm />
          <a href="/dashboard" className="mt-4 inline-block text-sm font-medium text-signal underline underline-offset-4">Run a private scan instead</a>
          <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-400">
            Reports and domain history are public. Only submit a domain you own or have permission to assess.
          </p>
          <p className="mt-4 font-mono text-[11px] leading-relaxed text-zinc-500">
            FREE · NO SIGNUP · PRINTABLE REPORT
          </p>
          <div className="relative mt-10 hidden h-56 border border-rule lg:block" aria-hidden="true">
            <Lattice />
            <span className="absolute bottom-2 left-3 font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500">
              Module lattice · short vector highlighted
            </span>
          </div>
        </div>
      </section>

      <section aria-label="Key facts" className="grid grid-cols-2 border-t border-rule lg:grid-cols-4">
        {[
          ["FIPS 203", "ML-KEM standard, NIST 2024"],
          ["6 probes", "per measurement, evidence shown"],
          ["X25519MLKEM768", "hybrid group we test for"],
          ["Scope", "Public endpoint only"],
        ].map(([big, small]) => (
          <div key={big} className="border-r border-rule px-4 py-6 first:pl-0 last:border-r-0 [&:nth-child(2)]:border-r-0 lg:[&:nth-child(2)]:border-r">
            <p className="font-mono text-lg font-semibold tracking-tight sm:text-xl">{big}</p>
            <p className="mt-1 text-sm text-zinc-500">{small}</p>
          </div>
        ))}
      </section>

      <section id="method" className="scroll-mt-20 border-t border-rule py-14">
        <h2 className="font-mono text-[11px] uppercase tracking-[0.18em] text-zinc-500">
          How the measurement works
        </h2>
        <div className="mt-6">
          {probes.map(([n, title, body]) => (
            <div key={n} className="grid grid-cols-[3rem_1fr] gap-4 border-b border-rule py-4 sm:grid-cols-[3rem_14rem_1fr]">
              <span className="font-mono text-sm text-signal">{n}</span>
              <span className="font-medium">{title}</span>
              <span className="col-span-2 text-sm leading-relaxed text-zinc-600 sm:col-span-1 dark:text-zinc-400">
                {body}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section id="demo" className="scroll-mt-20 border-t border-rule py-14">
        <h2 className="font-mono text-[11px] uppercase tracking-[0.18em] text-zinc-500">
          See a measurement
        </h2>
        <div className="mt-6">
          <ProbeDemo />
        </div>
      </section>

      <section id="compare" className="scroll-mt-20 border-t border-rule py-14">
        <h2 className="font-mono text-[11px] uppercase tracking-[0.18em] text-zinc-500">
          Classical-only vs hybrid ML-KEM
        </h2>
        <div className="mt-6 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-rule font-mono text-[11px] uppercase tracking-[0.14em] text-zinc-500">
                <th className="py-3 pr-4 font-medium">Question</th>
                <th className="py-3 pr-4 font-medium">Classical-only TLS</th>
                <th className="py-3 font-medium">Hybrid X25519MLKEM768</th>
              </tr>
            </thead>
            <tbody className="[&_td]:border-b [&_td]:border-rule [&_td]:py-3 [&_td]:pr-4 [&_td]:align-top">
              <tr>
                <td className="font-medium">Recorded traffic today</td>
                <td className="text-zinc-600 dark:text-zinc-400">Decryptable by a future quantum computer (harvest now, decrypt later)</td>
                <td className="text-zinc-600 dark:text-zinc-400">Protected by ML-KEM-768 (FIPS 203) even if X25519 falls</td>
              </tr>
              <tr>
                <td className="font-medium">If one algorithm breaks</td>
                <td className="text-zinc-600 dark:text-zinc-400">Key exchange fails entirely</td>
                <td className="text-zinc-600 dark:text-zinc-400">The other half still protects the session</td>
              </tr>
              <tr>
                <td className="font-medium">Browser support</td>
                <td className="text-zinc-600 dark:text-zinc-400">Universal</td>
                <td className="text-zinc-600 dark:text-zinc-400">Default in current Chrome, Firefox, and Safari</td>
              </tr>
              <tr>
                <td className="font-medium">What you must change</td>
                <td className="text-zinc-600 dark:text-zinc-400">Nothing — and that is the risk</td>
                <td className="text-zinc-600 dark:text-zinc-400">Usually a CDN/load-balancer setting, then verify with a scan</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid gap-10 border-t border-rule py-14 lg:grid-cols-2 lg:gap-16">
        <div>
          <h2 className="font-mono text-[11px] uppercase tracking-[0.18em] text-zinc-500">
            What a report looks like
          </h2>
          <div className="mt-6 space-y-5">
            {findings.map(([sev, cls, title, body]) => (
              <div key={title}>
                <p className={`font-mono text-[11px] font-semibold uppercase tracking-[0.14em] ${cls}`}>
                  {sev}
                </p>
                <p className="mt-1 font-medium">{title}</p>
                <p className="mt-0.5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">{body}</p>
              </div>
            ))}
          </div>
        </div>
        <div>
          <h2 className="font-mono text-[11px] uppercase tracking-[0.18em] text-zinc-500">
            What a scan cannot prove
          </h2>
          <p className="mt-6 leading-relaxed text-zinc-600 dark:text-zinc-400">
            An external probe sees the edge, not your origin, databases,
            backups, or code. Every report lists its unknowns explicitly —
            a score without stated limits is marketing, not measurement.
          </p>
          <p className="mt-4 leading-relaxed text-zinc-600 dark:text-zinc-400">
            Classical encryption is not broken today. It is, however,
            quantum-vulnerable — and migration takes longer than most
            teams expect.
          </p>
        </div>
      </section>


      <section id="faq" className="scroll-mt-20 border-t border-rule py-14">
        <h2 className="font-mono text-[11px] uppercase tracking-[0.18em] text-zinc-500">
          Questions
        </h2>
        <div className="mt-6 max-w-3xl">
          {[
            ["Is classical encryption broken today?", "No. RSA and elliptic-curve key exchange still resist every classical computer. The risk is harvest-now-decrypt-later: traffic recorded today becomes readable when a cryptographically relevant quantum computer exists."],
            ["What does the score mean?", "A 0–100 posture score from observed evidence: post-quantum key exchange, TLS versions, cipher strength, certificate health. Incomplete measurements are excluded from score comparisons."],
            ["What can a scan not prove?", "The origin/backend leg behind your CDN, internal encryption, databases, backups, and code-level cryptography. Every report lists its unknowns explicitly."],
            ["How can I enable hybrid key exchange?", "Usually a CDN or load-balancer setting enables hybrid X25519MLKEM768. Enable it, then re-scan to verify — and keep scanning, because configuration changes silently."],
            ["Which domains may I scan?", "Only domains you own or are authorized to assess. Scans are rate-limited and private/internal addresses are refused."],
          ].map(([q, a]) => (
            <details key={q} className="group border-b border-rule py-4">
              <summary className="flex cursor-pointer list-none items-baseline justify-between gap-4 font-medium marker:hidden [&::-webkit-details-marker]:hidden">
                {q}
                <span className="font-mono text-signal transition-transform group-open:rotate-45" aria-hidden="true">+</span>
              </summary>
              <p className="mt-2 max-w-2xl leading-relaxed text-zinc-600 dark:text-zinc-400">{a}</p>
            </details>
          ))}
        </div>
      </section>

      <footer className="flex flex-wrap justify-between gap-2 border-t border-rule py-6 font-mono text-[11px] uppercase tracking-[0.14em] text-zinc-500">
        <span>Built on NIST FIPS 203 (ML-KEM)</span>
        <span>Evidence first · Unknowns stated</span>
      </footer>
    </main>
  );
}
