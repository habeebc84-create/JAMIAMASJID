import Link from "next/link";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import type { Locale } from "@/lib/i18n/config";
import { SITE } from "@/lib/site";
import { MosqueMark, IconHeartHand } from "./icons";
import { navItems } from "./nav";
import { ActiveLink } from "./client/ActiveLink";
import { ThemeToggle } from "./client/ThemeToggle";
import { LanguageSwitcher } from "./client/LanguageSwitcher";
import { MobileMenu } from "./client/MobileMenu";

export function Brand({ locale, size = "md" }: { locale: Locale; d?: Dictionary; size?: "md" | "sm" }) {
  return (
    <Link href={`/${locale}`} className="flex items-center gap-3 text-heading no-underline">
      <MosqueMark size={size === "md" ? 46 : 38} className="shrink-0 text-heading night:text-accent" />
      <span className="flex flex-col leading-none">
        <span className="whitespace-nowrap font-display text-[1.7rem] font-semibold tracking-tight max-sm:text-[1.45rem]" lang="en">{SITE.name}</span>
        <span className="te mt-1 whitespace-nowrap text-[0.95rem]" lang="te">{SITE.nameTe}</span>
      </span>
    </Link>
  );
}

export function Header({ locale, d, donationsVerified, publishedPagePaths }: {
  locale: Locale;
  d: Dictionary;
  donationsVerified: boolean;
  publishedPagePaths: string[];
}) {
  const items = navItems(locale, d);
  const themeLabels = d.theme;
  const adminSignIn = (
    <Link href="/admin/login" lang="en" className="inline-flex min-h-11 items-center whitespace-nowrap text-sm font-semibold text-heading underline underline-offset-4 xl:min-h-0 xl:text-xs">
      Admin sign in
    </Link>
  );
  const donate = (
    <Link
      href={`/${locale}/donate`}
      className={`btn btn-sm ${donationsVerified ? "btn-primary" : "btn-pending"}`}
      aria-label={donationsVerified ? d.nav.donate : `${d.nav.donate} (${d.nav.pending})`}
    >
      <IconHeartHand size={18} />
      {d.nav.donate}
      {!donationsVerified && <span className="hidden text-[0.7rem] font-normal opacity-80 2xl:inline">· {d.nav.pending}</span>}
    </Link>
  );
  return (
    <header className="site-header">
      <div className="container-x flex h-[72px] items-center justify-between gap-4 xl:h-[84px]">
        <div className="flex items-center gap-5">
          <div>
            <Brand locale={locale} d={d} />
            <div className="mt-1 hidden text-center leading-tight xl:block">{adminSignIn}</div>
          </div>
          <span aria-hidden="true" className="hidden h-10 w-px bg-line-strong 2xl:block" />
          <span className="hidden text-[0.68rem] font-semibold uppercase leading-tight tracking-[0.2em] text-ink-muted 2xl:block">
            {SITE.locality},<br />{SITE.region}
          </span>
        </div>

        <nav aria-label={d.nav.main} className="hidden xl:block">
          <ul className="flex items-center gap-3 2xl:gap-5">
            {items.map((it) => (
              <li key={it.href}>
                <ActiveLink href={it.href} exact={it.exact} className="nav-link">{it.label}</ActiveLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="hidden items-center gap-2.5 xl:flex">
          {donate}
          <LanguageSwitcher current={locale} label={d.nav.language} publishedPagePaths={publishedPagePaths} />
          <ThemeToggle labels={themeLabels} />
        </div>

        <div className="flex items-center gap-1 xl:hidden">
          <ThemeToggle labels={themeLabels} />
          <MobileMenu
            items={[...items, { href: `/${locale}/donate`, label: d.nav.donate }]}
            labels={{ menu: d.nav.menu, close: d.nav.closeMenu, nav: d.nav.main }}
            extras={
              <>
                {adminSignIn}
                <LanguageSwitcher current={locale} label={d.nav.language} publishedPagePaths={publishedPagePaths} />
              </>
            }
          />
        </div>
      </div>
    </header>
  );
}
