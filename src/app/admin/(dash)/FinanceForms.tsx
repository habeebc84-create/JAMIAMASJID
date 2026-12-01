"use client";
import { useActionState } from "react";
import type { ActionState } from "@/lib/admin/context";
import { correctDonation, correctExpense, generateReport, recordDonation, recordExpense, voidRecord } from "./finance-actions";

type Opt = { id: string; label: string };
const METHODS = [["upi", "UPI"], ["cash", "Cash"], ["bank_transfer", "Bank transfer"], ["other", "Other"]] as const;
const todayIst = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);

function Out({ s }: { s: ActionState }) {
  if (s.error) return <p role="alert" className="m-0 text-sm font-semibold text-red-700 night:text-red-300">{s.error}</p>;
  if (s.ok) return <p role="status" className="m-0 text-sm font-semibold text-heading">{s.ok}</p>;
  return null;
}

function F({ name, label, s, required, children, hint }: { name: string; label: string; s: ActionState; required?: boolean; children: React.ReactElement; hint?: string }) {
  const err = s.fieldErrors?.[name];
  return (
    <label className="text-sm font-semibold">{label}{required && " *"}
      {children}
      {hint && <span className="mt-1 block text-xs font-normal text-ink-muted">{hint}</span>}
      {err && <span role="alert" className="mt-1 block text-sm font-normal text-red-700 night:text-red-300">{err}</span>}
    </label>
  );
}

