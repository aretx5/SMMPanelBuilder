import { NextRequest, NextResponse } from "next/server";
import { parseTenantHost } from "./lib/host";

// Subdomain-first routing: <slug>.<base-domain>/ is the panel landing page,
// <slug>.<base-domain>/admin is its admin. The /panel/[slug] path is only a
// silent fallback for hosts without wildcard DNS (e.g. *.vercel.app).
export function proxy(req: NextRequest) {
  const host = req.headers.get("host") || "";
  const parsed = parseTenantHost(host, process.env.NEXT_PUBLIC_BASE_DOMAIN || "");
  const url = req.nextUrl.clone();
  // Domain verification file (saved on a payment method): a gateway checks
  // https://<panel-domain>/<file>.txt — serve the saved content there.
  if ((parsed.kind === "subdomain" || parsed.kind === "custom")
      && /^\/[A-Za-z0-9][A-Za-z0-9._-]*\.(txt|html)$/.test(url.pathname)
      && !["/robots.txt", "/sitemap.xml"].includes(url.pathname)) {
    const file = decodeURIComponent(url.pathname.slice(1));
    url.pathname = "/api/verification-file";
    url.search = parsed.kind === "subdomain"
      ? `?panel=${encodeURIComponent(parsed.slug)}&file=${encodeURIComponent(file)}`
      : `?host=${encodeURIComponent(parsed.host)}&file=${encodeURIComponent(file)}`;
    return NextResponse.rewrite(url);
  }
  // Same file on the main-domain panel address:
  // https://<main-domain>/panel/<slug>/<file>.txt
  const panelFile = url.pathname.match(
    /^\/panel\/([a-z0-9-]+)\/([A-Za-z0-9][A-Za-z0-9._-]*\.(?:txt|html))$/);
  if (panelFile && !["robots.txt", "sitemap.xml"].includes(panelFile[2])) {
    url.pathname = "/api/verification-file";
    url.search = `?panel=${encodeURIComponent(panelFile[1])}&file=${encodeURIComponent(panelFile[2])}`;
    return NextResponse.rewrite(url);
  }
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
