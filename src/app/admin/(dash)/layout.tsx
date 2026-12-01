import Link from "next/link";
import { redirect } from "next/navigation";
import { getAdminContext } from "@/lib/admin/context";
import { canRead, ROLE_LABELS } from "@/lib/rbac";
import { NotConfigured } from "../NotConfigured";
import { signOut } from "../login/actions";
import { ADMIN_NAV } from "./nav";
import { ThemeToggle } from "@/components/client/ThemeToggle";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const ctx = await getAdminContext();
  if (ctx === "not-configured") return <NotConfigured />;
  if (ctx === "signed-out") redirect("/admin/login");
  if (ctx === "no-role")
    return (
      <main className="container-x max-w-xl py-16">
        <h1 className="font-display text-4xl text-heading">No role assigned</h1>
        <p className="text-ink-muted">Your account exists but has no admin role yet. Ask the super administrator to assign one.</p>
        <form action={signOut}><button className="btn btn-outline btn-sm" type="submit">Sign out</button></form>
      </main>
    );

  const nav = ADMIN_NAV.filter((n) => canRead(ctx.roles, n.key));
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[250px_1fr]">
      <a href="#admin-main" className="skip-link">Skip to content</a>
      <aside className="border-e border-line bg-surface p-4">
        <p className="eyebrow m-0">Jamia Masjid</p>
        <p className="m-0 font-display text-2xl text-heading">Admin</p>
        <p className="m-0 mt-1 break-all text-xs text-ink-muted">{ctx.email}</p>
        <p className="m-0 text-xs text-ink-muted">{ctx.roles.map((r) => ROLE_LABELS[r]).join(", ")}</p>
        <nav aria-label="Admin" className="mt-4">
          <ul className="grid gap-1 max-lg:grid-cols-2">
            {nav.map((n) => (
              <li key={n.key}><Link href={n.href} className="block rounded-lg px-3 py-2 text-sm hover:bg-bg-soft">{n.label}</Link></li>
            ))}
          </ul>
        </nav>
        <div className="mt-4 flex items-center gap-2">
          <ThemeToggle labels={{ day: "Day", night: "Night", switchToDay: "Switch to Day theme", switchToNight: "Switch to Night theme", label: "Theme" }} />
          <form action={signOut}><button className="btn btn-outline btn-sm" type="submit">Sign out</button></form>
        </div>
      </aside>
      <main id="admin-main" className="min-w-0 p-5 lg:p-8">{children}</main>
    </div>
  );
}
