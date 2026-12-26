// Proper layout themes: each theme changes layout structure (sidebar style,
// dashboard density, landing hero), typography, radius and colour — not colour only.
export type ShellLayout = "sidebar" | "rail" | "topbar" | "sidebar-dark" | "compact" | "wide";
export type LandingLayout = "classic" | "centered" | "shop" | "bold" | "minimal" | "split";
export type Theme = {
  slug: string; name: string; blurb: string;
  accent: string; accentSoft: string; ink: string; paper: string; surface: string;
  radius: string; font: string; headingFont: string;
  layout: ShellLayout; landing: LandingLayout; density: "comfortable" | "compact";
  sidebarBg: string; sidebarInk: string;
};
const SANS = "system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";
const SERIF = "Georgia,'Times New Roman',serif";
export const THEMES: Theme[] = [
  { slug: "harbour", name: "Harbour", blurb: "Classic left sidebar, friendly storefront landing. The all-rounder.",
    accent: "#0f766e", accentSoft: "#ccfbf1", ink: "#122625", paper: "#f2f6f5", surface: "#ffffff",
    radius: "14px", font: SANS, headingFont: SERIF,
    layout: "sidebar", landing: "classic", density: "comfortable", sidebarBg: "#0c2b28", sidebarInk: "#d7ece8" },
  { slug: "signal", name: "Signal", blurb: "Dark sidebar, bold banner landing, high contrast. Built to sell.",
    accent: "#b45309", accentSoft: "#fef3c7", ink: "#221a10", paper: "#faf7f0", surface: "#ffffff",
    radius: "8px", font: SANS, headingFont: SANS,
    layout: "sidebar-dark", landing: "bold", density: "comfortable", sidebarBg: "#1c1408", sidebarInk: "#f3e3c3" },
  { slug: "violet-desk", name: "Violet Desk", blurb: "Top-bar navigation, centred hero, soft corners. Modern SaaS feel.",
    accent: "#6d28d9", accentSoft: "#ede9fe", ink: "#1e1830", paper: "#f6f5fa", surface: "#ffffff",
    radius: "16px", font: SANS, headingFont: SANS,
    layout: "topbar", landing: "centered", density: "comfortable", sidebarBg: "#241547", sidebarInk: "#e6defa" },
  { slug: "ledger", name: "Ledger", blurb: "Compact tables, icon rail, shop-grid landing. For resellers who live in data.",
    accent: "#166534", accentSoft: "#dcfce7", ink: "#17211a", paper: "#f4f6f2", surface: "#ffffff",
    radius: "8px", font: SANS, headingFont: SERIF,
    layout: "rail", landing: "shop", density: "compact", sidebarBg: "#14251a", sidebarInk: "#d9eadd" },
  { slug: "brick", name: "Brick", blurb: "Squared corners, price-first split landing. Local-shop energy.",
    accent: "#b91c1c", accentSoft: "#fee2e2", ink: "#261414", paper: "#faf4f1", surface: "#ffffff",
    radius: "4px", font: SANS, headingFont: SANS,
    layout: "compact", landing: "split", density: "compact", sidebarBg: "#2b1111", sidebarInk: "#f6dede" },
  { slug: "slate-shop", name: "Slate Shop", blurb: "Wide content, minimal landing, blue-grey calm. Neutral for any niche.",
    accent: "#1d4ed8", accentSoft: "#dbeafe", ink: "#141c2b", paper: "#f3f6fa", surface: "#ffffff",
    radius: "12px", font: SANS, headingFont: SERIF,
    layout: "wide", landing: "minimal", density: "comfortable", sidebarBg: "#101c33", sidebarInk: "#dbe7fb" },
];
export const themeBySlug = (slug?: string | null) => THEMES.find((t) => t.slug === slug) ?? THEMES[0];
export const LANDING_LAYOUTS: { slug: LandingLayout; name: string; blurb: string }[] = [
  { slug: "classic", name: "Classic split", blurb: "Headline left, register form right, services below." },
  { slug: "centered", name: "Centred hero", blurb: "Big centred headline, stats row, services grid." },
  { slug: "shop", name: "Shop grid", blurb: "Services as product cards first, like a store." },
  { slug: "bold", name: "Bold banner", blurb: "Dark banner hero, price highlights, strong CTA." },
  { slug: "minimal", name: "Minimal", blurb: "Quiet typography, price table, nothing extra." },
  { slug: "split", name: "Price-first split", blurb: "Price list left, register form right." },
];
export const RESERVED = new Set(["www","api","admin","owner","app","login","signup","dashboard","panel","create-panel","features","themes","pricing","faq","docs","contact","legal","support","mail","ftp","blog","help","status","panelforge","socpanel","instagram","tiktok","youtube","facebook","google","meta","whatsapp","telegram"]);
export const CURRENCIES = ["USD","PKR","INR","BDT","AED","SAR","EUR","GBP","TRY","NGN","IDR","PHP","BRL","EGP","LKR","NPR"];
