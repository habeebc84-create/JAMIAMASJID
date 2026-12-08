import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { getAdmin } from "@/lib/admin/context";
import { getTotp, startTotp } from "@/lib/auth/accounts";
import { newTotpSecret, otpauthUri } from "@/lib/auth/crypto";
import { MfaForm } from "./MfaForm";

export const metadata = { title: "Two-step verification" };
export const dynamic = "force-dynamic";

/**
 * TOTP two-step verification (RFC 6238 — Google Authenticator, Microsoft
 * Authenticator, Aegis…). Accounts marked "MFA required" (recommended for the
 * Super Admin and Treasurer) enrol once by scanning the code, then enter a code
 * at each sign-in; the database only honours their session after that (aal2).
 */
export default async function MfaPage() {
  const ctx = await getAdmin();
  if (typeof ctx === "string" || ctx.mode === "fixture") redirect("/admin/login");
  const totp = await getTotp(ctx.id.userId);
  let enrol: { qr: string; secret: string } | null = null;
  if (!totp.confirmed) {
    let secret = totp.secret;
    if (!secret) {
      secret = newTotpSecret();
      await startTotp(ctx.id.userId, secret);
    }
    enrol = { qr: await QRCode.toDataURL(otpauthUri(secret, ctx.id.username), { margin: 1, width: 200 }), secret };
  }
  return (
    <main className="grid min-h-screen place-items-center px-4 py-12">
      <div className="w-full max-w-md">
        <p className="eyebrow m-0">Signed in as {ctx.id.username}</p>
        <h1 className="m-0 mt-2 font-display text-4xl text-heading">Two-step verification</h1>
        {enrol ? (
          <>
            <p className="text-sm text-ink-muted">Your account requires an authenticator app (Google Authenticator, Microsoft Authenticator, Aegis…). Scan this code, then enter the 6-digit code it shows.</p>
            {/* eslint-disable-next-line @next/next/no-img-element -- data: URL generated on the server */}
            <img src={enrol.qr} alt="QR code for your authenticator app" width={200} height={200} className="mx-auto rounded-lg bg-white p-2" />
            <p className="text-center text-xs text-ink-muted">Cannot scan? Enter this key: <code className="break-all">{enrol.secret}</code></p>
          </>
        ) : (
          <p className="text-sm text-ink-muted">Enter the 6-digit code from your authenticator app.</p>
        )}
        <MfaForm />
      </div>
    </main>
  );
}
