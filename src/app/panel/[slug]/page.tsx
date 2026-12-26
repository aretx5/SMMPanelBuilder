import type { Metadata } from "next";
import { Panel } from "@/components/panel";
import { tenantBySlug, panelVerificationMetas } from "@/lib/core";
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const tenant = await tenantBySlug(slug).catch(() => null);
  if (!tenant) return { title: "Panel not found" };
  const title = String(tenant.seo_title || `${tenant.name} — Cheap SMM Panel | Followers, Likes, Views`);
  const description = String(tenant.seo_description || `Buy Instagram followers, TikTok views and YouTube subscribers at ${tenant.name}. Fast delivery, honest prices, secure payments accepted.`);
  const keywords = String(tenant.seo_keywords || "smm panel, instagram followers, tiktok views, youtube subscribers, cheap smm services");
  const og = String(tenant.og_image_url || tenant.logo_url || "");
  const verMetas = await panelVerificationMetas(String(tenant.id)).catch(() => []);
  return { title, description, keywords,
    ...(verMetas.length ? { other: Object.fromEntries(verMetas.map((m) => [m.name, m.content])) } : {}),
    alternates: { canonical: `/panel/${slug}` },
    openGraph: { type: "website", siteName: String(tenant.name), title, description, url: `/panel/${slug}`, ...(og ? { images: [og] } : {}) },
    twitter: { card: "summary_large_image", title, description, ...(og ? { images: [og] } : {}) },
    robots: { index: true, follow: true } };
}
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const tenant = await tenantBySlug(slug).catch(() => null);
  return <Panel slug={slug} initialName={tenant ? String(tenant.name) : undefined} />;
}
