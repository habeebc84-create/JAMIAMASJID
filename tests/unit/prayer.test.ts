import { describe, expect, it } from "vitest";
import {
  addDays,
  emptyTimes,
  formatCountdown,
  getNextPrayer,
  istDateString,
  istInstant,
  istWeekday,
  scheduleForDate,
  timesForDate,
  to12h,
  type PrayerSchedule,
} from "@/lib/prayer";

// NOTE: all times below are TEST FIXTURES, not the masjid's real timings.
function schedule(partial: Partial<PrayerSchedule> = {}): PrayerSchedule {
  const times = emptyTimes();
  times.fajr = { adhan: "05:05", jamaat: "05:30" };
  times.dhuhr = { adhan: "12:30", jamaat: "13:15" };
  times.asr = { adhan: "16:15", jamaat: "16:45" };
  times.maghrib = { adhan: "18:05", jamaat: "18:10" };
  times.isha = { adhan: "19:30", jamaat: "20:00" };
  times.jumuah = { adhan: "12:45", jamaat: "13:30" };
  return {
    id: "s1",
    label: "Test",
    validFrom: null,
    validTo: null,
    isRamadan: false,
    status: "published",
    publishAt: null,
    times,
    updatedAt: "2026-12-01T00:00:00Z",
    ...partial,
  };
}

// helper: an instant from an IST wall clock
const ist = (date: string, hhmm: string) => istInstant(date, hhmm);

describe("IST helpers", () => {
  it("converts IST wall clock to the right UTC instant", () => {
    expect(ist("2026-12-01", "05:30").toISOString()).toBe("2026-12-01T00:00:00.000Z");
    expect(ist("2026-12-01", "00:15").toISOString()).toBe("2026-11-30T18:45:00.000Z");
  });
  it("uses the IST calendar date, not UTC", () => {
    // 20:00 UTC on 30 Nov is 01:30 IST on 1 Dec
    expect(istDateString(new Date("2026-11-30T20:00:00Z"))).toBe("2026-12-01");
    expect(istWeekday(new Date("2026-12-03T19:00:00Z"))).toBe(5); // Fri 00:30 IST
  });
  it("adds days across month/year ends", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
  });
});

describe("getNextPrayer", () => {
  it("returns null when no timings are confirmed (never invents one)", () => {
    expect(getNextPrayer(new Date(), [], [])).toBeNull();
    const draft = schedule({ status: "draft" });
    expect(getNextPrayer(new Date(), [draft], [])).toBeNull();
  });

  it("picks the next jamaat later the same day", () => {
    const n = getNextPrayer(ist("2026-12-01", "14:00"), [schedule()], []); // Tuesday
    expect(n?.prayer).toBe("asr");
    expect(n?.kind).toBe("jamaat");
    expect(n?.time).toBe("16:45");
  });

  it("rolls past midnight to tomorrow's Fajr after Isha", () => {
    const n = getNextPrayer(ist("2026-12-01", "21:00"), [schedule()], []);
    expect(n?.prayer).toBe("fajr");
    expect(n?.date).toBe("2026-12-02");
    expect(n?.at.toISOString()).toBe(ist("2026-12-02", "05:30").toISOString());
  });

  it("uses the earliest clock time if published entries overlap", () => {
    const s = schedule();
    s.times.dhuhr.jamaat = "17:00";
    expect(getNextPrayer(ist("2026-12-01", "14:00"), [s], []))
      .toMatchObject({ prayer: "asr", time: "16:45", estimated: false });
  });

  it("handles just after midnight (IST date already changed)", () => {
    const n = getNextPrayer(ist("2026-12-02", "00:20"), [schedule()], []);
    expect(n?.prayer).toBe("fajr");
    expect(n?.date).toBe("2026-12-02");
  });

  it("is strictly after now (exact jamaat minute moves on)", () => {
    const n = getNextPrayer(ist("2026-12-01", "16:45"), [schedule()], []);
    expect(n?.prayer).toBe("maghrib");
  });

  it("replaces Dhuhr with Jumu'ah on Friday", () => {
    const n = getNextPrayer(ist("2026-12-04", "11:00"), [schedule()], []); // Friday
    expect(n?.prayer).toBe("jumuah");
    expect(n?.time).toBe("13:30");
  });

  it("keeps Dhuhr on Friday when Jumu'ah is not confirmed", () => {
    const s = schedule();
    s.times.jumuah = { adhan: null, jamaat: null };
    const n = getNextPrayer(ist("2026-12-04", "11:00"), [s], []);
    expect(n?.prayer).toBe("dhuhr");
  });

  it("falls back to adhan when jamaat is unconfirmed", () => {
    const s = schedule();
    s.times.asr = { adhan: "16:15", jamaat: null };
    const n = getNextPrayer(ist("2026-12-01", "14:00"), [s], []);
    expect(n).toMatchObject({ prayer: "asr", kind: "adhan", time: "16:15" });
  });

  it("skips unconfirmed prayers", () => {
    const s = schedule();
    s.times.asr = { adhan: null, jamaat: null };
    expect(getNextPrayer(ist("2026-12-01", "14:00"), [s], [])?.prayer).toBe("maghrib");
  });

  it("applies date-specific overrides", () => {
    const n = getNextPrayer(ist("2026-12-01", "14:00"), [schedule()], [
      { date: "2026-12-01", prayer: "asr", adhan: "16:00", jamaat: "16:20" },
    ]);
    expect(n?.time).toBe("16:20");
  });

  it("ignores schedules before publishAt (scheduled publishing)", () => {
    const s = schedule({ publishAt: "2026-12-05T00:00:00Z" });
    expect(getNextPrayer(ist("2026-12-01", "14:00"), [s], [])).toBeNull();
  });

  it("drops malformed times instead of guessing", () => {
    const s = schedule();
    s.times.asr = { adhan: "25:99", jamaat: "4pm" };
    expect(getNextPrayer(ist("2026-12-01", "14:00"), [s], [])?.prayer).toBe("maghrib");
  });
});

