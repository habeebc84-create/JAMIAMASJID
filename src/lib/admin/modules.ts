import { z } from "zod";
import type { Module } from "@/lib/permissions";

export type FieldType = "text" | "textarea" | "localized" | "select" | "bool" | "date" | "datetime" | "time" | "slug" | "url" | "phone" | "email" | "prayerTimes";

export type Field = {
  name: string;
  label: string;
  type: FieldType;
  required?: boolean;
  max?: number;
  options?: readonly string[];
  optionLabels?: Record<string, string>;
  help?: string;
};

export type GenericModule = {
  /** registry id, also used as the form's _module value */
  id: string;
  /** permission module this list belongs to */
  module: Module;
  /** admin page that hosts it (and section anchor) */
  path: string;
  table: string;
  title: string;
  description: string;
  fields: Field[];
  list: string[];
  order: { column: string; ascending: boolean };
  /** set automatically on save */
  stamp?: "approved_by";
  /** has version history in content_versions */
  versioned?: boolean;
  /** fixed column values (e.g. category = religious) */
  fixed?: Record<string, string>;
};

const STATUS = { name: "status", label: "Status", type: "select", options: ["draft", "published"], required: true, help: "Drafts are never shown on the public website. Publishing needs the Publish permission." } as const;

export const PRAYER_KEYS = ["fajr", "dhuhr", "asr", "maghrib", "isha", "jumuah"] as const;
export const RAMADAN_KEYS = ["sehri", "iftar"] as const;

const ANNOUNCEMENT_FIELDS: Field[] = [
  { name: "title", label: "Title", type: "localized", required: true, max: 200 },
  { name: "body", label: "Description", type: "localized", required: true, max: 4000 },
  { name: "image_id", label: "Homepage notice image", type: "select", max: 100, help: "Upload and publish an image in Gallery first. The image appears with the announcement and in its optional popup." },
  { name: "show_popup", label: "Show as a homepage popup", type: "bool", help: "The newest active popup appears once per browser tab session. Editing the notice shows it again." },
  { name: "priority", label: "Priority", type: "select", options: ["normal", "important", "urgent"], required: true },
  { name: "published_at", label: "Publication date (IST)", type: "datetime", help: "Needed for the notice to appear. It appears from this time." },
  { name: "expires_at", label: "Expiry date (IST)", type: "datetime" },
  STATUS,
];

