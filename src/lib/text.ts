import type { Localised } from "@/lib/data/types";
import type { Locale } from "@/lib/i18n/config";

/** Pick the requested locale, then English, then any available value. */
export function pick(value: Localised | null | undefined, locale: Locale): string {
  if (!value) return "";
  return [value[locale], value.en, ...Object.values(value)].find((text) => text?.trim()) ?? "";
}

/** Events that have not yet ended (server-side, evaluated per request/revalidation). */
export function upcomingEvents<T extends { startsAt: string; endsAt: string | null }>(events: T[], now: number = Date.now()): T[] {
  return events.filter((e) => new Date(e.endsAt ?? e.startsAt).getTime() >= now);
}
