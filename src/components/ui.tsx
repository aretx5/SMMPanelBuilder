"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Layers, Moon, Sun, LogOut, Menu, X, Copy, Check, Wallet, ChevronDown, ChevronRight, ArrowLeft, MoreVertical, Eye, EyeOff, Plus, TicketPercent, Search, Gift, Tag, Percent, Sparkles, Megaphone, Star, Heart, Zap, Bell, LayoutGrid, Palette, Plug, Store, BookOpen, CircleHelp, Mail, LogIn, UserPlus, LayoutDashboard, Globe, ShieldCheck } from "lucide-react";
import type { Theme } from "@/lib/themes";
import { themeBySlug } from "@/lib/themes";
import { formatDisplayMoney, currencySymbol, displayToUsd } from "@/lib/money";
export { displayToUsd };

export type R = Record<string, any>;
export async function api(path: string, body?: R): Promise<R> {
  let res: Response;
  try {
    res = await fetch(path, { credentials: "same-origin", cache: "no-store",
      ...(body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}) });
  } catch {
    throw new Error("Connection lost or the server took too long. Check your internet and try again — nothing was submitted twice.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status}). Try again in a minute.`);
  return data;
}
export const action = (body: R) => api("/api/action", body);
export function useLoad<T = R>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const reload = useCallback(async () => {
    if (!path) return;
    try { setData(await api(path) as T); setError(""); }
    catch (e) { setError(e instanceof Error ? e.message : "Failed to load."); }
  }, [path]);
  useEffect(() => { void reload(); }, [reload]); // eslint-disable-line react-hooks/set-state-in-effect -- data fetch on mount
  return { data, error, reload, setData };
}
export function useMsg() {
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const ok = (text: string) => setMsg({ kind: "ok", text });
  const err = (e: unknown) => setMsg({ kind: "err", text: e instanceof Error ? e.message : String(e) });
  const node = msg ? <div className={`toast toast-${msg.kind}`} role="status" aria-live="polite">{msg.text}</div> : null;
  return { msg, ok, err, node, clear: () => setMsg(null) };
}
export const Spinner = () => <span className="pf-dot-spinner" aria-hidden><i /><i /><i /><i /><i /><i /><i /><i /></span>;
export const Processing = () => <span className="pf-processing" role="status" aria-live="polite"><Spinner /> Processing Request</span>;
export function BusyBtn({ busy, children, className = "btn btn-primary", type, onClick }: {
  busy: boolean; busyLabel?: string; children: React.ReactNode; className?: string; type?: "submit" | "button";
  onClick?: () => void | Promise<void>;
}) {
  // One processing style everywhere: centered circle-dots + "Processing
  // Request", only while an action is actually processing.
  return (<>
    <button type={type ?? (onClick ? "button" : undefined)} className={className} disabled={busy} aria-busy={busy} onClick={onClick}>{busy ? <Processing /> : children}</button>
    {busy && <span className="pf-processing-overlay" role="status" aria-live="polite" aria-label="Processing Request">
      <span className="pf-processing-card">
        <span className="pf-dot-loader" aria-hidden><i /><i /><i /><i /><i /><i /><i /><i /></span>
        <span>Processing Request</span>
      </span>
    </span>}
  </>);
}
/** Page / list loading: skeleton placeholders only, no loading text. */
export function SkeletonPage() {
  return (<div className="pf-skeleton-page" aria-hidden>
    <span className="skeleton pf-skel-title" />
    <span className="skeleton pf-skel-line" />
    <div className="pf-skel-grid">
      <span className="skeleton pf-skel-card" /><span className="skeleton pf-skel-card" />
      <span className="skeleton pf-skel-card" /><span className="skeleton pf-skel-card" />
    </div>
    <span className="skeleton pf-skel-row" /><span className="skeleton pf-skel-row" />
    <span className="skeleton pf-skel-row" /><span className="skeleton pf-skel-row" />
  </div>);
}

/** Proper payment-method logo: uploaded image, preset brand badge, or
 *  auto-detected from the method name/gateway. Presets store as logo_url
 *  "preset:<key>" so no external image host is needed. */
export const PAYMENT_LOGO_PRESETS: { key: string; label: string; gateway: string; bg: string; text: string; fg?: string }[] = [
  { key: "visa", label: "Visa", gateway: "manual", bg: "#1a1f71", text: "VISA" },
  { key: "mastercard", label: "Mastercard", gateway: "manual", bg: "#111111", text: "MC" },
  { key: "card", label: "Card", gateway: "stripe", bg: "#635bff", text: "CARD" },
  { key: "paypal", label: "PayPal", gateway: "paypal", bg: "#003087", text: "PayPal" },
  { key: "stripe", label: "Stripe", gateway: "stripe", bg: "#635bff", text: "stripe" },
  { key: "bank", label: "Bank transfer", gateway: "manual", bg: "#0f766e", text: "BANK" },
  { key: "btc", label: "Bitcoin", gateway: "crypto_gateway", bg: "#f7931a", text: "₿" },
  { key: "usdt", label: "USDT", gateway: "crypto_gateway", bg: "#26a17b", text: "₮" },
  { key: "crypto", label: "Crypto", gateway: "crypto_gateway", bg: "#334155", text: "CRYPTO" },
  { key: "wise", label: "Wise", gateway: "wise", bg: "#163300", text: "wise", fg: "#9fe870" },
  { key: "skrill", label: "Skrill", gateway: "skrill", bg: "#862165", text: "Skrill" },
  { key: "payeer", label: "Payeer", gateway: "payeer", bg: "#2f7fc4", text: "Payeer" },
  { key: "binance", label: "Binance Pay", gateway: "binance_pay", bg: "#1e2329", text: "BNB", fg: "#f0b90b" },
  { key: "cashapp", label: "Cash App", gateway: "cashapp", bg: "#00d632", text: "$" },
  { key: "razorpay", label: "Razorpay", gateway: "razorpay", bg: "#0c2451", text: "Razorpay" },
  { key: "easypaisa", label: "easypaisa", gateway: "easypaisa", bg: "#4fb848", text: "easypaisa" },
  { key: "jazzcash", label: "JazzCash", gateway: "jazzcash", bg: "#8a1538", text: "JazzCash" },
  { key: "payfast", label: "PayFast", gateway: "payfast", bg: "#0b3d5c", text: "PayFast" },
  { key: "cryptomus", label: "Cryptomus", gateway: "cryptomus", bg: "#1b1f2a", text: "Cryptomus" },
  { key: "nowpayments", label: "NOWPayments", gateway: "crypto_gateway", bg: "#1e293b", text: "NOWPayments" },
  { key: "moonpay", label: "MoonPay", gateway: "moonpay", bg: "#7d00ff", text: "MoonPay" },
  { key: "coingate", label: "CoinGate", gateway: "coingate", bg: "#16c784", text: "CoinGate" },
  { key: "cashfree", label: "Cashfree", gateway: "cashfree", bg: "#6c3ce9", text: "Cashfree" },
  { key: "flutterwave", label: "Flutterwave", gateway: "flutterwave", bg: "#fb9129", text: "Flutterwave" },
  { key: "paystack", label: "Paystack", gateway: "paystack", bg: "#00c3f7", text: "Paystack" },
  { key: "mercadopago", label: "Mercado Pago", gateway: "mercadopago", bg: "#00b1ea", text: "Mercado Pago" },
  { key: "phonepe", label: "PhonePe", gateway: "phonepe", bg: "#5f259f", text: "PhonePe" },
  { key: "paytm", label: "Paytm", gateway: "paytm", bg: "#00b9f1", text: "Paytm" },
  { key: "upi_gateway", label: "UPI Gateway", gateway: "upi_gateway", bg: "#097939", text: "UPI" },
  { key: "perfectmoney", label: "Perfect Money", gateway: "perfectmoney", bg: "#d32f2f", text: "Perfect Money" },
  { key: "square", label: "Square", gateway: "square", bg: "#000000", text: "Square" },
  { key: "paddle", label: "Paddle", gateway: "paddle", bg: "#000000", text: "Paddle", fg: "#f6f0c9" },
  { key: "mollie", label: "Mollie", gateway: "mollie", bg: "#000000", text: "mollie" },
  { key: "xendit", label: "Xendit", gateway: "xendit", bg: "#4573ff", text: "xendit" },
  { key: "midtrans", label: "Midtrans", gateway: "midtrans", bg: "#00aae7", text: "midtrans" },
  { key: "sslcommerz", label: "SSLCommerz", gateway: "sslcommerz", bg: "#2b6cb0", text: "SSLCommerz" },
  { key: "bkash", label: "bKash", gateway: "bkash", bg: "#e2136e", text: "bKash" },
  { key: "wallet", label: "Wallet / local", gateway: "manual", bg: "#475569", text: "PAY" },
];
export function paymentLogoPreset(name = "", gateway = "", logoUrl = "") {
  if (logoUrl.startsWith("preset:")) {
    const found = PAYMENT_LOGO_PRESETS.find((x) => x.key === logoUrl.slice(7));
    if (found) return found;
  }
  const n = `${name} ${gateway}`.toLowerCase();
  const byGateway = PAYMENT_LOGO_PRESETS.find((x) => x.gateway === gateway && !["manual", "custom"].includes(gateway));
  const match = byGateway || PAYMENT_LOGO_PRESETS.find((x) => n.includes(x.key) || n.includes(x.label.toLowerCase()))
    || (/bank|iban|wire|transfer/.test(n) ? PAYMENT_LOGO_PRESETS.find((x) => x.key === "bank") : undefined)
    || (/bitcoin|btc/.test(n) ? PAYMENT_LOGO_PRESETS.find((x) => x.key === "btc") : undefined)
    || (/usdt|tether/.test(n) ? PAYMENT_LOGO_PRESETS.find((x) => x.key === "usdt") : undefined)
    || (/crypto|nowpayments|coinbase/.test(n) ? PAYMENT_LOGO_PRESETS.find((x) => x.key === "crypto") : undefined);
  return match ?? PAYMENT_LOGO_PRESETS[PAYMENT_LOGO_PRESETS.length - 1];
}
/** Real brand logos fetched from official / brand CDN sources. Rendered on a
 *  white tile so dark wordmarks stay readable in dark mode; if an image
 *  fails to load, the coloured brand badge below is the fallback. */
