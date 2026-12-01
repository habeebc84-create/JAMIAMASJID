import { isSupabaseConfigured } from "@/lib/supabase/env";
import { NotConfigured } from "../NotConfigured";
import { LoginForm } from "./LoginForm";

export const metadata = { title: "Sign in" };

export default function LoginPage() {
  if (!isSupabaseConfigured()) return <NotConfigured />;
  return (
    <main className="container-x max-w-md py-16">
      <p className="eyebrow">Jamia Masjid</p>
      <h1 className="m-0 font-display text-4xl text-heading">Administrator sign in</h1>
      <p className="text-sm text-ink-muted">For authorised masjid staff only. Accounts are created by the super administrator.</p>
      <LoginForm />
    </main>
  );
}
