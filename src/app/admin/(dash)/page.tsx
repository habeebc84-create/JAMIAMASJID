import Link from "next/link";
import { requirePage, type AdminContext } from "@/lib/admin/context";
import { can, DESIGNATION_LABELS, visibleRoutes } from "@/lib/permissions";
import { DAILY_PRAYERS, emptyTimes, istDateString, timesForDate, to12h, type PrayerKey, type PrayerOverride, type PrayerSchedule } from "@/lib/prayer";
import { Empty, fmtDate, inr, MonthlyChart, Notice, PageHeader, StatCard } from "./ui";

export const metadata = { title: "Overview" };

const LABEL: Record<PrayerKey, string> = { fajr: "Fajr", dhuhr: "Dhuhr", asr: "Asr", maghrib: "Maghrib", isha: "Isha", jumuah: "Jumu'ah" };

async function count(ctx: AdminContext, table: string, filter?: [string, string]) {
  let q = ctx.db.from(table).select("id", { count: "exact", head: true });
  if (filter) q = q.eq(filter[0], filter[1]);
  const { count: n, error } = await q;
  return error ? null : (n ?? 0);
}

/** Imam: today's confirmed timings and religious work waiting. */
async function ImamPanel({ ctx }: { ctx: AdminContext }) {
  const [{ data }, { data: overrideRows }] = await Promise.all([
    ctx.db.from("prayer_schedules").select("*").limit(100),
    ctx.db.from("prayer_overrides").select("*").eq("status", "published").eq("date", istDateString(new Date())),
  ]);
  const now = new Date();
  const schedules: PrayerSchedule[] = ((data ?? []) as Record<string, unknown>[]).map((r) => {
    const raw = (r.times ?? {}) as Record<string, { adhan?: string | null; jamaat?: string | null }>;
    const times = emptyTimes();
    for (const k of Object.keys(times) as PrayerKey[]) times[k] = { adhan: raw[k]?.adhan ?? null, jamaat: raw[k]?.jamaat ?? null };
    return { id: String(r.id), label: String(r.label ?? ""), validFrom: (r.valid_from as string) ?? null, validTo: (r.valid_to as string) ?? null, isRamadan: Boolean(r.is_ramadan), status: r.status === "published" ? "published" : "draft", publishAt: (r.publish_at as string) ?? null, times, updatedAt: String(r.updated_at ?? "") };
  });
  const overrides: PrayerOverride[] = ((overrideRows ?? []) as Record<string, unknown>[])
    .filter((o) => typeof o.prayer === "string" && o.prayer in LABEL)
    .map((o) => ({ date: String(o.date), prayer: o.prayer as PrayerKey, adhan: typeof o.adhan === "string" ? o.adhan.slice(0, 5) : null, jamaat: typeof o.jamaat === "string" ? o.jamaat.slice(0, 5) : null }));
  const { times, schedule } = timesForDate(schedules, overrides, istDateString(now), now);
  const drafts = schedules.filter((s) => s.status === "draft").length;
  const [religiousDrafts, eduDrafts] = await Promise.all([
    can(ctx.id, "religious_content", "view") ? count(ctx, "announcements", ["status", "draft"]) : Promise.resolve(null),
    can(ctx.id, "education", "view") ? count(ctx, "educational_programmes", ["status", "draft"]) : Promise.resolve(null),
  ]);
  return (
    <section aria-labelledby="imam-h" className="mt-8">
      <h2 id="imam-h" className="m-0 font-display text-2xl text-heading">Prayer &amp; religious</h2>
      <div className="mt-3 grid gap-3 lg:grid-cols-[2fr_1fr]">
        <div className="card overflow-x-auto p-4">
          <p className="m-0 text-sm font-semibold">Today on the website {schedule ? `· ${schedule.label}` : ""}</p>
          {schedule || overrides.length ? (
            <table className="admin-table mt-2 w-full border-collapse text-sm">
              <caption className="sr-only">Today&apos;s published Adhan and Jamaat times</caption>
              <thead><tr><th scope="col">Prayer</th><th scope="col">Adhan</th><th scope="col">Jamaat</th></tr></thead>
              <tbody>{[...DAILY_PRAYERS, "jumuah" as const].map((k) => <tr key={k}><th scope="row" className="text-start">{LABEL[k]}</th><td>{times[k].adhan ? to12h(times[k].adhan!) : "To be confirmed"}</td><td>{times[k].jamaat ? to12h(times[k].jamaat!) : "To be confirmed"}</td></tr>)}</tbody>
            </table>
          ) : <p className="m-0 mt-2 text-sm text-ink-muted">No published timetable covers today. The public site labels calculated starts as approximate. Add the committee-approved times in Prayer Timings.</p>}
        </div>
        <div className="grid content-start gap-3">
          <StatCard label="Timetable drafts" value={String(drafts)} href="/admin/prayers" hint="Waiting to be published" />
          {religiousDrafts !== null && <StatCard label="Announcement drafts" value={String(religiousDrafts)} href="/admin/announcements" />}
          {eduDrafts !== null && <StatCard label="Education drafts" value={String(eduDrafts)} href="/admin/content#education" />}
        </div>
      </div>
    </section>
  );
}

