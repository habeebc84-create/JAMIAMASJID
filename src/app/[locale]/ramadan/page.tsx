import { resolveLocale, pageMetadata } from "@/lib/page";
import { getSiteData } from "@/lib/data/repository";
import { EmptyState, PageShell, SectionHeading } from "@/components/Section";
import { PrintButton } from "@/components/client/PrintButton";
import { Lantern } from "@/components/icons";
import { isValidTime, to12h } from "@/lib/prayer";

export const revalidate = 1800;
export const generateMetadata = ({ params }: PageProps<"/[locale]/ramadan">) =>
  pageMetadata(params, "/ramadan", (d) => ({ title: d.ramadan.title, description: d.ramadan.teaser }));

export default async function RamadanPage({ params }: PageProps<"/[locale]/ramadan">) {
  const { d, htmlLang } = await resolveLocale(params);
  const data = await getSiteData();
  const ramadan = data.schedules.filter((s) => s.isRamadan && s.status === "published");
  const fmt = new Intl.DateTimeFormat(htmlLang, { dateStyle: "medium", timeZone: "UTC" });
  const time = (value: string | null | undefined) => isValidTime(value) ? to12h(value) : d.prayer.tbc;
  return (
    <PageShell>
      <div className="relative">
        <Lantern className="pointer-events-none absolute end-0 -top-10 hidden h-48 w-14 md:block" />
        <SectionHeading as="h1" eyebrow={data.settings.ramadanMode ? "Ramadan" : undefined} title={d.ramadan.title} />
        <p className="max-w-2xl text-ink-muted">{d.ramadan.pageIntro}</p>
      </div>
      <div className="mt-6">
        {ramadan.length ? (
          <>
            <PrintButton label={d.prayer.print} />
            <ul className="mt-4 grid gap-4 md:grid-cols-2">
              {ramadan.map((s) => (
                <li key={s.id} className="card p-5">
                  <h2 className="m-0 font-display text-2xl text-heading">{s.label}</h2>
                  <p className="m-0 text-sm text-ink-muted">{s.validFrom ? fmt.format(new Date(`${s.validFrom}T00:00:00Z`)) : ""}{s.validTo ? ` – ${fmt.format(new Date(`${s.validTo}T00:00:00Z`))}` : ""}</p>
                  <p className="m-0 mt-2">{d.prayer.fajr}: {s.times.fajr.jamaat ? to12h(s.times.fajr.jamaat) : d.prayer.tbc}</p>
                  <p className="m-0">{d.prayer.maghrib}: {s.times.maghrib.jamaat ? to12h(s.times.maghrib.jamaat) : d.prayer.tbc}</p>
                  <p className="m-0">{d.ramadan.sehri}: {time(s.ramadanTimes?.sehri)}</p>
                  <p className="m-0">{d.ramadan.iftar}: {time(s.ramadanTimes?.iftar)}</p>
                  <p className="m-0">{d.ramadan.taraweeh}: {time(s.ramadanTimes?.taraweeh)}</p>
                </li>
              ))}
            </ul>
          </>
        ) : <EmptyState>{d.ramadan.empty}</EmptyState>}
      </div>
      {ramadan.length === 0 && <p className="mt-6 text-sm text-ink-muted">{d.ramadan.sehri} · {d.ramadan.iftar} · {d.ramadan.taraweeh}: {d.prayer.tbc}</p>}
    </PageShell>
  );
}