describe("schedule selection", () => {
  it("prefers a Ramadan schedule in range over the regular one", () => {
    const regular = schedule({ id: "r" });
    const ramadan = schedule({ id: "ram", isRamadan: true, validFrom: "2027-02-08", validTo: "2027-03-09" });
    const now = ist("2027-02-10", "10:00");
    expect(scheduleForDate([regular, ramadan], "2027-02-10", now)?.id).toBe("ram");
    expect(scheduleForDate([regular, ramadan], "2027-03-10", now)?.id).toBe("r");
  });
  it("exposes the schedule used for a day", () => {
    const { schedule: used } = timesForDate([schedule()], [], "2026-12-01", new Date());
    expect(used?.id).toBe("s1");
  });
});

describe("formatting", () => {
  it("formats countdowns", () => {
    expect(formatCountdown(3_723_000)).toBe("01:02:03");
    expect(formatCountdown(-5)).toBe("00:00:00");
  });
  it("formats 12h times", () => {
    expect(to12h("00:05")).toBe("12:05 AM");
    expect(to12h("13:30")).toBe("1:30 PM");
    expect(to12h("12:00")).toBe("12:00 PM");
  });
});

import { calcPrayerTimes } from "@/lib/prayer-calc";
import { timesWithEstimates, getNextPrayer as gnp } from "@/lib/prayer";

describe("estimated prayer times (fallback until committee confirms)", () => {
  const geo = { lat: 13.9134632, lng: 78.7607925 };
  it("produces plausible Devapatla start times in order", () => {
    const t = calcPrayerTimes("2026-12-01", geo.lat, geo.lng);
    expect(t).toEqual({ fajr: "05:07", dhuhr: "12:05", asr: "16:09", maghrib: "17:46", isha: "19:00" });
    const order = [t.fajr, t.dhuhr, t.asr, t.maghrib, t.isha];
    expect([...order].sort()).toEqual(order);
  });
  it("estimates only adhan, never jamaat or jumu'ah, and flags them", () => {
    const r = timesWithEstimates([], [], "2026-12-04", new Date("2026-12-01T00:00:00Z"), geo);
    expect(r.estimated).toEqual(["fajr", "dhuhr", "asr", "maghrib", "isha"]);
    expect(r.times.fajr.jamaat).toBeNull();
    expect(r.times.jumuah).toEqual({ adhan: null, jamaat: null });
  });
  it("committee times win over estimates", () => {
    const sched = [{ id: "s", label: "x", validFrom: null, validTo: null, isRamadan: false, status: "published" as const, publishAt: null, updatedAt: "", times: { fajr: { adhan: "05:00", jamaat: "05:20" }, dhuhr: { adhan: null, jamaat: null }, asr: { adhan: null, jamaat: null }, maghrib: { adhan: null, jamaat: null }, isha: { adhan: null, jamaat: null }, jumuah: { adhan: null, jamaat: null } } }];
    const r = timesWithEstimates(sched, [], "2026-12-02", new Date("2026-12-01T00:00:00Z"), geo);
    expect(r.times.fajr).toEqual({ adhan: "05:00", jamaat: "05:20" });
    expect(r.estimated).not.toContain("fajr");
  });
  it("next prayer uses estimates only when asked", () => {
    const now = new Date("2026-12-01T10:00:00Z"); // 15:30 IST
    expect(gnp(now, [], [])).toBeNull();
    expect(gnp(now, [], [], 2, geo)).toMatchObject({ prayer: "asr", kind: "adhan", estimated: true });
  });
});
