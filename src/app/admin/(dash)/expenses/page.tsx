import { requirePage } from "@/lib/admin/context";
import { can } from "@/lib/permissions";
import { ExpenseForm } from "../FinanceForms";
import { FilterBar, periodFrom } from "../finance-shared";
import { Ledger } from "../Ledger";
import { PageHeader } from "../ui";

export const metadata = { title: "Expenses" };

const BASE_CATEGORIES = ["Electricity", "Water", "Maintenance & repairs", "Cleaning", "Staff honorarium", "Education programmes", "Ramadan / Iftar", "Community welfare", "Other"];

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const ctx = await requirePage("/admin/expenses");
  const p = periodFrom(await searchParams);
  const { data: used } = await ctx.db.from("expenses").select("category").limit(500);
  const categories = [...new Set([...BASE_CATEGORIES, ...((used ?? []) as { category: string }[]).map((r) => r.category)])].sort();
  const qs = new URLSearchParams({ year: String(p.year), ...(p.month && { month: p.month }) }).toString();
  return (
    <>
      <PageHeader title="Expenses" intro="Every payment with its invoice or receipt. Entries cannot be edited or deleted — use Correct or Void, which keep the original and record your reason." />
      <FilterBar p={p} path="/admin/expenses" exportHref={can(ctx.id, "expenses", "export") ? `/admin/export/expenses?${qs}` : undefined} />
      <Ledger ctx={ctx} kind="expenses" p={p} />
      {can(ctx.id, "expenses", "create") && (
        <section aria-labelledby="new-e" className="mt-8">
          <h2 id="new-e" className="m-0 mb-3 font-display text-2xl text-heading">Record an expense</h2>
          <ExpenseForm categories={categories} />
        </section>
      )}
    </>
  );
}
