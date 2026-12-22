/**
 * The app's own database backend, end to end against the real migrations in
 * PGlite: migration runner, query builder (as anon / signed-in staff / owner),
 * RPC calls, database file storage, password hashing, TOTP, server sessions and
 * the one-time /admin/setup logic.
 */
import { beforeAll, describe, expect, test, vi } from "vitest";
import { randomUUID } from "node:crypto";
import path from "node:path";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (o: string | { name: string }) => void jar.delete(typeof o === "string" ? o : o.name),
  }),
}));

import { publicRows } from "@/lib/data/publicRows";
import { createDb, pgliteRunner, type Db } from "./harness";
import { setRunnerForTests } from "@/lib/db/runner";
import { applyMigrations, loadSqlFiles } from "@/lib/db/migrate";
import { createDbClient, type Claims } from "@/lib/db/client";
import { dbError } from "@/lib/admin/context";
import { base32Encode, hashPassword, otpauthUri, totpAt, verifyPassword, verifyTotp } from "@/lib/auth/crypto";
import { createAccount, findLogin, getTotp, startTotp, consumeTotpStep, setBanned } from "@/lib/auth/accounts";
import { createSession, readSession, destroySession, SESSION_COOKIE } from "@/lib/auth/session";
import { runFirstSetup, hasAnyAccount, SETUP_USERNAME } from "@/lib/auth/setup";

let db: Db;
const root = path.resolve(__dirname, "../..");
const claims = (sub: string, aal: "aal1" | "aal2" = "aal1"): Claims => ({ sub, role: "authenticated", aal, iat: Math.floor(Date.now() / 1000) + 1, session_id: randomUUID() });
const as = (sub: string, aal: "aal1" | "aal2" = "aal1") => createDbClient({ kind: "user", claims: claims(sub, aal) });
const anon = () => createDbClient({ kind: "anon" });
const owner = () => createDbClient({ kind: "owner" });
const TOKEN = "test-setup-token-0123456789abcdef";
const GOOD_PW = "Masjid-Admin-2026";

beforeAll(async () => {
  db = await createDb();
  setRunnerForTests(pgliteRunner(db.pg));
});

describe("first-run setup (/admin/setup)", () => {
  test("refuses without a configured token, with a wrong token, or a weak password", async () => {
    const input = { token: TOKEN, fullName: "Super Admin", password: GOOD_PW, confirm: GOOD_PW };
    expect(await runFirstSetup(input, undefined)).toEqual({ ok: false, reason: "no-token-configured" });
    expect(await runFirstSetup(input, "short")).toEqual({ ok: false, reason: "no-token-configured" });
    expect(await runFirstSetup({ ...input, token: TOKEN + "x" }, TOKEN)).toEqual({ ok: false, reason: "bad-token" });
    expect((await runFirstSetup({ ...input, password: "weak", confirm: "weak" }, TOKEN)).ok).toBe(false);
    expect(await runFirstSetup({ ...input, confirm: GOOD_PW + "!" }, TOKEN)).toEqual({ ok: false, reason: "mismatch" });
    expect(await hasAnyAccount()).toBe(false);
  });

  test("creates jmsuperadmin once, then switches itself off for good", async () => {
    const input = { token: TOKEN, fullName: "Super Admin", password: GOOD_PW, confirm: GOOD_PW };
    const [a, b] = await Promise.all([runFirstSetup(input, TOKEN), runFirstSetup(input, TOKEN)]);
    expect([a.ok, b.ok].sort()).toEqual([false, true]); // concurrent attempts: exactly one wins
    expect(await runFirstSetup(input, TOKEN)).toEqual({ ok: false, reason: "already-done" });
    expect(await hasAnyAccount()).toBe(true);
    const rows = await db.root<{ username: string; must_change_password: boolean; role_key: string }>(
      `select p.username, p.must_change_password, r.role_key from jamia.profiles p join jamia.user_roles r on r.user_id = p.id`);
    expect(rows).toEqual([{ username: SETUP_USERNAME, must_change_password: false, role_key: "super_admin" }]);
    const hash = await db.root<{ h: string }>(`select encrypted_password as h from jamia_auth.users`);
    expect(hash[0].h).toMatch(/^scrypt\$/);
    expect(hash[0].h).not.toContain(GOOD_PW);
  });
});

