"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";

/** Adds .is-visible to .reveal elements as they enter the viewport, and drives the subtle .parallax photo drift. Both are skipped for reduced motion. */
export function RevealObserver() {
  const pathname = usePathname();
  useEffect(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>(".reveal:not(.is-visible)"));
    if (!("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      els.forEach((el) => el.classList.add("is-visible"));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.add("is-visible");
            io.unobserve(e.target);
          }
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.05 },
    );
    els.forEach((el) => io.observe(el));

    // Subtle parallax: only elements on screen are updated, one rAF per scroll burst.
    const layers = Array.from(document.querySelectorAll<HTMLElement>(".parallax"));
    let frame = 0;
    const update = () => {
      frame = 0;
      const vh = window.innerHeight;
      for (const el of layers) {
        const r = el.getBoundingClientRect();
        if (r.bottom < 0 || r.top > vh) continue;
        const progress = (r.top + r.height / 2 - vh / 2) / vh; // -1..1 around the centre
        el.style.setProperty("--py", String(Math.max(-14, Math.min(14, -progress * 18)).toFixed(1)));
      }
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
    if (layers.length) {
      update();
      window.addEventListener("scroll", onScroll, { passive: true });
    }
    return () => {
      io.disconnect();
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [pathname]);
  return null;
}
