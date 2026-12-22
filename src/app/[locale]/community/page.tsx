import { resolveLocale, pageMetadata } from "@/lib/page";
import { getSiteData } from "@/lib/data/repository";
import { pick } from "@/lib/text";
import { EmptyState, PageShell, SectionHeading } from "@/components/Section";

export const revalidate = 1800;
export const generateMetadata = ({ params }: PageProps<"/[locale]/community">) =>
  pageMetadata(params, "/community", (d) => ({ title: d.community.titleNight, description: d.community.teaser }));

export default async function CommunityPage({ params }: PageProps<"/[locale]/community">) {
  const { locale, d } = await resolveLocale(params);
  const data = await getSiteData();
  return (
    <PageShell>
      <SectionHeading as="h1" eyebrow={d.community.eyebrow} title={d.community.titleNight} />
      <p className="max-w-2xl text-ink-muted">{d.community.teaser}</p>
      <div className="mt-6">
        {data.services.length ? (
          <ul className="grid gap-4 md:grid-cols-2">
            {data.services.map((s) => (
              <li key={s.id} className="card p-5">
                <p className="eyebrow m-0">{d.community.areas[s.area]}</p>
                <h2 className="m-0 mt-1 font-display text-2xl text-heading">{pick(s.title, locale)}</h2>
                <p className="m-0 mt-1 text-ink-muted">{pick(s.description, locale)}</p>
                {s.contact && <p className="m-0 mt-2 text-sm">{s.contact}</p>}
              </li>
            ))}
          </ul>
        ) : <EmptyState>{d.community.empty}</EmptyState>}
      </div>
    </PageShell>
  );
}
