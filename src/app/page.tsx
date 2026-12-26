import { headers } from "next/headers";
import { Home } from "@/components/marketing";
import { Panel } from "@/components/panel";
import { tenantByHost } from "@/lib/core";
export const dynamic = "force-dynamic";
export default async function Page() {
  const host = (await headers()).get("host") || "";
  const tenant = await tenantByHost(host).catch(() => null);
  if (tenant) return <Panel slug={String(tenant.slug)} />;
  return <Home />;
}
