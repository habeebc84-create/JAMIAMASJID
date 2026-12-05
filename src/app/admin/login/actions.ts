"use server";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createSessionClient } from "@/lib/supabase/server";
import { authEmailFor, createServiceClient } from "@/lib/supabase/service";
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

async function clientIp() {
  const h = await headers();
  return (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "local";
}

/** Username + password sign-in. The username is mapped to the internal Supabase Auth email on the server. */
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

  const supabase = await createSessionClient();
  if (!supabase) return { error: "Admin is not connected to Supabase yet." };

  // Look up the internal auth email for this username (service role, server only).
  let email = authEmailFor(username);
  const service = createServiceClient();
  if (service) {
    const { data, error } = await service.from("profiles").select("auth_email").eq("username", username).maybeSingle();
    if (error) {
      console.error("[admin] Staff sign-in lookup failed:", error.code);
      return AUTH_UNAVAILABLE;
    }
    if (data?.auth_email) email = String(data.auth_email);
  }

  const { error } = await supabase.auth.signInWithPassword({ email, password: parsed.data.password });
  if (error) {
    if (error.status === 429) return { error: "Too many attempts. Wait a few minutes and try again." };
    if (!error.status || error.status >= 500 || error.code === "bad_jwt") {
      console.error("[admin] Authentication service failed:", error.code ?? error.status);
      return AUTH_UNAVAILABLE;
    }
    if (service) await service.rpc("service_log_failed_login", { p_username: username });
    return GENERIC; // never reveal whether the username exists
  }
  await clearLoginRateLimit(`user:${username}`);
  await supabase.rpc("log_admin_event", { p_action: "LOGIN", p_table: "session" });

  // same client: it already holds the new session in memory
  const { data: raw, error: contextError } = await supabase.rpc("my_admin_context");
  if (!raw || contextError) {
    await supabase.auth.signOut({ scope: "local" });
    if (contextError) {
      console.error("[admin] Staff permissions lookup failed:", contextError.code);
      return AUTH_UNAVAILABLE;
    }
    return GENERIC; // an auth user without a provisioned admin profile gets nothing
  }
  const id = toIdentity(raw as Record<string, unknown>);
  if (id.status !== "active") {
    await supabase.auth.signOut({ scope: "local" });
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
  const supabase = await createSessionClient();
  if (supabase) {
    await supabase.rpc("log_admin_event", { p_action: "LOGOUT", p_table: "session" });
    await supabase.auth.signOut({ scope: "local" });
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

  const supabase = await createSessionClient();
  const service = createServiceClient();
  if (!supabase || !service) return { error: "Password change needs the server key (SUPABASE_SERVICE_ROLE_KEY). Ask the Super Admin." };
  const { data: prof } = await service.from("profiles").select("auth_email").eq("id", ctx.id.userId).maybeSingle();
  const email = String(prof?.auth_email ?? authEmailFor(ctx.id.username));
  const check = await supabase.auth.signInWithPassword({ email, password: current });
  if (check.error) return { error: "The current password is not correct." };

  const { error } = await supabase.auth.updateUser({ password: next });
  if (error) return { error: "Could not change the password. Try a stronger password." };
  const { error: completionError } = await service.rpc("service_complete_password_change", { p_user: ctx.id.userId });
  if (completionError) {
    console.error("[admin] Password change could not be finalized:", completionError.code);
    return { error: "Your new password was saved, but account setup could not finish. Use the new password as your current password when you retry, or contact the Super Admin." };
  }
  if (ctx.id.mfaRequired) redirect("/admin/login/mfa");
  redirect("/admin?password_changed=1");
}

const code = z.string().trim().regex(/^\d{6}$/);

/** TOTP verification (Supabase Auth MFA). Raises the session to aal2. */
export async function verifyMfa(_prev: LoginState, form: FormData): Promise<LoginState> {
  if (fixturesEnabled()) return { error: "Fixture mode: MFA is not available." };
  const supabase = await createSessionClient();
  if (!supabase) redirect("/admin/login");
  const factorId = z.uuid().safeParse(form.get("factor_id"));
  const c = code.safeParse(form.get("code"));
  if (!factorId.success || !c.success) return { error: "Enter the 6-digit code from your authenticator app." };
  const { data: user } = await supabase.auth.getUser();
  const ok = await loginRateLimit(`mfa:${user.user?.id ?? "x"}`, 6, 15 * 60);
  if (!ok) return { error: "Too many attempts. Please wait 15 minutes." };
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factorId.data, code: c.data });
  if (error) return { error: "That code did not work. Check the time on your phone and try again." };
  await supabase.rpc("log_admin_event", { p_action: "MFA", p_table: "session" });
  redirect("/admin");
}
