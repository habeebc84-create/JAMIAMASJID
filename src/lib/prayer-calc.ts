/**
 * Astronomical prayer START-time estimates (standard PrayTimes-style algorithm).
 * Used ONLY as a labelled fallback until the masjid committee publishes its own
 * Adhan/Jamaat times. Method: University of Islamic Sciences, Karachi (Fajr 18°,
 * Isha 18°), Hanafi Asr (shadow factor 2). Output is IST "HH:MM" (24h).
 * Never produces Jamaat or Jumu'ah times — those are committee decisions.
 */
import type { DailyPrayer } from "./prayer";

export const CALC_METHOD = { fajrAngle: 18, ishaAngle: 18, asrFactor: 2, name: "Karachi, Hanafi Asr" } as const;

const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;
const fixHour = (h: number) => ((h % 24) + 24) % 24;
const fixAngle = (a: number) => ((a % 360) + 360) % 360;

function julian(isoDate: string): number {
  const [y0, m0, d] = isoDate.split("-").map(Number);
  let y = y0, m = m0;
  if (m <= 2) { y -= 1; m += 12; }
  const A = Math.floor(y / 100);
  const B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
}

function sunPosition(jd: number) {
  const D = jd - 2451545.0;
  const g = fixAngle(357.529 + 0.98560028 * D);
  const q = fixAngle(280.459 + 0.98564736 * D);
  const L = fixAngle(q + 1.915 * Math.sin(rad(g)) + 0.02 * Math.sin(rad(2 * g)));
  const e = 23.439 - 0.00000036 * D;
  const RA = fixHour(deg(Math.atan2(Math.cos(rad(e)) * Math.sin(rad(L)), Math.cos(rad(L)))) / 15);
  const decl = deg(Math.asin(Math.sin(rad(e)) * Math.sin(rad(L))));
  const eqt = q / 15 - RA;
  return { decl, eqt: ((eqt + 12) % 24 + 24) % 24 - 12 };
}

function toHHMM(h: number): string {
  const total = Math.round(fixHour(h) * 60) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/** Estimated start times for one IST date at lat/lng. */
export function calcPrayerTimes(isoDate: string, lat: number, lng: number, tz = 5.5): Record<DailyPrayer, string> {
  const jd = julian(isoDate) - lng / 360;
  // one refinement pass per time using the sun position at that time
  const at = (h: number) => sunPosition(jd + h / 24);
  const noon = (h: number) => fixHour(12 - at(h).eqt);
  const hourAngle = (angle: number, h: number, ccw: boolean) => {
    const { decl } = at(h);
    const t = deg(Math.acos((-Math.sin(rad(angle)) - Math.sin(rad(decl)) * Math.sin(rad(lat))) / (Math.cos(rad(decl)) * Math.cos(rad(lat))))) / 15;
    return noon(h) + (ccw ? -t : t);
  };
  const asrTime = (h: number) => {
    const { decl } = at(h);
    const angle = -deg(Math.atan(1 / (CALC_METHOD.asrFactor + Math.tan(rad(Math.abs(lat - decl))))));
    return hourAngle(angle, h, false);
  };
  const adjust = (h: number) => h + tz - lng / 15;
  const fajr = hourAngle(CALC_METHOD.fajrAngle, 5, true);
  const dhuhr = noon(12);
  const asr = asrTime(13);
  const maghrib = hourAngle(0.833, 18, false);
  const isha = hourAngle(CALC_METHOD.ishaAngle, 18, false);
  return {
    fajr: toHHMM(adjust(fajr)),
    dhuhr: toHHMM(adjust(dhuhr) + 1 / 60), // 1 min after zenith
    asr: toHHMM(adjust(asr)),
    maghrib: toHHMM(adjust(maghrib) + 1 / 60), // 1 min after sunset
    isha: toHHMM(adjust(isha)),
  };
}
