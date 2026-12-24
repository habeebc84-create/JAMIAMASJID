import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

/**
 * Admin UI in FIXTURE MODE (server started with JM_ADMIN_FIXTURES=1 and no DATABASE_URL):
 * sample accounts, sample permissions, every write refused. This exercises routing,
 * per-role navigation, server-side route guards, the permission matrix UI, exports'
 * permission checks, accessibility and Day/Night. It does NOT test a real database
 * (see tests/db — PGlite — and e2e/live-db.spec.ts for the real-database flow).
 */
const SHOTS = "screenshots/admin";

// The login limiter allows 20 attempts per IP per 15 minutes (in memory, so it persists across
// runs against the same server). Each sign-in therefore uses a fresh documentation-range test
// address; the server reads x-forwarded-for, as on Vercel.
let ipSeq = Math.floor(Math.random() * 60000);
const nextIp = () => { ipSeq += 1; return `198.18.${(ipSeq >> 8) & 255}.${ipSeq & 255}`; };

async function login(page: Page, username: string, ip = nextIp()) {
  await page.context().clearCookies({ name: "jm-fixture-user" });
  await page.setExtraHTTPHeaders({ "x-forwarded-for": ip });
  await page.goto("/admin/login");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password", { exact: true }).fill("fixture-mode-any");
  await page.getByRole("button", { name: /sign in/i }).click();
  if (!["nobody.here", "suspended.sample"].includes(username)) await page.waitForURL(/\/admin(\?.*)?$/);
}

async function navLinks(page: Page) {
  return page.getByRole("complementary", { name: "Sidebar" }).getByRole("link").allTextContents();
}

const ROLES = [
  { user: "superadmin", allowed: ["/admin/users", "/admin/permissions", "/admin/audit-logs", "/admin/donations", "/admin/gallery", "/admin/prayers"], denied: [] as string[] },
  { user: "imam.sample", allowed: ["/admin/prayers", "/admin/announcements", "/admin/content"], denied: ["/admin/donations", "/admin/users", "/admin/gallery", "/admin/audit-logs", "/admin/permissions", "/admin/events"] },
  { user: "treasurer.sample", allowed: ["/admin/donations", "/admin/expenses", "/admin/reports"], denied: ["/admin/prayers", "/admin/users", "/admin/gallery", "/admin/content", "/admin/audit-logs"] },
  { user: "editor.sample", allowed: ["/admin/gallery", "/admin/content", "/admin/events", "/admin/announcements"], denied: ["/admin/donations", "/admin/expenses", "/admin/reports", "/admin/prayers", "/admin/users", "/admin/permissions"] },
];

test("unauthenticated visitors are sent to the login page", async ({ page }) => {
  for (const p of ["/admin", "/admin/users", "/admin/donations"]) {
    await page.goto(p);
    await expect(page).toHaveURL(/\/admin\/login/);
  }
});

test("unknown username gets the generic error; suspended account is refused", async ({ page }) => {
  await login(page, "nobody.here");
  await expect(page.getByRole("alert").filter({ hasText: "Invalid username or password" })).toBeVisible();
  await login(page, "suspended.sample");
  await expect(page).not.toHaveURL(/\/admin$/);
});

for (const r of ROLES) {
  test(`${r.user}: route guards and dashboard`, async ({ page }) => {
    await login(page, r.user);
    await expect(page).toHaveURL(/\/admin$/);
    for (const p of r.allowed) {
      await page.goto(p);
      await expect(page, `${r.user} may open ${p}`).toHaveURL(new RegExp(`${p}$`));
      await expect(page.locator("h1")).toBeVisible();
    }
    for (const p of r.denied) {
      await page.goto(p);
      await expect(page, `${r.user} must NOT open ${p}`).toHaveURL(/\/admin\?denied=/);
    }
    await page.goto("/admin");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.screenshot({ path: `${SHOTS}/${r.user}-overview-day-1440.png`, fullPage: true });
  });
}

test("sidebar shows only permitted sections", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page, "treasurer.sample");
  const links = await navLinks(page);
  expect(links.join("|")).toMatch(/Donations/);
  expect(links.join("|")).not.toMatch(/User Management|Prayer Timings|Photo Gallery|Audit Logs/);
  await login(page, "superadmin");
  expect((await navLinks(page)).join("|")).toMatch(/User Management[\s\S]*Access Permissions[\s\S]*Audit Logs/);
});

