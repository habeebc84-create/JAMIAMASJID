"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { isDbConfigured } from "@/lib/db/runner";
import { runFirstSetup } from "@/lib/auth/setup";
import { loginRateLimit } from "@/lib/rate-limit";

export type SetupState = { error?: string };

const MESSAGES: Record<string, string> = {
  "no-token-configured": "Setup is switched off: ADMIN_SETUP_TOKEN is not set (at least 24 characters) in the server environment.",
  "bad-token": "The setup token is not correct.",
  "already-done": "Setup has already been completed. Sign in instead.",
  mismatch: "The passwords do not match.",
  "bad-name": "Enter a name of 2–120 characters.",
};

export async function completeSetup(_prev: SetupState, form: FormData): Promise<SetupState> {
  if (!isDbConfigured()) return { error: "Admin is not connected to a database yet." };
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "local";
  if (!(await loginRateLimit(`setup:${ip}`, 5, 15 * 60))) return { error: "Too many attempts. Please wait 15 minutes." };
  const s = (k: string) => String(form.get(k) ?? "").slice(0, 200);
  let result;
  try {
    result = await runFirstSetup({ token: s("token"), fullName: s("full_name"), password: s("password"), confirm: s("confirm") });
  } catch (err) {
    console.error("[setup] failed:", (err as { code?: string }).code ?? (err as Error).message);
    return { error: "Could not reach the database. Try again in a minute." };
  }
  if (!result.ok) {
    if (result.reason === "weak-password") return { error: `The password needs: ${result.detail}.` };
    return { error: MESSAGES[result.reason] };
  }
  redirect("/admin/login?setup=done");
}
