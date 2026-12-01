/** Public (browser-safe) Supabase settings. The service-role key is never used by this app. */
export function supabaseEnv(): { url: string; anonKey: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  return { url, anonKey };
}
export const isSupabaseConfigured = () => supabaseEnv() !== null;
