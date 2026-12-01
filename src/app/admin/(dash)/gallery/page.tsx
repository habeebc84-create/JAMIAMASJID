import Image from "next/image";
import { requirePage } from "@/lib/admin/context";
import { MEDIA_REGISTER } from "@/lib/data/seed";
import { can } from "@/lib/permissions";
import { ActionButton } from "../forms";
import { deletePhoto, movePhoto, setPhotoStatus } from "./actions";
import { EditPhotoForm, UploadForm } from "./PhotoForms";
import { Empty, LoadError, PageHeader, StatusBadge } from "../ui";

export const metadata = { title: "Photo Gallery" };

type Row = Record<string, string | number | null>;
const PERM_LABEL: Record<string, string> = { granted: "permission granted", requested: "permission requested", required: "permission needed" };

export default async function GalleryPage() {
  const ctx = await requirePage("/admin/gallery");
  const { data, error } = await ctx.db.from("media_assets").select("*").order("sort_order").order("created_at").limit(500);
  const rows = (data ?? []) as Row[];
  const paths = rows.map((r) => r.storage_path).filter((p): p is string => typeof p === "string");
  const signed = paths.length ? await ctx.db.storage.from("media").createSignedUrls(paths, 600) : { data: [] };
  const url = (p: unknown) => (signed.data ?? []).find((s: { path: string | null }) => s.path === p)?.signedUrl ?? null;
  const canApprove = can(ctx.id, "gallery", "approve");
  return (
    <>
      <PageHeader title="Photo Gallery" intro="Upload approved original photos, set the cover for each place on the site, reorder, write alt text and record the photographer's permission. Drafts and photos without permission never appear publicly." />

      <section aria-labelledby="bundled-h">
        <h2 id="bundled-h" className="m-0 font-display text-2xl text-heading">Photos bundled with the website</h2>
        <p className="m-0 mt-1 text-sm text-ink-muted">These ship with the site code until a published upload replaces their slot. Their permission status is shown exactly as recorded.</p>
        <ul className="m-0 mt-3 grid list-none gap-3 p-0 sm:grid-cols-2 lg:grid-cols-4">
          {MEDIA_REGISTER.filter((m) => m.src).map((m) => (
            <li key={m.id} className="card overflow-hidden">
              <Image src={m.src!} alt={m.alt} width={m.width ?? 800} height={m.height ?? 600} className="aspect-[4/3] w-full object-cover" sizes="(min-width:1024px) 22vw, (min-width:640px) 45vw, 90vw" />
              <div className="p-3 text-xs">
                <p className="m-0 font-semibold">{m.caption} · slot {m.slot ?? "—"}</p>
                <p className="m-0 mt-1">Credit: {m.credit}{m.creditSource ? ` (${m.creditSource})` : ""}</p>
                <p className="m-0 mt-1"><StatusBadge status={PERM_LABEL[m.permission] ?? m.permission} /></p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="up-h" className="mt-10">
        <h2 id="up-h" className="m-0 font-display text-2xl text-heading">Uploaded photos</h2>
        {error ? <LoadError /> : rows.length ? (
          <ol className="m-0 mt-3 grid list-none gap-3 p-0">
            {rows.map((r, i) => (
              <li key={String(r.id)} className="card grid gap-4 p-4 sm:grid-cols-[180px_1fr]">
                {url(r.storage_path)
                  // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from private storage
                  ? <img src={url(r.storage_path)!} alt={String(r.alt_text)} width={180} height={135} className="aspect-[4/3] w-full rounded-lg object-cover" loading="lazy" />
                  : <div className="grid aspect-[4/3] place-items-center rounded-lg bg-bg-soft text-xs text-ink-muted">No preview</div>}
                <div className="min-w-0">
                  <p className="m-0 font-semibold">{r.caption || r.alt_text} <StatusBadge status={r.status} /> <StatusBadge status={PERM_LABEL[String(r.permission_status)]} /></p>
                  <p className="m-0 mt-1 text-xs text-ink-muted">#{i + 1} · {r.category} · {r.slot ? `cover: ${r.slot}` : "gallery"} · {r.width && r.height ? `${r.width}×${r.height}` : "size unknown"} · Credit: {r.credit}{r.credit_source ? ` (${r.credit_source})` : ""}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {can(ctx.id, "gallery", "edit") && i > 0 && <ActionButton action={movePhoto} fields={{ id: String(r.id), dir: "up" }} label="Move up" />}
                    {can(ctx.id, "gallery", "edit") && i < rows.length - 1 && <ActionButton action={movePhoto} fields={{ id: String(r.id), dir: "down" }} label="Move down" />}
                    {can(ctx.id, "gallery", "publish") && (r.status === "published"
                      ? <ActionButton action={setPhotoStatus} fields={{ id: String(r.id), status: "draft" }} label="Unpublish" />
                      : r.permission_status === "granted" && <ActionButton action={setPhotoStatus} fields={{ id: String(r.id), status: "published" }} label="Publish" tone="primary" />)}
                    {can(ctx.id, "gallery", "delete") && <ActionButton action={deletePhoto} fields={{ id: String(r.id) }} label="Delete" tone="danger" confirm="Delete this photo permanently?" />}
                  </div>
                  {can(ctx.id, "gallery", "edit") && <EditPhotoForm row={r} canApprove={canApprove} />}
                </div>
              </li>
            ))}
          </ol>
        ) : <div className="mt-3"><Empty>No uploaded photos yet.</Empty></div>}
      </section>

      {can(ctx.id, "gallery", "create") && (
        <section aria-labelledby="new-h" className="mt-10">
          <h2 id="new-h" className="m-0 mb-3 font-display text-2xl text-heading">Upload a photo</h2>
          <UploadForm canApprove={canApprove} />
        </section>
      )}
    </>
  );
}
