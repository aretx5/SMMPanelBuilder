import { headers } from "next/headers";
import Link from "next/link";
import { Admin } from "@/components/admin";
import { tenantByHost } from "@/lib/core";
export const dynamic = "force-dynamic";
// Custom-domain admin: yourpanel.com/admin (subdomains are rewritten by proxy).
export default async function Page() {
  const host = (await headers()).get("host") || "";
  const tenant = await tenantByHost(host).catch(() => null);
  if (!tenant) return (
    <main className="wrap section">
      <h1 style={{ fontSize: "2rem", marginBottom: 10 }}>Panel admin</h1>
      <p className="muted">Open your panel admin from your dashboard, or visit your panel subdomain followed by <code>/admin</code>.</p>
      <p className="row" style={{ marginTop: 16 }}>
        <Link className="btn btn-primary" href="/dashboard">My panels</Link>
        <Link className="btn" href="/login">Log in</Link>
      </p>
    </main>
  );
  return <Admin slug={String(tenant.slug)} />;
}
