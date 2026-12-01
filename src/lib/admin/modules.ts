import { z } from "zod";
import type { ModuleKey } from "@/lib/rbac";

export type FieldType = "text" | "textarea" | "localized" | "select" | "bool" | "date" | "datetime" | "time" | "slug" | "url" | "phone" | "email" | "prayerTimes";

export type Field = {
  name: string;
  label: string;
  type: FieldType;
  required?: boolean;
  max?: number;
  options?: readonly string[];
  help?: string;
};

export type GenericModule = {
  key: ModuleKey;
  table: string;
  title: string;
  description: string;
  fields: Field[];
  list: string[];
  order: { column: string; ascending: boolean };
  /** set automatically on save */
  stamp?: "approved_by";
};

const STATUS = { name: "status", label: "Status", type: "select", options: ["draft", "published"], required: true, help: "Drafts are never shown on the public website." } as const;

export const PRAYER_KEYS = ["fajr", "dhuhr", "asr", "maghrib", "isha", "jumuah"] as const;

export const GENERIC_MODULES: Partial<Record<ModuleKey, GenericModule>> = {
  "prayer-times": {
    key: "prayer-times",
    table: "prayer_schedules",
    title: "Prayer Times",
    description: "Committee-approved schedules. Publishing records you as the approver. Leave a time empty if it is not confirmed — the site will show “Timings to be confirmed”.",
    fields: [
      { name: "label", label: "Schedule name", type: "text", required: true, max: 120 },
      { name: "valid_from", label: "Valid from", type: "date" },
      { name: "valid_to", label: "Valid to", type: "date" },
      { name: "is_ramadan", label: "Ramadan schedule", type: "bool" },
      { name: "times", label: "Adhan / Jamaat times (IST)", type: "prayerTimes" },
      { name: "publish_at", label: "Publish at (scheduled publishing, IST)", type: "datetime" },
      STATUS,
    ],
    list: ["label", "valid_from", "valid_to", "is_ramadan", "status"],
    order: { column: "valid_from", ascending: false },
    stamp: "approved_by",
  },
  announcements: {
    key: "announcements",
    table: "announcements",
    title: "Announcements",
    description: "Committee-approved notices. Expired announcements disappear automatically.",
    fields: [
      { name: "title", label: "Title", type: "localized", required: true, max: 200 },
      { name: "body", label: "Description", type: "localized", required: true, max: 4000 },
      { name: "priority", label: "Priority", type: "select", options: ["normal", "important", "urgent"], required: true },
      { name: "published_at", label: "Publication date (IST)", type: "datetime" },
      { name: "expires_at", label: "Expiry date (IST)", type: "datetime" },
      STATUS,
    ],
    list: ["title", "priority", "published_at", "expires_at", "status"],
    order: { column: "published_at", ascending: false },
  },
  events: {
    key: "events",
    table: "events",
    title: "Events",
    description: "Friday programmes, education sessions, Ramadan and Eid announcements, community gatherings.",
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
  },
  education: {
    key: "education",
    table: "educational_programmes",
    title: "Islamic Education",
    description: "Only the Imam or a super administrator can tick “approved by religious authority”; nothing is published without it.",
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
    key: "community",
    table: "community_services",
    title: "Community Services",
    description: "Only committee members can confirm a service; unconfirmed services cannot be published.",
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
    key: "committee",
    table: "committee_members",
    title: "Committee Members",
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
  translations: {
    key: "translations",
    table: "translations",
    title: "Translations",
    description: "Override interface text per language, e.g. key “prayer.title”. Only reviewed strings are shown publicly. Do not paste unreviewed machine translations of Quranic verses or religious guidance.",
    fields: [
      { name: "locale", label: "Language", type: "select", options: ["en", "te", "ur", "ar"], required: true },
      { name: "key", label: "Key (e.g. hero.titleDay)", type: "text", required: true, max: 120 },
      { name: "value", label: "Text", type: "textarea", required: true, max: 4000 },
      { name: "reviewed", label: "Reviewed by a fluent speaker", type: "bool" },
    ],
    list: ["locale", "key", "reviewed"],
    order: { column: "key", ascending: true },
  },
  content: {
    key: "content",
    table: "content_pages",
    title: "Website Content",
    description: "Free-text pages per language. Masjid settings (history, contact, Ramadan mode) are on this page too.",
    fields: [
      { name: "slug", label: "Slug", type: "slug", required: true, max: 80 },
      { name: "locale", label: "Language", type: "select", options: ["en", "te", "ur", "ar"], required: true },
      { name: "title", label: "Title", type: "text", required: true, max: 200 },
      { name: "body", label: "Body", type: "textarea", required: true, max: 20000 },
      STATUS,
    ],
    list: ["slug", "locale", "title", "status"],
    order: { column: "slug", ascending: true },
  },
};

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
        for (const p of PRAYER_KEYS) {
          const adhan = get(`times.${p}.adhan`);
          const jamaat = get(`times.${p}.jamaat`);
          if ((adhan && !TIME.test(adhan)) || (jamaat && !TIME.test(jamaat))) errors[f.name] = `Invalid time for ${p} (use HH:MM)`;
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
          time: () => (TIME.test(s) ? s : (errors[f.name] = "Use HH:MM", null)),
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
