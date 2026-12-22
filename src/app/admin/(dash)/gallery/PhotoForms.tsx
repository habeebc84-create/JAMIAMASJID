"use client";
import { useActionState, useRef, useState } from "react";
import type { ActionState } from "@/lib/admin/context";
import { updatePhoto, uploadPhoto } from "./actions";

type Row = Record<string, string | number | null>;
const CATEGORIES = ["exterior", "interior", "architecture", "community", "ramadan", "eid"];
const SLOTS: [string, string][] = [["", "Gallery only"], ["gallery", "Gallery (featured)"], ["hero", "Home hero — Day cover"], ["hero-night", "Home hero — Night cover"], ["about-entrance", "About — entrance"], ["about-doorway", "About — doorway"]];

function Out({ s }: { s: ActionState }) {
  if (s.error) return <p role="alert" className="m-0 text-sm font-semibold text-red-700 night:text-red-300">{s.error}</p>;
  if (s.ok) return <p role="status" className="m-0 text-sm font-semibold text-heading">{s.ok}</p>;
  return null;
}

function Fields({ s, row, canApprove }: { s: ActionState; row?: Row; canApprove: boolean }) {
  const err = (n: string) => s.fieldErrors?.[n] && <span role="alert" className="mt-1 block text-sm font-normal text-red-700 night:text-red-300">{s.fieldErrors[n]}</span>;
  const v = (k: string) => (row?.[k] === null || row?.[k] === undefined ? "" : String(row[k]));
  return (
    <>
      <label className="text-sm font-semibold sm:col-span-2">Alt text (what the photo shows) *<textarea name="alt_text" defaultValue={v("alt_text")} maxLength={300} className="field mt-1" />{err("alt_text")}</label>
      <label className="text-sm font-semibold">Caption<input name="caption" defaultValue={v("caption")} maxLength={200} className="field mt-1" /></label>
      <label className="text-sm font-semibold">Category *<select name="category" defaultValue={v("category") || "exterior"} className="field mt-1">{CATEGORIES.map((c) => <option key={c} value={c} className="capitalize">{c}</option>)}</select></label>
      <label className="text-sm font-semibold">Cover / placement<select name="slot" defaultValue={v("slot")} className="field mt-1">{SLOTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      <label className="text-sm font-semibold">Order<input name="sort_order" type="number" min={0} max={9999} defaultValue={v("sort_order") || "0"} className="field mt-1" /></label>
      <fieldset className="card m-0 grid gap-3 p-4 sm:col-span-2">
        <legend className="px-1 text-sm font-semibold">Photographer &amp; publication permission</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-semibold">Photographer credit *<input name="credit" defaultValue={v("credit")} maxLength={160} className="field mt-1" />{err("credit")}</label>
          <label className="text-sm font-semibold">Source (e.g. own photo, Google Maps, date)<input name="credit_source" defaultValue={v("credit_source")} maxLength={160} className="field mt-1" /></label>
          <label className="text-sm font-semibold">Permission *
            <select name="permission_status" defaultValue={v("permission_status") || "required"} className="field mt-1">
              <option value="required">Not asked yet</option><option value="requested">Requested, waiting</option>
              <option value="granted" disabled={!canApprove && v("permission_status") !== "granted"}>Granted (recorded)</option>
            </select>{err("permission_status")}
          </label>
          <label className="text-sm font-semibold">Permission record (who agreed, when, how)<input name="permission_note" defaultValue={v("permission_note")} maxLength={500} className="field mt-1" /></label>
        </div>
        <p className="m-0 text-xs text-ink-muted">Use the real photographer&apos;s name. Never copy credits shown in design mockups. A photo cannot be published until permission is recorded as granted.</p>
      </fieldset>
    </>
  );
}

/**
 * Phone photos are usually 5-15 MB (and iPhones save HEIC), which the server
 * must refuse. Shrink the chosen photo in the browser first: max 1920px,
 * JPEG, so uploads succeed and the public site stays fast. The original file
 * on the phone is untouched.
 */
async function shrinkPhoto(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new Error("This photo format could not be read here (HEIC from iPhone). Please share/export it as JPG first, then upload.");
  const scale = Math.min(1, 1920 / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && file.size <= 3.5 * 1024 * 1024 && /image\/(jpeg|png|webp|avif)/.test(file.type)) return file;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  for (const q of [0.86, 0.78, 0.68]) {
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", q));
    if (blob && blob.size <= 3.5 * 1024 * 1024) return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  }
  throw new Error("This photo is still too large after shrinking. Please choose a smaller photo.");
}

export function UploadForm({ canApprove }: { canApprove: boolean }) {
  const [s, run, pending] = useActionState<ActionState, FormData>(uploadPhoto, {});
  const [note, setNote] = useState<string>("");
  const [preview, setPreview] = useState<string>("");
  const inputRef = useRef<HTMLInputElement>(null);
  const onPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setNote("Preparing photo…");
    try {
      const ready = await shrinkPhoto(file);
      const dt = new DataTransfer();
      dt.items.add(ready);
      if (inputRef.current) inputRef.current.files = dt.files;
      setPreview(URL.createObjectURL(ready));
      setNote(`Ready: ${ready.name} (${(ready.size / 1024 / 1024).toFixed(1)} MB). Fill the details, then Upload.`);
    } catch (err) {
      setPreview("");
      setNote(err instanceof Error ? err.message : "Could not prepare this photo.");
      if (inputRef.current) inputRef.current.value = "";
    }
  };
  return (
    <form action={run} className="card grid gap-4 p-5 sm:grid-cols-2" noValidate>
      <label className="text-sm font-semibold sm:col-span-2">Photo * <span className="font-normal text-ink-muted">(any phone photo — it is shrunk automatically before uploading)</span>
        <input ref={inputRef} name="file" type="file" accept="image/*,.heic,.heif" onChange={onPick} className="field mt-1" />
        {note && <span role="status" className="mt-1 block text-sm font-normal text-ink-muted">{note}</span>}
        {preview && /* eslint-disable-next-line @next/next/no-img-element -- local blob preview */ <img src={preview} alt="Chosen photo preview" className="mt-2 max-h-48 w-auto rounded-lg object-contain" />}
        {s.fieldErrors?.file && <span role="alert" className="mt-1 block text-sm font-normal text-red-700 night:text-red-300">{s.fieldErrors.file}</span>}
      </label>
      <Fields s={s} canApprove={canApprove} />
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2"><button className="btn btn-primary" disabled={pending}>{pending ? "Uploading…" : "Upload as draft"}</button><Out s={s} /></div>
    </form>
  );
}

export function EditPhotoForm({ row, canApprove }: { row: Row; canApprove: boolean }) {
  const [s, run, pending] = useActionState<ActionState, FormData>(updatePhoto, {});
  return (
    <details className="mt-2">
      <summary className="cursor-pointer text-sm font-semibold underline-offset-2 hover:underline">Edit details</summary>
      <form action={run} className="mt-3 grid gap-3 sm:grid-cols-2" noValidate>
        <input type="hidden" name="id" value={String(row.id)} />
        <Fields s={s} row={row} canApprove={canApprove} />
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2"><button className="btn btn-outline btn-sm" disabled={pending}>Save</button><Out s={s} /></div>
      </form>
    </details>
  );
}
