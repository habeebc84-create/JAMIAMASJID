import { resolveLocale, pageMetadata } from "@/lib/page";
import { getSiteData } from "@/lib/data/repository";
import { PageShell, SectionHeading } from "@/components/Section";
import { Gallery } from "@/components/client/Gallery";

export const revalidate = 1800;
export const generateMetadata = ({ params }: PageProps<"/[locale]/gallery">) =>
  pageMetadata(params, "/gallery", (d) => ({ title: d.gallery.title, description: d.gallery.heading }));

export default async function GalleryPage({ params }: PageProps<"/[locale]/gallery">) {
  const { d } = await resolveLocale(params);
  const data = await getSiteData();
  return (
    <PageShell>
      <SectionHeading as="h1" eyebrow={d.gallery.eyebrow} title={d.gallery.heading} />
      <p className="max-w-2xl text-ink-muted">{d.footer.creditsBody}</p>
      <div className="mt-6"><Gallery items={data.media} labels={d.gallery} /></div>
    </PageShell>
  );
}
