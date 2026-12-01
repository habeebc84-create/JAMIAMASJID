import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import "../globals.css";
import { fontVariables } from "@/lib/fonts";
import { isLocale, locales, localeMeta, type Locale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { getSiteData } from "@/lib/data/repository";
import { SITE } from "@/lib/site";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { BottomNav } from "@/components/BottomNav";
import { ArchDefs } from "@/components/icons";
import { RevealObserver } from "@/components/client/RevealObserver";
import { ServiceWorker } from "@/components/client/ServiceWorker";

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export const viewport: Viewport = {
  themeColor: "#f7f4eb",
  width: "device-width",
  initialScale: 1,
};

export async function generateMetadata({ params }: LayoutProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const d = getDictionary(locale);
  return {
    metadataBase: new URL(SITE.url),
    title: { default: d.meta.title, template: `%s | ${SITE.name}, ${SITE.locality}` },
    description: d.meta.description,
    applicationName: SITE.name,
    alternates: {
      canonical: `/${locale}`,
      languages: Object.fromEntries(locales.map((l) => [localeMeta[l].htmlLang, `/${l}`])),
    },
    openGraph: { type: "website", siteName: SITE.name, locale: localeMeta[locale].htmlLang.replace("-", "_"), title: d.meta.title, description: d.meta.description },
    twitter: { card: "summary_large_image", title: d.meta.title, description: d.meta.description },
    formatDetection: { telephone: false },
  };
}

// Pre-paint theme: saved choice, else the device preference. Avoids a flash of the wrong theme.
const themeScript = `(function(){try{var t=localStorage.getItem('jm-theme');if(t!=='day'&&t!=='night'){t=window.matchMedia('(prefers-color-scheme: dark)').matches?'night':'day'}document.documentElement.dataset.theme=t;document.documentElement.dataset.js='1';var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute('content',t==='night'?'#0a2c24':'#f7f4eb')}catch(e){}})();`;

export default async function LocaleLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale: raw } = await params;
  if (!isLocale(raw)) notFound();
  const locale: Locale = raw;
  const meta = localeMeta[locale];
  const d = getDictionary(locale);
  const data = await getSiteData();

  return (
    <html lang={meta.htmlLang} dir={meta.dir} data-theme="day" className={fontVariables} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body id="top">
        <a href="#main" className="skip-link">{d.nav.skip}</a>
        <ArchDefs />
        <Header locale={locale} d={d} donationsVerified={Boolean(data.payment)} />
        {!meta.reviewed && (
          <p role="note" className="m-0 border-b border-line bg-surface-2 px-4 py-2 text-center text-sm text-ink-muted">
            {d.meta.translationNotice} <span lang="en">(Draft translation — awaiting native-speaker review.)</span>
          </p>
        )}
        <main id="main" tabIndex={-1} className="outline-none">{children}</main>
        <Footer locale={locale} d={d} />
        <BottomNav locale={locale} d={d} />
        <RevealObserver />
        <ServiceWorker />
      </body>
    </html>
  );
}
