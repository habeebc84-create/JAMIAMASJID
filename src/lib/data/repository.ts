import "server-only";
import { cache } from "react";
import { createPublicClient } from "@/lib/supabase/server";
import { LOCAL_DATA, MEDIA_REGISTER } from "./seed";
import { bundledPhotoVisible } from "./media";
import type { SiteData, MediaAsset, Localised, MosqueEvent } from "./types";
import { emptyTimes, type PrayerKey, type PrayerSchedule, type PrayerOverride } from "@/lib/prayer";

type Row = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v : null);
const loc = (v: unknown): Localised => (v && typeof v === "object" ? (v as Localised) : {});
const hhmm = (v: unknown) => (typeof v === "string" ? v.slice(0, 5) : null);

const BUNDLED = MEDIA_REGISTER.map((m) => bundledPhotoVisible(m));
const LOCAL: SiteData = { ...LOCAL_DATA, media: LOCAL_DATA.media.map((m) => bundledPhotoVisible(m)) };

function mapSchedule(r: Row): PrayerSchedule {
  const raw = (r.times ?? {}) as Record<string, { adhan?: string | null; jamaat?: string | null }>;
  const times = emptyTimes();
  for (const k of Object.keys(times) as PrayerKey[]) {
    times[k] = { adhan: raw[k]?.adhan ?? null, jamaat: raw[k]?.jamaat ?? null };
  }
  return {
    id: String(r.id),
    label: String(r.label ?? ""),
    validFrom: str(r.valid_from),
    validTo: str(r.valid_to),
    isRamadan: Boolean(r.is_ramadan),
    status: r.status === "published" ? "published" : "draft",
    publishAt: str(r.publish_at),
    times,
    updatedAt: String(r.updated_at ?? ""),
  };
}

function mapEvent(e: Row): MosqueEvent {
  return {
    id: String(e.id), slug: String(e.slug), category: e.category as MosqueEvent["category"],
    title: loc(e.title), description: loc(e.description),
    startsAt: String(e.starts_at), endsAt: str(e.ends_at), location: str(e.location),
  };
}

/** A published permalink stays available even after the event leaves the upcoming list. */
export const getPublicEvent = cache(async (slug: string): Promise<MosqueEvent | null> => {
  const localEvent = () => LOCAL.events.find((event) => event.slug === slug) ?? null;
  const db = createPublicClient();
  if (!db) return localEvent();
  try {
    const { data, error } = await db.from("events").select("*").eq("status", "published").eq("slug", slug).maybeSingle();
    if (error) throw error;
    return data ? mapEvent(data) : null;
  } catch (error) {
    console.error("[data] Public event lookup failed:", error);
    return localEvent();
  }
});

/**
 * Loads all public content. Uses Supabase (anon key, RLS-filtered) when configured,
 * otherwise the verified-only local fallback. Any Supabase error falls back to local
 * data rather than showing a broken page — the error is logged server-side only.
 */
