import Link from "next/link";
import { requirePage } from "@/lib/admin/context";
import { can, DESIGNATION_LABELS } from "@/lib/permissions";
import { ActionButton } from "../forms";
import { markAllRead, saveSecuritySettings } from "./actions";
import { SecurityForm } from "./PersonalForms";
import { fmtDate, PageHeader } from "../ui";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const ctx = await requirePage("/admin/settings");
  const canViewNotifications = can(ctx.id, "notifications", "view");
  const [{ data: notes }, settings] = await Promise.all([
    canViewNotifications
      ? ctx.db.from("notifications").select("id, title, link, read_at, created_at").eq("user_id", ctx.id.userId).order("created_at", { ascending: false }).limit(30)
      : Promise.resolve({ data: null }),
    can(ctx.id, "security", "view") ? ctx.db.from("mosque_settings").select("donations_enabled, publish_financial_summary, ramadan_mode").eq("id", 1).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const list = (notes ?? []) as { id: number; title: string; link: string | null; read_at: string | null; created_at: string }[];
  return (
    <>
      <PageHeader title={can(ctx.id, "security", "view") ? "Security & Settings" : "My account & settings"} />
      <section aria-labelledby="acc-h" className="card p-5">
        <h2 id="acc-h" className="m-0 font-display text-2xl text-heading">My account</h2>
        <dl className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[10rem_1fr]">
          <dt className="text-ink-muted">Name</dt><dd className="m-0">{ctx.id.fullName}</dd>
          <dt className="text-ink-muted">Username</dt><dd className="m-0">{ctx.id.username}</dd>
          <dt className="text-ink-muted">Designation</dt><dd className="m-0">{ctx.id.designation ? DESIGNATION_LABELS[ctx.id.designation] : "—"}</dd>
          <dt className="text-ink-muted">Two-step verification</dt><dd className="m-0">{ctx.id.mfaRequired ? `Required · this session: ${ctx.id.aal === "aal2" ? "verified" : "not verified"}` : "Not required for this account"}</dd>
        </dl>
        <p className="m-0 mt-4"><Link href="/admin/login/change-password" className="btn btn-outline btn-sm">Change my password</Link></p>
      </section>

      {canViewNotifications && <section aria-labelledby="np-h" className="mt-8">
        <h2 id="np-h" className="m-0 font-display text-2xl text-heading">Notifications</h2>
        <div className="card mt-4 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="m-0 text-base font-semibold">Recent notifications</h3>
            {can(ctx.id, "notifications", "edit") && list.some((n) => !n.read_at) && <ActionButton action={markAllRead} fields={{}} label="Mark all as read" />}
          </div>
          {list.length ? (
            <ul className="m-0 mt-2 grid list-none gap-1 p-0 text-sm">
              {list.map((n) => <li key={n.id} className={n.read_at ? "text-ink-muted" : "font-semibold"}>{fmtDate(n.created_at)} · {n.link ? <Link href={n.link} className="underline">{n.title}</Link> : n.title}</li>)}
            </ul>
          ) : <p className="m-0 mt-2 text-sm text-ink-muted">No notifications.</p>}
        </div>
      </section>}

      {settings.data && (
        <section aria-labelledby="sec-h" className="mt-8">
          <h2 id="sec-h" className="m-0 font-display text-2xl text-heading">Security (Super Admin)</h2>
          <SecurityForm action={saveSecuritySettings} row={settings.data as Record<string, unknown>} />
          <div className="card mt-4 p-5 text-sm">
            <h3 className="m-0 text-base font-semibold">Security checklist</h3>
            <ul className="m-0 mt-2 grid gap-1 ps-5">
              <li>There is <strong>no public registration</strong>. Admin accounts are only created here, by the Super Admin. <code>/admin/setup</code> stops working as soon as the first account exists.</li>
              <li>Tick “Require two-step verification” for the Super Admin and Treasurer accounts (Users &amp; Roles). They enrol an authenticator app at their next sign-in.</li>
              <li>Keep <code>DATABASE_URL</code> and <code>ADMIN_SETUP_TOKEN</code> only in the Vercel server environment. Never put them in a <code>NEXT_PUBLIC_</code> variable, a file in the repository or a chat.</li>
              <li>Neon keeps a short restore history on the free plan; export the ledgers (Reports → Export) regularly as an extra copy (see docs/SETUP.md).</li>
            </ul>
          </div>
        </section>
      )}
    </>
  );
}