export const GENERIC_MODULES: Record<string, GenericModule> = {
  prayers: {
    id: "prayers",
    module: "prayers",
    path: "/admin/prayers",
    table: "prayer_schedules",
    title: "Prayer timetables",
    description: "Daily Adhan / Jamaat times, Jumu'ah, and Ramadan Sehri / Iftar / Taraweeh. Publishing needs the Approve and Publish permissions and records you as the approver. Leave a time empty if it is not confirmed — the site shows “Timings to be confirmed”.",
    fields: [
      { name: "label", label: "Timetable name (e.g. December 2026)", type: "text", required: true, max: 120 },
      { name: "valid_from", label: "Valid from", type: "date" },
      { name: "valid_to", label: "Valid to", type: "date" },
      { name: "is_ramadan", label: "Ramadan timetable", type: "bool" },
      { name: "times", label: "Adhan / Jamaat times (IST)", type: "prayerTimes" },
      { name: "includes_taraweeh", label: "Taraweeh is held", type: "bool" },
      { name: "taraweeh_time", label: "Taraweeh time (IST)", type: "time" },
      { name: "publish_at", label: "Publish at (scheduled publishing, IST)", type: "datetime" },
      STATUS,
    ],
    list: ["label", "valid_from", "valid_to", "is_ramadan", "status"],
    order: { column: "valid_from", ascending: false },
    stamp: "approved_by",
  },
  prayer_overrides: {
    id: "prayer_overrides",
    module: "prayers",
    path: "/admin/prayers",
    table: "prayer_overrides",
    title: "One-day changes",
    description: "Change one prayer on one date (for example Eid, or a Jamaat moved for a programme) without editing the whole timetable. A published change replaces that prayer's timetable time on that date only. Leave a time empty if it is not confirmed.",
    fields: [
      { name: "date", label: "Date", type: "date", required: true },
      { name: "prayer", label: "Prayer", type: "select", options: ["fajr", "dhuhr", "asr", "maghrib", "isha", "jumuah"], required: true },
      { name: "adhan", label: "Adhan (IST)", type: "time" },
      { name: "jamaat", label: "Jamaat (IST)", type: "time" },
      { name: "note", label: "Note (shown to admins)", type: "text", max: 300 },
      STATUS,
    ],
    list: ["date", "prayer", "adhan", "jamaat", "status"],
    order: { column: "date", ascending: false },
  },
  announcements: {
    id: "announcements",
    module: "announcements",
    path: "/admin/announcements",
    table: "announcements",
    title: "General announcements",
    description: "Community notices. Expired announcements disappear automatically. Every save keeps a version.",
    fields: ANNOUNCEMENT_FIELDS,
    list: ["title", "priority", "published_at", "expires_at", "status"],
    order: { column: "created_at", ascending: false },
    versioned: true,
    fixed: { category: "general" },
  },
  religious: {
    id: "religious",
    module: "religious_content",
    path: "/admin/announcements",
    table: "announcements",
    title: "Religious announcements",
    description: "Imam's notices (Jumu'ah khutbah topics, Ramadan, Eid). Managed with the Religious Content permission.",
    fields: ANNOUNCEMENT_FIELDS,
    list: ["title", "priority", "published_at", "expires_at", "status"],
    order: { column: "created_at", ascending: false },
    versioned: true,
    fixed: { category: "religious" },
  },
  events: {
    id: "events",
    module: "events",
    path: "/admin/events",
    table: "events",
    title: "Events",
    description: "Friday programmes, education sessions, Ramadan and Eid, community gatherings. Every save keeps a version.",
    fields: [
      { name: "slug", label: "URL slug (e.g. eid-prayer-2027)", type: "slug", required: true, max: 80 },
      { name: "category", label: "Category", type: "select", options: ["friday", "education", "ramadan", "eid", "community"], required: true },
      { name: "title", label: "Title", type: "localized", required: true, max: 200 },
      { name: "description", label: "Description", type: "localized", required: true, max: 4000 },
      { name: "starts_at", label: "Starts (IST)", type: "datetime", required: true },
      { name: "ends_at", label: "Ends (IST)", type: "datetime" },
      { name: "location", label: "Location", type: "text", max: 200 },
      STATUS,
    ],
    list: ["title", "category", "starts_at", "status"],
    order: { column: "starts_at", ascending: false },
    versioned: true,
  },
  pages: {
    id: "pages",
    module: "content",
    path: "/admin/content",
    table: "content_pages",
    title: "Pages, homepage & about blocks, banners, SEO",
    description: "Published home and about blocks appear on their respective pages. Banners appear site-wide. A page uses /{language}/info/{slug}. For SEO use the route slug, such as home, about or prayer-times. Every save keeps a version.",
    fields: [
      { name: "kind", label: "Kind", type: "select", options: ["page", "home", "about", "banner", "seo"], required: true },
      { name: "slug", label: "Slug / block name", type: "slug", required: true, max: 80 },
      { name: "locale", label: "Language", type: "select", options: ["en", "te", "ur", "ar"], required: true },
      { name: "title", label: "Title", type: "text", required: true, max: 200 },
      { name: "body", label: "Body", type: "textarea", max: 20000 },
      { name: "seo_title", label: "SEO title (max 70)", type: "text", max: 70 },
      { name: "seo_description", label: "SEO description (max 170)", type: "text", max: 170 },
      STATUS,
    ],
    list: ["kind", "slug", "locale", "title", "status"],
    order: { column: "slug", ascending: true },
    versioned: true,
  },
  translations: {
    id: "translations",
    module: "translations",
    path: "/admin/content",
    table: "translations",
    title: "Translations",
    description: "Override interface text per language, e.g. key “prayer.title”. Only reviewed strings are shown publicly; marking reviewed needs the Approve permission. Do not paste unreviewed machine translations of Quranic verses or religious guidance.",
    fields: [
      { name: "locale", label: "Language", type: "select", options: ["en", "te", "ur", "ar"], required: true },
      { name: "key", label: "Key (e.g. hero.titleDay)", type: "text", required: true, max: 120 },
      { name: "value", label: "Text", type: "textarea", required: true, max: 4000 },
      { name: "reviewed", label: "Reviewed by a fluent speaker", type: "bool" },
    ],
    list: ["locale", "key", "reviewed"],
    order: { column: "key", ascending: true },
  },
  education: {
    id: "education",
    module: "education",
    path: "/admin/content",
    table: "educational_programmes",
    title: "Islamic education (Imam)",
    description: "Quran classes, Islamic studies, children's programmes, materials. Nothing is published without “approved by religious authority”, which needs the Approve permission.",
    fields: [
      { name: "area", label: "Area", type: "select", options: ["quran", "islamic_studies", "programmes", "children", "materials"], required: true },
      { name: "title", label: "Title", type: "localized", required: true, max: 200 },
      { name: "description", label: "Description", type: "localized", required: true, max: 4000 },
      { name: "schedule", label: "Schedule", type: "text", max: 200 },
      { name: "approved_by_religious_authority", label: "Approved by religious authority", type: "bool" },
      STATUS,
    ],
    list: ["title", "area", "approved_by_religious_authority", "status"],
    order: { column: "created_at", ascending: false },
  },
  community: {
    id: "community",
    module: "community",
    path: "/admin/content",
    table: "community_services",
    title: "Community services",
    description: "Only a person with the Approve permission can confirm a service; unconfirmed services cannot be published.",
    fields: [
      { name: "area", label: "Area", type: "select", options: ["welfare", "charity", "education_support", "guidance", "volunteer"], required: true },
      { name: "title", label: "Title", type: "localized", required: true, max: 200 },
      { name: "description", label: "Description", type: "localized", required: true, max: 4000 },
      { name: "contact", label: "Contact (public)", type: "text", max: 200 },
      { name: "confirmed_by_committee", label: "Confirmed by committee", type: "bool" },
      STATUS,
    ],
    list: ["title", "area", "confirmed_by_committee", "status"],
    order: { column: "created_at", ascending: false },
  },
  committee: {
    id: "committee",
    module: "committee",
    path: "/admin/content",
    table: "committee_members",
    title: "Committee members",
    description: "Private by default. A member appears publicly only with their recorded consent.",
    fields: [
      { name: "full_name", label: "Full name", type: "text", required: true, max: 120 },
      { name: "position", label: "Position", type: "text", required: true, max: 120 },
      { name: "phone", label: "Phone", type: "phone" },
      { name: "consent_to_publish", label: "Member consented to being listed publicly", type: "bool" },
      { name: "show_publicly", label: "Show on website", type: "bool" },
    ],
    list: ["full_name", "position", "show_publicly"],
    order: { column: "sort_order", ascending: true },
  },
};

