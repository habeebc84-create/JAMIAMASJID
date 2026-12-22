import { upcomingEvents } from "@/lib/text";
import Link from "next/link";
import { resolveLocale, pageMetadata } from "@/lib/page";
import { getSiteData } from "@/lib/data/repository";
import { pick } from "@/lib/text";
import { EmptyState, PageShell, SectionHeading } from "@/components/Section";

export const revalidate = 1800;
export const generateMetadata = ({ params }: PageProps<"/[locale]/events">) =>
  pageMetadata(params, "/events", (d) => ({ title: d.events.title, description: d.events.teaser }));

export default async function EventsPage({ params }: PageProps<"/[locale]/events">) {
  const { locale, d, htmlLang } = await resolveLocale(params);
  const data = await getSiteData();
  const upcoming = upcomingEvents(data.events);
  const fmt = new Intl.DateTimeFormat(htmlLang, { dateStyle: "full", timeStyle: "short", timeZone: "Asia/Kolkata" });
  return (
    <PageShell>
      <SectionHeading as="h1" eyebrow={d.events.eyebrow} title={d.events.title} />
      <p className="max-w-2xl text-ink-muted">{d.events.teaser}</p>
      <div className="mt-6">
        {upcoming.length ? (
          <ul className="grid gap-4 md:grid-cols-2">
            {upcoming.map((e) => (
              <li key={e.id} className="card p-5">
                <p className="eyebrow m-0">{d.events.category[e.category]}</p>
                <h2 className="m-0 mt-1 font-display text-2xl"><Link href={`/${locale}/events/${e.slug}`} className="text-heading">{pick(e.title, locale)}</Link></h2>
                <p className="m-0 mt-1 text-sm text-ink-muted"><time dateTime={e.startsAt}>{fmt.format(new Date(e.startsAt))}</time>{e.location ? ` · ${e.location}` : ""}</p>
              </li>
            ))}
          </ul>
        ) : <EmptyState>{d.events.empty}</EmptyState>}
      </div>
    </PageShell>
  );
}
