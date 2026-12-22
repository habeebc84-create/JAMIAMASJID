"use client";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import type { Field } from "@/lib/admin/modules";
import { PRAYER_KEYS, RAMADAN_KEYS, isoToIstLocal } from "@/lib/admin/modules";
import { saveRecord } from "./content-actions";
import type { ActionState } from "@/lib/admin/context";

const LOCALES = [
  { code: "en", label: "English", dir: "ltr" },
  { code: "te", label: "Telugu (needs review)", dir: "ltr" },
  { code: "ur", label: "Urdu (needs review)", dir: "rtl" },
  { code: "ar", label: "Arabic (needs review)", dir: "rtl" },
] as const;

type Row = Record<string, unknown>;

export function RecordForm({ module, fields, row, cancelHref, canPublish }: { module: string; fields: Field[]; row?: Row; cancelHref: string; canPublish: boolean }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveRecord, {});
  const err = (n: string) => state.fieldErrors?.[n];
  return (
    <form action={action} className="card mt-4 grid gap-4 p-5" noValidate>
      <input type="hidden" name="_module" value={module} />
      {row?.id ? <input type="hidden" name="id" value={String(row.id)} /> : null}
      {fields.map((f) => {
        const v = row?.[f.name];
        const id = `f-${f.name}`;
        const describedBy = err(f.name) ? `${id}-err` : f.help ? `${id}-help` : undefined;
        const label = (
          <span className="block text-sm font-semibold">{f.label}{f.required && <span aria-hidden="true"> *</span>}</span>
        );
        let control: React.ReactNode;
        switch (f.type) {
          case "bool":
            return (
              <div key={f.name}>
                <label className="flex items-center gap-2"><input type="checkbox" name={f.name} defaultChecked={v === true} className="h-5 w-5" aria-describedby={describedBy} />{label}</label>
                {f.help && <p id={`${id}-help`} className="m-0 text-xs text-ink-muted">{f.help}</p>}
                {err(f.name) && <p id={`${id}-err`} className="m-0 text-sm text-red-700 night:text-red-300">{err(f.name)}</p>}
              </div>
            );
          case "localized": {
            const obj = (v ?? {}) as Record<string, string>;
            return (
              <fieldset key={f.name} className="grid gap-2 rounded-xl border border-line p-3">
                <legend className="px-1 text-sm font-semibold">{f.label}{f.required && " *"}</legend>
                {LOCALES.map((l) => (
                  <label key={l.code} className="block text-xs text-ink-muted">{l.label}
                    {f.max && f.max > 300
                      ? <textarea name={`${f.name}.${l.code}`} dir={l.dir} defaultValue={obj[l.code] ?? ""} maxLength={f.max} className="field mt-1 text-base text-ink" />
                      : <input name={`${f.name}.${l.code}`} dir={l.dir} defaultValue={obj[l.code] ?? ""} maxLength={f.max} className="field mt-1 text-base text-ink" />}
                  </label>
                ))}
                {err(f.name) && <p role="alert" className="m-0 text-sm text-red-700 night:text-red-300">{err(f.name)}</p>}
              </fieldset>
            );
          }
          case "prayerTimes": {
            const t = (v ?? {}) as Record<string, { adhan?: string | null; jamaat?: string | null }>;
            return (
              <fieldset key={f.name} className="rounded-xl border border-line p-3">
                <legend className="px-1 text-sm font-semibold">{f.label}</legend>
                <p className="m-0 text-xs text-ink-muted">Leave blank if not confirmed. Times are Asia/Kolkata, 24-hour.</p>
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  {[...PRAYER_KEYS, ...RAMADAN_KEYS].map((p) => (
                    <div key={p} className="grid grid-cols-[5rem_1fr_1fr] items-center gap-2 sm:col-span-3">
                      <span className="text-sm capitalize">{p === "jumuah" ? "Jumu'ah" : p === "sehri" ? "Sehri (Ramadan)" : p === "iftar" ? "Iftar (Ramadan)" : p}</span>
                      <label className="text-xs text-ink-muted">Adhan<input type="time" name={`times.${p}.adhan`} defaultValue={t[p]?.adhan?.slice(0, 5) ?? ""} className="field mt-1" /></label>
                      <label className="text-xs text-ink-muted">Jamaat<input type="time" name={`times.${p}.jamaat`} defaultValue={t[p]?.jamaat?.slice(0, 5) ?? ""} className="field mt-1" /></label>
                    </div>
                  ))}
                </div>
                {err(f.name) && <p role="alert" className="m-0 text-sm text-red-700 night:text-red-300">{err(f.name)}</p>}
              </fieldset>
            );
          }
          case "select":
            control = (
              <select id={id} name={f.name} defaultValue={typeof v === "string" ? v : f.options?.[0]} className="field mt-1" aria-describedby={describedBy} aria-invalid={!!err(f.name)}>
                {f.options?.map((o) => <option key={o} value={o} disabled={f.name === "status" && o === "published" && !canPublish && v !== "published"}>{f.optionLabels?.[o] ?? o.replace(/_/g, " ")}{f.name === "status" && o === "published" && !canPublish ? " (needs Publish permission)" : ""}</option>)}
              </select>
            );
            break;
          case "textarea":
            control = <textarea id={id} name={f.name} defaultValue={typeof v === "string" ? v : ""} maxLength={f.max} className="field mt-1" aria-describedby={describedBy} aria-invalid={!!err(f.name)} />;
            break;
          default: {
            const type = f.type === "datetime" ? "datetime-local" : f.type === "date" ? "date" : f.type === "time" ? "time" : f.type === "email" ? "email" : f.type === "url" ? "url" : f.type === "phone" ? "tel" : "text";
            const value = f.type === "datetime" ? isoToIstLocal(v) : typeof v === "string" ? (f.type === "time" ? v.slice(0, 5) : v) : "";
            control = <input id={id} type={type} name={f.name} defaultValue={value} maxLength={f.max} required={f.required} className="field mt-1" aria-describedby={describedBy} aria-invalid={!!err(f.name)} />;
          }
        }
        return (
          <div key={f.name}>
            <label htmlFor={id}>{label}</label>
            {control}
            {f.help && <p id={`${id}-help`} className="m-0 mt-1 text-xs text-ink-muted">{f.help}</p>}
            {err(f.name) && <p id={`${id}-err`} className="m-0 mt-1 text-sm text-red-700 night:text-red-300">{err(f.name)}</p>}
          </div>
        );
      })}
      {state.error && <p role="alert" className="m-0 font-semibold text-red-700 night:text-red-300">{state.error}</p>}
      <div className="flex flex-wrap gap-3">
        <button type="submit" className="btn btn-primary" disabled={pending}>{pending ? "Saving…" : "Save"}</button>
        <a href={cancelHref} className="btn btn-outline">Cancel</a>
      </div>
    </form>
  );
}

