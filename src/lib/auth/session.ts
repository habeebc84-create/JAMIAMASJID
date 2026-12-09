import "server-only";
import { cookies } from "next/headers";
import { runAs, type Claims } from "@/lib/db/client";
import { newToken, sha256 } from "./crypto";

/**
 * Server-side sessions. The browser only holds a random token in an HttpOnly,
 * SameSite=Lax cookie (Secure in production); the database keeps its SHA-256,
 * the user, the assurance level (aal1 → aal2 after TOTP) and a hard expiry.
 * Revoking sessions (suspend, password reset, "sign out everywhere") deletes
 * the rows, so a stolen cookie stops working immediately.
 */
export const SESSION_COOKIE = "jm_admin_session";
export const SESSION_HOURS = 12;

const cookieOptions = () => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: SESSION_HOURS * 3600,
});

export type SessionInfo = { id: string; userId: string; aal: "aal1" | "aal2"; claims: Claims };

const toInfo = (r: { id: string; user_id: string; aal: string; iat: string | number }): SessionInfo => {
  const aal = r.aal === "aal2" ? "aal2" : "aal1";
  return { id: r.id, userId: r.user_id, aal, claims: { sub: r.user_id, role: "authenticated", aal, iat: Number(r.iat), session_id: r.id } };
};

export async function createSession(userId: string, aal: "aal1" | "aal2" = "aal1", userAgent = ""): Promise<SessionInfo> {
  const token = newToken();
  const rows = await runAs<{ id: string; user_id: string; aal: string; iat: string }>({ kind: "owner" },
    `insert into jamia_auth.sessions (user_id, token_hash, aal, expires_at, user_agent)
     values ($1::uuid, $2, $3, now() + make_interval(hours => ${SESSION_HOURS}), left($4, 200))
     returning id::text as id, user_id::text as user_id, aal, ceil(extract(epoch from created_at))::bigint::text as iat`,
    [userId, sha256(token), aal, userAgent]);
  await runAs({ kind: "owner" }, `delete from jamia_auth.sessions where expires_at < now()`);
  (await cookies()).set(SESSION_COOKIE, token, cookieOptions());
  return toInfo(rows[0]);
}

export async function readSession(): Promise<SessionInfo | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || token.length > 100) return null;
  const rows = await runAs<{ id: string; user_id: string; aal: string; iat: string | number }>({ kind: "owner" },
    `select s.id::text as id, s.user_id::text as user_id, s.aal, ceil(extract(epoch from s.created_at))::bigint::text as iat
     from jamia_auth.sessions s join jamia_auth.users u on u.id = s.user_id
     where s.token_hash = $1 and s.expires_at > now() and (u.banned_until is null or u.banned_until < now())`,
    [sha256(token)]);
  return rows[0] ? toInfo(rows[0]) : null;
}

export async function elevateSession(sessionId: string): Promise<void> {
  await runAs({ kind: "owner" }, `update jamia_auth.sessions set aal = 'aal2' where id = $1::uuid`, [sessionId]);
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) await runAs({ kind: "owner" }, `delete from jamia_auth.sessions where token_hash = $1`, [sha256(token)]).catch(() => {});
  store.delete({ name: SESSION_COOKIE, path: "/" });
}

/** Ends every session of a user (also done by the database's kill_sessions()). */
export async function destroyAllSessions(userId: string): Promise<void> {
  await runAs({ kind: "owner" }, `delete from jamia_auth.sessions where user_id = $1::uuid`, [userId]);
}
