import { upcomingEvents } from "@/lib/text";
import Image from "next/image";
import { Entrance } from "@/components/client/Entrance";
import { NoticePopup } from "@/components/client/NoticePopup";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale, localeMeta, type Locale } from "@/lib/i18n/config";
import { getDictionary, type Dictionary } from "@/lib/i18n/dictionaries";
import { getSiteData } from "@/lib/data/repository";
import { pick } from "@/lib/text";
import { SITE } from "@/lib/site";
import type { Announcement, SiteData } from "@/lib/data/types";
import { Credit, PhotoFill } from "@/components/ArchPhoto";
import { navItems } from "@/components/nav";
import { PrayerBand } from "@/components/PrayerBand";
import { EmptyState, SectionHeading } from "@/components/Section";
import { Gallery } from "@/components/client/Gallery";
import { MapEmbed } from "@/components/client/MapEmbed";
import { JsonLd } from "@/components/JsonLd";
import {
  IconBook, IconClock, IconInfo, IconImage, IconArrow, IconCalendar, IconCrescentStar, IconDome, IconHeartHand, IconPeople, IconPin, IconSend,
} from "@/components/icons";

const dockIcons = [IconDome, IconClock, IconInfo, IconCalendar, IconBook, IconPeople, IconImage, IconSend];

export const revalidate = 1800;

const slot = (data: SiteData, s: string) => data.media.find((m) => m.slot === s);