test("exports check permission on the server", async ({ page }) => {
  await login(page, "editor.sample");
  for (const k of ["donations", "expenses", "audit-logs", "summary"]) {
    const res = await page.request.get(`/admin/export/${k}`);
    expect(res.status(), `editor export ${k}`).toBe(403);
  }
  await login(page, "treasurer.sample");
  const ok = await page.request.get("/admin/export/donations?year=2026");
  expect(ok.status()).toBe(200);
  expect(ok.headers()["content-type"]).toContain("text/csv");
  const body = await ok.text();
  expect(body).not.toMatch(/donor_name|donor_contact/);
  const pdf = await page.request.get("/admin/export/report-print?from=2026-01-01&to=2026-12-31");
  expect(pdf.status()).toBe(200);
  expect(await pdf.text()).toContain("Save as PDF");
  expect((await page.request.get("/admin/export/audit-logs")).status()).toBe(403);
  const anon = await page.context().request.fetch("/admin/export/donations", { headers: { cookie: "" } });
  expect([401, 403]).toContain(anon.status());
});

test("permission matrix: Select All, Deselect All, Apply Role Template; locked Super-Admin modules", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page, "superadmin");
  await page.goto("/admin/permissions?user=00000000-0000-4000-8000-00000000a004");
  const boxes = page.locator('input[type=checkbox][name=perm]');
  const checked = () => page.locator('input[type=checkbox][name=perm]:checked').count();
  const editorDefault = await checked();
  expect(editorDefault).toBeGreaterThan(5);
  await page.getByRole("button", { name: "Deselect All", exact: true }).click();
  expect(await checked()).toBe(0);
  await page.getByRole("button", { name: "Select All", exact: true }).click();
  const all = await checked();
  expect(all).toBeGreaterThan(editorDefault);
  for (const m of ["User Management", "Access Permissions", "Security & Settings", "Audit Logs"]) {
    await expect(page.getByLabel(`${m}: View`)).toBeDisabled();
    await expect(page.getByLabel(`${m}: View`)).not.toBeChecked();
  }
  await page.getByRole("combobox").last().selectOption("treasurer");
  await page.getByRole("button", { name: "Apply Role Template" }).click();
  await expect(page.getByLabel("Donations: View")).toBeChecked();
  await expect(page.getByLabel("Photo Gallery: View")).not.toBeChecked();
  await page.screenshot({ path: `${SHOTS}/superadmin-permissions-matrix-1440.png`, fullPage: true });
  await page.getByRole("button", { name: "Save permissions" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /Fixture mode/ })).toBeVisible();
  expect(await boxes.count()).toBeGreaterThan(40);
});

test("create-user form validates without saving", async ({ page }) => {
  await login(page, "superadmin");
  await page.goto("/admin/users?new=1");
  await page.getByLabel("Full name *").fill("A");
  await page.getByLabel("Username *").fill("Bad Name");
  await page.getByLabel("Temporary password *").fill("weak");
  await page.getByLabel("Confirm password *").fill("weak");
  await page.getByRole("button", { name: "Create administrator" }).click();
  await expect(page.getByText("Please fix the highlighted fields.")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/superadmin-create-user-1440.png`, fullPage: true });
});

const A11Y_PAGES: [string, string][] = [
  ["superadmin", "/admin"], ["superadmin", "/admin/users"], ["superadmin", "/admin/permissions"], ["superadmin", "/admin/audit-logs"], ["superadmin", "/admin/settings"],
  ["imam.sample", "/admin/prayers"], ["imam.sample", "/admin/content"],
  ["treasurer.sample", "/admin/donations"], ["treasurer.sample", "/admin/expenses"], ["treasurer.sample", "/admin/reports"],
  ["editor.sample", "/admin/gallery"], ["editor.sample", "/admin/events"], ["editor.sample", "/admin/announcements"],
];

for (const theme of ["day", "night"] as const) {
  test(`axe WCAG 2.2 AA on admin pages (${theme})`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem("jm-theme", t), theme);
    await page.setViewportSize({ width: 1440, height: 900 });
    let current = "";
    for (const [user, path] of A11Y_PAGES) {
      if (user !== current) { await login(page, user); current = user; }
      await page.goto(path);
      const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      expect(r.violations.map((v) => `${path}: ${v.id} (${v.nodes.length}) ${v.nodes[0]?.target}`), `${user} ${path} ${theme}`).toEqual([]);
      const slug = path.replace(/^\/admin\/?/, "") || "overview";
      if (theme === "night" || ["donations", "gallery", "prayers", "reports", "users"].includes(slug)) {
        await page.screenshot({ path: `${SHOTS}/${user}-${slug}-${theme}-1440.png`, fullPage: true });
      }
    }
  });
}

test("phone 390: mobile menu, no sideways scroll", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [user, path] of [["treasurer.sample", "/admin/donations"], ["editor.sample", "/admin/gallery"], ["superadmin", "/admin/permissions"], ["imam.sample", "/admin"]] as const) {
    await login(page, user);
    await page.goto(path);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over, `${path} horizontal overflow`).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `${SHOTS}/${user}-${path.replace(/^\/admin\/?/, "") || "overview"}-day-390.png`, fullPage: true });
  }
  await page.getByRole("button", { name: "Open menu" }).click();
  await expect(page.getByRole("dialog", { name: "Admin menu" })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/imam.sample-mobile-menu-390.png` });
});

