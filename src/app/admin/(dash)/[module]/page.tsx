import Link from "next/link";
import { notFound } from "next/navigation";
import { requireModule } from "@/lib/admin/context";
import { GENERIC_MODULES, uuidSchema } from "@/lib/admin/modules";
import { canWrite, type ModuleKey } from "@/lib/rbac";
import { RecordForm, SimpleForm } from "../RecordForm";
import { deleteRecord, saveSettings } from "../actions";

function display(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (typeof v === "object") return (v as Record<string, string>).en ?? "—";
  const s = String(v);
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date(s));
  return s.length > 80 ? `${s.slice(0, 80)}…` : s;
}

export default async function ModulePage({ params, searchParams }: PageProps<"/admin/[module]">) {
  const { module } = await params;
  const sp = await searchParams;
  const mod = GENERIC_MODULES[module as ModuleKey];
  if (!mod) notFound();
  const ctx = await requireModule(mod.key, "read");
  const writable = canWrite(ctx.roles, mod.key);
  const { data: rows, error } = await ctx.supabase.from(mod.table).select("*").order(mod.order.column, { ascending: mod.order.ascending, nullsFirst: false }).limit(200);
  const editId = typeof sp.edit === "string" && uuidSchema.safeParse(sp.edit).success ? sp.edit : null;
  const editing = editId ? rows?.find((r) => r.id === editId) : undefined;
  const creating = sp.new === "1";

  let settings: Record<string, unknown> | null = null;
  if (mod.key === "content") settings = (await ctx.supabase.from("mosque_settings").select("*").eq("id", 1).maybeSingle()).data;

  return (
    <div className="max-w-5xl">
      <h1 className="m-0 font-display text-4xl text-heading">{mod.title}</h1>
      <p className="max-w-3xl text-ink-muted">{mod.description}</p>
      {sp.saved && <p role="status" className="font-semibold text-heading">Saved.</p>}
      {error && <p role="alert" className="text-red-700">Could not load records.</p>}
      {writable && !creating && !editing && <Link href={`/admin/${mod.key}?new=1`} className="btn btn-primary btn-sm">Add new</Link>}
      {writable && (creating || editing) && <RecordForm module={mod.key} fields={mod.fields} row={editing} />}

      <div className="card mt-6 overflow-x-auto">
        <table className="admin-table w-full min-w-[640px] border-collapse text-sm">
          <thead><tr>{mod.list.map((c) => <th key={c} scope="col">{c.replace(/_/g, " ")}</th>)}{writable && <th scope="col"><span className="sr-only">Actions</span></th>}</tr></thead>
          <tbody>
            {rows?.length ? rows.map((r) => (
              <tr key={r.id}>
                {mod.list.map((c) => <td key={c}>{display(r[c])}</td>)}
                {writable && (
                  <td className="whitespace-nowrap">
                    <Link href={`/admin/${mod.key}?edit=${r.id}`} className="me-3 underline">Edit</Link>
                    <form action={deleteRecord} className="inline">
                      <input type="hidden" name="_module" value={mod.key} />
                      <input type="hidden" name="id" value={r.id} />
                      <button type="submit" className="underline text-red-700 night:text-red-300">Delete</button>
                    </form>
                  </td>
                )}
              </tr>
            )) : <tr><td colSpan={mod.list.length + 1} className="text-ink-muted">Nothing here yet.</td></tr>}
          </tbody>
        </table>
      </div>

      {mod.key === "content" && writable && (
        <section className="mt-10">
          <h2 className="font-display text-3xl text-heading">Masjid settings</h2>
          <p className="text-sm text-ink-muted">Enter only details confirmed by the committee. Contact details appear publicly once saved.</p>
          <SimpleForm action={saveSettings} submit="Save settings">
            <label className="flex items-center gap-2"><input type="checkbox" name="ramadan_mode" defaultChecked={settings?.ramadan_mode === true} className="h-5 w-5" />Ramadan mode</label>
            <label className="flex items-center gap-2"><input type="checkbox" name="publish_financial_summary" defaultChecked={settings?.publish_financial_summary === true} className="h-5 w-5" />Publish monthly financial summary (totals only)</label>
            <label className="block text-sm font-semibold">Contact phone<input name="contact_phone" type="tel" defaultValue={String(settings?.contact_phone ?? "")} className="field mt-1" /></label>
            <label className="block text-sm font-semibold">Contact email<input name="contact_email" type="email" defaultValue={String(settings?.contact_email ?? "")} className="field mt-1" /></label>
            <label className="block text-sm font-semibold">History (English, committee-verified)<textarea name="history_en" defaultValue={String((settings?.history_text as Record<string, string> | null)?.en ?? "")} className="field mt-1" /></label>
            <label className="block text-sm font-semibold">Visitor information<textarea name="visitor_en" defaultValue={String((settings?.visitor_info as Record<string, string> | null)?.en ?? "")} className="field mt-1" /></label>
            <label className="block text-sm font-semibold">Accessibility information<textarea name="access_en" defaultValue={String((settings?.accessibility_info as Record<string, string> | null)?.en ?? "")} className="field mt-1" /></label>
          </SimpleForm>
        </section>
      )}
    </div>
  );
}