export default async function Home({ params }: PageProps<"/[locale]">) {
  const { locale: raw } = await params;
  if (!isLocale(raw)) notFound();
  const locale: Locale = raw;
  const data = await getSiteData();
  const d = getDictionary(locale, data.translations[locale]);
  const popup = data.announcements.find((a) => a.showPopup);
  const feature = data.announcements.find((a) => a.image);
  const home = data.content.filter((row) => row.kind === "home" && row.locale === locale);
  const photoLabels = { comingSoon: d.gallery.comingSoon, awaitingPermission: d.gallery.awaitingPermission, credit: d.gallery.credit };
  const L = (p: string) => `/${locale}${p}`;
  const htmlLang = localeMeta[locale].htmlLang;

  return (
    <>
      <JsonLd />
      {!popup && <Entrance locale={locale} eyebrow={d.hero.eyebrow} name={locale === "te" ? SITE.nameTe : locale === "en" ? SITE.name : SITE.nameAr} />}
      {popup && (
        <NoticePopup key={popup.id} noticeKey={popup.id + "-" + popup.version} expiresAt={popup.expiresAt}
          title={pick(popup.title, locale)} close={d.gallery.close}>
          <NoticeBody notice={popup} locale={locale} />
        </NoticePopup>
      )}
      <section aria-labelledby="hero-title" className="welcome pattern pattern-shimmer">
        <div className="container-x welcome-grid">
          <div className="welcome-frame">
            {["hero", "hero-night"].map((key) => (
              <figure key={key} className={`welcome-photo ${key === "hero" ? "day-only" : "night-only"}`}>
                <div className="kenburns absolute inset-0">
                  <PhotoFill asset={slot(data, key)} labels={photoLabels} sizes="(max-width: 900px) 94vw, (max-width: 1280px) 52vw, 640px" priority={key === "hero"} />
                </div>
                <Credit asset={slot(data, key)} className="welcome-credit" />
              </figure>
            ))}
            <Link prefetch={false} href={L("/gallery")} className="welcome-gallery"><IconImage size={18} />{d.gallery.title}</Link>
          </div>
          <div className="welcome-copy">
            <p className="flex items-center gap-2 text-sm font-bold uppercase tracking-widest text-[#f4d89e]">
              <IconPin size={17} />{d.hero.eyebrow}
            </p>
            <h1 id="hero-title" className="font-display font-semibold">
              <span className="day-only">{d.hero.titleDay}</span>
              <span className="night-only">{d.hero.titleNight}</span>
            </h1>
            <p className="max-w-[29rem] text-lg text-[#edf5ee]">{d.hero.body}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link prefetch={false} href="#prayers" className="btn"><IconDome size={20} />{d.hero.ctaPrayer}<IconArrow size={16} /></Link>
              <Link prefetch={false} href="#visit" className="btn"><IconPin size={18} />{d.hero.ctaVisit}</Link>
            </div>
          </div>
        </div>
      </section>

      <nav className="home-dock container-x" aria-label={d.nav.menu}>
        {navItems(locale, d).map(({ href, label, exact }, index) => {
          const Icon = dockIcons[index] ?? IconDome;
          return (
            <Link prefetch={false} key={href} href={href} aria-current={exact ? "page" : undefined}>
              <span><Icon size={26} /></span>
              {label}
            </Link>
          );
        })}
      </nav>

      {home.map((block) => (
        <section key={block.slug} className="container-x py-6">
          <SectionHeading title={block.title} />
          {block.body && <p className="max-w-3xl whitespace-pre-line text-ink-muted">{block.body}</p>}
        </section>
      ))}

      {/* ---------------- PRAYER TIMETABLE ---------------- */}
      <PrayerBand initialTime={new Date().getTime()} locale={locale} d={{ prayer: d.prayer, nav: d.nav }} schedules={data.schedules} overrides={data.overrides} updatedAt={data.settings.prayerTimesUpdatedAt} />

      {/* ---------------- ABOUT ---------------- */}
      <section id="about" aria-labelledby="about-title" className="container-x scroll-mt-24 py-14 max-sm:py-10">
        <div className="grid items-center gap-8 lg:grid-cols-[1.2fr_1.1fr_0.8fr]">
          <figure className="reveal m-0">
            <div className="parallax relative aspect-[4/3] overflow-hidden rounded-2xl border border-card-line">
              <PhotoFill asset={slot(data, "about-entrance")} labels={photoLabels} sizes="(max-width:1024px) 92vw, 40vw" />
            </div>
            <Credit asset={slot(data, "about-entrance")} className="mt-2" />
          </figure>
          <div className="reveal reveal-delay-1">
            <SectionHeading eyebrow={d.about.eyebrow} title={d.about.title} id="about-title" />
            <p className="m-0 text-ink-muted">{d.about.body}</p>
            <details className="group mt-4 rounded-xl border border-card-line bg-card px-4 py-3">
              <summary className="cursor-pointer font-semibold text-heading marker:text-accent">{d.about.history}</summary>
              <p className="m-0 mt-2 text-ink-muted">{pick(data.settings.historyText, locale) || d.about.historyPending}</p>
            </details>
            <Link prefetch={false} href={L("/about")} className="btn btn-outline btn-sm mt-5">{d.about.learnMore}<IconArrow size={14} /></Link>
          </div>
          <figure className="reveal reveal-delay-2 m-0 max-lg:hidden">
            <div className="parallax relative aspect-[1.05] overflow-hidden rounded-2xl border border-card-line">
              <PhotoFill asset={slot(data, "about-doorway")} labels={photoLabels} sizes="20vw" />
            </div>
            <Credit asset={slot(data, "about-doorway")} className="mt-2" />
          </figure>
        </div>
      </section>

      {/* ---------------- HIGHLIGHTS (mockup tiles) ---------------- */}
      <section aria-label={d.events.titleNight} className="container-x">
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
          <Tile icon={<IconCalendar size={34} />} title={<><span className="day-only">{d.events.title}</span><span className="night-only">{d.events.titleNight}</span></>} body={d.events.teaser} href={L("/events")} cta={d.events.view} />
          <Tile icon={<IconPeople size={34} />} title={<><span className="day-only">{d.community.title}</span><span className="night-only">{d.community.titleNight}</span></>} body={d.community.teaser} href={L("/community")} cta={d.community.cta} />
          <Tile icon={<IconCrescentStar size={34} />} title={d.ramadan.title} body={d.ramadan.teaser} href={L("/ramadan")} cta={d.ramadan.view} />
          <Tile icon={<IconPin size={34} />} title={d.visit.title} body={SITE.address} href={SITE.directionsUrl} external cta={d.visit.directions} ctaIcon={<IconSend size={15} />} />
          <Tile icon={<IconHeartHand size={34} />} title={d.donate.title} body={d.donate.body} href={L("/donate")} cta={data.payment ? d.donate.ctaNight : `${d.donate.cta} · ${d.common.pendingVerification}`} highlight />
        </ul>
      </section>

      {feature && (
        <section id="featured" className="container-x scroll-mt-24 notice-feature card mt-10" aria-labelledby="featured-notice">
          <div>
            <p className="eyebrow">{d.announcements.title} · {d.announcements.priority[feature.priority]}</p>
            <h2 id="featured-notice" className="my-3 font-display text-4xl font-semibold text-heading">{pick(feature.title, locale)}</h2>
            <p className="whitespace-pre-line">{pick(feature.body, locale)}</p>
          </div>
          <NoticeImage notice={feature} />
        </section>
      )}

      {/* ---------------- ANNOUNCEMENTS / EVENTS / EDUCATION / COMMUNITY ---------------- */}
      <section className="container-x grid gap-10 py-16 md:grid-cols-2 max-sm:py-10">
        <div id="announcements" className="reveal scroll-mt-24">
          <SectionHeading eyebrow={d.announcements.eyebrow} title={d.announcements.title} />
          <Announcements data={data} d={d} locale={locale} htmlLang={htmlLang} />
        </div>
        <div id="events" className="reveal reveal-delay-1 scroll-mt-24">
          <SectionHeading eyebrow={d.events.eyebrow} title={d.events.title} />
          <EventsPreview data={data} d={d} locale={locale} htmlLang={htmlLang} />
        </div>
        <div id="education" className="reveal scroll-mt-24">
          <SectionHeading eyebrow={d.education.eyebrow} title={d.education.title} />
          {data.programmes.length ? (
            <ul className="space-y-3">{data.programmes.slice(0, 3).map((p) => (
              <li key={p.id} className="card px-5 py-4"><p className="eyebrow m-0">{d.education.areas[p.area]}</p><h3 className="m-0 font-display text-xl text-heading">{pick(p.title, locale)}</h3></li>
            ))}</ul>
          ) : <EmptyState>{d.education.empty}</EmptyState>}
          <Link prefetch={false} href={L("/education")} className="btn btn-outline btn-sm mt-4">{d.education.title}<IconArrow size={14} /></Link>
        </div>
        <div id="community" className="reveal reveal-delay-1 scroll-mt-24">
          <SectionHeading eyebrow={d.community.eyebrow} title={d.community.titleNight} />
          {data.services.length ? (
            <ul className="space-y-3">{data.services.slice(0, 3).map((s) => (
              <li key={s.id} className="card px-5 py-4"><p className="eyebrow m-0">{d.community.areas[s.area]}</p><h3 className="m-0 font-display text-xl text-heading">{pick(s.title, locale)}</h3></li>
            ))}</ul>
          ) : <EmptyState>{d.community.empty}</EmptyState>}
          <Link prefetch={false} href={L("/community")} className="btn btn-outline btn-sm mt-4">{d.community.cta}<IconArrow size={14} /></Link>
        </div>
      </section>

      {/* ---------------- GALLERY ---------------- */}
      <section id="gallery" aria-labelledby="gallery-title" className="container-x scroll-mt-24">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <SectionHeading eyebrow={d.gallery.eyebrow} title={d.gallery.heading} id="gallery-title" />
          <Link prefetch={false} href={L("/gallery")} className="btn btn-outline btn-sm mb-6">{d.gallery.title}<IconArrow size={14} /></Link>
        </div>
        <Gallery items={data.media.slice(0, 4)} labels={d.gallery} showFilters={false} />
      </section>

      {/* ---------------- DONATE + VISIT ---------------- */}
      <section className="container-x grid gap-8 py-16 lg:grid-cols-[1fr_1.4fr] max-sm:py-10">
        <div id="donate" className="card pattern pattern-fade-left reveal scroll-mt-24 p-7">
          <IconHeartHand size={40} className="text-accent" />
          <h2 className="m-0 mt-3 font-display text-3xl font-semibold text-heading">{d.donate.title}</h2>
          <p className="text-ink-muted">{d.donate.body}</p>
          {data.payment ? (
            <Link prefetch={false} href={L("/donate")} className="btn btn-primary">{d.donate.ctaNight}<IconArrow size={14} /></Link>
          ) : (
            <>
              <p className="m-0 rounded-lg border border-dashed border-line-strong px-4 py-3 text-sm text-ink"><strong>{d.donate.pendingTitle}.</strong> {d.donate.pending}</p>
              <Link prefetch={false} href={L("/donate")} className="btn btn-pending mt-4">{d.donate.cta} · {d.common.pendingVerification}</Link>
            </>
          )}
        </div>
        <div id="visit" className="reveal reveal-delay-1 scroll-mt-24">
          <SectionHeading eyebrow={d.visit.eyebrow} title={d.visit.title} />
          <div className="grid gap-5 md:grid-cols-[1fr_1.2fr]">
            <div>
              <h3 className="m-0 text-sm font-bold uppercase tracking-[0.15em] text-accent-text">{d.visit.address}</h3>
              <address className="mt-1 not-italic text-ink">{SITE.address}</address>
              <div className="mt-4 flex flex-wrap gap-3">
                <a href={SITE.directionsUrl} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-sm"><IconSend size={15} />{d.visit.directions}</a>
                <a href={SITE.mapsUrl} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm">{d.visit.openMaps} ↗</a>
              </div>
              <h3 className="m-0 mt-6 text-sm font-bold uppercase tracking-[0.15em] text-accent-text">{d.visit.contact}</h3>
              <p className="m-0 mt-1 text-ink-muted">
                {data.settings.contactPhone || data.settings.contactEmail ? (
                  <>
                    {data.settings.contactPhone && <a href={`tel:${data.settings.contactPhone}`} className="block">{data.settings.contactPhone}</a>}
                    {data.settings.contactEmail && <a href={`mailto:${data.settings.contactEmail}`} className="block">{data.settings.contactEmail}</a>}
                  </>
                ) : d.visit.contactPending}
              </p>
            </div>
            <MapEmbed src={SITE.mapsEmbedUrl} title={d.visit.mapTitle} buttonLabel={d.visit.loadMap} notice={d.visit.mapNotice} />
          </div>
        </div>
      </section>
    </>
  );
}

