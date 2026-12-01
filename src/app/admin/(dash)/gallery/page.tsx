import { requireModule } from "@/lib/admin/context";
import { canWrite } from "@/lib/rbac";
import { SimpleForm } from "../RecordForm";
import { setMediaStatus, uploadMedia } from "./actions";
import { MEDIA_REGISTER } from "@/lib/data/seed";

export default async function GalleryAdmin() {
  const ctx = await requireModule("gallery", "read");
  const writable = canWrite(ctx.roles, "gallery");
  const { data: rows } = await ctx.supabase.from("media_assets").select("id, storage_path, alt_text, category, slot, credit, permission_status, status").order("created_at", { ascending: false }).limit(200);
  return (
    <div className="max-w-5xl">
      <h1 className="m-0 font-display text-4xl text-heading">Gallery &amp; Media</h1>
      <p className="text-ink-muted">Photos are stored in a private bucket. A photo can be published only after the photographer&apos;s permission is recorded as granted.</p>
      <h2 className="mt-6 font-display text-2xl text-heading">Credits register (known photos awaiting files)</h2>
      <ul className="list-disc ps-5 text-sm">
        {MEDIA_REGISTER.map((m) => <li key={m.id}>{m.alt} — {m.credit}{m.creditSource ? `, ${m.creditSource}` : ""} — permission: {m.permission}</li>)}
      </ul>
      {writable && (
        <SimpleForm action={uploadMedia} submit="Upload as draft">
          <label className="block text-sm font-semibold">Image (JPEG, PNG, WebP or AVIF, max 5 MB)<input type="file" name="file" accept="image/jpeg,image/png,image/webp,image/avif" required className="field mt-1" /></label>
          <label className="block text-sm font-semibold">Alt text (describe the photo)<input name="alt_text" required minLength={5} maxLength={300} className="field mt-1" /></label>
          <label className="block text-sm font-semibold">Caption<input name="caption" maxLength={200} className="field mt-1" /></label>
          <label className="block text-sm font-semibold">Category
            <select name="category" className="field mt-1">{["exterior", "interior", "architecture", "community", "ramadan", "eid"].map((c) => <option key={c}>{c}</option>)}</select>
          </label>
          <label className="block text-sm font-semibold">Use on page
            <select name="slot" className="field mt-1"><option value="">Gallery only</option>{["hero", "hero-night", "about-entrance", "about-doorway"].map((c) => <option key={c}>{c}</option>)}</select>
          </label>
          <label className="block text-sm font-semibold">Photo credit (photographer)<input name="credit" required className="field mt-1" /></label>
          <label className="block text-sm font-semibold">Source (e.g. Google Maps contribution)<input name="credit_source" className="field mt-1" /></label>
          <label className="block text-sm font-semibold">Permission
            <select name="permission_status" className="field mt-1"><option value="required">required</option><option value="requested">requested</option><option value="granted">granted</option></select>
          </label>
          <label className="block text-sm font-semibold">Permission note (who agreed, when)<input name="permission_note" maxLength={300} className="field mt-1" /></label>
        </SimpleForm>
      )}
      <div className="card mt-6 overflow-x-auto">
        <table className="admin-table w-full min-w-[640px] border-collapse text-sm">
          <thead><tr><th scope="col">Alt text</th><th scope="col">Category</th><th scope="col">Slot</th><th scope="col">Credit</th><th scope="col">Permission</th><th scope="col">Status</th></tr></thead>
          <tbody>
            {rows?.length ? rows.map((r) => (
              <tr key={r.id}>
                <td>{r.alt_text}</td><td>{r.category}</td><td>{r.slot ?? "—"}</td><td>{r.credit}</td><td>{r.permission_status}</td>
                <td>
                  {r.status}
                  {writable && (
                    <form action={setMediaStatus} className="inline ms-2">
                      <input type="hidden" name="id" value={r.id} />
                      <input type="hidden" name="status" value={r.status === "published" ? "draft" : "published"} />
                      <button type="submit" className="underline" disabled={r.status !== "published" && r.permission_status !== "granted"}>{r.status === "published" ? "Unpublish" : "Publish"}</button>
                    </form>
                  )}
                </td>
              </tr>
            )) : <tr><td colSpan={6} className="text-ink-muted">No photos uploaded yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
