/**
 * Jamia Masjid admin — permission model (pure, framework-free, unit-tested).
 *
 * Designations (Super Admin, Imam, Treasurer, Editor) are only TEMPLATES: when an
 * account is created the Super Admin applies a template and can then tick/untick
 * individual module × action permissions. The database (db/migrations,
 * function public.has_perm) enforces exactly the same rules, so hiding a button
 * here is never the only protection.
 */

export const DESIGNATIONS = ["super_admin", "imam", "treasurer", "editor"] as const;
export type Designation = (typeof DESIGNATIONS)[number];

export const DESIGNATION_LABELS: Record<Designation, string> = {
  super_admin: "Super Admin",
  imam: "Imam",
  treasurer: "Treasurer",
  editor: "Editor",
};

export const ACTIONS = ["view", "create", "edit", "delete", "approve", "publish", "export"] as const;
export type Action = (typeof ACTIONS)[number];

export const ACTION_LABELS: Record<Action, string> = {
  view: "View",
  create: "Create",
  edit: "Edit",
  delete: "Delete",
  approve: "Approve",
  publish: "Publish",
  export: "Export",
};

export const MODULES = [
  "overview",
  "prayers",
  "religious_content",
  "education",
  "announcements",
  "events",
  "gallery",
  "content",
  "translations",
  "community",
  "committee",
  "donations",
  "expenses",
  "reports",
  "notifications",
  "users",
  "permissions",
  "security",
  "audit_logs",
] as const;
export type Module = (typeof MODULES)[number];

export const MODULE_LABELS: Record<Module, string> = {
  overview: "Overview",
  prayers: "Prayer Timings",
  religious_content: "Religious Content",
  education: "Islamic Education",
  announcements: "Announcements",
  events: "Events",
  gallery: "Photo Gallery",
  content: "Website Content",
  translations: "Translations",
  community: "Community Services",
  committee: "Committee Members",
  donations: "Donations",
  expenses: "Expenses",
  reports: "Financial Reports",
  notifications: "Notifications",
  users: "User Management",
  permissions: "Access Permissions",
  security: "Security & Settings",
  audit_logs: "Audit Logs",
};

/** Never grantable to anyone else. Only an active Super Admin ever has these. */
export const SUPER_ADMIN_ONLY: readonly Module[] = ["users", "permissions", "security", "audit_logs"];

/** Which actions make sense per module (the matrix greys out the rest). */
export const MODULE_ACTIONS: Record<Module, readonly Action[]> = {
  overview: ["view"],
  prayers: ["view", "create", "edit", "delete", "approve", "publish", "export"],
  religious_content: ["view", "create", "edit", "delete", "approve", "publish"],
  education: ["view", "create", "edit", "delete", "approve", "publish"],
  announcements: ["view", "create", "edit", "delete", "publish"],
  events: ["view", "create", "edit", "delete", "publish"],
  gallery: ["view", "create", "edit", "delete", "approve", "publish"],
  content: ["view", "create", "edit", "delete", "publish"],
  translations: ["view", "create", "edit", "delete", "approve", "publish"],
  community: ["view", "create", "edit", "delete", "approve", "publish"],
  committee: ["view", "create", "edit", "delete", "publish"],
  donations: ["view", "create", "edit", "approve", "export"],
  expenses: ["view", "create", "edit", "approve", "export"],
  reports: ["view", "create", "approve", "publish", "export"],
  notifications: ["view", "edit"],
  users: ["view", "create", "edit", "delete"],
  permissions: ["view", "edit"],
  security: ["view", "edit"],
  audit_logs: ["view", "export"],
};

export type PermKey = `${Module}:${Action}`;
export const permKey = (m: Module, a: Action): PermKey => `${m}:${a}`;

const all = (m: Module): PermKey[] => MODULE_ACTIONS[m].map((a) => permKey(m, a));

/** Default access matrix from the specification (designation → modules). */
export const DEFAULT_MODULES: Record<Designation, readonly Module[]> = {
  super_admin: MODULES,
  imam: ["overview", "prayers", "religious_content", "education", "notifications"],
  treasurer: ["overview", "donations", "expenses", "reports", "notifications"],
  editor: ["overview", "gallery", "content", "announcements", "events", "translations", "notifications"],
};

/**
 * Template permissions per designation. Full action set on each default module,
 * EXCEPT the four-eyes rules: a Treasurer cannot approve (verify) records by
 * default — a second Treasurer or the Super Admin does that — and reports need
 * Super Admin approval before publishing. Super Admin can change any of this.
 */
export function templatePermissions(d: Designation): PermKey[] {
  if (d === "super_admin") return MODULES.flatMap(all);
  const keys = DEFAULT_MODULES[d].flatMap(all);
  if (d === "treasurer") return keys.filter((k) => k !== "reports:publish");
  return keys;
}

export function isModule(v: unknown): v is Module {
  return typeof v === "string" && (MODULES as readonly string[]).includes(v);
}
export function isAction(v: unknown): v is Action {
  return typeof v === "string" && (ACTIONS as readonly string[]).includes(v);
}
export function isDesignation(v: unknown): v is Designation {
  return typeof v === "string" && (DESIGNATIONS as readonly string[]).includes(v);
}

export function parsePermKey(v: unknown): { module: Module; action: Action } | null {
  if (typeof v !== "string") return null;
  const [m, a, extra] = v.split(":");
  if (extra !== undefined || !isModule(m) || !isAction(a)) return null;
  if (!MODULE_ACTIONS[m].includes(a)) return null;
  return { module: m, action: a };
}

/**
 * Clean a permission set submitted from the matrix form: drop unknown keys,
 * actions that don't exist for a module, and anything Super-Admin-only.
 * (The database rejects the same rows with a trigger.)
 */