function Tile({ icon, title, body, href, cta, external, highlight, ctaIcon }: { icon: React.ReactNode; title: React.ReactNode; body: string; href: string; cta: string; external?: boolean; highlight?: boolean; ctaIcon?: React.ReactNode }) {
  return (
    <li className={`card card-arch-foot reveal flex flex-col px-5 pb-7 pt-5 ${highlight ? "day:bg-[#f3ecd9]" : ""}`}>
      <div className="flex items-center gap-3 border-b border-card-line pb-3">
        <span className="text-accent">{icon}</span>
        <h3 className="m-0 font-display text-[1.45rem] font-semibold leading-tight text-heading">{title}</h3>
      </div>
      <p className="m-0 mt-3 flex-1 text-[0.93rem] text-ink-muted">{body}</p>
      <a href={href} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})} className="btn btn-outline btn-sm mt-4 self-start">
        {ctaIcon}{cta}<IconArrow size={13} />
      </a>
    </li>
  );
}

function NoticeImage({ notice }: { notice: Announcement }) {
  const m = notice.image;
  if (!m?.src) return null;
  return (
    <figure>
      <Image src={m.src} width={m.width || 900} height={m.height || 600} sizes="(max-width: 768px) 92vw, 720px"
        alt={m.alt} className="mx-auto h-auto max-h-[65svh] w-full rounded-xl object-contain" />
      <Credit asset={m} className="mt-2" />
    </figure>
  );
}

