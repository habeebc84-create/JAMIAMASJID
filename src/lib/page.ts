import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, locales, localeMeta, type Locale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";

export async function resolveLocale(params: Promise<{ locale: string }>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return { locale: locale as Locale, d: getDictionary(locale as Locale), htmlLang: localeMeta[locale as Locale].htmlLang };
}

/** Unique title/description + canonical + hreflang for an inner page. */
export async function pageMetadata(params: Promise<{ locale: string }>, path: string, pick: (d: ReturnType<typeof getDictionary>) => { title: string; description?: string }): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const d = getDictionary(locale);
  const { title, description } = pick(d);
  return {
    title,
    description: description ?? d.meta.description,
    alternates: {
      canonical: `/${locale}${path}`,
      languages: Object.fromEntries(locales.map((l) => [localeMeta[l].htmlLang, `/${l}${path}`])),
    },
    openGraph: { title, description: description ?? d.meta.description },
  };
}