describe("passwords, sign-in records and TOTP", () => {
  test("scrypt hash verifies only the right password", async () => {
    const h = await hashPassword("Correct-Horse-9");
    expect(await verifyPassword("Correct-Horse-9", h)).toBe(true);
    expect(await verifyPassword("correct-horse-9", h)).toBe(false);
    expect(await verifyPassword("anything", null)).toBe(false);
    expect(await verifyPassword("anything", "garbage")).toBe(false);
  });

  test("findLogin finds the setup account by username and suspension blocks it", async () => {
    const rec = await findLogin("JMSuperAdmin");
    expect(rec).not.toBeNull();
    expect(await verifyPassword(GOOD_PW, rec!.password_hash)).toBe(true);
    expect(await findLogin("nobody")).toBeNull();
    await setBanned(rec!.id, true);
    expect((await findLogin(SETUP_USERNAME))!.banned).toBe(true);
    await setBanned(rec!.id, false);
    expect((await findLogin(SETUP_USERNAME))!.banned).toBe(false);
  });

  test("TOTP matches the RFC 6238 test vector and blocks replay", async () => {
    const secret = base32Encode(Buffer.from("12345678901234567890"));
    expect(totpAt(secret, Math.floor(59 / 30))).toBe("287082");
    expect(totpAt(secret, Math.floor(1111111109 / 30))).toBe("081804");
    const now = Date.now();
    const code = totpAt(secret, Math.floor(now / 30_000));
    const step = verifyTotp(secret, code, now);
    expect(step).not.toBeNull();
    expect(verifyTotp(secret, "000000", now) === null || totpAt(secret, Math.floor(now / 30_000)) === "000000").toBe(true);
    expect(otpauthUri(secret, "jmsuperadmin")).toContain("issuer=Jamia%20Masjid");

    const id = (await findLogin(SETUP_USERNAME))!.id;
    await startTotp(id, secret);
    expect((await getTotp(id)).confirmed).toBe(false);
    expect(await consumeTotpStep(id, step!)).toBe(true);
    expect(await consumeTotpStep(id, step!)).toBe(false); // same code twice is refused
    expect((await getTotp(id)).confirmed).toBe(true);
  });
});

describe("server sessions", () => {
  test("cookie holds only a random token; the session gives the database the caller's identity", async () => {
    const id = (await findLogin(SETUP_USERNAME))!.id;
    const s = await createSession(id, "aal1");
    const token = jar.get(SESSION_COOKIE)!;
    expect(token).toMatch(/^[A-Za-z0-9_-]{40,}$/);
    const stored = await db.root<{ token_hash: string }>(`select token_hash from jamia_auth.sessions where id = $1`, [s.id]);
    expect(stored[0].token_hash).not.toBe(token);

    const read = await readSession();
    expect(read?.userId).toBe(id);
    const ctx = await createDbClient({ kind: "user", claims: read!.claims }).rpc("my_admin_context");
    expect(ctx.data).toMatchObject({ username: SETUP_USERNAME, designation: "super_admin", session_valid: true });

    await destroySession();
    expect(jar.has(SESSION_COOKIE)).toBe(false);
    expect(await db.root(`select 1 from jamia_auth.sessions where id = $1`, [s.id])).toHaveLength(0);
  });

  test("revoking sessions ends them immediately", async () => {
    const id = (await findLogin(SETUP_USERNAME))!.id;
    await createSession(id, "aal1");
    expect(await readSession()).not.toBeNull();
    await db.root(`select jamia.kill_sessions($1::uuid)`, [id]);
    expect(await readSession()).toBeNull();
  });

  test("a forged or unknown cookie is not a session", async () => {
    jar.set(SESSION_COOKIE, "not-a-real-token");
    expect(await readSession()).toBeNull();
  });
});

