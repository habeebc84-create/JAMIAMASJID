"use client";
import { usePathname } from "next/navigation";
import { locales, localeMeta, type Locale } from "@/lib/i18n/config";
import { IconGlobe } from "@/components/icons";

/** Native language select for keyboard and screen-reader users. */
export function LanguageSwitcher({ current, label }: { current: Locale; label: string }) {
  const pathname = usePathname() ?? `/${current}`;
  const rest = pathname.replace(/^\/(en|te|ur|ar)(?=\/|$)/, "");
  const hrefFor = (l: Locale) => `/${l}${rest}`;

  return (
    <label className="relative inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line-strong focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand ps-3 pe-2 text-sm text-ink hover:bg-surface-2">
      <IconGlobe size={17} className="text-accent" />
      <span className="sr-only">{label}</span>
      <select
        value={current}
        onChange={(e) => {
          const next = e.target.value as Locale;
          document.cookie = `jm-locale=${next}; path=/; max-age=31536000; samesite=lax`;
          window.location.assign(hrefFor(next) + window.location.search + window.location.hash);
        }}
        className="cursor-pointer appearance-none bg-transparent py-1.5 pe-5 text-sm outline-none"
      >
        {locales.map((l) => (
          <option key={l} value={l} lang={localeMeta[l].htmlLang} className="bg-surface text-ink">
            {localeMeta[l].native}
          </option>
        ))}
      </select>
      <span aria-hidden="true" className="pointer-events-none absolute end-2.5 text-[10px] text-ink-muted">▼</span>
    </label>
  );
}
