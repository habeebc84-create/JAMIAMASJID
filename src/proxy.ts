import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { isLocale, matchLocale } from "@/lib/i18n/config";
import { supabaseEnv } from "@/lib/supabase/env";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Admin: refresh the Supabase session cookie. Authorisation itself is enforced
  // server-side in the admin layout, every server action and by RLS.
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    const env = supabaseEnv();
    let response = NextResponse.next({ request });
    if (env) {
      const supabase = createServerClient(env.url, env.anonKey, {
        cookies: {
          getAll: () => request.cookies.getAll(),
          setAll: (list) => {
            list.forEach(({ name, value }) => request.cookies.set(name, value));
            response = NextResponse.next({ request });
            list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
          },
        },
      });
      await supabase.auth.getUser();
    }
    return response;
  }

  // Public site: locale prefix
  const first = pathname.split("/")[1] ?? "";
  if (isLocale(first)) return NextResponse.next();
  const saved = request.cookies.get("jm-locale")?.value;
  const locale = saved && isLocale(saved) ? saved : matchLocale(request.headers.get("accept-language"));
  const url = request.nextUrl.clone();
  url.pathname = `/${locale}${pathname === "/" ? "" : pathname}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/|api/|favicon|icon|apple-icon|manifest|robots.txt|sitemap.xml|sw.js|offline.html|.*\\.(?:svg|png|jpg|jpeg|webp|avif|ico|txt|xml|webmanifest)$).*)"],
};
