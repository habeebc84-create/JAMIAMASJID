import Link from "next/link";

export const inr = (paise: number | string | null | undefined) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(Number(paise ?? 0) / 100);

export function fmtDate(v: unknown, withTime = true): string {
  if (typeof v !== "string" || !v) return "—";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return v;
  return new Intl.DateTimeFormat("en-IN", withTime ? { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" } : { dateStyle: "medium", timeZone: "Asia/Kolkata" }).format(d);
}

export function display(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (typeof v === "object") return (v as Record<string, string>).en ?? "—";
  const s = String(v);
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) return fmtDate(s);
  return s.length > 80 ? `${s.slice(0, 80)}…` : s;
}

export function PageHeader({ title, intro, children }: { title: string; intro?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-3xl">
        <h1 className="m-0 font-display text-4xl text-heading">{title}</h1>
        {intro && <p className="m-0 mt-2 text-ink-muted">{intro}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="m-0 rounded-xl border border-dashed border-line-strong p-6 text-center text-ink-muted">{children}</p>;
}

export function LoadError() {
  return <p role="alert" className="card m-0 p-4 font-semibold text-red-700 night:text-red-300">Could not load these records. Nothing was changed. Try refreshing the page.</p>;
}

export function Notice({ tone = "ok", children }: { tone?: "ok" | "warn" | "bad"; children: React.ReactNode }) {
  return <p role={tone === "bad" ? "alert" : "status"} className={`badge badge-${tone} !rounded-xl !px-3 !py-2 text-sm`}>{children}</p>;
}

export function StatCard({ label, value, hint, href }: { label: string; value: React.ReactNode; hint?: string; href?: string }) {
  const body = (
    <>
      <p className="m-0 text-xs font-semibold uppercase tracking-wider text-ink-muted">{label}</p>
      <p className="m-0 mt-1 font-display text-3xl text-heading">{value}</p>
      {hint && <p className="m-0 mt-1 text-xs text-ink-muted">{hint}</p>}
    </>
  );
  return href ? <Link href={href} className="card block p-4 hover:border-line-strong">{body}</Link> : <div className="card p-4">{body}</div>;
}

export function StatusBadge({ status }: { status: unknown }) {
  const s = String(status ?? "");
  const tone = s === "published" || s === "active" || s === "granted" || s === "verified" ? "ok" : s === "suspended" || s === "voided" ? "bad" : "warn";
  return <span className={`badge badge-${tone}`}>{s.replace(/_/g, " ") || "—"}</span>;
}

/** Accessible bar chart (SVG + a visually hidden data table). */
export function MonthlyChart({ rows, caption }: { rows: { month: number; donations_paise: number; expenses_paise: number }[]; caption: string }) {
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const max = Math.max(1, ...rows.flatMap((r) => [Number(r.donations_paise), Number(r.expenses_paise)]));
  const h = 140;
  return (
    <figure className="card m-0 p-4">
      <figcaption className="text-sm font-semibold">{caption}</figcaption>
      <svg viewBox={`0 0 ${12 * 44} ${h + 24}`} className="mt-3 h-auto w-full" aria-hidden="true">
        {rows.map((r, i) => {
          const d = (Number(r.donations_paise) / max) * h;
          const e = (Number(r.expenses_paise) / max) * h;
          return (
            <g key={r.month} transform={`translate(${i * 44 + 6},0)`}>
              <rect x="0" y={h - d} width="14" height={d} fill="var(--brand)" rx="2" />
              <rect x="16" y={h - e} width="14" height={e} fill="var(--accent)" rx="2" />
              <text x="15" y={h + 16} textAnchor="middle" fontSize="11" fill="currentColor">{months[r.month - 1]}</text>
            </g>
          );
        })}
        <line x1="0" x2={12 * 44} y1={h} y2={h} stroke="var(--line-strong)" />
      </svg>
      <p className="m-0 mt-2 flex gap-4 text-xs text-ink-muted">
        <span><span aria-hidden="true" className="me-1 inline-block h-2 w-3 bg-brand align-middle" />Verified donations</span>
        <span><span aria-hidden="true" className="me-1 inline-block h-2 w-3 bg-accent align-middle" />Verified expenses</span>
      </p>
      <table className="sr-only">
        <caption>{caption}</caption>
        <thead><tr><th scope="col">Month</th><th scope="col">Donations</th><th scope="col">Expenses</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.month}><th scope="row">{months[r.month - 1]}</th><td>{inr(r.donations_paise)}</td><td>{inr(r.expenses_paise)}</td></tr>)}</tbody>
      </table>
    </figure>
  );
}
