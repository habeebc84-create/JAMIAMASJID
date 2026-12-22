"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dbError, FIXTURE_REFUSAL, NOT_PERMITTED, requireAction, type ActionState } from "@/lib/admin/context";
import { uuidSchema } from "@/lib/admin/modules";
import { detectImageType, imageSize, MAX_UPLOAD_BYTES } from "@/lib/admin/image";
import { can } from "@/lib/permissions";

/**
 * Photo management. Uploads go to the PRIVATE "media" bucket; the public site only
 * gets signed URLs for rows that are published, and the database refuses to
 * publish a photo until the photographer's permission is recorded as granted
 * (by someone with Gallery → Approve). Files are checked by their magic bytes,
 * not their name or browser-supplied type; SVG and other scriptable formats are refused.
 */
const CATEGORIES = ["exterior", "interior", "architecture", "community", "ramadan", "eid"] as const;
const SLOTS = ["", "hero", "hero-night", "about-entrance", "about-doorway", "gallery"] as const;
const PERMS = ["required", "requested", "granted"] as const;

const meta = z.object({
  alt_text: z.string().trim().min(5, "Describe the photo for screen-reader users (5+ characters)").max(300),
  caption: z.string().trim().max(200),
  category: z.enum(CATEGORIES),
  slot: z.enum(SLOTS),
  sort_order: z.coerce.number().int().min(0).max(9999),
  credit: z.string().trim().min(2, "Who took the photo? (exact name — never copy credits from mockups)").max(160),
  credit_source: z.string().trim().max(160),
  permission_status: z.enum(PERMS),
  permission_note: z.string().trim().max(500),
});
const pick = (f: FormData) => Object.fromEntries(Object.keys(meta.shape).map((k) => [k, String(f.get(k) ?? "")]));
const issues = (e: z.ZodError): ActionState => {
  const fieldErrors: Record<string, string> = {};
  for (const i of e.issues) fieldErrors[String(i.path[0])] ??= i.message;
  return { error: "Please fix the highlighted fields.", fieldErrors };
};

export async function uploadPhoto(_p: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireAction("gallery", "create");
  if (!ctx) return NOT_PERMITTED;
  const m = meta.safeParse(pick(form));
  if (!m.success) return issues(m.error);
  if (m.data.permission_status === "granted" && !can(ctx.id, "gallery", "approve")) return { error: "Only someone with Gallery → Approve can record that permission was granted.", fieldErrors: { permission_status: "Needs approval permission" } };
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a photo.", fieldErrors: { file: "Required" } };
  if (file.size > MAX_UPLOAD_BYTES) return { error: "The photo is larger than 4 MB. Please choose it again so it can be shrunk, or use a smaller photo.", fieldErrors: { file: "Max 4 MB" } };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = detectImageType(bytes);
  if (!type) return { error: "Only JPG, PNG, WebP or AVIF photos are accepted. HEIC (iPhone) photos must be exported as JPG first.", fieldErrors: { file: "Not a supported image" } };
  const size = imageSize(bytes);
  if (ctx.mode === "fixture") return FIXTURE_REFUSAL;
  const path = `${m.data.category}/${randomUUID()}.${type.ext}`;
  const up = await ctx.db.storage.from("media").upload(path, bytes, { contentType: type.mime, upsert: false });
  if (up.error) {
    console.error("[admin] photo storage upload failed:", up.error.message);
    return { error: "Upload failed while saving the photo file. Please try again; if it keeps failing, tell the Super Admin." };
  }
  const { error } = await ctx.db.from("media_assets").insert({
    storage_path: path, mime_type: type.mime, byte_size: file.size, width: size?.width ?? null, height: size?.height ?? null,
    alt_text: m.data.alt_text, caption: m.data.caption || null, category: m.data.category, slot: m.data.slot || null,
    sort_order: m.data.sort_order, credit: m.data.credit, credit_source: m.data.credit_source || null,
    permission_status: m.data.permission_status, permission_note: m.data.permission_note || null, status: "draft",
  });
  if (error) {
    await ctx.db.storage.from("media").remove([path]);
    return dbError(error.message);
  }
  revalidatePath("/admin/gallery");
  return { ok: "Uploaded as a draft. Publish it once the photographer's permission is recorded." };
}

