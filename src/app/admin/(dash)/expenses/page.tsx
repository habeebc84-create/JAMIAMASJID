import { requireModule } from "@/lib/admin/context";
import { canWrite } from "@/lib/rbac";
import { SimpleForm } from "../RecordForm";
import { recordExpense } from "../actions";

const inr = (paise: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(paise / 100);

export default async function ExpensesAdmin() {
  const ctx = await requireModule("expenses", "read");
  const writable = canWrite(ctx.roles, "expenses");
  const { data: rows } = await ctx.supabase.from("expenses").select("id, category, description, amount_paise, spent_on").order("spent_on", { ascending: false }).limit(200);
  return (
    <div className="max-w-5xl">
      <h1 className="m-0 font-display text-4xl text-heading">Expenses</h1>
      <p className="text-ink-muted">Append-only records. Corrections are entered as new records with a note.</p>
      <p><a className="btn btn-outline btn-sm" href="/admin/export/expenses" download>Export CSV</a></p>
      {writable && (
        <SimpleForm action={recordExpense} submit="Record expense">
          <label className="block text-sm font-semibold">Category<input name="category" required maxLength={80} className="field mt-1" /></label>
          <label className="block text-sm font-semibold">Description<input name="description" required maxLength={500} className="field mt-1" /></label>
          <label className="block text-sm font-semibold">Amount (₹)<input name="amount" inputMode="decimal" required className="field mt-1" /></label>
          <label className="block text-sm font-semibold">Date<input name="spent_on" type="date" required className="field mt-1" /></label>
        </SimpleForm>
      )}
      <div className="card mt-6 overflow-x-auto">
        <table className="admin-table w-full min-w-[640px] border-collapse text-sm">
          <thead><tr><th scope="col">Date</th><th scope="col">Category</th><th scope="col">Description</th><th scope="col">Amount</th></tr></thead>
          <tbody>{rows?.length ? rows.map((r) => <tr key={r.id}><td>{r.spent_on}</td><td>{r.category}</td><td>{r.description}</td><td>{inr(Number(r.amount_paise))}</td></tr>) : <tr><td colSpan={4} className="text-ink-muted">No expenses recorded.</td></tr>}</tbody>
        </table>
      </div>
    </div>
  );
}
