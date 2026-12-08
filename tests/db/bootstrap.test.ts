/**
 * supabase/bootstrap-first-super-admin.sql — the browser-only way to create the first
 * Super Admin (user added in the Supabase dashboard, then this SQL run in the SQL editor).
 */
import { beforeAll, describe, expect, test } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createDb, type Db } from "./harness";

const script = readFileSync(path.resolve(__dirname, "../../supabase/bootstrap-first-super-admin.sql"), "utf8");
let db: Db;

beforeAll(async () => {
  db = await createDb();
});

describe("bootstrap-first-super-admin.sql", () => {
  test("refuses when the dashboard user has not been created yet", async () => {
    await expect(db.pg.exec(script)).rejects.toThrow(/No auth user/);
  });

  test("turns a dashboard-created auth user into the first Super Admin", async () => {
    // what Authentication → Add user creates: no app_metadata, so no profile yet
    const [{ id }] = await db.root<{ id: string }>(`insert into auth.users(email) values ('admin@staff.jamia-masjid.invalid') returning id`);
    expect(await db.root(`select 1 from public.profiles where id = $1`, [id])).toHaveLength(0);
    await db.pg.exec(script);
    const [p] = await db.root<{ username: string; must_change_password: boolean; mfa_required: boolean }>(`select username, must_change_password, mfa_required from public.profiles where id = $1`, [id]);
    expect(p).toEqual({ username: "admin", must_change_password: true, mfa_required: true });
    const [r] = await db.root<{ role_key: string }>(`select role_key from public.user_roles where user_id = $1`, [id]);
    expect(r.role_key).toBe("super_admin");
    const ctx = await db.as<{ c: Record<string, unknown> }>({ role: "authenticated", sub: id }, `select public.my_admin_context() c`);
    expect(ctx[0].c.designation).toBe("super_admin");
    expect(await db.root(`select 1 from public.audit_logs where action = 'USER_CREATED' and record_id = $1`, [id])).toHaveLength(1);
  });

  test("refuses to create a second Super Admin", async () => {
    await expect(db.pg.exec(script)).rejects.toThrow(/already exists/);
  });
});
