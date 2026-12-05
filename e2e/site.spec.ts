import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const SHOTS = "screenshots";
const WIDTHS = [
  { name: "desktop-1440", width: 1440, height: 900 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "phone-390", width: 390, height: 844 },
];
const PAGES = ["/en", "/en/prayer-times", "/en/about", "/en/events", "/en/education", "/en/community", "/en/gallery", "/en/contact", "/en/donate", "/en/ramadan", "/en/privacy"];

function watchConsole(page: Page) {
  const errors: string[] = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

async function setTheme(page: Page, theme: "day" | "night") {
  await page.addInitScript((t) => localStorage.setItem("jm-theme", t), theme);
}

async function settle(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  // reveal everything so full-page screenshots show all sections
  await page.evaluate(() => document.querySelectorAll(".reveal, .arch-reveal").forEach((el) => el.classList.add("is-visible")));
  await page.waitForTimeout(400);
}

async function noSidewaysScroll(page: Page) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over, "horizontal overflow (px)").toBeLessThanOrEqual(0);
}

for (const theme of ["day", "night"] as const) {
  for (const vp of WIDTHS) {
    test(`home ${theme} ${vp.name}: screenshot, no overflow, no console errors`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await setTheme(page, theme);
      const errors = watchConsole(page);
      await page.goto("/en");
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await settle(page);
      await noSidewaysScroll(page);
      await page.screenshot({ path: `${SHOTS}/home-${theme}-${vp.name}.png`, fullPage: true });
      await page.screenshot({ path: `${SHOTS}/home-${theme}-${vp.name}-fold.png` });
      expect(errors).toEqual([]);
    });
  }

  test(`axe: all public pages (${theme})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await setTheme(page, theme);
    for (const path of PAGES) {
      await page.goto(path);
      await settle(page);
      const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      const v = r.violations.map((x) => `${path} ${x.id}: ${x.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
      expect(v, v.join("\n")).toEqual([]);
    }
  });
}

test("every public page: 200, no overflow at 390, no console errors", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = watchConsole(page);
  for (const path of PAGES) {
    const res = await page.goto(path);
    expect(res?.status(), path).toBe(200);
    await expect(page.locator("h1").first()).toBeVisible();
    await noSidewaysScroll(page);
  }
  expect(errors).toEqual([]);
});

test("prayer page screenshots (day + night, phone)", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const theme of ["day", "night"] as const) {
    await page.evaluate((t) => localStorage.setItem("jm-theme", t), theme).catch(() => {});
    await setTheme(page, theme);
    await page.goto("/en/prayer-times");
    await settle(page);
    await page.screenshot({ path: `${SHOTS}/prayer-times-${theme}-phone-390.png`, fullPage: true });
  }
});

test("theme toggle persists after reload", async ({ page }) => {
  await page.goto("/en");
  const before = await page.locator("html").getAttribute("data-theme");
  await page.getByRole("button", { name: /switch to (day|night)/i }).first().click();
  const after = await page.locator("html").getAttribute("data-theme");
  expect(after).not.toBe(before);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", after!);
});

test("RTL locales (ur, ar): dir=rtl, screenshots, no overflow", async ({ page }) => {
  for (const [loc, theme] of [["ur", "day"], ["ar", "night"]] as const) {
    for (const vp of [WIDTHS[0], WIDTHS[2]]) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await setTheme(page, theme);
      await page.goto(`/${loc}`);
      await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
      await settle(page);
      await noSidewaysScroll(page);
      await page.screenshot({ path: `${SHOTS}/home-${loc}-rtl-${theme}-${vp.name}.png`, fullPage: true });
    }
  }
});

test("Telugu locale renders", async ({ page }) => {
  await page.goto("/te");
  await expect(page.locator("html")).toHaveAttribute("lang", /te/);
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
});

test("root redirects to a locale", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/en$/);
});

test("prayer data honesty: estimates are labelled, Jamaat/Jumu'ah stay TBC", async ({ page }) => {
  await page.goto("/en/prayer-times");
  await expect(page.getByText(/approximate start times, calculated for Devapatla/i).first()).toBeVisible();
  await expect(page.getByText(/timings to be confirmed/i).first()).toBeVisible(); // Jumu'ah
  const band = await page.locator("#prayers ul").innerText();
  expect(band).toMatch(/Approx\./);
  expect(band).not.toMatch(/Jamaat/);
  await expect(page.locator("#prayers p[aria-live=off]")).toContainText("(Approx.)");
});

