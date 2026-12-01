import { requirePage } from "@/lib/admin/context";
import { GENERIC_MODULES } from "@/lib/admin/modules";
import { GenericSection } from "../GenericSection";
import { PageHeader } from "../ui";

export const metadata = { title: "Announcements" };

/** General notices (Editor, Announcements permission) and religious notices (Imam, Religious Content permission). */
export default async function AnnouncementsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const ctx = await requirePage("/admin/announcements");
  const sp = await searchParams;
  return (
    <>
      <PageHeader title="Announcements" intro="Committee-approved notices with priority, publication and expiry dates. Each section below appears only if you hold its permission." />
      <GenericSection mod={GENERIC_MODULES.religious} ctx={ctx} sp={sp} />
      <GenericSection mod={GENERIC_MODULES.announcements} ctx={ctx} sp={sp} />
    </>
  );
}
