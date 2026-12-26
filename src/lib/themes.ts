export type Theme = { slug: string; name: string; blurb: string; accent: string; accentSoft: string; ink: string; paper: string; radius: string; font: string };
export const THEMES: Theme[] = [
  { slug: "ledger", name: "Ledger", blurb: "Plain, bookkeeping-calm. Best for resellers who live in tables.", accent: "#166534", accentSoft: "#dcfce7", ink: "#17211a", paper: "#f7f8f5", radius: "10px", font: "Georgia, serif" },
  { slug: "harbour", name: "Harbour", blurb: "Deep teal and sand. Friendly for a public-facing storefront.", accent: "#0f766e", accentSoft: "#ccfbf1", ink: "#122625", paper: "#f4f7f6", radius: "16px", font: "system-ui, sans-serif" },
  { slug: "signal", name: "Signal", blurb: "High-contrast amber on ink. Built to be read at a glance.", accent: "#b45309", accentSoft: "#fef3c7", ink: "#221a10", paper: "#faf7f0", radius: "6px", font: "system-ui, sans-serif" },
  { slug: "brick", name: "Brick", blurb: "Warm red, squared corners. Feels like a local shop counter.", accent: "#b91c1c", accentSoft: "#fee2e2", ink: "#261414", paper: "#faf5f3", radius: "4px", font: "system-ui, sans-serif" },
  { slug: "violet-desk", name: "Violet Desk", blurb: "Muted violet, soft corners. A quieter take on the classic panel.", accent: "#6d28d9", accentSoft: "#ede9fe", ink: "#1e1830", paper: "#f7f6fa", radius: "14px", font: "system-ui, sans-serif" },
  { slug: "slate-shop", name: "Slate Shop", blurb: "Blue-grey and white. Neutral enough for any niche.", accent: "#1d4ed8", accentSoft: "#dbeafe", ink: "#141c2b", paper: "#f5f7fa", radius: "12px", font: "system-ui, sans-serif" },
];
export const themeBySlug = (slug?: string | null) => THEMES.find((t) => t.slug === slug) ?? THEMES[1];
export const RESERVED = new Set(["www","api","admin","owner","app","login","signup","dashboard","panel","create-panel","features","themes","pricing","faq","docs","contact","legal","support","mail","ftp","blog","help","status","panelforge","socpanel","instagram","tiktok","youtube","facebook","google","meta","whatsapp","telegram"]);
export const CURRENCIES = ["USD","PKR","INR","BDT","AED","SAR","EUR","GBP","TRY","NGN","IDR","PHP","BRL","EGP","LKR","NPR"];
