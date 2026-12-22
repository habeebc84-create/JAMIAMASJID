import type { MetadataRoute } from "next";
import { locales, localeMeta } from "@/lib/i18n/config";
import { getSiteData } from "@/lib/data/repository";
import { SITE } from "@/lib/site";

const PATHS = ["", "/prayer-times", "/about", "/events", "/education", "/community", "/gallery", "/contact", "/donate", "/ramadan", "/privacy"];

export const revalidate = 1800;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const fixed = PATHS.flatMap((p) =>
    locales.map((l) => ({
      url: `${SITE.url}/${l}${p}`,
      changeFrequency: p === "/prayer-times" || p === "" ? "daily" : "weekly",
      priority: p === "" ? 1 : 0.7,
      alternates: { languages: Object.fromEntries(locales.map((x) => [localeMeta[x].htmlLang, `${SITE.url}/${x}${p}`])) },
    })),
  );
  const { content } = await getSiteData();
  const pages = content.filter((entry) => entry.kind === "page");
  return [...fixed, ...pages.map((entry) => ({
    url: `${SITE.url}/${entry.locale}/info/${entry.slug}`,
    alternates: {
      languages: Object.fromEntries(pages.filter((other) => other.slug === entry.slug).map((other) => [
        localeMeta[other.locale].htmlLang, `${SITE.url}/${other.locale}/info/${other.slug}`,
      ])),
    },
  }))];
}