export const GATEWAY_LOGO_URLS: Record<string, string> = {
  easypaisa: "/gateways/easypaisa.svg",
  jazzcash: "/gateways/jazzcash.svg",
  razorpay: "https://cdn.simpleicons.org/razorpay",
  paypal: "/gateways/paypal.svg",
  stripe: "/gateways/stripe.svg",
  crypto_gateway: "https://nowpayments.io/images/logo/logo.svg",
  nowpayments: "https://nowpayments.io/images/logo/logo.svg",
  cryptomus: "https://www.google.com/s2/favicons?domain=cryptomus.com&sz=128",
  payfast: "https://www.google.com/s2/favicons?domain=gopayfast.com&sz=128",
  binance_pay: "https://cdn.simpleicons.org/binance",
  binance: "https://cdn.simpleicons.org/binance",
  moonpay: "https://www.google.com/s2/favicons?domain=moonpay.com&sz=128",
  coingate: "https://www.google.com/s2/favicons?domain=coingate.com&sz=128",
  cashfree: "/gateways/cashfree.svg",
  flutterwave: "/gateways/flutterwave.svg",
  paystack: "https://cdn.simpleicons.org/paystack",
  mercadopago: "https://cdn.simpleicons.org/mercadopago",
  phonepe: "https://cdn.simpleicons.org/phonepe",
  paytm: "https://cdn.simpleicons.org/paytm",
  upi_gateway: "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6f/UPI_logo.svg/250px-UPI_logo.svg.png",
  skrill: "https://cdn.simpleicons.org/skrill",
  perfectmoney: "https://www.google.com/s2/favicons?domain=perfectmoney.is&sz=128",
  payeer: "https://www.google.com/s2/favicons?domain=payeer.com&sz=128",
  visa: "https://cdn.simpleicons.org/visa",
  mastercard: "https://cdn.simpleicons.org/mastercard",
  wise: "https://cdn.simpleicons.org/wise",
  btc: "https://cdn.simpleicons.org/bitcoin",
  usdt: "https://cdn.simpleicons.org/tether",
  square: "https://cdn.simpleicons.org/square",
  paddle: "https://www.google.com/s2/favicons?domain=paddle.com&sz=128",
  mollie: "https://www.google.com/s2/favicons?domain=mollie.com&sz=128",
  xendit: "https://www.google.com/s2/favicons?domain=xendit.co&sz=128",
  midtrans: "https://www.google.com/s2/favicons?domain=midtrans.com&sz=128",
  sslcommerz: "https://www.google.com/s2/favicons?domain=sslcommerz.com&sz=128",
  bkash: "/gateways/bkash.svg",
};
export function PaymentLogo({ name = "", gateway = "", logoUrl = "", size = 44 }: {
  name?: string; gateway?: string; logoUrl?: string; size?: number;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  if (logoUrl === "none")
    return <span className="pay-logo pay-logo-none" style={{ width: size, height: size }} aria-hidden>
      {(name || gateway || "P").trim().slice(0, 1).toUpperCase()}</span>;
  if (logoUrl && !logoUrl.startsWith("preset:"))
    return <img src={logoUrl} alt="" className="pay-logo" style={{ width: size, height: size }} />;
  const preset = paymentLogoPreset(name, gateway, logoUrl);
  const realLogo = GATEWAY_LOGO_URLS[gateway] || GATEWAY_LOGO_URLS[preset.key]
    || (logoUrl.startsWith("preset:") ? GATEWAY_LOGO_URLS[logoUrl.slice(7)] : "");
  if (realLogo && !imgFailed)
    return (<span className="pay-logo pay-logo-real" style={{ width: size, height: size }} aria-hidden>
      <img src={realLogo} alt="" loading="lazy" referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)} />
    </span>);
  if (preset.key === "mastercard") return (
    <span className="pay-logo pay-logo-badge" style={{ width: size, height: size, background: preset.bg }} aria-hidden>
      <svg viewBox="0 0 48 30" width={size * 0.8}><circle cx="19" cy="15" r="10" fill="#eb001b" /><circle cx="29" cy="15" r="10" fill="#f79e1b" fillOpacity="0.85" /></svg>
    </span>);
  return (
    <span className="pay-logo pay-logo-badge" aria-hidden
      style={{ width: size, height: size, background: preset.bg, color: preset.fg || "#fff",
        fontSize: preset.text.length > 8 ? size * 0.17 : preset.text.length > 4 ? size * 0.21 : size * 0.32 }}>
      {preset.text}
    </span>);
}