/** Field that changes publication state for a module (checked against the Publish permission). */
export function publishFlag(mod: GenericModule): string | null {
  if (mod.table === "committee_members") return "show_publicly";
  if (mod.table === "translations") return null;
  return "status";
}

// ---------------- validation ----------------
const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const PHONE = /^\+?[0-9 ()-]{7,20}$/;

/** "2026-12-01T18:30" entered in IST → ISO instant. */
export function istLocalToIso(v: string): string | null {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/.exec(v);
  if (!m) return null;
  const ms = Date.parse(`${m[1]}T${m[2]}:${m[3]}:00+05:30`);
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
}

/** ISO instant → "YYYY-MM-DDTHH:MM" in IST, for datetime-local inputs. */
export function isoToIstLocal(v: unknown): string {
  if (typeof v !== "string") return "";
  const t = Date.parse(v);
  if (Number.isNaN(t)) return "";
  return new Date(t + 330 * 60_000).toISOString().slice(0, 16);
}

/** Browsers may submit "HH:MM:SS" when a stored time has seconds; keep HH:MM. */
const hhmm = (v: string) => (/^\d{2}:\d{2}:\d{2}$/.test(v) ? v.slice(0, 5) : v);

type Parsed = { ok: true; data: Record<string, unknown> } | { ok: false; errors: Record<string, string> };

