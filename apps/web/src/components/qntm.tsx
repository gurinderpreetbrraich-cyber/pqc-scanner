"use client";
import Image from "next/image";
import { useId, useRef, useState } from "react";

export function Knot() {
  const [turn, setTurn] = useState(0);
  const drag = useRef<{ x: number; angle: number } | null>(null);
  return (
    <figure>
      <div className="orb">
        <Image
          width={720}
          height={720}
          unoptimized
          draggable={false}
          src={`/qntm/r4_${turn}.webp`}
          alt="A reflective chrome knot"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { x: e.clientX, angle: turn };
          }}
          onPointerMove={(e) => {
            const start = drag.current;
            if (
              !start &&
              (e.pointerType !== "mouse" ||
                matchMedia("(prefers-reduced-motion:reduce)").matches)
            )
              return;
            const width = e.currentTarget.width;
            const angle = start
              ? start.angle + (e.clientX - start.x) / (width * 0.13)
              : (e.nativeEvent.offsetX / width - 0.5) * 5;
            setTurn(Math.min(2, Math.max(-2, Math.round(angle))));
          }}
          onLostPointerCapture={() => {
            drag.current = null;
          }}
        />
      </div>
      <figcaption>
        <label htmlFor="turn">Rotate</label>
        <input
          id="turn"
          type="range"
          min="-2"
          max="2"
          value={turn}
          onChange={(e) => setTurn(+e.target.value)}
        />
      </figcaption>
    </figure>
  );
}

const rows = [
  ["Browser default", "TLS 1.3"],
  ["Hybrid only", "X25519MLKEM768"],
  ["Classical only", "X25519"],
  ["TLS 1.0", "Accepted · Review"],
  ["TLS 1.1", "Rejected"],
  ["TLS 1.2", "Accepted"],
];

export function Preview({
  children,
  styleName = "btn",
  plan,
}: {
  children: string;
  styleName?: string;
  plan?: "Team" | "Pro";
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const title = useId();
  const close = () => ref.current?.close();
  return (
    <>
      <button className={styleName} onClick={() => ref.current?.showModal()}>
        {children}
      </button>
      <dialog ref={ref} aria-labelledby={title}>
        <div className="bar">
          <span>
            {plan
              ? "Plan preview · No checkout"
              : "Illustrative report · Simulated"}
          </span>
          <button className="close" onClick={close} aria-label="Close">
            ×
          </button>
        </div>
        <h3 id={title}>
          {plan
            ? plan === "Team"
              ? "Team · $79/month"
              : "Pro · $19/month"
            : "api.example.test"}
        </h3>
        {plan ? (
          <>
            <p>
              {plan === "Team"
                ? "Review reports together, manage access and share branded evidence with clients."
                : "Keep findings private, prepare a migration checklist and draft answers for customers."}
            </p>
            <p>Paid subscriptions are not open yet.</p>
          </>
        ) : (
          <>
            <p>
              No connection was made. This fictional endpoint supports hybrid
              key exchange and still accepts TLS 1.0.
            </p>
            <dl>
              {rows.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            <p>
              Review older clients before retiring TLS 1.0. Origin connections
              and stored data remain unverified.
            </p>
          </>
        )}
        <a
          className="btn"
          href={plan === "Team" ? "#monitor" : plan ? "#review" : "#migration"}
          onClick={close}
        >
          Explore services
        </a>
      </dialog>
    </>
  );
}
