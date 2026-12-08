"use client";
import { useEffect } from "react";
import { getNextPrayer, type PrayerOverride, type PrayerSchedule } from "@/lib/prayer";

/**
 * Marks the timetable cell of the next prayer (data-next="true") so CSS can highlight it.
 * Runs only in the browser, because the page itself is cached; re-checked every 30 s.
 */
export function PrayerHighlight({ schedules, overrides, where, scope }: {
  schedules: PrayerSchedule[]; overrides: PrayerOverride[]; where?: { lat: number; lng: number }; scope: string;
}) {
  useEffect(() => {
    const root = document.getElementById(scope);
    if (!root) return;
    const mark = () => {
      const next = getNextPrayer(new Date(), schedules, overrides, 2, where)?.prayer;
      const key = next === "jumuah" ? "dhuhr" : next; // on Fridays Jumu'ah takes Dhuhr's place
      for (const cell of root.querySelectorAll<HTMLElement>("[data-prayer]")) {
        const on = key === cell.dataset.prayer;
        if ((cell.dataset.next === "true") !== on) cell.dataset.next = on ? "true" : "false";
      }
    };
    mark();
    const id = window.setInterval(mark, 30_000);
    return () => window.clearInterval(id);
  }, [schedules, overrides, where, scope]);
  return null;
}
