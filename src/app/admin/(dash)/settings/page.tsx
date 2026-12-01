import Link from "next/link";
import { requirePage } from "@/lib/admin/context";
import { can, DESIGNATION_LABELS } from "@/lib/permissions";
import { ActionButton } from "../forms";
import { markAllRead, saveNotificationPrefs, saveSecuritySettings } from "./actions";
import { PrefsForm, SecurityForm } from "./PersonalForms";
import { fmtDate, PageHeader } from "../ui";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const ctx = await requirePage("/admin/settings");
  const [{ data: prefs }, { data: notes }, settings] = await Promise.all([
    ctx.db.from("notification_preferences").select("*").eq("user_id", ctx.id.userId).maybeSingle(),
    ctx.db.from("notifications").select("id, title, link, read_at, created_at").eq("user_id", ctx.id.userId).order("created_at", { ascending: false }).limit(30),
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

      <section aria-labelledby="np-h" className="mt-8">
        <h2 id="np-h" className="m-0 font-display text-2xl text-heading">Notifications</h2>
        <PrefsForm action={saveNotificationPrefs} prefs={(prefs ?? {}) as Record<string, unknown>} />
        <div className="card mt-4 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="m-0 text-base font-semibold">Recent notifications</h3>
            {list.some((n) => !n.read_at) && <ActionButton action={markAllRead} fields={{}} label="Mark all as read" />}
          </div>
          {list.length ? (
            <ul className="m-0 mt-2 grid list-none gap-1 p-0 text-sm">
              {list.map((n) => <li key={n.id} className={n.read_at ? "text-ink-muted" : "font-semibold"}>{fmtDate(n.created_at)} · {n.link ? <Link href={n.link} className="underline">{n.title}</Link> : n.title}</li>)}
            </ul>
          ) : <p className="m-0 mt-2 text-sm text-ink-muted">No notifications.</p>}
        </div>
      </section>

      {settings.data && (
        <section aria-labelledby="sec-h" className="mt-8">
          <h2 id="sec-h" className="m-0 font-display text-2xl text-heading">Security (Super Admin)</h2>
          <SecurityForm action={saveSecuritySettings} row={settings.data as Record<string, unknown>} />
          <div className="card mt-4 p-5 text-sm">
            <h3 className="m-0 text-base font-semibold">Checklist for the Supabase project (do these in the Supabase dashboard)</h3>
            <ul className="m-0 mt-2 grid gap-1 ps-5">
              <li>Authentication → Sign In / Providers → <strong>turn OFF “Allow new users to sign up”</strong>. Admin accounts are only created here, by the Super Admin.</li>
              <li>Authentication → Multi-Factor → enable <strong>TOTP</strong>, then tick “Require two-step verification” for the Super Admin and Treasurer accounts.</li>
              <li>Never put the service-role key in a <code>NEXT_PUBLIC_</code> variable. It belongs only in the server environment.</li>
              <li>Database → Backups: check daily backups are on (see docs/SETUP.md for restore steps).</li>
            </ul>
          </div>
        </section>
      )}
    </>
  );
}