export function ThemeToggle() {
  const [dark, setDark] = useState(() => typeof document !== "undefined" && document.documentElement.dataset.theme === "dark");
  return (
    <button className="btn btn-sm" aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      onClick={() => { const next = dark ? "light" : "dark"; document.documentElement.dataset.theme = next; localStorage.setItem("pf-theme", next); setDark(!dark); }}>
      {dark ? <Sun size={17} aria-hidden /> : <Moon size={17} aria-hidden />}
    </button>
  );
}
export function Logo({ name = "PanelForge", href = "/", mark, logoUrl }: { name?: string; href?: string; mark?: string; logoUrl?: string }) {
  return <Link className="logo" href={href}><span className="logo-mark" aria-hidden>{logoUrl ? <img src={logoUrl} alt="" /> : mark ? mark.slice(0, 1).toUpperCase() : <Layers size={21} />}</span><span className="logo-text">{name}</span></Link>;
}
const NAV_COLORS = ["#4f46e5","#0891b2","#db2777","#ea580c","#16a34a","#7c3aed","#ca8a04","#dc2626","#0d9488","#2563eb","#c026d3","#65a30d"];
export const navColor = (i: number) => NAV_COLORS[i % NAV_COLORS.length];
/** Brand social badge (inline SVG, brand colour). Custom uploaded icon wins. */
export function SocialBadge({ name = "", iconUrl, size }: { name?: string; iconUrl?: string; size?: number }) {
  const n = name.toLowerCase();
  const brand = /google analytics|tag manager/.test(n) ? ["#e8710a", "M4 20V10h3.4v10H4Zm6.3 0V4h3.4v16h-3.4Zm6.3 0v-7h3.4v7h-3.4Z"]
    : /slack/.test(n) ? ["#611f69", "M9.2 2a2.2 2.2 0 0 0-2.2 2.2v3.1h4.4V4.2A2.2 2.2 0 0 0 9.2 2ZM7 11.4H3.9a2.2 2.2 0 1 0 0 4.4H7v-4.4Zm4.4 4.4v3.1a2.2 2.2 0 1 0 4.4 0v-3.1h-4.4Zm4.4-4.4h3.1a2.2 2.2 0 1 0 0-4.4h-3.1v4.4ZM9.2 7.3H7v4.1h4.4V9.2a1.9 1.9 0 0 0-2.2-1.9Zm7.8 4.1h-2.2v4.4h2.2a1.9 1.9 0 0 0 0-4.4Zm-4.4 4.4v2.2h4.4v-4.4h-2.2a1.9 1.9 0 0 0-2.2 2.2ZM7 7.3H4.8A1.9 1.9 0 1 0 7 11.4V7.3Z"]
    : /cloudflare/.test(n) ? ["#f38020", "M6.5 18.5a4.5 4.5 0 0 1-.4-9A6 6 0 0 1 17.8 8a4.8 4.8 0 0 1 1.7 9.4l-1 .1H7.2a4.4 4.4 0 0 1-.7 1Z"]
    : /email|mail/.test(n) ? ["#2563eb", "M3 5h18a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm9 7.2L4.2 7h15.6L12 12.2Z"]
    : /webhook|live chat|custom code/.test(n) ? ["#0d9488", "M8.5 6 3 12l5.5 6M15.5 6 21 12l-5.5 6"]
    : /youtube|yt\b/.test(n) ? ["#ff0000", "M23 12s0-3.85-.5-5.7a2.9 2.9 0 0 0-2-2C18.7 3.75 12 3.75 12 3.75s-6.7 0-8.5.55a2.9 2.9 0 0 0-2 2C1 8.15 1 12 1 12s0 3.85.5 5.7a2.9 2.9 0 0 0 2 2c1.8.55 8.5.55 8.5.55s6.7 0 8.5-.55a2.9 2.9 0 0 0 2-2c.5-1.85.5-5.7.5-5.7ZM9.75 15.5v-7L15.5 12l-5.75 3.5Z"]
    : /instagram|insta/.test(n) ? ["#e1306c", "M12 2.2c3.2 0 3.6 0 4.9.07 3.25.15 4.77 1.7 4.92 4.92.06 1.27.07 1.65.07 4.81s0 3.54-.07 4.81c-.15 3.23-1.66 4.77-4.92 4.92-1.3.06-1.7.07-4.9.07s-3.6 0-4.86-.07c-3.26-.15-4.77-1.7-4.92-4.92C2.2 15.54 2.2 15.16 2.2 12s0-3.54.07-4.81C2.42 3.97 3.94 2.42 7.2 2.27 8.46 2.2 8.8 2.2 12 2.2Zm0 3.6a6.2 6.2 0 1 0 0 12.4 6.2 6.2 0 0 0 0-12.4Zm0 10.22a4.02 4.02 0 1 1 0-8.04 4.02 4.02 0 0 1 0 8.04Zm6.4-11.85a1.45 1.45 0 1 0 0 2.9 1.45 1.45 0 0 0 0-2.9Z"]
    : /tiktok/.test(n) ? ["#111111", "M19.6 6.7a5.1 5.1 0 0 1-3.5-4.2V2h-3.4v13.7a2.9 2.9 0 1 1-2-2.75V9.4a6.3 6.3 0 1 0 5.4 6.3V8.6a8.3 8.3 0 0 0 4.6 1.4V6.6c-.4 0-.75.03-1.1.1Z"]
    : /facebook|fb\b/.test(n) ? ["#1877f2", "M22 12a10 10 0 1 0-11.6 9.9v-7H7.9V12h2.5V9.8c0-2.5 1.5-3.9 3.8-3.9 1.1 0 2.2.2 2.2.2v2.5h-1.3c-1.2 0-1.6.8-1.6 1.6V12h2.8l-.45 2.9h-2.35v7A10 10 0 0 0 22 12Z"]
    : /telegram/.test(n) ? ["#229ed9", "M21.9 4.4 19 19.1c-.2 1-.8 1.2-1.7.75l-4.6-3.4-2.2 2.15c-.25.25-.46.46-.94.46l.34-4.85 8.83-7.98c.38-.34-.08-.53-.6-.19L7.2 12.9 2.5 11.44c-1.02-.32-1.04-1.02.21-1.5l18.35-7.08c.85-.32 1.6.2 1.32 1.54Z"]
    : /whatsapp/.test(n) ? ["#25d366", "M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.2 14.2c-.2.6-1.3 1.2-1.8 1.25-.46.05-1.04.2-3.5-.74-2.95-1.16-4.83-4.18-4.98-4.37-.15-.2-1.19-1.58-1.19-3.02s.76-2.15 1.03-2.44c.27-.3.6-.37.8-.37h.57c.18 0 .43-.07.67.5l.92 2.24c.08.17.14.37.02.6l-.41.6-.44.48c-.15.15-.3.31-.13.61.17.3.76 1.25 1.63 2.02 1.12 1 2.07 1.32 2.36 1.47.3.15.47.13.64-.08l1-1.17c.2-.27.4-.22.68-.13l2.1 1c.28.14.47.2.54.32.07.11.07.66-.14 1.26Z"]
    : /twitter|\bx\b/.test(n) ? ["#000000", "M18.9 2H22l-6.8 7.8L23.2 22h-6.3l-4.9-6.4L6.4 22H3.3l7.3-8.3L2.8 2h6.4l4.4 5.9L18.9 2Zm-1.1 18h1.7L7.1 3.9H5.3L17.8 20Z"]
    : /spotify/.test(n) ? ["#1db954", "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm4.6 14.4a.75.75 0 0 1-1 .25c-2.9-1.77-6.5-2.17-10.8-1.19a.75.75 0 1 1-.34-1.46c4.7-1.07 8.7-.6 11.9 1.35.34.21.44.7.24 1.05Zm1.35-3a.94.94 0 0 1-1.29.31c-3.3-2.03-8.34-2.62-12.25-1.44a.94.94 0 0 1-.54-1.8c4.47-1.36 10.02-.7 13.77 1.64.4.25.52.86.31 1.29Zm.11-3.12C14.1 7.95 7.6 7.7 3.9 8.83a1.12 1.12 0 1 1-.66-2.15c4.24-1.29 11.36-1.02 15.9 1.68a1.12 1.12 0 0 1-1.08 1.92Z"]
    : /discord/.test(n) ? ["#5865f2", "M20.3 4.4A19.8 19.8 0 0 0 15.4 3l-.24.48a18 18 0 0 1 4.1 2.05 15.6 15.6 0 0 0-14.5 0A18 18 0 0 1 8.85 3.48L8.6 3a19.7 19.7 0 0 0-4.9 1.5C.6 9.2-.24 13.8.1 18.3a19.9 19.9 0 0 0 6 3.03l.49-.8a12.9 12.9 0 0 1-1.95-.93l.47-.37a14.2 14.2 0 0 0 12.1 0l.47.37c-.62.36-1.27.67-1.95.93l.48.8a19.8 19.8 0 0 0 6-3.03c.4-5.2-.7-9.7-3.2-13.9ZM8.7 15.3c-1.17 0-2.13-1.07-2.13-2.4s.94-2.4 2.13-2.4c1.2 0 2.16 1.08 2.13 2.4 0 1.33-.94 2.4-2.13 2.4Zm6.6 0c-1.17 0-2.13-1.07-2.13-2.4s.94-2.4 2.13-2.4c1.2 0 2.16 1.08 2.13 2.4 0 1.33-.94 2.4-2.13 2.4Z"]
    : /twitch/.test(n) ? ["#9146ff", "M4.3 1 1.5 5.7v16h5.6V25h3.4l2.8-3.3h4.4L23 16.4V1H4.3Zm16.9 14-3 3.6h-6.1l-2.8 3.3v-3.3H4.3V3.4h16.9V15ZM17.3 7.6v5.6h-2.5V7.6h2.5Zm-6.3 0v5.6H8.5V7.6H11Z"]
    : /snapchat/.test(n) ? ["#eab308", "M12 2c3 0 5.4 2.3 5.4 5.6 0 .8-.06 1.7-.1 2.5.4.2 1 .2 1.5-.1.5-.3 1.2.2 1 .8-.1.5-.9 1-1.5 1.4-.3.2-.5.6-.3 1 .5 1 1.6 1.9 2.8 2.2.5.1.6.8.2 1.1-.7.5-1.8.7-2.8.7-.3.6-.7 1-1.4 1-.9 0-1.3-.5-2.2-.5s-1.3.5-2.2.5c-.7 0-1.1-.4-1.4-1-1 0-2.1-.2-2.8-.7-.4-.3-.3-1 .2-1.1 1.2-.3 2.3-1.2 2.8-2.2.2-.4 0-.8-.3-1-.6-.4-1.4-.9-1.5-1.4-.2-.6.5-1.1 1-.8.5.3 1.1.3 1.5.1C6.66 9.3 6.6 8.4 6.6 7.6 6.6 4.3 9 2 12 2Z"]
    : /linkedin/.test(n) ? ["#0a66c2", "M20.45 20.45h-3.55v-5.57c0-1.33-.03-3.04-1.85-3.04-1.86 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.47-.9 1.63-1.85 3.36-1.85 3.6 0 4.27 2.37 4.27 5.45v6.29ZM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12ZM7.12 20.45H3.56V9h3.56v11.45Z"]
    : /pinterest/.test(n) ? ["#e60023", "M12 2a10 10 0 0 0-3.64 19.32c-.05-.82-.1-2.07.02-2.97l1.17-4.96s-.3-.6-.3-1.48c0-1.39.8-2.42 1.81-2.42.85 0 1.27.64 1.27 1.41 0 .86-.55 2.14-.83 3.33-.24 1 .5 1.81 1.48 1.81 1.78 0 3.15-1.88 3.15-4.59 0-2.4-1.72-4.08-4.19-4.08a4.34 4.34 0 0 0-4.52 4.35c0 .86.33 1.79.75 2.29a.3.3 0 0 1 .07.29l-.28 1.13c-.04.18-.15.22-.34.13-1.25-.58-2.03-2.4-2.03-3.87 0-3.15 2.29-6.04 6.6-6.04 3.46 0 6.16 2.47 6.16 5.77 0 3.45-2.17 6.22-5.19 6.22-1.01 0-1.97-.53-2.3-1.15l-.62 2.38c-.23.87-.84 1.96-1.25 2.62A10 10 0 1 0 12 2Z"]
    : ["#4f46e5", "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm7 6h-3a15.6 15.6 0 0 0-1.4-3.6A8 8 0 0 1 19 8ZM12 4a14 14 0 0 1 1.9 4h-3.8A14 14 0 0 1 12 4ZM4.3 14a8.2 8.2 0 0 1 0-4h3.3a16.5 16.5 0 0 0 0 4H4.3Zm.7 2h3a15.6 15.6 0 0 0 1.4 3.6A8 8 0 0 1 5 16Zm3-8H5a8 8 0 0 1 4.4-3.6A15.6 15.6 0 0 0 8 8Zm4 12a14 14 0 0 1-1.9-4h3.8A14 14 0 0 1 12 20Zm2.3-6H9.7a14.5 14.5 0 0 1 0-4h4.6a14.5 14.5 0 0 1 0 4Zm.3 5.6A15.6 15.6 0 0 0 16 16h3a8 8 0 0 1-4.4 3.6ZM16.4 14a16.5 16.5 0 0 0 0-4h3.3a8.2 8.2 0 0 1 0 4h-3.3Z"];
  return <span className="social-badge" style={{ background: brand[0], ...(size ? { width: size, height: size } : {}) }} aria-hidden>
    {iconUrl ? <img src={iconUrl} alt="" /> : <svg viewBox="0 0 24 24" fill="currentColor"><path d={brand[1]} /></svg>}
  </span>;
}

