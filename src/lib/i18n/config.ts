export const locales = ["en", "te", "ur", "ar"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "en";

export const localeMeta: Record<Locale, { label: string; native: string; dir: "ltr" | "rtl"; htmlLang: string; reviewed: boolean }> = {
  en: { label: "English", native: "English", dir: "ltr", htmlLang: "en-IN", reviewed: true },
  te: { label: "Telugu", native: "తెలుగు", dir: "ltr", htmlLang: "te-IN", reviewed: false },
  ur: { label: "Urdu", native: "اردو", dir: "rtl", htmlLang: "ur-IN", reviewed: false },
  ar: { label: "Arabic", native: "العربية", dir: "rtl", htmlLang: "ar", reviewed: false },
};

export function isLocale(value: string): value is Locale {
  return (locales as readonly string[]).includes(value);
}

/** Pick the best supported locale from an Accept-Language header. */
export function matchLocale(acceptLanguage: string | null | undefined): Locale {
  if (!acceptLanguage) return defaultLocale;
  const ranked = acceptLanguage
    .split(",")
    .map((part) => {
      const [tag, q] = part.trim().split(";q=");
      return { tag: tag.toLowerCase(), q: q ? Number(q) : 1 };
    })
    .filter((x) => x.tag && !Number.isNaN(x.q))
    .sort((a, b) => b.q - a.q);
  for (const { tag } of ranked) {
    const base = tag.split("-")[0];
    if (isLocale(base)) return base;
  }
  return defaultLocale;
}
