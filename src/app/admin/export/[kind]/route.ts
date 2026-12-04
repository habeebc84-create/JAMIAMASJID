import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdmin } from "@/lib/admin/context";
import { auditFilters } from "@/lib/admin/audit-filters";
import { can, type Module } from "@/lib/permissions";
import { toCsv } from "@/lib/csv";

/**
 * Admin exports. Each kind checks its own Export permission on the server (and RLS
 * filters the query again). Every export is written to the audit log.
 * Donor names/contacts are NEVER exported — only the anonymous flag.
 * "report-print" returns a print-ready HTML page: use the browser's Print → Save as PDF.
 * (No server-side PDF library is bundled, to avoid an extra dependency.)
 */
type Spec = { module: Module; table: string; columns: string[]; date?: string; order: string };
const CSV: Record<string, Spec> = {
  donations: { module: "donations", table: "donations", date: "received_on", order: "received_on",
    columns: ["id", "received_on", "amount_paise", "method", "reference", "anonymous", "purpose_id", "verified_at", "correction_of", "correction_reason", "superseded_by", "voided_at", "void_reason", "created_at"] },
  expenses: { module: "expenses", table: "expenses", date: "spent_on", order: "spent_on",
    columns: ["id", "spent_on", "category", "description", "amount_paise", "method", "verified_at", "correction_of", "correction_reason", "superseded_by", "voided_at", "void_reason", "created_at"] },
  "audit-logs": { module: "audit_logs", table: "audit_logs", order: "created_at", columns: ["id", "created_at", "actor", "action", "table_name", "record_id", "changes"] },
  prayers: { module: "prayers", table: "prayer_schedules", order: "valid_from", columns: ["label", "valid_from", "valid_to", "is_ramadan", "status", "times", "approved_at"] },
};

