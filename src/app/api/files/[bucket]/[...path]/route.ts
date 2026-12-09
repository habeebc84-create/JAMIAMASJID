import { NextResponse } from "next/server";
import { runAs, type DbAuth } from "@/lib/db/client";
import { isDbConfigured } from "@/lib/db/runner";
import { readSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

/**
 * Serves files stored in jamia_storage.objects. Access is decided by the database's
 * storage policies for the CURRENT caller on every request:
 *   - anyone: photos whose media_assets row is published
 *   - signed-in staff: unpublished photos (gallery → view) and receipts
 *     (donations/expenses → view)
 * Anything else is a plain 404, so the route never confirms that a file exists.
 */
const BUCKETS = new Set(["media", "finance"]);

export async function GET(_req: Request, { params }: { params: Promise<{ bucket: string; path: string[] }> }) {
  const { bucket, path } = await params;
  const name = path.join("/"); // Next.js passes decoded segments
  if (!isDbConfigured() || !BUCKETS.has(bucket) || !name || name.length > 300 || name.includes("..")) {
    return new NextResponse("Not found", { status: 404 });
  }
  let auth: DbAuth = { kind: "anon" };
  try {
    const session = await readSession();
    if (session) auth = { kind: "user", claims: session.claims };
    const rows = await runAs<{ mime_type: string; b64: string }>(auth,
      `select mime_type, encode(data, 'base64') as b64 from jamia_storage.objects where bucket_id = $1 and name = $2`, [bucket, name]);
    const row = rows[0];
    if (!row) return new NextResponse("Not found", { status: 404 });
    const body = Buffer.from(row.b64, "base64");
    return new NextResponse(body, {
      headers: {
        "Content-Type": row.mime_type || "application/octet-stream",
        "Content-Length": String(body.length),
        "Cache-Control": auth.kind === "anon" ? "public, max-age=300, s-maxage=300" : "private, no-store",
        "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
        "X-Content-Type-Options": "nosniff",
        "X-Robots-Tag": bucket === "media" ? "noindex" : "noindex, nofollow",
      },
    });
  } catch (err) {
    console.error("[files] read failed:", (err as { code?: string }).code ?? (err as Error).message);
    return new NextResponse("Not found", { status: 404 });
  }
}
