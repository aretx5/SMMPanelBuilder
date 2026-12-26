import { NextRequest, NextResponse } from "next/server";
// Tenant resolution starts here: the hostname is forwarded so server code can
// resolve subdomain / custom-domain tenants (see tenantByHost in lib/core).
export function proxy(req: NextRequest) {
  const res = NextResponse.next();
  res.headers.set("x-tenant-host", req.headers.get("host") || "");
  return res;
}
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
