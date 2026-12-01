"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createSessionClient } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";

export type LoginState = { error?: string };

const schema = z.object({
  email: z.email().max(254),
  password: z.string().min(8).max(200),
});

export async function signIn(_prev: LoginState, form: FormData): Promise<LoginState> {
  const generic = { error: "Invalid email or password." };
  const supabase = await createSessionClient();
  if (!supabase) return { error: "Admin is not connected to Supabase yet." };

  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local";
  const parsed = schema.safeParse({ email: form.get("email"), password: form.get("password") });
  const email = parsed.success ? parsed.data.email.toLowerCase() : "invalid";
  const byIp = rateLimit(`ip:${ip}`, 20, 15 * 60_000);
  const byEmail = rateLimit(`email:${email}`, 5, 15 * 60_000);
  if (!byIp.ok || !byEmail.ok) return { error: "Too many attempts. Please wait a few minutes and try again." };
  if (!parsed.success) return generic;

  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return generic; // never reveal whether the email exists
  await supabase.rpc("log_admin_event", { p_action: "LOGIN", p_table: "session" });
  redirect("/admin");
}

export async function signOut() {
  const supabase = await createSessionClient();
  if (supabase) await supabase.auth.signOut();
  redirect("/admin/login");
}
