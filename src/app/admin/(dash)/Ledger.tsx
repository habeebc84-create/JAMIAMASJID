import type { AdminContext } from "@/lib/admin/context";
import { can } from "@/lib/permissions";
import { ActionButton } from "./forms";
import { FixRecord } from "./FinanceForms";
import { verifyRecord } from "./finance-actions";
import { recordState, type Period } from "./finance-shared";
import { Empty, fmtDate, inr, LoadError, StatCard, StatusBadge } from "./ui";

type Row = Record<string, string | number | null>;
const METHOD: Record<string, string> = { upi: "UPI", cash: "Cash", bank_transfer: "Bank", other: "Other" };

/** Donation or expense ledger for a period. Totals come from finance_totals (verified, current records only). */
export async function Ledger({ ctx, kind, p }: { ctx: AdminContext; kind: "donations" | "expenses"; p: Period }) {
  const dateCol = kind === "donations" ? "received_on" : "spent_on";
  let q = ctx.db.from(kind).select("*").gte(dateCol, p.from).lte(dateCol, p.to);
  if (p.method) q = q.eq("method", p.method);
  if (p.state === "voided") q = q.not("voided_at", "is", null);
  if (p.state === "corrected") q = q.not("superseded_by", "is", null);
  if (p.state === "verified") q = q.not("verified_by", "is", null).is("superseded_by", null).is("voided_at", null);
  if (p.state === "pending") q = q.is("verified_by", null).is("superseded_by", null).is("voided_at", null);
  const [{ data, error }, totals, staff] = await Promise.all([
    q.order(dateCol, { ascending: false }).order("created_at", { ascending: false }).limit(500),
    ctx.db.rpc("finance_totals", { p_from: p.from, p_to: p.to }),
    ctx.db.rpc("staff_directory"),
  ]);
  const rows = (data ?? []) as Row[];
  const t = (Array.isArray(totals.data) ? totals.data[0] : totals.data) as Record<string, number> | null;
  const who = (id: unknown) => ((staff.data ?? []) as { id: string; full_name: string }[]).find((s) => s.id === id)?.full_name ?? "—";
  const receipts = rows.map((r) => r.receipt_path).filter((x): x is string => typeof x === "string");
  const signed = receipts.length ? await ctx.db.storage.from("finance").createSignedUrls(receipts, 300) : { data: [] };
  const receiptUrl = (path: unknown) => (signed.data ?? []).find((s: { path: string | null }) => s.path === path)?.signedUrl ?? undefined;
  const canVerify = can(ctx.id, kind, "approve");
  const canFix = can(ctx.id, kind, "edit");
  const total = kind === "donations" ? t?.verified_donations_paise : t?.verified_expenses_paise;
  const pending = kind === "donations" ? t?.unverified_donations : t?.unverified_expenses;

  return (
    <>
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <StatCard label={`Verified ${kind} · ${p.label}`} value={t ? inr(total) : "—"} hint="Verified, current entries only" />
        <StatCard label="Awaiting verification" value={t ? String(pending ?? 0) : "—"} hint="Not counted in totals yet" />
        <StatCard label="Entries shown" value={String(rows.length)} />
      </div>
      <div className="card overflow-x-auto">
        {error ? <LoadError /> : rows.length ? (
          <table className="admin-table w-full min-w-[860px] border-collapse text-sm">
            <caption className="sr-only">{kind === "donations" ? "Donation history" : "Expense records"} for {p.label}</caption>
            <thead>
              <tr>
                <th scope="col">Date</th><th scope="col" className="text-end">Amount</th><th scope="col">Method</th>
                {kind === "donations" ? <><th scope="col">Reference</th><th scope="col">Donor</th></> : <><th scope="col">Category</th><th scope="col">Description</th></>}
                <th scope="col">State</th><th scope="col">Recorded / verified by</th><th scope="col">Receipt</th><th scope="col"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const st = recordState(r);
                const current = st === "pending" || st === "verified";
                return (
                  <tr key={String(r.id)} className={current ? undefined : "opacity-70"}>
                    <td>{fmtDate(r[dateCol], false)}</td>
                    <td className="text-end font-semibold tabular-nums">{inr(r.amount_paise)}</td>
                    <td>{METHOD[String(r.method)] ?? "—"}</td>
                    {kind === "donations"
                      ? <><td className="max-w-[10rem] truncate">{r.reference ?? "—"}</td><td>{r.anonymous ? <span className="text-ink-muted">Anonymous</span> : r.donor_name ?? "—"}</td></>
                      : <><td>{r.category}</td><td className="max-w-[16rem]">{r.description}</td></>}
                    <td><StatusBadge status={st} />{r.correction_of && <span className="mt-1 block text-xs text-ink-muted">Correction: {String(r.correction_reason ?? "")}</span>}{r.void_reason && <span className="mt-1 block text-xs text-ink-muted">Void: {String(r.void_reason)}</span>}</td>
                    <td className="text-xs">{who(r.recorded_by)}<br />{r.verified_by ? `✓ ${who(r.verified_by)}` : ""}</td>
                    <td>{receiptUrl(r.receipt_path) ? <a href={receiptUrl(r.receipt_path)} target="_blank" rel="noopener noreferrer" className="underline">View</a> : "—"}</td>
                    <td className="space-y-2">
                      {current && st === "pending" && canVerify && r.recorded_by !== ctx.id.userId && <ActionButton action={verifyRecord} fields={{ kind, id: String(r.id) }} label="Verify" tone="primary" confirm="Confirm you have checked this against the bank statement / cash register?" />}
                      {current && st === "pending" && r.recorded_by === ctx.id.userId && <span className="block text-xs text-ink-muted">Another person must verify</span>}
                      {current && canFix && <FixRecord kind={kind} row={r} />}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : <div className="p-4"><Empty>No {kind} recorded for {p.label}{p.method || p.state ? " with these filters" : ""}. Totals stay at ₹0 until real, verified entries exist.</Empty></div>}
      </div>
    </>
  );
}
