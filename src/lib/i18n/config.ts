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
      const [tag, ...params] = part.split(";").map((v) => v.trim().toLowerCase());
      const weight = params.find((v) => /^q\s*=/.test(v));
      const q = weight === undefined ? 1 : Number(weight.split("=")[1]);
      return { tag, q };
    })
    .filter((x) => x.tag && x.q > 0 && x.q <= 1)
    .sort((a, b) => b.q - a.q);
  for (const { tag } of ranked) {
    const base = tag.split("-")[0];
    if (isLocale(base)) return base;
  }
  return defaultLocale;
}
