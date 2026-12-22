"use client";
import { useEffect, useState } from "react";
import { PrintButton } from "./client/PrintButton";
import { PageShell } from "./Section";
import Link from "next/link";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { localeMeta, type Locale } from "@/lib/i18n/config";
import { SITE } from "@/lib/site";
import { addDays, prayersForDate, DAILY_PRAYERS, istDateString, timesWithEstimates, to12h, type PrayerOverride, type PrayerSchedule, type PrayerTime } from "@/lib/prayer";
import { NextPrayer } from "./client/NextPrayer";
import { PrayerHighlight } from "./client/PrayerHighlight";
import { IconDome, IconInfo } from "./icons";

const AR: Record<string, string> = { fajr: "الفجر", dhuhr: "الظهر", asr: "العصر", maghrib: "المغرب", isha: "العشاء", jumuah: "الجمعة" };

function TimeCell({ t, d, est = false }: { t: PrayerTime; d: Pick<Dictionary, "prayer" | "nav">; est?: boolean }) {
  if (!t.adhan && !t.jamaat) {
    return (
      <p className="m-0 text-[0.82rem] text-band-muted">
        <span className="tbc-long">{d.prayer.tbc}</span>
        <span className="tbc-dash text-2xl leading-none text-band-ink" aria-hidden="true">—</span>
        <span className="tbc-dash sr-only">{d.prayer.tbc}</span>
      </p>
    );
  }
  return (
    <dl className="m-0 grid grid-cols-[auto_auto] justify-center gap-x-2 text-[0.85rem] tabular-nums">
      {t.adhan && (<><dt className="text-band-muted">{est ? d.prayer.approx : d.prayer.adhan}</dt><dd className="m-0">{to12h(t.adhan)}</dd></>)}
      {t.jamaat && (<><dt className="text-band-muted">{d.prayer.jamaat}</dt><dd className="m-0 font-semibold">{to12h(t.jamaat)}</dd></>)}
    </dl>
  );
}

/** Home-page prayer timetable band (Day: emerald band; Night: gold-framed band). */
export function PrayerBand({
  initialTime, weekly, locale, d, schedules, overrides, updatedAt, headingLevel = "h2",
}: { initialTime: number; weekly?: boolean; locale: Locale; d: Pick<Dictionary, "prayer" | "nav">; schedules: PrayerSchedule[]; overrides: PrayerOverride[]; updatedAt: string | null; headingLevel?: "h1" | "h2" }) {
  const [timestamp, setTimestamp] = useState(initialTime);
  useEffect(() => {
    const sync = () => setTimestamp(Date.now());
    const first = setTimeout(sync, 0);
    const timer = setInterval(sync, 30000);
    document.addEventListener("visibilitychange", sync);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);
  const now = new Date(timestamp);
  const today = istDateString(now);
  const { times, estimated } = timesWithEstimates(schedules, overrides, today, now, SITE.geo);
  const anyConfirmed = [...DAILY_PRAYERS, "jumuah" as const].some((k) => times[k].adhan || times[k].jamaat);
  const H = headingLevel;
  const htmlLang = localeMeta[locale].htmlLang;

  return (
    <>
    <section id="prayers" aria-labelledby="prayer-heading" className="scroll-mt-24">
      <div className="prayer-band pattern pattern-sides night:mx-auto night:w-[min(1280px,100%-1.5rem)]">
        <div className="container-x grid items-stretch gap-0 md:grid-cols-[230px_1fr] night:w-full night:px-6">
          <div className="band-label flex items-end justify-center pt-4 md:items-center md:pt-0">
            <div className="band-label-tab text-center">
              <IconDome size={30} className="mx-auto text-accent" />
              <H id="prayer-heading" className="m-0 mt-1 font-display text-[1.7rem] font-semibold leading-tight text-band-ink">
                <span className="day-only">{d.prayer.title}</span>
                <span className="night-only">{d.prayer.titleNight}</span>
              </H>
            </div>
          </div>
          <div className="py-4">
            <ul className="grid grid-cols-5 max-md:grid-cols-1">
              {DAILY_PRAYERS.map((p) => (
                <li key={p} data-prayer={p} className="prayer-cell px-3 py-2 text-center max-md:flex max-md:items-center max-md:justify-between max-md:border-b max-md:px-1 max-md:text-start md:border-s md:first:border-s-0">
                  <div>
                    <h3 className="m-0 font-display text-[1.45rem] font-semibold text-band-ink">{d.prayer[p]}</h3>
                    <p className="ar m-0 text-[0.95rem] leading-tight text-band-muted max-md:hidden" lang="ar">{AR[p]}</p>
                  </div>
                  <TimeCell t={times[p]} d={d} est={estimated.includes(p)} />
                </li>
              ))}
            </ul>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--band-line)] pt-3 text-band-ink">
              {estimated.length > 0 && (
                <p className="m-0 flex max-w-xl items-center gap-2 text-sm">
                  <IconInfo size={18} className="shrink-0 text-accent" /> {d.prayer.estimatedNote}
                </p>
              )}
              {!anyConfirmed && estimated.length === 0 && (
                <p className="m-0 flex items-center gap-2 text-sm">
                  <IconInfo size={18} className="text-accent" /> {d.prayer.awaiting}
                </p>
              )}
              <div className="flex items-center gap-3 rounded-full border border-[var(--band-line)] px-4 py-1.5 text-sm">
                <IconDome size={18} className="text-accent" />
                <strong className="font-display text-lg">{d.prayer.jumuah}</strong>
                <span className="text-band-muted">({d.prayer.fridayPrayer})</span>
                <TimeCell t={times.jumuah} d={d} />
              </div>
            </div>
          </div>
        </div>
      </div>
      <PrayerHighlight scope="prayers" where={SITE.geo} schedules={schedules} overrides={overrides} />
      <div className="container-x py-3 text-sm text-ink">
        <NextPrayer
          where={SITE.geo}
          schedules={schedules}
          overrides={overrides}
          htmlLang={htmlLang}
          compact
          labels={{ today: d.prayer.today, now: d.prayer.now, next: d.prayer.next, in: d.prayer.in, noNext: d.prayer.noNext, approx: d.prayer.approx, fajr: d.prayer.fajr, dhuhr: d.prayer.dhuhr, asr: d.prayer.asr, maghrib: d.prayer.maghrib, isha: d.prayer.isha, jumuah: d.prayer.jumuah }}
        />
        <p className="m-0 mt-1 text-xs text-ink-muted">
          {d.prayer.lastUpdated}: {updatedAt ? new Intl.DateTimeFormat(htmlLang, { dateStyle: "medium", timeZone: "Asia/Kolkata" }).format(new Date(updatedAt)) : d.prayer.notUpdated}
          {" · "}
          <Link href={`/${locale}/prayer-times`} className="underline underline-offset-2">{d.nav.prayerTimes}</Link>
        </p>
      </div>
    </section>
    {weekly && <Week now={now} htmlLang={htmlLang} d={d} schedules={schedules} overrides={overrides} />}
    </>
  );
}

