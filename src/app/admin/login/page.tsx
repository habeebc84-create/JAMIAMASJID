import { redirect } from "next/navigation";
import { getAdmin } from "@/lib/admin/context";
import { accountGate, can } from "@/lib/permissions";
import Link from "next/link";
import { isDbConfigured } from "@/lib/db/runner";
import { hasAnyAccount } from "@/lib/auth/setup";
import { fixturesEnabled } from "@/lib/admin/fixtures";
import { NotConfigured } from "../NotConfigured";
import { LoginForm } from "./LoginForm";
import { ThemeToggle } from "@/components/client/ThemeToggle";

export const metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

const REASONS: Record<string, string> = {
  suspended: "This account is suspended. Contact the Super Admin.",
  revoked: "Your session was ended by the Super Admin. Please sign in again.",
  "no-designation": "Your account has no designation yet. Ask the Super Admin.",
};

export default async function LoginPage({ searchParams }: PageProps<"/admin/login">) {
  const sp = await searchParams;
  const fixture = fixturesEnabled();
  if (!isDbConfigured() && !fixture) return <NotConfigured />;
  const ctx = await getAdmin();
  if (typeof ctx !== "string") {
    const gate = accountGate(ctx.id);
    if (gate === "change-password") redirect("/admin/login/change-password");
    if (gate === "mfa") redirect("/admin/login/mfa");
    if (gate === "ok") redirect(can(ctx.id, "overview", "view") ? "/admin" : "/admin/settings");
  }
  const ready = fixture || await hasAnyAccount().catch(() => null);
  const reason = typeof sp.reason === "string" && Object.hasOwn(REASONS, sp.reason) ? REASONS[sp.reason] : undefined;
  return (
    <main className="grid min-h-screen place-items-center px-4 py-12">
      <div className="w-full max-w-md">
        <div className="flex items-center justify-between">
          <p className="eyebrow m-0">Jamia Masjid · Devapatla</p>
          <ThemeToggle labels={{ day: "Day", night: "Night", switchToDay: "Switch to Day theme", switchToNight: "Switch to Night theme", label: "Theme" }} />
        </div>
        <h1 className="m-0 mt-2 font-display text-4xl text-heading">Administrator sign in</h1>
        <p className="text-sm text-ink-muted">For authorised masjid staff only. There is no public registration — the Super Admin creates every account.</p>
        {fixture && <p role="note" className="badge badge-warn mt-2">Fixture mode — sample accounts only, nothing is saved</p>}
        {reason && <p role="alert" className="mt-3 font-semibold text-red-700 night:text-red-300">{reason}</p>}
        {ready === null ? (
          <div className="card mt-6 p-6">
            <p role="alert">Admin sign-in is temporarily unavailable. The database connection could not be verified.</p>
            <a href="/admin/login" className="btn btn-outline">Try again</a>
          </div>
        ) : !ready ? (
          <div className="card mt-6 p-6">
            <h2 className="m-0 font-display text-2xl text-heading">Create the first Super Admin</h2>
            <p className="text-sm text-ink-muted">The site owner needs the private setup token to create the first account.</p>
            <Link href="/admin/setup" className="btn btn-primary w-full">Run first-time setup</Link>
          </div>
        ) : (
          <>
            {sp.setup === "done" && <p role="status" className="mt-3 font-semibold text-heading">Super Admin created. Sign in with username jmsuperadmin and the password you just chose.</p>}
            {sp.signed_out && <p role="status" className="mt-3 font-semibold text-heading">You have signed out.</p>}
            <LoginForm />
            <p className="mt-4 text-xs text-ink-muted">Forgot your password? Ask the Super Admin to set a new temporary password.</p>
          </>
        )}
        <Link href="/en" className="mt-4 inline-block text-sm underline">Back to the website</Link>
      </div>
    </main>
  );
}
