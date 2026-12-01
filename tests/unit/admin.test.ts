import { describe, expect, it } from "vitest";
import { amountSchema, GENERIC_MODULES, isoToIstLocal, istLocalToIso, parseForm } from "@/lib/admin/modules";
import { canRead, canWrite, MODULE_ACCESS } from "@/lib/rbac";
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
    const f = GENERIC_MODULES["prayer-times"]!.fields;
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

describe("RBAC", () => {
  it("only finance roles can see donations", () => {
    expect(canRead(["content_editor"], "donations")).toBe(false);
    expect(canRead(["committee_member"], "donations")).toBe(false);
    expect(canWrite(["treasurer"], "donations")).toBe(true);
  });
  it("only super admins manage security & roles", () => {
    expect(canWrite(["committee_member"], "security")).toBe(false);
    expect(canWrite(["super_admin"], "security")).toBe(true);
  });
  it("the imam edits prayer times and education, not finance", () => {
    expect(canWrite(["imam"], "prayer-times")).toBe(true);
    expect(canWrite(["imam"], "education")).toBe(true);
    expect(canWrite(["imam"], "expenses")).toBe(false);
  });
  it("defines all 14 modules", () => expect(Object.keys(MODULE_ACCESS)).toHaveLength(14));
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
