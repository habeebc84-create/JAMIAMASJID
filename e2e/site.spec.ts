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

// Most tests exercise the homepage itself, not the once-per-session entry landing.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("jm-test-show")) sessionStorage.setItem("jm-entered", "1");
  });
});

async function showEntry(page: Page) {
  // Clear the entered flag once only, so reloads in the test behave like a real visit.
  await page.addInitScript(() => {
    sessionStorage.setItem("jm-test-show", "1");
    if (sessionStorage.getItem("jm-test-keep") !== "1") sessionStorage.removeItem("jm-entered");
  });
}

async function setTheme(page: Page, theme: "day" | "night") {
  await page.addInitScript((t) => localStorage.setItem("jm-theme", t), theme);
}

async function settle(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  // reveal everything so full-page screenshots show all sections
  await page.evaluate(() => document.querySelectorAll(".reveal, .arch-reveal, .kenburns").forEach((el) => el.classList.add("is-visible")));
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
  const after = before === "day" ? "night" : "day";
  await expect(page.locator("html")).toHaveAttribute("data-theme", after);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", after);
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
  await expect(card).toHaveCSS("translate", "0px -5px");
});

test("reduced motion: content visible without animation", async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await page.goto("/en");
  const hidden = await page.evaluate(() =>
    [...document.querySelectorAll(".reveal, .arch-reveal, .kenburns")].filter((el) => getComputedStyle(el).opacity === "0").length,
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

test.describe("motion + images (8 Dec round)", () => {
  test("hero: one Ken Burns settle, lattice shimmer, both finish", async ({ page }) => {
    await page.goto("/en");
    const kb = page.locator(".day-only .kenburns").first();
    await expect(kb).toHaveCSS("animation-name", "arch-reveal, kenburns");
    const shimmer = await page.evaluate(() => getComputedStyle(document.querySelector(".pattern-shimmer")!, "::after").animationName);
    expect(shimmer).toBe("lattice-shimmer");
    await page.waitForTimeout(5200);
    await expect(kb).toHaveCSS("transform", /^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
  });

  test("next prayer is highlighted in the timetable", async ({ page }) => {
    await page.goto("/en");
    const marked = page.locator('#prayers [data-prayer][data-next="true"]');
    await expect(marked).toHaveCount(1);
    await expect(page.locator("#prayers [data-prayer]")).toHaveCount(5);
  });

  test("hero photo: optimised AVIF/WebP, quality 85, blur placeholder, eager", async ({ page }) => {
    await page.goto("/en");
    const img = page.locator(".day-only .kenburns img").first();
    await expect(img).toHaveAttribute("src", /\/_next\/image\?url=%2Fmedia%2Fexterior-day\.jpg.*q=85/);
    await expect(img).toHaveAttribute("srcset", /w=1200/);
    expect(await img.getAttribute("srcset")).not.toMatch(/w=(1920|3840)/);
    expect(await img.getAttribute("loading")).not.toBe("lazy");
    const style = (await img.getAttribute("style")) ?? "";
    expect(style).toMatch(/object-position:\s?50% 28%/);
    const res = await page.request.get((await img.getAttribute("src"))!, { headers: { accept: "image/avif,image/webp,*/*" } });
    expect(res.headers()["content-type"]).toMatch(/image\/(avif|webp)/);
  });

  test("theme switch cross-fades and still applies", async ({ page }) => {
    await page.goto("/en");
    const root = page.locator("html");
    const initial = await root.getAttribute("data-theme");
    const toggle = page.getByRole("button", { name: /switch to (day|night)/i }).first();
    await toggle.click();
    await expect(root).toHaveAttribute("data-theme", initial === "day" ? "night" : "day");
    await toggle.click();
    await expect(root).toHaveAttribute("data-theme", initial!);
  });

  for (const vp of [{ w: 1440, h: 900 }, { w: 390, h: 844 }]) {
    test(`LCP + CLS budget at ${vp.w}px`, async ({ page }) => {
      await page.setViewportSize({ width: vp.w, height: vp.h });
      await page.addInitScript(() => {
        const w = window as unknown as { __cls: number; __lcp: number };
        w.__cls = 0; w.__lcp = 0;
        new PerformanceObserver((l) => { for (const e of l.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) if (!e.hadRecentInput) w.__cls += e.value; }).observe({ type: "layout-shift", buffered: true });
        new PerformanceObserver((l) => { const e = l.getEntries().at(-1); if (e) w.__lcp = e.startTime; }).observe({ type: "largest-contentful-paint", buffered: true });
      });
      await page.goto("/en", { waitUntil: "networkidle" });
      await page.mouse.wheel(0, 1400);
      await page.waitForTimeout(1500);
      const { cls, lcp } = await page.evaluate(() => { const w = window as unknown as { __cls: number; __lcp: number }; return { cls: w.__cls, lcp: w.__lcp }; });
      console.log(`[perf ${vp.w}px] LCP ${Math.round(lcp)} ms, CLS ${cls.toFixed(4)}`);
      expect(cls).toBeLessThanOrEqual(0.1);
      expect(lcp).toBeLessThan(2500);
    });
  }

  test("phone 390 screenshot after motion settles", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/en");
    await page.waitForTimeout(5000);
    await page.screenshot({ path: `${SHOTS}/motion-home-phone-390.png` });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/en");
    await page.waitForTimeout(5000);
    await page.screenshot({ path: `${SHOTS}/motion-home-desktop-1440.png` });
  });
});

test("weekly timetable rolls over at midnight in Devapatla", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-02-10T23:59:40+05:30") });
  await page.goto("/en/prayer-times");
  const first = page.locator(".prayer-week tbody th").first();
  await expect(first).toContainText("10");
  await page.clock.fastForward(31000);
  await expect(first).toContainText("11");
});

test("public shortcuts and menus keep admin access private", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/en");
  const links = page.locator(".home-dock a");
  await expect(links).toHaveText(["Home", "Prayer Times", "About", "Events", "Education", "Community", "Gallery", "Contact"]);
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await expect(page.locator('a[href^="/admin"]')).toHaveCount(0);
});