describe("query builder + RLS", () => {
  let sa: string, imam: string, editor: string;
  beforeAll(async () => {
    sa = (await findLogin(SETUP_USERNAME))!.id;
    imam = await db.provision("imam.q", "imam");
    editor = await db.provision("editor.q", "editor");
  });

  test("account creation through the app makes a profile that must change its password", async () => {
    const id = await createAccount({ username: "treasurer.q", fullName: "Treasurer Q", password: "Temp-Password-1", createdBy: sa });
    const rows = await db.root<{ must_change_password: boolean; created_by: string }>(`select must_change_password, created_by from jamia.profiles where id = $1`, [id]);
    expect(rows[0]).toEqual({ must_change_password: true, created_by: sa });
  });

  test("imam creates, edits and publishes a timetable; anon sees it only once published", async () => {
    const imamDb = as(imam);
    const times = { fajr: { adhan: "05:10", jamaat: "05:30" }, dhuhr: { adhan: "12:20", jamaat: "13:00" } };
    const created = await imamDb.from("prayer_schedules")
      .insert({ label: "December", valid_from: "2026-12-01", valid_to: "2026-12-31", times, status: "draft" }).select("*").single();
    expect(created.error?.message ?? null).toBeNull();
    const row = created.data as Record<string, unknown>;
    expect(row.times).toEqual(times);
    expect(row.valid_from).toBe("2026-12-01");

    expect((await anon().from("prayer_schedules").select("*").eq("id", row.id)).data).toEqual([]);
    const pub = await imamDb.from("prayer_schedules").update({ status: "published", approved_by: imam, approved_at: new Date().toISOString() }).eq("id", row.id);
    expect(pub.error?.message ?? null).toBeNull();
    const seen = await anon().from("prayer_schedules").select("id,label,status").eq("id", row.id).maybeSingle();
    expect(seen.data).toEqual({ id: row.id, label: "December", status: "published" });
  });

  test("editor cannot write prayer times; the refusal maps to a plain message", async () => {
    const r = await as(editor).from("prayer_schedules").insert({ label: "Hack", times: {}, status: "draft" });
    expect(r.error).not.toBeNull();
    expect(dbError(r.error!.message).error).toMatch(/not permitted/i);
    const a = await anon().from("mosque_settings").update({ ramadan_mode: true }).eq("id", 1);
    const s = await owner().from("mosque_settings").select("ramadan_mode").eq("id", 1).single();
    expect(a.error !== null || s.data.ramadan_mode === false).toBe(true);
    expect(s.data.ramadan_mode).toBe(false);
  });

  test("filters, ordering, paging and counts", async () => {
    const sadb = as(sa);
    const list = await sadb.from("audit_logs").select("id, action, created_at").order("created_at", { ascending: false }).limit(3);
    expect(list.error).toBeNull();
    expect(Array.isArray(list.data)).toBe(true);
    const c = await sadb.from("profiles").select("id", { count: "exact", head: true });
    expect(c.count).toBeGreaterThanOrEqual(3);
    const r = await sadb.from("profiles").select("username").in("username", ["imam.q", "editor.q"]).order("username");
    expect(r.data).toEqual([{ username: "editor.q" }, { username: "imam.q" }]);
    const nn = await sadb.from("profiles").select("username").not("last_login_at", "is", null);
    expect(nn.error).toBeNull();
    const isn = await sadb.from("notifications").select("id").eq("user_id", sa).is("read_at", null);
    expect(isn.error).toBeNull();
    const pg = await sadb.from("profiles").select("username").order("username").range(1, 1);
    expect(pg.data).toHaveLength(1);
    const like = await sadb.from("profiles").select("username").ilike("username", "%IMAM%");
    expect(like.data).toEqual([{ username: "imam.q" }]);
    expect((await sadb.from("profiles").select("nope")).error?.message).toMatch(/does not exist/);
    expect((await sadb.from("profiles; drop table x").select("*")).error).not.toBeNull();
  });

  test("an imam cannot read the audit log or user list beyond what RLS allows", async () => {
    const logs = await as(imam).from("audit_logs").select("*");
    expect(logs.data ?? []).toEqual([]);
  });

  test("rpc: jsonb, set-returning and void functions", async () => {
    const sadb = as(sa);
    expect((await sadb.rpc("my_admin_context")).data).toMatchObject({ username: SETUP_USERNAME });
    const totals = await as(sa).rpc("finance_totals", { p_from: "2026-01-01", p_to: "2026-12-31" });
    expect(totals.error).toBeNull();
    expect(Array.isArray(totals.data)).toBe(true);
    expect((await sadb.rpc("mark_notifications_read")).error).toBeNull();
    expect((await anon().rpc("my_admin_context")).data).toBeNull();
    expect((await sadb.rpc("no_such_function")).error).not.toBeNull();
    const perms = await sadb.rpc("admin_set_permissions", { p_user: editor, p_keys: ["gallery:view", "gallery:create", "gallery:edit", "gallery:delete"] });
    expect(perms.error).toBeNull();
  });

  test("file storage: staff upload, private until the photo is published", async () => {
    const ed = as(editor);
    const bytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
    const up = await ed.storage.from("media").upload("exterior/test.jpg", bytes, { contentType: "image/jpeg" });
    expect(up.error).toBeNull();
    const bad = await ed.storage.from("media").upload("exterior/x.svg", Buffer.from("<svg/>"), { contentType: "image/svg+xml" });
    expect(bad.error?.message).toMatch(/not allowed/);
    expect((await anon().storage.from("media").upload("exterior/y.jpg", bytes, { contentType: "image/jpeg" })).error).not.toBeNull();

    const staff = await ed.storage.from("media").createSignedUrls(["exterior/test.jpg"], 60);
    expect(staff.data[0].signedUrl).toBe("/api/files/media/exterior/test.jpg");
    const pub = await anon().storage.from("media").createSignedUrls(["exterior/test.jpg"], 60);
    expect(pub.data[0].signedUrl).toBeNull();
    // receipts are never visible to gallery staff
    expect((await ed.storage.from("finance").upload("donations/r.pdf", Buffer.from("%PDF-1.4"), { contentType: "application/pdf" })).error).not.toBeNull();
  });
});

