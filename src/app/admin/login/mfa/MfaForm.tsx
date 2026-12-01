"use client";
import { useActionState } from "react";
import { verifyMfa, type LoginState } from "../actions";

export function MfaForm({ factorId }: { factorId: string }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(verifyMfa, {});
  return (
    <form action={action} className="card mt-6 space-y-4 p-6" noValidate>
      <input type="hidden" name="factor_id" value={factorId} />
      <div>
        <label htmlFor="code" className="block text-sm font-semibold">6-digit code</label>
        <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required className="field mt-1 text-center font-mono text-2xl tracking-[0.4em]" />
      </div>
      {state.error && <p role="alert" className="m-0 text-sm font-semibold text-red-700 night:text-red-300">{state.error}</p>}
      <button type="submit" className="btn btn-primary w-full" disabled={pending}>{pending ? "Checking…" : "Verify"}</button>
    </form>
  );
}
