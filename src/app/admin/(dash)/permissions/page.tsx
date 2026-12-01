import Link from "next/link";
import { requirePage } from "@/lib/admin/context";
import { uuidSchema } from "@/lib/admin/modules";
import { ACTION_LABELS, DESIGNATION_LABELS, DESIGNATIONS, isDesignation, MODULE_ACTIONS, MODULE_LABELS, MODULES, SUPER_ADMIN_ONLY, templatePermissions, type Designation } from "@/lib/permissions";
import { DesignationForm, PermissionsForm } from "../users/UserForms";
import { Empty, LoadError, PageHeader } from "../ui";

export const metadata = { title: "Access Permissions" };

/** Super Admin only. Designations are templates; each account's individual permissions are edited here. */
export default async function PermissionsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requirePage("/admin/permissions");
  const sp = await searchParams;
  const [{ data: users, error }, { data: roles }, { data: perms }] = await Promise.all([
    ctx.db.from("profiles").select("id, username, full_name, status").order("full_name"),
    ctx.db.from("user_roles").select("user_id, role_key"),
    ctx.db.from("user_permissions").select("user_id, module, action"),
  ]);
  const list = (users ?? []) as { id: string; username: string; full_name: string; status: string }[];
  const roleOf = (id: string): Designation | null => {
    const r = ((roles ?? []) as { user_id: string; role_key: string }[]).find((x) => x.user_id === id);
    return isDesignation(r?.role_key) ? (r!.role_key as Designation) : null;
  };
  const keysOf = (id: string) => ((perms ?? []) as { user_id: string; module: string; action: string }[]).filter((p) => p.user_id === id).map((p) => `${p.module}:${p.action}`);
  const target = sp.user && uuidSchema.safeParse(sp.user).success ? list.find((u) => u.id === sp.user) : undefined;

  if (target) {
    const d = roleOf(target.id);
    const self = target.id === ctx.id.userId;
    return (
      <>
        <PageHeader title={`Permissions · ${target.full_name}`} intro="Tick exactly what this person may do. Changes apply on their next click — the server and database check every request.">
          <Link href="/admin/permissions" className="btn btn-outline btn-sm">All accounts</Link>
          <Link href={`/admin/users?user=${target.id}`} className="btn btn-outline btn-sm">Account</Link>
        </PageHeader>
        {self ? <Empty>You cannot change your own designation or permissions. Another Super Admin must do it.</Empty> : (
          <div className="grid gap-4">
            <DesignationForm id={target.id} designation={d ?? "editor"} />
            {d ? <PermissionsForm id={target.id} initial={keysOf(target.id)} designation={d} /> : <Empty>Assign a designation first.</Empty>}
          </div>
        )}
      </>
    );
  }

  const grantable = MODULES.filter((m) => !SUPER_ADMIN_ONLY.includes(m));
  return (
    <>
      <PageHeader title="Access Permissions" intro="Overview of who can do what. Select an account to edit its individual permissions. User Management, Access Permissions, Security and Audit Logs stay with Super Admins only." />
      <div className="card overflow-x-auto">
        {error ? <LoadError /> : list.length ? (
          <table className="admin-table w-full min-w-[900px] border-collapse text-xs">
            <caption className="sr-only">Permissions per account (number of allowed actions per module)</caption>
            <thead><tr><th scope="col">Account</th><th scope="col">Designation</th>{grantable.map((m) => <th key={m} scope="col" className="text-center">{MODULE_LABELS[m]}</th>)}<th scope="col"><span className="sr-only">Edit</span></th></tr></thead>
            <tbody>
              {list.map((u) => {
                const d = roleOf(u.id);
                const keys = keysOf(u.id);
                return (
                  <tr key={u.id}>
                    <th scope="row" className="text-start">{u.full_name}<span className="block font-normal text-ink-muted">{u.username}</span></th>
                    <td>{d ? DESIGNATION_LABELS[d] : "—"}</td>
                    {grantable.map((m) => {
                      const n = d === "super_admin" ? MODULE_ACTIONS[m].length : keys.filter((k) => k.startsWith(`${m}:`)).length;
                      return <td key={m} className="text-center" aria-label={`${n} of ${MODULE_ACTIONS[m].length}`}>{n ? `${n}/${MODULE_ACTIONS[m].length}` : "—"}</td>;
                    })}
                    <td><Link href={`/admin/permissions?user=${u.id}`} className="btn btn-outline btn-sm">Edit</Link></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : <div className="p-4"><Empty>No accounts yet.</Empty></div>}
      </div>

      <section aria-labelledby="tpl-h" className="mt-8">
        <h2 id="tpl-h" className="m-0 font-display text-2xl text-heading">Designation templates (defaults)</h2>
        <p className="m-0 mt-1 text-sm text-ink-muted">Applied when an account is created or its designation changes; you can then adjust each person individually.</p>
        <div className="card mt-3 overflow-x-auto">
          <table className="admin-table w-full min-w-[640px] border-collapse text-sm">
            <caption className="sr-only">Default access matrix</caption>
            <thead><tr><th scope="col">Module</th>{DESIGNATIONS.map((d) => <th key={d} scope="col" className="text-center">{DESIGNATION_LABELS[d]}</th>)}</tr></thead>
            <tbody>
              {MODULES.map((m) => (
                <tr key={m}>
                  <th scope="row" className="text-start">{MODULE_LABELS[m]}</th>
                  {DESIGNATIONS.map((d) => {
                    const acts = d === "super_admin" ? MODULE_ACTIONS[m] : MODULE_ACTIONS[m].filter((a) => templatePermissions(d).includes(`${m}:${a}`));
                    return <td key={d} className="text-center">{acts.length ? (acts.length === MODULE_ACTIONS[m].length ? "Yes" : acts.map((a) => ACTION_LABELS[a]).join(", ")) : "No"}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
