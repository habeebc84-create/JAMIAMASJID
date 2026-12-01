"use client";
import { useActionState, useState } from "react";
import { signIn, type LoginState } from "./actions";

export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(signIn, {});
  const [show, setShow] = useState(false);
  return (
    <form action={action} className="card mt-6 space-y-4 p-6" noValidate aria-describedby={state.error ? "login-error" : undefined}>
      <div>
        <label htmlFor="username" className="block text-sm font-semibold">Username</label>
        <input id="username" name="username" type="text" autoComplete="username" autoCapitalize="none" spellCheck={false} required maxLength={32} className="field mt-1" />
      </div>
      <div>
        <label htmlFor="password" className="block text-sm font-semibold">Password</label>
        <div className="relative mt-1">
          <input id="password" name="password" type={show ? "text" : "password"} autoComplete="current-password" required maxLength={128} className="field pe-20" />
          <button type="button" onClick={() => setShow((v) => !v)} className="absolute inset-y-0 end-0 px-3 text-sm font-semibold underline" aria-pressed={show} aria-controls="password">
            {show ? "Hide" : "Show"}
          </button>
        </div>
      </div>
      {state.error && <p id="login-error" role="alert" className="m-0 text-sm font-semibold text-red-700 night:text-red-300">{state.error}</p>}
      <button type="submit" className="btn btn-primary w-full" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
    </form>
  );
}
