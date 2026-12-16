import "server-only";
import { ensureMigrated } from "@/lib/db/migrate";
import { getRunner } from "@/lib/db/runner";
import { passwordProblems } from "@/lib/permissions";
import { hashPassword, safeEqual } from "./crypto";
import { internalEmail } from "./accounts";

/**
 * First-run setup: creates the very first Super Admin from the /admin/setup page.
 * Works ONLY while the database has no accounts at all AND the request carries
 * the ADMIN_SETUP_TOKEN value from the server environment (compared in constant
 * time). The check and the insert happen in one locked transaction, so the page
 * can succeed at most once; afterwards it refuses permanently.
 */
export const SETUP_USERNAME = "jmsuperadmin";
export const MIN_TOKEN_LENGTH = 24;

export function setupTokenConfigured(env = process.env.ADMIN_SETUP_TOKEN): boolean {
  return typeof env === "string" && env.trim().length >= MIN_TOKEN_LENGTH;
}

export type SetupResult =
  | { ok: true; userId: string }
  | { ok: false; reason: "no-token-configured" | "bad-token" | "already-done" | "weak-password" | "mismatch" | "bad-name"; detail?: string };

export async function hasAnyAccount(): Promise<boolean> {
  await ensureMigrated();
  const runner = getRunner();
  if (!runner) throw new Error("Database is not configured");
  return runner.transaction(async (tx) => (await tx.query(`select exists (select 1 from jamia_auth.users) as x`))[0]?.x === true);
}

export async function runFirstSetup(input: { token: string; fullName: string; password: string; confirm: string },
  envToken = process.env.ADMIN_SETUP_TOKEN): Promise<SetupResult> {
  if (!setupTokenConfigured(envToken)) return { ok: false, reason: "no-token-configured" };
  if (!safeEqual(input.token.trim(), envToken!.trim())) return { ok: false, reason: "bad-token" };
  const fullName = input.fullName.trim();
  if (fullName.length < 2 || fullName.length > 120) return { ok: false, reason: "bad-name" };
  if (input.password !== input.confirm) return { ok: false, reason: "mismatch" };
  const problems = passwordProblems(input.password, SETUP_USERNAME);
  if (problems.length) return { ok: false, reason: "weak-password", detail: problems.join(", ") };

  await ensureMigrated();
  const runner = getRunner();
  if (!runner) throw new Error("Database is not configured");
  const hash = await hashPassword(input.password);
  return runner.transaction(async (tx): Promise<SetupResult> => {
    await tx.query(`select pg_advisory_xact_lock(7314002027)`);
    const exists = (await tx.query(`select exists (select 1 from jamia_auth.users) as x`))[0]?.x === true;
    if (exists) return { ok: false, reason: "already-done" };
    const meta = { jm_provisioned: "true", username: SETUP_USERNAME, full_name: fullName, created_by: "" };
    const id = String((await tx.query(
      `insert into jamia_auth.users (email, raw_app_meta_data, encrypted_password) values ($1, $2::jsonb, $3) returning id::text as id`,
      [internalEmail(SETUP_USERNAME), JSON.stringify(meta), hash]))[0].id);
    // the trigger made the profile; they chose this password themselves.
    // Two-step verification can be switched on afterwards (User Management).
    await tx.query(`update jamia.profiles set must_change_password = false where id = $1::uuid`, [id]);
    await tx.query(`insert into jamia.user_roles (user_id, role_key) values ($1::uuid, 'super_admin')`, [id]);
    await tx.query(`insert into jamia.audit_logs (actor, action, table_name, record_id, changes)
      values ($1::uuid, 'USER_CREATED', 'profiles', $1, jsonb_build_object('username', $2::text, 'designation', 'super_admin', 'via', 'first-run setup'))`, [id, SETUP_USERNAME]);
    return { ok: true, userId: id };
  });
}
