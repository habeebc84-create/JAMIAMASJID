import Link from "next/link";

export function NotConfigured() {
  return (
    <main className="container-x max-w-2xl py-16">
      <h1 className="font-display text-4xl text-heading">Admin is not connected yet</h1>
      <p className="text-ink-muted">
        The dashboard needs a Supabase project. Set <code>NEXT_PUBLIC_SUPABASE_URL</code>,{" "}
        <code>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> and the server-only <code>SUPABASE_SERVICE_ROLE_KEY</code> (see{" "}
        <code>.env.example</code> and <code>docs/SETUP.md</code>), run the SQL in <code>supabase/migrations</code> and{" "}
        <code>supabase/seed.sql</code>, then create the first Super Admin with <code>scripts/provision-super-admin.mjs</code>.
      </p>
      <p className="text-ink-muted">The public website keeps working from verified local data until then.</p>
      <Link href="/en" className="btn btn-outline btn-sm mt-4">Back to the website</Link>
    </main>
  );
}
