"use client";
import Link from "next/link";
import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";
import { nextAngle } from "@/lib/reel";

export function Knot() {
  const slider = useRef<HTMLInputElement>(null);
  const [turn, setTurn] = useState(0);
  const drag = useRef<{ x: number; angle: number } | null>(null);
  const rotate = useRef<(angle: number) => void>(() => {});
  useEffect(() => {
    const range = slider.current!;
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const saveData = (
      navigator as Navigator & { connection?: { saveData?: boolean } }
    ).connection?.saveData;
    const cache = new Map<number, HTMLImageElement>();
    let target = 0,
      pos = 0,
      raf = 0,
      prev = 0,
      displayed = 0;
    function queue() {
      if (!raf) raf = requestAnimationFrame(draw);
    }
    function load(i: number) {
      if (i < -30 || i > 30 || cache.has(i)) return;
      const f = new window.Image();
      cache.set(i, f);
      f.onload = queue;
      f.onerror = () => cache.delete(i);
      f.src = "/qntm/turn/" + (30 + i) + ".webp";
    }
    function draw(now: number) {
      raf = 0;
      pos = nextAngle(pos, target, prev ? now - prev : 16, media.matches);
      const n = Math.round(pos),
        d = target >= pos ? 1 : -1;
      load(n);
      if (!media.matches && !saveData)
        for (let j = 1; j <= 5; j++) load(n + j * d);
      let best = displayed;
      for (const [i, f] of cache)
        if (
          f.complete &&
          f.naturalWidth &&
          Math.abs(n - i) < Math.abs(n - best)
        )
          best = i;
      if (best !== displayed) {
        setTurn(best);
        displayed = best;
      }
      prev = pos === target ? 0 : now;
      if (pos !== target) queue();
    }
    rotate.current = (angle) => {
      target = Math.max(-30, Math.min(30, Math.round(angle)));
      range.value = String(target);
      queue();
    };
    return () => {
      cancelAnimationFrame(raf);
      for (const img of cache.values()) img.onload = img.onerror = null;
    };
  }, []);
  return (
    <figure>
      <div className="orb">
        <Image
          width={560}
          height={560}
          unoptimized
          draggable={false}
          src={`/qntm/turn/${turn + 30}.webp`}
          alt="A reflective chrome knot"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = {
              x: e.clientX,
              angle: Number(slider.current?.value),
            };
          }}
          onPointerMove={(e) => {
            const start = drag.current,
              width = e.currentTarget.width;
            if (start)
              rotate.current(
                start.angle + ((e.clientX - start.x) * 80) / width,
              );
            else if (
              e.pointerType === "mouse" &&
              !matchMedia("(prefers-reduced-motion: reduce)").matches
            )
              rotate.current((e.nativeEvent.offsetX * 60) / width - 30);
          }}
          onPointerLeave={(e) => {
            if (
              !drag.current &&
              e.pointerType === "mouse" &&
              !matchMedia("(prefers-reduced-motion: reduce)").matches
            )
              rotate.current(0);
          }}
          onLostPointerCapture={() => {
            drag.current = null;
          }}
        />
      </div>
      <figcaption>
        <label htmlFor="turn">Rotate</label>
        <input
          ref={slider}
          id="turn"
          type="range"
          min="-30"
          max="30"
          defaultValue="0"
          onChange={(e) => rotate.current(+e.target.value)}
        />
      </figcaption>
    </figure>
  );
}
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
  if (!plan)
    return (
      <Link className={styleName} href="/sample">
        {children}
      </Link>
    );
  const close = () => ref.current?.close();
  return (
    <>
      <button className={styleName} onClick={() => ref.current?.showModal()}>
        {children}
      </button>
      <dialog ref={ref} aria-labelledby={title}>
        <div className="bar">
          <span>Plan preview · No checkout</span>
          <button className="close" onClick={close} aria-label="Close">
            ×
          </button>
        </div>
        <h3 id={title}>
          {plan === "Team" ? "Team · $79/month" : "Pro · $19/month"}
        </h3>
        <p>
          {plan === "Team"
            ? "Review reports together, manage access and share branded evidence with clients."
            : "Keep findings private, prepare a migration checklist and draft answers for customers."}
        </p>
        <p>Paid subscriptions are not open yet.</p>
        <a
          className="btn"
          href={plan === "Team" ? "#monitor" : "#review"}
          onClick={close}
        >
          Explore services
        </a>
      </dialog>
    </>
  );
}
