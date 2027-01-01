"use client";

import { useEffect, useRef } from "react";

// Draw the mesh once. The entrance animation only transforms the finished layer.
export function Lattice() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(2, 0, 0, 2, 600, 560);
    ctx.clearRect(-300, -280, 600, 560);
    ctx.rotate(-0.52);
    ctx.globalCompositeOperation = "lighter";
    const tau = 2 * Math.PI;
    const { cos, sin } = Math;
    function point(u: number, v: number) {
      const r = 82 + 17 * cos(3 * u + 1);
      const radius = 158 + r * cos(v);
      const height = r * sin(v) + 48 * sin(2 * u - 0.6);
      return [radius * cos(u), radius * sin(u) * 0.66 - height * 0.75];
    }
    const ink = ctx.createLinearGradient(-110, -170, 90, 190);
    ink.addColorStop(0, "#6effd5");
    ink.addColorStop(0.48, "#19babd");
    ink.addColorStop(1, "#426bff");
    ctx.strokeStyle = ink;
    for (let i = 0; i < 360; i++) {
      const ring = i < 260;
      ctx.lineWidth = ring ? 0.95 : 0.65;
      ctx.globalAlpha = ring ? 0.53 : 0.24;
      ctx.beginPath();
      for (let j = 0; j <= 240; j++) {
        const t = (tau * j) / 240;
        const [x, y] = ring
          ? point((tau * i) / 260, t)
          : point(t, (tau * (i - 260)) / 100 + t * 2);
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }, []);
  return (
    <div className="mesh" aria-hidden="true">
      <canvas ref={ref} width="1200" height="1120" />
      <span className="left-10 top-[14%]">+</span>
      <span className="bottom-[14%] right-10">+</span>
    </div>
  );
}