export const getSiteData = cache(async (): Promise<SiteData> => {
  const db = createPublicClient();
  if (!db) return LOCAL;
  try {
    const now = new Date().toISOString();
    const [settings, schedules, overrides, ann, events, edu, svc, media, purposes, pay] = await Promise.all([
      db.from("mosque_settings").select("*").eq("id", 1).maybeSingle(),
      db.from("prayer_schedules").select("*"),
      db.from("prayer_overrides").select("*").in("prayer", ["fajr", "dhuhr", "asr", "maghrib", "isha", "jumuah"]),
      db.from("announcements").select("*").order("published_at", { ascending: false }).limit(20),
      db.from("events").select("*").eq("status", "published")
        .or(`ends_at.gte.${now},and(ends_at.is.null,starts_at.gte.${now})`)
        .order("starts_at", { ascending: true }).limit(50),
      db.from("educational_programmes").select("*").limit(50),
      db.from("community_services").select("*").limit(50),
      db.from("media_assets").select("*").limit(100),
      db.from("donation_purposes").select("*"),
      db.from("verified_payment_details").select("account_name,upi_id,qr_storage_path,bank_details,verified_at").maybeSingle(),
    ]);
    const firstError = [settings, schedules, overrides, ann, events, edu, svc, media, purposes, pay].find((r) => r.error)?.error;
    if (firstError) throw firstError;

    const s = (settings.data ?? {}) as Row;
    const mediaRows = (media.data ?? []) as Row[];
    const paths = mediaRows.map((m) => str(m.storage_path)).filter((p): p is string => Boolean(p));
    const signed = paths.length ? await db.storage.from("media").createSignedUrls(paths, 3600) : { data: [] };
    const urlFor = (p: string | null) => (p ? signed.data?.find((x) => x.path === p)?.signedUrl ?? null : null);

    const dbMedia: MediaAsset[] = mediaRows.map((m) => ({
      id: String(m.id),
      src: urlFor(str(m.storage_path)),
      width: typeof m.width === "number" ? m.width : null,
      height: typeof m.height === "number" ? m.height : null,
      alt: String(m.alt_text ?? ""),
      caption: String(m.caption ?? ""),
      category: (m.category as MediaAsset["category"]) ?? "exterior",
      credit: String(m.credit ?? ""),
      creditSource: String(m.credit_source ?? ""),
      permission: (m.permission_status as MediaAsset["permission"]) ?? "required",
      slot: str(m.slot),
    }));
    // keep register placeholders for slots that have no published photo yet
    const filled = new Set(dbMedia.map((m) => m.slot).filter(Boolean));
    const mergedMedia = [...dbMedia, ...BUNDLED.filter((m) => !m.slot || !filled.has(m.slot))];

    const p = pay.data as Row | null;
    return {
      settings: {
        ramadanMode: Boolean(s.ramadan_mode),
        donationsEnabled: Boolean(s.donations_enabled),
        contactPhone: str(s.contact_phone),
        contactEmail: str(s.contact_email),
        visitorInfo: s.visitor_info ? loc(s.visitor_info) : null,
        accessibilityInfo: s.accessibility_info ? loc(s.accessibility_info) : null,
        historyText: s.history_text ? loc(s.history_text) : null,
        prayerTimesUpdatedAt: str(s.prayer_times_updated_at),
      },
      schedules: ((schedules.data ?? []) as Row[]).map(mapSchedule),
      overrides: ((overrides.data ?? []) as Row[]).map(
        (o): PrayerOverride => ({
          date: String(o.date),
          prayer: o.prayer as PrayerKey,
          adhan: hhmm(o.adhan),
          jamaat: hhmm(o.jamaat),
          note: str(o.note),
        }),
      ),
      announcements: ((ann.data ?? []) as Row[]).map((a) => ({
        id: String(a.id),
        title: loc(a.title),
        body: loc(a.body),
        priority: (a.priority as "normal") ?? "normal",
        publishedAt: String(a.published_at),
        expiresAt: str(a.expires_at),
        attachmentUrl: null,
      })),
      events: ((events.data ?? []) as Row[]).map(mapEvent),
      programmes: ((edu.data ?? []) as Row[]).map((e) => ({
        id: String(e.id),
        area: e.area as "quran",
        title: loc(e.title),
        description: loc(e.description),
        schedule: str(e.schedule),
        materialUrl: null,
      })),
      services: ((svc.data ?? []) as Row[]).map((e) => ({
        id: String(e.id),
        area: e.area as "welfare",
        title: loc(e.title),
        description: loc(e.description),
        contact: str(e.contact),
      })),
      media: mergedMedia,
      donationPurposes: ((purposes.data ?? []) as Row[]).map((d) => ({ id: String(d.id), title: loc(d.title), description: loc(d.description) })),
      payment:
        p && s.donations_enabled
          ? {
              accountName: String(p.account_name),
              upiId: String(p.upi_id),
              qrImageUrl: null,
              bankDetails: str(p.bank_details),
              verifiedAt: String(p.verified_at),
            }
          : null,
      financialSummaries: [],
      source: "supabase",
    };
  } catch (err) {
    console.error("[data] Supabase read failed, using local verified-only data:", (err as Error).message);
    return LOCAL;
  }
});

export { pick } from "@/lib/text";
