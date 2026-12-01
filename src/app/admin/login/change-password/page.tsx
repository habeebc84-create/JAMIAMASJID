import { redirect } from "next/navigation";
import { getAdmin } from "@/lib/admin/context";
import { ChangePasswordForm } from "./ChangePasswordForm";

export const metadata = { title: "Change password" };
export const dynamic = "force-dynamic";

export default async function ChangePasswordPage() {
  const ctx = await getAdmin();
  if (typeof ctx === "string") redirect("/admin/login");
  if (ctx.id.status !== "active") redirect("/admin/login?reason=suspended");
  return (
    <main className="grid min-h-screen place-items-center px-4 py-12">
      <div className="w-full max-w-md">
        <p className="eyebrow m-0">Signed in as {ctx.id.username}</p>
        <h1 className="m-0 mt-2 font-display text-4xl text-heading">{ctx.id.mustChangePassword ? "Set your own password" : "Change password"}</h1>
        {ctx.id.mustChangePassword && <p className="text-sm text-ink-muted">You signed in with a temporary password. Choose your own before you can use the dashboard.</p>}
        <ChangePasswordForm username={ctx.id.username} />
      </div>
    </main>
  );
}