/** Upload an image (logo/icon) — stored via API (Neon media table now,
    object-storage bucket when its env vars are configured). */
export function ImageUpload({ slug, value, onChange, label = "Upload image", kind = "image" }: {
  slug: string; value?: string; onChange: (url: string) => void; label?: string; kind?: string;
}) {
  const [busy, setBusy] = useState(false); const [errText, setErrText] = useState("");
  return <div className="row">
    {value ? <img src={value} alt="" className="pay-logo" /> : null}
    <label className="btn btn-sm" style={{ cursor: "pointer" }}>{busy ? <Processing /> : label}
      <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif" hidden onChange={async (e) => {
        const file = e.target.files?.[0]; if (!file) return;
        if (file.size > 512 * 1024) { setErrText("Image must be under 512 KB."); return; }
        setBusy(true); setErrText("");
        try {
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = reject; r.readAsDataURL(file);
          });
          const res = await action({ action: "a.media-upload", slug, dataUrl, kind, name: file.name });
          onChange(res.url);
        } catch (ex) { setErrText(ex instanceof Error ? ex.message : "Upload failed."); }
        setBusy(false);
      }} /></label>
    {value && <button type="button" className="btn btn-sm" onClick={() => onChange("")}>Remove</button>}
    {errText && <span className="small" style={{ color: "var(--red)" }}>{errText}</span>}
  </div>;
}
export function Header() {
  const { data } = useLoad("/api/me");
  const [open, setOpen] = useState(false);
  const pathname = usePathname() || "/";
  const user = data?.user;
  const links: [string, string][] = [["Features", "/features"], ["Themes", "/themes"], ["Providers", "/providers"], ["Pricing", "/pricing"], ["Demo panel", "/panel/demo"], ["Docs", "/docs"], ["FAQ", "/faq"]];
  const groups: { title: string; items: { label: string; href: string; icon: React.ReactNode; hint: string }[] }[] = [
    { title: "Explore", items: [
      { label: "Features", href: "/features", icon: <LayoutGrid size={19} aria-hidden />, hint: "Everything your panel can do" },
      { label: "Themes", href: "/themes", icon: <Palette size={19} aria-hidden />, hint: "Layout themes, light + dark" },
      { label: "Providers", href: "/providers", icon: <Plug size={19} aria-hidden />, hint: "Connect a direct provider" },
      { label: "Demo panel", href: "/panel/demo", icon: <Store size={19} aria-hidden />, hint: "See a live panel" },
    ] },
    { title: "Pricing & help", items: [
      { label: "Pricing", href: "/pricing", icon: <Wallet size={19} aria-hidden />, hint: "Free forever · Premium $0.99" },
      { label: "Docs", href: "/docs", icon: <BookOpen size={19} aria-hidden />, hint: "Launch checklist & API" },
      { label: "FAQ", href: "/faq", icon: <CircleHelp size={19} aria-hidden />, hint: "Questions, answered plainly" },
      { label: "Contact", href: "/contact", icon: <Mail size={19} aria-hidden />, hint: "Talk to a human" },
    ] },
    { title: "Account", items: user ? [
      { label: "My panels", href: user.role === "owner" ? "/owner" : "/dashboard", icon: <LayoutDashboard size={19} aria-hidden />, hint: "Your panels & billing" },
      { label: "New panel", href: "/create-panel", icon: <Plus size={19} aria-hidden />, hint: "Free plan: 5 panels per email" },
    ] : [
      { label: "Log in", href: "/login", icon: <LogIn size={19} aria-hidden />, hint: "Panel owners log in here" },
      { label: "Create your panel", href: "/signup", icon: <UserPlus size={19} aria-hidden />, hint: "Free forever, live in minutes" },
    ] },
  ];
  const isActive = (href: string) => pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));
  return (
    <header className="header">
      <div className="wrap-wide header-in">
        <Logo />
        <nav className="nav-links" aria-label="Main">{links.map(([label, href]) => (
          <Link key={href} href={href} className={isActive(href) ? "nav-on" : undefined}
            aria-current={isActive(href) ? "page" : undefined}>{label}</Link>))}</nav>
        <div style={{ marginInlineStart: "auto" }} className="header-actions">
          <ThemeToggle />
          {user ? <>
            <Link className="btn btn-sm header-hide-sm" href={user.role === "owner" ? "/owner" : "/dashboard"}>My panels</Link>
            <button className="btn btn-sm header-hide-sm" onClick={async () => { await api("/api/auth/logout", {}); location.href = "/"; }}><LogOut size={16} aria-hidden /> Log out</button>
          </> : <>
            <Link className="btn btn-sm header-hide-sm" href="/login">Log in</Link>
            <Link className="btn btn-sm btn-primary header-hide-sm" href="/signup">Create your panel</Link>
          </>}
          <button className="btn btn-sm pf-menu-btn" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open}
            onClick={() => setOpen(!open)}>{open ? <X size={17} /> : <Menu size={17} />}</button>
        </div>
      </div>
      {open && <>
        <div className="pf-drawer-back" onClick={() => setOpen(false)} aria-hidden />
        <aside className="pf-drawer" aria-label="Menu">
          <div className="pf-drawer-head">
            <Logo />
            <button className="btn btn-sm" aria-label="Close menu" onClick={() => setOpen(false)}><X size={16} aria-hidden /></button>
          </div>
          <nav className="pf-drawer-nav" aria-label="Mobile">
            {groups.map((g) => (
              <div key={g.title} className="pf-drawer-group">
                <span className="pf-drawer-group-title">{g.title}</span>
                {g.items.map((item, i) => (
                  <Link key={item.href} href={item.href} onClick={() => setOpen(false)}
                    className={`pf-drawer-link${isActive(item.href) ? " on" : ""}`}
                    aria-current={isActive(item.href) ? "page" : undefined}>
                    <span className="pf-drawer-ic" style={{ background: navColor(i + g.title.length) }}>{item.icon}</span>
                    <span className="pf-drawer-text"><strong>{item.label}</strong><small>{item.hint}</small></span>
                    <ChevronRight size={17} aria-hidden className="pf-drawer-chev" />
                  </Link>
                ))}
              </div>
            ))}
          </nav>
          <div className="pf-drawer-foot">
            {user
              ? <button className="btn pf-drawer-cta" onClick={async () => { await api("/api/auth/logout", {}); location.href = "/"; }}>
                  <LogOut size={16} aria-hidden /> Log out</button>
              : <Link className="btn btn-primary pf-drawer-cta" href="/signup" onClick={() => setOpen(false)}>
                  Create your panel — free <ChevronRight size={16} aria-hidden /></Link>}
            <p className="small muted" style={{ margin: "10px 0 0", textAlign: "center" }}>
              Free forever · No commission · Custom domain included</p>
          </div>
        </aside>
      </>}
    </header>
  );
}
export function Footer() {
  const col = (title: string, items: [string, string][]) => (
    <nav className="pf-foot-col" aria-label={title}>
      <strong className="pf-foot-title">{title}</strong>
      {items.map(([label, href]) => <Link key={href + label} href={href}>{label}</Link>)}
    </nav>
  );
  return (
    <footer className="footer pf-footer">
      <div className="wrap-wide pf-foot-grid">
        <div className="pf-foot-brand">
          <Logo />
          <p className="muted small">Create your own branded SMM panel without coding — services, payments, wallet and support built in. We run the software, you keep the money.</p>
          <div className="pf-foot-chips">
            <span className="chip chip-ok"><Check size={13} aria-hidden /> Free forever</span>
            <span className="chip"><Wallet size={13} aria-hidden /> No commission</span>
            <span className="chip"><Globe size={13} aria-hidden /> Custom domain included</span>
            <span className="chip"><ShieldCheck size={13} aria-hidden /> Premium $0.99/30 days</span>
          </div>
        </div>
        {col("Product", [["Features", "/features"], ["Themes", "/themes"], ["Providers", "/providers"],
          ["Pricing", "/pricing"], ["Live demo panel", "/panel/demo"]])}
        {col("Panel owners", [["Create your panel", "/signup"], ["Log in", "/login"],
          ["My panels", "/dashboard"], ["New panel", "/create-panel"], ["API docs", "/docs"]])}
        {col("Help", [["FAQ", "/faq"], ["Contact", "/contact"], ["Terms", "/legal/terms"],
          ["Privacy", "/legal/privacy"], ["Refunds", "/legal/refund"]])}
      </div>
      <div className="wrap-wide pf-foot-bottom">
        <span>© 2026 PanelForge. Original software, built for panel owners everywhere.</span>
        <span className="pf-foot-bottom-links">
          <Link href="/pricing">Free vs Premium</Link>
          <Link href="/faq">FAQ</Link>
          <Link href="/contact">Support</Link>
        </span>
      </div>
    </footer>
  );
}
export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}
export function StatusChip({ status }: { status: string }) {
  const kind = ["completed", "approved", "active", "verified", "answered"].includes(status) ? "chip-ok"
    : ["canceled", "cancelled", "rejected", "suspended", "failed"].includes(status) ? "chip-bad"
    : ["pending", "processing", "in_progress", "needs_review", "open", "partial", "paused"].includes(status) ? "chip-warn" : "";
  return <span className={`chip ${kind}`}>{String(status).replace(/_/g, " ")}</span>;
}
export function Empty({ title, body }: { title: string; body?: string }) {
  return <div className="empty"><strong style={{ color: "var(--ink)" }}>{title}</strong>{body && <p style={{ margin: "6px 0 0" }}>{body}</p>}</div>;
}
export function Loading(_props: { label?: string } = {}) {
  return <SkeletonPage />;
}
/** Short human ID for display: provider numeric id if present, else first 8 chars.
    Never show raw long hash IDs to users (full id stays in title/copy where needed). */
