import Link from "next/link";
import { requirePage } from "@/lib/admin/context";
import { GENERIC_MODULES } from "@/lib/admin/modules";
import { can } from "@/lib/permissions";
import { GenericSection } from "../GenericSection";
import { PageHeader } from "../ui";
import { MasjidDetailsForm } from "../settings/SettingsForms";

export const metadata = { title: "Website Content" };

const SECTIONS = ["pages", "translations", "education", "community", "committee"] as const;

/** Editor: pages, homepage/about blocks, banners, SEO, translations. Imam: Islamic education. Plus community services and committee. */
export default async function ContentPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const ctx = await requirePage("/admin/content");
  const sp = await searchParams;
  const mine = SECTIONS.filter((s) => can(ctx.id, GENERIC_MODULES[s].module, "view"));
  const { data: settings } = can(ctx.id, "content", "edit")
    ? await ctx.db.from("mosque_settings").select("contact_phone, contact_email, history_text, visitor_info, accessibility_info").eq("id", 1).maybeSingle()
    : { data: null };
  return (
    <>
      <PageHeader title="Website Content" intro="Drafts, preview, publishing and version history. Nothing reaches the public website until it is published by someone with the Publish permission." />
      {mine.length > 1 && (
        <nav aria-label="Sections on this page" className="mb-6 flex flex-wrap gap-2">
          {mine.map((s) => <Link key={s} href={`#${s}`} className="btn btn-outline btn-sm">{GENERIC_MODULES[s].title}</Link>)}
          {settings && <Link href="#masjid-details" className="btn btn-outline btn-sm">Masjid details</Link>}
        </nav>
      )}
      {settings && <MasjidDetailsForm row={settings as Record<string, unknown>} canPublish={can(ctx.id, "content", "publish")} />}
      {mine.map((s) => <GenericSection key={s} mod={GENERIC_MODULES[s]} ctx={ctx} sp={sp} />)}
    </>
  );
}
