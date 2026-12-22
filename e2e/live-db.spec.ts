/**
 * REAL-DATABASE admin flow (not fixture mode). Runs only when E2E_LIVE_DB=1 and
 * the server was started with DATABASE_URL + ADMIN_SETUP_TOKEN pointing at an
 * EMPTY PostgreSQL database (locally: a PGlite socket server). Proves, through
 * the browser: auto-migration, /admin/setup (wrong token refused, first Super
 * Admin created, page then switched off), sign-in with the server session
 * cookie, a real dashboard, TOTP enrolment + verification, and sign-out.
 * It does NOT prove Neon's network/roles or Vercel's runtime.
 */
import { test, expect } from "@playwright/test";
import { createHmac } from "node:crypto";
import postgres from "postgres";

const LIVE = process.env.E2E_LIVE_DB === "1";
const TOKEN = process.env.ADMIN_SETUP_TOKEN ?? "";
const DB = process.env.DATABASE_URL ?? "";
const PASSWORD = "Devapatla-Test-2026";

function totp(secretB32: string, step = Math.floor(Date.now() / 30_000)) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const c of secretB32.replace(/=+$/, "").toUpperCase()) bits += alphabet.indexOf(c).toString(2).padStart(5, "0");
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(step));
  const h = createHmac("sha1", key).update(msg).digest();
  const o = h[h.length - 1] & 0xf;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

test.describe.configure({ mode: "serial" });
test.skip(!LIVE, "set E2E_LIVE_DB=1 with a real (empty) database to run");

test("first-run setup creates jmsuperadmin once, then switches off", async ({ page }) => {
  await page.goto("/admin/login");
  await expect(page.getByRole("link", { name: "Run first-time setup" })).toBeVisible();
  await expect(page.getByLabel("Password")).toHaveCount(0);
  await page.getByRole("link", { name: "Run first-time setup" }).click();
  await expect(page.getByRole("heading", { name: "First-time setup" })).toBeVisible();
  await expect(page.getByLabel("Username")).toHaveValue("jmsuperadmin");

  await page.getByRole("button", { name: "Generate password" }).click();
  await expect(page.locator("#pw-rules")).toHaveText("Looks good.");
  expect(await page.evaluate(() => {
    const password = document.querySelector<HTMLInputElement>("#password")!.value;
    return password.length === 24 && password === document.querySelector<HTMLInputElement>("#confirm")!.value;
  })).toBe(true);
  await page.getByRole("button", { name: "Hide password" }).click();
  await expect(page.locator("#password")).toHaveAttribute("type", "password");

  await page.getByLabel("Setup token").fill("wrong-token-wrong-token-wrong");
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Confirm password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create Super Admin" }).click();
  await expect(page.locator("p[role=alert]")).toContainText("setup token is not correct");

  await page.getByLabel("Setup token").fill(TOKEN);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Confirm password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create Super Admin" }).click();
  await expect(page).toHaveURL(/\/admin\/login\?setup=done/);
  await expect(page.getByRole("status")).toContainText("Super Admin created");

  await page.goto("/admin/setup");
  await expect(page.getByText("Setup is complete")).toBeVisible();
  await expect(page.getByLabel("Setup token")).toHaveCount(0);
});

test("sign in, dashboard, wrong password refused, sign out", async ({ page, context }) => {
  await page.goto("/admin/login");
  await page.getByLabel("Username").fill("jmsuperadmin");
  await page.getByLabel("Password").fill(PASSWORD + "x");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator("p[role=alert]")).toBeVisible();

  await page.getByLabel("Username").fill("jmsuperadmin"); // React resets the form after a failed attempt
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  const cookie = (await context.cookies()).find((c) => c.name === "jm_admin_session");
  expect(cookie?.httpOnly).toBe(true);
  expect(cookie?.sameSite).toBe("Lax");

  await page.goto("/admin/users");
  await expect(page.getByText("jmsuperadmin").first()).toBeVisible();
  await page.goto("/admin/prayers");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.goto("/admin/audit-logs");
  await expect(page.getByRole("cell", { name: "LOGIN" }).first()).toBeVisible();

  await page.goto("/admin");
  await page.getByRole("button", { name: "Profile menu" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/admin\/login/);
  await page.goto("/admin/users");
  await expect(page).toHaveURL(/\/admin\/login/);
});

test("two-step verification: enrol, then required at every sign-in", async ({ page }) => {
  const sql = postgres(DB, { max: 1, prepare: false, onnotice: () => {} });
  await sql`update jamia.profiles set mfa_required = true where username = 'jmsuperadmin'`;
  await sql.end();

  await page.goto("/admin/login");
  await page.getByLabel("Username").fill("jmsuperadmin");
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/admin\/login\/mfa/);
  await page.goto("/admin/users");
  await expect(page).toHaveURL(/\/admin\/login\/mfa/); // aal1 session is not enough

  const secret = (await page.locator("code").first().textContent())!.trim();
  await page.getByLabel("6-digit code").fill(totp(secret) === "000000" ? "111111" : "000000");
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page.locator("p[role=alert]")).toBeVisible();
  await page.getByLabel("6-digit code").fill(totp(secret));
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto("/admin/users");
  await expect(page.getByText("jmsuperadmin").first()).toBeVisible();

  // Super Admin creates an Editor with a temporary password
  await page.goto("/admin/login");
  await expect(page).toHaveURL(/\/admin$/);
  await page.getByRole("link", { name: "Add administrator" }).click();
  await page.getByLabel("Full name *").fill("Editor One");
  await page.getByLabel("Username *").fill("editor.one");
  await page.getByLabel("Inactive", { exact: true }).check();
  await page.getByRole("button", { name: "Create administrator" }).click();
  await expect(page.getByText("The temporary password is too weak.")).toBeVisible();
  await expect(page.getByLabel("Inactive", { exact: true })).toBeChecked();
  await expect(page.getByLabel("Username *")).toHaveValue("editor.one");
  await page.getByLabel("Active", { exact: true }).check();
  await page.getByLabel("Temporary password *").fill("Temporary-Pass-77");
  await page.getByLabel("Confirm password *").fill("Temporary-Pass-77");
  await page.getByRole("button", { name: "Create administrator" }).click();
  await expect(page.getByRole("status").filter({ hasText: /created/i }).first()).toBeVisible();
});

test("new staff account must change its password, then gets only its own modules", async ({ page }) => {
  await page.goto("/admin/login");
  await page.getByLabel("Username").fill("editor.one");
  await page.getByLabel("Password").fill("Temporary-Pass-77");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/admin\/login\/change-password/);
  await page.goto("/admin/gallery");
  await expect(page).toHaveURL(/change-password/); // nothing else until the password is changed
  await page.getByLabel("Current (temporary) password").fill("Temporary-Pass-77");
  await page.getByLabel("New password", { exact: true }).fill("Editor-Own-Pass-2026");
  await page.getByLabel("Confirm new password").fill("Editor-Own-Pass-2026");
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page).toHaveURL(/\/admin\?password_changed=1$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Editor");
  await expect(page.getByRole("link", { name: "Add administrator" })).toHaveCount(0);
  await page.goto("/admin/gallery");
  await expect(page).toHaveURL(/\/admin\/gallery/);
  await page.goto("/admin/users");
  await expect(page).not.toHaveURL(/\/admin\/users/);
  await page.goto("/admin/donations");
  await expect(page).not.toHaveURL(/\/admin\/donations/);
});