export const shortId = (id: unknown, providerId?: unknown) =>
  providerId ? `#${providerId}` : `#${String(id ?? "").slice(0, 8)}`;
/* Display currency: wallet accounting is always USD, but every money()
   call inside a DisplayCurrencyProvider renders in the selected currency
   (PKR/INR/…) at the live rate — $ only when USD is selected. Outside a
   provider (platform owner, marketing plans) amounts are true USD. */
type DisplayCurrency = { currency: string; rate: number; ready: boolean };
const activeDisplay: DisplayCurrency = { currency: "USD", rate: 1, ready: true };
const DisplayCurrencyCtx = createContext<DisplayCurrency>(activeDisplay);
export function DisplayCurrencyProvider({ currency, children }: { currency?: string; children: React.ReactNode }) {
  const code = String(currency || "USD").trim().toUpperCase() || "USD";
  const rates = useLoad(code === "USD" ? null : "/api/rates");
  const rate = code === "USD" ? 1 : Number(rates.data?.rates?.[code] ?? 0);
  const ready = code === "USD" || rate > 0;
  // Set before children render so plain money() calls convert; until the
  // live rate arrives we keep honest USD rather than a wrong PKR number.
  /* eslint-disable react-hooks/immutability -- module-level display
     currency is the deliberate bridge so plain money() calls convert */
  activeDisplay.currency = ready ? code : "USD";
  activeDisplay.rate = ready ? rate : 1;
  activeDisplay.ready = ready;
  /* eslint-enable react-hooks/immutability */
  useEffect(() => () => { activeDisplay.currency = "USD"; activeDisplay.rate = 1; activeDisplay.ready = true; }, []);
  return <DisplayCurrencyCtx.Provider value={{ currency: code, rate, ready }}>{children}</DisplayCurrencyCtx.Provider>;
}
export function useDisplayCurrency() {
  const d = useContext(DisplayCurrencyCtx);
  return { ...d, symbol: currencySymbol(d.currency),
    fmt: (v: unknown) => formatDisplayMoney(v as number, d.ready ? d.currency : "USD", d.rate),
    toUsd: (amount: number) => displayToUsd(amount, d.ready ? d.currency : "USD", d.rate),
    convertedNote: d.currency !== "USD" && d.ready
      ? `Shown in ${d.currency}, converted from the USD wallet at the live rate (1 USD ≈ ${currencySymbol(d.currency)} ${d.rate.toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}).`
      : "" };
}
export const money = (v: unknown) =>
  formatDisplayMoney(v as number, activeDisplay.currency, activeDisplay.rate);
