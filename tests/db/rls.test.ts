/**
 * Privilege-escalation tests against the real migrations in PGlite.
 * Each test acts through the API roles (anon / authenticated) with JWT claims,
 * exactly as Supabase's PostgREST would, so Row Level Security, triggers and
 * security-definer functions are all exercised.
 */
import { beforeAll, describe, expect, test } from "vitest";
import { createDb, type Db } from "./harness";
import { MODULE_ACTIONS, MODULES, SUPER_ADMIN_ONLY, templatePermissions } from "@/lib/permissions";

let db: Db;
let sa: string, imam: string, treasurer: string, treasurer2: string, editor: string;
const u = (sub: string, extra: { aal?: "aal1" | "aal2"; iat?: number } = {}) => ({ role: "authenticated" as const, sub, ...extra });
const denied = /42501|permission denied|not authorised|row-level security|Super Admin only|reserved|cannot|requires|created by you/i;

beforeAll(async () => {
  db = await createDb();
  sa = await db.provision("superadmin", "super_admin");
  imam = await db.provision("imam1", "imam");
  treasurer = await db.provision("treasurer1", "treasurer");
  treasurer2 = await db.provision("treasurer2", "treasurer");
  editor = await db.provision("editor1", "editor");
  // one verified donation with private donor data
  const [{ id }] = await db.as<{ id: string }>(u(treasurer),
    `select jamia.record_donation(null, 50000, current_date - 1, 'cash', 'R-1', 'Private Donor', '+91 90000 00000', false) as id`);
  await db.as(u(treasurer2), `select jamia.verify_finance_record('donations', $1)`, [id]);
});

describe("catalogue stays in sync with src/lib/permissions.ts", () => {
  test("every module × action exists in the database", async () => {
    const rows = await db.root<{ module: string; action: string; super_admin_only: boolean }>(`select * from jamia.permissions`);
    const dbKeys = rows.map((r) => `${r.module}:${r.action}`).sort();
    const tsKeys = MODULES.flatMap((m) => MODULE_ACTIONS[m].map((a) => `${m}:${a}`)).sort();
    expect(dbKeys).toEqual(tsKeys);
    for (const r of rows) expect(r.super_admin_only).toBe(SUPER_ADMIN_ONLY.includes(r.module as never));
  });
  test("designation templates match", async () => {
    for (const d of ["imam", "treasurer", "editor"] as const) {
      const rows = await db.root<{ k: string }>(`select module || ':' || action k from jamia.role_permission_templates where role_key = $1`, [d]);
      expect(rows.map((r) => r.k).sort()).toEqual(templatePermissions(d).sort());
    }
  });
});

describe("finances stay private", () => {
  test("Editor cannot read donations", async () => {
    const rows = await db.as(u(editor), `select * from jamia.donations`);
    expect(rows).toHaveLength(0);
    await expect(db.as(u(editor), `select * from jamia.finance_totals('2000-01-01', '2100-01-01')`)).rejects.toThrow(denied);
  });
  test("Imam cannot read donations or expenses", async () => {
    expect(await db.as(u(imam), `select * from jamia.donations`)).toHaveLength(0);
    expect(await db.as(u(imam), `select * from jamia.expenses`)).toHaveLength(0);
  });
  test("anonymous visitors cannot read donations", async () => {
    expect(await db.as({ role: "anon" }, `select * from jamia.donations`)).toHaveLength(0);
  });
  test("Treasurer can read donations and verified totals", async () => {
    expect(await db.as(u(treasurer), `select id from jamia.donations`)).toHaveLength(1);
    const [t] = await db.as<{ verified_donations_paise: string }>(u(treasurer), `select * from jamia.finance_totals('2000-01-01', '2100-01-01')`);
    expect(Number(t.verified_donations_paise)).toBe(50000);
  });
  test("Editor cannot record a donation (direct insert or RPC)", async () => {
    await expect(db.as(u(editor), `insert into jamia.donations(amount_paise, received_on, method, recorded_by) values (100, current_date, 'cash', $1)`, [editor])).rejects.toThrow(denied);
    await expect(db.as(u(editor), `select jamia.record_donation(null, 100, current_date, 'cash')`)).rejects.toThrow(denied);
  });
  test("audit log never contains donor name or contact", async () => {
    const rows = await db.root<{ changes: string }>(`select changes::text from jamia.audit_logs where table_name = 'donations'`);
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) expect(r.changes ?? "").not.toMatch(/Private Donor|90000/);
  });
});

