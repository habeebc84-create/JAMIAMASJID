"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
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

// Runs before first paint: returning visitors (same session), deep links with a
// hash and reduced-motion visitors never see the entry landing, so it can never
// trap a link or flash over the homepage. Without JavaScript the <noscript>
// style below hides it and the homepage is fully usable.
const entryScript = `(function(){try{if(sessionStorage.getItem('jm-entered')==='1'||location.hash||window.matchMedia('(prefers-reduced-motion: reduce)').matches){document.documentElement.dataset.jmEntered='1';return}var done=function(){try{sessionStorage.setItem('jm-entered','1')}catch(e){}document.documentElement.dataset.jmEntered='1'};document.addEventListener('keydown',function(e){if(e.key==='Escape')done()});setTimeout(function(){done();if(document.activeElement&&document.activeElement.blur)document.activeElement.blur()},8500)}catch(e){}})();`;

/**
 * Cinematic entry landing shown once per session before the homepage.
 * Full-bleed licensed dusk photograph (Sheikh Zayed Grand Mosque, Abu Dhabi —
 * credited on screen, never presented as this masjid) with a gold arch
 * outline, floating gold dust, light sweep and staggered rise. Motion is
 * transform/opacity only; dismissal plays a short exit fade, then removes
 * the node completely so it can never block a click afterwards.
 */
export function Entrance({ locale, name, eyebrow }: {
  locale: Locale; name: string; eyebrow: string;
}) {
  const [entered, setEntered] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const screenRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef(0);

  const dismiss = useCallback(() => {
    try { sessionStorage.setItem("jm-entered", "1"); } catch { /* Storage is optional. */ }
    setLeaving(true);
    window.setTimeout(() => {
      document.documentElement.dataset.jmEntered = "1";
      setEntered(true);
      document.getElementById("main")?.focus({ preventScroll: true });
    }, 460);
  }, []);

  useEffect(() => {
    if (document.documentElement.dataset.jmEntered === "1") {
      const frame = requestAnimationFrame(() => setEntered(true));
      return () => cancelAnimationFrame(frame);
    }
    buttonRef.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismiss();
      // The Enter button is the only control: keep Tab on it while shown.
      if (event.key === "Tab") { event.preventDefault(); buttonRef.current?.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      cancelAnimationFrame(frameRef.current);
    };
  }, [dismiss]);

  // Subtle pointer parallax on the photograph (fine pointers only, rAF
  // throttled, transform only). Touch and reduced-motion never see it: the
  // pre-paint script already bypasses the landing for reduced motion.
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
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
    <>
      <script dangerouslySetInnerHTML={{ __html: entryScript }} />
      <noscript><style>{".entry-screen{display:none!important}"}</style></noscript>
      <div
        ref={screenRef}
        className={`entry-screen${leaving ? " entry-leaving" : ""}`}
        role="dialog"
        aria-modal="true"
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
          <button ref={buttonRef} type="button" onClick={dismiss}>
            {enter[locale]} <IconArrow size={18} className="entry-arrow" />
          </button>
        </div>
        <p className="entry-credit">
          Sheikh Zayed Grand Mosque, Abu Dhabi · Photo: Nirmal Dharshana / Pexels
        </p>
      </div>
    </>
  );
}
