import "server-only";
import { createServiceClient } from "@/lib/supabase/service";

/**
 * Login rate limiting.
 * - With SUPABASE_SERVICE_ROLE_KEY set: a database-backed fixed window
 *   (public.service_login_attempt), shared by every server instance.
 * - Without it (local/fixture mode): an in-memory window per server instance.
 * Supabase Auth also applies its own sign-in rate limits on top of this.
 */
const buckets = new Map<string, { count: number; reset: number }>();

export function rateLimit(key: string, limit: number, windowMs: number): { ok: boolean; retryAfter: number } {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.reset <= now) {
    buckets.set(key, { count: 1, reset: now + windowMs });
    if (buckets.size > 5000) for (const [k, v] of buckets) if (v.reset <= now) buckets.delete(k);
    return { ok: true, retryAfter: 0 };
  }
  b.count += 1;
  return b.count > limit ? { ok: false, retryAfter: Math.ceil((b.reset - now) / 1000) } : { ok: true, retryAfter: 0 };
}

export async function loginRateLimit(key: string, limit: number, windowSeconds: number): Promise<boolean> {
  const local = rateLimit(key, limit, windowSeconds * 1000).ok;
  const service = createServiceClient();
  if (!service) return local;
  const { data, error } = await service.rpc("service_login_attempt", { p_key: key.slice(0, 200), p_limit: limit, p_window_seconds: windowSeconds });
  if (error) return local; // fail to the in-memory limiter, never fail open entirely
  return data === true && local;
}

export async function clearLoginRateLimit(key: string) {
  buckets.delete(key);
  const service = createServiceClient();
  if (service) await service.rpc("service_clear_login_attempts", { p_key: key.slice(0, 200) });
}

export function _resetRateLimits() {
  buckets.clear();
}