describe("migration runner", () => {
  test("re-running applies nothing and keeps data", async () => {
    const applied = await pgliteRunner(db.pg).transaction((tx) => applyMigrations(tx, loadSqlFiles(root)));
    expect(applied).toEqual([]);
    expect(await hasAnyAccount()).toBe(true);
  });
  test("a changed seed is re-applied (it is idempotent)", async () => {
    const files = loadSqlFiles(root).map((f) => (f.name === "seed.sql" ? { ...f, sql: f.sql + "\n-- changed\n" } : f));
    const applied = await pgliteRunner(db.pg).transaction((tx) => applyMigrations(tx, files));
    expect(applied).toEqual(["seed.sql"]);
  });
});

test("public content loads in one anonymous transaction with no missing sections", async () => {
  const runner = pgliteRunner(db.pg);
  let transactions = 0;
  setRunnerForTests({ transaction(fn) { transactions++; return runner.transaction(fn); } });
  try {
    const rows = await publicRows();
    expect(Object.values(rows).filter((row) => row.error)).toEqual([]);
    expect(transactions).toBe(1);
    expect(rows.settings.data.id).toBe(1);
    expect(rows.ann.data).toEqual((await anon().from("announcements").select("*").order("published_at", { ascending: false }).limit(20)).data);
  } finally {
    setRunnerForTests(runner);
  }
});
