"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dbError, FIXTURE_REFUSAL, NOT_PERMITTED, requireAction, getAdmin, type ActionState } from "@/lib/admin/context";
import { can } from "@/lib/permissions";

const on = (f: FormData, k: string) => f.get(k) === "on" || f.get(k) === "true";

/** Ramadan mode (seasonal theme + Sehri/Iftar/Taraweeh on the site). Needs Prayer Timings → Publish. */
export async function setRamadanMode(_p: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireAction("prayers", "publish");
  if (!ctx) return NOT_PERMITTED;
  if (ctx.mode === "fixture") return FIXTURE_REFUSAL;
  const { error } = await ctx.db.from("mosque_settings").update({ ramadan_mode: on(form, "ramadan_mode"), updated_by: ctx.id.userId }).eq("id", 1);
  if (error) return dbError(error.message);
  revalidatePath("/", "layout");
  return { ok: on(form, "ramadan_mode") ? "Ramadan mode is ON." : "Ramadan mode is OFF." };
}

const details = z.object({
  contact_phone: z.string().trim().max(20).regex(/^(\+?[0-9 ()-]{7,20})?$/, "Invalid phone"),
  contact_email: z.union([z.literal(""), z.email()]),
  history_text: z.string().trim().max(4000),
  visitor_info: z.string().trim().max(2000),
  accessibility_info: z.string().trim().max(2000),
});

/** Public masjid details. Only verified facts; empty fields stay hidden on the site. Needs Website Content → Publish. */
export async function saveMasjidDetails(_p: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireAction("content", "publish");
  if (!ctx) return { error: "Changing public masjid details needs the Website Content → Publish permission." };
  const raw = Object.fromEntries(["contact_phone", "contact_email", "history_text", "visitor_info", "accessibility_info"].map((k) => [k, String(form.get(k) ?? "")]));
  const p = details.safeParse(raw);
  if (!p.success) return { error: "Please check the phone number and email." };
  if (ctx.mode === "fixture") return FIXTURE_REFUSAL;
  const loc = (s: string) => (s ? { en: s } : null);
  const { error } = await ctx.db.from("mosque_settings").update({
    contact_phone: p.data.contact_phone || null,
    contact_email: p.data.contact_email || null,
    history_text: loc(p.data.history_text),
    visitor_info: loc(p.data.visitor_info),
    accessibility_info: loc(p.data.accessibility_info),
    updated_by: ctx.id.userId,
  }).eq("id", 1);
  if (error) return dbError(error.message);
  revalidatePath("/", "layout");
  return { ok: "Saved and published." };
}

/** Super Admin security switches. The database checks each flag's own permission again. */
export async function saveSecuritySettings(_p: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireAction("security", "edit");
  if (!ctx) return NOT_PERMITTED;
  if (ctx.mode === "fixture") return FIXTURE_REFUSAL;
  const patch: Record<string, unknown> = { updated_by: ctx.id.userId };
  if (can(ctx.id, "donations", "approve")) patch.donations_enabled = on(form, "donations_enabled");
  if (can(ctx.id, "reports", "publish")) patch.publish_financial_summary = on(form, "publish_financial_summary");
  const { error } = await ctx.db.from("mosque_settings").update(patch).eq("id", 1);
  if (error) return dbError(error.message);
  revalidatePath("/", "layout");
  return { ok: "Security settings saved." };
}

/** Each admin's own notification preferences (RLS: own row only). */
export async function saveNotificationPrefs(_p: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await getAdmin();
  if (typeof ctx === "string") return NOT_PERMITTED;
  if (ctx.mode === "fixture") return FIXTURE_REFUSAL;
  const { error } = await ctx.db.from("notification_preferences").upsert({
    user_id: ctx.id.userId,
    email_on_publish: on(form, "email_on_publish"),
    email_on_donation_record: on(form, "email_on_donation_record"),
    weekly_digest: on(form, "weekly_digest"),
  });
  if (error) return dbError(error.message);
  return { ok: "Preferences saved. (Email delivery is not connected yet — in-app notifications only.)" };
}

export async function markAllRead(): Promise<ActionState> {
  const ctx = await getAdmin();
  if (typeof ctx === "string") return NOT_PERMITTED;
  await ctx.db.rpc("mark_notifications_read");
  revalidatePath("/admin", "layout");
  return { ok: "All notifications marked as read." };
}
