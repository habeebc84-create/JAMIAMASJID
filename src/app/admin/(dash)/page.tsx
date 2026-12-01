import Link from "next/link";
import { requireModule } from "@/lib/admin/context";
import { canRead } from "@/lib/rbac";
import { ADMIN_NAV } from "./nav";

export default async function Overview() {
  const ctx = await requireModule("overview", "read");
  const count = async (table: string, published = true) => {
    let q = ctx.supabase.from(table).select("id", { count: "exact", head: true });
    if (published) q = q.eq("status", "published");
    return (await q).count ?? 0;
  };
  const [schedules, announcements, events, media] = await Promise.all([
    count("prayer_schedules"), count("announcements"), count("events"), count("media_assets"),
  ]);
  const tiles = [
    { label: "Published prayer schedules", value: schedules, href: "/admin/prayer-times" },
    { label: "Published announcements", value: announcements, href: "/admin/announcements" },
    { label: "Published events", value: events, href: "/admin/events" },
    { label: "Published photos", value: media, href: "/admin/gallery" },
  ];
  return (
    <div className="max-w-5xl">
      <h1 className="m-0 font-display text-4xl text-heading">Overview</h1>
      {schedules === 0 && <p role="status" className="card mt-4 p-4">No prayer schedule is published, so the website shows “Timings to be confirmed”. Add the committee-approved times under Prayer Times.</p>}
      <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {tiles.map((t) => (
          <li key={t.label} className="card p-4"><Link href={t.href} className="block"><span className="block font-display text-4xl text-heading">{t.value}</span><span className="text-sm text-ink-muted">{t.label}</span></Link></li>
        ))}
      </ul>
      <h2 className="mt-8 font-display text-2xl text-heading">Your modules</h2>
      <ul className="grid gap-2 sm:grid-cols-3">
        {ADMIN_NAV.filter((n) => n.key !== "overview" && canRead(ctx.roles, n.key)).map((n) => <li key={n.key}><Link className="underline" href={n.href}>{n.label}</Link></li>)}
      </ul>
    </div>
  );
}