function NoticeBody({ notice, locale }: { notice: Announcement; locale: Locale }) {
  return (
    <>
      <NoticeImage notice={notice} />
      <p className="mt-2 whitespace-pre-line text-ink-muted">{pick(notice.body, locale)}</p>
    </>
  );
}

function Announcements({ data, d, locale, htmlLang }: { data: SiteData; d: Dictionary; locale: Locale; htmlLang: string }) {
  const featured = data.announcements.find((item) => item.image);
  if (!data.announcements.length) return <EmptyState>{d.announcements.empty}</EmptyState>;
  const fmt = new Intl.DateTimeFormat(htmlLang, { dateStyle: "medium", timeZone: SITE.timeZone });
  return (
    <ul className="space-y-3">
      {data.announcements.slice(0, 4).map((a) => (
        <li key={a.id} className="card px-5 py-4">
          <p className="m-0 flex flex-wrap gap-x-3 text-xs">
            <span className={`font-bold uppercase tracking-wider ${a.priority === "urgent" ? "text-[#9b2c1f] night:text-[#ffb4a6]" : "text-accent-text"}`}>{d.announcements.priority[a.priority]}</span>
            <span className="text-ink-muted">{d.announcements.published} {fmt.format(new Date(a.publishedAt))}</span>
            {a.expiresAt && <span className="text-ink-muted">{d.announcements.expires} {fmt.format(new Date(a.expiresAt))}</span>}
          </p>
          <h3 className="m-0 mt-1 font-display text-xl text-heading">{pick(a.title, locale)}</h3>
          {a === featured ? (
            <a className="text-sm text-accent-text underline" href="#featured">{d.gallery.open}</a>
          ) : <NoticeBody notice={a} locale={locale} />}
        </li>
      ))}
    </ul>
  );
}

function EventsPreview({ data, d, locale, htmlLang }: { data: SiteData; d: Dictionary; locale: Locale; htmlLang: string }) {
  const upcoming = upcomingEvents(data.events);
  if (!upcoming.length) return (<><EmptyState>{d.events.empty}</EmptyState><Link prefetch={false} href={`/${locale}/events`} className="btn btn-outline btn-sm mt-4">{d.events.view}<IconArrow size={14} /></Link></>);
  const fmt = new Intl.DateTimeFormat(htmlLang, { dateStyle: "medium", timeStyle: "short", timeZone: SITE.timeZone });
  return (
    <ul className="space-y-3">
      {upcoming.slice(0, 3).map((e) => (
        <li key={e.id} className="card px-5 py-4">
          <p className="eyebrow m-0">{d.events.category[e.category]}</p>
          <h3 className="m-0 font-display text-xl"><Link prefetch={false} href={`/${locale}/events/${e.slug}`} className="text-heading">{pick(e.title, locale)}</Link></h3>
          <p className="m-0 text-sm text-ink-muted"><time dateTime={e.startsAt}>{fmt.format(new Date(e.startsAt))}</time></p>
        </li>
      ))}
    </ul>
  );
}
