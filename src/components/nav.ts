import type { Dictionary } from "@/lib/i18n/dictionaries";
import type { Locale } from "@/lib/i18n/config";

export function navItems(locale: Locale, d: Dictionary) {
  const p = (s: string) => `/${locale}${s}`;
  return [
    { href: p(""), label: d.nav.home, exact: true },
    { href: p("/prayer-times"), label: d.nav.prayerTimes },
    { href: p("/about"), label: d.nav.about },
    { href: p("/events"), label: d.nav.events },
    { href: p("/education"), label: d.nav.education },
    { href: p("/community"), label: d.nav.community },
    { href: p("/gallery"), label: d.nav.gallery },
    { href: p("/contact"), label: d.nav.contact },
  ];
}
