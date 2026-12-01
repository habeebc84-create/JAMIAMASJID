import { NextResponse } from "next/server";
import { getAdminContext } from "@/lib/admin/context";
import { canRead, type ModuleKey } from "@/lib/rbac";
import { toCsv } from "@/lib/csv";

const EXPORTS: Record<string, { module: ModuleKey; table: string; columns: string[]; order: string }> = {
  donations: { module: "donations", table: "donations", columns: ["received_on", "amount_paise", "method", "reference", "anonymous", "purpose_id", "created_at"], order: "received_on" },
  expenses: { module: "expenses", table: "expenses", columns: ["spent_on", "category", "description", "amount_paise", "created_at"], order: "spent_on" },
  audit: { module: "security", table: "audit_logs", columns: ["created_at", "actor", "action", "table_name", "record_id"], order: "created_at" },
};

export async function GET(_req: Request, ctx: RouteContext<"/admin/export/[kind]">) {
  const { kind } = await ctx.params;
  const spec = EXPORTS[kind];
  if (!spec) return new NextResponse("Not found", { status: 404 });
  const admin = await getAdminContext();
  if (typeof admin === "string" || !canRead(admin.roles, spec.module)) return new NextResponse("Forbidden", { status: 403 });
  const { data, error } = await admin.supabase.from(spec.table).select(spec.columns.join(",")).order(spec.order, { ascending: false }).limit(10000);
  if (error) return new NextResponse("Export failed", { status: 500 });
  await admin.supabase.rpc("log_admin_event", { p_action: "EXPORT", p_table: spec.table });
  return new NextResponse(toCsv(spec.columns, (data ?? []) as unknown as Record<string, unknown>[]), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="jamia-masjid-${kind}-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
