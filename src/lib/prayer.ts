/**
 * Prayer schedule logic. Pure functions, no I/O — unit tested in tests/unit/prayer.test.ts.
 *
 * Times are committee-confirmed wall-clock times in Asia/Kolkata ("HH:MM", 24h).
 * India Standard Time is a fixed UTC+05:30 offset with no daylight saving, so
 * converting a wall-clock IST time to an instant is exact.
 *
 * Confirmed times are separate from estimates. Callers can opt into labelled
 * astronomical start times; congregation and Jumu'ah times are never estimated.
 */

import { calcPrayerTimes } from "./prayer-calc";

export const DAILY_PRAYERS = ["fajr", "dhuhr", "asr", "maghrib", "isha"] as const;
export type DailyPrayer = (typeof DAILY_PRAYERS)[number];
export type PrayerKey = DailyPrayer | "jumuah";

export type PrayerTime = { adhan: string | null; jamaat: string | null };
export type PrayerTimes = Record<PrayerKey, PrayerTime>;

export type PrayerSchedule = {
  id: string;
  label: string;
  /** inclusive ISO dates (YYYY-MM-DD); null = open-ended */
  validFrom: string | null;
  validTo: string | null;
  isRamadan: boolean;
  status: "draft" | "published";
  /** ISO instant; schedule is hidden before this */
  publishAt: string | null;
  times: PrayerTimes;
  updatedAt: string;
};

export type PrayerOverride = {
  date: string; // YYYY-MM-DD
  prayer: PrayerKey;
  adhan: string | null;
  jamaat: string | null;
  note?: string | null;
};

export const IST_OFFSET_MINUTES = 330;
const DAY_MS = 86_400_000;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isValidTime(value: string | null | undefined): value is string {
  return typeof value === "string" && TIME_RE.test(value);
}

export function emptyTimes(): PrayerTimes {
  return {
    fajr: { adhan: null, jamaat: null },
    dhuhr: { adhan: null, jamaat: null },
    asr: { adhan: null, jamaat: null },
    maghrib: { adhan: null, jamaat: null },
    isha: { adhan: null, jamaat: null },
    jumuah: { adhan: null, jamaat: null },
  };
}

/** Calendar date (YYYY-MM-DD) in IST for an instant. */
export function istDateString(now: Date): string {
  const shifted = new Date(now.getTime() + IST_OFFSET_MINUTES * 60_000);
  return shifted.toISOString().slice(0, 10);
}

/** 0 = Sunday … 5 = Friday, in IST. */
export function istWeekday(now: Date): number {
  const shifted = new Date(now.getTime() + IST_OFFSET_MINUTES * 60_000);
  return shifted.getUTCDay();
}

export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  return new Date(d.getTime() + days * DAY_MS).toISOString().slice(0, 10);
}

export function weekdayOf(isoDate: string): number {
  return new Date(`${isoDate}T00:00:00Z`).getUTCDay();
}

/** Instant for an IST wall-clock time on an IST date. */
export function istInstant(isoDate: string, hhmm: string): Date {
  const [h, m] = hhmm.split(":").map(Number);
  const utcMidnight = Date.parse(`${isoDate}T00:00:00Z`);
  return new Date(utcMidnight + (h * 60 + m - IST_OFFSET_MINUTES) * 60_000);
}

function inRange(date: string, from: string | null, to: string | null) {
  return (!from || date >= from) && (!to || date <= to);
}

/** Published schedules visible at `now` that apply to `date`. Ramadan schedules win over regular ones; later validFrom wins. */
export function scheduleForDate(schedules: PrayerSchedule[], date: string, now: Date): PrayerSchedule | null {
  const candidates = schedules.filter(
    (s) =>
      s.status === "published" &&
      (!s.publishAt || Date.parse(s.publishAt) <= now.getTime()) &&
      inRange(date, s.validFrom, s.validTo),
  );
  candidates.sort((a, b) => {
    if (a.isRamadan !== b.isRamadan) return a.isRamadan ? -1 : 1;
    return (b.validFrom ?? "").localeCompare(a.validFrom ?? "");
  });
  return candidates[0] ?? null;
}

