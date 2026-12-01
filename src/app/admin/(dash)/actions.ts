"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireModule } from "@/lib/admin/context";
import { GENERIC_MODULES, parseForm, uuidSchema, amountSchema } from "@/lib/admin/modules";
import { isRole, type ModuleKey } from "@/lib/rbac";
import { z } from "zod";

export type ActionState = { ok?: string; error?: string; fieldErrors?: Record<string, string> };

function moduleOf(form: FormData) {
  const key = String(form.get("_module") ?? "") as ModuleKey;
  const mod = GENERIC_MODULES[key];
  if (!mod) throw new Error("Unknown module");
  return mod;
}

function dbError(message: string): ActionState {
  // Do not leak SQL details; RLS / trigger refusals surface as a plain message.
  if (/row-level security|permission denied|not allowed|only /i.test(message)) return { error: "You are not permitted to make this change." };
  if (/duplicate key/i.test(message)) return { error: "An item with this slug/key already exists." };
  return { error: "Could not save. Please check the fields and try again." };
}

export async function saveRecord(_prev: ActionState, form: FormData): Promise<ActionState> {
  const mod = moduleOf(form);
  const ctx = await requireModule(mod.key, "write");
  const parsed = parseForm(mod.fields, form);
  if (!parsed.ok) return { error: "Please fix the highlighted fields.", fieldErrors: parsed.errors };
  const data = parsed.data;
  if (mod.stamp === "approved_by") data.approved_by = data.status === "published" ? ctx.userId : null;
  if (mod.key === "translations") data.reviewed_by = data.reviewed ? ctx.userId : null;

  const idRaw = form.get("id");
  const id = idRaw ? uuidSchema.safeParse(idRaw) : null;
  if (idRaw && !id?.success) return { error: "Invalid record." };
  const q = id?.success
    ? ctx.supabase.from(mod.table).update(data).eq("id", id.data)
    : ctx.supabase.from(mod.table).insert(data);
  const { error } = await q;
  if (error) return dbError(error.message);
  if (mod.key === "prayer-times") await ctx.supabase.from("mosque_settings").update({ prayer_times_updated_at: new Date().toISOString() }).eq("id", 1);
  revalidatePath("/", "layout");
  redirect(`/admin/${mod.key}?saved=1`);
}

export async function deleteRecord(form: FormData) {
  const mod = moduleOf(form);
  const ctx = await requireModule(mod.key, "write");
  const id = uuidSchema.parse(form.get("id"));
  await ctx.supabase.from(mod.table).delete().eq("id", id);
  revalidatePath("/", "layout");
  redirect(`/admin/${mod.key}`);
}

const settingsSchema = z.object({
  ramadan_mode: z.boolean(),
  publish_financial_summary: z.boolean(),
  contact_phone: z.string().regex(/^\+?[0-9 ()-]{7,20}$/).nullable(),
  contact_email: z.email().nullable(),
  history_en: z.string().max(8000),
  visitor_en: z.string().max(4000),
  access_en: z.string().max(4000),
});

export async function saveSettings(_prev: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireModule("content", "write");
  const s = (k: string) => (typeof form.get(k) === "string" ? String(form.get(k)).trim() : "");
  const parsed = settingsSchema.safeParse({
    ramadan_mode: form.get("ramadan_mode") === "on",
    publish_financial_summary: form.get("publish_financial_summary") === "on",
    contact_phone: s("contact_phone") || null,
    contact_email: s("contact_email") || null,
    history_en: s("history_en"),
    visitor_en: s("visitor_en"),
    access_en: s("access_en"),
  });
  if (!parsed.success) return { error: "Please check the phone number, email and lengths." };
  const p = parsed.data;
  const { error } = await ctx.supabase.from("mosque_settings").update({
    ramadan_mode: p.ramadan_mode,
    publish_financial_summary: p.publish_financial_summary,
    contact_phone: p.contact_phone,
    contact_email: p.contact_email,
    history_text: p.history_en ? { en: p.history_en } : null,
    visitor_info: p.visitor_en ? { en: p.visitor_en } : null,
    accessibility_info: p.access_en ? { en: p.access_en } : null,
    updated_by: ctx.userId,
  }).eq("id", 1);
  if (error) return dbError(error.message);
  revalidatePath("/", "layout");
  return { ok: "Settings saved." };
}

// ---------- finance (through transactional, role-checked RPCs) ----------
const donationSchema = z.object({
  purpose_id: z.uuid().nullable(),
  amount: amountSchema,
  received_on: z.iso.date(),
  method: z.enum(["upi", "cash", "bank_transfer", "other"]),
  reference: z.string().max(120).nullable(),
  donor_name: z.string().max(120).nullable(),
  donor_contact: z.string().max(120).nullable(),
  anonymous: z.boolean(),
});

