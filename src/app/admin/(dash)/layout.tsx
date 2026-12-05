import { redirect } from "next/navigation";
import { getAdmin } from "@/lib/admin/context";
import { accountGate, can, DESIGNATION_LABELS, visibleRoutes } from "@/lib/permissions";
import { NotConfigured } from "../NotConfigured";
import { signOut } from "../login/actions";
import { AdminShell } from "./AdminShell";

export const dynamic = "force-dynamic";

/**
 * Dashboard shell. It gates the ACCOUNT (signed in, active, password changed, MFA,
 * session not revoked). Every page then checks its own route permission with
 * requirePage(), and every server action / export route checks its exact
 * permission again — the layout is never the only check.
 */
export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const ctx = await getAdmin();
  if (ctx === "not-configured") return <NotConfigured />;
  if (ctx === "signed-out" || ctx === "no-profile") redirect("/admin/login");
  const gate = accountGate(ctx.id);
  if (gate === "change-password") redirect("/admin/login/change-password");
  if (gate === "mfa") redirect("/admin/login/mfa");
  if (gate !== "ok") redirect(`/admin/login?reason=${gate}`);

  const canViewNotifications = can(ctx.id, "notifications", "view");
  const { data: notes } = canViewNotifications
    ? await ctx.db.from("notifications").select("id, title, link, created_at").eq("user_id", ctx.id.userId).is("read_at", null)
        .order("created_at", { ascending: false }).limit(6)
    : { data: null };

  return (
    <AdminShell
      nav={visibleRoutes(ctx.id).map(({ path, label, group }) => ({ path, label, group }))}
      user={{ fullName: ctx.id.fullName, username: ctx.id.username, designation: ctx.id.designation ? DESIGNATION_LABELS[ctx.id.designation] : "—" }}
      unread={canViewNotifications ? ctx.unread : null}
      notes={(notes ?? []) as { id: number; title: string; link: string | null; created_at: string }[]}
      fixture={ctx.mode === "fixture"}
      signOut={signOut}
    >
      {children}
    </AdminShell>
  );
}
