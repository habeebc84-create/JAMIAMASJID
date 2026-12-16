"use client";
import { useActionState, useRef, useState } from "react";
import type { ActionState } from "@/lib/admin/context";
import {
  ACTION_LABELS, ACTIONS, DESIGNATION_LABELS, DESIGNATIONS, MODULE_ACTIONS, MODULE_LABELS, MODULES, SUPER_ADMIN_ONLY,
  permKey, templatePermissions, type Designation,
} from "@/lib/permissions";
import { createAdminUser, resetPassword, setDesignation, setPermissions, updateAdminProfile } from "./actions";

type Act = (s: ActionState, f: FormData) => Promise<ActionState>;
const GRANTABLE = MODULES.filter((m) => !SUPER_ADMIN_ONLY.includes(m));

function Out({ s }: { s: ActionState }) {
  if (s.error) return <p role="alert" className="m-0 text-sm font-semibold text-red-700 night:text-red-300">{s.error}</p>;
  if (s.ok) return <p role="status" className="m-0 text-sm font-semibold text-heading">{s.ok}</p>;
  return null;
}

/**
 * Checkbox permission matrix (module × View/Create/Edit/Delete/Approve/Publish/Export)
 * with Select All, Deselect All and Apply Role Template. Super-Admin-only modules are
 * shown locked. The server sanitises and the database re-checks whatever is submitted.
 */
