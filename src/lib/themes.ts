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
const SERIF = SANS;
export const THEMES: Theme[] = [
  { slug: "harbour", name: "Harbour", blurb: "Classic left sidebar, friendly storefront landing. The all-rounder.",
    accent: "#4f46e5", accentSoft: "#e6e7ff", ink: "#0f172a", paper: "#f5f7fb", surface: "#ffffff",
    radius: "14px", font: SANS, headingFont: SERIF,
    layout: "sidebar", landing: "classic", density: "comfortable", sidebarBg: "#ffffff", sidebarInk: "#1e293b" },
  { slug: "signal", name: "Signal", blurb: "Dark sidebar, bold banner landing, high contrast. Built to sell.",
    accent: "#b45309", accentSoft: "#fef3c7", ink: "#221a10", paper: "#faf7f0", surface: "#ffffff",
    radius: "8px", font: SANS, headingFont: SANS,
    layout: "sidebar-dark", landing: "bold", density: "comfortable", sidebarBg: "#111c33", sidebarInk: "#e2e8f0" },
  { slug: "violet-desk", name: "Violet Desk", blurb: "Sidebar navigation, centred hero, soft corners. Modern SaaS feel.",
    accent: "#6d28d9", accentSoft: "#ede9fe", ink: "#1e1830", paper: "#f6f5fa", surface: "#ffffff",
    radius: "16px", font: SANS, headingFont: SANS,
    layout: "sidebar", landing: "centered", density: "comfortable", sidebarBg: "#ffffff", sidebarInk: "#2e1065" },
  { slug: "ledger", name: "Ledger", blurb: "Compact tables, icon rail, shop-grid landing. For resellers who live in data.",
    accent: "#166534", accentSoft: "#dcfce7", ink: "#17211a", paper: "#f4f6f2", surface: "#ffffff",
    radius: "8px", font: SANS, headingFont: SERIF,
    layout: "rail", landing: "shop", density: "compact", sidebarBg: "#ffffff", sidebarInk: "#14532d" },
  { slug: "brick", name: "Brick", blurb: "Squared corners, price-first split landing. Local-shop energy.",
    accent: "#b91c1c", accentSoft: "#fee2e2", ink: "#261414", paper: "#faf4f1", surface: "#ffffff",
    radius: "4px", font: SANS, headingFont: SANS,
    layout: "compact", landing: "split", density: "compact", sidebarBg: "#ffffff", sidebarInk: "#7f1d1d" },
  { slug: "slate-shop", name: "Slate Shop", blurb: "Wide content, minimal landing, blue-grey calm. Neutral for any niche.",
    accent: "#1d4ed8", accentSoft: "#dbeafe", ink: "#141c2b", paper: "#f3f6fa", surface: "#ffffff",
    radius: "12px", font: SANS, headingFont: SERIF,
    layout: "wide", landing: "minimal", density: "comfortable", sidebarBg: "#0f1930", sidebarInk: "#dbe6f7" },
  { slug: "mono", name: "Mono Black & White", blurb: "Pure black and white, sharp sidebar. Clean, serious, zero distraction.",
    accent: "#0a0a0a", accentSoft: "#e5e5e5", ink: "#0a0a0a", paper: "#f7f7f7", surface: "#ffffff",
    radius: "10px", font: SANS, headingFont: SANS,
    layout: "sidebar", landing: "minimal", density: "comfortable", sidebarBg: "#0a0a0a", sidebarInk: "#f5f5f5" },
  { slug: "emerald-pro", name: "Emerald Pro", blurb: "Deep green sidebar, storefront landing. Trust and money energy.",
    accent: "#047857", accentSoft: "#d1fae5", ink: "#0c1f18", paper: "#f2f8f5", surface: "#ffffff",
    radius: "14px", font: SANS, headingFont: SANS,
    layout: "sidebar-dark", landing: "classic", density: "comfortable", sidebarBg: "#052e22", sidebarInk: "#d1fae5" },
  { slug: "royal-blue", name: "Royal Blue", blurb: "Wide layout, blue sidebar, centred hero. Corporate reseller look.",
    accent: "#1e40af", accentSoft: "#dbeafe", ink: "#101c33", paper: "#f3f6fc", surface: "#ffffff",
    radius: "12px", font: SANS, headingFont: SANS,
    layout: "wide", landing: "centered", density: "comfortable", sidebarBg: "#0b1e42", sidebarInk: "#dbeafe" },
  { slug: "sunset", name: "Sunset Orange", blurb: "Warm orange, price-first split landing. Local market favourite.",
    accent: "#ea580c", accentSoft: "#ffedd5", ink: "#2a1608", paper: "#fdf6ef", surface: "#ffffff",
    radius: "16px", font: SANS, headingFont: SANS,
    layout: "sidebar", landing: "split", density: "comfortable", sidebarBg: "#ffffff", sidebarInk: "#7c2d12" },
  { slug: "rose-shop", name: "Rose Shop", blurb: "Soft rose, shop-grid landing. Beauty and fashion panels.",
    accent: "#be123c", accentSoft: "#ffe4e6", ink: "#2b1016", paper: "#fdf4f6", surface: "#ffffff",
    radius: "18px", font: SANS, headingFont: SANS,
    layout: "sidebar", landing: "shop", density: "comfortable", sidebarBg: "#ffffff", sidebarInk: "#881337" },
  { slug: "carbon-rail", name: "Carbon Rail", blurb: "Icon rail, compact data tables, bold banner. For power resellers.",
    accent: "#0d9488", accentSoft: "#ccfbf1", ink: "#0d1a1a", paper: "#f2f7f7", surface: "#ffffff",
    radius: "8px", font: SANS, headingFont: SANS,
    layout: "rail", landing: "bold", density: "compact", sidebarBg: "#0b1f1e", sidebarInk: "#ccfbf1" },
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
export const RESERVED = new Set(["www","api","admin","owner","owner-login","app","login","signup","dashboard","panel","create-panel","features","themes","pricing","faq","docs","contact","legal","support","mail","ftp","blog","help","status","panelforge","socpanel","instagram","tiktok","youtube","facebook","google","meta","whatsapp","telegram"]);
export const CURRENCY_OPTIONS: [string, string][] = [
  ["USD","US Dollar"],["PKR","Pakistani Rupee"],["INR","Indian Rupee"],["BDT","Bangladeshi Taka"],
  ["AED","UAE Dirham"],["SAR","Saudi Riyal"],["EUR","Euro"],["GBP","British Pound"],["TRY","Turkish Lira"],
  ["NGN","Nigerian Naira"],["IDR","Indonesian Rupiah"],["PHP","Philippine Peso"],["BRL","Brazilian Real"],
  ["EGP","Egyptian Pound"],["LKR","Sri Lankan Rupee"],["NPR","Nepalese Rupee"],["QAR","Qatari Riyal"],
  ["KWD","Kuwaiti Dinar"],["OMR","Omani Rial"],["BHD","Bahraini Dinar"],["MYR","Malaysian Ringgit"],
  ["SGD","Singapore Dollar"],["AUD","Australian Dollar"],["CAD","Canadian Dollar"],["CHF","Swiss Franc"],
  ["JPY","Japanese Yen"],["CNY","Chinese Yuan"],["KRW","South Korean Won"],["RUB","Russian Ruble"],
  ["UAH","Ukrainian Hryvnia"],["PLN","Polish Zloty"],["ZAR","South African Rand"],["KES","Kenyan Shilling"],
  ["GHS","Ghanaian Cedi"],["MAD","Moroccan Dirham"],["DZD","Algerian Dinar"],["IQD","Iraqi Dinar"],
  ["AFN","Afghan Afghani"],["MMK","Myanmar Kyat"],["VND","Vietnamese Dong"],["THB","Thai Baht"],
  ["MXN","Mexican Peso"],["ARS","Argentine Peso"],["COP","Colombian Peso"],["PEN","Peruvian Sol"],
  ["CLP","Chilean Peso"],["SEK","Swedish Krona"],["NOK","Norwegian Krone"],["DKK","Danish Krone"],
  ["CZK","Czech Koruna"],["HUF","Hungarian Forint"],["RON","Romanian Leu"],["BGN","Bulgarian Lev"],
  ["HRK","Croatian Kuna"],["ILS","Israeli Shekel"],["JOD","Jordanian Dinar"],["LBP","Lebanese Pound"],
  ["TZS","Tanzanian Shilling"],["UGX","Ugandan Shilling"],["XOF","West African CFA"],["XAF","Central African CFA"],
];
export const CURRENCIES = CURRENCY_OPTIONS.map(([c]) => c);
export const LANGUAGES: [string, string][] = [
  ["en","English"],["ur","Urdu (RTL)"],["ar","Arabic (RTL)"],["hi","Hindi"],["bn","Bengali"],
  ["pa","Punjabi"],["ps","Pashto (RTL)"],["fa","Persian (RTL)"],["es","Spanish"],["fr","French"],
  ["de","German"],["pt","Portuguese"],["it","Italian"],["nl","Dutch"],["tr","Turkish"],
  ["id","Indonesian"],["ms","Malay"],["ru","Russian"],["uk","Ukrainian"],["pl","Polish"],
  ["vi","Vietnamese"],["th","Thai"],["tl","Filipino"],["sw","Swahili"],["ha","Hausa"],
  ["yo","Yoruba"],["am","Amharic"],["ne","Nepali"],["si","Sinhala"],["my","Burmese"],
  ["km","Khmer"],["zh","Chinese (Simplified)"],["ja","Japanese"],["ko","Korean"],["sv","Swedish"],
  ["ro","Romanian"],["el","Greek"],["cs","Czech"],["hu","Hungarian"],["bg","Bulgarian"],
];
export const TIMEZONES = ["Asia/Karachi","Asia/Kolkata","Asia/Dhaka","Asia/Dubai","Asia/Riyadh","Asia/Kathmandu","Asia/Colombo","Asia/Jakarta","Asia/Manila","Asia/Bangkok","Europe/London","Europe/Berlin","Europe/Paris","Europe/Istanbul","Europe/Moscow","Africa/Cairo","Africa/Lagos","Africa/Nairobi","America/New_York","America/Chicago","America/Denver","America/Los_Angeles","America/Sao_Paulo","America/Mexico_City","Australia/Sydney","Pacific/Auckland","UTC"];
