"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { ThemeToggle } from "@/components/client/ThemeToggle";

type NavItem = { path: string; label: string; group: string };
type Note = { id: number; title: string; link: string | null; created_at: string };

const GROUPS: Record<string, string> = { main: "Masjid", content: "Website", finance: "Finance", admin: "Administration" };
const SIDEBAR_KEY = "jm-admin-sidebar";

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("") || "A";
}

function Breadcrumbs({ nav }: { nav: NavItem[] }) {
  const pathname = usePathname();
  const parts = pathname.split("/").filter(Boolean);
  const crumbs = parts.map((_, i) => {
    const href = "/" + parts.slice(0, i + 1).join("/");
    const label = nav.find((n) => n.path === href)?.label ?? (href === "/admin" ? "Overview" : parts[i].replace(/-/g, " "));
    return { href, label };
  });
  return (
    <nav aria-label="Breadcrumb" className="text-sm">
      <ol className="m-0 flex flex-wrap items-center gap-1 p-0 text-ink-muted">
        {crumbs.map((c, i) => (
          <li key={c.href} className="flex items-center gap-1">
            {i > 0 && <span aria-hidden="true">/</span>}
            {i === crumbs.length - 1 ? <span aria-current="page" className="font-semibold capitalize text-ink">{c.label}</span> : <Link href={c.href} className="capitalize underline-offset-2 hover:underline">{c.label === "admin" ? "Admin" : c.label}</Link>}
          </li>
        ))}
      </ol>
    </nav>
  );
}

function Menu({ label, button, children, align = "end" }: { label: string; button: React.ReactNode; children: React.ReactNode; align?: "end" | "start" }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onClick = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((v) => !v)} className="flex min-h-10 min-w-10 items-center justify-center gap-2 rounded-full border border-line bg-surface px-2 text-sm">
        {button}
        <span className="sr-only">{label}</span>
      </button>
      {open && (
        <div id={id} className={`card absolute z-40 mt-2 w-72 p-2 ${align === "end" ? "end-0" : "start-0"}`}>
          {children}
        </div>
      )}
    </div>
  );
}

