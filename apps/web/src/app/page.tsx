import { ScanForm } from "@/components/scan-form";
import { ProbeDemo } from "@/components/probe-demo";
import { Lattice } from "@/components/lattice";
import Link from "next/link";

const facts = [
  [
    "Key exchange",
    "Hybrid ML-KEM support",
    "M3 7h18m-5-5 5 5-5 5M21 17H3l5 5m-5-5 5-5",
  ],
  ["TLS versions", "Modern and legacy TLS", "M2 12h5l3-9 4 18 3-9h5"],
  [
    "Certificate",
    "Issuer, signature and expiry",
    "M5 3h14v13H5ZM9 16v6l3-2 3 2v-6M9 7h6M9 11h4",
  ],
  [
    "Readiness score",
    "Evidence and next steps",
    "M3 19a10 10 0 1 1 18 0ZM12 14l5-6M6 15h1M17 15h1M12 5v1",
  ],
];
const probes = [
  [
    "Browser default",
    "See which TLS version, cipher and key exchange a browser-like client negotiates.",
  ],
  [
    "Hybrid only",
    "Offer only X25519MLKEM768 to check whether the endpoint accepts hybrid key exchange.",
  ],
  ["Classical only", "Offer X25519 alone as a baseline for comparison."],
  [
    "TLS compatibility",
    "Check TLS 1.0, 1.1 and 1.2 separately to identify older protocols still in use.",
  ],
];
const questions = [
  [
    "Who can see my results?",
    "Public scans and domain history are visible to anyone. Only scan domains you own or have permission to assess. For confidential work, use a configured private workspace.",
  ],
  [
    "What does the score mean?",
    "The score summarizes key exchange, TLS versions, cipher strength and certificate health on a scale of 0 to 100. Inconclusive scans have no score.",
  ],
  [
    "What’s outside the scan?",
    "The probes reach the public TLS endpoint on port 443. They cannot verify connections behind a CDN, internal services, backups or application code.",
  ],
  [
    "Is classical encryption broken?",
    "No. The concern is that someone could store traffic today and decrypt it later with a sufficiently powerful quantum computer.",
  ],
  [
    "How do I enable hybrid key exchange?",
    "Check whether your CDN, load balancer or TLS library supports X25519MLKEM768. After enabling it, repeat the scan to verify the change.",
  ],
];

export default function Home() {
  return (
    <main className="frame" id="scanner">
      <section className="hero">
        <div className="relative z-10">
          <p className="eyebrow flex items-center gap-3">
            <span className="beacon" />
            Public TLS scanner
          </p>
          <h1>
            Is your domain
            <br />
            <span>quantum-ready?</span>
          </h1>
          <p className="mb-8 max-w-lg text-lg leading-relaxed text-zinc-300">
            Check for post-quantum key exchange, inspect your TLS configuration
            and get a free readiness report.
          </p>
          <ScanForm />
          <p
            id="scope"
            className="mt-4 max-w-md text-sm leading-relaxed text-zinc-400"
          >
            Reports and domain history are public. Only scan domains you own or
            have permission to assess.
          </p>
          <Link
            className="mt-5 inline-flex items-center gap-2 text-sm font-medium text-signal hover:underline"
            href="/dashboard"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              aria-hidden="true"
            >
              <rect x="3" y="8" width="14" height="10" rx="2" />
              <path d="M6 8V6a4 4 0 0 1 8 0v2M10 12v3" />
            </svg>
            Private workspace →
          </Link>
        </div>
        <Lattice />
      </section>
      <section
        className="surface grid grid-cols-2 gap-y-7 py-7 lg:grid-cols-4"
        aria-label="Report coverage"
      >
        {facts.map(([title, note, d]) => (
          <div
            key={title}
            className="flex flex-col gap-3 px-4 even:border-l even:border-rule sm:flex-row sm:px-6 lg:border-l lg:border-rule lg:first:border-0"
          >
            <svg
              className="mt-0.5 shrink-0 text-signal"
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.6"
              aria-hidden="true"
            >
              <path d={d} />
            </svg>
            <div>
              <h2 className="font-semibold">{title}</h2>
              <p className="mt-1 text-sm text-zinc-400">{note}</p>
            </div>
          </div>
        ))}
      </section>
      <section id="method" className="split">
        <div>
          <p className="eyebrow">How it works</p>
          <h2 className="headline">Six probes, one report.</h2>
          <p className="max-w-sm leading-relaxed text-zinc-400">
            Each probe tests a specific TLS handshake on port 443. Review what
            succeeded, what needs attention and what remains unknown.
          </p>
          <a
            href="#compare"
            className="mt-6 inline-block text-sm text-signal hover:underline"
          >
            Compare key exchanges ↓
          </a>
        </div>
        <ol>
          {probes.map(([title, body], i) => (
            <li
              key={title}
              className="flex gap-5 border-b border-rule py-5 first:pt-0 last:border-0"
            >
              <span className="font-mono text-sm text-signal">0{i + 1}</span>
              <div>
                <h3 className="font-semibold">{title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-zinc-400">
                  {body}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>
      <section id="demo" className="border-t border-rule py-16">
        <p className="eyebrow">Sample report</p>
        <h2 className="headline">Follow the handshake.</h2>
        <ProbeDemo />
      </section>
      <section
        id="compare"
        className="grid gap-4 pb-16 md:grid-cols-2"
        aria-label="Compare key exchanges"
      >
        <article className="surface p-7">
          <p className="eyebrow">Classical only</p>
          <h2 className="my-3 text-xl font-semibold">X25519</h2>
          <p className="leading-relaxed text-zinc-400">
            A classical key exchange relies on a single algorithm. Recorded
            sessions could be at risk from future quantum computers.
          </p>
        </article>
        <article className="surface p-7">
          <p className="eyebrow">Hybrid</p>
          <h2 className="my-3 text-xl font-semibold">X25519MLKEM768</h2>
          <p className="leading-relaxed text-zinc-400">
            Combines X25519 with ML-KEM-768, designed to protect the session
            even if one component is compromised.
          </p>
        </article>
      </section>
      <section id="faq" className="split border-t border-rule">
        <div>
          <p className="eyebrow">FAQ</p>
          <h2 className="headline">Common questions</h2>
        </div>
        <div>
          {questions.map(([q, a]) => (
            <details
              key={q}
              className="group border-b border-rule py-5 first:pt-0"
            >
              <summary className="flex cursor-pointer justify-between gap-3 font-medium [&::-webkit-details-marker]:hidden">
                {q}
                <span
                  className="text-signal group-open:rotate-45"
                  aria-hidden="true"
                >
                  +
                </span>
              </summary>
              <p className="mt-3 leading-relaxed text-zinc-400">{a}</p>
            </details>
          ))}
        </div>
      </section>
      <footer className="flex justify-between border-t border-rule py-8 text-sm text-zinc-400">
        <span>PQC Scanner · FIPS 203</span>
        <a href="#scanner">Back to scanner ↑</a>
      </footer>
    </main>
  );
}
