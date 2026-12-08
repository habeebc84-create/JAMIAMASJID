"use client";
import { useActionState, useState } from "react";
import { completeSetup, type SetupState } from "./actions";
import { passwordProblems } from "@/lib/permissions";

export function SetupForm({ username }: { username: string }) {
  const [state, action, pending] = useActionState<SetupState, FormData>(completeSetup, {});
  const [pw, setPw] = useState("");
  const problems = pw ? passwordProblems(pw, username) : [];
  return (
    <form action={action} className="card mt-6 space-y-4 p-6" noValidate>
      <div>
        <label htmlFor="token" className="block text-sm font-semibold">Setup token</label>
        <input id="token" name="token" type="password" autoComplete="off" required maxLength={200} className="field mt-1" aria-describedby="token-help" />
        <p id="token-help" className="m-0 mt-1 text-xs text-ink-muted">The value of ADMIN_SETUP_TOKEN from the Vercel project’s environment variables.</p>
      </div>
      <div>
        <label htmlFor="username" className="block text-sm font-semibold">Username</label>
        <input id="username" type="text" value={username} readOnly aria-readonly="true" className="field mt-1 font-mono" />
      </div>
      <div>
        <label htmlFor="full_name" className="block text-sm font-semibold">Display name</label>
        <input id="full_name" name="full_name" type="text" defaultValue="Super Admin" required minLength={2} maxLength={120} className="field mt-1" />
      </div>
      <div>
        <label htmlFor="password" className="block text-sm font-semibold">Password</label>
        <input id="password" name="password" type="password" autoComplete="new-password" required maxLength={128} className="field mt-1" aria-describedby="pw-rules" value={pw} onChange={(e) => setPw(e.target.value)} />
        <p id="pw-rules" className="m-0 mt-1 text-xs text-ink-muted" aria-live="polite">
          {problems.length ? `Still needs: ${problems.join(", ")}.` : pw ? "Looks good." : "At least 12 characters with upper- and lower-case letters and a number."}
        </p>
      </div>
      <div>
        <label htmlFor="confirm" className="block text-sm font-semibold">Confirm password</label>
        <input id="confirm" name="confirm" type="password" autoComplete="new-password" required maxLength={128} className="field mt-1" />
      </div>
      {state.error && <p role="alert" className="m-0 text-sm font-semibold text-red-700 night:text-red-300">{state.error}</p>}
      <button type="submit" className="btn btn-primary w-full" disabled={pending}>{pending ? "Creating…" : "Create Super Admin"}</button>
    </form>
  );
}