test("theme controls stay synchronized across viewport changes", async ({ page }) => {
  await setTheme(page, "day");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/en");
  await page.getByRole("button", { name: /switch to night/i }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "night");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("button", { name: /switch to day/i }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "day");
});

test("first homepage entrance can be skipped and stays dismissed after reload", async ({ page }) => {
  await showEntry(page);
  await page.goto("/en", { waitUntil: "domcontentloaded" });
  const intro = page.locator(".entry-screen");
  await expect(intro).toBeVisible();
  await expect(page.getByRole("button", { name: "Enter website" })).toBeFocused();
  await page.getByRole("button", { name: "Enter website" }).click();
  await expect(intro).toHaveCount(0);
  await page.evaluate(() => sessionStorage.setItem("jm-test-keep", "1"));
  await page.reload();
  await expect(intro).toHaveCount(0);
  // Links work immediately after entering.
  await page.locator('.home-dock a[href="/en/prayer-times"]').click();
  await expect(page).toHaveURL(/\/en\/prayer-times$/);
});

test("entrance auto-enters, respects reduced motion and hash deep links, and never traps inner pages", async ({ page }) => {
  await showEntry(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/en");
  await expect(page.locator(".entry-screen")).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/en#prayers");
  await expect(page.locator(".entry-screen")).toHaveCount(0);
  await page.goto("/en/about");
  await expect(page.locator(".entry-screen")).toHaveCount(0);
  await page.goto("/en", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".entry-screen")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".entry-screen")).toHaveCount(0);
});

test("entrance auto-enters on its own so it can never trap a visitor", async ({ page }) => {
  await showEntry(page);
  await page.goto("/en", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".entry-screen")).toBeVisible();
  await expect(page.locator(".entry-screen")).toBeHidden({ timeout: 4000 });
});