describe("Super-Admin-only powers", () => {
  test("Imam cannot grant permissions (RPC)", async () => {
    await expect(db.as(u(imam), `select jamia.admin_set_permissions($1, array['donations:view'])`, [editor])).rejects.toThrow(denied);
  });
  test("Imam cannot grant permissions (direct insert into user_permissions)", async () => {
    await expect(db.as(u(imam), `insert into jamia.user_permissions(user_id, module, action) values ($1, 'donations', 'view')`, [imam])).rejects.toThrow(denied);
    const rows = await db.root(`select 1 from jamia.user_permissions where user_id = $1 and module = 'donations'`, [imam]);
    expect(rows).toHaveLength(0);
  });
  test("nobody can change their own designation or make themselves Super Admin", async () => {
    await expect(db.as(u(imam), `insert into jamia.user_roles(user_id, role_key) values ($1, 'super_admin') on conflict (user_id) do update set role_key = 'super_admin'`, [imam])).rejects.toThrow(denied);
    await expect(db.as(u(imam), `update jamia.user_roles set role_key = 'super_admin' where user_id = $1`, [imam])).resolves.toEqual([]);
    const [r] = await db.root<{ role_key: string }>(`select role_key from jamia.user_roles where user_id = $1`, [imam]);
    expect(r.role_key).toBe("imam");
    await expect(db.as(u(sa), `select jamia.admin_set_designation($1, 'imam')`, [sa])).rejects.toThrow(denied);
  });
  test("Imam cannot edit profiles (e.g. un-suspend or clear forced password change)", async () => {
    const rows = await db.as(u(imam), `update jamia.profiles set must_change_password = false, status = 'active' where id = $1 returning id`, [editor]);
    expect(rows).toHaveLength(0);
  });
  test("Super-Admin-only modules can never be granted, even by the Super Admin", async () => {
    await expect(db.as(u(sa), `select jamia.admin_set_permissions($1, array['users:view'])`, [editor])).rejects.toThrow(denied);
    await expect(db.as(u(sa), `select jamia.admin_set_permissions($1, array['audit_logs:view'])`, [editor])).rejects.toThrow(denied);
    await expect(db.root(`insert into jamia.user_permissions(user_id, module, action) values ($1, 'security', 'view')`, [editor])).rejects.toThrow(/reserved/);
  });
  test("only the Super Admin can read the audit log and the user list", async () => {
    expect(await db.as(u(editor), `select * from jamia.audit_logs`)).toHaveLength(0);
    expect(await db.as(u(treasurer), `select * from jamia.profiles`)).toHaveLength(1); // only themselves
    expect((await db.as(u(sa), `select * from jamia.audit_logs`)).length).toBeGreaterThan(0);
    expect(await db.as(u(sa), `select * from jamia.profiles`)).toHaveLength(5);
  });
  test("Super Admin can grant and the grant works immediately", async () => {
    await db.as(u(sa), `select jamia.admin_set_permissions($1, array['overview:view','gallery:view','expenses:view'])`, [editor]);
    expect(await db.as(u(editor), `select * from jamia.expenses`)).toEqual([]); // allowed now (empty table)
    const [{ ok }] = await db.as<{ ok: boolean }>(u(editor), `select jamia.has_perm('expenses', 'view') ok`);
    expect(ok).toBe(true);
    // restore the Editor template
    await db.as(u(sa), `select jamia.admin_set_designation($1, 'editor', true)`, [editor]);
  });
});

