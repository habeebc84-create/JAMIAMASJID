import { notFound } from "next/navigation";
import { PageShell, SectionHeading } from "@/components/Section";
import { localeMeta } from "@/lib/i18n/config";
import { getSiteData } from "@/lib/data/repository";
import { pageMetadata, publishedContent, resolveLocale } from "@/lib/page";

export const revalidate = 1800;

async function getPage(params: PageProps<"/[locale]/info/[slug]">["params"]) {
  const [{ slug }, { locale }, data] = await Promise.all([params, resolveLocale(params), getSiteData()]);
  const entry = publishedContent(data.content, "page", slug, locale);
  if (!entry) notFound();
  return { entry, data };
}

export async function generateMetadata({ params }: PageProps<"/[locale]/info/[slug]">) {
  const { entry, data } = await getPage(params);
  const metadata = await pageMetadata(params, `/info/${entry.slug}`, () => ({
    title: entry.seo_title || entry.title,
    description: entry.seo_description || undefined,
  }));
  return {
    ...metadata,
    alternates: {
      ...metadata.alternates,
      languages: Object.fromEntries(data.content.filter((row) => row.kind === "page" && row.slug === entry.slug)
        .map((row) => [localeMeta[row.locale].htmlLang, `/${row.locale}/info/${row.slug}`])),
    },
  };
}

export default async function PublishedPage({ params }: PageProps<"/[locale]/info/[slug]">) {
  const { entry } = await getPage(params);
  return (
    <PageShell>
      <SectionHeading as="h1" title={entry.title} />
      {entry.body && <p className="max-w-3xl whitespace-pre-line text-ink-muted">{entry.body}</p>}
    </PageShell>
  );
}
