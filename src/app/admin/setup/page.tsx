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
  let failCode = "";
  try {
    done = await hasAnyAccount();
  } catch (err) {
    failCode = String((err as { code?: string }).code ?? "");
    console.error("[setup] database check failed:", failCode || (err as Error).message);
  }
  return (
    <main className="grid min-h-screen place-items-center px-4 py-12">
      <div className="w-full max-w-md">
        <p className="eyebrow m-0">Jamia Masjid · Devapatla</p>
        <h1 className="m-0 mt-2 font-display text-4xl text-heading">First-time setup</h1>
        {done === null ? (
          <p role="alert" className="font-semibold text-red-700 night:text-red-300">
            The database could not be reached or its tables could not be prepared{failCode ? ` (error code ${failCode})` : ""}.
            Check the database connection in Vercel (Storage) and the function logs, then try again.
          </p>
        ) : done ? (
          <>
            <p className="text-ink-muted">Setup is complete — this page is switched off. New accounts are created by the Super Admin under Users &amp; Roles.</p>
            <Link href="/admin/login" className="btn btn-primary mt-2">Go to sign in</Link>
          </>
        ) : !setupTokenConfigured() ? (
          <>
            <p role="alert" className="font-semibold text-heading">Setup token not set — add ADMIN_SETUP_TOKEN in Vercel and redeploy.</p>
            <p className="text-sm text-ink-muted">
              The database is connected. In Vercel open this project → Settings → Environment Variables, add <code>ADMIN_SETUP_TOKEN</code>{" "}
              for Production with a secret phrase of at least 24 characters that you choose yourself (keep it private), redeploy,
              then come back to this page and type the same phrase here.
            </p>
          </>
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
