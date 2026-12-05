import { resolveLocale, pageMetadata } from "@/lib/page";
import { getSiteData } from "@/lib/data/repository";
import { pick } from "@/lib/text";
import { SITE } from "@/lib/site";
import { PageShell, SectionHeading } from "@/components/Section";
import { Credit, PhotoFill } from "@/components/ArchPhoto";

export const revalidate = 300;
export const generateMetadata = ({ params }: PageProps<"/[locale]/about">) =>
  pageMetadata(params, "/about", (d) => ({ title: d.about.title, description: d.about.body }));

export default async function AboutPage({ params }: PageProps<"/[locale]/about">) {
  const { locale, d } = await resolveLocale(params);
  const data = await getSiteData();
  const labels = { comingSoon: d.gallery.comingSoon, awaitingPermission: d.gallery.awaitingPermission, credit: d.gallery.credit };
  const doorway = data.media.find((m) => m.slot === "about-doorway");
  return (
    <PageShell>
      <div className="grid gap-10 lg:grid-cols-[1.1fr_0.9fr]">
        <div>
          <SectionHeading as="h1" eyebrow={d.about.eyebrow} title={d.about.title} />
          <p className="text-lg text-ink-muted">{d.about.body}</p>
          <dl className="card mt-6 grid gap-3 p-5 sm:grid-cols-[auto_1fr]">
            <dt className="font-semibold text-heading">English</dt><dd className="m-0" lang="en">{SITE.name}</dd>
            <dt className="font-semibold text-heading">తెలుగు</dt><dd className="te m-0" lang="te">{SITE.nameTe}</dd>
            <dt className="font-semibold text-heading">العربية</dt><dd className="ar m-0 text-lg" lang="ar" dir="rtl">{SITE.nameAr}</dd>
            <dt className="font-semibold text-heading">{d.visit.address}</dt><dd className="m-0">{SITE.address}</dd>
          </dl>
          <h2 className="mt-10 font-display text-3xl text-heading">{d.about.history}</h2>
          <p className="text-ink-muted">{pick(data.settings.historyText, locale) || d.about.historyPending}</p>
        </div>
        <figure className="m-0">
          <div className="relative aspect-[4/5] overflow-hidden rounded-2xl border border-card-line">
            <PhotoFill asset={doorway} labels={labels} sizes="(min-width: 1280px) 900px, (min-width: 1024px) 75vw, 160vw" />
          </div>
          <Credit asset={doorway} className="mt-2" />
        </figure>
      </div>
    </PageShell>
  );
}
