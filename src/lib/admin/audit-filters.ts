import { z } from "zod";

export const AUDIT_ACTIONS = [
  "INSERT", "UPDATE", "DELETE", "LOGIN", "LOGIN_FAILED", "LOGOUT", "EXPORT",
  "PASSWORD_CHANGE", "PASSWORD_RESET", "MFA", "SUSPEND", "REACTIVATE",
  "SESSIONS_REVOKED", "PERMISSIONS_SET", "DESIGNATION_SET", "USER_CREATED", "VERIFY",
  "CORRECT", "VOID", "APPROVE", "PUBLISH",
] as const;

const actionSchema = z.enum(AUDIT_ACTIONS);
const actorSchema = z.uuid();
const tableSchema = z.string().regex(/^[a-z_]{2,60}$/);

export function auditFilters(read: (name: string) => unknown) {
  return {
    action: actionSchema.safeParse(read("action")).data,
    actor: actorSchema.safeParse(read("actor")).data,
    table: tableSchema.safeParse(read("table")).data,
  };
}

export function auditQuery(filters: ReturnType<typeof auditFilters>, page?: number): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
  if (page && page > 0) params.set("page", String(page));
  return params.size ? `?${params}` : "";
}

export function auditPageIndex(value: unknown): number {
  if (typeof value !== "string" || !/^\d+$/.test(value)) return 0;
  return Math.min(1000, Number(value));
}
