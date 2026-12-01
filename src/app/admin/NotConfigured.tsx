import Link from "next/link";
export function NotConfigured() {
  return (
    <main className="container-x max-w-2xl py-16">
      <h1 className="font-display text-4xl text-heading">Admin is not connected yet</h1>
      <p className="text-ink-muted">
        The dashboard needs a Supabase project. Set <code>NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
        <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> (see <code>.env.example</code> and the README), run the SQL
        migrations in <code>supabase/migrations</code>, then grant the first super administrator.
      </p>
      <p className="text-ink-muted">The public website keeps working from verified local data until then.</p>
      <Link href="/en" className="btn btn-outline btn-sm mt-4">Back to the website</Link>
    </main>
  );
}