describe("immediate denial", () => {
  test("revoked permission is denied on the very next query", async () => {
    const t = await db.provision("treasurer3", "treasurer");
    expect(await db.as(u(t), `select id from jamia.donations`)).toHaveLength(1);
    await db.as(u(sa), `select jamia.admin_set_permissions($1, array['overview:view','expenses:view'])`, [t]);
    // same (still valid) JWT, next request:
    expect(await db.as(u(t), `select id from jamia.donations`)).toHaveLength(0);
    await expect(db.as(u(t), `select jamia.record_donation(null, 100, current_date, 'cash')`)).rejects.toThrow(denied);
  });
  test("suspended user is denied everything", async () => {
    const t = await db.provision("treasurer4", "treasurer");
    const iat = Math.floor(Date.now() / 1000) - 60;
    expect(await db.as(u(t, { iat }), `select id from jamia.donations`)).toHaveLength(1);
    await db.as(u(sa), `select jamia.admin_set_status($1, 'suspended')`, [t]);
    expect(await db.as(u(t, { iat }), `select id from jamia.donations`)).toHaveLength(0);
    // even a brand-new token is denied while suspended
    expect(await db.as(u(t, { iat: Math.floor(Date.now() / 1000) + 5 }), `select id from jamia.donations`)).toHaveLength(0);
    const [{ ctx }] = await db.as<{ ctx: { status: string } }>(u(t), `select jamia.my_admin_context() ctx`);
    expect(ctx.status).toBe("suspended");
    // sessions were killed
    expect(await db.root(`select 1 from jamia_auth.sessions where user_id = $1`, [t])).toHaveLength(0);
  });
  test("revoked sessions: tokens issued before the revocation are denied, new sign-ins work", async () => {
    const e = await db.provision("editor2", "editor");
    const oldIat = Math.floor(Date.now() / 1000) - 120;
    await db.root(`insert into jamia_auth.sessions(user_id) values ($1)`, [e]);
    const ok1 = await db.as<{ ok: boolean }>(u(e, { iat: oldIat }), `select jamia.has_perm('gallery', 'view') ok`);
    expect(ok1[0].ok).toBe(true);
    await db.as(u(sa), `select jamia.admin_revoke_sessions($1)`, [e]);
    const ok2 = await db.as<{ ok: boolean }>(u(e, { iat: oldIat }), `select jamia.has_perm('gallery', 'view') ok`);
    expect(ok2[0].ok).toBe(false);
    expect(await db.root(`select 1 from jamia_auth.sessions where user_id = $1`, [e])).toHaveLength(0);
    const ok3 = await db.as<{ ok: boolean }>(u(e, { iat: Math.floor(Date.now() / 1000) + 5 }), `select jamia.has_perm('gallery', 'view') ok`);
    expect(ok3[0].ok).toBe(true);
  });
  test("user who has not changed the temporary password has no access", async () => {
    const e = await db.provision("editor3", "editor", { mustChange: true });
    const [{ ok }] = await db.as<{ ok: boolean }>(u(e), `select jamia.has_perm('gallery', 'view') ok`);
    expect(ok).toBe(false);
    await db.as({ role: "service_role" }, `select jamia.service_complete_password_change($1)`, [e]);
    const [{ ok: ok2 }] = await db.as<{ ok: boolean }>(u(e), `select jamia.has_perm('gallery', 'view') ok`);
    expect(ok2).toBe(true);
  });
  test("MFA-required account is denied at aal1 and allowed at aal2", async () => {
    const t = await db.provision("treasurer5", "treasurer");
    await db.as(u(sa), `select jamia.admin_update_profile($1, 'Treasurer Five', true)`, [t]);
    expect(await db.as(u(t, { aal: "aal1" }), `select id from jamia.donations`)).toHaveLength(0);
    expect(await db.as(u(t, { aal: "aal2" }), `select id from jamia.donations`)).toHaveLength(1);
  });
  test("an authenticated user without a provisioned profile has nothing", async () => {
    const stranger = "00000000-0000-4000-8000-000000000001";
    await db.root(`insert into jamia_auth.users(id, email) values ($1, 'stranger@example.com')`, [stranger]);
    expect(await db.root(`select 1 from jamia.profiles where id = $1`, [stranger])).toHaveLength(0);
    const [{ ok }] = await db.as<{ ok: boolean }>(u(stranger), `select jamia.has_perm('overview', 'view') ok`);
    expect(ok).toBe(false);
  });
  test("service-only functions are not callable from the browser roles", async () => {
    await expect(db.as(u(editor), `select jamia.service_complete_password_change($1)`, [editor])).rejects.toThrow(/permission denied/);
    await expect(db.as({ role: "anon" }, `select jamia.service_login_attempt('x', 5, 60)`)).rejects.toThrow(/permission denied/);
  });
});

