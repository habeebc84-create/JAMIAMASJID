import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createDbClient, type DbClient } from "@/lib/db/client";
import { isDbConfigured } from "@/lib/db/runner";
import { readSession } from "@/lib/auth/session";
import {
  can, isDesignation, routeDecision, type Action, type AdminIdentity, type Module,
} from "@/lib/permissions";
import { createFixtureClient, fixturesEnabled, FIXTURE_COOKIE, FIXTURE_USERS } from "./fixtures";

export type AdminContext = {
  db: DbClient;
  id: AdminIdentity;
  mode: "database" | "fixture";
  unread: number;
  /** Server session id (null in fixture mode). */
  sessionId: string | null;
};

export type AdminLookup = AdminContext | "not-configured" | "signed-out" | "no-profile";

export function toIdentity(raw: Record<string, unknown>): AdminIdentity {
  return {
    userId: String(raw.user_id),
    username: String(raw.username ?? ""),
    fullName: String(raw.full_name ?? ""),
    designation: isDesignation(raw.designation) ? raw.designation : null,
    status: raw.status === "active" ? "active" : "suspended",
    mustChangePassword: raw.must_change_password === true,
    sessionValid: raw.session_valid === true,
    mfaRequired: raw.mfa_required === true,
    aal: raw.aal === "aal2" ? "aal2" : "aal1",
    permissions: Array.isArray(raw.permissions) ? raw.permissions.filter((p): p is string => typeof p === "string") : [],
  };
}

/**
 * Loads the signed-in administrator FRESH on every request (no caching), so a
 * suspension, revoked session or removed permission takes effect immediately.
 * The database applies the same checks again through RLS.
 */
export async function getAdmin(): Promise<AdminLookup> {
  if (fixturesEnabled()) {
    const name = (await cookies()).get(FIXTURE_COOKIE)?.value;
    const u = FIXTURE_USERS.find((x) => x.username === name);
    if (!u) return "signed-out";
    const db = createFixtureClient(u.id) as unknown as DbClient;
    const { data } = await db.rpc("my_admin_context");
    const raw = data as Record<string, unknown>;
    return { db, id: toIdentity(raw), mode: "fixture", unread: Number(raw.unread_notifications ?? 0), sessionId: null };
  }
  if (!isDbConfigured()) return "not-configured";
  let session;
  try {
    session = await readSession(); // HttpOnly cookie → hashed token in jamia_auth.sessions
  } catch (err) {
    console.error("[admin] session lookup failed:", (err as { code?: string }).code ?? (err as Error).message);
    return "signed-out";
  }
  if (!session) return "signed-out";
  const db = createDbClient({ kind: "user", claims: session.claims });
  const { data, error: ctxError } = await db.rpc("my_admin_context");
  if (ctxError || !data) return "no-profile";
  const raw = data as Record<string, unknown>;
  return { db, id: toIdentity(raw), mode: "database", unread: Number(raw.unread_notifications ?? 0), sessionId: session.id };
}

/** Page guard: the route's own permission is checked here, independent of the layout. */
export async function requirePage(pathname: string): Promise<AdminContext> {
  const ctx = await getAdmin();
  if (ctx === "not-configured" || ctx === "signed-out" || ctx === "no-profile") redirect("/admin/login");
  const d = routeDecision(ctx.id, pathname);
  if (d === "ok") return ctx;
  if (d === "change-password") redirect("/admin/login/change-password");
  if (d === "mfa") redirect("/admin/login/mfa");
  if (d === "denied") {
    const destination = can(ctx.id, "overview", "view") ? "/admin" : "/admin/settings";
    redirect(`${destination}?denied=${encodeURIComponent(pathname)}`);
  }
  redirect(`/admin/login?reason=${d}`);
}

export type ActionState = { ok?: string; error?: string; fieldErrors?: Record<string, string> };
export const NOT_PERMITTED: ActionState = { error: "You are not permitted to do this. Ask the Super Admin if you need access." };
export const FIXTURE_REFUSAL: ActionState = { error: "Fixture mode: sample data only — nothing was saved." };

/**
 * Server-action / API guard. Checks the exact module × action permission again,
 * even if the page that rendered the form already did. Returns null when denied.
 */
export async function requireAction(module: Module, action: Action): Promise<AdminContext | null> {
  const ctx = await getAdmin();
  if (typeof ctx === "string") return null;
  if (!can(ctx.id, module, action)) return null;
  return ctx;
}

/** Turn database refusals into plain messages without leaking SQL. */
export function dbError(message: string): ActionState {
  console.error("[admin] save refused:", message);
  if (/fixture mode/i.test(message)) return FIXTURE_REFUSAL;
  if (/yourself|created by you|different person/i.test(message)) return { error: "A different person must do this step (four-eyes rule)." };
  if (/row-level security|permission denied|not authorised|not permitted|requires|reserved|Super Admin only|42501/i.test(message)) return NOT_PERMITTED;
  if (/no longer current|already verified|already approved/i.test(message)) return { error: "This record has already been verified, corrected or voided." };
  if (/duplicate key/i.test(message)) return { error: "An item with this name already exists." };
  if (/immutable|cannot be deleted/i.test(message)) return { error: "Financial records cannot be edited or deleted. Record a correction instead." };
  if (/check constraint/i.test(message)) return { error: "Some values are not allowed (for example, a photo needs recorded permission before publishing)." };
  if (/foreign key/i.test(message)) return { error: "A linked item no longer exists. Refresh the page and choose again." };
  if (/not-null|null value/i.test(message)) return { error: "A required field is empty. Please fill every field marked *." };
  if (/value too long/i.test(message)) return { error: "One field is too long. Please shorten it and save again." };
  if (/invalid input syntax|out of range/i.test(message)) return { error: "A number or date is not valid. Please check it and save again." };
  return { error: "Could not save. Please check the fields and try again." };
}
