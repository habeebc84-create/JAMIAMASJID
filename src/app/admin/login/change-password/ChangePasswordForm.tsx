"use client";
import { useActionState, useState } from "react";
import { changePassword, type LoginState } from "../actions";
import { passwordProblems } from "@/lib/permissions";

export function ChangePasswordForm({ username }: { username: string }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(changePassword, {});
  const [next, setNext] = useState("");
  const problems = next ? passwordProblems(next, username) : [];
  return (
    <form action={action} className="card mt-6 space-y-4 p-6" noValidate>
      <div>
        <label htmlFor="current" className="block text-sm font-semibold">Current (temporary) password</label>
        <input id="current" name="current" type="password" autoComplete="current-password" required maxLength={128} className="field mt-1" />
      </div>
      <div>
        <label htmlFor="next" className="block text-sm font-semibold">New password</label>
        <input id="next" name="next" type="password" autoComplete="new-password" required maxLength={128} className="field mt-1" aria-describedby="pw-rules" value={next} onChange={(e) => setNext(e.target.value)} />
        <p id="pw-rules" className="m-0 mt-1 text-xs text-ink-muted" aria-live="polite">
          {problems.length ? `Still needs: ${problems.join(", ")}.` : next ? "Looks good." : "At least 12 characters with upper- and lower-case letters and a number."}
        </p>
      </div>
      <div>
        <label htmlFor="confirm" className="block text-sm font-semibold">Confirm new password</label>
        <input id="confirm" name="confirm" type="password" autoComplete="new-password" required maxLength={128} className="field mt-1" />
      </div>
      {state.error && <p role="alert" className="m-0 text-sm font-semibold text-red-700 night:text-red-300">{state.error}</p>}
      <button type="submit" className="btn btn-primary w-full" disabled={pending}>{pending ? "Saving…" : "Save new password"}</button>
    </form>
  );
}
