import "server-only";
import { runAs, type DbResult } from "@/lib/db/client";

// Fixed statements only. All reads run with public row-level permissions.
// A single statement avoids a transaction and role switch for each section.
const sections = {
  settings: "select * from jamia.mosque_settings where id=1",
  schedules: "select * from jamia.prayer_schedules",
  overrides: "select * from jamia.prayer_overrides where prayer in ('fajr','dhuhr','asr','maghrib','isha','jumuah')",
  ann: "select * from jamia.announcements order by published_at desc limit 20",
  events: "select * from jamia.events order by starts_at limit 50",
  edu: "select * from jamia.educational_programmes limit 50",
  svc: "select * from jamia.community_services limit 50",
  media: "select * from jamia.media_assets order by sort_order, created_at, id limit 100",
  purposes: "select * from jamia.donation_purposes",
  pay: "select account_name,upi_id,qr_storage_path,bank_details,verified_at from jamia.verified_payment_details",
  content: "select kind,slug,locale,title,body,seo_title,seo_description from jamia.content_pages where status='published' order by slug",
  translations: "select locale,key,value from jamia.translations where reviewed order by key",
  committee: "select id,full_name,position from jamia.committee_members where show_publicly and consent_to_publish order by sort_order,id",
  summaries: "select * from jamia.public_financial_summary()",
};
type Section = keyof typeof sections;
type Row = Record<string, unknown>;
const keys = Object.keys(sections) as Section[];
const sql = "select " + keys.map((key) =>
  `(select coalesce(jsonb_agg(r),'[]'::jsonb) from (${sections[key]}) r) as "${key}"`
).join(", ");

export async function publicRows() {
  const result = {} as Record<Section, DbResult>;
  const assign = (key: Section, rows: Row[]) => {
    const single = key === "settings" || key === "pay";
    result[key] = single && rows.length > 1
      ? { data: null, error: { message: "Expected at most one record" } }
      : { data: single ? rows[0] ?? null : rows, error: null };
  };
  try {
    const [batch] = await runAs<Record<Section, Row[]>>({ kind: "anon" }, sql);
    for (const key of keys) assign(key, batch[key]);
  } catch {
    // A missing grant or a broken section must not take down unrelated pages.
    await Promise.all(keys.map(async (key) => {
      try {
        const [row] = await runAs<{ items: Row[] }>({ kind: "anon" },
          `select coalesce(jsonb_agg(r),'[]'::jsonb) items from (${sections[key]}) r`);
        assign(key, row.items);
      } catch (err) {
        result[key] = { data: null, error: { message: (err as Error).message } };
      }
    }));
  }
  return result;
}
