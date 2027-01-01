"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import Lenis from "lenis";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

/**
 * Motion layer (reference board: one moving moment, state-change only).
 * Lenis: smooth scrolling. GSAP: restrained section reveals.
 * Fully disabled for prefers-reduced-motion.
 */
export function Motion() {
  const path = usePathname();
  useEffect(() => {
    if (path === "/") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    // Lenis can trap scrolling in Safari; native scroll there, GSAP still runs.
    const isSafari = /^((?!chrome|android).)*safari/i.test(navigator.userAgent);
    const lenis = isSafari ? null : new Lenis({ duration: 1.1, smoothWheel: true });
    let raf = 0;
    if (lenis) {
      const loop = (time: number) => {
        lenis.raf(time);
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    }

    gsap.registerPlugin(ScrollTrigger);
    const ctx = gsap.context(() => {
      gsap.from("main section:first-of-type > div > *", {
        opacity: 0,
        y: 22,
        duration: 0.8,
        stagger: 0.09,
        ease: "power3.out",
        clearProps: "all",
      });
      gsap.utils.toArray<HTMLElement>("main section").forEach((section) => {
        gsap.from(section, {
          opacity: 0,
          y: 18,
          immediateRender: false,
          duration: 0.7,
          ease: "power2.out",
          scrollTrigger: { trigger: section, start: "top 88%", once: true },
        });
      });
    });

    return () => {
      cancelAnimationFrame(raf);
      lenis?.destroy();
      ctx.revert();
    };
  }, [path]);

  return null;
}