export const dateStr = (v: unknown) => v ? new Date(String(v)).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "—";
export function CopyBtn({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return <button type="button" className="btn btn-sm" onClick={async () => {
    try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1600); } catch { /* clipboard unavailable */ }
  }}>{done ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />} {done ? "Copied" : label}</button>;
}
/** CSS variables for a tenant theme (layout + colour + type). Accent can be overridden by owner. */
export function themeStyle(tenant: R): React.CSSProperties {
  const t = themeBySlug(tenant?.theme);
  return {
    "--accent": tenant?.accent || t.accent,
    "--accent-soft": t.accentSoft,
    "--radius": t.radius,
    "--heading-font": t.headingFont,
    "--body-font": t.font,
    "--sidebar-bg": t.sidebarBg,
    "--sidebar-ink": t.sidebarInk,
  } as React.CSSProperties;
}
export function ThemePreview({ theme, name = "Your Panel", dark = false, compact = false, accent }: { theme: Theme; name?: string; dark?: boolean; compact?: boolean; accent?: string }) {
  const acc = accent || theme.accent;
  const paper = dark ? "#141b16" : theme.paper;
  const ink = dark ? "#e9efe9" : theme.ink;
  const surface = dark ? "#1b251e" : theme.surface;
  const links = theme.layout === "rail" ? ["◈", "▦", "☰", "◎"] : ["Dashboard", "New order", "Orders", "Add funds"];
  return (
    <div className="theme-preview" data-layout={theme.layout} style={{ background: paper, color: ink, fontFamily: theme.font, minHeight: compact ? 140 : 170 }} aria-hidden>
      <div className="tp-side" style={{ background: theme.sidebarBg, color: theme.sidebarInk }}>
        <strong style={{ fontSize: ".72rem", padding: "2px 7px", whiteSpace: "nowrap", overflow: "hidden" }}>{theme.layout === "rail" ? name.slice(0, 1) : name}</strong>
        {links.map((l, i) => (
          <span key={l} className="tp-link" style={i === 1
            ? { background: acc, color: "#fff", borderRadius: theme.radius }
            : { color: theme.sidebarInk, opacity: .8 }}>{l}</span>
        ))}
      </div>
      <div className="tp-main">
        <div className="spread">
          <strong style={{ fontFamily: theme.headingFont, fontSize: "1rem" }}>{name}</strong>
          <span className="chip" style={{ background: theme.accentSoft, color: acc, borderColor: "transparent", fontSize: ".7rem" }}>$24.50</span>
        </div>
        <div className="grid grid-3" style={{ gap: 8 }}>
          {[["Balance", "$24.50"], ["Orders", "48"], ["Spent", "$131"]].map(([k, v]) => (
            <div key={k} className="mini-card" style={{ background: surface, borderRadius: theme.radius, color: ink }}>
              <div style={{ fontSize: ".65rem", opacity: .65 }}>{k}</div><strong style={{ fontSize: ".92rem" }}>{v}</strong>
            </div>
          ))}
        </div>
        <span className="btn btn-sm" style={{ background: acc, color: "#fff", borderColor: "transparent", borderRadius: theme.radius, justifySelf: "start", minHeight: 34 }}>New order</span>
        <div style={{ fontSize: ".72rem", opacity: .7 }}>Landing: {theme.landing} · Layout: {theme.layout} · {theme.density}</div>
      </div>
    </div>
  );
}
export type NavItem = { key: string; label: string; icon: React.ReactNode; group?: string; badge?: number; bottom?: boolean };
export function Shell({ title, subtitle, nav, tab, setTab, children, headerRight, subHeader, tenant, balance, logoutSlug, onBalancePlus }: {
  title: string; subtitle?: string; nav: NavItem[]; tab: string; setTab: (k: string) => void;
  children: React.ReactNode; headerRight?: React.ReactNode; subHeader?: React.ReactNode; tenant?: R; balance?: string; logoutSlug?: string;
  onBalancePlus?: () => void;
}) {
  // Sidebar stays closed by default on PC and phone; the 3-line button toggles it.
  const [drawer, setDrawer] = useState(false);
  const [sideOpen, setSideOpen] = useState(false);
  const toggleMenu = () => {
    if (typeof window !== "undefined" && window.matchMedia("(min-width: 960px)").matches) setSideOpen(!sideOpen);
    else setDrawer(!drawer);
  };
  const theme = themeBySlug(tenant?.theme);
  const flagged = nav.filter((n) => n.bottom);
  const bottom = (flagged.length ? flagged : nav).slice(0, 5);
  const go = (k: string) => { setTab(k); setDrawer(false); window.scrollTo({ top: 0 }); };
  const navList = (
    <>
      {nav.map((n, i) => {
        const prevGroup = [...nav.slice(0, i)].reverse().find((x) => x.group)?.group;
        const head = n.group && n.group !== prevGroup ? n.group : null;
        return (
          <span key={n.key} style={{ display: "contents" }}>
            {head && <span className="side-head">{head}</span>}
            <button className={`side-link ${tab === n.key ? "active" : ""}`} onClick={() => go(n.key)} aria-current={tab === n.key ? "page" : undefined}>
              <span className="side-ic" style={{ background: navColor(i) }}>{n.icon}</span><span className="side-label">{n.label}</span>{Boolean(n.badge) && <span className="chip chip-warn" style={{ marginInlineStart: "auto" }}>{n.badge}</span>}
            </button>
          </span>
        );
      })}
    </>
  );
  const foot = (
    <div style={{ marginTop: "auto", paddingTop: 18 }} className="row">
      <button className="btn btn-sm" onClick={async () => { await api("/api/auth/logout", logoutSlug ? { slug: logoutSlug } : {}); location.href = logoutSlug ? `/panel/${logoutSlug}` : "/"; }}>
        <LogOut size={16} aria-hidden /> <span className="side-foot-text">Log out</span>
      </button>
    </div>
  );
  return (
    <div className={`shell density-${theme.density}${sideOpen ? " side-open" : ""}`} data-layout={theme.layout} style={tenant ? themeStyle(tenant) : undefined}>
      <aside className="sidebar">
        <Logo name={tenant?.logo_text || tenant?.name || "PanelForge"} href={tenant ? `/panel/${tenant.slug}` : "/"} mark={tenant?.name} logoUrl={tenant?.logo_url} />
        <div style={{ height: 16 }} />
        {navList}
        {foot}
      </aside>
      <main className="main">
        <div className="topbar">
          <div className="topbar-in">
            <button className="btn btn-sm menu-btn" aria-label={sideOpen || drawer ? "Close menu" : "Open menu"}
              aria-expanded={sideOpen || drawer} onClick={toggleMenu}><Menu size={17} aria-hidden /></button>
            <div className="topbar-title">
              <h1>{title}</h1>
              {subtitle && <p className="muted small subtitle-hide">{subtitle}</p>}
            </div>
            <div className="header-actions">
              {balance !== undefined && <span className="balance-pill"><Wallet size={16} aria-hidden /> {balance}
                {onBalancePlus && <button type="button" className="balance-plus" aria-label="Redeem code or add funds" onClick={onBalancePlus}><Plus size={15} aria-hidden /></button>}
              </span>}
              {headerRight}<ThemeToggle />
            </div>
          </div>
          {subHeader && <div className="topbar-sub"><div className="topbar-sub-in">{subHeader}</div></div>}
        </div>
        <div className="main-inner">
          {children}
        </div>
      </main>
      {drawer && <>
        <div className="drawer-back" onClick={() => setDrawer(false)} aria-hidden />
        <aside className="drawer" aria-label="Menu">
          <div className="spread">
            <Logo name={tenant?.logo_text || tenant?.name || "PanelForge"} href={tenant ? `/panel/${tenant.slug}` : "/"} mark={tenant?.name} logoUrl={tenant?.logo_url} />
            <button className="btn btn-sm" aria-label="Close menu" onClick={() => setDrawer(false)}><X size={16} aria-hidden /></button>
          </div>
          <div style={{ height: 14 }} />
          {navList}
          {foot}
        </aside>
      </>}
      <nav className="bottomnav" aria-label="Main">
        {bottom.map((n) => <button key={n.key} className={tab === n.key ? "active" : ""} aria-current={tab === n.key ? "page" : undefined} onClick={() => go(n.key)}>
          <span className="bn-ic">{n.icon}</span><span>{n.label}</span>
          {Boolean(n.badge) && <span className="bn-badge" aria-label={`${n.badge} pending`}>{n.badge}</span>}
        </button>)}
      </nav>
      <PopupHost />
    </div>
  );
}
/** 3-dot (⋮) row action menu: compact rows, actions in a popup. */
export function ActionMenu({ label = "Actions", children }: { label?: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDoc); document.removeEventListener("keydown", onKey); };
  }, [open ]);
  return <span className="action-menu" ref={ref}>
    <button type="button" className="btn btn-sm action-menu-btn" aria-label={label} aria-haspopup="menu"
      aria-expanded={open} onClick={() => setOpen(!open)}><MoreVertical size={18} aria-hidden /></button>
    {open && <span className="action-menu-pop" role="menu" onClick={() => setOpen(false)}>{children}</span>}
  </span>;
}
/** Belt-and-braces client strip. The server already sanitises pop-up HTML
 *  (sanitizePopupHtml in core.ts); this only guards legacy/cached payloads. */
function cleanPopupBody(raw: unknown): string {
  return String(raw ?? "")
    .replace(/<(script|style|iframe|object|embed)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<(script|style|iframe|object|embed)\b[^>]*\/?>/gi, "")
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src)\s*=\s*(["'])\s*(?:javascript|vbscript|data:text\/html)[^"']*\2/gi, "$1=\"#\"");
}
const POPUP_ICONS: Record<string, React.ReactNode> = {
  gift: <Gift size={30} aria-hidden />, tag: <Tag size={30} aria-hidden />,
  percent: <Percent size={30} aria-hidden />, discount: <Percent size={30} aria-hidden />,
  sparkles: <Sparkles size={30} aria-hidden />, megaphone: <Megaphone size={30} aria-hidden />,
  announcement: <Megaphone size={30} aria-hidden />, star: <Star size={30} aria-hidden />,
  heart: <Heart size={30} aria-hidden />, zap: <Zap size={30} aria-hidden />,
  bell: <Bell size={30} aria-hidden />, wallet: <Wallet size={30} aria-hidden />,
  ticket: <TicketPercent size={30} aria-hidden />, promo: <TicketPercent size={30} aria-hidden />,
};
function PopupIcon({ icon }: { icon: string }) {
  const value = icon.trim();
  if (!value) return null;
  const named = POPUP_ICONS[value.toLowerCase()];
  return (
    <div aria-hidden style={{ display: "flex", justifyContent: "center", marginTop: 6 }}>
      <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center",
        width: 62, height: 62, borderRadius: 18, overflow: "hidden", fontSize: 32, lineHeight: 1,
        background: "var(--accent-soft, rgba(79,70,229,.12))", color: "var(--accent, #4f46e5)" }}>
        {/^(?:https?:\/\/|\/|data:image\/)/i.test(value)
          ? <img src={value} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          : named ?? value.slice(0, 8)}
      </span>
    </div>
  );
}
export function PopupModal({ popup, storageKey, slug }: { popup: R | null; storageKey: string; slug?: string }) {
  const [dismissedKey, setDismissedKey] = useState("");
  const [seenKey] = useState(() => {
    try { return sessionStorage.getItem(storageKey) ? storageKey : ""; } catch { return ""; }
  });
  const open = Boolean(popup?.title) && dismissedKey !== storageKey && seenKey !== storageKey;
  useEffect(() => {
    if (!open || !popup?.id || !slug) return;
    void api("/api/popup-event", { slug, popupId: popup.id, event: "view" }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, storageKey]);
  if (!open || !popup) return null;
  const close = () => {
    try { sessionStorage.setItem(storageKey, "1"); } catch { /* ignore */ }
    if (slug && popup.id) void api("/api/popup-event", { slug, popupId: popup.id, event: "dismiss" }).catch(() => {});
    setDismissedKey(storageKey);
  };
  const kind = String(popup.kind || "standard").toLowerCase();
  const discount = Number(popup.discount_pct ?? popup.discountPct ?? 0);
  const discountLabel = discount > 0 ? `${String(Math.round(discount * 100) / 100)}% OFF` : "";
  const serviceIds: string[] = (Array.isArray(popup.serviceIds ?? popup.service_ids)
    ? (popup.serviceIds ?? popup.service_ids) : String(popup.service_ids ?? popup.serviceIds ?? "").split(/[,\n]/))
    .map((x: unknown) => String(x).trim()).filter(Boolean);
  const promoCode = String(popup.promo_code ?? popup.promoCode ?? "").trim();
  const eyebrow = kind === "service" ? "Service offer" : kind === "promo" ? "Promo code" : "Announcement";
  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-label={String(popup.title)} onClick={close}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="spread"><span className="eyebrow">{eyebrow}</span>
          <button className="btn btn-sm" aria-label="Close announcement" onClick={close}><X size={16} aria-hidden /></button></div>
        <PopupIcon icon={String(popup.icon ?? "")} />
        <h2 style={{ fontSize: "1.6rem", margin: "14px 0 8px", textAlign: popup.icon ? "center" : undefined }}>{popup.title}</h2>
        {discountLabel && (
          <div style={{ textAlign: "center", margin: "4px 0 10px" }}>
            <span className="chip chip-ok" style={{ fontSize: ".95rem", fontWeight: 800, padding: "6px 14px" }}>
              <Percent size={15} aria-hidden /> {discountLabel}
            </span>
          </div>
        )}
        {/* Body is server-sanitised HTML (sanitizePopupHtml); cleanPopupBody is a client belt. */}
        <div className="muted" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}
          dangerouslySetInnerHTML={{ __html: cleanPopupBody(popup.body) }} />
        {kind === "service" && serviceIds.length > 0 && (
          <div style={{ marginTop: 14 }}>
            <div className="small muted" style={{ fontWeight: 700, marginBottom: 6 }}>
              {serviceIds.length === 1 ? "Service ID" : "Service IDs"}</div>
            <div className="row" style={{ flexWrap: "wrap", gap: 6 }}>
              {serviceIds.map((serviceId) => (
                <span key={serviceId} className="chip" style={{ fontFamily: "monospace" }}>{serviceId}</span>
              ))}
            </div>
          </div>
        )}
        {kind === "promo" && promoCode && (
          <div style={{ marginTop: 16, textAlign: "center", padding: "16px 12px", borderRadius: 14,
            border: "2px dashed var(--accent, #4f46e5)", background: "var(--accent-soft, rgba(79,70,229,.08))" }}>
            <div className="small muted" style={{ fontWeight: 700, letterSpacing: ".08em" }}>YOUR CODE</div>
            <div style={{ fontSize: "1.9rem", fontWeight: 900, letterSpacing: ".06em",
              fontFamily: "monospace", overflowWrap: "anywhere", margin: "4px 0 10px" }}>{promoCode}</div>
            <CopyBtn text={promoCode} label="Copy code" />
          </div>
        )}
        {kind === "service" && slug ? (
          <>
            <Link className="btn btn-primary" href={`/panel/${slug}`}
              style={{ width: "100%", marginTop: 16, justifyContent: "center" }}
              onClick={() => {
                if (popup.id) void api("/api/popup-event", { slug, popupId: popup.id, event: "click" }).catch(() => {});
                try { sessionStorage.setItem(storageKey, "1"); } catch { /* ignore */ }
                setDismissedKey(storageKey);
              }}>Order now</Link>
            <button className="btn" style={{ width: "100%", marginTop: 8 }} onClick={close}>Got it</button>
          </>
        ) : (
          <button className="btn btn-primary" style={{ width: "100%", marginTop: 14 }} onClick={close}>Got it</button>
        )}
      </div>
    </div>
  );
}