/** Parse and validate a submitted admin form against the module's fields. Unknown inputs are ignored. */
export function parseForm(fields: Field[], form: FormData): Parsed {
  const out: Record<string, unknown> = {};
  const errors: Record<string, string> = {};
  const get = (k: string) => {
    const v = form.get(k);
    return typeof v === "string" ? v.trim() : "";
  };

  for (const f of fields) {
    const max = f.max ?? 2000;
    switch (f.type) {
      case "bool":
        out[f.name] = form.get(f.name) === "on" || form.get(f.name) === "true";
        break;
      case "localized": {
        const val: Record<string, string> = {};
        for (const l of ["en", "te", "ur", "ar"]) {
          const s = get(`${f.name}.${l}`);
          if (s.length > max) errors[f.name] = `Maximum ${max} characters`;
          if (s) val[l] = s;
        }
        if (f.required && !val.en) errors[f.name] = "English text is required";
        out[f.name] = val;
        break;
      }
      case "prayerTimes": {
        const val: Record<string, { adhan: string | null; jamaat: string | null }> = {};
        for (const p of [...PRAYER_KEYS, ...RAMADAN_KEYS]) {
          const adhan = hhmm(get(`times.${p}.adhan`));
          const jamaat = hhmm(get(`times.${p}.jamaat`));
          if ((adhan && !TIME.test(adhan)) || (jamaat && !TIME.test(jamaat))) errors[f.name] = `Invalid time for ${p} (use HH:MM)`;
          else if (adhan && jamaat && jamaat < adhan) errors[f.name] = `${p === "jumuah" ? "Jumu'ah" : p[0].toUpperCase() + p.slice(1)}: Jamaat cannot be before Adhan`;
          val[p] = { adhan: adhan || null, jamaat: jamaat || null };
        }
        out[f.name] = val;
        break;
      }
      default: {
        const s = get(f.name);
        if (!s) {
          if (f.required) errors[f.name] = "Required";
          out[f.name] = null;
          break;
        }
        if (s.length > max) { errors[f.name] = `Maximum ${max} characters`; break; }
        const checks: Partial<Record<FieldType, () => unknown>> = {
          select: () => (f.options?.includes(s) ? s : (errors[f.name] = "Invalid choice", null)),
          date: () => (z.iso.date().safeParse(s).success ? s : (errors[f.name] = "Invalid date", null)),
          datetime: () => istLocalToIso(s) ?? (errors[f.name] = "Invalid date/time", null),
          time: () => (TIME.test(s.slice(0, 5)) && /^\d{2}:\d{2}(:\d{2})?$/.test(s) ? s.slice(0, 5) : (errors[f.name] = "Use HH:MM", null)),
          slug: () => (SLUG.test(s) ? s : (errors[f.name] = "Lowercase letters, numbers and dashes only", null)),
          url: () => (z.url({ protocol: /^https$/ }).safeParse(s).success ? s : (errors[f.name] = "Must be an https:// link", null)),
          phone: () => (PHONE.test(s) ? s : (errors[f.name] = "Invalid phone number", null)),
          email: () => (z.email().safeParse(s).success ? s : (errors[f.name] = "Invalid email", null)),
        };
        out[f.name] = checks[f.type] ? checks[f.type]!() : s;
      }
    }
  }
  if (typeof out.valid_from === "string" && typeof out.valid_to === "string" && out.valid_to < out.valid_from) errors.valid_to = "Must be on or after “valid from”";
  if (typeof out.starts_at === "string" && typeof out.ends_at === "string" && out.ends_at < out.starts_at) errors.ends_at = "Must be after the start";
  if (typeof out.adhan === "string" && typeof out.jamaat === "string" && out.jamaat < out.adhan) errors.jamaat = "Jamaat cannot be before Adhan";
  if (out.show_publicly === true && out.consent_to_publish !== true) errors.show_publicly = "Record the member's consent first";
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, data: out };
}

export const amountSchema = z
  .string()
  .trim()
  .regex(/^\d{1,9}(\.\d{1,2})?$/, "Enter an amount in rupees, e.g. 500 or 500.50")
  .transform((v) => Math.round(Number(v) * 100))
  .refine((p) => p > 0, "Amount must be more than zero");

export const uuidSchema = z.uuid();
