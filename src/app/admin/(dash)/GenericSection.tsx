import { recordFields } from "@/lib/admin/noticeFields";
import Link from "next/link";
import type { AdminContext } from "@/lib/admin/context";
import { uuidSchema, type GenericModule } from "@/lib/admin/modules";
import { can, MODULE_LABELS } from "@/lib/permissions";
import { ActionButton, RecordForm } from "./forms";
import { deleteRecord } from "./content-actions";
import { display, Empty, fmtDate, LoadError, Notice, StatusBadge } from "./ui";

type Row = Record<string, unknown>;
type SP = Record<string, string | string[] | undefined>;

const str = (v: unknown) => (typeof v === "string" ? v : "");

function Preview({ row }: { row: Row }) {
  const title = typeof row.title === "object" && row.title ? (row.title as Record<string, string>).en : str(row.title) || str(row.label);
  const body = typeof row.body === "object" && row.body ? (row.body as Record<string, string>).en : typeof row.description === "object" && row.description ? (row.description as Record<string, string>).en : str(row.body);
  if (!title && !body) return null;
  return (
    <aside aria-label="Preview" className="card mt-4 border-dashed p-5">
      <p className="eyebrow m-0">Preview · English · as saved</p>
      <h3 className="m-0 mt-1 font-display text-2xl text-heading">{title}</h3>
      {body && <p className="m-0 mt-2 whitespace-pre-line text-sm">{body}</p>}
      <p className="m-0 mt-3 text-xs text-ink-muted">Status: <StatusBadge status={row.status} /> — drafts are never visible on the public site.</p>
    </aside>
  );
}

/** List + form + preview + version history for one content module. Every control is permission-gated. */
export async function GenericSection({ mod, ctx, sp }: { mod: GenericModule; ctx: AdminContext; sp: SP }) {
  if (!can(ctx.id, mod.module, "view")) return null;
  const mine = sp.section === mod.id || (!sp.section && !!(sp.edit || sp.new));
  const canCreate = can(ctx.id, mod.module, "create");
  const canEdit = can(ctx.id, mod.module, "edit");
  const canDelete = can(ctx.id, mod.module, "delete");
  const canPublish = can(ctx.id, mod.module, "publish");

  let q = ctx.db.from(mod.table).select("*");
  if (mod.fixed?.category) q = q.eq("category", mod.fixed.category);
  const { data, error } = await q.order(mod.order.column, { ascending: mod.order.ascending, nullsFirst: false }).limit(200);
  const rows = (data ?? []) as Row[];

  const editId = mine && typeof sp.edit === "string" && uuidSchema.safeParse(sp.edit).success ? sp.edit : null;
  let editing = editId ? rows.find((r) => r.id === editId) : undefined;
  const creating = mine && sp.new === "1" && canCreate;

  let versions: Row[] = [];
  if (editing && mod.versioned) {
    const v = await ctx.db.from("content_versions").select("version, snapshot, created_at, changed_by").eq("table_name", mod.table).eq("record_id", editing.id as string).order("version", { ascending: false }).limit(20);
    versions = (v.data ?? []) as Row[];
    const want = typeof sp.version === "string" ? Number(sp.version) : NaN;
    const chosen = versions.find((x) => Number(x.version) === want);
    if (chosen) editing = { ...(chosen.snapshot as Row), id: editing.id };
  }
  const base = `${mod.path}?section=${mod.id}`;

  return (
    <section id={mod.id} aria-labelledby={`${mod.id}-h`} className="mt-10 first:mt-0">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="max-w-3xl">
          <h2 id={`${mod.id}-h`} className="m-0 font-display text-3xl text-heading">{mod.title}</h2>
          <p className="m-0 mt-1 text-sm text-ink-muted">{mod.description}</p>
          <p className="m-0 mt-1 text-xs text-ink-muted">Permission module: {MODULE_LABELS[mod.module]}</p>
        </div>
        {canCreate && !creating && !editing && <Link href={`${base}&new=1#${mod.id}`} className="btn btn-primary btn-sm">Add new</Link>}
      </div>
      {sp.saved === mod.id && <div className="mt-3"><Notice>Saved.</Notice></div>}

      {(creating || (editing && canEdit)) && (
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-6">
          <div>
            {sp.version && <div className="mt-3"><Notice tone="warn">Loaded version {String(sp.version)} into the form. Save to restore it as a new version.</Notice></div>}
            <RecordForm module={mod.id} fields={await recordFields(mod)} row={editing} cancelHref={`${mod.path}#${mod.id}`} canPublish={canPublish} />
          </div>
          <div>
            {editing && <Preview row={editing} />}
            {mod.versioned && editing && (
              <div className="card mt-4 p-4">
                <h3 className="m-0 text-base font-semibold">Version history</h3>
                {versions.length ? (
                  <ol className="m-0 mt-2 grid gap-1 ps-5 text-sm">
                    {versions.map((v) => (
                      <li key={String(v.version)}>
                        v{String(v.version)} · {fmtDate(v.created_at)}{" "}
                        <Link className="underline" href={`${base}&edit=${String(editing!.id)}&version=${String(v.version)}#${mod.id}`}>Load</Link>
                      </li>
                    ))}
                  </ol>
                ) : <p className="m-0 mt-2 text-sm text-ink-muted">No earlier versions.</p>}
              </div>
            )}
          </div>
        </div>
      )}

      <div className="card mt-4 overflow-x-auto">
        {error ? <LoadError /> : rows.length ? (
          <table className="admin-table w-full min-w-[640px] border-collapse text-sm">
            <caption className="sr-only">{mod.title}</caption>
            <thead><tr>{mod.list.map((c) => <th key={c} scope="col">{c.replace(/_/g, " ")}</th>)}{(canEdit || canDelete || mod.id === "pages") && <th scope="col"><span className="sr-only">Actions</span></th>}</tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={String(r.id)}>
                  {mod.list.map((c) => <td key={c}>{c === "status" ? <StatusBadge status={r[c]} /> : display(r[c])}</td>)}
                  {(canEdit || canDelete || mod.id === "pages") && (
                    <td className="whitespace-nowrap">
                      <div className="flex flex-wrap items-start gap-2">
                        {mod.id === "pages" && r.kind === "page" && r.status === "published" && (
                          <Link href={`/${String(r.locale)}/info/${String(r.slug)}`} className="btn btn-outline btn-sm">View live</Link>
                        )}
                        {canEdit && <Link href={`${base}&edit=${String(r.id)}#${mod.id}`} className="btn btn-outline btn-sm">Edit</Link>}
                        {canDelete && <ActionButton action={deleteRecord} fields={{ _module: mod.id, id: String(r.id) }} label="Delete" tone="danger" confirm="Delete this item permanently?" />}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        ) : <div className="p-4"><Empty>Nothing here yet.{canCreate ? " Use “Add new” to create the first item." : ""}</Empty></div>}
      </div>
    </section>
  );
}