/** Treasurer: verified totals (never invented), pending verification, monthly chart. */
async function FinancePanel({ ctx }: { ctx: AdminContext }) {
  const now = istDateString(new Date());
  const y = Number(now.slice(0, 4));
  const monthStart = `${now.slice(0, 7)}-01`;
  const [month, year, monthly] = await Promise.all([
    ctx.db.rpc("finance_totals", { p_from: monthStart, p_to: now }),
    ctx.db.rpc("finance_totals", { p_from: `${y}-01-01`, p_to: `${y}-12-31` }),
    ctx.db.rpc("finance_monthly", { p_year: y }),
  ]);
  const one = (r: { data: unknown }) => (Array.isArray(r.data) ? r.data[0] : r.data) as Record<string, number> | null;
  const m = one(month), yr = one(year);
  const bal = yr ? Number(yr.verified_donations_paise) - Number(yr.verified_expenses_paise) : null;
  return (
    <section aria-labelledby="fin-h" className="mt-8">
      <h2 id="fin-h" className="m-0 font-display text-2xl text-heading">Finance</h2>
      {month.error ? <Notice tone="bad">Could not load finance totals.</Notice> : (
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Verified donations this month" value={inr(m?.verified_donations_paise ?? 0)} href="/admin/donations" />
          <StatCard label="Verified expenses this month" value={inr(m?.verified_expenses_paise ?? 0)} href="/admin/expenses" />
          <StatCard label={`Balance ${y} (verified)`} value={bal === null ? "—" : `${bal < 0 ? "−" : ""}${inr(Math.abs(bal))}`} href="/admin/reports" />
          <StatCard label="Awaiting verification" value={String(Number(yr?.unverified_donations ?? 0) + Number(yr?.unverified_expenses ?? 0))} hint="Entries this year" />
        </div>
      )}
      <div className="mt-3"><MonthlyChart rows={((monthly.data ?? []) as Record<string, number>[]).map((r) => ({ month: Number(r.month), donations_paise: Number(r.donations_paise), expenses_paise: Number(r.expenses_paise) }))} caption={`Verified donations and expenses by month, ${y}`} /></div>
      <p className="m-0 mt-2 text-xs text-ink-muted">Figures come only from recorded and verified entries. With no entries, every figure is ₹0 — nothing is estimated.</p>
    </section>
  );
}

/** Editor: drafts and photos waiting for permission. */
async function ContentPanel({ ctx }: { ctx: AdminContext }) {
  const items: [string, string, string, string][] = [
    ["announcements", "Announcement drafts", "announcements", "/admin/announcements"],
    ["events", "Event drafts", "events", "/admin/events"],
    ["content", "Page drafts", "content_pages", "/admin/content#pages"],
    ["translations", "Translations not reviewed", "translations", "/admin/content#translations"],
  ];
  const mine = items.filter(([m]) => can(ctx.id, m as never, "view"));
  const counts = await Promise.all(mine.map(([m, , t]) => (m === "translations" ? count(ctx, t, ["reviewed", "false"]) : count(ctx, t, ["status", "draft"]))));
  const photos = can(ctx.id, "gallery", "view") ? await count(ctx, "media_assets", ["permission_status", "requested"]) : null;
  if (!mine.length && photos === null) return null;
  return (
    <section aria-labelledby="ed-h" className="mt-8">
      <h2 id="ed-h" className="m-0 font-display text-2xl text-heading">Website content</h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {mine.map(([m, label, , href], i) => <StatCard key={m} label={label} value={counts[i] === null ? "—" : String(counts[i])} href={href} />)}
        {photos !== null && <StatCard label="Photos waiting for permission" value={String(photos)} href="/admin/gallery" hint="Uploaded, not publishable yet" />}
      </div>
    </section>
  );
}

/** Super Admin: accounts and recent security events. */
async function AdminPanel({ ctx }: { ctx: AdminContext }) {
  const [{ data: users }, { data: logs }] = await Promise.all([
    ctx.db.from("profiles").select("id, status, must_change_password"),
    ctx.db.from("audit_logs").select("id, action, table_name, created_at").order("created_at", { ascending: false }).limit(8),
  ]);
  const u = (users ?? []) as { status: string; must_change_password: boolean }[];
  return (
    <section aria-labelledby="sa-h" className="mt-8">
      <h2 id="sa-h" className="m-0 font-display text-2xl text-heading">Administration</h2>
      <div className="mt-3 grid gap-3 lg:grid-cols-[1fr_2fr]">
        <div className="grid content-start gap-3">
          <StatCard label="Administrator accounts" value={String(u.length)} href="/admin/users" hint={`${u.filter((x) => x.status !== "active").length} suspended · ${u.filter((x) => x.must_change_password).length} with a temporary password`} />
        </div>
        <div className="card p-4">
          <p className="m-0 text-sm font-semibold">Recent activity</p>
          {(logs ?? []).length ? (
            <ul className="m-0 mt-2 grid list-none gap-1 p-0 text-sm">{(logs as { id: number; action: string; table_name: string; created_at: string }[]).map((l) => <li key={l.id}>{fmtDate(l.created_at)} · <strong>{l.action}</strong> · {l.table_name}</li>)}</ul>
          ) : <Empty>No activity yet.</Empty>}
          <p className="m-0 mt-2"><Link href="/admin/audit-logs" className="text-sm underline">Open audit logs</Link></p>
        </div>
      </div>
    </section>
  );
}