export function newIdem(): string {
  try { return crypto.randomUUID(); } catch { return `idem-${Math.random().toString(36).slice(2)}`; }
}
export function downloadCsv(filename: string, rows: (string | number | null | undefined)[][]) {
  const csv = rows.map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = filename; a.click();
  URL.revokeObjectURL(a.href);
}
export function ImpersonationBanner({ info }: { info?: R | null }) {
  if (!info?.impersonator_id) return null;
  return (
    <div className="toast" role="status" style={{ borderColor: "var(--amber)" }}>
      <strong>Login-as session.</strong> You are viewing as another user
      {info.impersonator_email ? <> (signed in by {info.impersonator_email})</> : null}. This access is audit-logged.
      <button className="btn btn-sm btn-dark" style={{ marginInlineStart: 12 }} onClick={async () => {
        const r = await action({ action: "auth.stop-impersonation" });
        location.href = r.redirect || "/dashboard";
      }}>Stop and return</button>
    </div>
  );
}
export function Pager({ page, setPage, total, perPage = 10 }: {
  page: number; setPage: (p: number) => void; total: number; perPage?: number;
}) {
  const pages = Math.max(1, Math.ceil(total / perPage));
  if (total === 0) return null;
  const from = page * perPage + 1, to = Math.min(total, (page + 1) * perPage);
  return (
    <nav className="row" style={{ marginTop: 14 }} aria-label="Pagination">
      <span className="small muted">Showing {from}–{to} of {total}</span>
      <span style={{ marginInlineStart: "auto" }} className="row">
        <button className="btn btn-sm" disabled={page <= 0} onClick={() => setPage(page - 1)}>Previous</button>
        <span className="small muted">{page + 1} / {pages}</span>
        <button className="btn btn-sm" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>Next</button>
      </span>
    </nav>
  );
}

/* ===== v4: in-app popups, toasts, collapse (no browser dialogs) ===== */
type ConfirmReq = { message: string; resolve: (v: boolean) => void };
let confirmListener: ((r: ConfirmReq) => void) | null = null;
let toastListener: ((t: string) => void) | null = null;
export function askConfirm(message: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (confirmListener) confirmListener({ message, resolve });
    else resolve(false);
  });
}
export function notify(message: string) {
  if (toastListener) toastListener(String(message));
}
export function PopupHost() {
  const [req, setReq] = useState<ConfirmReq | null>(null);
  const [toast, setToast] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    confirmListener = (r) => setReq(r);
    toastListener = (t) => {
      setToast(t);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setToast(""), 6000);
    };
    return () => { confirmListener = null; toastListener = null; };
  }, []);
  return (<>
    {toast && <div className="global-toast" role="status" aria-live="polite">
      <span style={{ flex: 1, whiteSpace: "pre-wrap" }}>{toast}</span>
      <button aria-label="Dismiss" onClick={() => setToast("")}><X size={16} aria-hidden /></button>
    </div>}
    {req && <div className="sheet-back" role="alertdialog" aria-modal="true" aria-label="Please confirm">
      <div className="sheet">
        <div className="sheet-head"><h3 style={{ fontSize: "1.15rem", margin: 0 }}>Please confirm</h3></div>
        <div className="sheet-body"><p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{req.message}</p></div>
        <div className="sheet-foot">
          <button className="btn" autoFocus onClick={() => { req.resolve(false); setReq(null); }}>Cancel</button>
          <button className="btn btn-primary" onClick={() => { req.resolve(true); setReq(null); }}>Confirm</button>
        </div>
      </div>
    </div>}
  </>);
}
/** Add/Edit popup: bottom-sheet on phone, centred modal on PC. */
export function Modal({ title, onClose, children, footer }: {
  title?: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(null);
  const closeRef = useRef(onClose); closeRef.current = onClose;
  useEffect(() => {
    opener.current = document.activeElement;
    // Desktop only: auto-focusing on touch pops the keyboard up/down and
    // the sheet resizes under the user's finger. Let them tap the field.
    if (window.matchMedia("(pointer:fine)").matches) {
      ref.current?.querySelector<HTMLElement>("input,select,textarea")?.focus();
    }
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeRef.current(); };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); (opener.current as HTMLElement)?.focus?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="sheet-back" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title || "Dialog"} ref={ref} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head spread">
          {title ? <h3 style={{ fontSize: "1.2rem", margin: 0 }}>{title}</h3> : <span />}
          <button type="button" className="btn btn-sm" aria-label="Close" onClick={onClose}><X size={16} aria-hidden /></button>
        </div>
        <div className="sheet-body">{children}</div>
        {footer && <div className="sheet-foot">{footer}</div>}
      </div>
    </div>
  );
}
/** Collapsed-by-default group card (accordion when controlled via open/onToggle). */
export function Collapsible({ title, summary, children, open, onToggle, icon }: {
  title: string; summary?: string; children: React.ReactNode;
  open?: boolean; onToggle?: () => void; icon?: React.ReactNode;
}) {
  const [own, setOwn] = useState(false);
  const isOpen = open !== undefined ? open : own;
  const toggle = onToggle ?? (() => setOwn(!own));
  return (
    <section className={`pf-collapse${isOpen ? " open" : ""}`}>
      <button type="button" className="pf-collapse-head" aria-expanded={isOpen} onClick={toggle}>
        {icon}
        <span><span className="pf-collapse-title">{title}</span>
          {summary && <span className="pf-collapse-sum">{summary}</span>}</span>
        <ChevronDown size={19} className="pf-collapse-chev" aria-hidden />
      </button>
      {isOpen && <div className="pf-collapse-body">{children}</div>}
    </section>
  );
}

