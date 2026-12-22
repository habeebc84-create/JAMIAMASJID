"use server";
import { recordFields } from "@/lib/admin/noticeFields";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { dbError, FIXTURE_REFUSAL, NOT_PERMITTED, requireAction, type ActionState, type AdminContext } from "@/lib/admin/context";
import { GENERIC_MODULES, parseForm, publishFlag, uuidSchema } from "@/lib/admin/modules";
import { can } from "@/lib/permissions";

/** Stamp "last updated" on the public prayer pages after any timetable or one-day change. */
async function touchPrayerTimes(ctx: AdminContext) {
  const { error } = await ctx.db.from("mosque_settings").update({ prayer_times_updated_at: new Date().toISOString() }).eq("id", 1);
  if (error) console.error("[admin] prayer_times_updated_at not stamped:", error.message);
}

function moduleOf(form: FormData) {
  const key = String(form.get("_module") ?? "");
  return Object.hasOwn(GENERIC_MODULES, key) ? GENERIC_MODULES[key] : null;
}

/** Create / edit a content record. Permission is checked here again (create vs edit, publish, approve). */
export async function saveRecord(prev: ActionState, form: FormData): Promise<ActionState> {
  try {
    return await saveRecordInner(prev, form);
  } catch (err) {
    if (err && typeof err === "object" && "digest" in err) throw err; // redirect() must pass through
    console.error("[admin] saveRecord failed:", err);
    return { error: "Could not save right now. Your text is still in the form — please try Save again in a moment." };
  }
}

async function saveRecordInner(_prev: ActionState, form: FormData): Promise<ActionState> {
  const mod = moduleOf(form);
  if (!mod) return { error: "Unknown section." };
  const idRaw = form.get("id");
  const id = idRaw ? uuidSchema.safeParse(idRaw) : null;
  if (idRaw && !id?.success) return { error: "Invalid record." };
  const ctx = await requireAction(mod.module, id ? "edit" : "create");
  if (!ctx) return NOT_PERMITTED;

  const parsed = parseForm(await recordFields(mod), form);
  if (!parsed.ok) return { error: "Please fix the highlighted fields.", fieldErrors: parsed.errors };
  const data: Record<string, unknown> = { ...parsed.data, ...(mod.fixed ?? {}) };

  let old: Record<string, unknown> | null = null;
  if (id?.success) {
    const { data: row } = await ctx.db.from(mod.table).select("*").eq("id", id.data).maybeSingle();
    if (!row) return { error: "Record not found or not visible to you." };
    old = row as Record<string, unknown>;
    if (mod.fixed?.category && old.category !== mod.fixed.category) return NOT_PERMITTED;
  }

  // publishing (or un-publishing) needs the Publish permission
  const flag = publishFlag(mod);
  if (flag) {
    const wasPublic = old ? old[flag] === "published" || old[flag] === true : false;
    const isPublic = data[flag] === "published" || data[flag] === true;
    if (wasPublic !== isPublic && !can(ctx.id, mod.module, "publish")) {
      return { error: "Saving this as published needs the Publish permission. Save it as a draft instead.", fieldErrors: { [flag]: "Needs Publish permission" } };
    }
  }
  if (mod.id === "translations") {
    const reviewed = data.reviewed === true;
    const changed = reviewed !== (old?.reviewed === true) || (reviewed &&
      (["locale", "key", "value"] as const).some((field) => data[field] !== old?.[field]));
    if (changed && !can(ctx.id, "translations", "publish")) {
      return { error: "Changing a public translation requires Publish permission.", fieldErrors: { reviewed: "Needs Publish permission" } };
    }
    if (changed && reviewed && !can(ctx.id, "translations", "approve")) {
      return { error: "A changed translation requires a fresh review.", fieldErrors: { reviewed: "Needs Approve permission" } };
    }
  }
  // approvals that the database stamps with the approver
  if (mod.stamp === "approved_by") {
    if (data.status === "published") {
      if (!can(ctx.id, mod.module, "approve")) return { error: "Publishing a timetable needs the Approve permission." };
      data.approved_by = (old?.approved_by as string | null) ?? ctx.id.userId;
    } else {
      data.approved_by = null;
    }
  }
  const approveFlags: Record<string, string> = { education: "approved_by_religious_authority", community: "confirmed_by_committee" };
  const af = approveFlags[mod.id];
  if (af && data[af] === true && old?.[af] !== true && !can(ctx.id, mod.module, "approve")) {
    return { error: "Ticking this needs the Approve permission.", fieldErrors: { [af]: "Needs Approve permission" } };
  }
  if (ctx.mode === "fixture") return FIXTURE_REFUSAL;

  const q = id?.success ? ctx.db.from(mod.table).update(data).eq("id", id.data) : ctx.db.from(mod.table).insert(data);
  const { error } = await q;
  if (error && mod.id === "prayer_overrides" && /duplicate key/i.test(error.message)) {
    return { error: "A change for this prayer on this date already exists. Edit that one instead.", fieldErrors: { prayer: "Already has a change on this date" } };
  }
  if (error) return dbError(error.message);
  if (mod.module === "prayers") await touchPrayerTimes(ctx);
  revalidatePath("/", "layout");
  if (mod.id === "pages") revalidatePath("/sitemap.xml");
  redirect(`${mod.path}?saved=${mod.id}#${mod.id}`);
}

export async function deleteRecord(prev: ActionState, form: FormData): Promise<ActionState> {
  try {
    return await deleteRecordInner(prev, form);
  } catch (err) {
    console.error("[admin] deleteRecord failed:", err);
    return { error: "Could not delete right now. Please try again in a moment." };
  }
}

async function deleteRecordInner(_prev: ActionState, form: FormData): Promise<ActionState> {
  const mod = moduleOf(form);
  if (!mod) return { error: "Unknown section." };
  const ctx = await requireAction(mod.module, "delete");
  if (!ctx) return NOT_PERMITTED;
  const id = uuidSchema.safeParse(form.get("id"));
  if (!id.success) return { error: "Invalid record." };
  if (ctx.mode === "fixture") return FIXTURE_REFUSAL;
  let q = ctx.db.from(mod.table).delete().eq("id", id.data);
  if (mod.fixed?.category) q = q.eq("category", mod.fixed.category);
  const { error } = await q;
  if (error && mod.id === "prayer_overrides" && /duplicate key/i.test(error.message)) {
    return { error: "A change for this prayer on this date already exists. Edit that one instead.", fieldErrors: { prayer: "Already has a change on this date" } };
  }
  if (error) return dbError(error.message);
  if (mod.module === "prayers") await touchPrayerTimes(ctx);
  revalidatePath("/", "layout");
  if (mod.id === "pages") revalidatePath("/sitemap.xml");
  return { ok: "Deleted." };
}
