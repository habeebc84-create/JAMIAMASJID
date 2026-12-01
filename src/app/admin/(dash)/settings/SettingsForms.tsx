"use client";
import { useActionState } from "react";
import type { ActionState } from "@/lib/admin/context";
import { saveMasjidDetails, setRamadanMode } from "./actions";

function Result({ s }: { s: ActionState }) {
  if (s.error) return <p role="alert" className="m-0 text-sm font-semibold text-red-700 night:text-red-300">{s.error}</p>;
  if (s.ok) return <p role="status" className="m-0 text-sm font-semibold text-heading">{s.ok}</p>;
  return null;
}

export function RamadanToggle({ on }: { on: boolean }) {
  const [s, run, pending] = useActionState<ActionState, FormData>(setRamadanMode, {});
  return (
    <form action={run} className="card mb-6 flex flex-wrap items-center gap-4 p-4">
      <label className="flex items-center gap-2 font-semibold">
        <input type="checkbox" name="ramadan_mode" defaultChecked={on} className="h-5 w-5" /> Ramadan mode on the public website
      </label>
      <button className="btn btn-outline btn-sm" disabled={pending}>{pending ? "Saving…" : "Save"}</button>
      <p className="m-0 w-full text-xs text-ink-muted">Switch on only when the committee confirms the start of Ramadan for Devapatla. Shows the Ramadan theme and the Sehri / Iftar / Taraweeh timetable.</p>
      <Result s={s} />
    </form>
  );
}

const en = (v: unknown) => (v && typeof v === "object" ? String((v as Record<string, string>).en ?? "") : "");

export function MasjidDetailsForm({ row, canPublish }: { row: Record<string, unknown>; canPublish: boolean }) {
  const [s, run, pending] = useActionState<ActionState, FormData>(saveMasjidDetails, {});
  return (
    <section id="masjid-details" aria-labelledby="md-h" className="mb-10">
      <h2 id="md-h" className="m-0 font-display text-3xl text-heading">Masjid details</h2>
      <p className="m-0 mt-1 text-sm text-ink-muted">Verified facts only. Leave a field empty if it is not confirmed — empty fields are hidden on the website.{!canPublish && " Saving needs the Publish permission."}</p>
      <form action={run} className="card mt-4 grid gap-4 p-5 sm:grid-cols-2">
        <label className="text-sm font-semibold">Phone<input name="contact_phone" type="tel" defaultValue={String(row.contact_phone ?? "")} className="field mt-1" /></label>
        <label className="text-sm font-semibold">Email<input name="contact_email" type="email" defaultValue={String(row.contact_email ?? "")} className="field mt-1" /></label>
        <label className="text-sm font-semibold sm:col-span-2">History (committee-approved, English)<textarea name="history_text" defaultValue={en(row.history_text)} maxLength={4000} className="field mt-1" /></label>
        <label className="text-sm font-semibold">Visitor information<textarea name="visitor_info" defaultValue={en(row.visitor_info)} maxLength={2000} className="field mt-1" /></label>
        <label className="text-sm font-semibold">Accessibility information<textarea name="accessibility_info" defaultValue={en(row.accessibility_info)} maxLength={2000} className="field mt-1" /></label>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <button className="btn btn-primary" disabled={pending || !canPublish}>{pending ? "Saving…" : "Save & publish"}</button>
          <Result s={s} />
        </div>
      </form>
    </section>
  );
}
