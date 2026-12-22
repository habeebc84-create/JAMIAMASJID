import { getSiteData } from "@/lib/data/repository";
import type { GenericModule } from "./modules";

/** Use the same public allowlist for the picker and server-side validation. */
export async function recordFields(mod: GenericModule) {
  if (mod.table !== "announcements") return mod.fields;
  const { media } = await getSiteData();
  const photos = media.filter((m) => m.src);
  const labels = Object.fromEntries(photos.map((m) => [m.id, m.caption || m.alt]));
  return mod.fields.map((f) => f.name === "image_id" ? {
    ...f, options: ["", ...photos.map((m) => m.id)], optionLabels: { ...labels, "": "No image" },
  } : f);
}