/** Global search: sections you can open + titles in modules you can view (RLS filters again). */
async function SearchResults({ ctx, q }: { ctx: AdminContext; q: string }) {
  const term = q.replace(/[%_,()\\]/g, " ").trim().slice(0, 80);
  const sections = visibleRoutes(ctx.id).filter((r) => r.label.toLowerCase().includes(term.toLowerCase()));
  const sources = [
    { module: "announcements", table: "announcements", column: "title->>en", path: "/admin/announcements", section: "announcements", category: "general" },
    { module: "religious_content", table: "announcements", column: "title->>en", path: "/admin/announcements", section: "religious", category: "religious" },
    { module: "events", table: "events", column: "title->>en", path: "/admin/events", section: "events" },
    { module: "content", table: "content_pages", column: "title", path: "/admin/content", section: "pages" },
    { module: "education", table: "educational_programmes", column: "title->>en", path: "/admin/content", section: "education" },
    { module: "prayers", table: "prayer_schedules", column: "label", path: "/admin/prayers", section: "prayers" },
  ] as const;
  const mine = term.length >= 2 ? sources.filter(({ module }) => can(ctx.id, module, "view")) : [];
  const found = await Promise.all(mine.map(async (source) => {
    const { table, column, path, section } = source;
    const field = column === "label" ? "label" : "title";
    let query = ctx.db.from(table).select(`id,${field},status`).ilike(column, `%${term}%`);
    if ("category" in source) query = query.eq("category", source.category);
    const { data } = await query.limit(10);
    return ((data ?? []) as unknown as Record<string, unknown>[]).map((row) => ({
      id: String(row.id), table, href: `${path}?section=${section}&edit=${row.id}#${section}`,
      title: typeof row.title === "object" && row.title
        ? String((row.title as Record<string, unknown>).en ?? "")
        : String(row[field] ?? ""),
      status: String(row.status ?? ""),
    }));
  }));
  const hits = found.flat();
  return (
    <section aria-labelledby="search-h" className="card mt-4 p-4">
      <h2 id="search-h" className="m-0 text-lg font-semibold">Search results for “{term}”</h2>
      {!sections.length && !hits.length ? <p className="m-0 mt-2 text-sm text-ink-muted">Nothing found in the sections you can access.</p> : (
        <ul className="m-0 mt-2 grid list-none gap-1 p-0 text-sm">
          {sections.map((r) => <li key={r.path}><Link className="underline" href={r.path}>{r.label}</Link> <span className="text-ink-muted">· section</span></li>)}
          {hits.map((h) => <li key={h.table + h.id}><Link className="underline" href={h.href}>{h.title || "(untitled)"}</Link> <span className="text-ink-muted">· {h.table.replace(/_/g, " ")} · {h.status}</span></li>)}
        </ul>
      )}
    </section>
  );
}

export default async function OverviewPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requirePage("/admin");
  const sp = await searchParams;
  const routes = visibleRoutes(ctx.id).filter((r) => r.path !== "/admin");
  const showImam = can(ctx.id, "prayers", "view");
  const showFinance = can(ctx.id, "donations", "view") || can(ctx.id, "expenses", "view") || can(ctx.id, "reports", "view");
  const showAdmin = can(ctx.id, "users", "view");
  return (
    <>
      <PageHeader title={`Assalamu alaikum, ${ctx.id.fullName.split(" ")[0]}`} intro={`${ctx.id.designation ? DESIGNATION_LABELS[ctx.id.designation] : ""} dashboard · Jamia Masjid, Devapatla`}>
        {can(ctx.id, "users", "create") && (
          <Link href="/admin/users?new=1" className="btn btn-primary btn-sm">Add administrator</Link>
        )}
      </PageHeader>
      {sp.denied && <Notice tone="warn">You do not have permission to open {sp.denied.replace(/[^a-z/-]/g, "")}. Ask the Super Admin if you need access.</Notice>}
      {sp.password_changed && <Notice>Your password was changed.</Notice>}
      {sp.q && <SearchResults ctx={ctx} q={sp.q} />}
      <nav aria-label="Your sections" className="mt-4 flex flex-wrap gap-2">
        {routes.map((r) => <Link key={r.path} href={r.path} className="btn btn-outline btn-sm">{r.label}</Link>)}
      </nav>
      {showImam && <ImamPanel ctx={ctx} />}
      {showFinance && <FinancePanel ctx={ctx} />}
      <ContentPanel ctx={ctx} />
      {showAdmin && <AdminPanel ctx={ctx} />}
    </>
  );
}