export function AdminShell({
  nav, user, unread, notes, fixture, signOut, children,
}: {
  nav: NavItem[];
  user: { fullName: string; username: string; designation: string };
  unread: number | null;
  notes: Note[];
  fixture: boolean;
  signOut: () => Promise<void>;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [q, setQ] = useState("");

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restore a UI preference after hydration
      setCollapsed(localStorage.getItem(SIDEBAR_KEY) === "1");
    } catch { /* storage blocked */ }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- close the drawer after navigation
    setMobileOpen(false);
  }, [pathname]);

  function toggleCollapsed() {
    const next = !collapsed;
    setCollapsed(next);
    try { localStorage.setItem(SIDEBAR_KEY, next ? "1" : "0"); } catch { /* ignore */ }
  }

  const groups = Object.keys(GROUPS).map((g) => ({ g, items: nav.filter((n) => n.group === g) })).filter((x) => x.items.length);
  const isActive = (p: string) => (p === "/admin" ? pathname === "/admin" : pathname === p || pathname.startsWith(`${p}/`));

  const navList = (compact: boolean) => (
    <nav aria-label="Admin sections">
      {groups.map(({ g, items }) => (
        <div key={g} className="mt-4">
          {!compact && <p className="muted m-0 px-3 text-[0.7rem] font-semibold uppercase tracking-widest">{GROUPS[g]}</p>}
          <ul className="m-0 mt-1 grid list-none gap-0.5 p-0">
            {items.map((n) => (
              <li key={n.path}>
                <Link href={n.path} aria-current={isActive(n.path) ? "page" : undefined} title={compact ? n.label : undefined}
                  className={`flex min-h-10 items-center rounded-lg px-3 text-sm ${compact ? "justify-center px-0" : ""}`}>
                  {compact ? <span aria-hidden="true" className="font-semibold">{n.label.slice(0, 2)}</span> : n.label}
                  {compact && <span className="sr-only">{n.label}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );

  return (
    <div className={`min-h-screen lg:grid ${collapsed ? "lg:grid-cols-[76px_1fr]" : "lg:grid-cols-[256px_1fr]"}`}>
      <a href="#admin-main" className="skip-link">Skip to content</a>

      {/* desktop sidebar */}
      <aside className="admin-side sticky top-0 hidden h-screen overflow-y-auto p-3 lg:block" aria-label="Sidebar">
        <div className={`flex items-center ${collapsed ? "justify-center" : "justify-between"} gap-2 px-1`}>
          {!collapsed && (
            <div>
              <p className="m-0 font-display text-xl leading-tight">Jamia Masjid</p>
              <p className="muted m-0 text-xs">Admin dashboard</p>
            </div>
          )}
          <button type="button" onClick={toggleCollapsed} aria-pressed={collapsed} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-white/25 text-sm">
            <span aria-hidden="true">{collapsed ? "»" : "«"}</span>
          </button>
        </div>
        {navList(collapsed)}
      </aside>

      {/* mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Admin menu">
          <button type="button" className="absolute inset-0 bg-black/50" aria-label="Close menu" onClick={() => setMobileOpen(false)} />
          <aside className="admin-side absolute inset-y-0 start-0 w-[82%] max-w-xs overflow-y-auto p-3">
            <div className="flex items-center justify-between px-1">
              <p className="m-0 font-display text-xl">Jamia Masjid</p>
              <button type="button" onClick={() => setMobileOpen(false)} className="min-h-10 min-w-10 rounded-lg border border-white/25" aria-label="Close menu">✕</button>
            </div>
            {navList(false)}
          </aside>
        </div>
      )}

      <div className="min-w-0">
        <header className="sticky top-0 z-30 border-b border-line bg-bg/95 backdrop-blur">
          <div className="flex items-center gap-2 px-4 py-2 lg:px-8">
            <button type="button" onClick={() => setMobileOpen(true)} aria-label="Open menu" aria-expanded={mobileOpen}
              className="flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-line lg:hidden">
              <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
            </button>
            <form role="search" className="min-w-0 flex-1" onSubmit={(e) => { e.preventDefault(); if (q.trim()) router.push(`/admin?q=${encodeURIComponent(q.trim())}`); }}>
              <label htmlFor="admin-search" className="sr-only">Search the dashboard</label>
              <input id="admin-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search sections, announcements, events…" className="field !min-h-10 max-w-md !py-1.5" maxLength={80} />
            </form>
            <ThemeToggle labels={{ day: "Day", night: "Night", switchToDay: "Switch to Day theme", switchToNight: "Switch to Night theme", label: "Theme" }} />
            {unread !== null && <Menu label={`Notifications${unread ? `, ${unread} unread` : ""}`} button={<><svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>{unread > 0 && <span className="badge badge-warn !px-1.5">{unread}</span>}</>}>
              <p className="m-0 px-2 py-1 text-sm font-semibold">Notifications</p>
              {notes.length ? (
                <ul className="m-0 grid list-none gap-1 p-0">
                  {notes.map((n) => (
                    <li key={n.id}><Link href={n.link ?? "/admin"} className="block rounded-lg px-2 py-2 text-sm hover:bg-bg-soft">{n.title}</Link></li>
                  ))}
                </ul>
              ) : <p className="m-0 px-2 py-2 text-sm text-ink-muted">No new notifications.</p>}
            </Menu>}
            <Menu label="Profile menu" button={<span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-full bg-brand text-xs font-bold text-on-brand">{initials(user.fullName)}</span>}>
              <div className="px-2 py-1">
                <p className="m-0 font-semibold">{user.fullName}</p>
                <p className="m-0 text-xs text-ink-muted">@{user.username} · {user.designation}</p>
              </div>
              <ul className="m-0 mt-1 grid list-none gap-1 border-t border-line p-0 pt-1">
                <li><Link href="/admin/settings" className="block rounded-lg px-2 py-2 text-sm hover:bg-bg-soft">My account &amp; security</Link></li>
                <li><Link href="/admin/login/change-password" className="block rounded-lg px-2 py-2 text-sm hover:bg-bg-soft">Change password</Link></li>
                <li>
                  <form action={signOut}>
                    <button type="submit" className="w-full rounded-lg px-2 py-2 text-start text-sm font-semibold text-red-700 hover:bg-bg-soft night:text-red-300">Sign out</button>
                  </form>
                </li>
              </ul>
            </Menu>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 pb-2 lg:px-8">
            <Breadcrumbs nav={nav} />
            {fixture && <span className="badge badge-warn" role="note">Fixture mode · sample data · nothing is saved</span>}
          </div>
        </header>
        <main id="admin-main" className="min-w-0 p-4 lg:p-8" tabIndex={-1}>{children}</main>
      </div>
    </div>
  );
}
