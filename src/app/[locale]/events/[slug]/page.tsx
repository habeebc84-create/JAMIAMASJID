import Link from "next/link";
import { notFound } from "next/navigation";
import { resolveLocale } from "@/lib/page";
import { getSiteData } from "@/lib/data/repository";
import { pick } from "@/lib/text";
import { PageShell } from "@/components/Section";
import type { Metadata } from "next";
import { isLocale } from "@/lib/i18n/config";

export const revalidate = 300;

export async function generateMetadata({ params }: PageProps<"/[locale]/events/[slug]">): Promise<Metadata> {
  const { locale, slug } = await params;
  const ev = (await getSiteData()).events.find((e) => e.slug === slug);
  if (!ev || !isLocale(locale)) return { title: "Event" };
  return { title: pick(ev.title, locale), description: pick(ev.description, locale).slice(0, 160), alternates: { canonical: `/${locale}/events/${slug}` } };
}

export default async function EventDetail({ params }: PageProps<"/[locale]/events/[slug]">) {
  const { slug } = await params;
  const { locale, d, htmlLang } = await resolveLocale(params);
  const ev = (await getSiteData()).events.find((e) => e.slug === slug);
  if (!ev) notFound();
  const fmt = new Intl.DateTimeFormat(htmlLang, { dateStyle: "full", timeStyle: "short", timeZone: "Asia/Kolkata" });
  return (
    <PageShell>
      <Link href={`/${locale}/events`} className="text-sm text-accent-text">← {d.events.back}</Link>
      <p className="eyebrow mt-6">{d.events.category[ev.category]}</p>
      <h1 className="m-0 font-display text-5xl text-heading max-sm:text-4xl">{pick(ev.title, locale)}</h1>
      <dl className="card mt-6 grid max-w-xl gap-2 p-5 sm:grid-cols-[auto_1fr]">
        <dt className="font-semibold text-heading">{d.events.when}</dt>
        <dd className="m-0"><time dateTime={ev.startsAt}>{fmt.format(new Date(ev.startsAt))}</time>{ev.endsAt ? ` – ${fmt.format(new Date(ev.endsAt))}` : ""}</dd>
        {ev.location && (<><dt className="font-semibold text-heading">{d.events.where}</dt><dd className="m-0">{ev.location}</dd></>)}
      </dl>
      <p className="mt-6 max-w-3xl whitespace-pre-line text-ink-muted">{pick(ev.description, locale)}</p>
    </PageShell>
  );
}
