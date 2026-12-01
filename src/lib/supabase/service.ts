import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabaseEnv } from "./env";

/**
 * Service-role client. SERVER ONLY: bypasses RLS, so it is used for exactly four
 * things — username → auth-email lookup at sign-in, the login rate limiter, and
 * the Super Admin's Auth Admin calls (create user, set temporary password, ban).
 * Every caller checks permissions first. The key is read from a non-public env
 * var and is never sent to the browser (no NEXT_PUBLIC_ prefix).
 */
export function createServiceClient(): SupabaseClient | null {
  const env = supabaseEnv();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!env || !key) return null;
  return createClient(env.url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export const isServiceConfigured = () => Boolean(supabaseEnv() && process.env.SUPABASE_SERVICE_ROLE_KEY);

/** Internal Supabase Auth email for a username. Admins never see or type it. */
export function authEmailFor(username: string): string {
  const domain = (process.env.ADMIN_AUTH_EMAIL_DOMAIN || "staff.jamia-masjid.invalid").toLowerCase();
  return `${username.toLowerCase()}@${domain}`;
}
