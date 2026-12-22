"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { IconArrow } from "../icons";
import type { Locale } from "@/lib/i18n/config";

const enter = {
  en: "Enter website", te: "వెబ్‌సైట్‌లోకి ప్రవేశించండి",
  ur: "ویب سائٹ میں داخل ہوں", ar: "دخول الموقع",
};

export function Entrance({ locale, name }: {
  locale: Locale; name: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [entered, setEntered] = useState(false);

  useLayoutEffect(() => {
    const panel = ref.current;
    if (!panel) return;
    const skip = location.hash || window.scrollY > 0 || document.activeElement !== document.body ||
      matchMedia("(prefers-reduced-motion: reduce)").matches;
    try {
      if (!panel.dataset.play && sessionStorage.getItem("jm-entered") === "1") panel.hidden = true;
      if (!skip) sessionStorage.setItem("jm-entered", "1");
    } catch { /* Keep navigation available without storage. */ }
    if (skip || panel.hidden) {
      const frame = requestAnimationFrame(() => setEntered(true));
      return () => cancelAnimationFrame(frame);
    }
    panel.dataset.play = "true";
    const finish = () => setEntered(true);
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") finish(); };
    const timer = setTimeout(finish, 1750);
    document.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  if (entered) return null;
  return (
    <div ref={ref} className="entry-screen">
      <div className="entry-center">
        <svg className="entry-art" viewBox="0 0 320 180" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
          <path pathLength="1" d="M13 166H307M46 166V70L41 63H65L60 70V166M46 63V46Q46 40 53 32Q60 40 60 46V63M53 32V23M260 166V70L255 63H279L274 70V166M260 63V46Q260 40 267 32Q274 40 274 46V63M267 32V23" />
          <path pathLength="1" d="M60 119H260M60 125H260M100 119C90 76 142 68 160 42C178 68 230 76 220 119M160 42V30M157 11A11 11 0 1 0 171 24A10 10 0 0 1 157 11ZM65 119Q64 106 82 94Q100 106 99 119M221 119Q220 106 238 94Q256 106 255 119"/>
          <path pathLength="1" d="M140 166V151Q140 141 160 131Q180 141 180 151V166M74 166V150Q74 143 84 138Q94 143 94 150V166M107 166V150Q107 143 117 138Q127 143 127 150V166M193 166V150Q193 143 203 138Q213 143 213 150V166M226 166V150Q226 143 236 138Q246 143 246 150V166"/>
        </svg>
        <p id="entry-name" className="font-display font-semibold">{name}</p>
        <button type="button" onClick={() => setEntered(true)}>{enter[locale]} <IconArrow size={18} /></button>
      </div>
    </div>
  );
}
