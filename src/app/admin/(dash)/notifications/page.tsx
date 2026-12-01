import { requireModule } from "@/lib/admin/context";
import { SimpleForm } from "../RecordForm";
import { saveNotifications } from "../actions";

export default async function NotificationsAdmin() {
  const ctx = await requireModule("notifications", "read");
  const { data: p } = await ctx.supabase.from("notification_preferences").select("*").eq("user_id", ctx.userId).maybeSingle();
  return (
    <div className="max-w-3xl">
      <h1 className="m-0 font-display text-4xl text-heading">Notifications</h1>
      <p className="text-ink-muted">Your own email preferences. Email delivery is not connected yet (a free provider such as Resend can be added later); preferences are stored now.</p>
      <SimpleForm action={saveNotifications} submit="Save preferences">
        <label className="flex items-center gap-2"><input type="checkbox" name="email_on_publish" defaultChecked={p?.email_on_publish} className="h-5 w-5" />Email me when something is published</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="email_on_donation_record" defaultChecked={p?.email_on_donation_record} className="h-5 w-5" />Email me when a donation is recorded (finance roles)</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="weekly_digest" defaultChecked={p?.weekly_digest} className="h-5 w-5" />Weekly digest</label>
      </SimpleForm>
    </div>
  );
}