test("global search finds sections", async ({ page }) => {
  await login(page, "treasurer.sample");
  await page.getByLabel("Search the dashboard").fill("expen");
  await page.getByLabel("Search the dashboard").press("Enter");
  await expect(page.getByRole("heading", { name: /Search results/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "Expenses" }).last()).toBeVisible();
});

test("login rate limit: the 6th wrong attempt for one username is refused", async ({ page }) => {
  const ip = nextIp();
  for (let i = 0; i < 6; i++) await login(page, "nobody.here", ip);
  await expect(page.getByRole("alert").filter({ hasText: "Too many attempts" })).toBeVisible();
});

test("prayer timings page: timetable and one-day changes, Jamaat-before-Adhan blocked", async ({ page }) => {
  await login(page, "imam.sample");
  await page.goto("/admin/prayers");
  await expect(page.getByRole("heading", { name: "Prayer timetables" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "One-day changes" })).toBeVisible();
  await page.goto("/admin/prayers?section=prayers&new=1#prayers");
  await page.getByLabel("Timetable name (e.g. December 2026)").fill("Test");
  await page.locator('input[name="times.asr.adhan"]').fill("16:15");
  await page.locator('input[name="times.asr.jamaat"]').fill("16:00");
  await page.getByRole("region", { name: "Prayer timetables" }).getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Asr: Jamaat cannot be before Adhan" })).toBeVisible();
});

test("announcement editor can select a published image and opt into a popup", async ({ page }) => {
  await login(page, "superadmin");
  await page.goto("/admin/announcements?section=announcements&new=1");
  const popup = page.locator('[name="show_popup"]');
  await expect(popup).not.toBeChecked();
  await page.locator('[name="image_id"]').selectOption("exterior-day");
  await popup.check();
  await expect(popup).toBeChecked();
});

test("upload preview keeps only the newest photo and clears invalid files", async ({ page }) => {
  await login(page, "superadmin");
  await page.goto("/admin/gallery");
  const input = page.locator('input[name="file"]');
  const submit = page.getByRole("button", { name: "Upload as draft" });
  await expect(submit).toBeDisabled();
  await page.evaluate(() => {
    const decode = window.createImageBitmap.bind(window);
    window.createImageBitmap = (async (file: File) => {
      if (file.name === "exterior-day.jpg") await new Promise((done) => setTimeout(done, 800));
      return decode(file);
    }) as typeof createImageBitmap;
  });
  await input.setInputFiles("public/media/exterior-day.jpg");
  await input.setInputFiles("public/media/gate-night.jpg");
  const preview = page.getByAltText("Chosen photo preview");
  await expect(preview).toBeVisible();
  await page.waitForTimeout(900);
  await expect(page.getByText(/Ready: gate-night/)).toBeVisible();
  await expect(submit).toBeEnabled();
  await input.setInputFiles({ name: "invalid.jpg", mimeType: "image/jpeg", buffer: Buffer.from("invalid") });
  await expect(preview).toHaveCount(0);
  await expect(submit).toBeDisabled();
});
