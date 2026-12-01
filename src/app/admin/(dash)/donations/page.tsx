import { requirePage } from "@/lib/admin/context";
import { can } from "@/lib/permissions";
import { DonationForm } from "../FinanceForms";
import { FilterBar, periodFrom } from "../finance-shared";
import { Ledger } from "../Ledger";
import { PageHeader } from "../ui";

export const metadata = { title: "Donations" };

export default async function DonationsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const ctx = await requirePage("/admin/donations");
  const p = periodFrom(await searchParams);
  const { data: purposes } = await ctx.db.from("donation_purposes").select("id, title").limit(50);
  const qs = new URLSearchParams({ year: String(p.year), ...(p.month && { month: p.month }) }).toString();
  return (
    <>
      <PageHeader title="Donations" intro="Record only donations actually received (UPI, cash or bank). A different authorised person verifies each entry before it counts. Donor details are private and never shown on the website." />
      <FilterBar p={p} path="/admin/donations" exportHref={can(ctx.id, "donations", "export") ? `/admin/export/donations?${qs}` : undefined} />
      <Ledger ctx={ctx} kind="donations" p={p} />
      {can(ctx.id, "donations", "create") && (
        <section aria-labelledby="new-d" className="mt-8">
          <h2 id="new-d" className="m-0 mb-3 font-display text-2xl text-heading">Record a donation</h2>
          <DonationForm purposes={((purposes ?? []) as { id: string; title: Record<string, string> }[]).map((x) => ({ id: x.id, label: x.title?.en ?? "Purpose" }))} />
        </section>
      )}
    </>
  );
}
