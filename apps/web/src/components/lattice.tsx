"use client";

import { useEffect, useRef } from "react";

/**
 * Signature moment: an ML-KEM lattice.
 * A grid of points (the lattice) with a hidden short vector highlighted —
 * the geometric idea Module-LWE hardness rests on. Points near the
 * pointer displace slightly; the short vector pulses in signal teal.
 * Canvas, devicePixelRatio-aware, paused off-screen, off for
 * prefers-reduced-motion (static frame instead).
 */
export function Lattice() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const ink = dark ? "236,231,219" : "22,19,14";
    const signal = dark ? "#2dd4bf" : "#0f766e";

    let width = 0;
    let height = 0;
    let raf = 0;
    let running = true;
    const pointer = { x: -9999, y: -9999 };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const onMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = e.clientX - rect.left;
      pointer.y = e.clientY - rect.top;
    };
    const onLeave = () => {
      pointer.x = -9999;
      pointer.y = -9999;
    };
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerleave", onLeave);

    const observer = new IntersectionObserver(([entry]) => {
      running = entry.isIntersecting;
    });
    observer.observe(canvas);

    const draw = (t: number) => {
      ctx.clearRect(0, 0, width, height);
      const gap = 34;
      const cols = Math.ceil(width / gap) + 1;
      const rows = Math.ceil(height / gap) + 1;
      // Skewed basis vectors: a lattice, not a plain grid.
      const bx = { x: gap, y: gap * 0.22 };
      const by = { x: gap * 0.35, y: gap };

      const point = (i: number, j: number) => {
        let x = i * bx.x + j * by.x - gap;
        let y = i * bx.y + j * by.y - gap;
        const dx = x - pointer.x;
        const dy = y - pointer.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 130 && dist > 0.01) {
          const force = (1 - dist / 130) * 10;
          x += (dx / dist) * force;
          y += (dy / dist) * force;
        }
        return { x, y };
      };

      // Basis lines, faint.
      ctx.strokeStyle = `rgba(${ink},0.07)`;
      ctx.lineWidth = 1;
      for (let j = 0; j < rows; j++) {
        ctx.beginPath();
        for (let i = 0; i < cols; i++) {
          const p = point(i, j);
          if (i === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();
      }

      // Lattice points.
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const p = point(i, j);
          ctx.beginPath();
          ctx.arc(p.x, p.y, 1.6, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${ink},0.35)`;
          ctx.fill();
        }
      }

      // The short vector: origin to a near lattice point, in signal.
      const origin = point(2, 2);
      const target = point(4, 3);
      const pulse = reduced ? 1 : 0.65 + 0.35 * Math.sin(t / 900);
      ctx.strokeStyle = signal;
      ctx.globalAlpha = pulse;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(origin.x, origin.y);
      ctx.lineTo(target.x, target.y);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(target.x, target.y, 4, 0, Math.PI * 2);
      ctx.fillStyle = signal;
      ctx.fill();
      ctx.globalAlpha = 1;
    };

    if (reduced) {
      draw(0);
    } else {
      const loop = (t: number) => {
        if (running) draw(t);
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    }

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerleave", onLeave);
      observer.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={ref}
      className="h-full w-full"
      role="img"
      aria-label="Animated lattice grid with a highlighted short vector, illustrating the mathematics behind ML-KEM"
    />
  );
}