function Week({ now, htmlLang, d, schedules, overrides }: {
  now: Date; htmlLang: string; d: Pick<Dictionary, "prayer">;
  schedules: PrayerSchedule[]; overrides: PrayerOverride[];
}) {
  const today = istDateString(now);
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i));
  const fmt = new Intl.DateTimeFormat(htmlLang, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  const cell = (t: { adhan: string | null; jamaat: string | null }, est = false) =>
    t.adhan || t.jamaat ? (
      <span className="tabular-nums">{est && <span className="text-ink-muted">~</span>}{t.adhan ? to12h(t.adhan) : "—"} / <strong>{t.jamaat ? to12h(t.jamaat) : "—"}</strong></span>
    ) : (
      <span className="text-ink-muted">{d.prayer.tbc}</span>
    );

  return (
      <PageShell>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="m-0 font-display text-3xl text-heading">{d.prayer.week}</h2>
          <PrintButton label={d.prayer.print} />
        </div>
        <p className="text-sm text-ink-muted">{d.prayer.adhan} / {d.prayer.jamaat} · ~ {d.prayer.estimatedNote}</p>
        <div className="card mt-3 overflow-x-auto prayer-week">
          <table className="w-full min-w-[720px] border-collapse text-sm">
            <caption className="sr-only">{d.prayer.week}</caption>
            <thead>
              <tr className="border-b border-card-line text-start">
                <th scope="col" className="p-3 text-start">{d.prayer.date}</th>
                {DAILY_PRAYERS.map((p) => <th key={p} scope="col" className="p-3 text-start font-display text-lg text-heading">{d.prayer[p]}</th>)}
              </tr>
            </thead>
            <tbody>
              {days.map((day) => {
                const { times, estimated } = timesWithEstimates(schedules, overrides, day, now, SITE.geo);
                const order = prayersForDate(times, day);
                return (
                  <tr key={day} className="border-b border-card-line last:border-0">
                    <th scope="row" className="p-3 text-start font-semibold">{fmt.format(new Date(`${day}T00:00:00Z`))}</th>
                    {order.map((p) => (
                      <td key={p} className="p-3">{p === "jumuah" && <span className="block text-xs text-accent-text">{d.prayer.jumuah}</span>}{cell(times[p], p !== "jumuah" && estimated.includes(p))}</td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </PageShell>
  );
}