export function sanitizeGrants(input: Iterable<unknown>): PermKey[] {
  const out = new Set<PermKey>();
  for (const v of input) {
    const p = parsePermKey(v);
    if (!p || SUPER_ADMIN_ONLY.includes(p.module)) continue;
    out.add(permKey(p.module, p.action));
  }
  // any other action implies being able to see the module
  for (const k of [...out]) {
    const [m] = k.split(":") as [Module];
    out.add(permKey(m, "view"));
  }
  return [...out].sort();
}

export type AccountStatus = "active" | "suspended";

/** What the server knows about the signed-in admin, loaded fresh on every request. */
export type AdminIdentity = {
  userId: string;
  username: string;
  fullName: string;
  designation: Designation | null;
  status: AccountStatus;
  mustChangePassword: boolean;
  /** false when the session was revoked or MFA is required but not completed */
  sessionValid: boolean;
  mfaRequired: boolean;
  aal: "aal1" | "aal2";
  permissions: readonly string[];
};

export type Gate = "ok" | "suspended" | "change-password" | "mfa" | "revoked" | "no-designation";

/** Account-level gate, checked before any module permission. */
export function accountGate(id: AdminIdentity): Gate {
  if (id.status !== "active") return "suspended";
  if (!id.designation) return "no-designation";
  if (id.mustChangePassword) return "change-password";
  if (id.mfaRequired && id.aal !== "aal2") return "mfa";
  if (!id.sessionValid) return "revoked";
  return "ok";
}

export function isSuperAdmin(id: AdminIdentity): boolean {
  return accountGate(id) === "ok" && id.designation === "super_admin";
}

/** The single permission check used by every page, server action and export route. */
export function can(id: AdminIdentity | null | undefined, module: Module, action: Action): boolean {
  if (!id || accountGate(id) !== "ok") return false;
  if (!MODULE_ACTIONS[module].includes(action)) return false;
  if (id.designation === "super_admin") return true;
  if (SUPER_ADMIN_ONLY.includes(module)) return false;
  return id.permissions.includes(permKey(module, action));
}

export function visibleModules(id: AdminIdentity): Module[] {
  return MODULES.filter((m) => can(id, m, "view"));
}

/**
 * The admin routes (exactly as specified) and which module "view" permission opens
 * each one. A route lists several modules when it hosts several sections; each
 * section, server action and export endpoint then checks its own permission again.
 * "any" = every signed-in admin with a valid account (personal settings).
 */
export const ADMIN_ROUTES: { path: string; label: string; modules: readonly Module[] | "any"; group: "main" | "finance" | "content" | "admin" }[] = [
  { path: "/admin", label: "Overview", modules: ["overview"], group: "main" },
  { path: "/admin/prayers", label: "Prayer Timings", modules: ["prayers"], group: "main" },
  { path: "/admin/announcements", label: "Announcements", modules: ["announcements", "religious_content"], group: "content" },
  { path: "/admin/events", label: "Events", modules: ["events"], group: "content" },
  { path: "/admin/content", label: "Website Content", modules: ["content", "translations", "education", "community", "committee"], group: "content" },
  { path: "/admin/gallery", label: "Photo Gallery", modules: ["gallery"], group: "content" },
  { path: "/admin/donations", label: "Donations", modules: ["donations"], group: "finance" },
  { path: "/admin/expenses", label: "Expenses", modules: ["expenses"], group: "finance" },
  { path: "/admin/reports", label: "Financial Reports", modules: ["reports"], group: "finance" },
  { path: "/admin/users", label: "User Management", modules: ["users"], group: "admin" },
  { path: "/admin/permissions", label: "Access Permissions", modules: ["permissions"], group: "admin" },
  { path: "/admin/audit-logs", label: "Audit Logs", modules: ["audit_logs"], group: "admin" },
  { path: "/admin/settings", label: "Settings", modules: "any", group: "admin" },
];

export type RouteDecision = "login" | "suspended" | "change-password" | "mfa" | "revoked" | "no-designation" | "denied" | "ok";

/** Pure route guard: decides what the server does for this identity on this path. */
export function routeDecision(id: AdminIdentity | null, pathname: string): RouteDecision {
  if (!id) return "login";
  const gate = accountGate(id);
  if (gate !== "ok") return gate;
  const path = pathname.replace(/\/+$/, "") || "/";
  const route = [...ADMIN_ROUTES].sort((a, b) => b.path.length - a.path.length)
    .find((r) => path === r.path || (r.path !== "/admin" && path.startsWith(`${r.path}/`)));
  if (!route) return "denied"; // unknown admin paths are closed by default
  if (route.modules === "any") return "ok";
  return route.modules.some((m) => can(id, m, "view")) ? "ok" : "denied";
}

export function visibleRoutes(id: AdminIdentity) {
  return ADMIN_ROUTES.filter((r) => routeDecision(id, r.path) === "ok");
}

/** Announcements are split: religious ones belong to the Imam's Religious Content module. */
export function announcementModule(category: unknown): Module {
  return category === "religious" ? "religious_content" : "announcements";
}

export const USERNAME_RE = /^[a-z0-9](?:[a-z0-9._-]{1,30})[a-z0-9]$/;

/** Password policy for temporary and new passwords (checked server-side; stored only as scrypt hashes). */
export function passwordProblems(pw: string, username = ""): string[] {
  const p: string[] = [];
  if (pw.length < 12) p.push("at least 12 characters");
  if (pw.length > 128) p.push("at most 128 characters");
  if (!/[a-z]/.test(pw) || !/[A-Z]/.test(pw)) p.push("upper- and lower-case letters");
  if (!/\d/.test(pw)) p.push("a number");
  if (username && pw.toLowerCase().includes(username.toLowerCase())) p.push("must not contain the username");
  return p;
}
