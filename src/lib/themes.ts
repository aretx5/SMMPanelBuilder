// Four layout themes only. Each theme differs in shell layout, landing
// layout, typography, corner radius, animation style and SVG decoration —
// not colour alone. Panels saved with a removed theme slug are mapped to
// the nearest of the four (see THEME_ALIASES) so nothing breaks.
export type ShellLayout = "sidebar" | "rail" | "topbar" | "shop";
export type LandingLayout = "classic" | "centered" | "shop" | "bold" | "minimal" | "split";
export type Theme = {
  slug: string; name: string; blurb: string;
  accent: string; accentSoft: string; ink: string; paper: string; surface: string;
  radius: string; font: string; headingFont: string;
  layout: ShellLayout; landing: LandingLayout; density: "comfortable" | "compact";
  sidebarBg: string; sidebarInk: string;
  anim: "fade" | "slide" | "spring" | "pop";
  decor: "waves" | "grid" | "blobs" | "sparkles";
  layoutLabel: string;
};
const SANS = "system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";
export const THEMES: Theme[] = [
  { slug: "harbour", name: "Harbour Classic", blurb: "Classic left sidebar, friendly split landing. The all-rounder.",
    accent: "#4f46e5", accentSoft: "#e6e7ff", ink: "#0f172a", paper: "#f5f7fb", surface: "#ffffff",
    radius: "14px", font: SANS, headingFont: "'Segoe UI',system-ui,-apple-system,sans-serif",
    layout: "sidebar", landing: "classic", density: "comfortable", sidebarBg: "#ffffff", sidebarInk: "#1e293b",
    anim: "fade", decor: "waves", layoutLabel: "Sidebar · Classic landing" },
  { slug: "ledger", name: "Ledger Rail", blurb: "Slim icon rail, compact data tables, minimal price-list landing.",
    accent: "#166534", accentSoft: "#dcfce7", ink: "#17211a", paper: "#f4f6f2", surface: "#ffffff",
    radius: "8px", font: SANS, headingFont: "ui-monospace,'SF Mono',Consolas,monospace",
    layout: "rail", landing: "minimal", density: "compact", sidebarBg: "#ffffff", sidebarInk: "#14532d",
    anim: "slide", decor: "grid", layoutLabel: "Icon rail · Minimal landing" },
  { slug: "violet-desk", name: "Violet Topbar", blurb: "Top navigation bar, big centred hero, soft springy motion.",
    accent: "#6d28d9", accentSoft: "#ede9fe", ink: "#1e1830", paper: "#f6f5fa", surface: "#ffffff",
    radius: "16px", font: "Verdana,Geneva,system-ui,sans-serif", headingFont: "'Trebuchet MS',Verdana,sans-serif",
    layout: "topbar", landing: "centered", density: "comfortable", sidebarBg: "#ffffff", sidebarInk: "#2e1065",
    anim: "spring", decor: "blobs", layoutLabel: "Top bar · Centred landing" },
  { slug: "rose-shop", name: "Rose Shop", blurb: "Storefront shop-grid landing, rounded type, product-card feel.",
    accent: "#be123c", accentSoft: "#ffe4e6", ink: "#2b1016", paper: "#fdf4f6", surface: "#ffffff",
    radius: "20px", font: "ui-rounded,'SF Pro Rounded','Segoe UI',system-ui,sans-serif",
    headingFont: "ui-rounded,'SF Pro Rounded','Segoe UI',system-ui,sans-serif",
    layout: "shop", landing: "shop", density: "comfortable", sidebarBg: "#ffffff", sidebarInk: "#881337",
    anim: "pop", decor: "sparkles", layoutLabel: "Shop sidebar · Shop-grid landing" },
];
/** Removed theme slugs -> nearest of the four. Existing panels keep working. */
export const THEME_ALIASES: Record<string, string> = {
  signal: "violet-desk", brick: "ledger", "slate-shop": "ledger", mono: "ledger",
  "emerald-pro": "harbour", "royal-blue": "violet-desk", sunset: "rose-shop",
  "carbon-rail": "ledger",
};
export const resolveThemeSlug = (slug?: string | null) => {
  const key = String(slug ?? "").trim();
  if (THEMES.some((t) => t.slug === key)) return key;
  return THEME_ALIASES[key] ?? THEMES[0].slug;
};
export const themeBySlug = (slug?: string | null) =>
  THEMES.find((t) => t.slug === resolveThemeSlug(slug)) ?? THEMES[0];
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
