import { resolveLocale, pageMetadata } from "@/lib/page";
import { getSiteData } from "@/lib/data/repository";
import { addDays, DAILY_PRAYERS, istDateString, prayersForDate, timesWithEstimates, to12h } from "@/lib/prayer";
import { SITE } from "@/lib/site";
import { PrayerBand } from "@/components/PrayerBand";
import { PageShell, SectionHeading } from "@/components/Section";
import { PrintButton } from "@/components/client/PrintButton";

export const revalidate = 300;
export const generateMetadata = ({ params }: PageProps<"/[locale]/prayer-times">) =>
  pageMetadata(params, "/prayer-times", (d) => ({ title: d.prayer.pageTitle, description: d.prayer.pageIntro }));

export default async function PrayerTimesPage({ params }: PageProps<"/[locale]/prayer-times">) {
  const { locale, d, htmlLang } = await resolveLocale(params);
  const data = await getSiteData();
  const now = new Date();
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
    <>
      <PageShell>
        <SectionHeading as="h1" eyebrow={d.hero.eyebrow} title={d.prayer.pageTitle} />
        <p className="max-w-3xl text-ink-muted">{d.prayer.pageIntro}</p>
      </PageShell>
      <PrayerBand locale={locale} d={d} schedules={data.schedules} overrides={data.overrides} updatedAt={data.settings.prayerTimesUpdatedAt} />
      <PageShell>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="m-0 font-display text-3xl text-heading">{d.prayer.week}</h2>
          <PrintButton label={d.prayer.print} />
        </div>
        <p className="text-sm text-ink-muted">{d.prayer.adhan} / {d.prayer.jamaat} · ~ {d.prayer.estimatedNote}</p>
        <div className="card mt-3 overflow-x-auto">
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
                const { times, estimated } = timesWithEstimates(data.schedules, data.overrides, day, now, SITE.geo);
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
    </>
  );
}
