import Link from "next/link";
import { requirePage } from "@/lib/admin/context";
import { uuidSchema } from "@/lib/admin/modules";
import { can } from "@/lib/permissions";
import { Empty, fmtDate, LoadError, PageHeader } from "../ui";

export const metadata = { title: "Audit Logs" };

const ACTIONS = ["INSERT", "UPDATE", "DELETE", "LOGIN", "LOGIN_FAILED", "LOGOUT", "EXPORT", "PASSWORD_CHANGE", "PASSWORD_RESET", "MFA", "SUSPEND", "REACTIVATE", "SESSIONS_REVOKED", "PERMISSIONS_SET", "DESIGNATION_SET", "USER_CREATED", "VERIFY", "CORRECT", "VOID", "APPROVE", "PUBLISH"];
const PAGE = 50;

/** Super Admin only. The audit log is append-only: no one, including the Super Admin, can edit or delete it through the app or API. */
export default async function AuditPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requirePage("/admin/audit-logs");
  const sp = await searchParams;
  const page = Math.max(0, Math.min(1000, Number(sp.page) || 0));
  const action = ACTIONS.includes(sp.action ?? "") ? sp.action! : "";
  const actor = sp.actor && uuidSchema.safeParse(sp.actor).success ? sp.actor : "";
  const table = /^[a-z_]{2,60}$/.test(sp.table ?? "") ? sp.table! : "";
  let q = ctx.db.from("audit_logs").select("id, actor, action, table_name, record_id, changes, created_at");
  if (action) q = q.eq("action", action);
  if (actor) q = q.eq("actor", actor);
  if (table) q = q.eq("table_name", table);
  const [{ data, error }, staff] = await Promise.all([
    q.order("created_at", { ascending: false }).range(page * PAGE, page * PAGE + PAGE - 1),
    ctx.db.rpc("staff_directory"),
  ]);
  const rows = (data ?? []) as { id: number; actor: string | null; action: string; table_name: string; record_id: string | null; changes: unknown; created_at: string }[];
  const people = (staff.data ?? []) as { id: string; full_name: string; username: string }[];
  const who = (id: string | null) => (id ? people.find((p) => p.id === id)?.full_name ?? id.slice(0, 8) : "system / unknown");
  const qs = (extra: Record<string, string>) => "?" + new URLSearchParams({ ...(action && { action }), ...(actor && { actor }), ...(table && { table }), ...extra }).toString();
  return (
    <>
      <PageHeader title="Audit Logs" intro="Every sign-in, failed sign-in, change, approval, export and permission change. Append-only.">
        {can(ctx.id, "audit_logs", "export") && <a className="btn btn-outline btn-sm" href={`/admin/export/audit-logs${actor ? `?actor=${actor}` : ""}`}>Export CSV</a>}
      </PageHeader>
      <form method="get" className="card mb-4 flex flex-wrap items-end gap-3 p-4" role="search" aria-label="Filter audit log">
        <label className="text-sm font-semibold">Action<select name="action" defaultValue={action} className="field mt-1 !w-auto"><option value="">All</option>{ACTIONS.map((a) => <option key={a}>{a}</option>)}</select></label>
        <label className="text-sm font-semibold">Person<select name="actor" defaultValue={actor} className="field mt-1 !w-auto"><option value="">Everyone</option>{people.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}</select></label>
        <label className="text-sm font-semibold">Table<input name="table" defaultValue={table} pattern="[a-z_]{2,60}" className="field mt-1 !w-40" placeholder="e.g. donations" /></label>
        <button className="btn btn-outline btn-sm">Filter</button>
        {(action || actor || table) && <Link href="/admin/audit-logs" className="text-sm underline">Clear</Link>}
      </form>
      <div className="card overflow-x-auto">
        {error ? <LoadError /> : rows.length ? (
          <table className="admin-table w-full min-w-[760px] border-collapse text-sm">
            <caption className="sr-only">Audit log entries, newest first</caption>
            <thead><tr><th scope="col">When</th><th scope="col">Who</th><th scope="col">Action</th><th scope="col">Where</th><th scope="col">Record</th><th scope="col">Details</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="whitespace-nowrap">{fmtDate(r.created_at)}</td><td>{who(r.actor)}</td><td><strong>{r.action}</strong></td><td>{r.table_name}</td>
                  <td className="max-w-[8rem] truncate font-mono text-xs">{r.record_id ?? "—"}</td>
                  <td>{r.changes ? <details><summary className="cursor-pointer text-xs underline">View</summary><pre className="m-0 mt-1 max-h-48 max-w-md overflow-auto whitespace-pre-wrap text-xs">{JSON.stringify(r.changes, null, 2)}</pre></details> : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <div className="p-4"><Empty>No matching entries.</Empty></div>}
      </div>
      <nav aria-label="Pages" className="mt-4 flex gap-2">
        {page > 0 && <Link className="btn btn-outline btn-sm" href={qs({ page: String(page - 1) })}>Newer</Link>}
        {rows.length === PAGE && <Link className="btn btn-outline btn-sm" href={qs({ page: String(page + 1) })}>Older</Link>}
      </nav>
    </>
  );
}
