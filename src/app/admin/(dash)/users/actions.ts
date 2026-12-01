"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { dbError, FIXTURE_REFUSAL, NOT_PERMITTED, requireAction, type ActionState } from "@/lib/admin/context";
import { authEmailFor, createServiceClient } from "@/lib/supabase/service";
import { DESIGNATIONS, passwordProblems, sanitizeGrants, USERNAME_RE } from "@/lib/permissions";

/**
 * User management. SUPER ADMIN ONLY: every action re-checks users/permissions
 * permission (which only an active Super Admin can hold) and the database
 * functions admin_* check is_super_admin() again. The service-role client is
 * used ONLY for Supabase Auth admin calls (create user, set temporary password,
 * ban) and only after that check. Passwords are never stored or shown by this app;
 * Supabase Auth hashes them.
 */

const NO_SERVICE: ActionState = { error: "Creating accounts and resetting passwords needs SUPABASE_SERVICE_ROLE_KEY in the server environment (never in the browser)." };
const uid = z.uuid();
const on = (f: FormData, k: string) => f.get(k) === "on" || f.get(k) === "true";

const newUser = z.object({
  full_name: z.string().trim().min(2, "At least 2 characters").max(120),
  username: z.string().trim().toLowerCase().regex(USERNAME_RE, "3–32 characters: lowercase letters, numbers, dot, dash, underscore"),
  password: z.string().max(128),
  confirm: z.string().max(128),
  designation: z.enum(DESIGNATIONS),
});

export async function createAdminUser(_p: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireAction("users", "create");
  if (!ctx) return NOT_PERMITTED;
  const parsed = newUser.safeParse(Object.fromEntries(["full_name", "username", "password", "confirm", "designation"].map((k) => [k, String(form.get(k) ?? "")])));
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
    return { error: "Please fix the highlighted fields.", fieldErrors };
  }
  const d = parsed.data;
  const problems = passwordProblems(d.password, d.username);
  if (problems.length) return { error: "The temporary password is too weak.", fieldErrors: { password: `Needs ${problems.join(", ")}` } };
  if (d.password !== d.confirm) return { error: "The passwords do not match.", fieldErrors: { confirm: "Does not match" } };
  const grants = sanitizeGrants(form.getAll("perm"));
  const active = form.get("status") !== "suspended";
  if (ctx.mode === "fixture") return FIXTURE_REFUSAL;

  const service = createServiceClient();
  if (!service) return NO_SERVICE;
  const { data: taken } = await service.from("profiles").select("id").eq("username", d.username).maybeSingle();
  if (taken) return { error: "That username is already in use.", fieldErrors: { username: "Already in use" } };

  const { data: created, error } = await service.auth.admin.createUser({
    email: authEmailFor(d.username),
    password: d.password,
    email_confirm: true,
    app_metadata: { jm_provisioned: true, username: d.username, full_name: d.full_name, created_by: ctx.id.userId },
  });
  if (error || !created.user) return { error: "Could not create the account. Try a different username." };
  const newId = created.user.id;

  // Designation + individual permissions, as the signed-in Super Admin (database re-checks).
  const steps = [
    () => ctx.db.rpc("admin_set_designation", { p_user: newId, p_role: d.designation, p_apply_template: false }),
    ...(d.designation === "super_admin" ? [] : [() => ctx.db.rpc("admin_set_permissions", { p_user: newId, p_keys: grants })]),
    ...(active ? [] : [() => ctx.db.rpc("admin_set_status", { p_user: newId, p_status: "suspended" })]),
  ];
  for (const step of steps) {
    const { error: e } = await step();
    if (e) {
      await service.auth.admin.deleteUser(newId); // roll back: no half-made accounts
      return dbError(e.message);
    }
  }
  await service.from("audit_logs").insert({ actor: ctx.id.userId, action: "USER_CREATED", table_name: "profiles", record_id: newId, changes: { username: d.username, designation: d.designation, active } });
  revalidatePath("/admin/users");
  redirect(`/admin/users?created=${encodeURIComponent(d.username)}`);
}

