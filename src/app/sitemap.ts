import type { MetadataRoute } from "next";
const SITE = process.env.NEXT_PUBLIC_SITE_URL || "https://smm-panel-builder.vercel.app";
export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/features", "/themes", "/providers", "/smm-panel-pakistan", "/pricing", "/faq", "/docs", "/contact", "/signup", "/panel/demo"].map((p) => ({
    url: SITE + p, changeFrequency: "weekly" as const, priority: p === "" ? 1 : 0.7,
  }));
}
