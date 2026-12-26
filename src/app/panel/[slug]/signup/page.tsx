import type { Metadata } from "next";
import { PanelAuthPage } from "@/components/panel";
import { tenantBySlug } from "@/lib/core";
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const tenant = await tenantBySlug(slug).catch(() => null);
  return { title: tenant ? `Sign up — ${tenant.name}` : "Sign up", robots: { index: false, follow: true } };
}
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <PanelAuthPage slug={slug} mode="signup" />;
}
