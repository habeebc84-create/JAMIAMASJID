import { resolveLocale, pageMetadata } from "@/lib/page";
import { getSiteData } from "@/lib/data/repository";
import { pick } from "@/lib/text";
import { SITE } from "@/lib/site";
import { PageShell, SectionHeading } from "@/components/Section";
import { MapEmbed } from "@/components/client/MapEmbed";
import { IconSend } from "@/components/icons";

export const revalidate = 1800;
export const generateMetadata = ({ params }: PageProps<"/[locale]/contact">) =>
  pageMetadata(params, "/contact", (d) => ({ title: d.visit.title, description: SITE.address }));

export default async function ContactPage({ params }: PageProps<"/[locale]/contact">) {
  const { locale, d } = await resolveLocale(params);
  const { settings } = await getSiteData();
  const visitor = pick(settings.visitorInfo, locale);
  const access = pick(settings.accessibilityInfo, locale);
  return (
    <PageShell>
      <SectionHeading as="h1" eyebrow={d.visit.eyebrow} title={d.visit.title} />
      <div className="grid gap-8 lg:grid-cols-[0.9fr_1.3fr]">
        <div className="space-y-6">
          <section className="card p-5">
            <h2 className="m-0 text-sm font-bold uppercase tracking-[0.15em] text-accent-text">{d.visit.address}</h2>
            <address className="mt-1 not-italic">{SITE.address}</address>
            <p className="m-0 mt-1 text-sm text-ink-muted">{SITE.geo.lat}, {SITE.geo.lng}</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <a href={SITE.directionsUrl} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-sm"><IconSend size={15} />{d.visit.directions}</a>
              <a href={SITE.mapsUrl} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm">{d.visit.openMaps} ↗</a>
            </div>
          </section>
          <section className="card p-5">
            <h2 className="m-0 text-sm font-bold uppercase tracking-[0.15em] text-accent-text">{d.visit.contact}</h2>
            {settings.contactPhone || settings.contactEmail ? (
              <p className="m-0 mt-1">
                {settings.contactPhone && <a href={`tel:${settings.contactPhone}`} className="block">{settings.contactPhone}</a>}
                {settings.contactEmail && <a href={`mailto:${settings.contactEmail}`} className="block">{settings.contactEmail}</a>}
              </p>
            ) : <p className="m-0 mt-1 text-ink-muted">{d.visit.contactPending}</p>}
          </section>
          <section className="card p-5">
            <h2 className="m-0 text-sm font-bold uppercase tracking-[0.15em] text-accent-text">{d.visit.info}</h2>
            <p className="m-0 mt-1 whitespace-pre-line text-ink-muted">{visitor || access ? [visitor, access].filter(Boolean).join("\n\n") : d.visit.infoPending}</p>
          </section>
        </div>
        <MapEmbed src={SITE.mapsEmbedUrl} title={d.visit.mapTitle} buttonLabel={d.visit.loadMap} notice={d.visit.mapNotice} />
      </div>
    </PageShell>
  );
}
