import type { Metadata } from "next";
import { Panel } from "@/components/panel";
import { tenantBySlug } from "@/lib/core";
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const tenant = await tenantBySlug(slug).catch(() => null);
  return { title: tenant ? `${tenant.name} — SMM services` : "Panel not found" };
}
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const tenant = await tenantBySlug(slug).catch(() => null);
  return <Panel slug={slug} initialName={tenant ? String(tenant.name) : undefined} />;
}
