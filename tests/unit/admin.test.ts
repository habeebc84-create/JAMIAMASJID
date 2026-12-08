import { describe, expect, it } from "vitest";
import { amountSchema, GENERIC_MODULES, isoToIstLocal, istLocalToIso, parseForm } from "@/lib/admin/modules";
import {
  accountGate, ADMIN_ROUTES, can, DEFAULT_MODULES, MODULES, passwordProblems, routeDecision, sanitizeGrants,
  SUPER_ADMIN_ONLY, templatePermissions, visibleRoutes, type AdminIdentity, type Designation,
} from "@/lib/permissions";
import { matchLocale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";

const fd = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};

describe("admin form validation", () => {
  const events = GENERIC_MODULES.events!.fields;
  it("accepts a valid event", () => {
    const r = parseForm(events, fd({ slug: "friday-talk", category: "friday", "title.en": "Talk", "description.en": "Desc", starts_at: "2026-12-04T13:30", status: "draft" }));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data.starts_at).toBe("2026-12-04T08:00:00.000Z");
  });
  it("rejects bad slug, unknown category and missing English title", () => {
    const r = parseForm(events, fd({ slug: "Bad Slug!", category: "party", "title.te": "x", "description.en": "d", starts_at: "2026-12-04T13:30", status: "published" }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["category", "slug", "title"]);
  });
  it("rejects end before start", () => {
    const r = parseForm(events, fd({ slug: "a", category: "eid", "title.en": "t", "description.en": "d", starts_at: "2026-12-04T13:30", ends_at: "2026-12-04T10:00", status: "draft" }));
    expect(r.ok).toBe(false);
  });
  it("validates prayer time inputs and keeps blanks as unconfirmed", () => {
    const f = GENERIC_MODULES.prayers!.fields;
    const ok = parseForm(f, fd({ label: "Winter", "times.fajr.jamaat": "05:30", status: "draft" }));
    expect(ok.ok).toBe(true);
    if (ok.ok) expect((ok.data.times as Record<string, { jamaat: string | null; adhan: string | null }>).asr).toEqual({ adhan: null, jamaat: null });
    const bad = parseForm(f, fd({ label: "Winter", "times.fajr.jamaat": "5.30am", status: "draft" }));
    expect(bad.ok).toBe(false);
  });
  it("blocks publishing a committee member without consent", () => {
    const r = parseForm(GENERIC_MODULES.committee!.fields, fd({ full_name: "Test Person", position: "Member", show_publicly: "on" }));
    expect(r.ok).toBe(false);
  });
  it("enforces max lengths", () => {
    const r = parseForm(GENERIC_MODULES.events!.fields, fd({ slug: "a", category: "eid", "title.en": "x".repeat(201), "description.en": "d", starts_at: "2026-12-04T13:30", status: "draft" }));
    expect(r.ok).toBe(false);
  });
});