export function SimpleForm({ action, children, submit }: { action: (s: ActionState, f: FormData) => Promise<ActionState>; children: React.ReactNode; submit: string }) {
  const [state, run, pending] = useActionState<ActionState, FormData>(action, {});
  return (
    <form action={run} className="card mt-4 grid gap-4 p-5" noValidate>
      {children}
      {state.error && <p role="alert" className="m-0 font-semibold text-red-700 night:text-red-300">{state.error}</p>}
      {state.ok && <p role="status" className="m-0 font-semibold text-heading">{state.ok}</p>}
      <div><button type="submit" className="btn btn-primary" disabled={pending}>{pending ? "Saving…" : submit}</button></div>
    </form>
  );
}

/** A one-button form for row actions (verify, suspend…) that shows the result inline. */
export function ActionButton({ action, fields, label, confirm, tone = "outline" }: {
  action: (s: ActionState, f: FormData) => Promise<ActionState>;
  fields: Record<string, string>;
  label: string;
  confirm?: string;
  tone?: "outline" | "primary" | "danger";
}) {
  const [state, run] = useActionState<ActionState, FormData>(action, {});
  return (
    <form action={run} className="inline-flex flex-col items-start gap-1" onSubmit={(e) => { if (confirm && !window.confirm(confirm)) e.preventDefault(); }}>
      {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <Submit label={label} tone={tone} />
      {state.error && <span role="alert" className="text-xs font-semibold text-red-700 night:text-red-300">{state.error}</span>}
      {state.ok && <span role="status" className="text-xs font-semibold text-heading">{state.ok}</span>}
    </form>
  );
}

function Submit({ label, tone }: { label: string; tone: string }) {
  const { pending } = useFormStatus();
  const cls = tone === "primary" ? "btn btn-primary btn-sm" : tone === "danger" ? "btn btn-sm border-red-700 text-red-700 night:border-red-300 night:text-red-300" : "btn btn-outline btn-sm";
  return <button type="submit" className={cls} disabled={pending}>{pending ? "Working…" : label}</button>;
}