/** SocPanel sub-page header: back-arrow circle + centered title. */
export function SubHead({ title, onBack, action }: { title: string; onBack: () => void; action?: React.ReactNode }) {
  return <div className="soc-subhead">
    <button type="button" className="soc-back" aria-label="Back" onClick={onBack}><ArrowLeft size={19} aria-hidden /></button>
    <h2>{title}</h2>
    {action && <span className="soc-subhead-action">{action}</span>}
  </div>;
}
/** SocPanel setting row: colored rounded-square icon tile + label + chevron. */
export function SettingRow({ icon, color, title, sub, right, onClick }: {
  icon: React.ReactNode; color?: string; title: string; sub?: string; right?: React.ReactNode; onClick: () => void;
}) {
  return <button type="button" className="soc-row" onClick={onClick}>
    <span className="soc-tile" style={{ background: color || "var(--primary)" }} aria-hidden>{icon}</span>
    <span className="soc-row-main"><strong>{title}</strong>{sub && <small>{sub}</small>}</span>
    {right}
    <ChevronRight size={19} className="soc-chev" aria-hidden />
  </button>;
}
/** Green toggle switch row (SocPanel style). */
export function SwitchRow({ label, hint, checked, onChange }: {
  label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void;
}) {
  return <label className="soc-switch-row">
    <span className="soc-row-main"><strong>{label}</strong>{hint && <small>{hint}</small>}</span>
    <span className="switch"><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} /><i aria-hidden /></span>
  </label>;
}
export function PageHead({ title, desc, action }: { title: string; desc?: string; action?: React.ReactNode }) {
  return <div className="page-head">
    <div><h2>{title}</h2>{desc && <p>{desc}</p>}</div>
    {action}
  </div>;
}

/* ===== Modern pill fields: label above, fully-rounded field, icon inside ===== */
/** Password pill with show/hide eye inside the field (right side). */
export function PasswordField({ label, name, value, onChange, autoComplete, required, minLength, placeholder, hint }: {
  label: string; name?: string; value: string; onChange: (v: string) => void;
  autoComplete?: string; required?: boolean; minLength?: number; placeholder?: string; hint?: string;
}) {
  const [show, setShow] = useState(false);
  return <label className="field"><span>{label}</span>
    <span className="pill-field">
      <input className="input" type={show ? "text" : "password"} name={name} autoComplete={autoComplete}
        required={required} minLength={minLength} value={value} placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)} />
      <button type="button" className="pill-field-icon" aria-label={show ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
        aria-pressed={show} onClick={() => setShow(!show)}>
        {show ? <EyeOff size={19} aria-hidden /> : <Eye size={19} aria-hidden />}
      </button>
    </span>
    {hint && <small>{hint}</small>}
  </label>;
}
/** Read-only pill (e.g. Login) with a copy icon inside the field. */
export function CopyField({ label, value, hint }: { label: string; value: string; hint?: string }) {
  const [done, setDone] = useState(false);
  return <label className="field"><span>{label}</span>
    <span className="pill-field url-pill">
      <input className="input" value={value} readOnly aria-label={label} spellCheck={false}
        onFocus={(e) => e.target.select()} />
      <button type="button" className="pill-field-icon" aria-label={`Copy ${label.toLowerCase()}`}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setDone(true); setTimeout(() => setDone(false), 1600);
            notify(`${label} copied.`);
          } catch { notify("Copy failed — long-press the URL to copy it manually."); }
        }}>
        {done ? <Check size={19} aria-hidden /> : <Copy size={19} aria-hidden />}
      </button>
    </span>
    {hint && <small>{done ? "Copied." : hint}</small>}
  </label>;
}
/** Search pill with the search icon inside the field. */
export function SearchField({ label, value, onChange, placeholder, name }: {
  label?: string; value: string; onChange: (v: string) => void; placeholder?: string; name?: string;
}) {
  const field = <span className="pill-field pill-field-search">
    <Search size={18} className="pill-field-lead" aria-hidden />
    <input className="input" name={name || "search"} aria-label={label || placeholder || "Search"}
      value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
  </span>;
  return label ? <label className="field"><span>{label}</span>{field}</label> : field;
}

/** Bottom sheet from the balance-pill + : Redeem code / Add funds. */
export function FundsSheet(props: Parameters<typeof FundsSheetInner>[0] & { open: boolean }) {
  const { open, ...rest } = props;
  return open ? <FundsSheetInner {...rest} /> : null;
}
function FundsSheetInner({ onClose, balance, onAddFunds, onRedeem, onRedeemNav, addLabel = "Add funds",
  addSub = "Pay with a payment method and credit your balance",
  redeemSub = "Enter a balance coupon / promocode" }: {
  onClose: () => void; balance?: string;
  onAddFunds: () => void; onRedeem?: (code: string) => Promise<string | void>;
  /** Admin: no platform-coupon backend, so Redeem routes to promo-code management. */
  onRedeemNav?: () => void;
  addLabel?: string; addSub?: string; redeemSub?: string;
}) {
  const [mode, setMode] = useState<"menu" | "redeem">("menu");
  const [code, setCode] = useState(""); const [busy, setBusy] = useState(false);
  const [error, setError] = useState(""); const [done, setDone] = useState("");
  return <Modal title="Add balance" onClose={onClose}>
    <div style={{ display: "grid", gap: 12 }}>
      {balance && <p className="small muted" style={{ margin: 0 }}>Current balance <strong style={{ color: "var(--ink)" }}>{balance}</strong></p>}
      {mode === "menu" && <>
        <button type="button" className="funds-option" onClick={() => { if (onRedeem) setMode("redeem"); else if (onRedeemNav) { onClose(); onRedeemNav(); } }}>
          <span className="soc-tile" style={{ background: "#7c3aed" }} aria-hidden><TicketPercent size={20} /></span>
          <span className="soc-row-main"><strong>Redeem code</strong><small>{redeemSub}</small></span>
          <ChevronRight size={19} className="soc-chev" aria-hidden />
        </button>
        <button type="button" className="funds-option" onClick={() => { onClose(); onAddFunds(); }}>
          <span className="soc-tile" style={{ background: "var(--primary)" }} aria-hidden><Wallet size={20} /></span>
          <span className="soc-row-main"><strong>{addLabel}</strong><small>{addSub}</small></span>
          <ChevronRight size={19} className="soc-chev" aria-hidden />
        </button>
      </>}
      {mode === "redeem" && <form style={{ display: "grid", gap: 4 }} onSubmit={async (e) => {
        e.preventDefault(); if (!onRedeem || busy) return;
        setBusy(true); setError("");
        try {
          const msg = await onRedeem(code.trim());
          setDone(typeof msg === "string" && msg ? msg : "Code redeemed — balance credited.");
          setCode("");
        } catch (ex) { setError(ex instanceof Error ? ex.message : "Could not redeem that code."); }
        setBusy(false);
      }}>
        <Field label="Redeem code">
          <input className="input" name="redeemCode" spellCheck={false} autoComplete="off" required
            value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Enter your code…" />
        </Field>
        {error && <div className="toast toast-err" role="alert">{error}</div>}
        {done && <div className="toast toast-ok" role="status">{done}</div>}
        <button className="btn btn-primary btn-block" disabled={busy}>{busy ? <Processing /> : "Redeem code"}</button>
        <button type="button" className="btn btn-outline btn-block" onClick={() => setMode("menu")}>Back</button>
      </form>}
    </div>
  </Modal>;
}

/** Money pill input in the selected display currency. The parent state
    stays USD (wallet accounting); typing PKR 2,800 emits the USD value,
    and a stored USD value renders converted with the symbol inside. */
export function MoneyInput({ name, value, onChange, placeholder, required, ariaLabel, style }: {
  name?: string; value: string; onChange: (usdValue: string) => void;
  placeholder?: string; required?: boolean; ariaLabel?: string; style?: React.CSSProperties;
}) {
  const dc = useDisplayCurrency();
  const [text, setText] = useState("");
  const emitted = useRef<string | null>(null);
  const dirty = useRef(false);
  useEffect(() => {
    const externalChange = value !== emitted.current;
    if (!dirty.current || externalChange) {
      const n = Number(value);
      const rate = dc.ready ? dc.rate : 1;
      setText(value === "" || value == null || !Number.isFinite(n) ? String(value ?? "")
        : rate !== 1 ? (n * rate).toFixed(2)
        : String(Math.round(n * 10000) / 10000));
      emitted.current = value ?? "";
      if (externalChange) dirty.current = false;
    }
  }, [value, dc.ready, dc.rate]);
  return <span className="pill-field" style={style}>
    <input className="input" name={name} inputMode="decimal" required={required} aria-label={ariaLabel}
      value={text} placeholder={placeholder} onChange={(e) => {
        const v = e.target.value; setText(v); dirty.current = true;
        const n = Number(v);
        const usd = v.trim() === "" ? "" : Number.isFinite(n) ? String(dc.toUsd(n)) : v;
        emitted.current = usd; onChange(usd);
      }} />
    <span className="pill-field-icon" aria-hidden style={{ pointerEvents: "none", fontWeight: 800, width: "auto", paddingInline: 6 }}>{dc.symbol}</span>
  </span>;
}
/** Current display-currency symbol/code for inline labels. */
export function CurrencySymbol() {
  return <>{useDisplayCurrency().symbol}</>;
}
