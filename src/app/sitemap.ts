import type { MetadataRoute } from "next";
import { locales, localeMeta } from "@/lib/i18n/config";
import { SITE } from "@/lib/site";

const PATHS = ["", "/prayer-times", "/about", "/events", "/education", "/community", "/gallery", "/contact", "/donate", "/ramadan", "/privacy"];

export default function sitemap(): MetadataRoute.Sitemap {
  return PATHS.flatMap((p) =>
    locales.map((l) => ({
      url: `${SITE.url}/${l}${p}`,
      changeFrequency: p === "/prayer-times" || p === "" ? "daily" : "weekly",
      priority: p === "" ? 1 : 0.7,
      alternates: { languages: Object.fromEntries(locales.map((x) => [localeMeta[x].htmlLang, `${SITE.url}/${x}${p}`])) },
    })),
  );
}
