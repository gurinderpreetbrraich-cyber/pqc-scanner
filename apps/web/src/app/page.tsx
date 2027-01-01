import Link from "next/link";
import { ScanForm } from "@/components/scan-form";
import { Knot, Preview } from "@/components/qntm";
import { Story } from "@/components/story";
import "./qntm.css";

export default function Home() {
  return (
    <div id="top" className="qntm">
      <header className="frame">
        <a className="logo" href="#top" aria-label="QNTM home">
          <svg
            viewBox="0 0 40 40"
            width="38"
            fill="none"
            stroke="currentColor"
            strokeWidth="7"
            aria-hidden="true"
          >
            <circle cx="18" cy="18" r="14" />
            <path d="M17 17 37 37" />
          </svg>
          QNTM
        </a>
        <nav>
          <a href="#services">Services</a>
          <a href="#plans">Pricing</a>
          <a href="#faq">FAQ</a>
          <Link href="/dashboard">Dashboard ↗</Link>
        </nav>
        <Preview styleName="btn lime">Sample report</Preview>
      </header>
      <main>
        <section className="frame hero">
          <div className="intro">
            <p className="tag">Post-quantum TLS scanner</p>
            <h1>
              Quantum
              <br />
              <span>check.</span>
            </h1>
            <p className="lead">
              Does your domain support post-quantum key exchange? Get the
              evidence, a fix list and a clear answer for your next customer
              security review.
            </p>
            <ScanForm />
            <p id="note">
              Reports and domain history are public. Only scan domains you own
              or have permission to assess.{" "}
              <Link href="/dashboard">Run a private scan instead</Link>
            </p>
          </div>
          <Knot />
        </section>
        <div className="rail">
          <div className="frame">
            <span>Hybrid ML-KEM</span>
            <span>TLS versions</span>
            <span>Certificate health</span>
            <span>Migration planning</span>
          </div>
        </div>
        <section id="services" aria-labelledby="service-title">
          <div className="frame intro-service">
            <p className="label">Services</p>
            <h2 id="service-title">
              One scan.
              <br />
              Three ways to use it.
            </h2>
          </div>
          <Story />
        </section>
        <section id="method" className="black">
          <div className="frame block split">
            <div>
              <p className="label">How it works</p>
              <h2>
                Check the
                <br />
                evidence.
              </h2>
              <Preview styleName="btn lime">Inspect sample report</Preview>
            </div>
            <div className="process">
              <article>
                <h3>Test the public endpoint</h3>
                <p>
                  Six handshakes compare browser defaults, hybrid and classical
                  key exchange, and three TLS versions on port 443.
                </p>
              </article>
              <article>
                <h3>Separate findings from unknowns</h3>
                <p>
                  See which handshakes succeeded, what the certificate showed
                  and what remains unverified behind the public endpoint.
                </p>
              </article>
              <article>
                <h3>Verify the fix</h3>
                <p>
                  Repeat the check after a change. Compare the new report with
                  earlier results and investigate regressions.
                </p>
              </article>
            </div>
          </div>
        </section>
        <section className="frame block" id="plans">
          <p className="label">Proposed pricing · USD</p>
          <h2>Find your fit.</h2>
          <p className="sub">
            Explore the plans below. Paid subscriptions are not open yet.
          </p>
          <div className="tiers">
            <article>
              <h3>Free</h3>
              <p>For a first look at a public domain.</p>
              <strong>$0</strong>
              <ul>
                <li>Public TLS assessment</li>
                <li>Shareable report and history</li>
                <li>Weekly regression alerts</li>
              </ul>
              <Preview styleName="btn">See a free report</Preview>
            </article>
            <article className="featured">
              <h3>Pro</h3>
              <p>For an engineer managing private reports.</p>
              <strong>
                $19<small> / month</small>
              </strong>
              <ul>
                <li>Private scan history</li>
                <li>Prioritized migration checklist</li>
                <li>Questionnaire drafts for review</li>
              </ul>
              <Preview styleName="btn lime" plan="Pro">
                Explore Pro
              </Preview>
            </article>
            <article>
              <h3>Team</h3>
              <p>For teams sharing evidence with clients.</p>
              <strong>
                $79<small> / month</small>
              </strong>
              <ul>
                <li>Shared workspace and roles</li>
                <li>Activity log and monitoring</li>
                <li>Branded PDF exports</li>
              </ul>
              <Preview styleName="btn" plan="Team">
                Explore Team
              </Preview>
            </article>
          </div>
        </section>
        <section className="frame block split" id="faq">
          <h2>Questions?</h2>
          <div>
            <details>
              <summary>What happens to my domain?</summary>
              <p>
                The public scanner publishes domain history and reports. Only
                submit authorized public domains and keep confidential names out
                of public scans.
              </p>
            </details>
            <details>
              <summary>What does hybrid support mean?</summary>
              <p>
                A successful hybrid-only handshake shows that the endpoint
                accepted X25519MLKEM768 at the time of the test. Other clients
                may negotiate different groups.
              </p>
            </details>
            <details>
              <summary>Can I use this for a customer questionnaire?</summary>
              <p>
                Use the live report as evidence for a specific endpoint and
                date. Have the control owner review the answer. The scan cannot
                certify compliance, internal traffic, storage or backups.
              </p>
            </details>
            <details>
              <summary>When would I need a workspace?</summary>
              <p>
                Choose a private workspace when findings should stay within your
                organization. Team adds roles and shared reporting. Private
                scans still test public endpoints.
              </p>
            </details>
          </div>
        </section>
      </main>
      <footer>
        <div className="frame">
          <div className="bar">
            <a href="#top">Back to scanner</a>
            <button data-sample>Open sample report</button>
            <Link href="/dashboard">Dashboard ↗</Link>
          </div>
          <div className="word" aria-hidden="true">
            QNTM
          </div>
        </div>
      </footer>
    </div>
  );
}
