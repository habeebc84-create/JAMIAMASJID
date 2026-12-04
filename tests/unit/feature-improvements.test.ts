import { afterEach, describe, expect, it, vi } from "vitest";
import { auditFilters, auditPageIndex, auditQuery } from "@/lib/admin/audit-filters";
import { matchLocale } from "@/lib/i18n/config";
import { pick } from "@/lib/text";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("public discovery", () => {
  it("ignores unacceptable browser languages, allows spaces in weights, and keeps the preferred supported language", () => {
    expect(matchLocale("ar;q=0, te-IN; q = 0.8, ur;q=0.3")).toBe("te");
    expect(matchLocale("ur;q=1.1, ar;q=0, fr;q=0.8")).toBe("en");
  });

  it("falls back to published English content when a translation is blank", () => {
    expect(pick({ en: "Visit the masjid", te: " " }, "te")).toBe("Visit the masjid");
    expect(pick({ en: "", ar: "جامع مسجد" }, "ur")).toBe("جامع مسجد");
  });

  it("uses the production canonical host on hosted builds without an explicit origin", async () => {
    vi.resetModules();
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");
    expect((await import("@/lib/site")).SITE.url).toBe("https://jamiamasjid-swart.vercel.app");
  });

  it("accepts a configured custom domain without creating double slashes", async () => {
    vi.resetModules();
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://masjid.example/");
    expect((await import("@/lib/site")).SITE.url).toBe("https://masjid.example");
  });
});

describe("admin audit filters", () => {
  it("represents the same filters in list and export links, excluding pagination from export", () => {
    const qs = new URLSearchParams({ action: "LOGIN", table: "session", actor: "00000000-0000-4000-8000-00000000a001" });
    const values = auditFilters((name) => qs.get(name));
    expect(auditQuery(values)).toBe("?action=LOGIN&actor=00000000-0000-4000-8000-00000000a001&table=session");
    expect(auditQuery(values, 2)).toMatch(/&page=2$/);
  });

  it("rejects malformed filters and fractional pages", () => {
    const qs = new URLSearchParams({ action: "other", table: "Not valid", actor: "abc" });
    expect(auditQuery(auditFilters((name) => qs.get(name)))).toBe("");
    expect(auditPageIndex("3.4")).toBe(0);
    expect(auditPageIndex("1234")).toBe(1000);
  });
});
