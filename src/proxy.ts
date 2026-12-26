import { NextRequest, NextResponse } from "next/server";
import { parseTenantHost } from "./lib/host";

// Subdomain-first routing: <slug>.<base-domain>/ is the panel landing page,
// <slug>.<base-domain>/admin is its admin. The /panel/[slug] path is only a
// silent fallback for hosts without wildcard DNS (e.g. *.vercel.app).
export function proxy(req: NextRequest) {
  const host = req.headers.get("host") || "";
  const parsed = parseTenantHost(host, process.env.NEXT_PUBLIC_BASE_DOMAIN || "");
  const url = req.nextUrl.clone();
  if (parsed.kind === "subdomain" && !url.pathname.startsWith("/api/")) {
    if (url.pathname === "/" || url.pathname === "/login" || url.pathname === "/signup") {
      url.pathname = `/panel/${parsed.slug}`;
      return NextResponse.rewrite(url);
    }
    if (url.pathname === "/admin" || url.pathname.startsWith("/admin/")) {
      url.pathname = `/panel/${parsed.slug}/admin`;
      return NextResponse.rewrite(url);
    }
  }
  const res = NextResponse.next();
  res.headers.set("x-tenant-host", host);
  return res;
}
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
