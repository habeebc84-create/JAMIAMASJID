import { requireModule } from "@/lib/admin/context";
import { canWrite } from "@/lib/rbac";
import { SimpleForm } from "../RecordForm";
import { recordDonation, submitPaymentDetails, verifyPaymentDetails } from "../actions";

const inr = (paise: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(paise / 100);

export default async function DonationsAdmin() {
  const ctx = await requireModule("donations", "read");
  const writable = canWrite(ctx.roles, "donations");
  const [{ data: rows }, { data: purposes }, { data: pay }] = await Promise.all([
    ctx.supabase.from("donations").select("id, amount_paise, received_on, method, reference, anonymous, donor_name, purpose_id").order("received_on", { ascending: false }).limit(200),
    ctx.supabase.from("donation_purposes").select("id, title"),
    ctx.supabase.from("verified_payment_details").select("id, account_name, upi_id, is_active, submitted_by, verified_by, verified_at").order("created_at", { ascending: false }),
  ]);
  const total = (rows ?? []).reduce((a, r) => a + Number(r.amount_paise), 0);
  return (
    <div className="max-w-5xl">
      <h1 className="m-0 font-display text-4xl text-heading">Donations</h1>
      <p className="text-ink-muted">Visible to the super administrator and treasurer only. Records are append-only: corrections are new entries. Donor names and contacts are private and never published.</p>
      <p className="flex flex-wrap gap-3"><a className="btn btn-outline btn-sm" href="/admin/export/donations" download>Export CSV</a></p>
      {writable && (
        <SimpleForm action={recordDonation} submit="Record donation">
          <label className="block text-sm font-semibold">Amount (₹)<input name="amount" inputMode="decimal" required className="field mt-1" /></label>
          <label className="block text-sm font-semibold">Received on<input name="received_on" type="date" required className="field mt-1" /></label>
          <label className="block text-sm font-semibold">Method<select name="method" className="field mt-1"><option value="upi">UPI</option><option value="cash">Cash</option><option value="bank_transfer">Bank transfer</option><option value="other">Other</option></select></label>
          <label className="block text-sm font-semibold">Purpose<select name="purpose_id" className="field mt-1"><option value="">General</option>{purposes?.map((p) => <option key={p.id} value={p.id}>{(p.title as Record<string, string>).en}</option>)}</select></label>
          <label className="block text-sm font-semibold">Reference (UPI ref / receipt no.)<input name="reference" maxLength={120} className="field mt-1" /></label>
          <label className="flex items-center gap-2"><input type="checkbox" name="anonymous" defaultChecked className="h-5 w-5" />Anonymous (do not store donor details)</label>
          <label className="block text-sm font-semibold">Donor name (optional, private)<input name="donor_name" maxLength={120} className="field mt-1" /></label>
          <label className="block text-sm font-semibold">Donor contact (optional, private)<input name="donor_contact" maxLength={120} className="field mt-1" /></label>
        </SimpleForm>
      )}
      <p className="mt-6 font-semibold">Total of listed records: {inr(total)}</p>
      <div className="card overflow-x-auto">
        <table className="admin-table w-full min-w-[640px] border-collapse text-sm">
          <thead><tr><th scope="col">Date</th><th scope="col">Amount</th><th scope="col">Method</th><th scope="col">Reference</th><th scope="col">Donor</th></tr></thead>
          <tbody>{rows?.length ? rows.map((r) => <tr key={r.id}><td>{r.received_on}</td><td>{inr(Number(r.amount_paise))}</td><td>{r.method}</td><td>{r.reference ?? "—"}</td><td>{r.anonymous ? "Anonymous" : r.donor_name ?? "—"}</td></tr>) : <tr><td colSpan={5} className="text-ink-muted">No donations recorded.</td></tr>}</tbody>
        </table>
      </div>

      <h2 className="mt-10 font-display text-3xl text-heading">Payment details for the website</h2>
      <p className="text-sm text-ink-muted">Four-eyes rule: one administrator submits, a different administrator verifies. Only a verified, active entry is shown on the Donate page.</p>
      <ul className="grid gap-2">
        {pay?.map((p) => (
          <li key={p.id} className="card p-3 text-sm">
            {p.account_name} · <span className="font-mono">{p.upi_id}</span> · {p.is_active ? "Active (verified)" : "Pending verification"}
            {writable && !p.verified_by && p.submitted_by !== ctx.userId && (
              <form action={verifyPaymentDetails} className="inline ms-3"><input type="hidden" name="id" value={p.id} /><button className="underline" type="submit">I have checked these with the committee — verify</button></form>
            )}
          </li>
        ))}
      </ul>
      {writable && (
        <SimpleForm action={submitPaymentDetails} submit="Submit for verification">
          <label className="block text-sm font-semibold">Account name<input name="account_name" required className="field mt-1" /></label>
          <label className="block text-sm font-semibold">UPI ID<input name="upi_id" required className="field mt-1" /></label>
          <label className="block text-sm font-semibold">Bank details (optional)<textarea name="bank_details" maxLength={500} className="field mt-1" /></label>
        </SimpleForm>
      )}
    </div>
  );
}
