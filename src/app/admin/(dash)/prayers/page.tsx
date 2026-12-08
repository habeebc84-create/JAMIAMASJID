import { requirePage } from "@/lib/admin/context";
import { GENERIC_MODULES } from "@/lib/admin/modules";
import { can } from "@/lib/permissions";
import { GenericSection } from "../GenericSection";
import { PageHeader } from "../ui";
import { RamadanToggle } from "../settings/SettingsForms";

export const metadata = { title: "Prayer Timings" };

/** Imam workspace: daily Adhan/Jamaat, Jumu'ah, monthly timetables, Ramadan Sehri/Iftar/Taraweeh. */
export default async function PrayersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const ctx = await requirePage("/admin/prayers");
  const sp = await searchParams;
  const { data: settings } = await ctx.db.from("mosque_settings").select("ramadan_mode, prayer_times_updated_at").eq("id", 1).maybeSingle();
  return (
    <>
      <PageHeader
        title="Prayer Timings"
        intro="Enter committee-approved timings. The public site labels calculated starts as approximate when no confirmed time is available. Published timetables appear on the website automatically."
      >
        {can(ctx.id, "prayers", "export") && <a className="btn btn-outline btn-sm" href="/admin/export/prayers">Export CSV</a>}
      </PageHeader>
      {can(ctx.id, "prayers", "publish") && <RamadanToggle on={Boolean(settings?.ramadan_mode)} />}
      <GenericSection mod={GENERIC_MODULES.prayers} ctx={ctx} sp={sp} />
      <GenericSection mod={GENERIC_MODULES.prayer_overrides} ctx={ctx} sp={sp} />
    </>
  );
}