export async function recordDonation(_prev: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireModule("donations", "write");
  const s = (k: string) => (typeof form.get(k) === "string" && String(form.get(k)).trim() ? String(form.get(k)).trim() : null);
  const parsed = donationSchema.safeParse({
    purpose_id: s("purpose_id"), amount: s("amount") ?? "", received_on: s("received_on"), method: s("method"),
    reference: s("reference"), donor_name: s("donor_name"), donor_contact: s("donor_contact"), anonymous: form.get("anonymous") === "on",
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid donation" };
  const d = parsed.data;
  const { error } = await ctx.supabase.rpc("record_donation", {
    p_purpose_id: d.purpose_id, p_amount_paise: d.amount, p_received_on: d.received_on, p_method: d.method,
    p_reference: d.reference, p_donor_name: d.anonymous ? null : d.donor_name, p_donor_contact: d.anonymous ? null : d.donor_contact, p_anonymous: d.anonymous,
  });
  if (error) return dbError(error.message);
  revalidatePath("/admin/donations");
  return { ok: "Donation recorded." };
}

const expenseSchema = z.object({
  category: z.string().min(2).max(80),
  description: z.string().min(2).max(500),
  amount: amountSchema,
  spent_on: z.iso.date(),
});

export async function recordExpense(_prev: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireModule("expenses", "write");
  const s = (k: string) => String(form.get(k) ?? "").trim();
  const parsed = expenseSchema.safeParse({ category: s("category"), description: s("description"), amount: s("amount"), spent_on: s("spent_on") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid expense" };
  const e = parsed.data;
  const { error } = await ctx.supabase.rpc("record_expense", { p_category: e.category, p_description: e.description, p_amount_paise: e.amount, p_spent_on: e.spent_on });
  if (error) return dbError(error.message);
  revalidatePath("/admin/expenses");
  return { ok: "Expense recorded." };
}

// ---------- roles ----------
export async function grantRole(_prev: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireModule("security", "write");
  const user = uuidSchema.safeParse(form.get("user_id"));
  const role = form.get("role_key");
  if (!user.success || !isRole(role)) return { error: "Choose a valid user id and role." };
  const { error } = await ctx.supabase.from("user_roles").insert({ user_id: user.data, role_key: role, granted_by: ctx.userId });
  if (error) return dbError(error.message);
  revalidatePath("/admin/security");
  return { ok: "Role granted." };
}

export async function revokeRole(form: FormData) {
  const ctx = await requireModule("security", "write");
  const user = uuidSchema.parse(form.get("user_id"));
  const role = form.get("role_key");
  if (!isRole(role)) throw new Error("Invalid role");
  if (user === ctx.userId && role === "super_admin") throw new Error("You cannot remove your own super administrator role.");
  await ctx.supabase.from("user_roles").delete().eq("user_id", user).eq("role_key", role);
  revalidatePath("/admin/security");
}

// ---------- payment details (four-eyes: submitter cannot verify) ----------
const paySchema = z.object({
  account_name: z.string().min(2).max(120),
  upi_id: z.string().regex(/^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/, "Invalid UPI ID"),
  bank_details: z.string().max(500).nullable(),
});

export async function submitPaymentDetails(_prev: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireModule("donations", "write");
  const s = (k: string) => String(form.get(k) ?? "").trim();
  const parsed = paySchema.safeParse({ account_name: s("account_name"), upi_id: s("upi_id"), bank_details: s("bank_details") || null });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid details" };
  const { error } = await ctx.supabase.from("verified_payment_details").insert({ ...parsed.data, is_active: false });
  if (error) return dbError(error.message);
  revalidatePath("/admin/donations");
  return { ok: "Submitted. A different administrator must verify these details before they appear publicly." };
}

export async function verifyPaymentDetails(form: FormData) {
  const ctx = await requireModule("donations", "write");
  const id = uuidSchema.parse(form.get("id"));
  // DB trigger rejects verification by the same person who submitted the details.
  await ctx.supabase.from("verified_payment_details").update({ is_active: true, verified_by: ctx.userId, verified_at: new Date().toISOString() }).eq("id", id);
  revalidatePath("/", "layout");
}

// ---------- notifications ----------
export async function saveNotifications(_prev: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireModule("notifications", "write");
  const { error } = await ctx.supabase.from("notification_preferences").upsert({
    user_id: ctx.userId,
    email_on_publish: form.get("email_on_publish") === "on",
    email_on_donation_record: form.get("email_on_donation_record") === "on",
    weekly_digest: form.get("weekly_digest") === "on",
  });
  if (error) return dbError(error.message);
  return { ok: "Preferences saved. (Email sending is not connected yet — see README.)" };
}