describe("prayer timetable admin", () => {
  const f = GENERIC_MODULES.prayers!.fields;
  it("rejects a Jamaat earlier than its Adhan", () => {
    const r = parseForm(f, fd({ label: "Winter", "times.asr.adhan": "16:15", "times.asr.jamaat": "16:00", status: "draft" }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.times).toMatch(/Asr: Jamaat cannot be before Adhan/);
  });
  it("accepts times with seconds (as stored by Postgres) and keeps HH:MM", () => {
    const r = parseForm(f, fd({ label: "Winter", "times.fajr.adhan": "05:05:00", "times.fajr.jamaat": "05:30:00", taraweeh_time: "20:15:00", status: "draft" }));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect((r.data.times as Record<string, unknown>).fajr).toEqual({ adhan: "05:05", jamaat: "05:30" });
      expect(r.data.taraweeh_time).toBe("20:15");
    }
  });
  it("rejects valid-to before valid-from", () => {
    const r = parseForm(f, fd({ label: "Winter", valid_from: "2026-12-31", valid_to: "2026-12-01", status: "draft" }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.valid_to).toBeTruthy();
  });
  it("one-day changes: date and prayer required, Jamaat not before Adhan", () => {
    const o = GENERIC_MODULES.prayer_overrides!;
    expect(o.table).toBe("prayer_overrides");
    expect(o.module).toBe("prayers");
    const ok = parseForm(o.fields, fd({ date: "2026-12-11", prayer: "jumuah", adhan: "12:30", jamaat: "13:15", status: "published" }));
    expect(ok.ok).toBe(true);
    const missing = parseForm(o.fields, fd({ status: "draft" }));
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(Object.keys(missing.errors).sort()).toEqual(["date", "prayer"]);
    const order = parseForm(o.fields, fd({ date: "2026-12-11", prayer: "asr", adhan: "16:30", jamaat: "16:10", status: "draft" }));
    expect(order.ok).toBe(false);
    const bad = parseForm(o.fields, fd({ date: "2026-12-11", prayer: "sehri", status: "draft" }));
    expect(bad.ok).toBe(false);
  });
});

describe("amounts (no negative or zero values)", () => {
  it("converts rupees to paise", () => expect(amountSchema.parse("500.5")).toBe(50050));
  it("rejects negative, zero and junk", () => {
    for (const v of ["-5", "0", "abc", "1e5", "10.555"]) expect(amountSchema.safeParse(v).success).toBe(false);
  });
});

describe("IST datetime inputs", () => {
  it("round-trips", () => {
    const iso = istLocalToIso("2026-12-01T00:15")!;
    expect(iso).toBe("2026-11-30T18:45:00.000Z");
    expect(isoToIstLocal(iso)).toBe("2026-12-01T00:15");
  });
});

const who = (designation: Designation | null, extra: Partial<AdminIdentity> = {}): AdminIdentity => ({
  userId: "u1", username: "user1", fullName: "User One", designation, status: "active", mustChangePassword: false,
  sessionValid: true, mfaRequired: false, aal: "aal1",
  permissions: designation && designation !== "super_admin" ? templatePermissions(designation) : [], ...extra,
});

describe("permissions: default access matrix from the spec", () => {
  const matrix: [string, Designation[]][] = [
    ["overview", ["super_admin", "imam", "treasurer", "editor"]],
    ["prayers", ["super_admin", "imam"]],
    ["donations", ["super_admin", "treasurer"]],
    ["expenses", ["super_admin", "treasurer"]],
    ["reports", ["super_admin", "treasurer"]],
    ["gallery", ["super_admin", "editor"]],
    ["religious_content", ["super_admin", "imam"]],
    ["education", ["super_admin", "imam"]],
    ["content", ["super_admin", "editor"]],
    ["announcements", ["super_admin", "editor"]],
    ["events", ["super_admin", "editor"]],
    ["translations", ["super_admin", "editor"]],
    ["users", ["super_admin"]],
    ["security", ["super_admin"]],
    ["audit_logs", ["super_admin"]],
  ];
  for (const [m, allowed] of matrix) {
    it(`${m}: ${allowed.join(", ")}`, () => {
      for (const d of ["super_admin", "imam", "treasurer", "editor"] as Designation[]) {
        expect(can(who(d), m as (typeof MODULES)[number], "view")).toBe(allowed.includes(d));
      }
    });
  }
  it("treasurer template cannot publish reports (four-eyes)", () => {
    expect(can(who("treasurer"), "reports", "publish")).toBe(false);
    expect(can(who("treasurer"), "reports", "export")).toBe(true);
  });
  it("defaults cover every designation", () => expect(Object.keys(DEFAULT_MODULES).sort()).toEqual(["editor", "imam", "super_admin", "treasurer"]));
});

describe("permissions: custom grants and escalation protection", () => {
  it("a granted extra module works for a non-default designation", () => {
    const editor = who("editor", { permissions: [...templatePermissions("editor"), "prayers:view", "prayers:edit"] });
    expect(can(editor, "prayers", "edit")).toBe(true);
    expect(can(editor, "prayers", "publish")).toBe(false);
  });
  it("Super-Admin-only modules can never be granted, even if smuggled into the list", () => {
    const sneaky = who("editor", { permissions: ["users:view", "users:create", "security:edit", "audit_logs:view", "permissions:edit"] });
    for (const m of SUPER_ADMIN_ONLY) expect(can(sneaky, m, "view")).toBe(false);
    expect(sanitizeGrants(["users:create", "security:edit", "gallery:edit", "bogus:view", "gallery:launch", "overview:delete"])).toEqual(["gallery:edit", "gallery:view"]);
  });
  it("revoked permission is denied immediately", () => {
    const imam = who("imam", { permissions: [] });
    expect(can(imam, "prayers", "view")).toBe(false);
    expect(routeDecision(imam, "/admin/prayers")).toBe("denied");
  });
  it("suspension, forced password change, MFA and revoked sessions block everything", () => {
    expect(can(who("super_admin", { status: "suspended" }), "overview", "view")).toBe(false);
    expect(accountGate(who("imam", { mustChangePassword: true }))).toBe("change-password");
    expect(accountGate(who("treasurer", { mfaRequired: true, aal: "aal1" }))).toBe("mfa");
    expect(accountGate(who("treasurer", { mfaRequired: true, aal: "aal2" }))).toBe("ok");
    expect(routeDecision(who("editor", { sessionValid: false }), "/admin")).toBe("revoked");
    expect(accountGate(who(null))).toBe("no-designation");
  });
  it("actions that do not exist for a module are never allowed", () => {
    expect(can(who("super_admin"), "overview", "delete")).toBe(false);
    expect(can(who("treasurer"), "donations", "delete")).toBe(false);
  });
});

describe("admin routes", () => {
  it("has exactly the specified routes", () => {
    expect(ADMIN_ROUTES.map((r) => r.path).sort()).toEqual([
      "/admin", "/admin/announcements", "/admin/audit-logs", "/admin/content", "/admin/donations", "/admin/events",
      "/admin/expenses", "/admin/gallery", "/admin/permissions", "/admin/prayers", "/admin/reports", "/admin/settings", "/admin/users",
    ].sort());
  });
  it("each designation sees only its routes", () => {
    const paths = (d: Designation) => visibleRoutes(who(d)).map((r) => r.path);
    expect(paths("imam")).toEqual(["/admin", "/admin/prayers", "/admin/announcements", "/admin/content", "/admin/settings"]);
    expect(paths("treasurer")).toEqual(["/admin", "/admin/donations", "/admin/expenses", "/admin/reports", "/admin/settings"]);
    expect(paths("editor")).toEqual(["/admin", "/admin/announcements", "/admin/events", "/admin/content", "/admin/gallery", "/admin/settings"]);
    expect(paths("super_admin")).toHaveLength(ADMIN_ROUTES.length);
  });
  it("unknown and sub paths are guarded", () => {
    expect(routeDecision(who("editor"), "/admin/users/123")).toBe("denied");
    expect(routeDecision(who("editor"), "/admin/secret")).toBe("denied");
    expect(routeDecision(null, "/admin")).toBe("login");
  });
});

describe("password policy", () => {
  it("rejects weak passwords and ones containing the username", () => {
    expect(passwordProblems("short")).not.toHaveLength(0);
    expect(passwordProblems("alllowercase123")).toContain("upper- and lower-case letters");
    expect(passwordProblems("Imam.sample2026x", "imam.sample")).toContain("must not contain the username");
    expect(passwordProblems("Correct-Horse-42-Battery")).toEqual([]);
  });
});

describe("i18n", () => {
  it("matches Accept-Language", () => {
    expect(matchLocale("te-IN,te;q=0.9,en;q=0.8")).toBe("te");
    expect(matchLocale("fr-FR,fr;q=0.9")).toBe("en");
    expect(matchLocale("ur;q=0.5,ar;q=0.9")).toBe("ar");
  });
  it("falls back to English for missing keys in draft locales", () => {
    const te = getDictionary("te");
    expect(te.nav.home).toBe("హోమ్");
    expect(te.privacy.body1).toBe(getDictionary("en").privacy.body1);
  });
  it("every locale has the same key shape as English", () => {
    const keys = (o: object, p = ""): string[] => Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" ? keys(v, `${p}${k}.`) : [`${p}${k}`]));
    const en = keys(getDictionary("en")).sort();
    for (const l of ["te", "ur", "ar"] as const) expect(keys(getDictionary(l)).sort()).toEqual(en);
  });
});

import { csvCell, toCsv } from "@/lib/csv";
import { detectImageType } from "@/lib/admin/image";

describe("CSV export", () => {
  it("neutralises formula injection and quotes", () => {
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell('a,"b"')).toBe('"a,""b"""');
    expect(toCsv(["a"], [{ a: 1 }])).toBe("\uFEFFa\r\n1\r\n");
  });
});