describe("finance ledger is immutable with a correction trail", () => {
  test("records cannot be edited or deleted, even by the Super Admin", async () => {
    const [{ id }] = await db.as<{ id: string }>(u(treasurer), `select id from jamia.donations limit 1`);
    await expect(db.root(`update jamia.donations set amount_paise = 1 where id = $1`, [id])).rejects.toThrow(/immutable/);
    await expect(db.root(`delete from jamia.donations where id = $1`, [id])).rejects.toThrow(/cannot be deleted/);
    expect(await db.as(u(sa), `update jamia.donations set amount_paise = 1 where id = $1 returning id`, [id])).toHaveLength(0);
  });
  test("you cannot verify your own entry (four-eyes)", async () => {
    const [{ id }] = await db.as<{ id: string }>(u(treasurer), `select jamia.record_expense('Electricity', 'Monthly bill', 120000, current_date - 2) id`);
    await expect(db.as(u(treasurer), `select jamia.verify_finance_record('expenses', $1)`, [id])).rejects.toThrow(/yourself/);
    await db.as(u(treasurer2), `select jamia.verify_finance_record('expenses', $1)`, [id]);
  });
  test("a correction creates a new row and supersedes the old one", async () => {
    const [{ id }] = await db.as<{ id: string }>(u(treasurer), `select jamia.record_donation(null, 1000, current_date - 3, 'upi', 'UPI-9') id`);
    const [{ nid }] = await db.as<{ nid: string }>(u(treasurer2), `select jamia.correct_donation($1, 10000, current_date - 3, 'upi', 'UPI-9', 'Typo in amount') nid`, [id]);
    const rows = await db.as<{ id: string; superseded_by: string | null; correction_of: string | null }>(u(treasurer),
      `select id, superseded_by, correction_of from jamia.donations where id in ($1, $2)`, [id, nid]);
    expect(rows.find((r) => r.id === id)?.superseded_by).toBe(nid);
    expect(rows.find((r) => r.id === nid)?.correction_of).toBe(id);
    await expect(db.as(u(treasurer2), `select jamia.correct_donation($1, 5, current_date, 'upi', null, 'again please')`, [id])).rejects.toThrow(/no longer current/);
  });
  test("financial report: creator cannot approve; Treasurer cannot publish by default", async () => {
    const [{ id }] = await db.as<{ id: string }>(u(treasurer), `select jamia.generate_financial_report('monthly', current_date - 30, current_date) id`);
    await expect(db.as(u(treasurer), `select jamia.approve_financial_report($1)`, [id])).rejects.toThrow(denied);
    await db.as(u(treasurer2), `select jamia.approve_financial_report($1)`, [id]);
    await expect(db.as(u(treasurer2), `select jamia.publish_financial_report($1)`, [id])).rejects.toThrow(denied);
    await db.as(u(sa), `select jamia.publish_financial_report($1)`, [id]);
    // public summary is still hidden until the committee switches it on
    expect(await db.as({ role: "anon" }, `select * from jamia.public_financial_summary()`)).toHaveLength(0);
    await db.as(u(sa), "update jamia.mosque_settings set publish_financial_summary = true where id = 1");
    const summaries = await db.as({ role: "anon" }, "select * from jamia.public_financial_summary()");
    expect(summaries).toHaveLength(1);
    expect(Object.keys(summaries[0]).sort()).toEqual([
      "period_end", "period_start", "published_at", "total_donations_paise", "total_expenses_paise",
    ]);
    await db.as(u(sa), "update jamia.mosque_settings set publish_financial_summary = false where id = 1");
  });
});

