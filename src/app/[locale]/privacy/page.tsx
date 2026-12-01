import { resolveLocale, pageMetadata } from "@/lib/page";
import { PageShell, SectionHeading } from "@/components/Section";

export const generateMetadata = ({ params }: PageProps<"/[locale]/privacy">) =>
  pageMetadata(params, "/privacy", (d) => ({ title: d.privacy.title }));

export default async function PrivacyPage({ params }: PageProps<"/[locale]/privacy">) {
  const { d } = await resolveLocale(params);
  return (
    <PageShell>
      <SectionHeading as="h1" title={d.privacy.title} />
      <div className="max-w-3xl space-y-4 text-ink-muted">
        <p>{d.privacy.body1}</p><p>{d.privacy.body2}</p><p>{d.privacy.body3}</p>
      </div>
    </PageShell>
  );
}
