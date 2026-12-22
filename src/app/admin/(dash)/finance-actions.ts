"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dbError, FIXTURE_REFUSAL, NOT_PERMITTED, requireAction, type ActionState, type AdminContext } from "@/lib/admin/context";
import { amountSchema, uuidSchema } from "@/lib/admin/modules";
import { detectImageType, MAX_UPLOAD_BYTES } from "@/lib/admin/image";

/**
 * Finance server actions. Every one re-checks the exact permission, then calls a
 * SECURITY DEFINER database function that checks it AGAIN and enforces the
 * ledger rules: positive amounts, no future dates, nothing is ever edited or
 * deleted (corrections and voids are new, audited entries), and a record can
 * only be verified by a different person than the one who entered it.
 * Nothing here invents a transaction or a balance.
 */

const METHODS = ["upi", "cash", "bank_transfer", "other"] as const;
const today = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
const dateSchema = z.iso.date().refine((d) => d <= today(), "Date cannot be in the future");
const reason = z.string().trim().min(5, "Give a reason (at least 5 characters)").max(500);

/** Receipt / invoice upload into the PRIVATE finance bucket. Image or PDF, 5 MB, checked by magic bytes. */
async function uploadReceipt(ctx: AdminContext, file: FormDataEntryValue | null, kind: "donations" | "expenses"): Promise<{ path: string | null; error?: string }> {
  if (!(file instanceof File) || file.size === 0) return { path: null };
  if (file.size > MAX_UPLOAD_BYTES) return { path: null, error: "Receipt is larger than 4 MB. Please use a smaller file." };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const pdf = bytes.length > 4 && String.fromCharCode(...bytes.slice(0, 5)) === "%PDF-";
  const img = detectImageType(bytes);
  if (!pdf && (!img || img.mime === "image/avif")) return { path: null, error: "Receipt must be a JPG, PNG, WebP or PDF file." };
  const mime = pdf ? "application/pdf" : img!.mime;
  const path = `${kind}/${randomUUID()}.${pdf ? "pdf" : img!.ext}`;
  const { error } = await ctx.db.storage.from("finance").upload(path, bytes, { contentType: mime, upsert: false });
  if (error) return { path: null, error: "Could not upload the receipt." };
  return { path };
}

const donation = z.object({
  amount: amountSchema,
  received_on: dateSchema,
  method: z.enum(METHODS),
  reference: z.string().trim().max(120),
  purpose_id: z.union([z.literal(""), uuidSchema]),
  donor_name: z.string().trim().max(120),
  donor_contact: z.string().trim().max(120),
});

const pick = (form: FormData, keys: string[]) => Object.fromEntries(keys.map((k) => [k, String(form.get(k) ?? "")]));
const issues = (e: z.ZodError) => {
  const fieldErrors: Record<string, string> = {};
  for (const i of e.issues) fieldErrors[String(i.path[0])] ??= i.message;
  return { error: "Please fix the highlighted fields.", fieldErrors };
};

export async function recordDonation(_p: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireAction("donations", "create");
  if (!ctx) return NOT_PERMITTED;
  const p = donation.safeParse(pick(form, ["amount", "received_on", "method", "reference", "purpose_id", "donor_name", "donor_contact"]));
  if (!p.success) return issues(p.error);
  if (p.data.method !== "cash" && !p.data.reference) return { error: "UPI and bank transfers need the transaction reference.", fieldErrors: { reference: "Required for UPI / bank" } };
  if (ctx.mode === "fixture") return FIXTURE_REFUSAL;
  const anonymous = form.get("anonymous") === "on" || !p.data.donor_name;
  const up = await uploadReceipt(ctx, form.get("receipt"), "donations");
  if (up.error) return { error: up.error, fieldErrors: { receipt: up.error } };
  const { error } = await ctx.db.rpc("record_donation", {
    p_purpose_id: p.data.purpose_id || null, p_amount_paise: p.data.amount, p_received_on: p.data.received_on, p_method: p.data.method,
    p_reference: p.data.reference || null, p_donor_name: p.data.donor_name || null, p_donor_contact: p.data.donor_contact || null,
    p_anonymous: anonymous, p_receipt_path: up.path,
  });
  if (error) return dbError(error.message);
  revalidatePath("/admin/donations");
  return { ok: "Donation recorded. It counts in totals only after a second person verifies it." };
}

const expense = z.object({
  amount: amountSchema,
  spent_on: dateSchema,
  method: z.enum(METHODS),
  category: z.string().trim().min(2, "Choose or type a category").max(80),
  description: z.string().trim().min(2, "Describe the expense").max(500),
});

export async function recordExpense(_p: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireAction("expenses", "create");
  if (!ctx) return NOT_PERMITTED;
  const p = expense.safeParse(pick(form, ["amount", "spent_on", "method", "category", "description"]));
  if (!p.success) return issues(p.error);
  if (ctx.mode === "fixture") return FIXTURE_REFUSAL;
  const up = await uploadReceipt(ctx, form.get("receipt"), "expenses");
  if (up.error) return { error: up.error, fieldErrors: { receipt: up.error } };
  const { error } = await ctx.db.rpc("record_expense", {
    p_category: p.data.category, p_description: p.data.description, p_amount_paise: p.data.amount, p_spent_on: p.data.spent_on,
    p_method: p.data.method, p_receipt_path: up.path,
  });
  if (error) return dbError(error.message);
  revalidatePath("/admin/expenses");
  return { ok: "Expense recorded. It counts in totals only after a second person verifies it." };
}

const kindSchema = z.enum(["donations", "expenses"]);