describe("content workflow and public site", () => {
  test("Editor drafts and publishes an announcement; public sees only published", async () => {
    const [{ id }] = await db.as<{ id: string }>(u(editor),
      `insert into jamia.announcements(title, body) values ('{"en":"Test"}', '{"en":"Body"}') returning id`);
    expect(await db.as({ role: "anon" }, `select id from jamia.announcements where id = $1`, [id])).toHaveLength(0);
    await db.as(u(editor), `update jamia.announcements set status = 'published', published_at = now() - interval '1 minute' where id = $1`, [id]);
    expect(await db.as({ role: "anon" }, `select id from jamia.announcements where id = $1`, [id])).toHaveLength(1);
    const versions = await db.as(u(editor), `select version from jamia.content_versions where record_id = $1 order by version`, [id]);
    expect(versions.length).toBe(2);
  });
  test("homepage popup settings follow the publication and expiry rules", async () => {
    const [{ id }] = await db.as<{ id: string }>(u(editor),
      `insert into jamia.announcements(title,body,image_id,show_popup,published_at)
       values ('{"en":"Notice"}','{"en":"Details"}','exterior-day',true,now()-interval '2 hours') returning id`);
    const read = () => db.as({ role: "anon" }, "select image_id,show_popup from jamia.announcements where id=$1", [id]);
    expect(await read()).toEqual([]);
    await db.as(u(editor), "update jamia.announcements set status='published' where id=$1", [id]);
    expect(await read()).toEqual([{ image_id: "exterior-day", show_popup: true }]);
    await db.as(u(editor), "update jamia.announcements set expires_at=now()-interval '1 hour' where id=$1", [id]);
    expect(await read()).toEqual([]);
  });

  test("Editor cannot post a religious announcement; Imam can", async () => {
    await expect(db.as(u(editor), `insert into jamia.announcements(category, title, body) values ('religious', '{"en":"x"}', '{"en":"y"}')`)).rejects.toThrow(denied);
    await db.as(u(imam), `insert into jamia.announcements(category, title, body) values ('religious', '{"en":"Jumu''ah"}', '{"en":"..."}')`);
  });
  test("Editor cannot publish prayer times; Imam needs approval stamp to publish", async () => {
    await expect(db.as(u(editor), `insert into jamia.prayer_schedules(label) values ('x')`)).rejects.toThrow(denied);
    const [{ id }] = await db.as<{ id: string }>(u(imam), `insert into jamia.prayer_schedules(label) values ('Winter') returning id`);
    await db.as(u(imam), `update jamia.prayer_schedules set approved_by = $2, status = 'published' where id = $1`, [id, imam]);
    expect(await db.as({ role: "anon" }, `select id from jamia.prayer_schedules where id = $1`, [id])).toHaveLength(1);
  });
  test("an editor without publish permission cannot publish", async () => {
    const e = await db.provision("editor4", "editor");
    await db.as(u(sa), `select jamia.admin_set_permissions($1, array['announcements:view','announcements:create','announcements:edit'])`, [e]);
    const [{ id }] = await db.as<{ id: string }>(u(e), `insert into jamia.announcements(title, body) values ('{"en":"a"}', '{"en":"b"}') returning id`);
    await expect(db.as(u(e), `update jamia.announcements set status = 'published', published_at = now() where id = $1`, [id])).rejects.toThrow(denied);
  });
  test("a photo cannot be published until photographer permission is recorded", async () => {
    await expect(db.as(u(editor), `insert into jamia.media_assets(storage_path, alt_text, category, credit, status) values ('a.jpg', 'A test photo', 'exterior', 'Someone', 'published')`)).rejects.toThrow(/check constraint|violates/);
  });
});

