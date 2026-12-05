import en from "./dictionaries/en.json";
import te from "./dictionaries/te.json";
import ur from "./dictionaries/ur.json";
import ar from "./dictionaries/ar.json";
import type { Locale } from "./config";

export type Dictionary = typeof en;

type Json = { [k: string]: unknown };
function deepMerge<T>(base: T, over: unknown): T {
  if (!over || typeof over !== "object") return base;
  const out: Json = { ...(base as Json) };
  for (const [k, v] of Object.entries(over as Json)) {
    if (k.startsWith("_")) continue;
    const b = (base as Json)[k];
    if (b && typeof b === "object" && v && typeof v === "object") out[k] = deepMerge(b, v);
    else if (typeof v === "string" && typeof b === "string" && v.length > 0) out[k] = v;
  }
  return out as T;
}

const cache = new Map<Locale, Dictionary>();

/** English is the reviewed source. Other locales are draft overlays: any missing key falls back to English. */
export function getDictionary(locale: Locale, overrides?: Record<string, string>): Dictionary {
  let dict = cache.get(locale);
  if (!dict) {
    const overlay = { en: {}, te, ur, ar }[locale];
    dict = deepMerge(en, overlay);
    cache.set(locale, dict);
  }
  return overrides ? applyTranslations(dict, overrides) : dict;
}

function applyTranslations<T>(base: T, overrides: Record<string, string>, prefix = ""): T {
  const entries = Object.entries(base as Json).map(([key, current]) => {
    const path = prefix + key;
    if (current && typeof current === "object" && !Array.isArray(current)) {
      return [key, applyTranslations(current, overrides, path + ".")];
    }
    const value = Object.hasOwn(overrides, path) ? overrides[path] : undefined;
    return [key, typeof current === "string" && value?.trim() ? value : current];
  });
  return Object.fromEntries(entries) as T;
}
