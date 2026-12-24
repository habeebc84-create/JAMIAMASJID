"use client";

import { useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { IconArrow, MosqueMark } from "../icons";
import type { Locale } from "@/lib/i18n/config";

const enter = {
  en: "Enter website", te: "వెబ్‌సైట్‌లోకి ప్రవేశించండి",
  ur: "ویب سائٹ میں داخل ہوں", ar: "دخول الموقع",
};

// Deterministic gold dust: fixed positions so server and client render the
// same particles (no hydration mismatch, no random layout shift).
const PARTICLES = Array.from({ length: 26 }, (_, i) => ({
  left: `${(i * 37 + 11) % 100}%`,
  size: 3 + (i % 4),
  delay: `${(i % 9) * 0.9}s`,
  duration: `${7 + (i % 5) * 1.7}s`,
  drift: `${((i % 7) - 3) * 14}px`,
}));

// Closed in server HTML so a failed or delayed script cannot lock the page.
// The native dialog handles focus, Escape and the modal background.
export function Entrance({ locale, name, eyebrow }: {
  locale: Locale; name: string; eyebrow: string;
}) {
  const [entered, setEntered] = useState(false);
  const screenRef = useRef<HTMLDialogElement>(null);
  const frameRef = useRef(0);

  useLayoutEffect(() => {
    const screen = screenRef.current;
    if (!screen) return;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let skip = motion.matches || location.hash !== "" || window.scrollY > 0 ||
      !screen.showModal || document.activeElement !== document.body;
    try { skip ||= sessionStorage.getItem("jm-entered") === "1"; } catch { skip = true; }
    if (skip) {
      const frame = requestAnimationFrame(() => setEntered(true));
      return () => cancelAnimationFrame(frame);
    }
    screen.showModal();
    const close = () => screen.close();
    const timer = window.setTimeout(close, 2300);
    motion.addEventListener("change", close);
    window.addEventListener("hashchange", close);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("hashchange", close);
      motion.removeEventListener("change", close);
      cancelAnimationFrame(frameRef.current);
    };
  }, []);

  // Subtle pointer parallax on the photograph (fine pointers only, rAF
  // throttled, transform only). Touch and reduced-motion never see it: the
  // motion check already bypasses the landing for reduced motion.
  const onPointerMove = (event: PointerEvent<HTMLDialogElement>) => {
    if (event.pointerType !== "mouse") return;
    const el = screenRef.current;
    if (!el) return;
    const x = event.clientX / window.innerWidth - 0.5;
    const y = event.clientY / window.innerHeight - 0.5;
    cancelAnimationFrame(frameRef.current);
    frameRef.current = requestAnimationFrame(() => {
      el.style.setProperty("--entry-px", `${(x * -14).toFixed(1)}px`);
      el.style.setProperty("--entry-py", `${(y * -10).toFixed(1)}px`);
    });
  };

  if (entered) return null;
  return (
    <dialog
      ref={screenRef}
      className="entry-screen"
      onClose={() => {
        try { sessionStorage.setItem("jm-entered", "1"); } catch { /* Storage disabled. */ }
        document.getElementById("main")?.focus({ preventScroll: true });
        setEntered(true);
      }}
      aria-labelledby="entry-name"
      onPointerMove={onPointerMove}
    >
      <div className="entry-bg" aria-hidden="true"><div className="entry-photo" /></div>
      <div className="entry-shade" aria-hidden="true" />
      <div className="entry-lattice" aria-hidden="true" />
      <div className="entry-particles" aria-hidden="true">
        {PARTICLES.map((p, i) => (
          <span
            key={i}
            style={{
              left: p.left,
              width: p.size,
              height: p.size,
              animationDelay: p.delay,
              animationDuration: p.duration,
              "--entry-drift": p.drift,
            } as CSSProperties}
          />
        ))}
      </div>
      <div className="entry-arch-outline" aria-hidden="true">
        <span className="entry-arch-diamond" />
        <span className="entry-sweep" />
      </div>
      <div className="entry-frame" aria-hidden="true">
        <span className="entry-corner entry-corner-tl" />
        <span className="entry-corner entry-corner-tr" />
        <span className="entry-corner entry-corner-bl" />
        <span className="entry-corner entry-corner-br" />
      </div>
      <div className="entry-center">
        <div className="entry-medallion" aria-hidden="true">
          <MosqueMark size={40} className="entry-mark" />
        </div>
        <p className="entry-eyebrow"><span>{eyebrow}</span></p>
        <p id="entry-name" className="font-display font-semibold">{name}</p>
        <span className="entry-rule" aria-hidden="true"><span /></span>
        <button type="button" onClick={() => screenRef.current?.close()}>
          {enter[locale]} <IconArrow size={18} className="entry-arrow" />
        </button>
      </div>
      <p className="entry-credit">
        Sheikh Zayed Grand Mosque, Abu Dhabi · Photo: Nirmal Dharshana / Pexels
      </p>
    </dialog>
  );
}