test("after auto-entry keyboard focus moves into the homepage", async ({ page }) => {
  await showEntry(page);
  await page.goto("/en", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".entry-screen")).toBeVisible();
  await expect(page.locator(".entry-screen")).toHaveCount(0, { timeout: 4000 });
  await expect(page.locator("#main")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.locator(".welcome-gallery")).toBeFocused();
});

test("gallery loads every full-size preview and restores focus", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/en/gallery");
  const photos = page.locator(".gallery-tile button");
  const n = await photos.count();
  expect(n).toBeGreaterThan(0);
  await photos.first().click();
  const dialog = page.getByRole("dialog");
  const sources = new Set();
  for (let i = 0; i < n; i++) {
    if (i) await dialog.getByRole("button", { name: "Next" }).click();
    const img = dialog.locator("img");
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
    sources.add(await img.getAttribute("src"));
  }
  expect(sources.size).toBe(n);
  await page.keyboard.press("Escape");
  await expect(photos.first()).toBeFocused();
});

test("retired preview URLs serve the real mosque image", async ({ request }) => {
  const res = await request.get("/en/opengraph-image");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("image/jpeg");
});

test("link preview metadata carries the real photo on home and inner pages", async ({ page }) => {
  for (const path of ["/en", "/en/about", "/en/gallery", "/te"]) {
    await page.goto(path);
    const og = await page.locator('meta[property="og:image"]').getAttribute("content");
    expect(og, path).toContain("/media/exterior-day.jpg");
    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute("content", "website");
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute("content", "summary_large_image");
    const tw = await page.locator('meta[name="twitter:image"]').getAttribute("content");
    expect(tw, path).toContain("/media/exterior-day.jpg");
  }
});

test("home and prayer times stay readable when script downloads fail", async ({ page }) => {
  await showEntry(page);
  await page.route("**/_next/static/**/*.js*", (route) => route.abort());
  await page.goto("/en");
  await expect(page.locator("#hero-title")).toBeVisible();
  await expect(page.locator(".entry-screen")).toBeHidden({ timeout: 4000 });
  await page.locator('.home-dock a[href="/en/prayer-times"]').click();
  await expect(page.locator("#prayers")).toBeVisible();
  await expect(page.locator(".prayer-week")).toBeVisible();
});

test("the entrance leaves navigation and the prayer shortcut available after entering", async ({ page }) => {
  await showEntry(page);
  await page.goto("/en", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".entry-screen")).toBeVisible();
  await expect(page.locator("dialog[open]")).toHaveCount(1);
  await page.getByRole("button", { name: "Enter website" }).click();
  await page.locator('.welcome a[href="#prayers"]').click();
  await expect(page).toHaveURL(/#prayers$/);
});

test("a failed image optimizer falls back to the bundled mosque photo", async ({ page }) => {
  await setTheme(page, "day");
  await page.route("**/_next/image?**", (route) => route.abort());
  await page.goto("/en");
  const photo = page.locator(".day-only .kenburns img").first();
  await expect(photo).toHaveAttribute("src", "/media/exterior-day.jpg");
  await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
});

test("phone menu uses the full space below the header and opens Contact", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/en");
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  const menu = page.locator("#mobile-menu");
  await expect(menu).toBeVisible();
  const box = await menu.boundingBox();
  expect(box!.height).toBeGreaterThan(750);
  const contact = menu.getByRole("link", { name: "Contact" });
  await expect(contact).toBeInViewport();
  await contact.click();
  await expect(page).toHaveURL(/\/en\/contact$/);
  await expect(menu).toBeHidden();
});

test("desktop photo keeps its column before the headline arrives", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/en");
  const shift = await page.locator(".welcome-frame").evaluate((frame) => {
    const copy = frame.parentElement!.querySelector<HTMLElement>(".welcome-copy")!;
    const finalLeft = frame.getBoundingClientRect().left;
    copy.style.display = "none";
    const initialLeft = frame.getBoundingClientRect().left;
    copy.style.removeProperty("display");
    return Math.abs(initialLeft - finalLeft);
  });
  expect(shift).toBeLessThan(1);
});
