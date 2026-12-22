import { resolveLocale, pageMetadata } from "@/lib/page";
import { getSiteData } from "@/lib/data/repository";
import { PrayerBand } from "@/components/PrayerBand";
import { PageShell, SectionHeading } from "@/components/Section";

export const revalidate = 1800;
export const generateMetadata = ({ params }: PageProps<"/[locale]/prayer-times">) =>
  pageMetadata(params, "/prayer-times", (d) => ({ title: d.prayer.pageTitle, description: d.prayer.pageIntro }));

export default async function PrayerTimesPage({ params }: PageProps<"/[locale]/prayer-times">) {
  const { locale, d } = await resolveLocale(params);
  const data = await getSiteData();
  const now = new Date();
  return (
    <>
      <PageShell>
        <SectionHeading as="h1" eyebrow={d.hero.eyebrow} title={d.prayer.pageTitle} />
        <p className="max-w-3xl text-ink-muted">{d.prayer.pageIntro}</p>
      </PageShell>
      <PrayerBand weekly initialTime={now.getTime()} locale={locale} d={{ prayer: d.prayer, nav: d.nav }} schedules={data.schedules} overrides={data.overrides} updatedAt={data.settings.prayerTimesUpdatedAt} />
    </>
  );
}
