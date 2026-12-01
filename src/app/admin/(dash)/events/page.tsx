import { requirePage } from "@/lib/admin/context";
import { GENERIC_MODULES } from "@/lib/admin/modules";
import { GenericSection } from "../GenericSection";
import { PageHeader } from "../ui";

export const metadata = { title: "Events" };

export default async function EventsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const ctx = await requirePage("/admin/events");
  const sp = await searchParams;
  return (
    <>
      <PageHeader title="Events" intro="Only real, confirmed programmes. Published events get their own page on the website." />
      <GenericSection mod={GENERIC_MODULES.events} ctx={ctx} sp={sp} />
    </>
  );
}
