import Link from "next/link";
import { requirePage } from "@/lib/admin/context";
import { uuidSchema } from "@/lib/admin/modules";
import { DESIGNATION_LABELS, isDesignation, type Designation } from "@/lib/permissions";
import { ActionButton } from "../forms";
import { revokeSessions, setAccountStatus } from "./actions";
import { CreateUserForm, ProfileForm, ResetPasswordForm } from "./UserForms";
import { Empty, fmtDate, LoadError, Notice, PageHeader, StatusBadge } from "../ui";

export const metadata = { title: "User Management" };

type Profile = { id: string; username: string; full_name: string; status: string; mfa_required: boolean; must_change_password: boolean; last_login_at: string | null; created_at: string };

/** Super Admin only (route guard + every action + database functions). */
export default async function UsersPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requirePage("/admin/users");
  const sp = await searchParams;
  const [{ data, error }, { data: roles }] = await Promise.all([
    ctx.db.from("profiles").select("id, username, full_name, status, mfa_required, must_change_password, last_login_at, created_at").order("created_at", { ascending: true }),
    ctx.db.from("user_roles").select("user_id, role_key"),
  ]);
  const users = (data ?? []) as Profile[];
  const roleOf = (id: string): Designation | null => {
    const r = (roles ?? []).find((x: { user_id: string }) => x.user_id === id) as { role_key?: string } | undefined;
    return isDesignation(r?.role_key) ? r!.role_key as Designation : null;
  };
  const selected = sp.user && uuidSchema.safeParse(sp.user).success ? users.find((u) => u.id === sp.user) : undefined;

  if (sp.new === "1") {
    return (
      <>
        <PageHeader title="Create administrator" intro="There is no public sign-up. Every account is created here by the Super Admin."><Link href="/admin/users" className="btn btn-outline btn-sm">Back to users</Link></PageHeader>
        <CreateUserForm />
      </>
    );
  }

  if (selected) {
    const d = roleOf(selected.id);
    const { data: activity } = await ctx.db.from("audit_logs").select("id, action, table_name, record_id, created_at").eq("actor", selected.id).order("created_at", { ascending: false }).limit(25);
    const self = selected.id === ctx.id.userId;
    return (
      <>
        <PageHeader title={selected.full_name} intro={<>@{selected.username} · {d ? DESIGNATION_LABELS[d] : "No designation"} · <StatusBadge status={selected.status} />{selected.must_change_password && <> · <span className="badge badge-warn">must change password</span></>}</>}>
          <Link href="/admin/users" className="btn btn-outline btn-sm">All users</Link>
          {!self && <Link href={`/admin/permissions?user=${selected.id}`} className="btn btn-primary btn-sm">Edit permissions</Link>}
        </PageHeader>
        {self && <Notice tone="warn">This is your own account. You cannot suspend yourself or change your own designation or permissions.</Notice>}
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <ProfileForm id={selected.id} fullName={selected.full_name} mfa={selected.mfa_required} />
          {!self && (
            <div className="card grid content-start gap-3 p-4">
              <h2 className="m-0 text-base font-semibold">Access</h2>
              <div className="flex flex-wrap gap-2">
                {selected.status === "active"
                  ? <ActionButton action={setAccountStatus} fields={{ id: selected.id, status: "suspended" }} label="Suspend account" tone="danger" confirm="Suspend this account and sign it out everywhere?" />
                  : <ActionButton action={setAccountStatus} fields={{ id: selected.id, status: "active" }} label="Reactivate account" tone="primary" />}
                <ActionButton action={revokeSessions} fields={{ id: selected.id }} label="Revoke active sessions" confirm="Sign this user out on every device?" />
              </div>
              <p className="m-0 text-xs text-ink-muted">Last sign-in: {fmtDate(selected.last_login_at)} · Created: {fmtDate(selected.created_at)}</p>
            </div>
          )}
          {!self && <ResetPasswordForm id={selected.id} username={selected.username} />}
          <div className="card p-4">
            <h2 className="m-0 text-base font-semibold">Recent activity</h2>
            {(activity ?? []).length ? (
              <ul className="m-0 mt-2 grid list-none gap-1 p-0 text-sm">
                {(activity as { id: number; action: string; table_name: string; created_at: string }[]).map((a) => <li key={a.id}>{fmtDate(a.created_at)} · <strong>{a.action}</strong> · {a.table_name}</li>)}
              </ul>
            ) : <p className="m-0 mt-2 text-sm text-ink-muted">No activity recorded.</p>}
            <p className="m-0 mt-2"><Link className="text-sm underline" href={`/admin/audit-logs?actor=${selected.id}`}>Full audit log for this user</Link></p>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader title="User Management" intro="Create administrators, edit their details, suspend accounts, reset passwords and revoke sessions.">
        <Link href="/admin/users?new=1" className="btn btn-primary btn-sm">Create administrator</Link>
      </PageHeader>
      {sp.created && <div className="mb-4"><Notice>Account “{sp.created}” created. They must change the temporary password at first sign-in.</Notice></div>}
      <div className="card overflow-x-auto">
        {error ? <LoadError /> : users.length ? (
          <table className="admin-table w-full min-w-[720px] border-collapse text-sm">
            <caption className="sr-only">Administrators</caption>
            <thead><tr><th scope="col">Name</th><th scope="col">Username</th><th scope="col">Designation</th><th scope="col">Status</th><th scope="col">2-step</th><th scope="col">Last sign-in</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {users.map((u) => {
                const d = roleOf(u.id);
                return (
                  <tr key={u.id}>
                    <td className="font-semibold">{u.full_name}</td><td>{u.username}</td><td>{d ? DESIGNATION_LABELS[d] : "—"}</td>
                    <td><StatusBadge status={u.status} />{u.must_change_password && <span className="badge badge-warn ms-1">temp password</span>}</td>
                    <td>{u.mfa_required ? "Required" : "—"}</td><td>{fmtDate(u.last_login_at)}</td>
                    <td><Link href={`/admin/users?user=${u.id}`} className="btn btn-outline btn-sm">Manage</Link></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : <div className="p-4"><Empty>No administrators yet.</Empty></div>}
      </div>
    </>
  );
}
