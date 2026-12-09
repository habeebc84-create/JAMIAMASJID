import "server-only";
import { runAs } from "@/lib/db/client";
import { hashPassword } from "./crypto";

/**
 * Account records in jamia_auth.users. Trusted server code only (runs as the database
 * owner); every caller checks the Super Admin's permission first, and the
 * profile/permission rows are still written through the security-definer
 * functions as the signed-in Super Admin.
 */
const OWNER = { kind: "owner" } as const;

export function internalEmail(username: string) {
  return `${username.toLowerCase()}@staff.jamia-masjid.invalid`;
}

export type LoginRecord = { id: string; password_hash: string | null; banned: boolean };

export async function findLogin(username: string): Promise<LoginRecord | null> {
  const rows = await runAs<{ id: string; password_hash: string | null; banned: boolean }>(OWNER,
    `select u.id::text as id, u.encrypted_password as password_hash, (u.banned_until is not null and u.banned_until > now()) as banned
     from jamia.profiles p join jamia_auth.users u on u.id = p.id where p.username = lower($1)`, [username]);
  return rows[0] ?? null;
}

export async function passwordHashOf(userId: string): Promise<string | null> {
  const rows = await runAs<{ h: string | null }>(OWNER, `select encrypted_password as h from jamia_auth.users where id = $1::uuid`, [userId]);
  return rows[0]?.h ?? null;
}

/** Creates the auth record; the database trigger creates the matching profile (must change password = true). */
export async function createAccount(a: { username: string; fullName: string; password: string; createdBy: string | null }): Promise<string> {
  const hash = await hashPassword(a.password);
  const meta = { jm_provisioned: "true", username: a.username.toLowerCase(), full_name: a.fullName, created_by: a.createdBy ?? "" };
  const rows = await runAs<{ id: string }>(OWNER,
    `insert into jamia_auth.users (email, raw_app_meta_data, encrypted_password) values ($1, $2::jsonb, $3) returning id::text as id`,
    [internalEmail(a.username), JSON.stringify(meta), hash]);
  return rows[0].id;
}

export async function deleteAccount(userId: string) {
  await runAs(OWNER, `delete from jamia_auth.users where id = $1::uuid`, [userId]);
}

export async function setPassword(userId: string, password: string) {
  const hash = await hashPassword(password);
  await runAs(OWNER, `update jamia_auth.users set encrypted_password = $2, updated_at = now() where id = $1::uuid`, [userId, hash]);
}

export async function setBanned(userId: string, banned: boolean) {
  await runAs(OWNER, `update jamia_auth.users set banned_until = case when $2 = 'true' then 'infinity'::timestamptz else null end where id = $1::uuid`, [userId, String(banned)]);
}

export async function adminCount(): Promise<number> {
  const rows = await runAs<{ n: string | number }>(OWNER, `select count(*)::text as n from jamia_auth.users`);
  return Number(rows[0]?.n ?? 0);
}

// ---------------- TOTP ----------------
export type TotpState = { secret: string | null; confirmed: boolean; lastStep: number | null };

export async function getTotp(userId: string): Promise<TotpState> {
  const rows = await runAs<{ s: string | null; c: boolean; l: string | null }>(OWNER,
    `select totp_secret as s, totp_confirmed_at is not null as c, totp_last_step::text as l from jamia_auth.users where id = $1::uuid`, [userId]);
  const r = rows[0];
  return { secret: r?.s ?? null, confirmed: Boolean(r?.c), lastStep: r?.l ? Number(r.l) : null };
}

export async function startTotp(userId: string, secret: string) {
  await runAs(OWNER, `update jamia_auth.users set totp_secret = $2, totp_confirmed_at = null, totp_last_step = null where id = $1::uuid and totp_confirmed_at is null`, [userId, secret]);
}

/** Records a used time step (blocks replay) and confirms enrolment. False if the step was already used. */
export async function consumeTotpStep(userId: string, step: number): Promise<boolean> {
  const rows = await runAs(OWNER,
    `update jamia_auth.users set totp_last_step = $2::bigint, totp_confirmed_at = coalesce(totp_confirmed_at, now())
     where id = $1::uuid and (totp_last_step is null or totp_last_step < $2::bigint) returning id`, [userId, String(step)]);
  return rows.length === 1;
}

export async function resetTotp(userId: string) {
  await runAs(OWNER, `update jamia_auth.users set totp_secret = null, totp_confirmed_at = null, totp_last_step = null where id = $1::uuid`, [userId]);
}
