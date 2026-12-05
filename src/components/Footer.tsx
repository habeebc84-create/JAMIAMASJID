import Link from "next/link";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import type { Locale } from "@/lib/i18n/config";
import { SITE } from "@/lib/site";
import { navItems } from "./nav";
import { IconPin, MosqueMark, Skyline } from "./icons";

export function Footer({ locale, d }: { locale: Locale; d: Dictionary }) {
  const items = [...navItems(locale, d), { href: `/${locale}/donate`, label: d.nav.donate }];
  return (
    <footer className="site-footer relative mt-16 pb-20 md:pb-0">
      <Skyline className="night-only mx-auto -mb-px block h-12 w-60 text-accent" />
      <div className="pattern pattern-sides bg-[var(--emerald)] text-[#f5ebd7] night:border-t night:border-[var(--band-line)] night:bg-[#071a15]">
        <div className="container-x grid gap-8 py-10 md:grid-cols-[1.2fr_2fr]">
          <div>
            <div className="flex items-center gap-3">
              <MosqueMark size={44} className="text-[#d4b477]" />
              <div className="leading-tight">
                <p className="m-0 font-display text-2xl font-semibold" lang="en">{SITE.name}</p>
                <p className="te m-0" lang="te">{SITE.nameTe}</p>
                <p className="ar m-0 text-lg" lang="ar" dir="rtl">{SITE.nameAr}</p>
              </div>
            </div>
            <address className="mt-4 flex gap-2 not-italic text-[#e6dcc5]">
              <IconPin size={18} className="mt-1 shrink-0 text-[#d4b477]" />
              <span>{SITE.address}</span>
            </address>
            <a href={SITE.directionsUrl} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block text-sm text-[#f0d9a6] underline underline-offset-4">
              {d.visit.directions} ↗
            </a>
          </div>
          <div className="grid gap-8 sm:grid-cols-2">
            <nav aria-label={d.footer.quick}>
              <h2 className="m-0 mb-3 text-xs font-bold uppercase tracking-[0.2em] text-[#f0d9a6]">{d.footer.quick}</h2>
              <ul className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[0.95rem]">
                {items.map((it) => (
                  <li key={it.href}><Link href={it.href} className="text-[#f5ebd7] no-underline hover:underline">{it.label}</Link></li>
                ))}
                <li><Link href="/admin/login" lang="en" className="text-[#f5ebd7] no-underline hover:underline">Admin sign in</Link></li>
              </ul>
            </nav>
            <div className="text-[0.92rem] text-[#e6dcc5]">
              <h2 className="m-0 mb-3 text-xs font-bold uppercase tracking-[0.2em] text-[#f0d9a6]">{d.footer.siteInfo}</h2>
              <p className="m-0"><strong className="text-[#f5ebd7]">{d.footer.credits}.</strong> {d.footer.creditsBody}</p>
              <p className="m-0 mt-2"><Link href={`/${locale}/privacy`} className="text-[#f5ebd7] underline underline-offset-4">{d.footer.privacy}</Link></p>
            </div>
          </div>
        </div>
        <div className="border-t border-white/15">
          <div className="container-x flex flex-wrap items-center justify-between gap-2 py-4 text-sm text-[#d9cfb6]">
            <p className="m-0">© {new Date().getFullYear()} {d.footer.rights}</p>
            <a href="#top" className="text-[#f5ebd7] no-underline hover:underline">{d.footer.backToTop} ↑</a>
          </div>
        </div>
      </div>
    </footer>
  );
}
