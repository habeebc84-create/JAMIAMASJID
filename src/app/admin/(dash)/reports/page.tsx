import { requirePage } from "@/lib/admin/context";
import { can } from "@/lib/permissions";
import { ActionButton } from "../forms";
import { ReportForm } from "../FinanceForms";
import { approveReport, publishReport } from "../finance-actions";
import { FilterBar, periodFrom } from "../finance-shared";
import { Empty, fmtDate, inr, LoadError, MonthlyChart, PageHeader, StatCard, StatusBadge } from "../ui";

export const metadata = { title: "Financial Reports" };

type Report = { id: string; kind: string; period_start: string; period_end: string; total_donations_paise: number; total_expenses_paise: number; donation_count: number; expense_count: number; status: string; created_by: string; approved_by: string | null; created_at: string; notes: string | null };

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const ctx = await requirePage("/admin/reports");
  const p = periodFrom(await searchParams);
  const [totals, monthly, reports] = await Promise.all([
    ctx.db.rpc("finance_totals", { p_from: p.from, p_to: p.to }),
    ctx.db.rpc("finance_monthly", { p_year: p.year }),
    ctx.db.from("financial_reports").select("*").order("period_start", { ascending: false }).limit(60),
  ]);
  const t = (Array.isArray(totals.data) ? totals.data[0] : totals.data) as Record<string, number> | null;
  const balance = t ? Number(t.verified_donations_paise) - Number(t.verified_expenses_paise) : null;
  const list = (reports.data ?? []) as Report[];
  const canExport = can(ctx.id, "reports", "export");
  return (
    <>
      <PageHeader title="Financial Reports" intro="Built only from verified, current records. Draft → approved by a different person → published. Exports: CSV, and a print-ready page you can save as PDF." />
      <FilterBar p={p} path="/admin/reports" withMethod={false} />
      {totals.error ? <LoadError /> : (
        <div className="grid gap-3 sm:grid-cols-3">
          <StatCard label={`Verified donations · ${p.label}`} value={inr(t?.verified_donations_paise ?? 0)} hint={`${t?.donation_count ?? 0} entries · ${t?.unverified_donations ?? 0} awaiting verification`} />
          <StatCard label={`Verified expenses · ${p.label}`} value={inr(t?.verified_expenses_paise ?? 0)} hint={`${t?.expense_count ?? 0} entries · ${t?.unverified_expenses ?? 0} awaiting verification`} />
          <StatCard label="Balance for the period" value={balance === null ? "—" : `${balance < 0 ? "−" : ""}${inr(Math.abs(balance))}`} hint="Donations minus expenses (verified only)" />
        </div>
      )}
      <div className="mt-4">
        <MonthlyChart rows={((monthly.data ?? []) as { month: number; donations_paise: number; expenses_paise: number }[]).map((r) => ({ month: Number(r.month), donations_paise: Number(r.donations_paise), expenses_paise: Number(r.expenses_paise) }))} caption={`Verified donations and expenses by month, ${p.year}`} />
      </div>
      {canExport && (
        <p className="mt-3 flex flex-wrap gap-2">
          <a className="btn btn-outline btn-sm" href={`/admin/export/summary?from=${p.from}&to=${p.to}`}>Export period summary (CSV)</a>
          <a className="btn btn-outline btn-sm" href={`/admin/export/report-print?from=${p.from}&to=${p.to}`} target="_blank" rel="noopener">Print / save as PDF</a>
        </p>
      )}

      {can(ctx.id, "reports", "create") && (
        <section aria-labelledby="gen-h" className="mt-8">
          <h2 id="gen-h" className="m-0 mb-3 font-display text-2xl text-heading">Generate a report</h2>
          <ReportForm />
        </section>
      )}

      <section aria-labelledby="rep-h" className="mt-8">
        <h2 id="rep-h" className="m-0 mb-3 font-display text-2xl text-heading">Saved reports</h2>
        <div className="card overflow-x-auto">
          {reports.error ? <LoadError /> : list.length ? (
            <table className="admin-table w-full min-w-[760px] border-collapse text-sm">
              <caption className="sr-only">Saved financial reports</caption>
              <thead><tr><th scope="col">Period</th><th scope="col">Type</th><th scope="col" className="text-end">Donations</th><th scope="col" className="text-end">Expenses</th><th scope="col">Status</th><th scope="col">Created</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {list.map((r) => (
                  <tr key={r.id}>
                    <td>{fmtDate(r.period_start, false)} – {fmtDate(r.period_end, false)}</td><td className="capitalize">{r.kind}</td>
                    <td className="text-end tabular-nums">{inr(r.total_donations_paise)}</td><td className="text-end tabular-nums">{inr(r.total_expenses_paise)}</td>
                    <td><StatusBadge status={r.status} /></td><td>{fmtDate(r.created_at)}</td>
                    <td className="flex flex-wrap gap-2">
                      {r.status === "draft" && can(ctx.id, "reports", "approve") && r.created_by !== ctx.id.userId && <ActionButton action={approveReport} fields={{ id: r.id }} label="Approve" tone="primary" />}
                      {r.status === "approved" && can(ctx.id, "reports", "publish") && <ActionButton action={publishReport} fields={{ id: r.id }} label="Publish" confirm="Publish these totals? (No donor data is ever published.)" />}
                      {canExport && <a className="btn btn-outline btn-sm" href={`/admin/export/report-print?id=${r.id}`} target="_blank" rel="noopener">PDF</a>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <div className="p-4"><Empty>No reports yet. Generate one after real donations and expenses have been recorded and verified.</Empty></div>}
        </div>
      </section>
    </>
  );
}
