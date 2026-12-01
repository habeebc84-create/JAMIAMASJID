"use client";
import { useActionState } from "react";
import type { ActionState } from "@/lib/admin/context";

type Act = (s: ActionState, f: FormData) => Promise<ActionState>;

function Out({ s }: { s: ActionState }) {
  if (s.error) return <p role="alert" className="m-0 text-sm font-semibold text-red-700 night:text-red-300">{s.error}</p>;
  if (s.ok) return <p role="status" className="m-0 text-sm font-semibold text-heading">{s.ok}</p>;
  return null;
}

export function PrefsForm({ action, prefs }: { action: Act; prefs: Record<string, unknown> }) {
  const [s, run, pending] = useActionState<ActionState, FormData>(action, {});
  const box = (name: string, label: string) => (
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" name={name} defaultChecked={prefs[name] === true} className="h-5 w-5" />{label}</label>
  );
  return (
    <form action={run} className="card mt-4 grid gap-3 p-5">
      {box("email_on_publish", "Email me when content I can approve is waiting")}
      {box("email_on_donation_record", "Email me when a donation is recorded (finance staff)")}
      {box("weekly_digest", "Weekly summary email")}
      <p className="m-0 text-xs text-ink-muted">Email sending is not connected yet; preferences are saved for when it is. In-app notifications always work.</p>
      <div className="flex flex-wrap items-center gap-3"><button className="btn btn-outline btn-sm" disabled={pending}>Save preferences</button><Out s={s} /></div>
    </form>
  );
}

export function SecurityForm({ action, row }: { action: Act; row: Record<string, unknown> }) {
  const [s, run, pending] = useActionState<ActionState, FormData>(action, {});
  return (
    <form action={run} className="card mt-4 grid gap-3 p-5">
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="donations_enabled" defaultChecked={row.donations_enabled === true} className="h-5 w-5" />Show the donation page with the verified UPI details (needs payment details verified by a second person)</label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="publish_financial_summary" defaultChecked={row.publish_financial_summary === true} className="h-5 w-5" />Show published financial report totals on the website (no donor names, no line items)</label>
      <div className="flex flex-wrap items-center gap-3"><button className="btn btn-primary btn-sm" disabled={pending}>Save</button><Out s={s} /></div>
    </form>
  );
}
