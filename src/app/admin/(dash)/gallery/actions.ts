"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireModule } from "@/lib/admin/context";
import { detectImageType, MAX_UPLOAD_BYTES } from "@/lib/admin/image";
import type { ActionState } from "../actions";

const meta = z.object({
  alt_text: z.string().trim().min(5, "Alt text must describe the photo (5+ characters)").max(300),
  caption: z.string().trim().max(200).nullable(),
  category: z.enum(["exterior", "interior", "architecture", "community", "ramadan", "eid"]),
  slot: z.enum(["hero", "hero-night", "about-entrance", "about-doorway", "gallery"]).nullable(),
  credit: z.string().trim().min(2, "Photo credit is required").max(120),
  credit_source: z.string().trim().max(120).nullable(),
  permission_status: z.enum(["granted", "requested", "required"]),
  permission_note: z.string().trim().max(300).nullable(),
});

export async function uploadMedia(_prev: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireModule("gallery", "write");
  const s = (k: string) => (typeof form.get(k) === "string" && String(form.get(k)).trim() ? String(form.get(k)).trim() : null);
  const parsed = meta.safeParse({
    alt_text: s("alt_text") ?? "", caption: s("caption"), category: s("category"), slot: s("slot"),
    credit: s("credit") ?? "", credit_source: s("credit_source"), permission_status: s("permission_status"), permission_note: s("permission_note"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid details" };

  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose an image file." };
  if (file.size > MAX_UPLOAD_BYTES) return { error: "Images must be 5 MB or smaller." };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = detectImageType(bytes); // trust the bytes, not the browser-supplied type or extension
  if (!type) return { error: "Only JPEG, PNG, WebP or AVIF images are allowed." };

  const path = `${new Date().getFullYear()}/${randomUUID()}.${type.ext}`;
  const up = await ctx.supabase.storage.from("media").upload(path, bytes, { contentType: type.mime, upsert: false, cacheControl: "31536000" });
  if (up.error) return { error: "Upload failed. You may not have permission." };
  const ins = await ctx.supabase.from("media_assets").insert({ ...parsed.data, storage_path: path, mime_type: type.mime, byte_size: file.size, status: "draft" });
  if (ins.error) {
    await ctx.supabase.storage.from("media").remove([path]);
    return { error: "Could not save the photo details." };
  }
  revalidatePath("/admin/gallery");
  return { ok: "Uploaded as a draft. Publish it only once permission is granted." };
}

export async function setMediaStatus(form: FormData) {
  const ctx = await requireModule("gallery", "write");
  const id = z.uuid().parse(form.get("id"));
  const status = z.enum(["draft", "published"]).parse(form.get("status"));
  // DB check: a photo cannot be published unless permission_status = 'granted'.
  await ctx.supabase.from("media_assets").update({ status }).eq("id", id);
  revalidatePath("/", "layout");
}