describe("upload magic bytes", () => {
  const pad = (a: number[]) => new Uint8Array([...a, ...new Array(16).fill(0)]);
  it("detects real image types", () => {
    expect(detectImageType(pad([0xff, 0xd8, 0xff, 0xe0]))?.mime).toBe("image/jpeg");
    expect(detectImageType(pad([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))?.mime).toBe("image/png");
    expect(detectImageType(new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 ...."))?.mime).toBe("image/webp");
  });
  it("rejects SVG/HTML disguised as images", () => {
    expect(detectImageType(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'><script>"))).toBeNull();
    expect(detectImageType(new TextEncoder().encode("<!doctype html><html>"))).toBeNull();
  });
});

import { readFileSync } from "node:fs";
import { imageSize } from "@/lib/admin/image";

describe("image dimensions from headers", () => {
  it("reads the real masjid photos", () => {
    const s = imageSize(new Uint8Array(readFileSync("public/media/exterior-day.jpg")));
    expect(s).toEqual({ width: 913, height: 548 });
    for (const f of ["entrance-front.jpg", "gate-night.jpg", "doorway-interior.jpg"]) {
      const d = imageSize(new Uint8Array(readFileSync(`public/media/${f}`)));
      expect(d && d.width > 0 && d.height > 0).toBe(true);
    }
  });
  it("reads PNG headers", () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 2, 0, 0, 0, 1, 0, 8, 2]);
    expect(imageSize(png)).toEqual({ width: 512, height: 256 });
  });
});

describe("bundled photo production safety net", () => {
  it("hides permission-pending bundled photos only on production", async () => {
    const { bundledPhotoVisible } = await import("@/lib/data/media");
    const { MEDIA_REGISTER } = await import("@/lib/data/seed");
    const own = MEDIA_REGISTER.find((m) => m.id === "exterior-day")!;
    const pending = { ...MEDIA_REGISTER.find((m) => m.id !== "exterior-day")!, permission: "requested" as const };
    expect(bundledPhotoVisible(own, "production").src).toBe("/media/exterior-day.jpg");
    expect(bundledPhotoVisible(pending, "production").src).toBeNull();
    expect(bundledPhotoVisible(pending, undefined).src).not.toBeNull();
    expect(bundledPhotoVisible(pending, "preview").src).not.toBeNull();
    // missing file at build time -> placeholder, even when permission is granted
    expect(bundledPhotoVisible(own, "production", "/media/other.jpg").src).toBeNull();
    expect(bundledPhotoVisible(own, "production", "/media/exterior-day.jpg").src).toBe("/media/exterior-day.jpg");
    expect(bundledPhotoVisible(pending, "preview", "").src).toBeNull();
  });
  it("never carries the mockup credit", () => {
    return import("@/lib/data/seed").then(({ MEDIA_REGISTER }) => {
      expect(JSON.stringify(MEDIA_REGISTER).toLowerCase()).not.toContain("pattan");
    });
  });
});

describe("published dictionary translations", () => {
  it("overrides only existing strings without changing the cached dictionary", () => {
    const original = getDictionary("en");
    const overrides = JSON.parse('{"hero.titleDay":"Reviewed text","hero":"Invalid","constructor.prototype.polluted":"Invalid","hero.unknown":"Invalid"}');
    const translated = getDictionary("en", overrides);
    expect(translated.hero.titleDay).toBe("Reviewed text");
    expect(translated.hero).not.toHaveProperty("unknown");
    expect(getDictionary("en")).toEqual(original);
    expect(getDictionary("en").hero.titleDay).not.toBe("Reviewed text");
  });
});
