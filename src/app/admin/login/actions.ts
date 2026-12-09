"use server";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createDbClient } from "@/lib/db/client";
import { isDbConfigured } from "@/lib/db/runner";
import { findLogin, passwordHashOf, setPassword, getTotp, consumeTotpStep } from "@/lib/auth/accounts";
import { createSession, destroySession, elevateSession } from "@/lib/auth/session";
import { verifyPassword, verifyTotp } from "@/lib/auth/crypto";
import { loginRateLimit, clearLoginRateLimit } from "@/lib/rate-limit";
import { USERNAME_RE, passwordProblems } from "@/lib/permissions";
import { getAdmin, toIdentity } from "@/lib/admin/context";
import { FIXTURE_COOKIE, FIXTURE_USERS, fixturesEnabled } from "@/lib/admin/fixtures";

export type LoginState = { error?: string; ok?: string };

const GENERIC = { error: "Invalid username or password." };
const AUTH_UNAVAILABLE = { error: "Admin sign-in is temporarily unavailable. Try again or contact the Super Admin." };
const credentials = z.object({
  username: z.string().trim().toLowerCase().regex(USERNAME_RE),
  password: z.string().min(1).max(128),
});
const owner = () => createDbClient({ kind: "owner" });

async function clientIp() {
  const h = await headers();
  return (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "local";
}

/** Username + password sign-in, checked against the scrypt hash in jamia_auth.users. */
export async function signIn(_prev: LoginState, form: FormData): Promise<LoginState> {
  const ip = await clientIp();
  const parsed = credentials.safeParse({ username: form.get("username"), password: form.get("password") });
  const username = parsed.success ? parsed.data.username : "invalid";

  const byIp = await loginRateLimit(`ip:${ip}`, 20, 15 * 60);
  const byUser = await loginRateLimit(`user:${username}`, 5, 15 * 60);
  if (!byIp || !byUser) return { error: "Too many attempts. Please wait 15 minutes and try again." };
  if (!parsed.success) return GENERIC;

  if (fixturesEnabled()) {
    // FIXTURE MODE (local UI tests only): sample usernames, no real accounts, no password store.
    if (!FIXTURE_USERS.some((u) => u.username === username)) return GENERIC;
    await clearLoginRateLimit(`user:${username}`);
    (await cookies()).set(FIXTURE_COOKIE, username, { httpOnly: true, sameSite: "strict", path: "/admin", secure: process.env.NODE_ENV === "production" });
    redirect("/admin");
  }
  if (!isDbConfigured()) return { error: "Admin is not connected to a database yet." };

  let record;
  try {
    record = await findLogin(username);
  } catch (err) {
    console.error("[admin] Staff sign-in lookup failed:", (err as { code?: string }).code ?? (err as Error).message);
    return AUTH_UNAVAILABLE;
  }
  // always hash, so an unknown username takes as long as a wrong password
  const ok = await verifyPassword(parsed.data.password, record?.password_hash);
  if (!record || !ok) {
    await owner().rpc("service_log_failed_login", { p_username: username });
    return GENERIC; // never reveal whether the username exists
  }
  if (record.banned) return { error: "This account is suspended. Contact the Super Admin." };

  const h = await headers();
  const session = await createSession(record.id, "aal1", h.get("user-agent") ?? "");
  await clearLoginRateLimit(`user:${username}`);
  const db = createDbClient({ kind: "user", claims: session.claims });
  await db.rpc("log_admin_event", { p_action: "LOGIN", p_table: "session" });

  const { data: raw, error: contextError } = await db.rpc("my_admin_context");
  if (!raw || contextError) {
    await destroySession();
    if (contextError) {
      console.error("[admin] Staff permissions lookup failed:", contextError.code);
      return AUTH_UNAVAILABLE;
    }
    return GENERIC;
  }
  const id = toIdentity(raw as Record<string, unknown>);
  if (id.status !== "active") {
    await destroySession();
    return { error: "This account is suspended. Contact the Super Admin." };
  }
  if (id.mustChangePassword) redirect("/admin/login/change-password");
  if (id.mfaRequired && id.aal !== "aal2") redirect("/admin/login/mfa");
  redirect("/admin");
}

export async function signOut() {
  if (fixturesEnabled()) {
    (await cookies()).delete({ name: FIXTURE_COOKIE, path: "/admin" });
    redirect("/admin/login");
  }
  if (isDbConfigured()) {
    const ctx = await getAdmin();
    if (typeof ctx !== "string") await ctx.db.rpc("log_admin_event", { p_action: "LOGOUT", p_table: "session" });
    await destroySession();
  }
  redirect("/admin/login?signed_out=1");
}

const change = z.object({ current: z.string().min(1).max(128), next: z.string().max(128), confirm: z.string().max(128) });

/** Forced (and voluntary) password change. Re-verifies the current password first. */
export async function changePassword(_prev: LoginState, form: FormData): Promise<LoginState> {
  if (fixturesEnabled()) return { error: "Fixture mode: passwords are not stored." };
  const ctx = await getAdmin();
  if (typeof ctx === "string") redirect("/admin/login");
  const parsed = change.safeParse({ current: form.get("current"), next: form.get("next"), confirm: form.get("confirm") });
  if (!parsed.success) return { error: "Fill in all three fields." };
  const { current, next, confirm } = parsed.data;
  if (next !== confirm) return { error: "The new passwords do not match." };
  if (next === current) return { error: "Choose a new password that is different from the temporary one." };
  const problems = passwordProblems(next, ctx.id.username);
  if (problems.length) return { error: `New password needs: ${problems.join(", ")}.` };

  const ok = await loginRateLimit(`pw:${ctx.id.userId}`, 5, 15 * 60);
  if (!ok) return { error: "Too many attempts. Please wait 15 minutes." };

  if (!(await verifyPassword(current, await passwordHashOf(ctx.id.userId)))) return { error: "The current password is not correct." };
  await setPassword(ctx.id.userId, next);
  const { error: completionError } = await owner().rpc("service_complete_password_change", { p_user: ctx.id.userId });
  if (completionError) {
    console.error("[admin] Password change could not be finalized:", completionError.code);
    return { error: "Your new password was saved, but account setup could not finish. Use the new password as your current password when you retry, or contact the Super Admin." };
  }
  if (ctx.id.mfaRequired && ctx.id.aal !== "aal2") redirect("/admin/login/mfa");
  redirect("/admin?password_changed=1");
}

const code = z.string().trim().regex(/^\d{6}$/);

/** TOTP verification. Raises the server session to aal2. */
export async function verifyMfa(_prev: LoginState, form: FormData): Promise<LoginState> {
  if (fixturesEnabled()) return { error: "Fixture mode: MFA is not available." };
  const ctx = await getAdmin();
  if (typeof ctx === "string" || !ctx.sessionId) redirect("/admin/login");
  const c = code.safeParse(form.get("code"));
  if (!c.success) return { error: "Enter the 6-digit code from your authenticator app." };
  const ok = await loginRateLimit(`mfa:${ctx.id.userId}`, 6, 15 * 60);
  if (!ok) return { error: "Too many attempts. Please wait 15 minutes." };
  const totp = await getTotp(ctx.id.userId);
  const step = totp.secret ? verifyTotp(totp.secret, c.data) : null;
  if (step === null || !(await consumeTotpStep(ctx.id.userId, step))) {
    return { error: "That code did not work. Check the time on your phone and try again." };
  }
  await elevateSession(ctx.sessionId);
  await ctx.db.rpc("log_admin_event", { p_action: "MFA", p_table: "session" });
  redirect("/admin");
}