/** Confirmed times for one date after applying date-specific overrides. Invalid values are dropped, never guessed. */
export function timesForDate(
  schedules: PrayerSchedule[],
  overrides: PrayerOverride[],
  date: string,
  now: Date,
): { times: PrayerTimes; schedule: PrayerSchedule | null } {
  const schedule = scheduleForDate(schedules, date, now);
  const base = schedule ? schedule.times : emptyTimes();
  const times = emptyTimes();
  for (const key of Object.keys(times) as PrayerKey[]) {
    const t = base[key];
    times[key] = {
      adhan: isValidTime(t?.adhan) ? t.adhan : null,
      jamaat: isValidTime(t?.jamaat) ? t.jamaat : null,
    };
  }
  for (const o of overrides) {
    if (o.date !== date) continue;
    times[o.prayer] = {
      adhan: isValidTime(o.adhan) ? o.adhan : null,
      jamaat: isValidTime(o.jamaat) ? o.jamaat : null,
    };
  }
  return { times, schedule };
}

export type Estimate = { lat: number; lng: number };

/**
 * Same as timesForDate, but any daily prayer with no committee time gets an
 * astronomically ESTIMATED start time in `adhan`, flagged via `estimated`.
 * Jamaat and Jumu'ah are never estimated.
 */
export function timesWithEstimates(
  schedules: PrayerSchedule[],
  overrides: PrayerOverride[],
  date: string,
  now: Date,
  where: Estimate,
): { times: PrayerTimes; schedule: PrayerSchedule | null; estimated: DailyPrayer[] } {
  const res = timesForDate(schedules, overrides, date, now);
  const calc = calcPrayerTimes(date, where.lat, where.lng);
  const estimated: DailyPrayer[] = [];
  for (const p of DAILY_PRAYERS) {
    if (!res.times[p].adhan && !res.times[p].jamaat) {
      res.times[p] = { adhan: calc[p], jamaat: null };
      estimated.push(p);
    }
  }
  return { ...res, estimated };
}

export type NextPrayer = {
  prayer: PrayerKey;
  kind: "jamaat" | "adhan";
  estimated: boolean;
  date: string;
  time: string;
  at: Date;
};

/** Prayers held on a date, in order. On Friday, Jumu'ah replaces Dhuhr when Jumu'ah has a confirmed time. */
export function prayersForDate(times: PrayerTimes, date: string): PrayerKey[] {
  const friday = weekdayOf(date) === 5;
  const hasJumuah = Boolean(times.jumuah.jamaat || times.jumuah.adhan);
  return DAILY_PRAYERS.map((p) => (p === "dhuhr" && friday && hasJumuah ? "jumuah" : p));
}

/**
 * Earliest upcoming prayer by clock time, preferring a confirmed Jamaat time
 * for each prayer. If a location is provided, approximate starts can fill gaps.
 */
export function getNextPrayer(
  now: Date,
  schedules: PrayerSchedule[],
  overrides: PrayerOverride[],
  lookaheadDays = 2,
  where?: Estimate,
): NextPrayer | null {
  const today = istDateString(now);
  for (let d = 0; d < lookaheadDays; d++) {
    const date = addDays(today, d);
    const { times, estimated } = where
      ? timesWithEstimates(schedules, overrides, date, now, where)
      : { ...timesForDate(schedules, overrides, date, now), estimated: [] as DailyPrayer[] };
    let next: NextPrayer | null = null;
    for (const prayer of prayersForDate(times, date)) {
      const t = times[prayer];
      const time = t.jamaat ?? t.adhan;
      if (!time) continue;
      const at = istInstant(date, time);
      if (at > now && (!next || at < next.at)) {
        next = { prayer, kind: t.jamaat ? "jamaat" : "adhan", estimated: prayer !== "jumuah" && estimated.includes(prayer), date, time, at };
      }
    }
    if (next) return next;
  }
  return null;
}

export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

/** "13:05" → "1:05 PM" */
export function to12h(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function hasAnyConfirmed(times: PrayerTimes): boolean {
  return (Object.values(times) as PrayerTime[]).some((t) => t.adhan || t.jamaat);
}
