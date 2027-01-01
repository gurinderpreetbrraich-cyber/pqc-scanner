"use client";

import { useEffect, useRef, useState } from "react";

const steps = [
  {
    probe: "browser-like (default groups)",
    result: "TLS 1.3 · TLS_AES_128_GCM_SHA256",
    ok: true,
  },
  {
    probe: "post-quantum only (X25519MLKEM768)",
    result: "accepted — hybrid ML-KEM proven",
    ok: true,
  },
  { probe: "classical only (X25519)", result: "accepted", ok: true },
  { probe: "TLS 1.0", result: "accepted — legacy, hygiene finding", ok: false },
  { probe: "TLS 1.1", result: "accepted — legacy, hygiene finding", ok: false },
  { probe: "TLS 1.2", result: "accepted", ok: true },
];

export function ProbeDemo() {
  const [shown, setShown] = useState(steps.length);
  const [running, setRunning] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  function replay() {
    if (timer.current) clearInterval(timer.current);
    setShown(0);
    setRunning(true);
    let i = 0;
    timer.current = setInterval(() => {
      i += 1;
      setShown(i);
      if (i >= steps.length) {
        if (timer.current) clearInterval(timer.current);
        setRunning(false);
      }
    }, 650);
  }

  useEffect(
    () => () => {
      if (timer.current) clearInterval(timer.current);
    },
    [],
  );

  const done = shown >= steps.length;

  return (
    <div className="surface overflow-hidden">
      <div className="flex flex-wrap gap-3 items-center justify-between border-b border-rule px-5 py-3">
        <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-zinc-500">
          Illustrative scan · example.com
        </span>
        <button
          onClick={replay}
          disabled={running}
          className="border border-rule px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.12em] transition-colors hover:border-signal hover:text-signal focus-visible:outline-2 focus-visible:outline-signal disabled:opacity-50"
        >
          {running ? "Probing…" : "Replay probes"}
        </button>
      </div>
      <div className="px-5 py-2" aria-live="polite">
        {shown === 0 && (
          <p className="py-4 text-sm text-zinc-500">
            Starting the example. No domain will be contacted.
          </p>
        )}
        {steps.slice(0, shown).map((s) => (
          <div
            key={s.probe}
            className="grid grid-cols-1 gap-0.5 border-b border-rule py-3 last:border-b-0 lg:grid-cols-[1fr_auto] lg:gap-4"
          >
            <span className="font-mono text-sm">{s.probe}</span>
            <span
              className={`font-mono text-sm ${s.ok ? "text-signal" : "text-amber-600 dark:text-amber-400"}`}
            >
              {s.result}
            </span>
          </div>
        ))}
        {done && (
          <p className="py-4 font-mono text-sm">
            <span className="text-2xl font-semibold">89</span>
            <span className="text-zinc-400">/100</span>
            <span className="ml-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-signal">
              Hybrid ML-KEM observed
            </span>
          </p>
        )}
      </div>
    </div>
  );
}