export function PermissionMatrix({ initial, designation, disabled = false }: { initial: string[]; designation: Designation; disabled?: boolean }) {
  const [sel, setSel] = useState<Set<string>>(new Set(initial));
  const [tpl, setTpl] = useState<Designation>(designation === "super_admin" ? "editor" : designation);
  const toggle = (k: string) => setSel((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const all = GRANTABLE.flatMap((m) => MODULE_ACTIONS[m].map((a) => permKey(m, a)));
  if (designation === "super_admin") {
    return <p className="card m-0 p-4 text-sm">Super Admins hold every permission, including User Management, Access Permissions, Security and Audit Logs. Nothing to tick.</p>;
  }
  return (
    <fieldset className="card m-0 min-w-0 p-4" disabled={disabled}>
      <legend className="px-1 text-sm font-semibold">Individual permissions</legend>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-outline btn-sm" onClick={() => setSel(new Set(all))}>Select All</button>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => setSel(new Set())}>Deselect All</button>
        <label className="flex items-center gap-2 text-sm">
          <span className="sr-only">Template</span>
          <select className="field !w-auto !py-1" value={tpl} onChange={(e) => setTpl(e.target.value as Designation)}>
            {DESIGNATIONS.filter((d) => d !== "super_admin").map((d) => <option key={d} value={d}>{DESIGNATION_LABELS[d]}</option>)}
          </select>
        </label>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => setSel(new Set(templatePermissions(tpl)))}>Apply Role Template</button>
        <span className="text-xs text-ink-muted" aria-live="polite">{sel.size} selected</span>
      </div>
      <div className="overflow-x-auto">
        <table className="admin-table w-full min-w-[680px] border-collapse text-sm">
          <caption className="sr-only">Permission matrix</caption>
          <thead><tr><th scope="col">Module</th>{ACTIONS.map((a) => <th key={a} scope="col" className="text-center">{ACTION_LABELS[a]}</th>)}</tr></thead>
          <tbody>
            {MODULES.map((m) => {
              const locked = SUPER_ADMIN_ONLY.includes(m);
              return (
                <tr key={m}>
                  <th scope="row" className="text-start font-semibold">{MODULE_LABELS[m]}{locked && <span className="ms-1 text-xs font-normal text-ink-muted">(Super Admin only)</span>}</th>
                  {ACTIONS.map((a) => {
                    const k = permKey(m, a);
                    const exists = MODULE_ACTIONS[m].includes(a);
                    if (!exists) return <td key={a} className="text-center text-ink-muted" aria-label="Not applicable">–</td>;
                    return (
                      <td key={a} className="text-center">
                        <input type="checkbox" name="perm" value={k} className="h-5 w-5" aria-label={`${MODULE_LABELS[m]}: ${ACTION_LABELS[a]}`}
                          checked={!locked && sel.has(k)} disabled={locked} onChange={() => toggle(k)} />
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </fieldset>
  );
}

export function CreateUserForm() {
  const [s, run, pending] = useActionState<ActionState, FormData>(createAdminUser, {});
  const [designation, setD] = useState<Designation>("editor");
  const [key, setKey] = useState(0);
  const e = (n: string) => s.fieldErrors?.[n];
  const field = (name: string, label: string, type = "text", extra: Record<string, unknown> = {}) => (
    <label className="text-sm font-semibold">{label} *
      <input name={name} type={type} required className="field mt-1" aria-invalid={!!e(name)} aria-describedby={e(name) ? `${name}-err` : undefined} {...extra} />
      {e(name) && <span id={`${name}-err`} className="mt-1 block text-sm font-normal text-red-700 night:text-red-300">{e(name)}</span>}
    </label>
  );
  return (
    <form action={run} className="card grid gap-4 p-5" noValidate
      onReset={(event) => {
        // Success redirects. On a validation error keep the identity, status and grants.
        event.preventDefault();
        for (const input of event.currentTarget.querySelectorAll<HTMLInputElement>('input[type="password"]')) {
          input.value = "";
        }
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {field("full_name", "Full name", "text", { maxLength: 120, autoComplete: "off" })}
        {field("username", "Username", "text", { maxLength: 32, autoComplete: "off", autoCapitalize: "none", spellCheck: false })}
        {field("password", "Temporary password", "password", { autoComplete: "new-password", maxLength: 128 })}
        {field("confirm", "Confirm password", "password", { autoComplete: "new-password", maxLength: 128 })}
        <label className="text-sm font-semibold">Designation *
          <select name="designation" className="field mt-1" value={designation} onChange={(ev) => { setD(ev.target.value as Designation); setKey((k) => k + 1); }}>
            {DESIGNATIONS.map((d) => <option key={d} value={d}>{DESIGNATION_LABELS[d]}</option>)}
          </select>
        </label>
        <fieldset className="text-sm"><legend className="font-semibold">Status *</legend>
          <label className="me-4 inline-flex items-center gap-2"><input type="radio" name="status" value="active" defaultChecked /> Active</label>
          <label className="inline-flex items-center gap-2"><input type="radio" name="status" value="suspended" /> Inactive</label>
        </fieldset>
      </div>
      <p className="m-0 text-xs text-ink-muted">Password: at least 12 characters with upper- and lower-case letters and a number, not containing the username. The user must change it at first sign-in. It is never shown or stored by this website — give it to them in person.</p>
      <PermissionMatrix key={key} initial={designation === "super_admin" ? [] : templatePermissions(designation)} designation={designation} />
      <Out s={s} />
      <div><button className="btn btn-primary" disabled={pending}>{pending ? "Creating…" : "Create administrator"}</button></div>
    </form>
  );
}

export function ProfileForm({ id, fullName, mfa }: { id: string; fullName: string; mfa: boolean }) {
  const [s, run, pending] = useActionState<ActionState, FormData>(updateAdminProfile, {});
  return (
    <form action={run} className="card grid gap-3 p-4">
      <input type="hidden" name="id" value={id} />
      <label className="text-sm font-semibold">Full name<input name="full_name" defaultValue={fullName} maxLength={120} className="field mt-1" /></label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="mfa_required" defaultChecked={mfa} className="h-5 w-5" />Require two-step verification (recommended for Super Admin and Treasurer)</label>
      <div className="flex flex-wrap items-center gap-3"><button className="btn btn-outline btn-sm" disabled={pending}>Save details</button><Out s={s} /></div>
    </form>
  );
}

export function DesignationForm({ id, designation }: { id: string; designation: Designation }) {
  const [s, run, pending] = useActionState<ActionState, FormData>(setDesignation, {});
  return (
    <form action={run} className="card grid gap-3 p-4">
      <input type="hidden" name="id" value={id} />
      <label className="text-sm font-semibold">Designation
        <select name="designation" defaultValue={designation} className="field mt-1">{DESIGNATIONS.map((d) => <option key={d} value={d}>{DESIGNATION_LABELS[d]}</option>)}</select>
      </label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="apply_template" defaultChecked className="h-5 w-5" />Replace current permissions with this designation&apos;s template</label>
      <div className="flex flex-wrap items-center gap-3"><button className="btn btn-outline btn-sm" disabled={pending}>Save designation</button><Out s={s} /></div>
    </form>
  );
}

export function PermissionsForm({ id, initial, designation }: { id: string; initial: string[]; designation: Designation }) {
  const [s, run, pending] = useActionState<ActionState, FormData>(setPermissions as Act, {});
  if (designation === "super_admin") return <PermissionMatrix initial={[]} designation="super_admin" />;
  return (
    <form action={run} className="grid gap-3">
      <input type="hidden" name="id" value={id} />
      <PermissionMatrix initial={initial} designation={designation} />
      <div className="flex flex-wrap items-center gap-3"><button className="btn btn-primary btn-sm" disabled={pending}>{pending ? "Saving…" : "Save permissions"}</button><Out s={s} /></div>
    </form>
  );
}

export function ResetPasswordForm({ id, username }: { id: string; username: string }) {
  const [s, run, pending] = useActionState<ActionState, FormData>(resetPassword, {});
  const ref = useRef<HTMLFormElement>(null);
  return (
    <form ref={ref} action={run} className="card grid gap-3 p-4" noValidate>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="username" value={username} />
      <input type="text" name="u" value={username} autoComplete="username" readOnly hidden />
      <label className="text-sm font-semibold">New temporary password<input name="password" type="password" autoComplete="new-password" maxLength={128} className="field mt-1" /></label>
      <label className="text-sm font-semibold">Confirm<input name="confirm" type="password" autoComplete="new-password" maxLength={128} className="field mt-1" /></label>
      <p className="m-0 text-xs text-ink-muted">Signs the user out everywhere and forces a new password at next sign-in.</p>
      <div className="flex flex-wrap items-center gap-3"><button className="btn btn-outline btn-sm" disabled={pending}>Reset password</button><Out s={s} /></div>
    </form>
  );
}
