import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import "../globals.css";
import { fontVariables } from "@/lib/fonts";
import { isLocale, locales, localeMeta, type Locale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { publishedContent } from "@/lib/page";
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
  const data = await getSiteData();
  const d = getDictionary(locale, data.translations[locale]);
  const seo = publishedContent(data.content, "seo", "home", locale);
  const title = seo?.seo_title || seo?.title || d.meta.title;
  const description = seo?.seo_description || seo?.body || d.meta.description;
  return {
    metadataBase: new URL(SITE.url),
    title: { default: title, template: `%s | ${SITE.name}, ${SITE.locality}` },
    description,
    applicationName: SITE.name,
    alternates: {
      canonical: `/${locale}`,
      languages: Object.fromEntries(locales.map((l) => [localeMeta[l].htmlLang, `/${l}`])),
    },
    openGraph: { type: "website", siteName: SITE.name, locale: localeMeta[locale].htmlLang.replace("-", "_"), title, description },
    twitter: { card: "summary_large_image", title, description },
    formatDetection: { telephone: false },
  };
}

// Pre-paint theme: saved choice, else the device preference. Avoids a flash of the wrong theme.
/**
 * Without JavaScript, React cannot swap the streamed page body in for the loading
 * boundary's fallback, so the content would stay inside a hidden div. Show it in
 * place of the fallback (between the header and the footer) instead. The override sits
 * in the first cascade layer because Tailwind's preflight hides [hidden] with a layered
 * !important, and important rules in earlier layers win.
 */
const noScriptCss = `body{display:flex;flex-direction:column}main:has(.page-loading-mark){display:none}body>div[id^="S:"]{order:1}@layer properties{body>div[hidden][id^="S:"]{display:block!important}}body>footer{order:2}`;

const themeScript = `(function(){try{var t=localStorage.getItem('jm-theme');if(t!=='day'&&t!=='night'){t=window.matchMedia('(prefers-color-scheme: dark)').matches?'night':'day'}document.documentElement.dataset.theme=t;var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute('content',t==='night'?'#0a2c24':'#f7f4eb')}catch(e){}})();`;

export default async function LocaleLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale: raw } = await params;
  if (!isLocale(raw)) notFound();
  const locale: Locale = raw;
  const meta = localeMeta[locale];
  const data = await getSiteData();
  const d = getDictionary(locale, data.translations[locale]);
  const publishedPagePaths = data.content
    .filter((row) => row.kind === "page")
    .map((row) => `/${row.locale}/info/${encodeURIComponent(row.slug)}`);
  const banners = data.content.filter((row) => row.kind === "banner" && row.locale === locale);

  return (
    <html lang={meta.htmlLang} dir={meta.dir} data-theme="day" className={fontVariables} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <noscript><style dangerouslySetInnerHTML={{ __html: noScriptCss }} /></noscript>
      </head>
      <body id="top">
        <a href="#main" className="skip-link">{d.nav.skip}</a>
        <ArchDefs />
        <Header locale={locale} d={d} donationsVerified={Boolean(data.payment)} publishedPagePaths={publishedPagePaths} />
        {!meta.reviewed && (
          <p role="note" className="m-0 border-b border-line bg-surface-2 px-4 py-2 text-center text-sm text-ink-muted">
            {d.meta.translationNotice} <span lang="en">(Draft translation — awaiting native-speaker review.)</span>
          </p>
        )}
        {banners.map((banner) => (
          <aside key={banner.slug} className="border-b border-line bg-surface-2 px-4 py-3 text-center">
            <strong>{banner.title}</strong>
            {banner.body && <p className="m-0 whitespace-pre-line text-sm">{banner.body}</p>}
          </aside>
        ))}
        <main id="main" tabIndex={-1} className="site-entrance outline-none">{children}</main>
        <Footer locale={locale} d={d} />
        <BottomNav locale={locale} d={d} />
        <RevealObserver />
        <ServiceWorker />
      </body>
    </html>
  );
}
