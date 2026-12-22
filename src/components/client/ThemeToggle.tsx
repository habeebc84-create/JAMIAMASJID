"use client";
import { useSyncExternalStore } from "react";
import { IconMoon, IconSun } from "@/components/icons";

type Theme = "day" | "night";
const KEY = "jm-theme";

function readTheme() {
  return document.documentElement.dataset.theme === "night" ? "night" : "day";
}

function subscribe(refresh: () => void) {
  const observer = new MutationObserver(refresh);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

/** Day/Night toggle. Preference is stored only in this browser (localStorage). */
export function ThemeToggle({ labels }: { labels: { day: string; night: string; switchToDay: string; switchToNight: string; label: string } }) {
  const theme = useSyncExternalStore(subscribe, readTheme, () => "day");

  function apply(next: Theme) {
    const root = document.documentElement;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
    if (!calm && typeof doc.startViewTransition === "function") {
      doc.startViewTransition(() => commit(next)); // smooth cross-fade between Day and Night
      return;
    }
    if (!calm) {
      root.classList.add("theme-fade");
      window.setTimeout(() => root.classList.remove("theme-fade"), 480);
    }
    commit(next);
  }

  function commit(next: Theme) {
    document.documentElement.dataset.theme = next;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", next === "night" ? "#0a2c24" : "#f7f4eb");
    try {
      localStorage.setItem(KEY, next);
    } catch {
      /* storage blocked: theme still applies for this visit */
    }
  }

  const isNight = theme === "night";
  return (
    <button
      type="button"
      onClick={() => apply(readTheme() === "night" ? "day" : "night")}
      title={isNight ? labels.switchToDay : labels.switchToNight}
      className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line-strong px-3 py-1.5 text-sm max-sm:min-w-11 max-sm:justify-center max-sm:px-2 text-ink transition-colors hover:bg-surface-2"
    >
      <span className={`max-sm:sr-only ${isNight ? "text-ink-muted" : "font-semibold text-heading"}`}>{labels.day}</span>
      <span aria-hidden="true" className="text-ink-muted max-sm:hidden">/</span>
      <span className={`max-sm:sr-only ${isNight ? "font-semibold text-heading" : "text-ink-muted"}`}>{labels.night}</span>
      <span aria-hidden="true" className="grid h-6 w-6 place-items-center text-accent">
        {isNight ? <IconMoon size={18} /> : <IconSun size={18} />}
      </span>
      <span className="sr-only">{`, ${isNight ? labels.switchToDay : labels.switchToNight}`}</span>
    </button>
  );
}
