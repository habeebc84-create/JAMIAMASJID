"use client";
import { useEffect, useState } from "react";
import { formatCountdown, getNextPrayer, type PrayerOverride, type PrayerSchedule, type PrayerKey } from "@/lib/prayer";

type Labels = { today: string; now: string; next: string; in: string; noNext: string; approx: string; jamaat: string; adhan: string } & Record<PrayerKey, string>;

/** Live IST date/clock and countdown explicitly distinguishing estimates from confirmed times. Renders nothing time-based until mounted (no hydration mismatch). */
export function NextPrayer({
  schedules, overrides, labels, htmlLang, compact = false, where,
}: { where?: { lat: number; lng: number }; schedules: PrayerSchedule[]; overrides: PrayerOverride[]; labels: Labels; htmlLang: string; compact?: boolean }) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- client clock starts after mount
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const fmtDate = (d: Date) =>
    new Intl.DateTimeFormat(htmlLang, { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(d);
  const fmtTime = (d: Date) =>
    new Intl.DateTimeFormat(htmlLang, { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", second: compact ? undefined : "2-digit" }).format(d);

  const next = now ? getNextPrayer(now, schedules, overrides, 2, where) : null;

  return (
    <div className={`flex flex-wrap items-center gap-x-6 gap-y-1 ${compact ? "text-sm" : "text-[0.95rem]"}`}>
      <p className="m-0">
        <span className="text-ink-muted">{labels.today}: </span>
        <time suppressHydrationWarning>{now ? fmtDate(now) : "\u00a0"}</time>
      </p>
      <p className="m-0">
        <span className="text-ink-muted">{labels.now}: </span>
        <time suppressHydrationWarning className="tabular-nums">{now ? fmtTime(now) : "\u00a0"}</time>
      </p>
      <p className="m-0" aria-live="off">
        {next ? (
          <>
            <span className="text-ink-muted">{labels.next}: </span>
            <strong>{labels[next.prayer]}</strong>{" "}
            <span className="text-ink-muted">({next.estimated ? labels.approx : labels[next.kind]})</span>{" "}
            {labels.in} <span className="tabular-nums" dir="ltr">{formatCountdown(next.at.getTime() - (now?.getTime() ?? 0))}</span>
          </>
        ) : now ? (
          <span className="text-ink-muted">{labels.noNext}</span>
        ) : null}
      </p>
    </div>
  );
}
