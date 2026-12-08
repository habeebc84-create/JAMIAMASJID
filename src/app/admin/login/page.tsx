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
  const needsSetup = !fixture && (await hasAnyAccount().then((x) => !x, () => false));
  const reason = typeof sp.reason === "string" ? REASONS[sp.reason] : undefined;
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
        {needsSetup && <p role="note" className="mt-3 text-sm">No administrator exists yet. <Link href="/admin/setup" className="font-semibold underline">Run first-time setup</Link>.</p>}
        {sp.setup === "done" && <p role="status" className="mt-3 font-semibold text-heading">Super Admin created. Sign in with username jmsuperadmin and the password you just chose.</p>}
        {sp.signed_out && <p role="status" className="mt-3 font-semibold text-heading">You have signed out.</p>}
        <LoginForm />
        <p className="mt-4 text-xs text-ink-muted">Forgot your password? Ask the Super Admin to set a new temporary password. You will be asked to change it when you sign in.</p>
      </div>
    </main>
  );
}
