import "server-only";
import { redirect } from "next/navigation";
import { createSessionClient } from "@/lib/supabase/server";
import { canRead, canWrite, isRole, type ModuleKey, type Role } from "@/lib/rbac";

export type AdminContext = {
  supabase: NonNullable<Awaited<ReturnType<typeof createSessionClient>>>;
  userId: string;
  email: string | null;
  roles: Role[];
};

/** Server-side gate for every admin page and action. Never trust the client. */
export async function getAdminContext(): Promise<AdminContext | "not-configured" | "signed-out" | "no-role"> {
  const supabase = await createSessionClient();
  if (!supabase) return "not-configured";
  const { data, error } = await supabase.auth.getUser(); // verifies the JWT with Supabase
  if (error || !data.user) return "signed-out";
  const { data: rows } = await supabase.from("user_roles").select("role_key").eq("user_id", data.user.id);
  const roles = (rows ?? []).map((r) => r.role_key).filter(isRole);
  if (!roles.length) return "no-role";
  return { supabase, userId: data.user.id, email: data.user.email ?? null, roles };
}

export async function requireModule(module: ModuleKey, mode: "read" | "write"): Promise<AdminContext> {
  const ctx = await getAdminContext();
  if (ctx === "not-configured" || ctx === "signed-out") redirect("/admin/login");
  if (ctx === "no-role") redirect("/admin");
  const allowed = mode === "read" ? canRead(ctx.roles, module) : canWrite(ctx.roles, module);
  if (!allowed) throw new Error("Not permitted");
  return ctx;
}
