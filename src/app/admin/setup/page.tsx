import Link from "next/link";
import { isDbConfigured } from "@/lib/db/runner";
import { hasAnyAccount, SETUP_USERNAME, setupTokenConfigured } from "@/lib/auth/setup";
import { NotConfigured } from "../NotConfigured";
import { SetupForm } from "./SetupForm";

export const metadata = { title: "First-time setup" };
export const dynamic = "force-dynamic";

/** One-time page that creates the first Super Admin. It stops working once any account exists. */
export default async function SetupPage() {
  if (!isDbConfigured()) return <NotConfigured />;
  let done: boolean | null = null;
  try {
    done = await hasAnyAccount();
  } catch (err) {
    console.error("[setup] database check failed:", (err as { code?: string }).code ?? (err as Error).message);
  }
  return (
    <main className="grid min-h-screen place-items-center px-4 py-12">
      <div className="w-full max-w-md">
        <p className="eyebrow m-0">Jamia Masjid · Devapatla</p>
        <h1 className="m-0 mt-2 font-display text-4xl text-heading">First-time setup</h1>
        {done === null ? (
          <p role="alert" className="font-semibold text-red-700 night:text-red-300">The database could not be reached. Check DATABASE_URL and try again.</p>
        ) : done ? (
          <>
            <p className="text-ink-muted">Setup is complete — this page is switched off. New accounts are created by the Super Admin under Users &amp; Roles.</p>
            <Link href="/admin/login" className="btn btn-primary mt-2">Go to sign in</Link>
          </>
        ) : !setupTokenConfigured() ? (
          <p role="alert" className="text-ink-muted">Setup is switched off until <code>ADMIN_SETUP_TOKEN</code> (at least 24 characters) is added to the server environment and the site is redeployed.</p>
        ) : (
          <>
            <p className="text-sm text-ink-muted">Create the first Super Admin. You choose the password here — it is never sent anywhere else. Afterwards, switch on two-step verification for your account under Users &amp; Roles.</p>
            <SetupForm username={SETUP_USERNAME} />
          </>
        )}
      </div>
    </main>
  );
}