describe("published admin content", () => {
  const anon = { role: "anon" } as const;

  test("draft pages and unreviewed translations stay private", async () => {
    const [{ id }] = await db.as<{ id: string }>(u(editor),
      "insert into jamia.content_pages (slug, locale, title) values ('test-page', 'en', 'Test page') returning id");
    const [{ id: translation }] = await db.as<{ id: string }>(u(editor),
      "insert into jamia.translations (locale, key, value) values ('en', 'hero.titleDay', 'Reviewed heading') returning id");
    expect(await db.as(anon, "select title from jamia.content_pages where id = $1", [id])).toEqual([]);
    expect(await db.as(anon, "select value from jamia.translations where id = $1", [translation])).toEqual([]);
    await db.as(u(editor), "update jamia.content_pages set status = 'published' where id = $1", [id]);
    await db.as(u(editor), "update jamia.translations set reviewed = true where id = $1", [translation]);
    expect(await db.as(anon, "select title from jamia.content_pages where id = $1", [id])).toEqual([{ title: "Test page" }]);
    expect(await db.as(anon, "select value from jamia.translations where id = $1", [translation])).toEqual([{ value: "Reviewed heading" }]);

    const reviewer = await db.provision("translation.draft", "editor");
    await db.root("delete from jamia.user_permissions where user_id = $1 and module = 'translations' and action = 'approve'", [reviewer]);
    await expect(db.as(u(reviewer), "update jamia.translations set value = 'Unreviewed heading' where id = $1", [translation])).rejects.toThrow(denied);
    expect(await db.as(anon, "select value from jamia.translations where id = $1", [translation])).toEqual([{ value: "Reviewed heading" }]);
  });

  test("committee publication exposes names with consent while keeping phone numbers private", async () => {
    const [{ id }] = await db.as<{ id: string }>(u(sa),
      "insert into jamia.committee_members (full_name, position, phone) values ('Test Member', 'Secretary', '+91 90000 00000') returning id");
    expect(await db.as(anon, "select full_name from jamia.committee_members where id = $1", [id])).toEqual([]);
    await db.as(u(sa), "update jamia.committee_members set consent_to_publish = true, show_publicly = true where id = $1", [id]);
    expect(await db.as(anon, "select full_name, position from jamia.committee_members where id = $1 order by sort_order", [id]))
      .toEqual([{ full_name: "Test Member", position: "Secretary" }]);
    await expect(db.as(anon, "select phone from jamia.committee_members where id = $1", [id])).rejects.toThrow(denied);
    expect(await db.as(u(editor), "select phone from jamia.committee_members where id = $1", [id])).toEqual([]);
  });
});


test("notifications require their assigned permissions and remain private to their recipient", async () => {
  const recipient = await db.provision("notification.user", "editor");
  const [{ id }] = await db.root<{ id: number }>(
    "insert into jamia.notifications (user_id, title) values ($1, 'Private message') returning id", [recipient]);
  expect(await db.as(u(editor), "select id from jamia.notifications where id = $1", [id])).toEqual([]);
  expect(await db.as(u(recipient), "select id from jamia.notifications where id = $1", [id])).toHaveLength(1);
  await db.root("delete from jamia.user_permissions where user_id = $1 and module = 'notifications' and action = 'edit'", [recipient]);
  await expect(db.as(u(recipient), "select jamia.mark_notifications_read()")).rejects.toThrow(denied);
  await db.root("delete from jamia.user_permissions where user_id = $1 and module = 'notifications'", [recipient]);
  expect(await db.as(u(recipient), "select id from jamia.notifications where id = $1", [id])).toEqual([]);
});

describe("prayer one-day changes (prayer_overrides)", () => {
  test("Imam can publish a one-day change; the public sees only published ones; Editor cannot write", async () => {
    await db.as(u(imam, { aal: "aal2" }), `insert into jamia.prayer_overrides(date, prayer, adhan, jamaat, status) values ('2026-12-11', 'jumuah', '12:30', '13:15', 'published')`);
    await db.as(u(imam, { aal: "aal2" }), `insert into jamia.prayer_overrides(date, prayer, jamaat, status) values ('2026-12-12', 'asr', '16:30', 'draft')`);
    const pub = await db.as<{ prayer: string }>({ role: "anon" }, `select prayer from jamia.prayer_overrides order by date`);
    expect(pub.map((r) => r.prayer)).toEqual(["jumuah"]);
    await expect(db.as(u(editor, { aal: "aal2" }), `insert into jamia.prayer_overrides(date, prayer, jamaat, status) values ('2026-12-13', 'isha', '20:00', 'draft')`)).rejects.toThrow(denied);
  });
});