const date = z.iso.date();
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const rupees = (p: unknown) => `₹${(Number(p ?? 0) / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const noStore = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

function period(url: URL): { from: string; to: string } {
  const y = /^\d{4}$/.test(url.searchParams.get("year") ?? "") ? Number(url.searchParams.get("year")) : null;
  const m = /^(0?[1-9]|1[0-2])$/.test(url.searchParams.get("month") ?? "") ? Number(url.searchParams.get("month")) : null;
  const f = date.safeParse(url.searchParams.get("from"));
  const t = date.safeParse(url.searchParams.get("to"));
  if (f.success && t.success) return { from: f.data, to: t.data };
  if (y && m) return { from: `${y}-${String(m).padStart(2, "0")}-01`, to: new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10) };
  if (y) return { from: `${y}-01-01`, to: `${y}-12-31` };
  return { from: "2000-01-01", to: "2100-12-31" };
}

export async function GET(req: Request, ctx: RouteContext<"/admin/export/[kind]">) {
  const { kind } = await ctx.params;
  const admin = await getAdmin();
  if (typeof admin === "string") return new NextResponse("Sign in required", { status: 401, headers: noStore });
  const url = new URL(req.url);
  const { from, to } = period(url);

  if (kind === "summary" || kind === "report-print") {
    if (!can(admin.id, "reports", "export")) return new NextResponse("Forbidden", { status: 403, headers: noStore });
    const id = z.uuid().safeParse(url.searchParams.get("id"));
    let rows: Record<string, unknown>[];
    if (id.success) {
      const { data, error } = await admin.db.from("financial_reports").select("*").eq("id", id.data).maybeSingle();
      if (error || !data) return new NextResponse("Report not found", { status: 404, headers: noStore });
      rows = [data as Record<string, unknown>];
    } else {
      const { data, error } = await admin.db.rpc("finance_totals", { p_from: from, p_to: to });
      if (error) return new NextResponse("Export failed", { status: 500, headers: noStore });
      const t = (Array.isArray(data) ? data[0] : data) as Record<string, unknown>;
      rows = [{ kind: "live summary", period_start: from, period_end: to, total_donations_paise: t?.verified_donations_paise ?? 0, total_expenses_paise: t?.verified_expenses_paise ?? 0, donation_count: t?.donation_count ?? 0, expense_count: t?.expense_count ?? 0, status: "not a saved report", breakdown: null }];
    }
    await admin.db.rpc("log_admin_event", { p_action: "EXPORT", p_table: "financial_reports", p_detail: { kind, from, to } });
    if (kind === "summary") {
      const cols = ["kind", "period_start", "period_end", "total_donations_paise", "total_expenses_paise", "donation_count", "expense_count", "status"];
      return new NextResponse(toCsv(cols, rows), { headers: { ...noStore, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="jamia-masjid-summary-${from}-to-${to}.csv"` } });
    }
    const r = rows[0];
    const bd = (r.breakdown ?? {}) as { donations_by_method?: Record<string, number>; expenses_by_category?: Record<string, number> };
    const list = (o: Record<string, number> | undefined) => Object.entries(o ?? {}).map(([k, v]) => `<tr><td>${esc(k.replace(/_/g, " "))}</td><td class="n">${rupees(v)}</td></tr>`).join("") || `<tr><td colspan="2">None</td></tr>`;
    const bal = Number(r.total_donations_paise ?? 0) - Number(r.total_expenses_paise ?? 0);
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Financial report ${esc(r.period_start)} to ${esc(r.period_end)} — Jamia Masjid Devapatla</title><meta name="robots" content="noindex">
<style>body{font:14px/1.5 system-ui,sans-serif;color:#10251F;max-width:720px;margin:32px auto;padding:0 16px}h1{font-size:22px;color:#093D32;margin:0}table{width:100%;border-collapse:collapse;margin:12px 0}td,th{border-bottom:1px solid #ddd;padding:6px 4px;text-align:left}.n{text-align:right;font-variant-numeric:tabular-nums}.muted{color:#555;font-size:12px}.hint{background:#F7F4EB;border:1px solid #C5A46D;padding:8px 12px;border-radius:8px}@media print{.hint{display:none}}</style></head><body>
<p class="hint">To save as PDF: press Ctrl + P (or ⌘ + P) and choose “Save as PDF”.</p>
<h1>Jamia Masjid, Devapatla — Financial report</h1>
<p class="muted">Period ${esc(r.period_start)} to ${esc(r.period_end)} · ${esc(r.kind)} · status: ${esc(r.status)} · generated ${esc(new Date().toISOString().slice(0, 16).replace("T", " "))} UTC by ${esc(admin.id.fullName)}</p>
<table><tr><th>Verified donations (${esc(r.donation_count)} entries)</th><td class="n">${rupees(r.total_donations_paise)}</td></tr><tr><th>Verified expenses (${esc(r.expense_count)} entries)</th><td class="n">${rupees(r.total_expenses_paise)}</td></tr><tr><th>Balance for the period</th><td class="n">${bal < 0 ? "−" : ""}${rupees(Math.abs(bal))}</td></tr></table>
${r.breakdown ? `<h2>Donations by method</h2><table>${list(bd.donations_by_method)}</table><h2>Expenses by category</h2><table>${list(bd.expenses_by_category)}</table>` : ""}
${r.notes ? `<p><strong>Notes:</strong> ${esc(r.notes)}</p>` : ""}
<p class="muted">Only verified, current entries are counted. Corrected and voided entries are excluded. No donor names or contacts are included.</p>
</body></html>`;
    return new NextResponse(html, { headers: { ...noStore, "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'" } });
  }

  const spec = CSV[kind];
  if (!spec) return new NextResponse("Not found", { status: 404, headers: noStore });
  if (!can(admin.id, spec.module, "export")) return new NextResponse("Forbidden", { status: 403, headers: noStore });
  let q = admin.db.from(spec.table).select(spec.columns.join(","));
  if (spec.date) q = q.gte(spec.date, from).lte(spec.date, to);
  if (kind === "audit-logs") {
    const filters = auditFilters((name) => url.searchParams.get(name));
    if (filters.actor) q = q.eq("actor", filters.actor);
    if (filters.action) q = q.eq("action", filters.action);
    if (filters.table) q = q.eq("table_name", filters.table);
  }
  const { data, error } = await q.order(spec.order, { ascending: false }).limit(10000);
  if (error) return new NextResponse("Export failed", { status: 500, headers: noStore });
  await admin.db.rpc("log_admin_event", { p_action: "EXPORT", p_table: spec.table, p_detail: { from, to } });
  return new NextResponse(toCsv(spec.columns, (data ?? []) as unknown as Record<string, unknown>[]), {
    headers: { ...noStore, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="jamia-masjid-${kind}-${new Date().toISOString().slice(0, 10)}.csv"` },
  });
}