export function DonationForm({ purposes }: { purposes: Opt[] }) {
  const [s, run, pending] = useActionState<ActionState, FormData>(recordDonation, {});
  return (
    <form action={run} className="card grid gap-4 p-5 sm:grid-cols-2" noValidate>
      <F name="amount" label="Amount (₹)" s={s} required><input name="amount" inputMode="decimal" className="field mt-1" placeholder="e.g. 500" /></F>
      <F name="received_on" label="Date received" s={s} required><input name="received_on" type="date" max={todayIst()} defaultValue={todayIst()} className="field mt-1" /></F>
      <F name="method" label="Method" s={s} required><select name="method" className="field mt-1" defaultValue="upi">{METHODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></F>
      <F name="reference" label="UPI / bank reference" s={s} hint="Required for UPI and bank transfers. Check it in the bank statement before verifying."><input name="reference" maxLength={120} className="field mt-1" /></F>
      <F name="purpose_id" label="Purpose" s={s}><select name="purpose_id" className="field mt-1" defaultValue=""><option value="">General</option>{purposes.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></F>
      <F name="receipt" label="Receipt (optional)" s={s} hint="JPG, PNG, WebP or PDF, max 5 MB. Stored privately."><input name="receipt" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="field mt-1" /></F>
      <fieldset className="card m-0 grid gap-3 p-4 sm:col-span-2">
        <legend className="px-1 text-sm font-semibold">Donor (private — never shown publicly)</legend>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="anonymous" defaultChecked className="h-5 w-5" /> Anonymous (do not store a name)</label>
        <div className="grid gap-3 sm:grid-cols-2">
          <F name="donor_name" label="Name" s={s}><input name="donor_name" maxLength={120} className="field mt-1" autoComplete="off" /></F>
          <F name="donor_contact" label="Contact" s={s}><input name="donor_contact" maxLength={120} className="field mt-1" autoComplete="off" /></F>
        </div>
      </fieldset>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2"><button className="btn btn-primary" disabled={pending}>{pending ? "Saving…" : "Record donation"}</button><Out s={s} /></div>
    </form>
  );
}

export function ExpenseForm({ categories }: { categories: string[] }) {
  const [s, run, pending] = useActionState<ActionState, FormData>(recordExpense, {});
  return (
    <form action={run} className="card grid gap-4 p-5 sm:grid-cols-2" noValidate>
      <F name="amount" label="Amount (₹)" s={s} required><input name="amount" inputMode="decimal" className="field mt-1" /></F>
      <F name="spent_on" label="Date paid" s={s} required><input name="spent_on" type="date" max={todayIst()} defaultValue={todayIst()} className="field mt-1" /></F>
      <F name="category" label="Category" s={s} required hint="Pick one or type a new category.">
        <><input name="category" list="expense-categories" maxLength={80} className="field mt-1" /><datalist id="expense-categories">{categories.map((c) => <option key={c} value={c} />)}</datalist></>
      </F>
      <F name="method" label="Method" s={s} required><select name="method" className="field mt-1" defaultValue="cash">{METHODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></F>
      <div className="sm:col-span-2"><F name="description" label="Description" s={s} required><textarea name="description" maxLength={500} className="field mt-1" /></F></div>
      <F name="receipt" label="Invoice / receipt" s={s} hint="JPG, PNG, WebP or PDF, max 5 MB. Stored privately."><input name="receipt" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="field mt-1" /></F>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2"><button className="btn btn-primary" disabled={pending}>{pending ? "Saving…" : "Record expense"}</button><Out s={s} /></div>
    </form>
  );
}

/** Correct (new superseding entry) or void a record, each with a mandatory reason. */
export function FixRecord({ kind, row }: { kind: "donations" | "expenses"; row: Record<string, string | number | null> }) {
  const [cs, correct, cp] = useActionState<ActionState, FormData>(kind === "donations" ? correctDonation : correctExpense, {});
  const [vs, voidIt, vp] = useActionState<ActionState, FormData>(voidRecord, {});
  const rupees = (Number(row.amount_paise) / 100).toFixed(2);
  return (
    <details className="text-sm">
      <summary className="cursor-pointer font-semibold underline-offset-2 hover:underline">Correct / void</summary>
      <div className="mt-2 grid gap-3">
        <form action={correct} className="grid gap-2 rounded-lg border border-line p-3" noValidate>
          <input type="hidden" name="id" value={String(row.id)} />
          <p className="m-0 text-xs text-ink-muted">A correction creates a NEW entry that replaces this one. Both stay in the ledger.</p>
          <label>Amount (₹)<input name="amount" defaultValue={rupees} inputMode="decimal" className="field mt-1" /></label>
          {kind === "donations" ? (
            <>
              <label>Date<input name="received_on" type="date" defaultValue={String(row.received_on ?? "")} className="field mt-1" /></label>
              <label>Method<select name="method" defaultValue={String(row.method)} className="field mt-1">{METHODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
              <label>Reference<input name="reference" defaultValue={String(row.reference ?? "")} maxLength={120} className="field mt-1" /></label>
            </>
          ) : (
            <>
              <label>Date<input name="spent_on" type="date" defaultValue={String(row.spent_on ?? "")} className="field mt-1" /></label>
              <label>Category<input name="category" defaultValue={String(row.category ?? "")} maxLength={80} className="field mt-1" /></label>
              <label>Description<input name="description" defaultValue={String(row.description ?? "")} maxLength={500} className="field mt-1" /></label>
            </>
          )}
          <label>Reason for correction *<input name="reason" required minLength={5} maxLength={500} className="field mt-1" /></label>
          <div className="flex flex-wrap items-center gap-2"><button className="btn btn-outline btn-sm" disabled={cp}>Save correction</button><Out s={cs} /></div>
        </form>
        <form action={voidIt} className="grid gap-2 rounded-lg border border-line p-3" noValidate>
          <input type="hidden" name="id" value={String(row.id)} /><input type="hidden" name="kind" value={kind} />
          <label>Reason for voiding *<input name="reason" required minLength={5} maxLength={500} className="field mt-1" /></label>
          <div className="flex flex-wrap items-center gap-2"><button className="btn btn-sm border-red-700 text-red-700 night:border-red-300 night:text-red-300" disabled={vp}>Void entry</button><Out s={vs} /></div>
        </form>
      </div>
    </details>
  );
}

export function ReportForm() {
  const [s, run, pending] = useActionState<ActionState, FormData>(generateReport, {});
  const y = new Date().getFullYear();
  return (
    <form action={run} className="card grid gap-4 p-5 sm:grid-cols-4" noValidate>
      <label className="text-sm font-semibold">Type<select name="kind" className="field mt-1" defaultValue="monthly"><option value="monthly">Monthly</option><option value="yearly">Yearly</option><option value="custom">Custom</option></select></label>
      <label className="text-sm font-semibold">From<input name="from" type="date" defaultValue={`${y}-01-01`} className="field mt-1" /></label>
      <label className="text-sm font-semibold">To<input name="to" type="date" defaultValue={todayIst()} className="field mt-1" /></label>
      <label className="text-sm font-semibold sm:col-span-4">Notes<textarea name="notes" maxLength={1000} className="field mt-1" /></label>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-4"><button className="btn btn-primary" disabled={pending}>{pending ? "Generating…" : "Generate draft report"}</button><Out s={s} /></div>
    </form>
  );
}
