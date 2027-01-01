"use client";
import { useEffect, useRef, useState } from "react";
import { sceneAt } from "@/lib/reel";
import { Preview } from "./qntm";
const chapters = [
  ["review", "Review", "Security review", "Answer a security review"],
  ["migration", "Migration", "Migration plan", "Plan a migration"],
  ["monitor", "Monitor", "Weekly monitoring", "Monitor changes"],
];
const stories = [
  [
    "For founders and security leads",
    "A buyer wants to know if you support post-quantum key exchange. Show what the test confirmed and where your evidence ends.",
    "Do you support hybrid TLS?",
    "In this example, api.example.test accepted X25519MLKEM768 in a hybrid-only handshake. The result applies to the endpoint tested. Internal connections remain unverified.",
    "Source · Hybrid-only probe / Draft for review",
    "Copy sample answer",
  ],
  [
    "For infrastructure engineers",
    "Turn a finding into a task with a suggested owner and a clear way to check the work.",
    "Retire legacy TLS",
    "The sample endpoint accepted TLS 1.0. Check client compatibility, update the edge policy, then retest to confirm TLS 1.0 is rejected and supported clients still connect.",
    "Suggested owner · Platform engineering",
    "Copy sample task",
  ],
  [
    "For teams and agencies",
    "Spot a change after a deployment and give the right person enough context to investigate.",
    "Legacy TLS detected",
    "The previous check rejected TLS 1.0. This week’s sample accepted it. Review the latest load balancer changes and repeat the check.",
    "Weekly comparison · Example notification",
    "View current sample",
  ],
];
function Copy({ text, label }: { text: string; label: string }) {
  const [status, setStatus] = useState(label);
  return (
    <button
      className="btn"
      aria-live="polite"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setStatus("Sample copied");
        } catch {
          setStatus("Select the text above to copy");
        }
      }}
    >
      {status}
    </button>
  );
}

export function Story() {
  const root = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [moving, setMoving] = useState(false);
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const data = (
      navigator as Navigator & { connection?: { saveData?: boolean } }
    ).connection;
    const sync = () => setMoving(!media.matches && !data?.saveData);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  useEffect(() => {
    const story = root.current!;
    const stage = story.querySelector<HTMLElement>(".stage")!;
    const track = story.querySelector<HTMLElement>(".track")!;
    const director = stage.parentElement!;
    const cards = story.querySelector("#chapters")!;
    const context = stage.querySelector("canvas")!.getContext("2d");
    const files = new Map<number, HTMLImageElement>();
    let near = false,
      raf = 0,
      desired = 0,
      shown = -1;
    function schedule() {
      if (near && !raf) raf = requestAnimationFrame(update);
    }
    function load(n: number) {
      if (n < 0 || n > 80 || files.has(n)) return;
      const image = new Image();
      files.set(n, image);
      image.onload = schedule;
      image.onerror = () => files.delete(n);
      image.src = "/qntm/reel/" + n + ".webp";
    }
    function update() {
      raf = 0;
      if (!near) return;
      const top =
        matchMedia("(max-width:850px)").matches &&
        getComputedStyle(director).position === "sticky"
          ? stage.offsetHeight
          : 0;
      const centers = Array.from(cards.children, (card) => {
        const r = card.getBoundingClientRect();
        return r.top + r.height / 2;
      });
      const { active, progress, frame } = sceneAt(
        (innerHeight + top) / 2,
        centers,
        moving,
      );
      setActive(active);
      stage.style.setProperty("--progress", String((progress + 0.1) / 2.1));
      track.style.transform = "rotate(" + progress * 240 + "deg)";
      const direction = frame < desired ? -1 : 1;
      desired = frame;
      load(frame);
      if (moving) {
        for (let i = 1; i <= 5; i++) load(frame + i * direction);
        load(frame - direction);
      }
      // Keep the closest ready pose visible during rapid jumps or a cold load.
      let best = shown;
      for (const [n, img] of files) {
        if (
          img.complete &&
          img.naturalWidth &&
          (best < 0 || Math.abs(n - frame) < Math.abs(best - frame))
        )
          best = n;
      }
      if (context && best >= 0 && best !== shown) {
        context.clearRect(0, 0, 640, 640);
        context.drawImage(files.get(best)!, 0, 0);
        shown = best;
      }
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        near = entry.isIntersecting;
        if (near) {
          [0, 40, 80].forEach(load);
          schedule();
        }
      },
      { rootMargin: "500px" },
    );
    observer.observe(story);
    const resize = new ResizeObserver(schedule);
    resize.observe(cards);
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", schedule, { passive: true });
    return () => {
      near = false;
      observer.disconnect();
      resize.disconnect();
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule);
    };
  }, [moving]);
  return (
    <div className="story" ref={root}>
      <div className="director">
        <div className="stage">
          <div className="controls">
            <span>{chapters[active][2]}</span>
            <button
              id="motion"
              aria-pressed={moving}
              onClick={() => setMoving(!moving)}
            >
              Motion {moving ? "on" : "off"}
            </button>
          </div>
          <div className="visual" aria-hidden="true">
            <div className="track" />
            <canvas width="640" height="640" />
          </div>
          <nav aria-label="Service chapters">
            {chapters.map(([id, label], i) => (
              <a
                key={id}
                href={"#" + id}
                aria-current={active === i ? "step" : undefined}
              >
                {label}
              </a>
            ))}
          </nav>
          <div className="progress" aria-hidden="true" />
        </div>
      </div>
      <div id="chapters">
        {stories.map(([who, why, heading, answer, evidence, label], i) => (
          <section key={who} id={chapters[i][0]} tabIndex={-1}>
            <p className="label">{who}</p>
            <h3>{chapters[i][3]}</h3>
            <p className="why">{why}</p>
            <article className="output">
              <div className="bar">
                <span>Sample · api.example.test</span>
                <span>QNTM</span>
              </div>
              <h4>{heading}</h4>
              <p>{answer}</p>
              <aside>{evidence}</aside>
              {i === 2 ? (
                <Preview>{label}</Preview>
              ) : (
                <Copy
                  label={label}
                  text={[
                    "QNTM · FICTIONAL SAMPLE ONLY",
                    heading,
                    answer,
                    evidence,
                  ].join("\n")}
                />
              )}
            </article>
          </section>
        ))}
      </div>
    </div>
  );
}
