import Link from "next/link";

export function NotConfigured() {
  return (
    <main className="container-x max-w-2xl py-16">
      <h1 className="font-display text-4xl text-heading">Admin is not connected yet</h1>
      <p className="text-ink-muted">
        The dashboard needs a PostgreSQL database. Add a free Neon database to this Vercel project (Storage → Neon), which
        sets <code>DATABASE_URL</code> (a prefixed connection such as <code>HABEEB_DB_DATABASE_URL</code> also works), add <code>ADMIN_SETUP_TOKEN</code>, redeploy, then open <code>/admin/setup</code> to
        create the first Super Admin (see <code>docs/SETUP.md</code>). The tables are created automatically.
      </p>
      <p className="text-ink-muted">The public website keeps working from verified local data until then.</p>
      <Link href="/en" className="btn btn-outline btn-sm mt-4">Back to the website</Link>
    </main>
  );
}
