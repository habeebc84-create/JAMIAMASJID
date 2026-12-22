import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, locales, localeMeta, type Locale } from "@/lib/i18n/config";
import { getSiteData } from "@/lib/data/repository";
import type { PublishedContent } from "@/lib/data/types";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { OG_IMAGE, SITE } from "@/lib/site";

export async function resolveLocale(params: Promise<{ locale: string }>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const data = await getSiteData();
  return { locale, d: getDictionary(locale, data.translations[locale]), htmlLang: localeMeta[locale].htmlLang };
}

export function publishedContent(rows: PublishedContent[], kind: PublishedContent["kind"], slug: string, locale: Locale) {
  return rows.find((row) => row.kind === kind && row.slug === slug && row.locale === locale);
}

/** Unique title/description + canonical + hreflang for an inner page. */
export async function pageMetadata(params: Promise<{ locale: string }>, path: string, pick: (d: ReturnType<typeof getDictionary>) => { title: string; description?: string }): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const data = await getSiteData();
  const d = getDictionary(locale, data.translations[locale]);
  const fallback = pick(d);
  const seo = publishedContent(data.content, "seo", path.slice(1).replaceAll("/", "-") || "home", locale);
  const title = seo?.seo_title || seo?.title || fallback.title;
  const description = seo?.seo_description || seo?.body || fallback.description || d.meta.description;
  return {
    title,
    description,
    alternates: {
      canonical: `/${locale}${path}`,
      languages: Object.fromEntries(locales.map((l) => [localeMeta[l].htmlLang, `/${l}${path}`])),
    },
    openGraph: {
      type: "website", siteName: SITE.name,
      locale: localeMeta[locale].htmlLang.replace("-", "_"),
      url: `/${locale}${path}`, title, description, images: [OG_IMAGE],
    },
    twitter: { card: "summary_large_image", title, description, images: [OG_IMAGE] },
  };
}
