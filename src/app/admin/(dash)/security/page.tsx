import { requireModule } from "@/lib/admin/context";
import { canWrite, ROLE_LABELS, ROLES } from "@/lib/rbac";
import { SimpleForm } from "../RecordForm";
import { grantRole, revokeRole } from "../actions";

export default async function SecurityAdmin() {
  const ctx = await requireModule("security", "read");
  const writable = canWrite(ctx.roles, "security");
  const [{ data: roles }, { data: logs }] = await Promise.all([
    ctx.supabase.from("user_roles").select("user_id, role_key, granted_at").order("granted_at", { ascending: false }),
    ctx.supabase.from("audit_logs").select("id, actor, action, table_name, record_id, created_at").order("created_at", { ascending: false }).limit(100),
  ]);
  const fmt = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
  return (
    <div className="max-w-5xl">
      <h1 className="m-0 font-display text-4xl text-heading">Security &amp; Roles</h1>
      <p className="text-ink-muted">Staff accounts are invited from the Supabase dashboard (Authentication → Users). New accounts have no role until one is granted here. Nobody can grant a role to themselves except through the first-admin SQL step in the README.</p>
      <div className="card mt-4 overflow-x-auto">
        <table className="admin-table w-full min-w-[560px] border-collapse text-sm">
          <thead><tr><th scope="col">User id</th><th scope="col">Role</th><th scope="col">Granted</th>{writable && <th scope="col"><span className="sr-only">Actions</span></th>}</tr></thead>
          <tbody>
            {roles?.map((r) => (
              <tr key={`${r.user_id}-${r.role_key}`}>
                <td className="font-mono text-xs">{r.user_id}</td><td>{ROLE_LABELS[r.role_key as keyof typeof ROLE_LABELS] ?? r.role_key}</td><td>{fmt.format(new Date(r.granted_at))}</td>
                {writable && <td><form action={revokeRole}><input type="hidden" name="user_id" value={r.user_id} /><input type="hidden" name="role_key" value={r.role_key} /><button className="underline text-red-700 night:text-red-300" type="submit">Revoke</button></form></td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {writable && (
        <SimpleForm action={grantRole} submit="Grant role">
          <label className="block text-sm font-semibold">User id (from Supabase Auth)<input name="user_id" required className="field mt-1 font-mono" /></label>
          <label className="block text-sm font-semibold">Role<select name="role_key" className="field mt-1">{ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}</select></label>
        </SimpleForm>
      )}
      <h2 className="mt-10 font-display text-3xl text-heading">Audit log (latest 100)</h2>
      <p className="text-sm"><a className="underline" href="/admin/export/audit" download>Export CSV</a></p>
      <div className="card overflow-x-auto">
        <table className="admin-table w-full min-w-[640px] border-collapse text-sm">
          <thead><tr><th scope="col">When</th><th scope="col">Actor</th><th scope="col">Action</th><th scope="col">Table</th><th scope="col">Record</th></tr></thead>
          <tbody>{logs?.length ? logs.map((l) => <tr key={l.id}><td>{fmt.format(new Date(l.created_at))}</td><td className="font-mono text-xs">{l.actor ?? "system"}</td><td>{l.action}</td><td>{l.table_name}</td><td className="font-mono text-xs">{l.record_id ?? "—"}</td></tr>) : <tr><td colSpan={5} className="text-ink-muted">No entries.</td></tr>}</tbody>
        </table>
      </div>
    </div>
  );
}