export async function updatePhoto(_p: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireAction("gallery", "edit");
  if (!ctx) return NOT_PERMITTED;
  const id = uuidSchema.safeParse(form.get("id"));
  const m = meta.safeParse(pick(form));
  if (!id.success) return { error: "Invalid photo." };
  if (!m.success) return issues(m.error);
  if (m.data.permission_status === "granted" && !can(ctx.id, "gallery", "approve")) return { error: "Only someone with Gallery → Approve can record that permission was granted.", fieldErrors: { permission_status: "Needs approval permission" } };
  if (ctx.mode === "fixture") return FIXTURE_REFUSAL;
  const { error } = await ctx.db.from("media_assets").update({
    alt_text: m.data.alt_text, caption: m.data.caption || null, category: m.data.category, slot: m.data.slot || null,
    sort_order: m.data.sort_order, credit: m.data.credit, credit_source: m.data.credit_source || null,
    permission_status: m.data.permission_status, permission_note: m.data.permission_note || null,
  }).eq("id", id.data);
  if (error) return dbError(error.message);
  revalidatePath("/admin/gallery");
  revalidatePath("/", "layout");
  return { ok: "Saved." };
}

export async function setPhotoStatus(_p: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireAction("gallery", "publish");
  if (!ctx) return NOT_PERMITTED;
  const id = uuidSchema.safeParse(form.get("id"));
  const status = z.enum(["draft", "published"]).safeParse(form.get("status"));
  if (!id.success || !status.success) return { error: "Invalid request." };
  if (ctx.mode === "fixture") return FIXTURE_REFUSAL;
  if (status.data === "published") {
    const { data: row } = await ctx.db.from("media_assets").select("permission_status").eq("id", id.data).maybeSingle();
    if (!row) return { error: "Photo not found." };
    if (row.permission_status !== "granted") return { error: "This photo cannot go on the website yet: first record the photographer's permission as Granted (Edit details), then Publish." };
  }
  const { error } = await ctx.db.from("media_assets").update({ status: status.data }).eq("id", id.data);
  if (error) return dbError(error.message);
  revalidatePath("/admin/gallery");
  revalidatePath("/", "layout");
  return { ok: status.data === "published" ? "Published on the website." : "Moved back to draft." };
}

export async function movePhoto(_p: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireAction("gallery", "edit");
  if (!ctx) return NOT_PERMITTED;
  const id = uuidSchema.safeParse(form.get("id"));
  const dir = z.enum(["up", "down"]).safeParse(form.get("dir"));
  if (!id.success || !dir.success) return { error: "Invalid request." };
  if (ctx.mode === "fixture") return FIXTURE_REFUSAL;
  const { data } = await ctx.db.from("media_assets").select("id, sort_order, created_at").order("sort_order").order("created_at").limit(500);
  const list = (data ?? []) as { id: string; sort_order: number }[];
  const i = list.findIndex((x) => x.id === id.data);
  const j = dir.data === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= list.length) return {};
  [list[i], list[j]] = [list[j], list[i]];
  // renumber in steps of 10 so the order is always unambiguous
  for (const [n, row] of list.entries()) {
    if (row.sort_order !== n * 10) {
      const { error } = await ctx.db.from("media_assets").update({ sort_order: n * 10 }).eq("id", row.id);
      if (error) return dbError(error.message);
    }
  }
  revalidatePath("/admin/gallery");
  revalidatePath("/", "layout");
  return { ok: "Order updated." };
}

export async function deletePhoto(_p: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireAction("gallery", "delete");
  if (!ctx) return NOT_PERMITTED;
  const id = uuidSchema.safeParse(form.get("id"));
  if (!id.success) return { error: "Invalid photo." };
  if (ctx.mode === "fixture") return FIXTURE_REFUSAL;
  const { data } = await ctx.db.from("media_assets").select("storage_path").eq("id", id.data).maybeSingle();
  const { error } = await ctx.db.from("media_assets").delete().eq("id", id.data);
  if (error) return dbError(error.message);
  if (data?.storage_path) await ctx.db.storage.from("media").remove([String(data.storage_path)]);
  revalidatePath("/admin/gallery");
  revalidatePath("/", "layout");
  return { ok: "Deleted." };
}
