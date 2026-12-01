/** Role-based access control. Mirrors the RLS policies in supabase/migrations/0002_rls.sql. */
export const ROLES = ["super_admin", "committee_member", "imam", "treasurer", "content_editor"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  super_admin: "Super Administrator",
  committee_member: "Committee Member",
  imam: "Imam",
  treasurer: "Treasurer",
  content_editor: "Content Editor",
};

const STAFF: Role[] = [...ROLES];
const CONTENT: Role[] = ["super_admin", "committee_member", "content_editor"];

export type ModuleKey =
  | "overview" | "prayer-times" | "announcements" | "events" | "education" | "community"
  | "gallery" | "donations" | "expenses" | "committee" | "translations" | "content"
  | "notifications" | "security";

export const MODULE_ACCESS: Record<ModuleKey, { read: Role[]; write: Role[] }> = {
  overview: { read: STAFF, write: [] },
  "prayer-times": { read: STAFF, write: ["super_admin", "committee_member", "imam"] },
  announcements: { read: STAFF, write: CONTENT },
  events: { read: STAFF, write: CONTENT },
  education: { read: STAFF, write: ["super_admin", "imam", "content_editor"] },
  community: { read: STAFF, write: CONTENT },
  gallery: { read: STAFF, write: CONTENT },
  donations: { read: ["super_admin", "treasurer"], write: ["super_admin", "treasurer"] },
  expenses: { read: ["super_admin", "treasurer", "committee_member"], write: ["super_admin", "treasurer"] },
  committee: { read: STAFF, write: ["super_admin", "committee_member"] },
  translations: { read: STAFF, write: ["super_admin", "content_editor", "imam"] },
  content: { read: STAFF, write: CONTENT },
  notifications: { read: STAFF, write: STAFF },
  security: { read: ["super_admin", "committee_member"], write: ["super_admin"] },
};

export function canRead(roles: readonly Role[], module: ModuleKey) {
  return roles.some((r) => MODULE_ACCESS[module].read.includes(r));
}
export function canWrite(roles: readonly Role[], module: ModuleKey) {
  return roles.some((r) => MODULE_ACCESS[module].write.includes(r));
}
export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}