export async function verifyRecord(_p: ActionState, form: FormData): Promise<ActionState> {
  const kind = kindSchema.safeParse(form.get("kind"));
  const id = uuidSchema.safeParse(form.get("id"));
  if (!kind.success || !id.success) return { error: "Invalid record." };
  const ctx = await requireAction(kind.data, "approve");
  if (!ctx) return NOT_PERMITTED;
  if (ctx.mode === "fixture") return FIXTURE_REFUSAL;
  const { error } = await ctx.db.rpc("verify_finance_record", { p_kind: kind.data, p_id: id.data });
  if (error) return dbError(error.message);
  revalidatePath(`/admin/${kind.data}`);
  return { ok: "Verified." };
}

export async function voidRecord(_p: ActionState, form: FormData): Promise<ActionState> {
  const kind = kindSchema.safeParse(form.get("kind"));
  const id = uuidSchema.safeParse(form.get("id"));
  const r = reason.safeParse(form.get("reason"));
  if (!kind.success || !id.success) return { error: "Invalid record." };
  if (!r.success) return { error: r.error.issues[0].message, fieldErrors: { reason: r.error.issues[0].message } };
  const ctx = await requireAction(kind.data, "edit");
  if (!ctx) return NOT_PERMITTED;
  if (ctx.mode === "fixture") return FIXTURE_REFUSAL;
  const { error } = await ctx.db.rpc("void_finance_record", { p_kind: kind.data, p_id: id.data, p_reason: r.data });
  if (error) return dbError(error.message);
  revalidatePath(`/admin/${kind.data}`);
  return { ok: "Voided. The original stays in the ledger with your reason." };
}

export async function correctDonation(_p: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireAction("donations", "edit");
  if (!ctx) return NOT_PERMITTED;
  const id = uuidSchema.safeParse(form.get("id"));
  const p = donation.pick({ amount: true, received_on: true, method: true, reference: true }).safeParse(pick(form, ["amount", "received_on", "method", "reference"]));
  const r = reason.safeParse(form.get("reason"));
  if (!id.success) return { error: "Invalid record." };
  if (!p.success) return issues(p.error);
  if (!r.success) return { error: r.error.issues[0].message, fieldErrors: { reason: r.error.issues[0].message } };
  if (ctx.mode === "fixture") return FIXTURE_REFUSAL;
  const { error } = await ctx.db.rpc("correct_donation", { p_id: id.data, p_amount_paise: p.data.amount, p_received_on: p.data.received_on, p_method: p.data.method, p_reference: p.data.reference || null, p_reason: r.data });
  if (error) return dbError(error.message);
  revalidatePath("/admin/donations");
  return { ok: "Correction recorded as a new entry (needs verification). The original is kept and marked as corrected." };
}

export async function correctExpense(_p: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireAction("expenses", "edit");
  if (!ctx) return NOT_PERMITTED;
  const id = uuidSchema.safeParse(form.get("id"));
  const p = expense.pick({ amount: true, spent_on: true, category: true, description: true }).safeParse(pick(form, ["amount", "spent_on", "category", "description"]));
  const r = reason.safeParse(form.get("reason"));
  if (!id.success) return { error: "Invalid record." };
  if (!p.success) return issues(p.error);
  if (!r.success) return { error: r.error.issues[0].message, fieldErrors: { reason: r.error.issues[0].message } };
  if (ctx.mode === "fixture") return FIXTURE_REFUSAL;
  const { error } = await ctx.db.rpc("correct_expense", { p_id: id.data, p_category: p.data.category, p_description: p.data.description, p_amount_paise: p.data.amount, p_spent_on: p.data.spent_on, p_reason: r.data });
  if (error) return dbError(error.message);
  revalidatePath("/admin/expenses");
  return { ok: "Correction recorded as a new entry (needs verification). The original is kept and marked as corrected." };
}

const report = z.object({ kind: z.enum(["monthly", "yearly", "custom"]), from: z.iso.date(), to: z.iso.date(), notes: z.string().trim().max(1000) });

export async function generateReport(_p: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireAction("reports", "create");
  if (!ctx) return NOT_PERMITTED;
  const p = report.safeParse(pick(form, ["kind", "from", "to", "notes"]));
  if (!p.success || p.data.to < p.data.from) return { error: "Choose a valid period." };
  if (ctx.mode === "fixture") return FIXTURE_REFUSAL;
  const { error } = await ctx.db.rpc("generate_financial_report", { p_kind: p.data.kind, p_from: p.data.from, p_to: p.data.to, p_notes: p.data.notes || null });
  if (error) return dbError(error.message);
  revalidatePath("/admin/reports");
  return { ok: "Draft report generated from verified records only. A different person must approve it." };
}

export async function approveReport(_p: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireAction("reports", "approve");
  if (!ctx) return NOT_PERMITTED;
  const id = uuidSchema.safeParse(form.get("id"));
  if (!id.success) return { error: "Invalid report." };
  if (ctx.mode === "fixture") return FIXTURE_REFUSAL;
  const { error } = await ctx.db.rpc("approve_financial_report", { p_id: id.data });
  if (error) return dbError(error.message);
  revalidatePath("/admin/reports");
  return { ok: "Report approved." };
}

export async function publishReport(_p: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireAction("reports", "publish");
  if (!ctx) return NOT_PERMITTED;
  const id = uuidSchema.safeParse(form.get("id"));
  if (!id.success) return { error: "Invalid report." };
  if (ctx.mode === "fixture") return FIXTURE_REFUSAL;
  const { error } = await ctx.db.rpc("publish_financial_report", { p_id: id.data });
  if (error) return dbError(error.message);
  revalidatePath("/admin/reports");
  revalidatePath("/[locale]/donate", "page");
  return { ok: "Report published (totals only appear on the website if “Show financial summaries” is switched on in Settings)." };
}
