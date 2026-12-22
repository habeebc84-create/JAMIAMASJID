import { resolveLocale, pageMetadata } from "@/lib/page";
import { getSiteData } from "@/lib/data/repository";
import { pick } from "@/lib/text";
import { EmptyState, PageShell, SectionHeading } from "@/components/Section";
import type { ProgrammeArea } from "@/lib/data/types";

export const revalidate = 1800;
export const generateMetadata = ({ params }: PageProps<"/[locale]/education">) =>
  pageMetadata(params, "/education", (d) => ({ title: d.education.title, description: d.education.intro }));

const AREAS: ProgrammeArea[] = ["quran", "islamic_studies", "programmes", "children", "materials"];

export default async function EducationPage({ params }: PageProps<"/[locale]/education">) {
  const { locale, d } = await resolveLocale(params);
  const data = await getSiteData();
  return (
    <PageShell>
      <SectionHeading as="h1" eyebrow={d.education.eyebrow} title={d.education.title} />
      <p className="max-w-2xl text-ink-muted">{d.education.intro}</p>
      <div className="mt-8 grid gap-6 md:grid-cols-2">
        {AREAS.map((area) => {
          const items = data.programmes.filter((p) => p.area === area);
          return (
            <section key={area} aria-labelledby={`edu-${area}`} className="card card-arch-foot p-6">
              <h2 id={`edu-${area}`} className="m-0 font-display text-2xl text-heading">{d.education.areas[area]}</h2>
              {items.length ? (
                <ul className="mt-3 space-y-3">
                  {items.map((p) => (
                    <li key={p.id}>
                      <h3 className="m-0 text-lg font-semibold">{pick(p.title, locale)}</h3>
                      <p className="m-0 text-sm text-ink-muted">{pick(p.description, locale)}</p>
                      {p.schedule && <p className="m-0 text-sm">{p.schedule}</p>}
                      {p.materialUrl && <a href={p.materialUrl} className="text-sm underline">{d.education.download}</a>}
                    </li>
                  ))}
                </ul>
              ) : <p className="m-0 mt-2 text-ink-muted">{d.education.empty}</p>}
            </section>
          );
        })}
      </div>
      {!data.programmes.length && <div className="mt-6"><EmptyState>{d.education.intro}</EmptyState></div>}
    </PageShell>
  );
}
