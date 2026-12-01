import "server-only";
/**
 * FIXTURE MODE — local UI testing only (Playwright, screenshots, design review).
 *
 * Enabled only when JM_ADMIN_FIXTURES=1 AND Supabase is NOT configured AND the
 * app is not running on Vercel. It serves clearly-labelled SAMPLE rows through a
 * tiny stand-in for the Supabase query builder, and refuses every write, so the
 * admin screens can be exercised without a real project. It is never a way in to
 * real data: with Supabase configured, fixture mode is impossible.
 */
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { templatePermissions, type Designation } from "@/lib/permissions";

export function fixturesEnabled(): boolean {
  return process.env.JM_ADMIN_FIXTURES === "1" && !isSupabaseConfigured() && !process.env.VERCEL;
}

export const FIXTURE_COOKIE = "jm-fixture-user";

type Row = Record<string, unknown>;
const t0 = "2026-12-01T09:00:00.000Z";

const users: { id: string; username: string; full_name: string; designation: Designation; status: "active" | "suspended"; mfa_required: boolean; must_change_password: boolean; last_login_at: string | null }[] = [
  { id: "00000000-0000-4000-8000-00000000a001", username: "superadmin", full_name: "Sample Super Admin", designation: "super_admin", status: "active", mfa_required: true, must_change_password: false, last_login_at: t0 },
  { id: "00000000-0000-4000-8000-00000000a002", username: "imam.sample", full_name: "Sample Imam", designation: "imam", status: "active", mfa_required: false, must_change_password: false, last_login_at: null },
  { id: "00000000-0000-4000-8000-00000000a003", username: "treasurer.sample", full_name: "Sample Treasurer", designation: "treasurer", status: "active", mfa_required: true, must_change_password: true, last_login_at: null },
  { id: "00000000-0000-4000-8000-00000000a004", username: "editor.sample", full_name: "Sample Editor", designation: "editor", status: "active", mfa_required: false, must_change_password: false, last_login_at: null },
  { id: "00000000-0000-4000-8000-00000000a005", username: "suspended.sample", full_name: "Sample Suspended Editor", designation: "editor", status: "suspended", mfa_required: false, must_change_password: false, last_login_at: null },
];

export const FIXTURE_USERS = users;

function tables(): Record<string, Row[]> {
  return {
    profiles: users.map((u) => ({ id: u.id, username: u.username, full_name: u.full_name, status: u.status, mfa_required: u.mfa_required, must_change_password: u.must_change_password, last_login_at: u.last_login_at, created_at: t0, sessions_revoked_at: null })),
    user_roles: users.map((u) => ({ user_id: u.id, role_key: u.designation, granted_at: t0 })),
    user_permissions: users.filter((u) => u.designation !== "super_admin").flatMap((u) =>
      templatePermissions(u.designation).map((k) => ({ user_id: u.id, module: k.split(":")[0], action: k.split(":")[1] }))),
    audit_logs: [
      { id: 3, actor: users[0].id, action: "PERMISSIONS_SET", table_name: "user_permissions", record_id: users[2].id, created_at: "2026-12-01T09:20:00.000Z", changes: null },
      { id: 2, actor: users[0].id, action: "USER_CREATED", table_name: "profiles", record_id: users[1].id, created_at: "2026-12-01T09:10:00.000Z", changes: null },
      { id: 1, actor: users[0].id, action: "LOGIN", table_name: "session", record_id: null, created_at: t0, changes: null },
    ],
    notifications: [{ id: 1, user_id: users[0].id, title: "Sample notification: a photo is waiting for permission review", link: "/admin/gallery", read_at: null, created_at: t0 }],
    mosque_settings: [{ id: 1, ramadan_mode: false, donations_enabled: false, publish_financial_summary: false, contact_phone: null, contact_email: null, history_text: null, visitor_info: null, accessibility_info: null }],
  };
}

type Result = { data: unknown; error: { message: string } | null; count?: number | null };

class FixtureQuery implements PromiseLike<Result> {
  private rows: Row[];
  private single = false;
  private write = false;
  constructor(rows: Row[]) {
    this.rows = rows.map((r) => ({ ...r }));
  }
  select() { return this; }
  order() { return this; }
  limit(n: number) { this.rows = this.rows.slice(0, n); return this; }
  range() { return this; }
  gte() { return this; }
  lte() { return this; }
  ilike() { return this; }
  or() { return this; }
  is() { return this; }
  not() { return this; }
  neq() { return this; }
  in(col: string, vals: unknown[]) { this.rows = this.rows.filter((r) => vals.includes(r[col])); return this; }
  eq(col: string, val: unknown) { this.rows = this.rows.filter((r) => r[col] === val); return this; }
  maybeSingle() { this.single = true; return this; }
  insert() { this.write = true; return this; }
  update() { this.write = true; return this; }
  upsert() { this.write = true; return this; }
  delete() { this.write = true; return this; }
  then<A = Result, B = never>(ok?: ((v: Result) => A | PromiseLike<A>) | null, bad?: ((e: unknown) => B | PromiseLike<B>) | null): PromiseLike<A | B> {
    const res: Result = this.write
      ? { data: null, error: { message: "fixture mode: nothing is saved" } }
      : { data: this.single ? this.rows[0] ?? null : this.rows, error: null, count: this.rows.length };
    return Promise.resolve(res).then(ok, bad);
  }
}

/** Minimal stand-in for the parts of SupabaseClient the admin pages use. */
export function createFixtureClient(userId: string) {
  const data = tables();
  return {
    from: (table: string) => new FixtureQuery(data[table] ?? []),
    rpc: async (name: string): Promise<Result> => {
      if (name === "my_admin_context") {
        const u = users.find((x) => x.id === userId);
        if (!u) return { data: null, error: null };
        return {
          data: {
            user_id: u.id, username: u.username, full_name: u.full_name, status: u.status,
            must_change_password: false, mfa_required: false, aal: "aal1", session_valid: true,
            designation: u.designation,
            permissions: u.designation === "super_admin" ? [] : templatePermissions(u.designation),
            unread_notifications: data.notifications.filter((n) => n.user_id === u.id && !n.read_at).length,
          },
          error: null,
        };
      }
      if (name === "staff_directory") return { data: users.map((u) => ({ id: u.id, full_name: u.full_name, username: u.username })), error: null };
      if (name === "finance_totals") return { data: [{ verified_donations_paise: 0, verified_expenses_paise: 0, donation_count: 0, expense_count: 0, unverified_donations: 0, unverified_expenses: 0 }], error: null };
      if (name === "finance_monthly") return { data: Array.from({ length: 12 }, (_, i) => ({ month: i + 1, donations_paise: 0, expenses_paise: 0 })), error: null };
      if (name === "log_admin_event" || name === "mark_notifications_read") return { data: null, error: null };
      return { data: null, error: { message: "fixture mode: nothing is saved" } };
    },
    storage: { from: () => ({ upload: async () => ({ error: { message: "fixture mode" } }), remove: async () => ({}), createSignedUrls: async () => ({ data: [] }), createSignedUrl: async () => ({ data: null }) }) },
    auth: { signOut: async () => ({}) },
  };
}
