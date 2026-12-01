import "server-only";

export type Period = { from: string; to: string; year: number; label: string; month: string; method: string; state: string };

const istToday = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);

/** Month / year filters from the query string (?year=2026&month=12&method=upi&state=pending). */
export function periodFrom(sp: Record<string, string | string[] | undefined>): Period {
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const now = istToday();
  const y = /^\d{4}$/.test(one("year")) ? Number(one("year")) : Number(now.slice(0, 4));
  const m = /^(0?[1-9]|1[0-2])$/.test(one("month")) ? one("month").padStart(2, "0") : "";
  const from = m ? `${y}-${m}-01` : `${y}-01-01`;
  const to = m ? new Date(Date.UTC(y, Number(m), 0)).toISOString().slice(0, 10) : `${y}-12-31`;
  const method = ["upi", "cash", "bank_transfer", "other"].includes(one("method")) ? one("method") : "";
  const state = ["pending", "verified", "corrected", "voided"].includes(one("state")) ? one("state") : "";
  const label = m ? new Date(`${from}T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }) : String(y);
  return { from, to, year: y, label, month: m, method, state };
}

export function FilterBar({ p, path, withMethod = true, exportHref }: { p: Period; path: string; withMethod?: boolean; exportHref?: string }) {
  const years = Array.from({ length: 6 }, (_, i) => Number(istToday().slice(0, 4)) - i);
  return (
    <form method="get" action={path} className="card mb-4 flex flex-wrap items-end gap-3 p-4" role="search" aria-label="Filter records">
      <label className="text-sm font-semibold">Year<select name="year" defaultValue={String(p.year)} className="field mt-1 !w-auto">{years.map((y) => <option key={y}>{y}</option>)}</select></label>
      <label className="text-sm font-semibold">Month<select name="month" defaultValue={p.month} className="field mt-1 !w-auto"><option value="">Whole year</option>{Array.from({ length: 12 }, (_, i) => <option key={i} value={String(i + 1).padStart(2, "0")}>{new Date(Date.UTC(2026, i, 1)).toLocaleDateString("en-IN", { month: "long", timeZone: "UTC" })}</option>)}</select></label>
      {withMethod && <label className="text-sm font-semibold">Method<select name="method" defaultValue={p.method} className="field mt-1 !w-auto"><option value="">All</option><option value="upi">UPI</option><option value="cash">Cash</option><option value="bank_transfer">Bank transfer</option><option value="other">Other</option></select></label>}
      {withMethod && <label className="text-sm font-semibold">State<select name="state" defaultValue={p.state} className="field mt-1 !w-auto"><option value="">All</option><option value="pending">Awaiting verification</option><option value="verified">Verified</option><option value="corrected">Corrected</option><option value="voided">Voided</option></select></label>}
      <button className="btn btn-outline btn-sm">Apply</button>
      {exportHref && <a className="btn btn-outline btn-sm" href={exportHref}>Export CSV</a>}
    </form>
  );
}

export function recordState(r: Record<string, unknown>): "voided" | "corrected" | "verified" | "pending" {
  if (r.voided_at) return "voided";
  if (r.superseded_by) return "corrected";
  if (r.verified_by) return "verified";
  return "pending";
}