test("no rating, donate pending, no fake UPI", async ({ page }) => {
  await page.goto("/en");
  const text = await page.locator("body").innerText();
  expect(text).not.toMatch(/4\.9|18 reviews/);
  await page.goto("/en/donate");
  await expect(page.locator("main").getByText(/being verified|pending verification/i).first()).toBeVisible();
  expect(await page.locator("body").innerText()).not.toMatch(/@(ybl|okaxis|oksbi|paytm|upi)\b/i);
});

test("mobile menu opens, traps Escape, bottom nav visible", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/en");
  const bottom = page.getByRole("navigation", { name: "Quick navigation" });
  await expect(bottom.first()).toBeVisible();
  const menuBtn = page.getByRole("button", { name: /menu/i }).first();
  await menuBtn.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("page entrance, scroll reveal, and card hover stay separate", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/en/about");
  await expect(page.locator("main")).toHaveCSS("animation-name", "site-enter");

  await page.goto("/en");
  const card = page.locator(".card-arch-foot").first();
  await expect(card).not.toHaveClass(/is-visible/);
  await card.scrollIntoViewIfNeeded();
  await expect(card).toHaveClass(/is-visible/);
  await card.hover();
  await expect(card).toHaveCSS("translate", "0px -3px");
});

test("reduced motion: content visible without animation", async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await page.goto("/en");
  const hidden = await page.evaluate(() =>
    [...document.querySelectorAll(".reveal, .arch-reveal")].filter((el) => getComputedStyle(el).opacity === "0").length,
  );
  expect(hidden).toBe(0);
  const animated = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running").length);
  expect(animated).toBe(0);
  const card = page.locator(".card-arch-foot").first();
  await card.hover();
  await expect(card).toHaveCSS("translate", "none");
  await ctx.close();
});

test("security headers and admin noindex", async ({ request }) => {
  const r = await request.get("/en");
  const h = r.headers();
  expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["strict-transport-security"]).toBeTruthy();
  const a = await request.get("/admin/login");
  expect(a.headers()["x-robots-tag"]).toContain("noindex");
  expect(await a.text()).toMatch(/Admin is not connected yet|Fixture mode — sample accounts only/);
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Disallow: /admin");
});

test("map loads only after click (no third-party request before consent)", async ({ page }) => {
  const google: string[] = [];
  page.on("request", (r) => { if (/google\.com\/maps/.test(r.url())) google.push(r.url()); });
  await page.goto("/en/contact");
  await page.waitForTimeout(800);
  expect(google).toEqual([]);
});

// Playbook §7 release checks: extra widths, JavaScript disabled, automatic motion stops.
test("360 and 1024 widths: no sideways scroll on any page", async ({ page }) => {
  for (const width of [360, 1024]) {
    await page.setViewportSize({ width, height: 800 });
    for (const p of PAGES) {
      await page.goto(p);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(over, `${p} @${width}px`).toBeLessThanOrEqual(0);
    }
  }
});

test.describe("JavaScript disabled", () => {
  test.use({ javaScriptEnabled: false });
  test("content is readable without scripts", async ({ page }) => {
    for (const p of ["/en", "/en/about", "/en/prayer-times"]) {
      await page.goto(p);
      const hidden = await page.evaluate(() => Array.from(document.querySelectorAll(".reveal")).filter((el) => getComputedStyle(el).opacity === "0").length);
      expect(hidden, `${p}: .reveal elements hidden without JS`).toBe(0);
      await expect(page.locator("h1")).toBeVisible();
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/en");
    await page.screenshot({ path: `${SHOTS}/home-nojs-phone-390.png`, fullPage: true });
  });
});

test("no endless automatic motion (WCAG 2.2.2)", async ({ page }) => {
  await page.goto("/en");
  const endless = await page.evaluate(() => document.getAnimations().filter((a) => {
    const t = a.effect?.getComputedTiming();
    return t && (t.iterations === Infinity || Number(t.endTime) > 5000) && !((a.effect as KeyframeEffect | null)?.target?.classList?.contains("skeleton"));
  }).length);
  expect(endless).toBe(0);
});