export async function updateAdminProfile(_p: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireAction("users", "edit");
  if (!ctx) return NOT_PERMITTED;
  const id = uid.safeParse(form.get("id"));
  const name = z.string().trim().min(2).max(120).safeParse(form.get("full_name"));
  if (!id.success || !name.success) return { error: "Enter a name of 2–120 characters." };
  if (ctx.mode === "fixture") return FIXTURE_REFUSAL;
  const { error } = await ctx.db.rpc("admin_update_profile", { p_user: id.data, p_full_name: name.data, p_mfa_required: on(form, "mfa_required") });
  if (error) return dbError(error.message);
  revalidatePath("/admin/users");
  return { ok: "Account details saved." };
}

export async function setDesignation(_p: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireAction("permissions", "edit");
  if (!ctx) return NOT_PERMITTED;
  const id = uid.safeParse(form.get("id"));
  const role = z.enum(DESIGNATIONS).safeParse(form.get("designation"));
  if (!id.success || !role.success) return { error: "Choose a designation." };
  if (ctx.mode === "fixture") return FIXTURE_REFUSAL;
  const { error } = await ctx.db.rpc("admin_set_designation", { p_user: id.data, p_role: role.data, p_apply_template: on(form, "apply_template") });
  if (error) return dbError(error.message);
  revalidatePath("/admin", "layout");
  return { ok: "Designation saved." };
}

export async function setPermissions(_p: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireAction("permissions", "edit");
  if (!ctx) return NOT_PERMITTED;
  const id = uid.safeParse(form.get("id"));
  if (!id.success) return { error: "Invalid account." };
  const grants = sanitizeGrants(form.getAll("perm"));
  if (ctx.mode === "fixture") return FIXTURE_REFUSAL;
  const { error } = await ctx.db.rpc("admin_set_permissions", { p_user: id.data, p_keys: grants });
  if (error) return dbError(error.message);
  revalidatePath("/admin", "layout");
  return { ok: `Saved ${grants.length} permissions. They apply on the user's next click.` };
}

export async function setAccountStatus(_p: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireAction("users", "edit");
  if (!ctx) return NOT_PERMITTED;
  const id = uid.safeParse(form.get("id"));
  const status = z.enum(["active", "suspended"]).safeParse(form.get("status"));
  if (!id.success || !status.success) return { error: "Invalid request." };
  if (ctx.mode === "fixture") return FIXTURE_REFUSAL;
  const { error } = await ctx.db.rpc("admin_set_status", { p_user: id.data, p_status: status.data });
  if (error) return dbError(error.message);
  // also block new sign-ins at the Auth level
  const service = createServiceClient();
  if (service) await service.auth.admin.updateUserById(id.data, { ban_duration: status.data === "suspended" ? "876000h" : "none" });
  revalidatePath("/admin/users");
  return { ok: status.data === "suspended" ? "Account suspended and signed out everywhere." : "Account reactivated." };
}

export async function revokeSessions(_p: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireAction("users", "edit");
  if (!ctx) return NOT_PERMITTED;
  const id = uid.safeParse(form.get("id"));
  if (!id.success) return { error: "Invalid account." };
  if (ctx.mode === "fixture") return FIXTURE_REFUSAL;
  const { error } = await ctx.db.rpc("admin_revoke_sessions", { p_user: id.data });
  if (error) return dbError(error.message);
  return { ok: "All sessions revoked. The user must sign in again." };
}

export async function resetPassword(_p: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireAction("users", "edit");
  if (!ctx) return NOT_PERMITTED;
  const id = uid.safeParse(form.get("id"));
  const pw = String(form.get("password") ?? "");
  const confirm = String(form.get("confirm") ?? "");
  const username = String(form.get("username") ?? "");
  if (!id.success) return { error: "Invalid account." };
  if (id.data === ctx.id.userId) return { error: "Use “Change my password” for your own account." };
  const problems = passwordProblems(pw, username);
  if (problems.length) return { error: `Temporary password needs ${problems.join(", ")}.` };
  if (pw !== confirm) return { error: "The passwords do not match." };
  if (ctx.mode === "fixture") return FIXTURE_REFUSAL;
  const service = createServiceClient();
  if (!service) return NO_SERVICE;
  const { error: authErr } = await service.auth.admin.updateUserById(id.data, { password: pw });
  if (authErr) return { error: "Could not set the temporary password." };
  const { error } = await ctx.db.rpc("admin_mark_password_reset", { p_user: id.data });
  if (error) return dbError(error.message);
  return { ok: "Temporary password set. The user must change it at next sign-in. Tell them in person — it is not shown again." };
}
