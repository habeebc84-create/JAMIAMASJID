import type { Dictionary } from "@/lib/i18n/dictionaries";
import type { Locale } from "@/lib/i18n/config";
import { ActiveLink } from "./client/ActiveLink";
import { IconCalendar, IconClock, IconDome, IconHeartHand } from "./icons";

export function BottomNav({ locale, d }: { locale: Locale; d: Dictionary }) {
  const items = [
    { href: `/${locale}`, label: d.nav.home, icon: <IconDome size={22} />, exact: true },
    { href: `/${locale}/prayer-times`, label: d.nav.prayerTimes, icon: <IconClock size={22} /> },
    { href: `/${locale}/events`, label: d.nav.events, icon: <IconCalendar size={22} /> },
    { href: `/${locale}/donate`, label: d.nav.donate, icon: <IconHeartHand size={22} /> },
  ];
  return (
    <nav aria-label={d.nav.mobile} className="bottom-nav md:hidden">
      <ul className="grid grid-cols-4">
        {items.map((it) => (
          <li key={it.href}>
            <ActiveLink href={it.href} exact={it.exact} className="flex min-h-16 flex-col items-center justify-center gap-1 text-[0.75rem] text-ink-muted no-underline">
              <span className="text-heading">{it.icon}</span>
              {it.label}
            </ActiveLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
