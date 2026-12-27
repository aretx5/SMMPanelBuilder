import { NextRequest, NextResponse } from "next/server";
import { query, one, isDemo, type Row } from "@/lib/db";
import {
  HttpError, s, signupPlatform, signupCustomer, login, logout, userFromSession, publicUser,
  tenantBySlug, tenantByHost, publicTenant as publicTenantBase, slugAvailable, domainCheck, createPanel, placeOrder, refundOrder,
  completeOrder, approvePayment, adjustBalance, providerCall, importProviderServices, syncOrderFromProvider, normalizeProviderUrl,
  getRates, verifyDomain, audit, walletBalance, encryptSecret, ensurePaymentMethods,
  isPopupActive, createDripOrder, processDueDrips, platformSetting, baseDomain,
  activePopup, normalizePopupInput, sanitizePopupHtml, gatewayConfig, publicPaymentMethod, platformWalletState,
  normalizeLandingText, oauthConfigFor, oauthLoginCustomer, verifyTelegramLogin, OAUTH_PROVIDERS, type OAuthProvider,
  normalizeCustomerStatus, customerStatusesFor, statusForSpent,
  requestAffiliateWithdrawal, decideAffiliateWithdrawal,
  submitOrderToProvider, logOrderEvent, attachDeliveries, addInventoryItems, inventoryCounts,
  normalizeServiceSettings, normalizeRegistrationFields, ensureSystemPages, SYSTEM_PAGES,
  parseServiceSettings, discountTierPct, effectiveDiscountPct,
  isPremium, FREE_SERVICE_LIMIT, FREE_PANEL_LIMIT, PREMIUM_PANEL_LIMIT, PREMIUM_PRICE_USD, ANNOUNCE_PRICES, sendAnnouncement, buyPremium,
  assertServiceCapacity, assertNotBlacklisted, parseIpBlacklist, GATEWAYS, GATEWAY_IDS, paymentQuote, parseVerificationMeta,
} from "@/lib/core";
import { id, token, sha256, hashPassword, verifyPassword, newTotpSecret, verifyTotp, decryptSecret } from "@/lib/crypto";
import { compressLibraryImage } from "@/lib/image";
import { createHmac, createHash, createCipheriv, createDecipheriv, timingSafeEqual } from "node:crypto";
import { toMicro, fromMicro, formatDisplayMoney } from "@/lib/money";
import { storageConfigured, storagePut, storageGet, storageDelete } from "@/lib/storage";
import { resolveThemeSlug } from "@/lib/themes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const COOKIE = "pf_session";
export const SESSION_MAX_AGE = 7 * 24 * 3600; // 7 days, matches server session expiry
// Platform (owner/tenant-admin) and each panel's customer login use SEPARATE
// cookies. With one shared cookie, logging in as a customer overwrote the
// admin session (and vice versa), so a refresh asked for login again.
const customerCookie = (slug: string) => `pf_c_${slug.toLowerCase().replace(/[^a-z0-9-]/g, "-")}`;
/** Customer-facing amount in their display currency (wallet stays USD). */
async function moneyFor(currency: unknown, amount: number | string): Promise<string> {
  const code = s(currency).trim().toUpperCase() || "USD";
  if (code === "USD") return formatDisplayMoney(amount, "USD", 1);
  try {
    const { rates } = await getRates();
    return formatDisplayMoney(amount, code, Number(rates[code] ?? 0));
  } catch { return formatDisplayMoney(amount, "USD", 1); }
}
function json(data: unknown, status = 200, session?: string | null, req?: NextRequest, cookieName = COOKIE) {
  const res = NextResponse.json(data, { status });
  if (session !== undefined) {
    const proto = (req?.headers.get("x-forwarded-proto") || "").split(",")[0].trim()
      || (req ? new URL(req.url).protocol.replace(":", "") : "https");
    if (session) res.cookies.set(cookieName, session, { httpOnly: true, sameSite: "lax", path: "/",
      maxAge: SESSION_MAX_AGE, expires: new Date(Date.now() + SESSION_MAX_AGE * 1000),
      secure: proto === "https", priority: "high" });
    else res.cookies.set(cookieName, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0,
      expires: new Date(0), secure: proto === "https" });
  }
  return res;
}
const strip = (rows: Row[]) => rows.map((r) => {
  const c = { ...r };
  for (const k of ["password_hash", "key_enc", "api_key_hash", "admin_api_key_hash", "config_enc",
    "smtp_enc", "webhook_secret_enc", "telegram_bot_token_enc", "totp_secret_enc", "domain_token",
    "discord_webhook_enc", "slack_webhook_enc", "turnstile_secret_enc",
    "oauth_google_secret_enc", "oauth_discord_secret_enc", "oauth_vk_secret_enc",
    "oauth_telegram_bot_token_enc"]) delete c[k];
  return c;
});
// v4 integrations: non-secret tenant fields exposed on every public/admin tenant
// payload served by this route. Encrypted secrets (discord/slack webhook,
// turnstile secret, smtp, webhook secret, telegram token) are never returned;
// admin UI reads integrationsConfigured booleans instead.
const publicTenant = (t: Row) => ({ ...publicTenantBase(t),
  gtm_id: t.gtm_id || "", tiktok_pixel_id: t.tiktok_pixel_id || "",
  social_x: t.social_x || "", social_discord: t.social_discord || "",
  turnstile_site_key: t.turnstile_site_key || "",
  livechat_provider: t.livechat_provider || "", livechat_id: t.livechat_id || "",
  custom_head_code: t.custom_head_code || "", custom_footer_code: t.custom_footer_code || "",
  oauth_google_enabled: Boolean(t.oauth_google_enabled), oauth_google_client_id: t.oauth_google_client_id || "",
  oauth_discord_enabled: Boolean(t.oauth_discord_enabled), oauth_discord_client_id: t.oauth_discord_client_id || "",
  oauth_vk_enabled: Boolean(t.oauth_vk_enabled), oauth_vk_client_id: t.oauth_vk_client_id || "",
  oauth_telegram_enabled: Boolean(t.oauth_telegram_enabled),
  oauth_telegram_bot_username: t.oauth_telegram_bot_username || "",
});
const integrationsConfiguredFor = (tenant: Row) => ({
  smtp: Boolean(tenant.smtp_enc), webhook: Boolean(tenant.webhook_url),
  webhookSecret: Boolean(tenant.webhook_secret_enc),
  telegramBot: Boolean(tenant.telegram_bot_token_enc),
  telegramChat: Boolean(tenant.telegram_chat_id),
  adminApiKey: Boolean(tenant.admin_api_key_hash),
  ga: Boolean(tenant.ga_id), gtm: Boolean(tenant.gtm_id),
  metaPixel: Boolean(tenant.meta_pixel_id), tiktokPixel: Boolean(tenant.tiktok_pixel_id),
  discordWebhook: Boolean(tenant.discord_webhook_enc),
  slackWebhook: Boolean(tenant.slack_webhook_enc),
  turnstile: Boolean(tenant.turnstile_site_key && tenant.turnstile_secret_enc),
  turnstileSiteKey: Boolean(tenant.turnstile_site_key),
  turnstileSecret: Boolean(tenant.turnstile_secret_enc),
  livechat: Boolean(tenant.livechat_provider && tenant.livechat_id),
  socialX: Boolean(tenant.social_x), socialDiscord: Boolean(tenant.social_discord),
  customHeadCode: Boolean(tenant.custom_head_code),
  customFooterCode: Boolean(tenant.custom_footer_code),
  oauthGoogle: Boolean(tenant.oauth_google_client_id), oauthGoogleSecret: Boolean(tenant.oauth_google_secret_enc),
  oauthDiscord: Boolean(tenant.oauth_discord_client_id), oauthDiscordSecret: Boolean(tenant.oauth_discord_secret_enc),
  oauthVk: Boolean(tenant.oauth_vk_client_id), oauthVkSecret: Boolean(tenant.oauth_vk_secret_enc),
  oauthTelegram: Boolean(tenant.oauth_telegram_bot_username), oauthTelegramToken: Boolean(tenant.oauth_telegram_bot_token_enc),
});
const GA_RE = /^G-[A-Z0-9-]+$/i;
const GTM_RE = /^GTM-[A-Z0-9]+$/i;
const META_PIXEL_RE = /^[0-9]{5,20}$/;
const TIKTOK_PIXEL_RE = /^[A-Za-z0-9_-]{5,64}$/;
const TURNSTILE_KEY_RE = /^[A-Za-z0-9_-]{10,128}$/;
function httpsUrl(value: string, label: string, hosts?: string[]): string {
  let u: URL;
  try { u = new URL(value); } catch { throw new HttpError(400, `${label} must be a valid https:// URL.`); }
  if (u.protocol !== "https:") throw new HttpError(400, `${label} must start with https://`);
  if (hosts && !hosts.includes(u.hostname.toLowerCase()))
    throw new HttpError(400, `${label} must be a ${hosts[0]} webhook URL.`);
  return value;
}
const DISCORD_HOSTS = ["discord.com", "discordapp.com", "canary.discord.com", "ptb.discord.com"];
const SLACK_HOSTS = ["hooks.slack.com"];
async function sessionInfo(req: NextRequest, cookieName?: string) {
  const names = cookieName ? [cookieName]
    : req.cookies.getAll().map((c) => c.name).filter((n) => n === COOKIE || n.startsWith("pf_c_"));
  for (const name of names) {
    const raw = req.cookies.get(name)?.value;
    if (!raw) continue;
    const row = await one(`SELECT se.impersonator_id, se.impersonator_role, se.return_path, u.email AS impersonator_email
      FROM sessions se LEFT JOIN users u ON u.id=se.impersonator_id WHERE se.token_hash=$1`, [sha256(raw)]);
    if (row?.impersonator_id) return { ...row, cookie_name: name };
    if (cookieName) return row;
  }
  return null;
}
async function makeSessionFor(userId: string, impersonator?: Row, returnPath = ""): Promise<string> {
  const raw = token();
  await query(`INSERT INTO sessions(token_hash,user_id,expires_at,impersonator_id,impersonator_role,return_path)
    VALUES($1,$2,now() + interval '7 days',$3,$4,$5)`,
    [sha256(raw), userId, impersonator ? s(impersonator.id) : null, impersonator ? s(impersonator.role) : null, returnPath || null]);
  return raw;
}
const MANAGER_PERMISSIONS = ["orders", "services", "providers", "users", "payments", "promocodes",
  "popups", "announcements", "appearance", "integrations", "tickets", "statistics", "settings", "pages"];
// SocPanel-style manager roles: preset permission areas, owner can fine-tune.
const MANAGER_ROLES: Record<string, { label: string; hint: string; permissions: string[] }> = {
  admin: { label: "Admin", hint: "Full access to the selected panels", permissions: [...MANAGER_PERMISSIONS] },
  moderator: { label: "Moderator", hint: "Orders, users, payments and support", permissions: ["orders", "users", "payments", "tickets", "statistics"] },
  agent: { label: "Agent", hint: "Support tickets and order help", permissions: ["orders", "tickets"] },
  seo: { label: "SEO", hint: "Design, pages and meta only", permissions: ["appearance", "pages", "statistics"] },
};
function permissionForAction(action: string): string {
  if (action.startsWith("a.order") || action.startsWith("a.drip")) return "orders";
  if (action === "a.service-settings" || action.startsWith("a.service") || action.startsWith("a.category") || action.startsWith("a.inventory") || action === "a.bulk-markup") return "services";
  if (action === "a.registration-fields") return "settings";
  if (action.startsWith("a.provider")) return "providers";
  if (action.startsWith("a.customer")) return "users";
  if (action.startsWith("a.payment") || action.startsWith("a.affiliate")) return "payments";
  if (action.startsWith("a.status")) return "settings";
  if (action.startsWith("a.coupon")) return "promocodes";
  if (action.startsWith("a.popup")) return "popups";
  if (action === "a.announce") return "announcements";
  if (action === "a.appearance" || action.startsWith("a.media")) return "appearance";
  if (action === "a.integrations" || action.startsWith("a.integration")) return "integrations";
  if (action.startsWith("a.ticket") || action.startsWith("a.canned")) return "tickets";
  if (action.startsWith("a.page") || action.startsWith("a.seo")) return "pages";
  if (action.startsWith("a.manager") || action.startsWith("a.domain") || action.startsWith("a.api-key")) return "settings";
  return "settings";
}
// v9 SocPanel restructure shapes (frontend contract):
// customPrices[]: {tenant_id,user_id,customer_id,service_id,rate_per_1000,rate,created_at,updated_at}
// topUsers[]:     {id,name,spent,orders}  (spent excludes canceled orders)
const publicCustomPrice = (r: Row) => ({
  tenant_id: r.tenant_id, user_id: r.user_id, customer_id: r.user_id,
  service_id: r.service_id, rate_per_1000: s(r.rate_per_1000), rate: Number(r.rate_per_1000),
  created_at: r.created_at, updated_at: r.updated_at,
});
async function topUsersFor(tenantId: string, sort: string = "payments") {
  const orderBy = sort === "orders" ? "orders DESC, payments DESC"
    : sort === "spent" ? "spent DESC, payments DESC" : "payments DESC, spent DESC";
  const rows = await query(`SELECT u.id, u.name,
      coalesce((SELECT sum(o.charge) FROM orders o WHERE o.user_id=u.id AND o.tenant_id=$1 AND o.status<>'canceled'),0) AS spent,
      coalesce((SELECT count(*) FROM orders o WHERE o.user_id=u.id AND o.tenant_id=$1 AND o.status<>'canceled'),0)::int AS orders,
      coalesce((SELECT sum(p.amount) FROM payments p WHERE p.user_id=u.id AND p.tenant_id=$1 AND p.status='approved'),0) AS payments
    FROM users u WHERE u.tenant_id=$1
    ORDER BY ${orderBy} LIMIT 10`, [tenantId]).catch(() => []);
  return rows.map((r) => ({ id: r.id, name: r.name, spent: s(r.spent),
    payments: s(r.payments), orders: Number(r.orders ?? 0) }));
}
async function requireUser(req: NextRequest): Promise<Row> {
  const user = await userFromSession(req.cookies.get(COOKIE)?.value);
  if (!user) throw new HttpError(401, "Log in first.");
  return user;
}
async function requireCustomerUser(req: NextRequest, slug: string): Promise<Row> {
  // Panel cookie first, legacy shared cookie as fallback for old logins.
  const user = await userFromSession(req.cookies.get(customerCookie(slug))?.value)
    ?? await userFromSession(req.cookies.get(COOKIE)?.value);
  if (!user) throw new HttpError(401, "Log in first.");
  return user;
}
async function requireTenantAdmin(req: NextRequest, slug: string): Promise<{ user: Row; tenant: Row; permissions: string[] | null }> {
  const user = await requireUser(req);
  const tenant = await tenantBySlug(slug);
  if (user.role === "owner" || s(tenant.owner_user_id) === s(user.id)) return { user, tenant, permissions: null };
  const manager = await one(`SELECT * FROM tenant_managers WHERE tenant_id=$1 AND lower(email)=lower($2)
    AND status IN ('invited','active')`, [tenant.id, s(user.email)]);
  if (!manager) throw new HttpError(403, "You do not manage this panel.");
  if (manager.status !== "active") await query("UPDATE tenant_managers SET status='active',updated_at=now() WHERE id=$1", [manager.id]);
  let permissions: string[] = [];
  try { permissions = JSON.parse(s(manager.permissions) || "[]"); } catch { permissions = []; }
  return { user, tenant, permissions };
}
async function requireCustomer(req: NextRequest, slug: string): Promise<{ user: Row; tenant: Row }> {
  const user = await requireCustomerUser(req, slug);
  const tenant = await tenantBySlug(slug);
  if (user.role !== "customer" || s(user.tenant_id) !== s(tenant.id)) throw new HttpError(403, "Log in on this panel first.");
  return { user, tenant };
}
// v11 IP blacklist (premium): country from edge headers, IP from proxy chain.
const clientCountry = (req: NextRequest) =>
  (req.headers.get("x-vercel-ip-country") || req.headers.get("cf-ipcountry") || "").trim().toUpperCase();
const clientIp = (req: NextRequest) =>
  (req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip") || "").split(",")[0].trim();
const assertNotBlacklistedReq = (req: NextRequest, tenant: Row) =>
  assertNotBlacklisted(tenant, clientCountry(req), clientIp(req));
/** Payment method + the callback/webhook URLs the owner pastes into the
 *  gateway dashboard, plus plain setup instructions for that gateway. */
const methodView = (req: NextRequest, tenant: Row, m: Row, admin = false) => {
  const gw = s(m.gateway || "manual");
  const base = `${originFromReq(req)}/api`;
  const qs = `?panel=${encodeURIComponent(s(tenant.slug))}&method=${encodeURIComponent(s(m.name))}`;
  return { ...publicPaymentMethod(m),
    // Verification file/meta contents are owner-only in API payloads (the
    // file itself is public at the panel domain, the meta in the page head).
    ...(admin ? { verification_file_name: m.verification_file_name || "",
      verification_file_content: m.verification_file_content || "",
      verification_meta: m.verification_meta || "" } : {}),
    callbackUrl: gw === "manual" || gw === "custom" ? null : `${base}/gateway/callback/${gw}${qs}`,
    webhookUrl: gw === "manual" || gw === "custom" ? null : `${base}/webhooks/${gw}${qs}`,
    instructionsText: GATEWAYS[gw]?.instructions || GATEWAYS.custom.instructions };
};


/** Normalize a gateway slug from a webhook/callback URL. Admin-generated
 *  URLs use the exact lowercase id (e.g. jazzcash, binance_pay), but a
 *  hand-typed / dashboard-mangled variant (JazzCash, jazz-cash, Binance)
 *  must reach the same route instead of a raw 404. */
export function normalizeGatewaySlug(raw: string): string {
  const first = decodeURIComponent(s(raw)).split("/")[0].trim().toLowerCase();
  const compact = first.replace(/[^a-z0-9]/g, "");
  const aliases: Record<string, string> = {
    binance: "binance_pay", nowpayments: "crypto_gateway", crypto: "crypto_gateway",
    upi: "upi_gateway",
  };
  if (aliases[compact]) return aliases[compact];
  for (const gw of Object.keys(GATEWAYS))
    if (gw.replace(/[^a-z0-9]/g, "") === compact) return gw;
  return first;
}
const escapeHtml = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;")
  .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
/** Query keys a gateway actually sends on a browser return / GET callback.
 *  A plain GET (owner opening the copied URL) has none of these and gets the
 *  friendly status page; a real return carries them and is processed. */
const GATEWAY_RETURN_KEYS = new Set([
  "razorpay_payment_link_id", "razorpay_payment_id", "razorpay_signature",
  "paymentID", "sign", "order_id", "client_txn_id", "tx_ref", "transaction_id",
  "reference", "trxref", "status_code", "transaction_status", "pp_SecureHash",
  "pp_ResponseCode", "validation_hash", "orderRefNum", "CHECKSUMHASH",
  "md5sig", "V2_HASH", "m_sign", "m_orderid", "tran_id", "val_id",
]);
const hasGatewayReturnParams = (url: URL) =>
  [...url.searchParams.keys()].some((k) => GATEWAY_RETURN_KEYS.has(k));

/** Friendly HTML status page for a webhook/callback URL opened in a browser.
 *  Opening this page never credits anything: credit only happens on a signed
 *  POST (or a verified gateway return) from the gateway itself. */
async function gatewayStatusPage(req: NextRequest, kind: "webhook" | "callback", rawGateway: string) {
  const gateway = normalizeGatewaySlug(rawGateway);
  const info = GATEWAYS[gateway];
  const url = new URL(req.url);
  const panelSlug = (url.searchParams.get("panel") || "").trim();
  const methodName = (url.searchParams.get("method") || "").trim();
  const tenant = panelSlug ? await tenantBySlug(panelSlug).catch(() => null) : null;
  const method = tenant && info
    ? await gatewayMethodFor(tenant, gateway, methodName).catch(() => null) : null;
  const isManual = gateway === "manual" || gateway === "custom";
  const cfgSaved = method ? gatewayConfig(method) : {};
  const missingKeys = info && method
    ? info.configKeys.filter((k) => !["mode", "currency", "baseUrl", "fxRate"].includes(k) && !cfgSaved[k])
    : [];
  let badge = "Endpoint active";
  let badgeKind = "ok";
  let headline = "";
  let detail = "";
  if (!info) {
    badge = "Unknown gateway"; badgeKind = "bad";
    headline = "This gateway name is not supported.";
    detail = "Use the exact Webhook URL shown in Admin → Payment Methods. No balance was changed.";
  } else if (isManual) {
    badge = "No webhook needed"; badgeKind = "warn";
    headline = `${info.label} does not use a webhook.`;
    detail = "Customers submit proof in Add funds and you approve it in Admin → Transactions.";
  } else if (!panelSlug) {
    badge = "Setup incomplete"; badgeKind = "warn";
    headline = `${info.label} endpoint is active, but the panel is missing from this URL.`;
    detail = "Copy the full Webhook URL from Admin → Payment Methods and paste it in the gateway dashboard.";
  } else if (!tenant) {
    badge = "Panel not found"; badgeKind = "warn";
    headline = `${info.label} endpoint is active, but panel “${panelSlug}” was not found.`;
    detail = "Copy the exact Webhook URL from Admin → Payment Methods. No balance was changed.";
  } else if (!method) {
    badge = "Method not saved yet"; badgeKind = "warn";
    headline = `${info.label} endpoint is active — waiting for POST from gateway, but this method is not saved on panel “${s(tenant.slug)}” yet.`;
    detail = `Admin → Payment Methods → Add payment method → ${info.label}: enter your merchant keys and save${methodName ? ` with the name “${methodName}”` : ""}, then paste this URL in the gateway dashboard.`;
  } else if (s(method.status) !== "active") {
    badge = "Method disabled"; badgeKind = "warn";
    headline = `${info.label} endpoint is active — waiting for POST from gateway, but method “${s(method.name)}” is disabled.`;
    detail = "Enable this method in Admin → Payment Methods so customers can pay with it.";
  } else if (missingKeys.length) {
    badge = "Keys incomplete"; badgeKind = "warn";
    headline = `${info.label} endpoint is active — waiting for POST from gateway, but setup is incomplete: missing ${missingKeys.join(", ")}.`;
    detail = `Add the missing keys in Admin → Payment Methods, save, then tap Test connection in Gateway Operations.`;
  } else {
    headline = kind === "webhook"
      ? `${info.label} webhook endpoint active — waiting for POST from gateway.`
      : `${info.label} callback endpoint active — waiting for the gateway return.`;
    detail = kind === "webhook"
      ? "This is correct. The gateway sends signed payment confirmations here and balances credit exactly once. Opening this page credits no one."
      : "This is correct. Customers land here after checkout and the payment is verified before any credit.";
  }
  if (gateway === "easypaisa" && info)
    detail += " Easypaisa payments stay pending until you approve them in Admin → Transactions.";
  const canonical = `${originFromReq(req)}/api/${kind === "webhook" ? "webhooks" : "gateway/callback"}/${gateway}`
    + (panelSlug || methodName
      ? `?panel=${encodeURIComponent(panelSlug)}&method=${encodeURIComponent(methodName)}` : "");
  const rows: [string, string][] = [
    ["Gateway", info ? info.label : rawGateway],
    ["Endpoint", kind === "webhook" ? "Webhook (gateway server → this panel)" : "Callback / return (customer browser → this panel)"],
    ["Panel", tenant ? s(tenant.slug) : panelSlug || "— missing —"],
    ["Method", method ? s(method.name) : methodName || "— missing —"],
    ["Status", badge],
  ];
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${escapeHtml(info ? info.label : "Payment gateway")} ${kind} endpoint</title>
<style>
body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:#ffffff;color:#0a0a0a}
main{max-width:640px;margin:0 auto;padding:28px 18px 48px}
.card{background:#fff;border:1px solid #e5e5e5;border-radius:18px;padding:24px;box-shadow:0 10px 32px rgba(0,0,0,.07)}
.badge{display:inline-block;padding:5px 12px;border-radius:999px;font-size:.82rem;font-weight:700}
.ok{background:#e6f6ec;color:#137333}.warn{background:#fff3d6;color:#8a5a00}.bad{background:#fde8e8;color:#b3261e}
h1{font-size:1.35rem;line-height:1.35;margin:14px 0 10px}
p{line-height:1.6;color:#404040}
table{width:100%;border-collapse:collapse;margin:16px 0}
td{padding:9px 4px;border-bottom:1px solid #f0f0f0;vertical-align:top;overflow-wrap:anywhere}
td:first-child{color:#6b7280;width:110px;font-weight:600}
code{display:block;background:#f5f5f5;border:1px solid #e5e5e5;border-radius:10px;padding:11px 12px;overflow-wrap:anywhere;font-size:.86rem}
ol{line-height:1.65;color:#404040;padding-left:22px}
a{color:#2456d6;font-weight:600}
</style></head><body><main><div class="card">
<span class="badge ${badgeKind}">${escapeHtml(badge)}</span>
<h1>${escapeHtml(headline)}</h1>
<p>${escapeHtml(detail)}</p>
<table>${rows.map(([k, v]) => `<tr><td>${escapeHtml(k)}</td><td>${escapeHtml(v)}</td></tr>`).join("")}</table>
<p><strong>Exact URL to paste in the gateway dashboard:</strong></p>
<code>${escapeHtml(canonical)}</code>
<p><strong>What to do next</strong></p>
<ol>
<li>Copy the URL above exactly.</li>
<li>Paste it in your ${escapeHtml(info ? info.label : "gateway")} dashboard (Webhooks / IPN).</li>
<li>Save your merchant keys in Admin → Payment Methods.</li>
<li>Make a small real payment to check the balance credits.</li>
</ol>
${info?.docsUrl ? `<p><a href="${escapeHtml(info.docsUrl)}" target="_blank" rel="noreferrer">Official ${escapeHtml(info.label)} page</a></p>` : ""}
${tenant ? `<p><a href="/panel/${encodeURIComponent(s(tenant.slug))}">Back to panel ${escapeHtml(s(tenant.slug))}</a></p>` : ""}
</div></main></body></html>`;
  return new NextResponse(html, { status: info ? 200 : 404, headers: {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-store", "x-robots-tag": "noindex" } });
}

/** SOC monitoring snapshot from real gateway_events + payments (no dummy data). */
async function gatewayOpsFor(tenantId: string) {
  const [stats, events, byGateway] = await Promise.all([
    one(`SELECT
      (SELECT count(*)::int FROM gateway_events WHERE tenant_id=$1 AND direction='outbound' AND created_at >= now() - interval '24 hours') AS api_24h,
      (SELECT count(*)::int FROM gateway_events WHERE tenant_id=$1 AND direction='inbound' AND created_at >= now() - interval '24 hours') AS webhooks_24h,
      (SELECT count(*)::int FROM gateway_events WHERE tenant_id=$1 AND status='failed' AND created_at >= now() - interval '24 hours') AS failed_24h,
      (SELECT count(*)::int FROM payments WHERE tenant_id=$1 AND gateway NOT IN ('manual','custom') AND status='pending') AS pending_gateway,
      (SELECT count(*)::int FROM payments WHERE tenant_id=$1 AND gateway NOT IN ('manual','custom') AND status='approved' AND created_at >= now() - interval '24 hours') AS approved_24h,
      (SELECT coalesce(sum(amount),0) FROM payments WHERE tenant_id=$1 AND gateway NOT IN ('manual','custom') AND status='approved' AND created_at >= now() - interval '24 hours') AS volume_24h`,
      [tenantId]).catch(() => null),
    query("SELECT * FROM gateway_events WHERE tenant_id=$1 ORDER BY created_at DESC LIMIT 100", [tenantId]).catch(() => []),
    query(`SELECT gateway, count(*)::int AS events, max(created_at) AS last_event_at,
        count(*) FILTER (WHERE status='failed')::int AS failed
      FROM gateway_events WHERE tenant_id=$1 GROUP BY gateway`, [tenantId]).catch(() => []),
  ]);
  return { stats: stats ?? {}, events: strip(events), byGateway: strip(byGateway) };
}

async function ticketStatsFor(tenantId: string) {
  const row = await one(`SELECT count(*)::int AS total,
      count(*) FILTER (WHERE status IN ('open','answered'))::int AS pending,
      count(*) FILTER (WHERE status IN ('solved','closed'))::int AS recovered,
      count(*) FILTER (WHERE status='open')::int AS open,
      count(*) FILTER (WHERE status='answered')::int AS answered,
      count(*) FILTER (WHERE status='solved')::int AS solved,
      count(*) FILTER (WHERE status='closed')::int AS closed
    FROM tickets WHERE tenant_id=$1`, [tenantId]).catch(() => null);
  return { total: Number(row?.total ?? 0), pending: Number(row?.pending ?? 0),
    recovered: Number(row?.recovered ?? 0), open: Number(row?.open ?? 0),
    answered: Number(row?.answered ?? 0), solved: Number(row?.solved ?? 0), closed: Number(row?.closed ?? 0) };
}
/** v12: own branding (logo/logo text/favicon/share image, incl. the dark
 *  logo kept in service_settings) is free for every panel. The watermark is
 *  the only premium branding gate, so this is deliberately a no-op; the
 *  calls stay so settings/appearance keep one obvious place to re-gate. */
function assertBrandingAllowed(_tenant: Row, _changes: [string, string, string][]): void {
  return;
}


async function runCron() {
  const open = await query("SELECT * FROM orders WHERE provider_order_id IS NOT NULL AND status IN ('pending','processing','in_progress') ORDER BY updated_at LIMIT 50");
  let synced = 0;
  for (const o of open) { try { await syncOrderFromProvider(o); synced++; } catch { /* keep going */ } }
  const dripRuns = await processDueDrips().catch(() => 0);
  // Refresh provider balances + low-balance alerts (once per provider per day).
  let providerAlerts = 0;
  const providers = await query(`SELECT p.*, t.owner_user_id, t.name AS tenant_name FROM providers p
    JOIN tenants t ON t.id=p.tenant_id WHERE p.status='active' ORDER BY p.last_checked_at NULLS FIRST LIMIT 20`);
  for (const provider of providers) {
    try {
      const res = await providerCall(provider, { action: "balance" });
      if (res.balance != null) {
        await query("UPDATE providers SET balance=$1,currency=$2,last_checked_at=now() WHERE id=$3",
          [Number(res.balance) || 0, s(res.currency) || "USD", provider.id]);
        if (Number(res.balance) < Number(provider.low_balance_threshold ?? 5)) {
          const recent = await one(`SELECT id FROM notifications WHERE user_id=$1 AND title='Provider balance low'
            AND body LIKE $2 AND created_at > now() - interval '1 day'`, [provider.owner_user_id, `%${s(provider.name)}%`]);
          if (!recent) {
            await query("INSERT INTO notifications(id,tenant_id,user_id,title,body) VALUES($1,$2,$3,'Provider balance low',$4)",
              [id(), provider.tenant_id, provider.owner_user_id,
               `${s(provider.name)} balance is ${s(res.balance)} ${s(res.currency) || "USD"} on ${s(provider.tenant_name)}. Top up the provider to avoid failed orders.`]);
            providerAlerts++;
          }
        }
      }
    } catch { /* provider_logs already recorded the error */ }
  }
  await getRates().catch(() => null);
  return { ok: true, synced, checked: open.length, dripRuns, providerAlerts };
}

// ---- Social login (OAuth) start/callback ----
// Path shape: /api/oauth/<provider>/start/<slug> and .../callback/<slug>
// (path-based, no query string, so VK trusted redirect URI matches exactly).
function oauthRedirectUri(req: NextRequest, provider: string, slug: string) {
  const proto = (req.headers.get("x-forwarded-proto") || "").split(",")[0].trim()
    || new URL(req.url).protocol.replace(":", "");
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || new URL(req.url).host;
  return `${proto}://${host}/api/oauth/${provider}/callback/${slug}`;
}
function oauthFail(req: NextRequest, slug: string, message: string) {
  const url = new URL(`/panel/${slug}/login`, req.url);
  url.searchParams.set("oauth_error", message.slice(0, 200));
  return NextResponse.redirect(url);
}
async function oauthStart(req: NextRequest, provider: OAuthProvider, slug: string) {
  const tenant = await tenantBySlug(slug).catch(() => null);
  if (!tenant) return oauthFail(req, slug, "Panel not found.");
  const cfg = oauthConfigFor(tenant, provider);
  if (!cfg.enabled || !cfg.clientId)
    return oauthFail(req, slug, `${provider} login is not enabled on this panel.`);
  if (provider === "telegram")
    return oauthFail(req, slug, "Use the Telegram button on the login page.");
  const state = token();
  const verifier = token() + token();
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  await query("DELETE FROM oauth_states WHERE expires_at < now()").catch(() => []);
  await query(`INSERT INTO oauth_states(id,state_hash,tenant_id,provider,code_verifier,expires_at)
    VALUES($1,$2,$3,$4,$5,now() + interval '10 minutes')`,
    [id(), sha256(state), tenant.id, provider, provider === "vk" ? verifier : ""]);
  const redirectUri = oauthRedirectUri(req, provider, slug);
  let authorize = "";
  if (provider === "google") {
    const q = new URLSearchParams({ client_id: cfg.clientId, redirect_uri: redirectUri,
      response_type: "code", scope: "openid email profile", state, prompt: "select_account" });
    authorize = `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
  } else if (provider === "discord") {
    const q = new URLSearchParams({ client_id: cfg.clientId, redirect_uri: redirectUri,
      response_type: "code", scope: "identify email", state });
    authorize = `https://discord.com/oauth2/authorize?${q}`;
  } else {
    const q = new URLSearchParams({ client_id: cfg.clientId, redirect_uri: redirectUri,
      response_type: "code", scope: "vkid.personal_info email", state,
      code_challenge: challenge, code_challenge_method: "S256" });
    authorize = `https://id.vk.com/authorize?${q}`;
  }
  return NextResponse.redirect(authorize);
}
async function oauthCallback(req: NextRequest, provider: OAuthProvider, slug: string) {
  const url = new URL(req.url);
  const tenant = await tenantBySlug(slug).catch(() => null);
  if (!tenant) return oauthFail(req, slug, "Panel not found.");
  try {
    const cfg = oauthConfigFor(tenant, provider);
    if (!cfg.enabled || !cfg.clientId)
      return oauthFail(req, slug, `${provider} login is not enabled on this panel.`);
    let profile: { subject: string; email?: string; emailVerified?: boolean; name?: string };
    if (provider === "telegram") {
      const params: Record<string, string> = {};
      url.searchParams.forEach((v, k) => { params[k] = v; });
      if (!verifyTelegramLogin(params, cfg.clientSecret))
        return oauthFail(req, slug, "Telegram login could not be verified. Try again.");
      profile = { subject: params.id,
        name: [params.first_name, params.last_name].filter(Boolean).join(" ") || params.username || "" };
    } else {
      const code = url.searchParams.get("code") || "";
      const state = url.searchParams.get("state") || "";
      if (url.searchParams.get("error") || !code || !state)
        return oauthFail(req, slug, "Social login was cancelled or failed. Try again.");
      const stateRows = await query(
        "DELETE FROM oauth_states WHERE state_hash=$1 AND tenant_id=$2 AND provider=$3 AND expires_at>now() RETURNING code_verifier",
        [sha256(state), tenant.id, provider]);
      if (!stateRows.length)
        return oauthFail(req, slug, "Social login link expired. Please try again.");
      const redirectUri = oauthRedirectUri(req, provider, slug);
      if (provider === "google") {
        const tok = await fetch("https://oauth2.googleapis.com/token", { method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ code, client_id: cfg.clientId, client_secret: cfg.clientSecret,
            redirect_uri: redirectUri, grant_type: "authorization_code" }) });
        const tokJson = await tok.json().catch(() => ({})) as Record<string, unknown>;
        if (!tok.ok || !tokJson.access_token) throw new Error("Google token exchange failed.");
        const info = await fetch("https://openidconnect.googleapis.com/v1/userinfo",
          { headers: { authorization: `Bearer ${s(tokJson.access_token)}` } });
        const u = await info.json().catch(() => ({})) as Record<string, unknown>;
        if (!info.ok || !u.sub) throw new Error("Google profile fetch failed.");
        profile = { subject: s(u.sub), email: s(u.email),
          emailVerified: u.email_verified === true || s(u.email_verified) === "true", name: s(u.name) };
      } else if (provider === "discord") {
        const tok = await fetch("https://discord.com/api/oauth2/token", { method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ code, client_id: cfg.clientId, client_secret: cfg.clientSecret,
            redirect_uri: redirectUri, grant_type: "authorization_code" }) });
        const tokJson = await tok.json().catch(() => ({})) as Record<string, unknown>;
        if (!tok.ok || !tokJson.access_token) throw new Error("Discord token exchange failed.");
        const info = await fetch("https://discord.com/api/users/@me",
          { headers: { authorization: `Bearer ${s(tokJson.access_token)}` } });
        const u = await info.json().catch(() => ({})) as Record<string, unknown>;
        if (!info.ok || !u.id) throw new Error("Discord profile fetch failed.");
        profile = { subject: s(u.id), email: s(u.email), emailVerified: u.verified === true,
          name: s(u.global_name) || s(u.username) };
      } else {
        const deviceId = url.searchParams.get("device_id") || "";
        const tok = await fetch("https://id.vk.com/oauth2/auth", { method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ grant_type: "authorization_code", code,
            code_verifier: s(stateRows[0].code_verifier), client_id: cfg.clientId,
            device_id: deviceId, redirect_uri: redirectUri, state }) });
        const tokJson = await tok.json().catch(() => ({})) as Record<string, unknown>;
        if (tokJson.error || !tokJson.access_token)
          throw new Error(`VK token exchange failed${tokJson.error_description ? `: ${s(tokJson.error_description)}` : "."}`);
        const info = await fetch("https://id.vk.com/oauth2/user_info", { method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ access_token: s(tokJson.access_token), client_id: cfg.clientId }) });
        const infoJson = await info.json().catch(() => ({})) as { user?: Record<string, unknown> };
        const u = infoJson.user ?? {};
        if (!u.user_id) throw new Error("VK profile fetch failed.");
        // VK does not flag email verification, so never auto-link by email.
        profile = { subject: s(u.user_id), email: s(u.email), emailVerified: false,
          name: [s(u.first_name), s(u.last_name)].filter(Boolean).join(" ") };
      }
    }
    const { session } = await oauthLoginCustomer(tenant, provider, profile);
    const res = NextResponse.redirect(new URL(`/panel/${slug}`, req.url));
    const proto = (req.headers.get("x-forwarded-proto") || "").split(",")[0].trim()
      || new URL(req.url).protocol.replace(":", "");
    res.cookies.set(customerCookie(slug), session, { httpOnly: true, sameSite: "lax", path: "/",
      maxAge: SESSION_MAX_AGE, expires: new Date(Date.now() + SESSION_MAX_AGE * 1000),
      secure: proto === "https", priority: "high" });
    return res;
  } catch (ex) {
    return oauthFail(req, slug, ex instanceof Error ? ex.message : "Social login failed. Try again.");
  }
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const earlyPath = (await ctx.params).path.join("/");
  if (earlyPath.startsWith("media/")) {
    const row = await one("SELECT mime,data_url,storage_key FROM media_assets WHERE id=$1", [earlyPath.slice(6)]).catch(() => null);
    if (!row) return new NextResponse("Not found", { status: 404 });
    const headers = { "content-type": String(row.mime || "image/png"), "cache-control": "public, max-age=31536000, immutable" };
    if (row.storage_key) { const buf = await storageGet(String(row.storage_key)); if (buf) return new NextResponse(new Uint8Array(buf), { headers }); }
    if (!row.data_url) return new NextResponse("Not found", { status: 404 });
    const b64 = String(row.data_url).split(",")[1] || "";
    return new NextResponse(Buffer.from(b64, "base64"), { headers });
  }
  try {
    const path = (await ctx.params).path.join("/");
    const url = new URL(req.url);
    if (path === "cron/sync") {
      const secret = process.env.CRON_SECRET;
      if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) throw new HttpError(401, "Bad cron secret.");
      return json(await runCron());
    }
    if (path === "verification-file") {
      // Domain verification file saved on a payment method. On a panel
      // subdomain/custom domain the proxy rewrites /<file>.txt here, so the
      // gateway finds it at the domain root exactly as it expects.
      const panelSlug = (url.searchParams.get("panel") || "").trim();
      const file = (url.searchParams.get("file") || "").trim();
      const hostParam = (url.searchParams.get("host") || "").trim();
      const tenant = panelSlug ? await tenantBySlug(panelSlug).catch(() => null)
        : hostParam ? await tenantByHost(hostParam).catch(() => null) : null;
      const row = tenant && file ? await one(
        "SELECT verification_file_content FROM payment_methods WHERE tenant_id=$1 AND verification_file_name=$2 AND verification_file_content<>'' ORDER BY sort LIMIT 1",
        [tenant.id, file]).catch(() => null) : null;
      if (!row) return new NextResponse("Not found", { status: 404, headers: { "content-type": "text/plain" } });
      return new NextResponse(String(row.verification_file_content),
        { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
    }
    if (path.startsWith("oauth/")) {
      const parts = path.split("/");
      const provider = parts[1] as OAuthProvider;
      if (!OAUTH_PROVIDERS.includes(provider) || !parts[3])
        return oauthFail(req, parts[3] || "", "Unknown social login provider.");
      if (parts[2] === "start") return oauthStart(req, provider, parts[3]);
      if (parts[2] === "callback") return oauthCallback(req, provider, parts[3]);
      return oauthFail(req, parts[3], "Unknown social login action.");
    }
    if (path.startsWith("webhooks/")) return gatewayWebhookGet(req, path.slice("webhooks/".length));
    if (path.startsWith("gateway/callback/")) return gatewayCallback(req, path.slice("gateway/callback/".length));
    if (path === "health") { await one("SELECT 1 AS ok"); return json({ ok: true, mode: isDemo() ? "demo" : "neon", storage: storageConfigured() }); }
    if (path === "me") {
      const user = await userFromSession(req.cookies.get(COOKIE)?.value);
      if (!user) return json({ user: null, demo: isDemo() });
      const panelRows = user.role === "tenant" || user.role === "owner"
        ? await query("SELECT * FROM tenants WHERE owner_user_id=$1 ORDER BY created_at", [user.id]) : [];
      const panels = [];
      for (const panel of panelRows) {
        const [today, wallet] = await Promise.all([
          one(`SELECT count(*)::int AS orders, coalesce(sum(charge),0) AS revenue FROM orders
            WHERE tenant_id=$1 AND created_at >= date_trunc('day', now())`, [panel.id]),
          platformWalletState(panel),
        ]);
        panels.push({ ...publicTenant(panel), today_orders: today?.orders ?? 0, today_revenue: today?.revenue ?? "0",
          wallet });
      }
      const topups = panels.length
        ? strip(await query(`SELECT pt.*, t.name AS panel_name, t.slug AS panel_slug FROM platform_topups pt
            JOIN tenants t ON t.id=pt.tenant_id WHERE pt.user_id=$1 ORDER BY pt.created_at DESC LIMIT 50`, [user.id]))
        : [];
      const premiumPanels = panelRows.some((p) => isPremium(p));
      return json({ user: publicUser(user), panels, demo: isDemo(), balance: await walletBalance(s(user.id)),
        panelLimit: { used: panels.length,
          unlimited: s(user.role) === "owner" || premiumPanels || Number(user.panel_limit ?? 0) >= PREMIUM_PANEL_LIMIT,
          limit: Math.max(FREE_PANEL_LIMIT, Number(user.panel_limit ?? FREE_PANEL_LIMIT) || FREE_PANEL_LIMIT) },
        activationFee: await platformSetting("activation_fee", "10"), topups,
        impersonation: await sessionInfo(req) });
    }
    if (path === "platform-stats") {
      const st = await one(`SELECT (SELECT count(*)::int FROM tenants) AS panels,
        (SELECT count(*)::int FROM users WHERE role='customer') AS customers,
        (SELECT count(*)::int FROM orders) AS orders,
        (SELECT count(*)::int FROM services WHERE status='active') AS services`);
      const topProviders = await query("SELECT id,name,url,description,category,sort FROM top_providers WHERE status='active' ORDER BY sort,name").catch(() => []);
      return json({ stats: st, activationFee: await platformSetting("activation_fee", "10"), baseDomain: baseDomain(), topProviders: strip(topProviders) });
    }
    if (path === "plans") return json({ plans: strip(await query("SELECT * FROM plans ORDER BY price_usd")) });
    if (path === "slug-check") return json(await slugAvailable(url.searchParams.get("slug") || ""));
    if (path === "domain-check") return json(await domainCheck(url.searchParams.get("domain") || ""));
    if (path === "rates") return json(await getRates());
    if (path.startsWith("panel/")) {
      const tenant = await tenantBySlug(path.slice(6));
      assertNotBlacklistedReq(req, tenant);
      const services = await query(`SELECT sv.id,sv.name,sv.description,sv.rate_per_1000,sv.min_qty,sv.max_qty,sv.avg_time,sv.kind,sv.packages,sv.delivery_mode,sv.show_stock,(SELECT count(*)::int FROM service_inventory si WHERE si.service_id=sv.id AND si.status='available') AS stock_count,c.name AS category
        FROM services sv LEFT JOIN categories c ON c.id=sv.category_id WHERE sv.tenant_id=$1 AND sv.status='active' ORDER BY c.name, sv.sort, sv.name`, [tenant.id]);
      const [stats, categories, methods] = await Promise.all([
        one(`SELECT (SELECT count(*)::int FROM orders WHERE tenant_id=$1) AS orders,
          (SELECT count(*)::int FROM users WHERE tenant_id=$1) AS customers,
          (SELECT count(*)::int FROM orders WHERE tenant_id=$1 AND status='completed') AS completed`, [tenant.id]),
        query("SELECT * FROM categories WHERE tenant_id=$1 ORDER BY sort,name", [tenant.id]),
        ensurePaymentMethods(tenant),
      ]);
      let pages = await query("SELECT id,slug,title,body,sort,kind,meta_title,meta_description,excerpt,cover_url,show_in_footer,page_type,link_url,visibility,meta_keywords,created_at,updated_at FROM tenant_pages WHERE tenant_id=$1 AND status='published' ORDER BY sort,title", [tenant.id]);
      if (SYSTEM_PAGES.some((pg) => !pages.some((row) => s(row.slug) === pg.slug))) {
        await ensureSystemPages(tenant);
        pages = await query("SELECT id,slug,title,body,sort,kind,meta_title,meta_description,excerpt,cover_url,show_in_footer,page_type,link_url,visibility,meta_keywords,created_at,updated_at FROM tenant_pages WHERE tenant_id=$1 AND status='published' ORDER BY sort,title", [tenant.id]);
      }
      return json({ tenant: publicTenant(tenant), services: strip(services), stats, categories: strip(categories),
        paymentMethods: methods.filter((m) => m.status === "active").map((m) => methodView(req, tenant, m)),
        pages: strip(pages.filter((pg) => !["customers", "hidden"].includes(s(pg.visibility || "footer")))),
        popup: await activePopup(tenant, "guest") });
    }
    if (path.startsWith("customer/")) {
      const { user, tenant } = await requireCustomer(req, path.slice(9));
      assertNotBlacklistedReq(req, tenant);
      const [orders, ledger, payments, tickets, notifications, services, referrals, dripOrders, methods] = await Promise.all([
        query("SELECT * FROM orders WHERE tenant_id=$1 AND user_id=$2 ORDER BY created_at DESC LIMIT 200", [tenant.id, user.id]),
        query("SELECT * FROM ledger WHERE user_id=$1 ORDER BY created_at DESC LIMIT 200", [user.id]),
        query("SELECT * FROM payments WHERE tenant_id=$1 AND user_id=$2 ORDER BY created_at DESC LIMIT 100", [tenant.id, user.id]),
        query("SELECT * FROM tickets WHERE tenant_id=$1 AND user_id=$2 ORDER BY created_at DESC LIMIT 100", [tenant.id, user.id]),
        query("SELECT * FROM notifications WHERE user_id=$1 ORDER BY created_at DESC LIMIT 50", [user.id]),
        query(`SELECT sv.*,(SELECT count(*)::int FROM service_inventory si WHERE si.service_id=sv.id AND si.status='available') AS stock_count,c.name AS category FROM services sv LEFT JOIN categories c ON c.id=sv.category_id WHERE sv.tenant_id=$1 AND sv.status='active' ORDER BY c.name,sv.name`, [tenant.id]),
        one("SELECT count(*)::int AS c FROM users WHERE referred_by=$1", [user.id]),
        query("SELECT * FROM drip_orders WHERE tenant_id=$1 AND user_id=$2 ORDER BY created_at DESC LIMIT 100", [tenant.id, user.id]),
        ensurePaymentMethods(tenant),
      ]);
      const spent = await one("SELECT coalesce(sum(charge),0) AS total FROM orders WHERE tenant_id=$1 AND user_id=$2 AND status<>'canceled'", [tenant.id, user.id]);
      const [favorites, referralStats, pages, affiliateWithdrawals] = await Promise.all([
        query("SELECT service_id FROM favorites WHERE tenant_id=$1 AND user_id=$2", [tenant.id, user.id]),
        one(`SELECT count(*)::int AS referrals,
          (SELECT coalesce(sum(amount),0) FROM ledger WHERE user_id=$1 AND type='referral_bonus') AS earnings
          FROM users WHERE referred_by=$1`, [user.id]),
        query("SELECT id,slug,title,body,sort,kind,meta_title,meta_description,excerpt,cover_url,show_in_footer,page_type,link_url,visibility,meta_keywords,created_at,updated_at FROM tenant_pages WHERE tenant_id=$1 AND status='published' ORDER BY sort,title", [tenant.id]),
        query("SELECT * FROM affiliate_withdrawals WHERE tenant_id=$1 AND user_id=$2 ORDER BY created_at DESC LIMIT 50", [tenant.id, user.id]).catch(() => []),
      ]);
      const msgs = tickets.length ? await query("SELECT * FROM ticket_messages WHERE ticket_id = ANY($1) ORDER BY created_at", [tickets.map((t) => t.id)]) : [];
      const guestOrders = await query("SELECT * FROM guest_orders WHERE tenant_id=$1 AND user_id=$2 ORDER BY created_at DESC LIMIT 20", [tenant.id, user.id]);
      // v9: custom prices, top-10 (only when enabled), effective discount.
      const svcSettings = parseServiceSettings(tenant.service_settings_json);
      const spentAll = await one("SELECT coalesce(sum(charge),0) AS total FROM orders WHERE tenant_id=$1 AND user_id=$2", [tenant.id, user.id]);
      const customerStatuses = await customerStatusesFor(s(tenant.id));
      const myStatus = statusForSpent(customerStatuses, Number(spentAll?.total ?? 0));
      const myDiscountPct = effectiveDiscountPct(svcSettings, Number(user.discount_pct ?? 0),
        Number(spentAll?.total ?? 0), myStatus?.discount_pct ?? 0);
      const myCustomPrices = (await query(`SELECT * FROM user_service_prices
        WHERE tenant_id=$1 AND user_id=$2 ORDER BY service_id`, [tenant.id, user.id]).catch(() => [])).map(publicCustomPrice);
      const discountInfo = {
        enabled: svcSettings.discountEnabled, myDiscountPct,
        userDiscountPct: Math.min(90, Math.max(0, Number(user.discount_pct ?? 0))),
        tierPct: discountTierPct(svcSettings, Number(spentAll?.total ?? 0)),
        tiers: svcSettings.discountEnabled ? svcSettings.discountTiers : [],
        spent: s(spentAll?.total ?? "0"),
      };
      return json({ user: publicUser(user), tenant: publicTenant(tenant), balance: await walletBalance(s(user.id)), spent: spent?.total ?? "0", guestOrders: strip(guestOrders),
        myCustomPrices, customPrices: myCustomPrices,
        topUsers: svcSettings.top10Enabled ? await topUsersFor(s(tenant.id), svcSettings.top10Sort) : [],
        customerStatuses, myStatus, mySpent: s(spentAll?.total ?? 0),
        affiliateWithdrawals: strip(affiliateWithdrawals),
        myDiscountPct, discountEnabled: svcSettings.discountEnabled,
        discountTiers: discountInfo.tiers, discountInfo,
        orders: strip(await attachDeliveries(orders)), ledger: strip(ledger), payments: strip(payments), tickets: strip(tickets), ticketMessages: strip(msgs),
        notifications: strip(notifications), services: strip(services).map((x) => { delete x.cost_per_1000; delete x.provider_id; delete x.provider_service_id; delete x.delivery_item; delete x.delivery_webhook_url; delete x.delivery_webhook_secret_enc; if (x.show_stock === false) x.stock_count = null; return x; }),
        referrals: referrals?.c ?? 0, dripOrders: strip(dripOrders),
        paymentMethods: methods.filter((m) => m.status === "active").map((m) => methodView(req, tenant, m)),
        announcementDismissed: tenant.announcement_id
          ? Boolean(await one("SELECT 1 AS x FROM announcement_dismissals WHERE user_id=$1 AND announcement_id=$2", [user.id, tenant.announcement_id]).catch(() => null))
          : false,
        favorites: favorites.map((f) => s(f.service_id)),
        referralStats, pages: strip(pages.filter((pg) => s(pg.visibility || "footer") !== "hidden")),
        impersonation: await sessionInfo(req),
        popup: await activePopup(tenant, "customer") });
    }
    if (path.startsWith("admin/")) {
      const { user: adminUser, tenant } = await requireTenantAdmin(req, path.slice(6));
      await ensureSystemPages(tenant);
      if (adminUser.role === "owner" && s(tenant.owner_user_id) !== s(adminUser.id)) {
        await audit(s(adminUser.id), s(tenant.id), "owner.admin_access", s(tenant.slug));
      }
      const [customers, providers, services, categories, orders, payments, coupons, tickets, stats, daily, methods, dripOrders] = await Promise.all([
        // Graceful if a deploy briefly runs ahead of its migration: last_seen
        // is cosmetic, it must never blank the whole admin page.
        query(`SELECT u.id,u.email,u.name,u.status,u.created_at,u.referral_code,u.discount_pct,u.totp_enabled,u.custom_fields_json,u.last_seen_at,u.last_seen_at AS last_seen,w.balance,
          (SELECT count(*)::int FROM orders o WHERE o.user_id=u.id) AS orders_count,
          (SELECT coalesce(sum(charge),0) FROM orders o WHERE o.user_id=u.id AND o.status<>'canceled') AS spent
          FROM users u LEFT JOIN wallets w ON w.user_id=u.id WHERE u.tenant_id=$1 ORDER BY u.created_at DESC LIMIT 500`, [tenant.id])
          .catch(() => query(`SELECT u.id,u.email,u.name,u.status,u.created_at,u.referral_code,u.discount_pct,u.totp_enabled,u.custom_fields_json,NULL::timestamptz AS last_seen_at,NULL::timestamptz AS last_seen,w.balance,
          (SELECT count(*)::int FROM orders o WHERE o.user_id=u.id) AS orders_count,
          (SELECT coalesce(sum(charge),0) FROM orders o WHERE o.user_id=u.id AND o.status<>'canceled') AS spent
          FROM users u LEFT JOIN wallets w ON w.user_id=u.id WHERE u.tenant_id=$1 ORDER BY u.created_at DESC LIMIT 500`, [tenant.id])),
        query("SELECT id,tenant_id,name,url,balance,currency,status,last_checked_at,created_at,priority,low_balance_threshold,last_error FROM providers WHERE tenant_id=$1 ORDER BY priority,created_at", [tenant.id]),
        query(`SELECT sv.*,(SELECT count(*)::int FROM service_inventory si WHERE si.service_id=sv.id AND si.status='available') AS stock_count,(SELECT count(*)::int FROM service_inventory si WHERE si.service_id=sv.id AND si.status='delivered') AS delivered_count,c.name AS category FROM services sv LEFT JOIN categories c ON c.id=sv.category_id WHERE sv.tenant_id=$1 ORDER BY c.name,sv.name LIMIT 1000`, [tenant.id]),
        query("SELECT * FROM categories WHERE tenant_id=$1 ORDER BY sort,name", [tenant.id]),
        query("SELECT o.*,u.email AS customer_email FROM orders o JOIN users u ON u.id=o.user_id WHERE o.tenant_id=$1 ORDER BY o.created_at DESC LIMIT 300", [tenant.id]),
        query("SELECT p.*,u.email AS customer_email FROM payments p JOIN users u ON u.id=p.user_id WHERE p.tenant_id=$1 ORDER BY p.created_at DESC LIMIT 200", [tenant.id]),
        query("SELECT * FROM coupons WHERE tenant_id=$1 ORDER BY created_at DESC", [tenant.id]),
        query("SELECT t.*,u.email AS customer_email FROM tickets t JOIN users u ON u.id=t.user_id WHERE t.tenant_id=$1 ORDER BY t.updated_at DESC LIMIT 200", [tenant.id]),
        one(`SELECT (SELECT count(*)::int FROM users WHERE tenant_id=$1) AS customers,
          (SELECT count(*)::int FROM orders WHERE tenant_id=$1) AS orders,
          (SELECT coalesce(sum(charge),0) FROM orders WHERE tenant_id=$1 AND status<>'canceled') AS revenue,
          (SELECT coalesce(sum(cost),0) FROM orders WHERE tenant_id=$1 AND status<>'canceled') AS cost,
          (SELECT coalesce(sum(amount),0) FROM payments WHERE tenant_id=$1 AND status='approved') AS deposits,
          (SELECT count(*)::int FROM payments WHERE tenant_id=$1 AND status='pending') AS pending_payments,
          (SELECT count(*)::int FROM tickets WHERE tenant_id=$1 AND status='open') AS open_tickets`, [tenant.id]),
        query(`SELECT date_trunc('day',created_at)::date AS day, count(*)::int AS orders,
            coalesce(sum(charge) FILTER (WHERE status<>'canceled'),0) AS revenue,
            coalesce(sum(cost) FILTER (WHERE status<>'canceled'),0) AS cost,
            coalesce(sum(commission_amount),0) AS commission
          FROM orders WHERE tenant_id=$1 AND created_at > now() - interval '90 days' GROUP BY 1 ORDER BY 1`, [tenant.id]),
        ensurePaymentMethods(tenant),
        query("SELECT d.*,u.email AS customer_email FROM drip_orders d JOIN users u ON u.id=d.user_id WHERE d.tenant_id=$1 ORDER BY d.created_at DESC LIMIT 200", [tenant.id]),
      ]);
      const msgs = tickets.length ? await query("SELECT * FROM ticket_messages WHERE ticket_id = ANY($1) ORDER BY created_at", [tickets.map((t) => t.id)]) : [];
      const [orderEvents, providerLogs, popups, pages, managers, topProviders, platformTx, topups, wallet, activationFee, impersonation, customPriceRows, topUsers, media, affiliateWithdrawals] = await Promise.all([
        query("SELECT * FROM order_events WHERE tenant_id=$1 ORDER BY created_at DESC LIMIT 200", [tenant.id]),
        query("SELECT * FROM provider_logs WHERE tenant_id=$1 ORDER BY created_at DESC LIMIT 50", [tenant.id]),
        query("SELECT * FROM popups WHERE tenant_id=$1 ORDER BY created_at DESC", [tenant.id]),
        query("SELECT * FROM tenant_pages WHERE tenant_id=$1 ORDER BY sort,title", [tenant.id]),
        query("SELECT * FROM tenant_managers WHERE tenant_id=$1 ORDER BY created_at", [tenant.id]),
        query("SELECT * FROM top_providers WHERE status='active' ORDER BY sort,name"),
        query("SELECT * FROM platform_transactions WHERE tenant_id=$1 ORDER BY created_at DESC LIMIT 200", [tenant.id]),
        query("SELECT * FROM platform_topups WHERE tenant_id=$1 ORDER BY created_at DESC LIMIT 50", [tenant.id]),
        platformWalletState(tenant),
        platformSetting("activation_fee", "10"),
        sessionInfo(req),
        query("SELECT * FROM user_service_prices WHERE tenant_id=$1 ORDER BY user_id,service_id", [tenant.id]).catch(() => []),
        topUsersFor(s(tenant.id), parseServiceSettings(tenant.service_settings_json).top10Sort),
        query(`SELECT id,kind,mime,coalesce(nullif(name,''),'Uploaded image') AS name,created_at,
          '/api/media/' || id AS url FROM media_assets WHERE tenant_id=$1 ORDER BY created_at DESC LIMIT 500`, [tenant.id])
          .catch(() => query(`SELECT id,kind,mime,'Uploaded image' AS name,created_at,
          '/api/media/' || id AS url FROM media_assets WHERE tenant_id=$1 ORDER BY created_at DESC LIMIT 500`, [tenant.id]).catch(() => [])),
        query(`SELECT w.*, u.email AS customer_email, u.name AS customer_name FROM affiliate_withdrawals w JOIN users u ON u.id=w.user_id WHERE w.tenant_id=$1 ORDER BY (w.status='pending') DESC, w.created_at DESC LIMIT 100`, [tenant.id]).catch(() => []),
      ]);
      const customerRows = strip(customers);
      let cannedReplies: string[] = [];
      try { cannedReplies = JSON.parse(s(tenant.canned_replies) || "[]"); } catch { cannedReplies = []; }
      let notificationMatrix: Record<string, unknown> = {};
      try { notificationMatrix = JSON.parse(s(tenant.notification_matrix) || "{}"); } catch { notificationMatrix = {}; }
      return json({ tenant: publicTenant(tenant), customers: customerRows, users: customerRows,
        customPrices: customPriceRows.map(publicCustomPrice), topUsers, media: strip(media),
        customerStatuses: await customerStatusesFor(s(tenant.id)),
        providers: strip(providers), services: strip(services).map((x) => { x.delivery_webhook_secret_set = Boolean(x.delivery_webhook_secret_enc); delete x.delivery_webhook_secret_enc; return x; }),
        categories: strip(categories), orders: strip(await attachDeliveries(orders)), payments: strip(payments), coupons: strip(coupons),
        tickets: strip(tickets), ticketMessages: strip(msgs), stats, daily: strip(daily),
        paymentMethods: methods.map((m) => methodView(req, tenant, m, true)), dripOrders: strip(dripOrders),
        ticketStats: await ticketStatsFor(s(tenant.id)),
        announcements: strip(await query("SELECT * FROM announcements WHERE tenant_id=$1 ORDER BY created_at DESC LIMIT 50", [tenant.id]).catch(() => [])),
        gateways: Object.entries(GATEWAYS).map(([gwId, g]) => ({ id: gwId, ...g })),
        gatewayOps: await gatewayOpsFor(s(tenant.id)),
        announcePrices: { ...ANNOUNCE_PRICES }, premiumPriceUsd: PREMIUM_PRICE_USD,
        activationFee, wallet,
        orderEvents: strip(orderEvents), providerLogs: strip(providerLogs), popups: strip(popups),
        pages: strip(pages), managers: strip(managers), managerPermissions: MANAGER_PERMISSIONS,
        managerRoles: MANAGER_ROLES,
        ownerPanels: await query("SELECT id,name,slug FROM tenants WHERE owner_user_id=$1 ORDER BY created_at", [tenant.owner_user_id]).catch(() => []),
        topProviders: strip(topProviders), affiliateWithdrawals: strip(affiliateWithdrawals),
        platformTx: strip(platformTx), topups: strip(topups), cannedReplies, notificationMatrix,
        integrationsConfigured: integrationsConfiguredFor(tenant),
        impersonation });
    }
    if (path === "owner/data") {
      const user = await requireUser(req);
      if (user.role !== "owner") throw new HttpError(403, "Owner access only.");
      const [tenants, plans, auditLogs, stats, platformTx, topProviders, topups, blocked, daily] = await Promise.all([
        query(`SELECT t.*,u.email AS owner_email,u.panel_limit FROM tenants t JOIN users u ON u.id=t.owner_user_id ORDER BY t.created_at DESC LIMIT 500`),
        query("SELECT * FROM plans ORDER BY price_usd"),
        query("SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 100"),
        one(`SELECT (SELECT count(*)::int FROM tenants) AS panels,(SELECT count(*)::int FROM users WHERE role='tenant') AS tenants,
          (SELECT count(*)::int FROM users WHERE role='customer') AS customers,(SELECT count(*)::int FROM orders) AS orders,
          (SELECT coalesce(sum(charge),0) FROM orders WHERE status='completed') AS volume,
          (SELECT coalesce(-sum(amount),0) FROM platform_transactions WHERE type='commission') AS commission`),
        query("SELECT * FROM platform_transactions ORDER BY created_at DESC LIMIT 200"),
        query("SELECT * FROM top_providers ORDER BY sort,name"),
        query(`SELECT pt.*, t.name AS panel_name, t.slug AS panel_slug, u.email AS owner_email
          FROM platform_topups pt JOIN tenants t ON t.id=pt.tenant_id JOIN users u ON u.id=pt.user_id
          ORDER BY pt.created_at DESC LIMIT 200`),
        query("SELECT * FROM blocked_identities ORDER BY created_at DESC"),
        query(`SELECT date_trunc('day',created_at)::date AS day, count(*)::int AS orders,
            coalesce(sum(charge) FILTER (WHERE status='completed'),0) AS gmv,
            coalesce(sum(commission_amount),0) AS commission
          FROM orders WHERE created_at > now() - interval '90 days' GROUP BY 1 ORDER BY 1`),
      ]);
      const tenantViews = [];
      for (const t of tenants) tenantViews.push({ ...publicTenant(t), owner_email: t.owner_email,
        panel_limit: t.panel_limit, wallet: await platformWalletState(t) });
      return json({ tenants: tenantViews,
        plans: strip(plans), audit: strip(auditLogs), stats, platformTx: strip(platformTx),
        topProviders: strip(topProviders), topups: strip(topups), blocked: strip(blocked), daily: strip(daily),
        activationFee: await platformSetting("activation_fee", "10"),
        trialOrderLimit: await platformSetting("trial_order_limit", "10"),
        lowWalletThreshold: await platformSetting("low_wallet_threshold", "2"),
        baseDomain: baseDomain(), impersonation: await sessionInfo(req) });
    }
    throw new HttpError(404, "Not found.");
  } catch (e) { return errorJson(e); }
}

function errorJson(e: unknown) {
  if (e instanceof HttpError) return json({ error: e.message }, e.status);
  console.error(e);
  const raw = e instanceof Error ? e.message : "";
  const friendly = /failed to fetch|fetch failed|network/i.test(raw)
    ? "Could not reach the other server. Check the URL is correct and try again in a minute."
    : /abort/i.test(raw) ? "That took too long and timed out. Try again in a minute."
    : "Something went wrong on our side. Try again; if it keeps happening, note the time and contact support.";
  return json({ error: friendly }, 500);
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  try {
    const path = (await ctx.params).path.join("/");
    if (path.startsWith("webhooks/")) return gatewayWebhook(req, path.slice("webhooks/".length));
    if (path.startsWith("gateway/callback/")) return gatewayCallback(req, path.slice("gateway/callback/".length));
    const ct = req.headers.get("content-type") || "";
    let body: Record<string, unknown> = {};
    if (ct.includes("application/json")) body = await req.json().catch(() => ({}));
    else if (ct.includes("form")) { const f = await req.formData(); f.forEach((v, k) => { body[k] = String(v); }); }

    if (path === "v2") return panelApi(req, body);
    if (path === "admin-api") return adminApi(req, body);
    if (path === "popup-event") {
      const tenant = await tenantBySlug(s(body.slug));
      const col = { view: "views", dismiss: "dismissals", click: "clicks" }[s(body.event) as "view" | "dismiss" | "click"];
      if (!col || !s(body.popupId)) return json({ ok: true });
      await query(`UPDATE popups SET ${col}=${col}+1,updated_at=now() WHERE id=$1 AND tenant_id=$2`, [s(body.popupId), tenant.id]);
      return json({ ok: true });
    }
    if (path === "guest-order") {
      const tenant = await tenantBySlug(s(body.slug));
      assertNotBlacklistedReq(req, tenant);
      if (!tenant.guest_order_enabled) throw new HttpError(403, "Guest ordering is not enabled on this panel. Register free instead.");
      const svc = await one("SELECT * FROM services WHERE id=$1 AND tenant_id=$2 AND status='active'", [s(body.serviceId), tenant.id]);
      if (!svc) throw new HttpError(404, "Service not found on this panel.");
      const qty = Math.floor(Number(body.quantity));
      if (!Number.isFinite(qty) || qty < Number(svc.min_qty) || qty > Number(svc.max_qty))
        throw new HttpError(400, `Quantity must be between ${svc.min_qty} and ${svc.max_qty}.`);
      if (svc.kind !== "auto" && !s(body.link).trim()) throw new HttpError(400, "Enter the link / username.");
      if (svc.kind === "auto" && (s(svc.delivery_mode) || "inventory") === "inventory") {
        const counts = await inventoryCounts(s(tenant.id), s(svc.id));
        if (counts.available < qty)
          throw new HttpError(409, counts.available === 0 ? "Out of stock. This item is sold out." : `Only ${counts.available} left in stock.`);
      }
      const methods = await ensurePaymentMethods(tenant);
      const method = methods.find((m) => s(m.name) === s(body.method) && m.status === "active" && ["manual", "custom"].includes(s(m.gateway || "manual")));
      if (!method) throw new HttpError(400, "Pick a manual payment method for guest order proof.");
      if (s(body.proof).trim().length < 4) throw new HttpError(400, "Paste your transaction ID / proof.");
      const charge = svc.kind === "custom" ? Number(svc.rate_per_1000)
        : svc.kind === "auto" ? Number(svc.rate_per_1000) * qty
        : Number(svc.rate_per_1000) * qty / 1000;
      if (Number(method.min_amount ?? 0) > 0 && charge < Number(method.min_amount))
        throw new HttpError(400, `Minimum payment for ${s(method.name)} is $${Number(method.min_amount).toFixed(2)}.`);
      if (Number(method.max_amount ?? 0) > 0 && charge > Number(method.max_amount))
        throw new HttpError(400, `Maximum payment for ${s(method.name)} is $${Number(method.max_amount).toFixed(2)}.`);
      if (Number(method.min_total_amount ?? 0) > 0
          && paymentQuote(method, charge).payable < Number(method.min_total_amount))
        throw new HttpError(400, `Minimum total payment for ${s(method.name)} is $${Number(method.min_total_amount).toFixed(2)} including any extra fee.`);
      const tempPassword = "Guest-" + token().slice(0, 10) + "!";
      const signup = await signupCustomer(s(tenant.slug), s(body.email), s(body.name), tempPassword, undefined, { customFields: body.customFields ?? body.custom_fields, skipCustomFieldValidation: true });
      const paymentId = id(); const guestId = id();
      const guestQuote = await assertPaymentOptions(tenant, signup.user as Row, method, charge);
      await query(`INSERT INTO payments(id,tenant_id,user_id,method,amount,proof,reference,payable_amount,bonus_pct,fee_amount)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,0,$9)`,
        [paymentId, tenant.id, signup.user.id, s(method.name), charge.toFixed(6), s(body.proof).trim(), `pay:${paymentId}`,
         guestQuote.payable.toFixed(6), guestQuote.fee.toFixed(6)]);
      await query(`INSERT INTO guest_orders(id,tenant_id,user_id,service_id,service_name,link,quantity,charge,payment_id)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [guestId, tenant.id, signup.user.id, svc.id, svc.name, s(body.link).trim() || "Auto delivery", qty, charge.toFixed(6), paymentId]);
      const owner = await one("SELECT owner_user_id FROM tenants WHERE id=$1", [tenant.id]);
      if (owner) await query("INSERT INTO notifications(id,tenant_id,user_id,title,body) VALUES($1,$2,$3,'Guest order payment to review',$4)",
        [id(), tenant.id, owner.owner_user_id, `$${charge.toFixed(2)} guest order: ${s(svc.name)}`]);
      return json({ ok: true, tempPassword, charge: charge.toFixed(6),
        message: "Guest order saved and payment proof submitted. Save your temporary password, log in, and confirm the order after admin approves payment." },
        200, signup.session, req, customerCookie(s(body.slug)));
    }
    if (path === "cron/sync") {
      const secret = process.env.CRON_SECRET;
      if (secret && req.headers.get("authorization") !== `Bearer ${secret}` && body.secret !== secret) throw new HttpError(401, "Bad cron secret.");
      return json(await runCron());
    }
    if (path === "auth/signup") { const r = await signupPlatform(s(body.email), s(body.name), s(body.password)); const { session, ...rest } = r; return json(rest, 200, session, req); }
    if (path === "auth/signup-customer") { assertNotBlacklistedReq(req, await tenantBySlug(s(body.slug))); const r = await signupCustomer(s(body.slug), s(body.email), s(body.name), s(body.password), s(body.ref), { customFields: body.customFields ?? body.custom_fields }); const { session, ...rest } = r; return json(rest, 200, session, req, customerCookie(s(body.slug))); }
    if (path === "auth/login") { if (body.slug) assertNotBlacklistedReq(req, await tenantBySlug(s(body.slug))); const r = await login(body.slug ? s(body.slug) : null, s(body.email), s(body.password), s(body.totpCode), s(body.challenge)); const { session, ...rest } = r;
      if (r.requires2fa) return json(rest); // no session cookie until code step passes
      return json(rest, 200, session, req, body.slug ? customerCookie(s(body.slug)) : COOKIE); }
    if (path === "auth/logout") { const name = body.slug ? customerCookie(s(body.slug)) : COOKIE;
      await logout(req.cookies.get(name)?.value); return json({ ok: true }, 200, null, req, name); }
    if (path === "contact") {
      if (!s(body.email).includes("@") || s(body.message).trim().length < 5) throw new HttpError(400, "Enter your email and a short message.");
      const owners = await query("SELECT id FROM users WHERE role='owner'");
      for (const o of owners) await query("INSERT INTO notifications(id,user_id,title,body) VALUES($1,$2,$3,$4)",
        [id(), o.id, `Contact: ${s(body.subject) || "Website message"}`, `${s(body.name)} <${s(body.email)}>: ${s(body.message)}`]);
      return json({ ok: true, message: "Message sent. We reply by email." });
    }
    if (path === "panels") {
      const user = await requireUser(req);
      if (user.role === "customer") throw new HttpError(403, "Create a platform account to build your own panel.");
      return json({ panel: await createPanel(user, body) });
    }
    if (path === "action") {
      const result = await runAction(req, body);
      const session = typeof result.__session === "string" ? result.__session : undefined;
      const cookieName = typeof result.__cookie === "string" ? result.__cookie : COOKIE;
      const { __session: _drop, __cookie: _dropCookie, ...rest } = result;
      return json(rest, 200, session, req, cookieName);
    }
    throw new HttpError(404, "Not found.");
  } catch (e) { return errorJson(e); }
}

/** Enforce a method's SocPanel options server-side: minimum total payment
 *  (payable incl. extra fee), per-payment min/max and the customer's daily
 *  limit for this method. Returns the quote (fee/payable/bonus/credit). */
async function assertPaymentOptions(tenant: Row, user: Row, method: Row, amount: number) {
  const quote = paymentQuote(method, amount);
  const cur = user.currency || tenant.currency;
  if (Number(method.min_total_amount ?? 0) > 0 && quote.payable < Number(method.min_total_amount))
    throw new HttpError(400, `Minimum total payment for ${s(method.name)} is ${await moneyFor(cur, Number(method.min_total_amount))} including any extra fee. Increase the amount.`);
  if (Number(method.daily_limit ?? 0) > 0) {
    const used = await one(`SELECT coalesce(sum(amount),0) AS total FROM payments
      WHERE tenant_id=$1 AND user_id=$2 AND method=$3 AND status IN ('pending','approved')
        AND created_at >= date_trunc('day', now())`, [tenant.id, user.id, s(method.name)]);
    const usedToday = Number(used?.total ?? 0);
    if (usedToday + amount > Number(method.daily_limit))
      throw new HttpError(400, `Daily limit for ${s(method.name)} is ${await moneyFor(cur, Number(method.daily_limit))}. You already used ${await moneyFor(cur, usedToday)} today, so you can add at most ${await moneyFor(cur, Math.max(0, Number(method.daily_limit) - usedToday))} more today.`);
  }
  return quote;
}

async function runAction(req: NextRequest, b: Record<string, unknown>): Promise<Record<string, unknown>> {
  const action = s(b.action); const slug = s(b.slug);
  if (action === "auth.stop-impersonation") {
    const info = await sessionInfo(req);
    if (!info?.impersonator_id) throw new HttpError(400, "You are not in a login-as session.");
    const current = await userFromSession(req.cookies.get(s(info.cookie_name) || COOKIE)?.value) ?? await requireUser(req);
    await audit(s(info.impersonator_id), s(current.tenant_id) || null, "impersonation.stop", s(current.email));
    const raw = req.cookies.get(s(info.cookie_name) || COOKIE)?.value;
    if (raw) await query("DELETE FROM sessions WHERE token_hash=$1", [sha256(raw)]);
    return { ok: true, redirect: s(info.return_path) || "/dashboard",
      __session: await makeSessionFor(s(info.impersonator_id)) };
  }
  // Customer actions
  if (action.startsWith("c.")) {
    const { user, tenant } = await requireCustomer(req, slug);
    assertNotBlacklistedReq(req, tenant);
    const tid = s(tenant.id); const uid = s(user.id);
    switch (action) {
      case "c.order": {
        const order = await placeOrder({ tenant, userId: uid, serviceId: s(b.serviceId), link: s(b.link), quantity: Number(b.quantity), idempotencyKey: s(b.idempotencyKey) || token(), note: s(b.note) });
        return { order, balance: await walletBalance(uid) };
      }
      case "c.mass-order": {
        const lines = s(b.lines).split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 100);
        if (!lines.length) throw new HttpError(400, "Paste at least one line: service_id|link|quantity");
        const results: Record<string, unknown>[] = [];
        for (let i = 0; i < lines.length; i++) {
          const [serviceId, link, qty] = lines[i].split("|").map((x) => x?.trim());
          try {
            const o = await placeOrder({ tenant, userId: uid, serviceId: serviceId || "", link: link || "", quantity: Number(qty), idempotencyKey: sha256(`${uid}:${s(b.idempotencyKey)}:${i}:${lines[i]}`) });
            results.push({ line: i + 1, ok: true, order: o.id, charge: o.charge, status: o.status });
          } catch (e) { results.push({ line: i + 1, ok: false, error: e instanceof Error ? e.message : "Failed" }); }
        }
        return { results, balance: await walletBalance(uid) };
      }
      case "c.drip-order": {
        const drip = await createDripOrder({ tenant, userId: uid, serviceId: s(b.serviceId), link: s(b.link),
          totalQuantity: Number(b.totalQuantity), runs: Number(b.runs), intervalMinutes: Number(b.intervalMinutes),
          idempotencyKey: s(b.idempotencyKey) || token(), note: s(b.note) });
        return { drip, balance: await walletBalance(uid),
          message: `Drip-feed started: ${drip.total_quantity} in ${drip.runs} runs. Each run is charged when it starts; first run already placed.` };
      }
      case "c.drip-status": {
        const status = ["paused", "canceled", "active"].includes(s(b.status)) ? s(b.status) : "";
        if (!status) throw new HttpError(400, "Pick pause, resume or cancel.");
        const rows = await query("UPDATE drip_orders SET status=$1, next_run_at=now(), updated_at=now() WHERE id=$2 AND tenant_id=$3 AND user_id=$4 AND status<>'completed' RETURNING *",
          [status, s(b.dripId), tid, uid]);
        if (!rows.length) throw new HttpError(404, "Drip-feed order not found.");
        return { drip: rows[0] };
      }
      case "c.add-funds": {
        const amount = Number(b.amount);
        if (!Number.isFinite(amount) || amount <= 0 || amount > 100000) throw new HttpError(400, "Enter a valid amount (example: 10).");
        const methods = await ensurePaymentMethods(tenant);
        const method = methods.find((m) => (s(m.name) === s(b.method) || s(m.id) === s(b.methodId)) && m.status === "active");
        if (!method) throw new HttpError(400, "Pick an active payment method.");
        const allowedCountries = s(method.countries).split(",").map((c) => c.trim().toUpperCase()).filter(Boolean);
        if (allowedCountries.length) {
          const country = clientCountry(req);
          if (country && !allowedCountries.includes(country))
            throw new HttpError(400, "This payment method is not available in your country.");
        }
        const minDeposit = Math.max(Number(tenant.min_deposit ?? 0), Number(method.min_amount ?? 0));
        if (amount < minDeposit) throw new HttpError(400, `Minimum deposit for ${s(method.name)} is ${await moneyFor(user.currency || tenant.currency, minDeposit)}.`);
        if (Number(method.max_amount ?? 0) > 0 && amount > Number(method.max_amount))
          throw new HttpError(400, `Maximum deposit for ${s(method.name)} is ${await moneyFor(user.currency || tenant.currency, Number(method.max_amount))}.`);
        const quote = await assertPaymentOptions(tenant, user, method, amount);
        const gateway = s(method.gateway || "manual");
        const rawProof = s(b.proof).trim();
        const txnId = (s(b.txnId ?? b.transactionId ?? b.txn_id).trim()
          || (rawProof.startsWith("data:") ? "" : rawProof)).slice(0, 200);
        // Uploaded proof images arrive as data URLs: keep them whole
        // (customer UI caps the file at 2 MB) instead of truncating the
        // image into a broken proof the admin cannot open.
        const proof = rawProof.startsWith("data:image/")
          ? rawProof.slice(0, 3000000) : rawProof.slice(0, 4000);
        const promoCode = s(b.promoCode).trim().toUpperCase();
        if (promoCode) {
          const coupon = await one("SELECT * FROM coupons WHERE tenant_id=$1 AND code=$2 AND status='active' AND kind='deposit_bonus'", [tid, promoCode]);
          if (!coupon) throw new HttpError(400, "Deposit promocode not found or inactive.");
          if (amount < Number(coupon.min_amount ?? 0)) throw new HttpError(400, `Promocode needs a deposit of at least ${await moneyFor(user.currency || tenant.currency, Number(coupon.min_amount))}.`);
          if (coupon.expires_at && new Date(s(coupon.expires_at)) < new Date()) throw new HttpError(400, "Promocode has expired.");
        }
        const idemKey = s(b.idempotencyKey).trim().slice(0, 120) || null;
        if (idemKey) {
          const existingPay = await one("SELECT * FROM payments WHERE tenant_id=$1 AND user_id=$2 AND idempotency_key=$3", [tid, uid, idemKey]).catch(() => null);
          if (existingPay) return { ok: true, paymentId: existingPay.id, gateway: s(existingPay.gateway),
            checkoutUrl: s(existingPay.checkout_url) || null, redirectUrl: s(existingPay.checkout_url) || null,
            duplicate: true, message: existingPay.status === "approved"
              ? "This payment was already credited." : "This payment is already in progress — no duplicate was created." };
        }
        const pid = id();
        const gwCfg = gatewayConfig(method);
        await query(`INSERT INTO payments(id,tenant_id,user_id,method,amount,proof,reference,promo_code,gateway,txn_id,idempotency_key,gateway_mode,payable_amount,bonus_pct,fee_amount)
          VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
          [pid, tid, uid, s(method.name), amount.toFixed(6), proof, `pay:${pid}`, promoCode, gateway, txnId, idemKey, gwCfg.mode || "live",
           quote.payable.toFixed(6), quote.bonusPct, quote.fee.toFixed(6)]);
        let manualNote = "";
        // Instant / signed-form gateways: customer has not paid yet, so
        // txn-id/proof requirements apply to the manual proof flow only.
        if (gateway !== "manual" && gateway !== "custom") {
          try {
            const checkout = await createGatewayCheckout(req, tenant, user, method, pid, quote.payable);
            if (!checkout.manual) {
              return { ok: true, paymentId: pid, gateway, amount, payableAmount: quote.payable,
                feeAmount: quote.fee, bonusPct: quote.bonusPct, creditAmount: quote.credit,
                checkoutUrl: checkout.url ?? null, redirectUrl: checkout.url ?? null,
                form: checkout.form ?? null, sdk: checkout.sdk ?? null, instructions: checkout.instructions ?? null,
                message: checkout.message };
            }
            // No usable keys: fall through to pending-proof flow below.
            manualNote = checkout.instructions || "";
          } catch (e) {
            await query("UPDATE payments SET status='rejected',reviewed_at=now() WHERE id=$1", [pid]);
            throw e;
          }
        }
        if (method.require_txn_id && !txnId) {
          await query("DELETE FROM payments WHERE id=$1", [pid]);
          throw new HttpError(400, `Enter the transaction ID for ${s(method.name)} so admin can verify your payment.`);
        }
        if (method.require_proof && proof.length < 4) {
          await query("DELETE FROM payments WHERE id=$1", [pid]);
          throw new HttpError(400, `Paste your payment proof (transaction ID / reference) for ${s(method.name)} so admin can verify.`);
        }
        const owner = await one("SELECT owner_user_id FROM tenants WHERE id=$1", [tid]);
        if (owner) await query("INSERT INTO notifications(id,tenant_id,user_id,title,body) VALUES($1,$2,$3,'New payment to review',$4)", [id(), tid, owner.owner_user_id, `$${amount} via ${s(method.name)}${txnId ? ` (txn ${txnId})` : ""}`]);
        return { ok: true, paymentId: pid, gateway, amount, payableAmount: quote.payable,
          feeAmount: quote.fee, bonusPct: quote.bonusPct, creditAmount: quote.credit,
          instructions: manualNote || s(method.instructions) || null,
          message: quote.fee > 0
            ? `Payment submitted. You pay ${await moneyFor(user.currency || tenant.currency, quote.payable)} in total (includes ${await moneyFor(user.currency || tenant.currency, quote.fee)} extra fee); ${await moneyFor(user.currency || tenant.currency, quote.credit)} credits after admin verifies it.`
            : "Payment submitted. Balance is credited after admin verifies it." };
      }
      case "c.ticket": {
        if (s(b.subject).trim().length < 3 || s(b.message).trim().length < 3) throw new HttpError(400, "Write a subject and message.");
        const ticketId = id();
        const category = ["general", "order", "payment", "account", "technical"].includes(s(b.category)) ? s(b.category) : "general";
        const priority = ["low", "normal", "high", "urgent"].includes(s(b.priority)) ? s(b.priority) : "normal";
        await query("INSERT INTO tickets(id,tenant_id,user_id,subject,order_id,category,priority,last_message_at) VALUES($1,$2,$3,$4,$5,$6,$7,now())",
          [ticketId, tid, uid, s(b.subject).trim(), s(b.orderId) || null, category, priority]);
        await query("INSERT INTO ticket_messages(id,ticket_id,tenant_id,author_id,author_role,body) VALUES($1,$2,$3,$4,'customer',$5)", [id(), ticketId, tid, uid, s(b.message).trim()]);
        const ownerRow = await one("SELECT owner_user_id FROM tenants WHERE id=$1", [tid]);
        if (ownerRow) await query("INSERT INTO notifications(id,tenant_id,user_id,title,body) VALUES($1,$2,$3,'New ticket',$4)", [id(), tid, ownerRow.owner_user_id, s(b.subject).trim()]);
        return { ok: true, ticketId };
      }
      case "c.ticket-reply": {
        if (!s(b.message).trim()) throw new HttpError(400, "Write a message first.");
        const t = await one("SELECT * FROM tickets WHERE id=$1 AND tenant_id=$2 AND user_id=$3", [s(b.ticketId), tid, uid]);
        if (!t) throw new HttpError(404, "Ticket not found.");
        const msgId = id();
        await query("INSERT INTO ticket_messages(id,ticket_id,tenant_id,author_id,author_role,body) VALUES($1,$2,$3,$4,'customer',$5)", [msgId, t.id, tid, uid, s(b.message).trim()]);
        // Replying reopens a solved/closed ticket.
        await query("UPDATE tickets SET status='open',solved_at=NULL,last_message_at=now(),updated_at=now() WHERE id=$1", [t.id]);
        return { ok: true, messageId: msgId, status: "open" };
      }
      case "c.poll": {
        const [unread, latestMsg, latestNotif] = await Promise.all([
          one("SELECT count(*)::int AS c FROM notifications WHERE user_id=$1 AND is_read=false", [uid]),
          one(`SELECT m.id, m.ticket_id, m.created_at FROM ticket_messages m
            JOIN tickets t ON t.id=m.ticket_id WHERE t.tenant_id=$1 AND t.user_id=$2
            ORDER BY m.created_at DESC LIMIT 1`, [tid, uid]).catch(() => null),
          one("SELECT id,created_at FROM notifications WHERE user_id=$1 ORDER BY created_at DESC LIMIT 1", [uid]),
        ]);
        const pub = publicTenant(tenant);
        return { ok: true, unreadNotifications: Number(unread?.c ?? 0),
          latestNotificationId: latestNotif?.id ?? null,
          latestTicketMessageId: latestMsg?.id ?? null, latestTicketId: latestMsg?.ticket_id ?? null,
          latestTicketMessageAt: latestMsg?.created_at ?? null,
          balance: await walletBalance(uid),
          announcementId: pub.announcement ? (tenant.announcement_id ?? null) : null,
          announcement: pub.announcement, announcementExpiresAt: tenant.announcement_expires_at ?? null };
      }
      case "c.announcement-dismiss": {
        const annId = s(b.announcementId) || s(tenant.announcement_id);
        if (!annId) return { ok: true };
        await query(`INSERT INTO announcement_dismissals(user_id,announcement_id) VALUES($1,$2)
          ON CONFLICT DO NOTHING`, [uid, annId]).catch(() => []);
        return { ok: true };
      }
      case "c.coupon": {
        const code = s(b.code).trim().toUpperCase();
        const coupon = await one("SELECT * FROM coupons WHERE tenant_id=$1 AND code=$2 AND status='active'", [tid, code]);
        if (!coupon) throw new HttpError(404, "Coupon not found or inactive.");
        if (coupon.kind === "deposit_bonus") throw new HttpError(400, "This is a deposit promocode — enter it in Add funds with your payment.");
        if (coupon.expires_at && new Date(s(coupon.expires_at)) < new Date()) throw new HttpError(400, "This coupon has expired.");
        if (Number(coupon.used_count) >= Number(coupon.max_uses)) throw new HttpError(400, "This coupon is fully used.");
        try { await query("INSERT INTO coupon_redemptions(coupon_id,user_id) VALUES($1,$2)", [coupon.id, uid]); }
        catch { throw new HttpError(400, "You already used this coupon."); }
        await query("UPDATE coupons SET used_count=used_count+1 WHERE id=$1", [coupon.id]);
        const balance = await adjustBalance(tid, uid, s(coupon.amount), `Coupon ${code}`, `coupon:${s(coupon.id)}:${uid}`);
        return { ok: true, balance, message: `${await moneyFor(user.currency || tenant.currency, s(coupon.amount))} coupon credited.` };
      }
      case "c.order-cancel": {
        const o = await one("SELECT * FROM orders WHERE id=$1 AND tenant_id=$2 AND user_id=$3", [s(b.orderId), tid, uid]);
        if (!o) throw new HttpError(404, "Order not found.");
        const svcToggle = await one("SELECT cancel_enabled FROM services WHERE id=$1", [o.service_id]);
        if (svcToggle && svcToggle.cancel_enabled === false) throw new HttpError(400, "Cancel is disabled for this service. Open a ticket for help.");
        if (o.provider_order_id) {
          const svc = await one("SELECT provider_id FROM services WHERE id=$1", [o.service_id]);
          const provider = svc?.provider_id ? await one("SELECT * FROM providers WHERE id=$1 AND tenant_id=$2", [svc.provider_id, tid]) : null;
          if (provider) {
            const res = await providerCall(provider, { action: "cancel", order: s(o.provider_order_id) });
            const synced = await syncOrderFromProvider(o).catch(() => o);
            return { order: synced, provider: res, balance: await walletBalance(uid) };
          }
        }
        if (!["pending", "needs_review"].includes(s(o.status))) throw new HttpError(400, "This order already started. Open a ticket and admin will check.");
        return { order: await refundOrder(tid, s(o.id), "full"), balance: await walletBalance(uid) };
      }
      case "c.order-refill": {
        const o = await one("SELECT * FROM orders WHERE id=$1 AND tenant_id=$2 AND user_id=$3", [s(b.orderId), tid, uid]);
        if (!o) throw new HttpError(404, "Order not found.");
        const svcRefill = await one("SELECT refill_enabled FROM services WHERE id=$1", [o.service_id]);
        if (svcRefill && svcRefill.refill_enabled === false) throw new HttpError(400, "Refill is disabled for this service. Open a ticket for help.");
        if (!o.provider_order_id) throw new HttpError(400, "Refill is only available on provider orders. Open a ticket for manual help.");
        await logOrderEvent(tid, s(o.id), "refill_requested", "Customer requested refill", uid);
        const svc = await one("SELECT provider_id FROM services WHERE id=$1", [o.service_id]);
        const provider = svc?.provider_id ? await one("SELECT * FROM providers WHERE id=$1 AND tenant_id=$2", [svc.provider_id, tid]) : null;
        if (!provider) throw new HttpError(400, "Provider is no longer connected. Open a ticket.");
        return { provider: await providerCall(provider, { action: "refill", order: s(o.provider_order_id) }) };
      }
      case "c.notif-read": await query("UPDATE notifications SET is_read=true WHERE user_id=$1", [uid]); return { ok: true };
      case "c.profile": {
        // Email change: validated, unique within this panel's scope, and
        // requires the current password. There is no email-confirmation
        // mailer for customers yet, so the saved email becomes the login
        // immediately (the UI says this plainly — no fake "confirm" state).
        const nextEmail = s(b.email).trim().toLowerCase();
        let emailChanged = false;
        if (nextEmail && nextEmail !== s(user.email).toLowerCase()) {
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) throw new HttpError(400, "Enter a valid email address.");
          if (!verifyPassword(s(b.currentPassword), s(user.password_hash)))
            throw new HttpError(400, "Enter your current password to change your email.");
          const clash = await one("SELECT id FROM users WHERE scope_key=$1 AND lower(email)=lower($2) AND id<>$3",
            [s(user.scope_key), nextEmail, uid]);
          if (clash) throw new HttpError(400, "That email is already used on this panel.");
          emailChanged = true;
        }
        const nextName = s(b.name).trim().slice(0, 120) || s(user.name);
        await query("UPDATE users SET name=$1,currency=$2,language=$3,email=$4 WHERE id=$5",
          [nextName, b.currency === undefined ? s(user.currency) || "USD" : s(b.currency) || "USD",
           b.language === undefined ? s(user.language) || "en" : s(b.language) || "en",
           emailChanged ? nextEmail : user.email, uid]);
        const freshUser = await one("SELECT * FROM users WHERE id=$1", [uid]);
        return { ok: true, emailChanged, email: emailChanged ? nextEmail : user.email,
          user: freshUser ? publicUser(freshUser) : null, name: nextName,
          message: emailChanged ? "Email saved. Use it to log in from now on." : "Profile saved." };
      }
      case "c.api-key": {
        const key = "pf_" + token();
        await query("UPDATE users SET api_key_hash=$1 WHERE id=$2", [sha256(key), uid]);
        return { apiKey: key, message: "Copy it now — it is shown once and stored hashed." };
      }
      case "c.change-password": {
        // Old password is verified whenever provided (the settings UI
        // always sends it); revokeSessions signs out every other session,
        // keeping only the current panel cookie session alive.
        if (s(b.current) && !verifyPassword(s(b.current), s(user.password_hash)))
          throw new HttpError(400, "Old password is wrong.");
        if (!s(b.current)) throw new HttpError(400, "Enter your old password.");
        if (s(b.next).length < 8) throw new HttpError(400, "New password must be at least 8 characters.");
        await query("UPDATE users SET password_hash=$1 WHERE id=$2", [hashPassword(s(b.next)), uid]);
        let revoked = 0;
        if (b.revokeSessions === true || b.revokeSessions === "true") {
          const raw = req.cookies.get(customerCookie(slug))?.value ?? req.cookies.get(COOKIE)?.value;
          const rows = raw
            ? await query("DELETE FROM sessions WHERE user_id=$1 AND token_hash<>$2 RETURNING token_hash", [uid, sha256(raw)])
            : await query("DELETE FROM sessions WHERE user_id=$1 RETURNING token_hash", [uid]);
          revoked = rows.length;
        }
        await audit(uid, tid, "customer.password_changed", revoked ? `revoked ${revoked} other session(s)` : "");
        return { ok: true, revokedSessions: revoked,
          message: revoked ? `Password changed. ${revoked} other session(s) signed out.` : "Password changed." };
      }
      case "c.favorite": {
        const svc = await one("SELECT id FROM services WHERE id=$1 AND tenant_id=$2", [s(b.serviceId), tid]);
        if (!svc) throw new HttpError(404, "Service not found.");
        if (b.favorite) await query("INSERT INTO favorites(tenant_id,user_id,service_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING", [tid, uid, svc.id]);
        else await query("DELETE FROM favorites WHERE user_id=$1 AND service_id=$2", [uid, svc.id]);
        return { ok: true, favorite: Boolean(b.favorite) };
      }
      case "c.affiliate-withdraw": {
        const w = await requestAffiliateWithdrawal({ tenant, userId: uid,
          amount: Number(b.amount), payoutSystem: s(b.payoutSystem), details: s(b.details) });
        return { ok: true, withdrawal: w, message: "Withdrawal request sent. Admin will review it." };
      }
      case "c.guest-order-confirm": {
        const guest = await one("SELECT * FROM guest_orders WHERE id=$1 AND tenant_id=$2 AND user_id=$3", [s(b.guestOrderId), tid, uid]);
        if (!guest) throw new HttpError(404, "Guest order not found.");
        if (guest.status === "placed") return { ok: true, orderId: guest.order_id, message: "Guest order already placed." };
        if (guest.status !== "ready") throw new HttpError(400, "Payment is not approved yet. Confirm after admin approves your proof.");
        const order = await placeOrder({ tenant, userId: uid, serviceId: s(guest.service_id), link: s(guest.link),
          quantity: Number(guest.quantity), idempotencyKey: `guest:${s(guest.id)}`, note: "Guest/fast order" });
        await query("UPDATE guest_orders SET status='placed',order_id=$1,updated_at=now() WHERE id=$2", [order.id, guest.id]);
        return { ok: true, order, balance: await walletBalance(uid), message: "Guest order placed." };
      }
      case "c.gateway-verify": {
        const payment = await one("SELECT * FROM payments WHERE id=$1 AND tenant_id=$2 AND user_id=$3", [s(b.paymentId), tid, uid]);
        if (!payment) throw new HttpError(404, "Payment not found.");
        if (payment.status === "approved") return { ok: true, balance: await walletBalance(uid), message: "Already credited." };
        if (s(payment.gateway) === "paypal") {
          await capturePayPalPayment(tenant, payment);
          return { ok: true, balance: await walletBalance(uid), message: "PayPal payment verified and credited." };
        }
        if (["razorpay", "cryptomus", "binance_pay", "phonepe", "upi_gateway", "coingate", "flutterwave", "mercadopago",
          "square", "paddle", "mollie", "xendit", "midtrans", "sslcommerz", "bkash"].includes(s(payment.gateway))) {
          const credited = await verifyGatewayPayment(tenant, payment);
          return { ok: true, credited, balance: await walletBalance(uid),
            message: credited ? "Payment verified and credited." : "Gateway has not confirmed this payment yet. Refresh in a minute; credit is automatic and exactly once." };
        }
        return { ok: true, message: "Waiting for gateway webhook confirmation. Refresh in a minute; credit is automatic and exactly once." };
      }
      case "c.totp-setup": {
        if (!verifyPassword(s(b.password), s(user.password_hash))) throw new HttpError(400, "Password is wrong.");
        const secret = newTotpSecret();
        await query("UPDATE users SET totp_secret_enc=$1,totp_enabled=false WHERE id=$2", [encryptSecret(secret), uid]);
        return { ok: true, secret, otpauth: `otpauth://totp/${encodeURIComponent(s(tenant.name))}:${encodeURIComponent(s(user.email))}?secret=${secret}&issuer=${encodeURIComponent(s(tenant.name))}`,
          message: "Add the secret to your authenticator app, then confirm with a 6-digit code." };
      }
      case "c.totp-confirm": {
        let secret = "";
        try { secret = decryptSecret(s(user.totp_secret_enc)); } catch { secret = ""; }
        if (!secret || !verifyTotp(secret, s(b.code))) throw new HttpError(400, "Code does not match. Check your authenticator app time and retry.");
        await query("UPDATE users SET totp_enabled=true WHERE id=$1", [uid]);
        await audit(uid, tid, "customer.2fa_enabled", s(user.email));
        return { ok: true, message: "Two-factor authentication is on. Login now needs your authenticator code." };
      }
      case "c.totp-disable": {
        if (!verifyPassword(s(b.password), s(user.password_hash))) throw new HttpError(400, "Password is wrong.");
        let secret = "";
        try { secret = decryptSecret(s(user.totp_secret_enc)); } catch { secret = ""; }
        if (user.totp_enabled && !verifyTotp(secret, s(b.code))) throw new HttpError(400, "Enter a valid authenticator code to disable 2FA.");
        await query("UPDATE users SET totp_enabled=false,totp_secret_enc=NULL WHERE id=$1", [uid]);
        await audit(uid, tid, "customer.2fa_disabled", s(user.email));
        return { ok: true, message: "Two-factor authentication is off." };
      }
      case "c.notification-prefs": {
        const prefs = (b.prefs && typeof b.prefs === "object") ? b.prefs : {};
        await query("UPDATE users SET notification_prefs=$1 WHERE id=$2", [JSON.stringify(prefs), uid]);
        return { ok: true };
      }
    }
    throw new HttpError(400, "Unknown action.");
  }
  // Tenant owner platform-wallet top-up request (owner approves in owner panel)
  if (action.startsWith("t.")) {
    const user = await requireUser(req);
    const tenant = await tenantBySlug(slug);
    if (user.role !== "owner" && s(tenant.owner_user_id) !== s(user.id)) throw new HttpError(403, "You do not own this panel.");
    if (action === "t.topup-submit") {
      const amount = Number(b.amount);
      if (!Number.isFinite(amount) || amount <= 0 || amount > 100000) throw new HttpError(400, "Enter a top-up amount in USD.");
      if (s(b.proof).trim().length < 4) throw new HttpError(400, "Paste transaction ID / proof.");
      const topupId = id();
      await query(`INSERT INTO platform_topups(id,tenant_id,user_id,amount,method,proof,reference)
        VALUES($1,$2,$3,$4,$5,$6,$7)`,
        [topupId, tenant.id, user.id, amount.toFixed(6), s(b.method) || "Manual", s(b.proof).trim(), `topup:${topupId}`]);
      const owners = await query("SELECT id FROM users WHERE role='owner'");
      for (const o of owners) await query("INSERT INTO notifications(id,tenant_id,user_id,title,body) VALUES($1,$2,$3,'Platform top-up to review',$4)",
        [id(), tenant.id, o.id, `$${amount} for ${s(tenant.name)} (${s(tenant.slug)})`]);
      await audit(s(user.id), s(tenant.id), "platform_topup.submit", `$${amount}`);
      return { ok: true, message: "Top-up submitted. Platform wallet credits after owner verifies proof; activation is automatic at the fee threshold." };
    }
    throw new HttpError(400, "Unknown action.");
  }
  // Owner actions
  if (action.startsWith("o.")) {
    const user = await requireUser(req);
    if (user.role !== "owner") throw new HttpError(403, "Owner access only.");
    switch (action) {
      case "o.tenant-status": {
        const t = await one("UPDATE tenants SET status=$1 WHERE id=$2 RETURNING *", [b.status === "suspended" ? "suspended" : "active", s(b.tenantId)]);
        if (!t) throw new HttpError(404, "Panel not found.");
        await audit(s(user.id), s(t.id), "tenant.status", s(t.status));
        return { ok: true };
      }
      case "o.tenant-plan": {
        const plan = await one("SELECT * FROM plans WHERE id=$1", [s(b.planId)]);
        if (!plan) throw new HttpError(404, "Plan not found.");
        // Premium is lifetime; any other plan clears the lifetime flag so
        // downgrading actually revokes premium.
        const t = s(plan.id) === "premium"
          ? await one("UPDATE tenants SET plan_id='premium',premium_lifetime=true,premium_until=NULL WHERE id=$1 RETURNING *", [s(b.tenantId)])
          : await one("UPDATE tenants SET plan_id=$1,premium_lifetime=false,premium_until=NULL WHERE id=$2 RETURNING *", [plan.id, s(b.tenantId)]);
        if (!t) throw new HttpError(404, "Panel not found.");
        // Unlimited comes from an active Premium panel, not this column:
        // keep the Free floor (5+) and clear any baked-in 9999 on downgrade.
        await query(`UPDATE users SET panel_limit=CASE WHEN panel_limit>=$1 THEN $2
          ELSE GREATEST(panel_limit,$2) END WHERE id=$3`,
          [PREMIUM_PANEL_LIMIT, FREE_PANEL_LIMIT, t.owner_user_id]);
        await audit(s(user.id), s(t.id), "tenant.plan", s(plan.id));
        return { ok: true, planId: s(plan.id), isPremium: isPremium(t), premiumLifetime: isPremium(t) };
      }
      case "o.tenant-balance": {
        const amount = s(b.amount);
        if (!s(b.reason).trim()) throw new HttpError(400, "Give a reason for the adjustment.");
        const t = await one("SELECT * FROM tenants WHERE id=$1", [s(b.tenantId)]);
        if (!t) throw new HttpError(404, "Panel not found.");
        const before = toMicro(s(t.platform_balance)); const after = before + toMicro(amount);
        await query("UPDATE tenants SET platform_balance=$1 WHERE id=$2", [fromMicro(after), t.id]);
        await query(`INSERT INTO platform_transactions(id,tenant_id,amount,balance_before,balance_after,type,reference,reason)
          VALUES($1,$2,$3,$4,$5,'adjustment',$6,$7)`, [id(), t.id, fromMicro(toMicro(amount)), fromMicro(before), fromMicro(after), `adj:${id()}`, s(b.reason).trim()]);
        const fee = Number(await platformSetting("activation_fee", "10"));
        if (!t.activated_at && fee > 0 && Number(fromMicro(after)) >= fee) {
          await query("UPDATE tenants SET activated_at=now() WHERE id=$1", [t.id]);
        }
        await audit(s(user.id), s(t.id), "tenant.balance", `${amount} — ${s(b.reason)}`);
        return { ok: true, balance: fromMicro(after) };
      }
      case "o.panel-limit": {
        const t = await one("SELECT owner_user_id FROM tenants WHERE id=$1", [s(b.tenantId)]);
        if (!t) throw new HttpError(404, "Panel not found.");
        await query("UPDATE users SET panel_limit=$1 WHERE id=$2", [Math.max(FREE_PANEL_LIMIT, Number(b.limit) || FREE_PANEL_LIMIT), t.owner_user_id]);
        await audit(s(user.id), s(b.tenantId), "user.panel_limit", s(b.limit));
        return { ok: true };
      }
      case "o.platform-settings": {
        const fee = Number(b.activationFee);
        if (!Number.isFinite(fee) || fee < 0 || fee > 10000) throw new HttpError(400, "Activation fee must be between $0 and $10,000.");
        const trial = Math.max(0, Math.min(1000, Math.floor(Number(b.trialOrderLimit ?? 10)) || 0));
        const low = Math.max(0, Number(b.lowWalletThreshold ?? 2) || 0);
        for (const [key, value] of [["activation_fee", String(fee)], ["trial_order_limit", String(trial)], ["low_wallet_threshold", String(low)]] as const) {
          await query("INSERT INTO platform_settings(key,value,updated_at) VALUES($1,$2,now()) ON CONFLICT(key) DO UPDATE SET value=$2,updated_at=now()", [key, value]);
        }
        await audit(s(user.id), null, "platform.settings", `activation_fee=${fee} trial=${trial} low=${low}`);
        return { ok: true, activationFee: String(fee), trialOrderLimit: String(trial), lowWalletThreshold: String(low) };
      }
      case "o.tenant-activate": {
        const active = Boolean(b.activated ?? b.active);
        const t = await one("UPDATE tenants SET activated_at=CASE WHEN $1 THEN now() ELSE NULL END WHERE id=$2 RETURNING *", [active, s(b.tenantId)]);
        if (!t) throw new HttpError(404, "Panel not found.");
        await audit(s(user.id), s(t.id), "tenant.activation", active ? "activated" : "deactivated");
        return { ok: true };
      }
      case "o.plan-save": {
        const planId = s(b.id).trim().toLowerCase().replace(/[^a-z0-9-]/g, "-") || id().slice(0, 8);
        await query(`INSERT INTO plans(id,name,kind,price_usd,commission_pct,panel_limit,features) VALUES($1,$2,$3,$4,$5,$6,$7)
          ON CONFLICT(id) DO UPDATE SET name=$2,kind=$3,price_usd=$4,commission_pct=$5,panel_limit=$6,features=$7`,
          [planId, s(b.name) || planId, s(b.kind) || "free", Number(b.price) || 0, 0, Math.max(1, Number(b.panelLimit) || 1), s(b.features)]); // commission is always 0
        await audit(s(user.id), null, "plan.save", planId);
        return { ok: true };
      }
      case "o.tenant-commission": {
        // Commission is zero for everyone; keep the column at 0.
        const t = await one("UPDATE tenants SET commission_pct_override=0 WHERE id=$1 RETURNING *", [s(b.tenantId)]);
        if (!t) throw new HttpError(404, "Panel not found.");
        await audit(s(user.id), s(t.id), "tenant.commission_override", "0% (commission removed)");
        return { ok: true, commissionPct: 0, message: "Commission is 0% on all panels." };
      }
      case "o.login-as-tenant": {
        const t = await one("SELECT * FROM tenants WHERE id=$1", [s(b.tenantId)]);
        if (!t) throw new HttpError(404, "Panel not found.");
        await audit(s(user.id), s(t.id), "owner.login_as_tenant", s(t.slug));
        return { ok: true, redirect: `/panel/${s(t.slug)}/admin`,
          __session: await makeSessionFor(s(t.owner_user_id), user, "/owner") };
      }
      case "o.top-provider-save": {
        if (!s(b.name).trim() || !/^https?:\/\//.test(s(b.url).trim())) throw new HttpError(400, "Provider name and https API URL required.");
        const fields = [s(b.name).trim(), s(b.url).trim(), s(b.description), s(b.category),
          s(b.status) === "disabled" ? "disabled" : "active", Math.floor(Number(b.sort) || 0)];
        if (b.providerId) {
          const upd = await query(`UPDATE top_providers SET name=$1,url=$2,description=$3,category=$4,status=$5,sort=$6,updated_at=now()
            WHERE id=$7 RETURNING id`, [...fields, s(b.providerId)]);
          if (!upd.length) throw new HttpError(404, "Top provider not found.");
        } else {
          await query("INSERT INTO top_providers(id,name,url,description,category,status,sort) VALUES($7,$1,$2,$3,$4,$5,$6)", [...fields, id()]);
        }
        await audit(s(user.id), null, "top_provider.save", s(b.name));
        return { ok: true };
      }
      case "o.top-provider-delete": {
        await query("DELETE FROM top_providers WHERE id=$1", [s(b.providerId)]);
        await audit(s(user.id), null, "top_provider.delete", s(b.providerId));
        return { ok: true };
      }
      case "o.broadcast": {
        const title = s(b.title).trim(); const bodyText = s(b.body).trim();
        if (!title || !bodyText) throw new HttpError(400, "Broadcast title and message required.");
        const audience = s(b.audience) === "customers" ? "customer" : "tenant";
        const recipients = await query("SELECT id,tenant_id FROM users WHERE role=$1 AND status='active'", [audience]);
        for (const r of recipients) {
          await query("INSERT INTO notifications(id,tenant_id,user_id,title,body) VALUES($1,$2,$3,$4,$5)",
            [id(), r.tenant_id ?? null, r.id, title, bodyText]);
        }
        await audit(s(user.id), null, "platform.broadcast", `${audience}: ${title} -> ${recipients.length}`);
        return { ok: true, sent: recipients.length, message: `Broadcast sent to ${recipients.length} ${audience}s.` };
      }
      case "o.blocked-add": {
        const value = s(b.value).trim().toLowerCase().replace(/^@/, "");
        const kind = s(b.kind) === "domain" || s(b.kind) === "email" ? s(b.kind) : (value.includes("@") ? "email" : "domain");
        if (!value) throw new HttpError(400, "Enter an email or domain to block.");
        await query("INSERT INTO blocked_identities(id,kind,value,reason) VALUES($1,$2,$3,$4) ON CONFLICT(kind,value) DO UPDATE SET reason=$4",
          [id(), kind, value, s(b.reason)]);
        await audit(s(user.id), null, "abuse.block", `${kind}:${value}`);
        return { ok: true };
      }
      case "o.blocked-delete": {
        await query("DELETE FROM blocked_identities WHERE id=$1", [s(b.blockedId)]);
        await audit(s(user.id), null, "abuse.unblock", s(b.blockedId));
        return { ok: true };
      }
      case "o.topup-approve": {
        const topup = await one("SELECT * FROM platform_topups WHERE id=$1", [s(b.topupId)]);
        if (!topup) throw new HttpError(404, "Top-up not found.");
        if (topup.status === "approved") return { ok: true, message: "Already approved and credited once." };
        if (topup.status === "rejected") throw new HttpError(400, "Top-up was rejected.");
        const tenantRow = await one("SELECT * FROM tenants WHERE id=$1", [topup.tenant_id]);
        if (!tenantRow) throw new HttpError(404, "Panel not found.");
        const before = toMicro(s(tenantRow.platform_balance));
        const after = before + toMicro(s(topup.amount));
        await query("UPDATE tenants SET platform_balance=$1 WHERE id=$2", [fromMicro(after), tenantRow.id]);
        await query(`INSERT INTO platform_transactions(id,tenant_id,amount,balance_before,balance_after,type,reference,reason)
          VALUES($1,$2,$3,$4,$5,'topup',$6,$7) ON CONFLICT(reference) DO NOTHING`,
          [id(), tenantRow.id, s(topup.amount), fromMicro(before), fromMicro(after), `topup-credit:${s(topup.id)}`,
           `Platform top-up via ${s(topup.method)}`]);
        await query("UPDATE platform_topups SET status='approved',reviewed_by=$1,reviewed_at=now() WHERE id=$2", [user.id, topup.id]);
        const fee = Number(await platformSetting("activation_fee", "10"));
        if (!tenantRow.activated_at && fee > 0 && Number(fromMicro(after)) >= fee) {
          await query("UPDATE tenants SET activated_at=now() WHERE id=$1", [tenantRow.id]);
        }
        await query("INSERT INTO notifications(id,tenant_id,user_id,title,body) VALUES($1,$2,$3,'Platform wallet topped up',$4)",
          [id(), tenantRow.id, topup.user_id, `$${s(topup.amount)} credited. Balance $${fromMicro(after)}.`]);
        await audit(s(user.id), s(tenantRow.id), "platform_topup.approve", `$${s(topup.amount)}`);
        return { ok: true, balance: fromMicro(after) };
      }
      case "o.topup-reject": {
        const rows = await query("UPDATE platform_topups SET status='rejected',reviewed_by=$1,reviewed_at=now() WHERE id=$2 AND status='pending' RETURNING *",
          [user.id, s(b.topupId)]);
        if (!rows.length) throw new HttpError(400, "Top-up is not pending.");
        await audit(s(user.id), s(rows[0].tenant_id), "platform_topup.reject", s(b.topupId));
        return { ok: true };
      }
    }
    throw new HttpError(400, "Unknown action.");
  }
  // Tenant admin actions
  if (action.startsWith("a.")) {
    const { user, tenant, permissions } = await requireTenantAdmin(req, slug);
    const tid = s(tenant.id);
    if (permissions && action !== "a.poll" && !permissions.includes(permissionForAction(action))) {
      throw new HttpError(403, `Your manager role does not include ${permissionForAction(action)} permission. Ask the panel owner.`);
    }
    switch (action) {
      case "a.customer-adjust": {
        const cust = await one("SELECT id FROM users WHERE id=$1 AND tenant_id=$2", [s(b.customerId), tid]);
        if (!cust) throw new HttpError(404, "Customer not found on this panel.");
        if (!s(b.reason).trim()) throw new HttpError(400, "Give a reason (it shows in the ledger).");
        const balance = await adjustBalance(tid, s(cust.id), s(b.amount), s(b.reason).trim(), `adj:${id()}`);
        await audit(s(user.id), tid, "customer.adjust", `${s(cust.id)} ${s(b.amount)} ${s(b.reason)}`);
        return { ok: true, balance };
      }
      case "a.customer-status": {
        const cust = await one("UPDATE users SET status=$1 WHERE id=$2 AND tenant_id=$3 RETURNING id", [b.status === "suspended" ? "suspended" : "active", s(b.customerId), tid]);
        if (!cust) throw new HttpError(404, "Customer not found on this panel.");
        if (b.status === "suspended") { await query("DELETE FROM sessions WHERE user_id=$1", [cust.id]); await query("UPDATE users SET api_key_hash=NULL WHERE id=$1", [cust.id]); }
        await audit(s(user.id), tid, "customer.status", `${s(cust.id)} ${s(b.status)}`);
        return { ok: true };
      }
      case "a.provider-add": {
        if (!s(b.name).trim() || !s(b.url).trim() || !s(b.key).trim()) throw new HttpError(400, "Provider name, API URL and key are required.");
        const pid = id();
        await query("INSERT INTO providers(id,tenant_id,name,url,key_enc,priority,low_balance_threshold) VALUES($1,$2,$3,$4,$5,$6,$7)",
          [pid, tid, s(b.name).trim(), normalizeProviderUrl(s(b.url)), encryptSecret(s(b.key).trim()),
           Math.floor(Number(b.priority) || 100), Math.max(0, Number(b.lowBalanceThreshold) || 5)]);
        await audit(s(user.id), tid, "provider.add", s(b.name));
        return { ok: true, providerId: pid };
      }
      case "a.provider-test": {
        const p = await one("SELECT * FROM providers WHERE id=$1 AND tenant_id=$2", [s(b.providerId), tid]);
        if (!p) throw new HttpError(404, "Provider not found.");
        const res = await providerCall(p, { action: "balance" });
        if (res.balance != null) await query("UPDATE providers SET balance=$1,currency=$2,last_checked_at=now() WHERE id=$3", [Number(res.balance) || 0, s(res.currency) || "USD", p.id]);
        return { provider: res };
      }
      case "a.provider-import": {
        const result = await importProviderServices(tenant, s(b.providerId), Number(b.markup ?? tenant.markup_pct ?? 30));
        await audit(s(user.id), tid, "provider.import", `${result.count} services, ${result.priceRises.length} price rises held`);
        return { ok: true, imported: result.count, priceRises: result.priceRises,
          message: result.priceRises.length
            ? `Imported ${result.count}. ${result.priceRises.length} provider price rise(s) detected — old selling prices kept. Review Services, then bulk markup when ready.`
            : `Imported ${result.count} services.` };
      }
      case "a.provider-settings": {
        const rows = await query(`UPDATE providers SET priority=$1,low_balance_threshold=$2 WHERE id=$3 AND tenant_id=$4 RETURNING id`,
          [Math.floor(Number(b.priority) || 100), Math.max(0, Number(b.lowBalanceThreshold) || 0), s(b.providerId), tid]);
        if (!rows.length) throw new HttpError(404, "Provider not found.");
        return { ok: true };
      }
      case "a.provider-toggle": await query("UPDATE providers SET status=$1 WHERE id=$2 AND tenant_id=$3", [b.status === "disabled" ? "disabled" : "active", s(b.providerId), tid]); return { ok: true };
      case "a.provider-delete": await query("DELETE FROM providers WHERE id=$1 AND tenant_id=$2", [s(b.providerId), tid]); return { ok: true };
      case "a.category-add": {
        if (!s(b.name).trim()) throw new HttpError(400, "Category name required.");
        await query("INSERT INTO categories(id,tenant_id,name) VALUES($1,$2,$3)", [id(), tid, s(b.name).trim()]);
        return { ok: true };
      }
      case "a.category-delete": {
        if (b.deleteServices) await query("DELETE FROM services WHERE tenant_id=$1 AND category_id=$2", [tid, s(b.categoryId)]);
        else await query("UPDATE services SET category_id=NULL WHERE tenant_id=$1 AND category_id=$2", [tid, s(b.categoryId)]);
        await query("DELETE FROM categories WHERE id=$1 AND tenant_id=$2", [s(b.categoryId), tid]);
        return { ok: true };
      }
      case "a.categories-bulk-delete": {
        const ids = Array.isArray(b.categoryIds) ? b.categoryIds.map(s).slice(0, 500) : [];
        if (!ids.length) throw new HttpError(400, "Select at least one category.");
        if (b.deleteServices) await query("DELETE FROM services WHERE tenant_id=$1 AND category_id = ANY($2)", [tid, ids]);
        else await query("UPDATE services SET category_id=NULL WHERE tenant_id=$1 AND category_id = ANY($2)", [tid, ids]);
        const rows = await query("DELETE FROM categories WHERE tenant_id=$1 AND id = ANY($2) RETURNING id", [tid, ids]);
        return { ok: true, count: rows.length };
      }
      case "a.category-icon": {
        const iconUrl = /^(https?:\/\/|\/)/.test(s(b.iconUrl)) ? s(b.iconUrl).slice(0, 500) : "";
        const rows = await query("UPDATE categories SET icon_url=$1 WHERE id=$2 AND tenant_id=$3 RETURNING id", [iconUrl, s(b.categoryId), tid]);
        if (!rows.length) throw new HttpError(404, "Category not found.");
        return { ok: true };
      }
      case "a.category-reorder": {
        const ids = Array.isArray(b.categoryIds) ? b.categoryIds.map(s).slice(0, 200) : [];
        for (let i = 0; i < ids.length; i++) {
          await query("UPDATE categories SET sort=$1 WHERE id=$2 AND tenant_id=$3", [i, ids[i], tid]);
        }
        return { ok: true };
      }
      case "a.service-save": {
        const rate = Number(b.rate); const min = Math.max(1, Number(b.min) || 1); const max = Math.max(min, Number(b.max) || min);
        if (!s(b.name).trim() || !Number.isFinite(rate) || rate < 0) throw new HttpError(400, "Service name and a valid price are required.");
        const kind = ["custom", "auto"].includes(s(b.kind)) ? s(b.kind) : "standard";
        const deliveryMode = ["inventory", "unlimited", "webhook"].includes(s(b.deliveryMode)) ? s(b.deliveryMode) : "inventory";
        const webhookUrl = s(b.deliveryWebhookUrl).trim().slice(0, 500);
        if (kind === "auto") {
          if (deliveryMode === "unlimited" && !s(b.deliveryItem).trim())
            throw new HttpError(400, "Enter the item text that unlimited delivery sends to every buyer.");
          if ((deliveryMode === "webhook" || b.deliveryWebhookNotify) && webhookUrl && !/^https?:\/\//.test(webhookUrl))
            throw new HttpError(400, "Delivery webhook URL must start with https:// (or http://).");
          if (deliveryMode === "webhook" && !webhookUrl)
            throw new HttpError(400, "Enter your delivery webhook URL — we POST each order there and deliver its response.");
        }
        const fields = [tid, s(b.categoryId) || null, s(b.name).trim(), s(b.description), rate.toFixed(6), (Number(b.cost) || 0).toFixed(6), min, max, s(b.avgTime), kind, s(b.packages), s(b.status) === "disabled" ? "disabled" : "active",
          kind === "auto" ? false : b.refillEnabled !== false, kind === "auto" ? false : b.cancelEnabled !== false, kind === "auto" ? false : b.dripEnabled !== false,
          ["default", "package", "subscription", "custom"].includes(s(b.serviceType)) ? s(b.serviceType) : "default",
          ["camera","music","play","like","heart","star","users","eye","chat","globe"].includes(s(b.icon)) ? s(b.icon) : "star",
          /^(https?:\/\/|\/)/.test(s(b.iconUrl)) ? s(b.iconUrl).slice(0, 500) : "",
          deliveryMode, s(b.deliveryItem).slice(0, 2000), webhookUrl,
          Boolean(b.deliveryWebhookNotify), b.showStock !== false];
        let serviceId = s(b.serviceId);
        if (serviceId) {
          const upd = await query(`UPDATE services SET category_id=$2,name=$3,description=$4,rate_per_1000=$5,cost_per_1000=$6,min_qty=$7,max_qty=$8,avg_time=$9,kind=$10,packages=$11,status=$12,
              refill_enabled=$13,cancel_enabled=$14,drip_enabled=$15,service_type=$16,icon=$17,icon_url=$18,
              delivery_mode=$19,delivery_item=$20,delivery_webhook_url=$21,delivery_webhook_notify=$22,show_stock=$23
            WHERE id=$24 AND tenant_id=$1 RETURNING id`, [...fields, serviceId]);
          if (!upd.length) throw new HttpError(404, "Service not found on this panel.");
        } else {
          await assertServiceCapacity(tenant, 1);
          serviceId = id();
          await query(`INSERT INTO services(id,tenant_id,category_id,name,description,rate_per_1000,cost_per_1000,min_qty,max_qty,avg_time,kind,packages,status,refill_enabled,cancel_enabled,drip_enabled,service_type,icon,icon_url,delivery_mode,delivery_item,delivery_webhook_url,delivery_webhook_notify,show_stock)
            VALUES($24,$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)`, [...fields, serviceId]);
        }
        // Webhook secret: encrypted, blank on edit keeps the saved one.
        if (s(b.deliveryWebhookSecret).trim())
          await query("UPDATE services SET delivery_webhook_secret_enc=$1 WHERE id=$2 AND tenant_id=$3",
            [encryptSecret(s(b.deliveryWebhookSecret).trim()), serviceId, tid]);
        else if (b.clearDeliveryWebhookSecret)
          await query("UPDATE services SET delivery_webhook_secret_enc='' WHERE id=$1 AND tenant_id=$2", [serviceId, tid]);
        // Initial / extra stock pasted in the form (one item per line).
        let stockAdded = 0;
        if (kind === "auto" && deliveryMode === "inventory" && s(b.inventoryItems).trim())
          stockAdded = await addInventoryItems(tid, serviceId, s(b.inventoryItems));
        const counts = kind === "auto" ? await inventoryCounts(tid, serviceId) : null;
        return { ok: true, serviceId, stockAdded, stock: counts };
      }
      case "a.inventory-list": {
        const svc = await one("SELECT id,name,kind,delivery_mode FROM services WHERE id=$1 AND tenant_id=$2", [s(b.serviceId), tid]);
        if (!svc) throw new HttpError(404, "Service not found on this panel.");
        const page = Math.max(0, Math.floor(Number(b.page) || 0));
        const status = s(b.status) === "delivered" ? "delivered" : "available";
        const rows = await query(`SELECT id,item,status,order_id,created_at,delivered_at FROM service_inventory
          WHERE tenant_id=$1 AND service_id=$2 AND status=$3 ORDER BY seq LIMIT 10 OFFSET $4`,
          [tid, svc.id, status, page * 10]);
        const counts = await inventoryCounts(tid, s(svc.id));
        return { ok: true, service: { id: svc.id, name: svc.name }, items: strip(rows), page,
          total: status === "delivered" ? counts.delivered : counts.available, counts };
      }
      case "a.inventory-add": {
        const svc = await one("SELECT id,kind FROM services WHERE id=$1 AND tenant_id=$2", [s(b.serviceId), tid]);
        if (!svc || svc.kind !== "auto") throw new HttpError(404, "Auto-delivery service not found.");
        const added = await addInventoryItems(tid, s(svc.id), s(b.items));
        if (!added) throw new HttpError(400, "Paste at least one item — one item per line.");
        await audit(s(user.id), tid, "inventory.add", `${added} item(s)`);
        return { ok: true, added, counts: await inventoryCounts(tid, s(svc.id)) };
      }
      case "a.inventory-remove": {
        // Only unsold stock can be removed; delivered items stay as history.
        const rows = await query(`DELETE FROM service_inventory
          WHERE id=$1 AND tenant_id=$2 AND status='available' RETURNING service_id`, [s(b.itemId), tid]);
        if (!rows.length) throw new HttpError(404, "Item not found or already delivered.");
        return { ok: true, counts: await inventoryCounts(tid, s(rows[0].service_id)) };
      }
      case "a.inventory-clear": {
        const rows = await query(`DELETE FROM service_inventory
          WHERE tenant_id=$1 AND service_id=$2 AND status='available' RETURNING id`, [tid, s(b.serviceId)]);
        await audit(s(user.id), tid, "inventory.clear", `${rows.length} item(s)`);
        return { ok: true, removed: rows.length, counts: await inventoryCounts(tid, s(b.serviceId)) };
      }
      case "a.service-delete": await query("DELETE FROM services WHERE id=$1 AND tenant_id=$2", [s(b.serviceId), tid]); return { ok: true };
      case "a.bulk-markup": {
        const pct = Number(b.markup);
        if (!Number.isFinite(pct) || pct < -90 || pct > 1000) throw new HttpError(400, "Enter a markup percent, example 40.");
        const rows = await query("UPDATE services SET rate_per_1000 = round(cost_per_1000 * (1 + $1::numeric/100), 6) WHERE tenant_id=$2 AND cost_per_1000 > 0 RETURNING id", [pct, tid]);
        await query("UPDATE tenants SET markup_pct=$1 WHERE id=$2", [pct, tid]);
        return { ok: true, updated: rows.length };
      }
      case "a.order-complete": return { order: await completeOrder(tid, s(b.orderId)) };
      case "a.order-cancel": return { order: await refundOrder(tid, s(b.orderId), "full", undefined, s(b.reason)) };
      case "a.order-partial": return { order: await refundOrder(tid, s(b.orderId), "partial", Number(b.remains), s(b.reason)) };
      case "a.order-counts": {
        const rows = await query(`UPDATE orders SET start_count=$1,remains=$2,updated_at=now()
          WHERE id=$3 AND tenant_id=$4 RETURNING *`,
          [b.startCount === "" || b.startCount == null ? null : Math.max(0, Math.floor(Number(b.startCount)) || 0),
           b.remains === "" || b.remains == null ? null : Math.max(0, Math.floor(Number(b.remains)) || 0),
           s(b.orderId), tid]);
        if (!rows.length) throw new HttpError(404, "Order not found.");
        await logOrderEvent(tid, s(b.orderId), "counts_updated", `Start ${s(b.startCount)}, remains ${s(b.remains)}`, s(user.id));
        return { order: rows[0] };
      }
      case "a.order-resend": {
        const o = await one("SELECT * FROM orders WHERE id=$1 AND tenant_id=$2", [s(b.orderId), tid]);
        if (!o) throw new HttpError(404, "Order not found.");
        if (["completed", "canceled", "partial"].includes(s(o.status))) throw new HttpError(400, "Final orders cannot be resent.");
        let override: { providerId: string; providerServiceId: string; costPer1000?: string } | undefined;
        if (b.targetServiceId) {
          const target = await one("SELECT * FROM services WHERE id=$1 AND tenant_id=$2 AND provider_id IS NOT NULL", [s(b.targetServiceId), tid]);
          if (!target?.provider_service_id) throw new HttpError(400, "Pick a target service imported from a provider.");
          override = { providerId: s(target.provider_id), providerServiceId: s(target.provider_service_id), costPer1000: s(target.cost_per_1000) };
        } else if (b.providerId && b.providerServiceId) {
          override = { providerId: s(b.providerId), providerServiceId: s(b.providerServiceId) };
        }
        await query("UPDATE orders SET status='pending',provider_order_id=NULL,note='',updated_at=now() WHERE id=$1", [o.id]);
        await logOrderEvent(tid, s(o.id), "resend", override ? "Resent to another provider/service" : "Resent to provider", s(user.id));
        await audit(s(user.id), tid, "order.resend", s(o.id));
        return { order: await submitOrderToProvider({ ...o, status: "pending", provider_order_id: null }, tenant, override) };
      }
      case "a.order-refill": {
        const o = await one("SELECT * FROM orders WHERE id=$1 AND tenant_id=$2", [s(b.orderId), tid]);
        if (!o?.provider_order_id) throw new HttpError(400, "Refill needs a provider order ID.");
        const provider = await one("SELECT * FROM providers WHERE id=$1 AND tenant_id=$2", [s(o.provider_id), tid]);
        if (!provider) throw new HttpError(400, "Provider is no longer connected.");
        const res = await providerCall(provider, { action: "refill", order: s(o.provider_order_id) });
        await logOrderEvent(tid, s(o.id), "refill_requested", JSON.stringify(res).slice(0, 200), s(user.id));
        return { provider: res };
      }
      case "a.order-status": {
        const allowed = ["pending", "processing", "in_progress", "needs_review"];
        if (!allowed.includes(s(b.status))) throw new HttpError(400, "Use Complete / Cancel / Partial for final states.");
        const rows = await query("UPDATE orders SET status=$1,updated_at=now() WHERE id=$2 AND tenant_id=$3 RETURNING *", [s(b.status), s(b.orderId), tid]);
        if (!rows.length) throw new HttpError(404, "Order not found.");
        return { order: rows[0] };
      }
      case "a.order-sync": {
        const o = await one("SELECT * FROM orders WHERE id=$1 AND tenant_id=$2", [s(b.orderId), tid]);
        if (!o) throw new HttpError(404, "Order not found.");
        return { order: await syncOrderFromProvider(o) };
      }
      case "a.payment-approve": return { payment: await approvePayment(tid, s(b.paymentId)) };
      case "a.payment-reject": {
        const rows = await query("UPDATE payments SET status='rejected',reviewed_at=now() WHERE id=$1 AND tenant_id=$2 AND status='pending' RETURNING *", [s(b.paymentId), tid]);
        if (!rows.length) throw new HttpError(400, "Payment is not pending.");
        return { payment: rows[0] };
      }
      case "a.coupon-add": {
        const code = s(b.code).trim().toUpperCase();
        const kind = s(b.kind) === "deposit_bonus" ? "deposit_bonus" : "balance";
        const amount = Math.max(0, Number(b.amount) || 0);
        const percent = Math.min(100, Math.max(0, Number(b.percent) || 0));
        if (!code || (amount <= 0 && percent <= 0)) throw new HttpError(400, "Coupon code and amount or percent required.");
        try {
          await query(`INSERT INTO coupons(id,tenant_id,code,amount,max_uses,kind,percent,min_amount,expires_at,max_per_user,first_deposit_only)
            VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
            [id(), tid, code, amount.toFixed(6), Math.max(1, Number(b.maxUses) || 100), kind, percent,
             Math.max(0, Number(b.minAmount) || 0), s(b.expiresAt) ? new Date(s(b.expiresAt)).toISOString() : null,
             Math.max(1, Number(b.maxPerUser) || 1), Boolean(b.firstDepositOnly)]);
        } catch { throw new HttpError(409, "That coupon code already exists."); }
        return { ok: true };
      }
      case "a.coupon-delete": await query("DELETE FROM coupons WHERE id=$1 AND tenant_id=$2", [s(b.couponId), tid]); return { ok: true };
      case "a.settings": {
        assertBrandingAllowed(tenant, [
          ["Custom logo", b.logoUrl === undefined ? s(tenant.logo_url) : s(b.logoUrl).slice(0, 500), s(tenant.logo_url)],
          ["Logo text", b.logoText === undefined ? s(tenant.logo_text) : s(b.logoText).trim().slice(0, 80), s(tenant.logo_text)],
          ["Favicon", b.faviconUrl === undefined ? s(tenant.favicon_url) : s(b.faviconUrl).slice(0, 500), s(tenant.favicon_url)],
          ["Share image", b.ogImageUrl === undefined ? s(tenant.og_image_url) : s(b.ogImageUrl).slice(0, 500), s(tenant.og_image_url)],
        ]);
        await query(`UPDATE tenants SET name=$1,theme=$2,accent=$3,announcement=$4,payment_details=$5,whatsapp=$6,telegram=$7,language=$8,currency=$9,min_deposit=$10,
            guest_order_enabled=$11,referral_bonus_pct=$12,low_balance_threshold=$13,
            registration_enabled=$15,maintenance_mode=$16,maintenance_message=$17,timezone=$18,
            logo_url=$19,logo_text=$20,seo_title=$21,seo_description=$22,seo_keywords=$23,og_image_url=$24,favicon_url=$25,
            support_email=$26,markup_pct=$27 WHERE id=$14`,
          [s(b.name).trim() || tenant.name, resolveThemeSlug(s(b.theme) || String(tenant.theme ?? "")), /^#[0-9a-fA-F]{6}$/.test(s(b.accent)) ? s(b.accent) : tenant.accent,
           s(b.announcement), s(b.paymentDetails), s(b.whatsapp), s(b.telegram), s(b.language) || tenant.language || "en",
           /^[A-Z]{3}$/.test(s(b.currency)) ? s(b.currency) : (tenant.currency || "USD"),
           Math.max(0, Number(b.minDeposit ?? tenant.min_deposit ?? 1) || 0),
           b.guestOrderEnabled === undefined ? Boolean(tenant.guest_order_enabled) : Boolean(b.guestOrderEnabled),
           Math.min(100, Math.max(0, Number(b.referralBonusPct ?? tenant.referral_bonus_pct) || 0)),
           Math.max(0, Number(b.lowBalanceThreshold ?? tenant.low_balance_threshold ?? 2) || 0), tid,
           b.registrationEnabled === undefined ? tenant.registration_enabled !== false : Boolean(b.registrationEnabled),
           b.maintenanceMode === undefined ? Boolean(tenant.maintenance_mode) : Boolean(b.maintenanceMode),
           b.maintenanceMessage === undefined ? s(tenant.maintenance_message) : s(b.maintenanceMessage).trim().slice(0, 300),
           s(b.timezone).trim() || tenant.timezone || "Asia/Karachi",
           b.logoUrl === undefined ? s(tenant.logo_url) : s(b.logoUrl).slice(0, 500),
           b.logoText === undefined ? s(tenant.logo_text) : s(b.logoText).trim().slice(0, 80),
           b.seoTitle === undefined ? s(tenant.seo_title) : s(b.seoTitle).trim().slice(0, 120),
           b.seoDescription === undefined ? s(tenant.seo_description) : s(b.seoDescription).trim().slice(0, 320),
           b.seoKeywords === undefined ? s(tenant.seo_keywords) : s(b.seoKeywords).trim().slice(0, 300),
           b.ogImageUrl === undefined ? s(tenant.og_image_url) : s(b.ogImageUrl).slice(0, 500),
           b.faviconUrl === undefined ? s(tenant.favicon_url) : s(b.faviconUrl).slice(0, 500),
           b.supportEmail === undefined ? s(tenant.support_email) : s(b.supportEmail).trim().slice(0, 160),
           Math.min(1000, Math.max(0, Number(b.markupPct ?? tenant.markup_pct ?? 30) || 0))]);
        if (s(b.announcement) !== s(tenant.announcement))
          await query("UPDATE tenants SET announcement_expires_at=NULL,announcement_id=NULL WHERE id=$1", [tid]);
        return { ok: true, isPremium: isPremium(tenant) };
      }
      case "a.domain-add": {
        // Custom domain is included on Free and Premium — no plan gate here.
        const domain = s(b.domain).trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
        if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) throw new HttpError(400, "Enter a domain like panel.yourshop.com");
        const taken = await one("SELECT id FROM tenants WHERE custom_domain=$1 AND id<>$2", [domain, tid]);
        if (taken) throw new HttpError(409, "That domain is already connected to another panel.");
        const domainToken = token().slice(0, 24);
        await query("UPDATE tenants SET custom_domain=$1,domain_status='pending',domain_token=$2 WHERE id=$3", [domain, domainToken, tid]);
        let vercelNote = "Add the domain in your Vercel project too (Settings → Domains), or set VERCEL_TOKEN + VERCEL_PROJECT_ID so PanelForge can add it for you.";
        if (process.env.VERCEL_TOKEN && process.env.VERCEL_PROJECT_ID) {
          try {
            const res = await fetch(`https://api.vercel.com/v10/projects/${process.env.VERCEL_PROJECT_ID}/domains`, {
              method: "POST", headers: { authorization: `Bearer ${process.env.VERCEL_TOKEN}`, "content-type": "application/json" },
              body: JSON.stringify({ name: domain }),
            });
            vercelNote = res.ok ? "Domain added to the Vercel project. Now add the DNS records below." : `Vercel API replied HTTP ${res.status}. Add the domain in Vercel manually, then add the DNS records below.`;
          } catch { vercelNote = "Could not reach the Vercel API. Add the domain in Vercel manually, then add the DNS records below."; }
        }
        return { ok: true, domain, status: "pending", message: vercelNote, dns: { verified: false, vercel: vercelNote, records: [
          { type: "CNAME", name: domain.split(".").slice(0, -2).join(".") || "@", value: process.env.NEXT_PUBLIC_CNAME_TARGET || "cname.vercel-dns.com" },
          { type: "TXT", name: `_panelforge.${domain}`, value: `panelforge-verify=${domainToken}` },
        ] } };
      }
      case "a.domain-verify": {
        const result = await verifyDomain(tenant);
        const fresh = await tenantBySlug(slug);
        return { ...result, message: result.detail,
          dns: { verified: result.verified, vercel: result.detail, records: [
            { type: "CNAME", name: s(fresh.custom_domain).split(".").slice(0, -2).join(".") || "@", value: process.env.NEXT_PUBLIC_CNAME_TARGET || "cname.vercel-dns.com" },
            { type: "TXT", name: `_panelforge.${s(fresh.custom_domain)}`, value: `panelforge-verify=${s(fresh.domain_token)}` },
          ] } };
      }
      case "a.domain-remove": await query("UPDATE tenants SET custom_domain=NULL,domain_status='none',domain_token=NULL WHERE id=$1", [tid]); return { ok: true };
      case "a.payment-method-save": {
        const name = s(b.name).trim();
        if (!name) throw new HttpError(400, "Payment method name required (example: Bank transfer).");
        const gatewayInput = normalizeGatewaySlug(s(b.gateway) || "manual");
        const gateway = GATEWAY_IDS.includes(gatewayInput) ? gatewayInput : "manual";
        const existingMethod = b.methodId
          ? await one("SELECT * FROM payment_methods WHERE id=$1 AND tenant_id=$2", [s(b.methodId), tid]) : null;
        if (b.methodId && !existingMethod) throw new HttpError(404, "Payment method not found.");
        const oldCfg = gatewayConfig(existingMethod);
        const cfg: Record<string, string> = { ...oldCfg };
        for (const key of ["secretKey", "webhookSecret", "clientId", "clientSecret", "webhookId", "apiKey",
          "ipnSecret", "mode", "accountId", "publicKey", "keyId", "merchantId", "merchantKey", "passphrase", "securedKey",
          "storeId", "hashKey", "password", "integritySalt", "currency", "fxRate", "checkoutUrl",
          "publishableKey", "walletAddress", "clientVersion", "webhookUsername", "webhookPassword",
          "websiteName", "secretWord", "accessToken", "locationId", "productId", "storePassword",
          "appKey", "appSecret", "username", "baseUrl"] as const) {
          if (s(b[key]).trim()) cfg[key] = s(b[key]).trim();
        }
        if (b.clearGatewayConfig) for (const key of Object.keys(cfg)) delete cfg[key];
        const boolFlag = (v: unknown, fallback: boolean) =>
          v === undefined ? fallback : (v === true || v === "true" || v === 1 || v === "1");
        const isManualMethod = gateway === "manual" || gateway === "custom";
        // Proof / transaction ID / allowed countries are manual-method
        // options only — a gateway confirms payments itself.
        const requireTxnId = isManualMethod && boolFlag(b.requireTxnId ?? b.require_txn_id, Boolean(existingMethod?.require_txn_id));
        const requireProof = isManualMethod && boolFlag(b.requireProof ?? b.require_proof, Boolean(existingMethod?.require_proof));
        // Live only: new saves always store live (an old saved sandbox
        // value keeps working until the method is re-saved).
        if (!isManualMethod) cfg.mode = "live";
        // SocPanel options. When a toggle is off the client sends 0/empty,
        // which clears the option; omitted fields keep the saved values
        // (enable/disable button and other partial saves stay safe).
        const optNum = (v: unknown, saved: unknown) =>
          v === undefined ? Math.max(0, Number(saved ?? 0) || 0) : Math.max(0, Number(v) || 0);
        const optText = (v: unknown, saved: unknown, max: number) =>
          v === undefined ? s(saved).slice(0, max) : s(v).trim().slice(0, max);
        const description = optText(b.description, existingMethod?.description, 500);
        const feeFixed = optNum(b.feeFixed, existingMethod?.fee_fixed);
        const minTotalAmount = optNum(b.minTotalAmount, existingMethod?.min_total_amount);
        const dailyLimit = optNum(b.dailyLimit, existingMethod?.daily_limit);
        const verFileName = optText(b.verificationFileName, existingMethod?.verification_file_name, 120);
        const verFileContent = optText(b.verificationFileContent, existingMethod?.verification_file_content, 4000);
        const verMeta = optText(b.verificationMeta, existingMethod?.verification_meta, 600);
        if (verFileName && !/^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/.test(verFileName))
          throw new HttpError(400, "Verification file name must be a plain file name like verify123.txt (letters, numbers, dot, dash, underscore).");
        if (verFileName && !verFileContent)
          throw new HttpError(400, "Paste the verification file content, or clear the file name.");
        if (verMeta && !parseVerificationMeta(verMeta))
          throw new HttpError(400, 'Verification meta tag must look like <meta name="verification" content="abc123">.');
        const optionFields = [description, feeFixed, minTotalAmount, dailyLimit,
          verFileName, verFileContent, verMeta];
        const fields = [tid, name, s(b.details), s(b.instructions), Math.max(0, Number(b.minAmount) || 0),
          Math.min(100, Math.max(0, Number(b.bonusPct) || 0)), s(b.status) === "disabled" ? "disabled" : "active",
          gateway, Math.min(100, Math.max(0, Number(b.feePct) || 0)), Math.max(0, Number(b.maxAmount) || 0),
          isManualMethod ? s(b.countries).trim() : "", Object.keys(cfg).length ? encryptSecret(JSON.stringify(cfg)) : null,
          requireTxnId, requireProof];
        if (b.methodId) {
          try {
            await query(`UPDATE payment_methods SET name=$2,details=$3,instructions=$4,min_amount=$5,bonus_pct=$6,status=$7,
                gateway=$8,fee_pct=$9,max_amount=$10,countries=$11,config_enc=$12,require_txn_id=$13,require_proof=$14,logo_url=$16,
                description=$17,fee_fixed=$18,min_total_amount=$19,daily_limit=$20,
                verification_file_name=$21,verification_file_content=$22,verification_meta=$23
              WHERE id=$15 AND tenant_id=$1`, [...fields, s(b.methodId), s(b.logoUrl).slice(0, 500), ...optionFields]);
          } catch { throw new HttpError(409, "A method with that name already exists."); }
        } else {
          try {
            await query(`INSERT INTO payment_methods(id,tenant_id,name,details,instructions,min_amount,bonus_pct,status,sort,gateway,fee_pct,max_amount,countries,config_enc,require_txn_id,require_proof,logo_url,
                description,fee_fixed,min_total_amount,daily_limit,verification_file_name,verification_file_content,verification_meta)
              VALUES($15,$1,$2,$3,$4,$5,$6,$7,(SELECT coalesce(max(sort),0)+1 FROM payment_methods WHERE tenant_id=$1),$8,$9,$10,$11,$12,$13,$14,$16,$17,$18,$19,$20,$21,$22,$23)`,
              [...fields, id(), s(b.logoUrl).slice(0, 500), ...optionFields]);
          } catch { throw new HttpError(409, "A method with that name already exists."); }
        }
        await audit(s(user.id), tid, "payment_method.save", `${name} (${gateway})`);
        const savedMethod = await one("SELECT * FROM payment_methods WHERE tenant_id=$1 AND name=$2", [tid, name]);
        const view = savedMethod ? methodView(req, tenant, savedMethod, true) : null;
        return { ok: true, method: view,
          callbackUrl: view?.callbackUrl ?? null, webhookUrl: view?.webhookUrl ?? null,
          instructions: view?.instructionsText ?? null };
      }
      case "a.payment-method-delete": {
        const rows = await query("DELETE FROM payment_methods WHERE id=$1 AND tenant_id=$2 RETURNING id", [s(b.methodId), tid]);
        if (!rows.length) throw new HttpError(404, "Payment method not found.");
        return { ok: true };
      }

      case "a.gateway-test": {
        const method = await one("SELECT * FROM payment_methods WHERE id=$1 AND tenant_id=$2", [s(b.methodId), tid]);
        if (!method) throw new HttpError(404, "Payment method not found.");
        const result = await testGatewayConnection(tenant, method);
        return { ...result, gatewayOps: await gatewayOpsFor(tid),
          message: result.ok ? `${s(method.name)}: ${result.detail}` : `${s(method.name)}: ${result.detail}` };
      }
      case "a.popup-save": {
        await query(`UPDATE tenants SET popup_title=$1,popup_body=$2,popup_enabled=$3,popup_starts_at=$4,popup_ends_at=$5 WHERE id=$6`,
          [s(b.title).trim(), sanitizePopupHtml(s(b.body).slice(0, 20000)), Boolean(b.enabled),
           s(b.startsAt) ? new Date(s(b.startsAt)).toISOString() : null,
           s(b.endsAt) ? new Date(s(b.endsAt)).toISOString() : null, tid]);
        await audit(s(user.id), tid, "popup.save", s(b.title));
        return { ok: true };
      }
      case "a.announce": {
        // Paid from the platform wallet — panel owner only (managers cannot spend).
        if (permissions) throw new HttpError(403, "Only the panel owner can send paid announcements.");
        const kind = s(b.kind) || (b.setBanner ? "both" : "notification");
        const result = await sendAnnouncement(tenant, {
          title: s(b.title), body: s(b.body), kind,
          days: b.days === undefined ? 7 : Number(b.days),
        });
        await audit(s(user.id), tid, "announcement.send",
          `${result.kind} $${result.charged} -> ${result.sent} customers: ${s(b.title).trim()}`);
        return { ok: true, ...result,
          message: result.kind === "banner"
            ? `Banner is live${result.expiresAt ? ` until ${result.expiresAt.slice(0, 10)}` : ""}. Charged $${result.charged.toFixed(2)}; wallet balance $${Number(result.balance).toFixed(2)}.`
            : `Announcement sent to ${result.sent} customers. Charged $${result.charged.toFixed(2)}; wallet balance $${Number(result.balance).toFixed(2)}.` };
      }
      case "a.media-upload": {
        const dataUrl = s(b.dataUrl);
        const m = dataUrl.match(/^data:(image\/(?:png|jpeg|webp|gif|svg\+xml));base64,([A-Za-z0-9+/=]+)$/);
        if (!m) throw new HttpError(400, "Upload a PNG, JPG, WEBP, GIF or SVG image.");
        if (m[2].length > 700000) throw new HttpError(400, "Image must be under 512 KB.");
        const mid = id();
        const key = `media/${tid}/${mid}`;
        // Silently shrink library images to ~50 KB on the server (resize +
        // WebP). The uploader sees the same upload flow and URL either way.
        const compressed = await compressLibraryImage(Buffer.from(m[2], "base64"), m[1]);
        const storedDataUrl = `data:${compressed.mime};base64,${compressed.buffer.toString("base64")}`;
        const inBucket = await storagePut(key, compressed.buffer, compressed.mime);
        // Bucket when configured; Neon data_url fallback so uploads never break.
        await query("INSERT INTO media_assets(id,tenant_id,kind,mime,data_url,storage_key,name) VALUES($1,$2,$3,$4,$5,$6,$7)",
          [mid, tid, s(b.kind).slice(0, 40) || "image", compressed.mime, inBucket ? "" : storedDataUrl, inBucket ? key : "",
           s(b.name).trim().slice(0, 160) || "Uploaded image"])
          .catch(() => query("INSERT INTO media_assets(id,tenant_id,kind,mime,data_url,storage_key) VALUES($1,$2,$3,$4,$5,$6)",
            [mid, tid, s(b.kind).slice(0, 40) || "image", compressed.mime, inBucket ? "" : storedDataUrl, inBucket ? key : ""]));
        await audit(s(user.id), tid, "media.upload", compressed.mime);
        return { ok: true, url: `/api/media/${mid}`, bucketConfigured: storageConfigured(), bucketUsed: inBucket };
      }
      case "a.media-list-refresh": return { ok: true };
      case "a.media-delete": {
        const mid = s(b.mediaId);
        const asset = await one("SELECT id,storage_key FROM media_assets WHERE id=$1 AND tenant_id=$2", [mid, tid]);
        if (!asset) throw new HttpError(404, "Image not found in your Library.");
        const url = `/api/media/${mid}`;
        const usage = await query(`SELECT 'Panel logo / favicon / share image' AS place FROM tenants
            WHERE id=$2 AND (logo_url=$1 OR favicon_url=$1 OR og_image_url=$1 OR service_settings_json LIKE '%' || $1 || '%')
          UNION ALL SELECT 'Service icon: ' || name FROM services WHERE tenant_id=$2 AND icon_url=$1
          UNION ALL SELECT 'Category icon: ' || name FROM categories WHERE tenant_id=$2 AND icon_url=$1
          UNION ALL SELECT 'Payment logo: ' || name FROM payment_methods WHERE tenant_id=$2 AND logo_url=$1
          UNION ALL SELECT 'Page/blog cover: ' || title FROM tenant_pages WHERE tenant_id=$2 AND cover_url=$1
          LIMIT 20`, [url, tid]).catch(() => []);
        if (usage.length && !b.force)
          return { ok: false, inUse: usage.map((u) => s(u.place)) };
        await query("DELETE FROM media_assets WHERE id=$1 AND tenant_id=$2", [mid, tid]);
        if (s(asset.storage_key)) await storageDelete(s(asset.storage_key));
        await audit(s(user.id), tid, "media.delete", mid);
        return { ok: true, wasInUse: usage.map((u) => s(u.place)) };
      }
      case "a.appearance": {
        assertBrandingAllowed(tenant, [
          ["Custom logo", b.logoUrl === undefined ? s(tenant.logo_url) : s(b.logoUrl).slice(0, 500), s(tenant.logo_url)],
          ["Logo text", b.logoText === undefined ? s(tenant.logo_text) : s(b.logoText).trim().slice(0, 80), s(tenant.logo_text)],
          ["Favicon", b.faviconUrl === undefined ? s(tenant.favicon_url) : s(b.faviconUrl).slice(0, 500), s(tenant.favicon_url)],
          ["Share image", b.ogImageUrl === undefined ? s(tenant.og_image_url) : s(b.ogImageUrl).slice(0, 500), s(tenant.og_image_url)],
        ]);
        const landing = ["classic", "centered", "shop", "bold", "minimal", "split"].includes(s(b.landingLayout)) ? s(b.landingLayout) : "";
        let faqJson = s(tenant.faq_json);
        if (Array.isArray(b.faq)) {
          const clean = (b.faq as Record<string, unknown>[]).slice(0, 12)
            .map((f) => ({ q: s(f.q).trim(), a: s(f.a).trim() })).filter((f) => f.q && f.a);
          faqJson = JSON.stringify(clean);
        }
        const landingText = b.landingText === undefined ? s(tenant.landing_text_json) || "{}"
          : JSON.stringify(normalizeLandingText(b.landingText));
        await query(`UPDATE tenants SET theme=$1,accent=$2,landing_layout=$3,logo_text=$4,hero_title=$5,hero_subtitle=$6,faq_json=$7,
          logo_url=$9,seo_title=$10,seo_description=$11,seo_keywords=$12,og_image_url=$13,favicon_url=$14,landing_text_json=$15 WHERE id=$8`,
          [resolveThemeSlug(s(b.theme) || String(tenant.theme ?? "")), /^#[0-9a-fA-F]{6}$/.test(s(b.accent)) ? s(b.accent) : tenant.accent,
           landing, b.logoText === undefined ? s(tenant.logo_text) : s(b.logoText).trim().slice(0, 80),
           s(b.heroTitle).trim(), s(b.heroSubtitle).trim(), faqJson, tid,
           b.logoUrl === undefined ? s(tenant.logo_url) : s(b.logoUrl).slice(0,500),
           s(b.seoTitle).trim().slice(0,120), s(b.seoDescription).trim().slice(0,320),
           s(b.seoKeywords).trim().slice(0,300),
           b.ogImageUrl === undefined ? s(tenant.og_image_url) : s(b.ogImageUrl).slice(0,500),
           b.faviconUrl === undefined ? s(tenant.favicon_url) : s(b.faviconUrl).slice(0,500), landingText]);
        await audit(s(user.id), tid, "appearance.save", `${s(b.theme)}/${landing}`);
        return { ok: true };
      }
      case "a.integrations": {
        // Partial update: only fields present in the body change. Plain fields
        // present-but-blank clear; secret fields blank = keep saved value,
        // removed only via explicit clear* flags (clearDiscordWebhook etc.).
        const has = (k: string) => Object.prototype.hasOwnProperty.call(b, k) && b[k] !== undefined;
        const sets: string[] = []; const vals: unknown[] = [];
        const setCol = (col: string, v: unknown) => { vals.push(v); sets.push(`${col}=$${vals.length}`); };
        const plain: [string, string, ((v: string) => string) | undefined, string[]][] = [
          ["whatsapp", "whatsapp", undefined, []],
          ["telegram", "telegram", undefined, []],
          ["gaId", "ga_id", (v) => { if (v && !GA_RE.test(v)) throw new HttpError(400, "Google Analytics ID looks like G-XXXXXXXXXX."); return v.toUpperCase(); }, []],
          ["gtmId", "gtm_id", (v) => { if (v && !GTM_RE.test(v)) throw new HttpError(400, "Google Tag Manager ID looks like GTM-XXXXXXX."); return v.toUpperCase(); }, []],
          ["metaPixelId", "meta_pixel_id", (v) => { if (v && !META_PIXEL_RE.test(v)) throw new HttpError(400, "Meta Pixel ID is numbers only."); return v; }, []],
          ["tiktokPixelId", "tiktok_pixel_id", (v) => { if (v && !TIKTOK_PIXEL_RE.test(v)) throw new HttpError(400, "TikTok Pixel ID is letters/numbers only (no spaces)."); return v; }, []],
          ["socialInstagram", "social_instagram", undefined, ["instagram"]],
          ["socialTiktok", "social_tiktok", undefined, ["tiktok"]],
          ["socialYoutube", "social_youtube", undefined, ["youtube"]],
          ["socialFacebook", "social_facebook", undefined, ["facebook"]],
          ["socialX", "social_x", undefined, ["twitter"]],
          ["socialDiscord", "social_discord", undefined, []],
          ["supportEmail", "support_email", (v) => { if (v && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) throw new HttpError(400, "Support email looks invalid."); return v; }, []],
          ["turnstileSiteKey", "turnstile_site_key", (v) => { if (v && !TURNSTILE_KEY_RE.test(v)) throw new HttpError(400, "Turnstile site key looks invalid (copy it from Cloudflare)."); return v; }, []],
          ["livechatProvider", "livechat_provider", (v) => { const p2 = v.toLowerCase(); if (p2 && !/^[a-z0-9_-]{1,32}$/.test(p2)) throw new HttpError(400, "Live chat provider looks invalid."); return p2; }, []],
          ["livechatId", "livechat_id", (v) => { if (v && !/^[A-Za-z0-9._/-]{1,160}$/.test(v)) throw new HttpError(400, "Live chat ID looks invalid."); return v; }, []],
          ["customHeadCode", "custom_head_code", (v) => v.slice(0, 20000), []],
          ["customFooterCode", "custom_footer_code", (v) => v.slice(0, 20000), []],
        ];
        for (const [key, col, check, aliases] of plain) {
          const present = has(key) ? key : aliases.find((a) => has(a));
          if (!present) continue;
          const raw = col.startsWith("custom_") ? s(b[present]).trim() : s(b[present]).trim().slice(0, 300);
          setCol(col, check ? check(raw) : raw);
        }
        // Secret-bearing fields: non-blank replaces, blank keeps, clear* removes.
        const secret = (key: string, col: string, clearKey: string, validate?: (v: string) => string) => {
          const v = has(key) ? s(b[key]).trim() : "";
          if (v) setCol(col, encryptSecret(validate ? validate(v) : v));
          else if (b[clearKey]) setCol(col, "");
        };
        secret("discordWebhook", "discord_webhook_enc", "clearDiscordWebhook",
          (v) => httpsUrl(v, "Discord webhook URL", DISCORD_HOSTS));
        secret("slackWebhook", "slack_webhook_enc", "clearSlackWebhook",
          (v) => httpsUrl(v, "Slack webhook URL", SLACK_HOSTS));
        secret("turnstileSecret", "turnstile_secret_enc", "clearTurnstileSecret",
          (v) => { if (!TURNSTILE_KEY_RE.test(v)) throw new HttpError(400, "Turnstile secret key looks invalid (copy it from Cloudflare)."); return v; });
        secret("webhookSecret", "webhook_secret_enc", "clearWebhookSecret");
        secret("telegramBotToken", "telegram_bot_token_enc", "clearTelegramBotToken");
        // Social login (OAuth): client IDs plain, secrets encrypted blank=keep.
        for (const [key, col] of [["oauthGoogleClientId", "oauth_google_client_id"],
            ["oauthDiscordClientId", "oauth_discord_client_id"], ["oauthVkClientId", "oauth_vk_client_id"],
            ["oauthTelegramBotUsername", "oauth_telegram_bot_username"]] as [string, string][])
          if (has(key)) setCol(col, s(b[key]).trim().replace(/^@/, "").slice(0, 200));
        for (const [key, col] of [["oauthGoogleEnabled", "oauth_google_enabled"],
            ["oauthDiscordEnabled", "oauth_discord_enabled"], ["oauthVkEnabled", "oauth_vk_enabled"],
            ["oauthTelegramEnabled", "oauth_telegram_enabled"]] as [string, string][])
          if (has(key)) setCol(col, b[key] === true || s(b[key]) === "true");
        secret("oauthGoogleSecret", "oauth_google_secret_enc", "clearOauthGoogleSecret");
        secret("oauthDiscordSecret", "oauth_discord_secret_enc", "clearOauthDiscordSecret");
        secret("oauthVkSecret", "oauth_vk_secret_enc", "clearOauthVkSecret");
        secret("oauthTelegramBotToken", "oauth_telegram_bot_token_enc", "clearOauthTelegramBotToken");
        if (b.clearWebhook && !s(b.webhookSecret).trim()) setCol("webhook_secret_enc", "");
        // Webhook URL / Telegram chat ID are not echoed back to the UI, so
        // blank keeps the saved value too; clear flags remove them.
        if (has("webhookUrl") && s(b.webhookUrl).trim())
          setCol("webhook_url", httpsUrl(s(b.webhookUrl).trim(), "Webhook URL"));
        else if (b.clearWebhookUrl || b.clearWebhook) setCol("webhook_url", "");
        if (has("telegramChatId") && s(b.telegramChatId).trim())
          setCol("telegram_chat_id", s(b.telegramChatId).trim().slice(0, 64));
        else if (b.clearTelegramChatId) setCol("telegram_chat_id", "");
        // SMTP merges over the saved config; clearSmtp removes it. Port/secure
        // alone never create a phantom config when nothing else is saved.
        if (b.clearSmtp) setCol("smtp_enc", null);
        else {
          const smtpCfg: Record<string, string> = {};
          try { Object.assign(smtpCfg, tenant.smtp_enc ? JSON.parse(decryptSecret(s(tenant.smtp_enc))) : {}); } catch { /* replace */ }
          const hadSmtp = Object.keys(smtpCfg).length > 0;
          let smtpTouched = false;
          for (const key of ["smtpHost", "smtpUser", "smtpPass", "smtpFrom"] as const) {
            if (has(key) && s(b[key]).trim()) { smtpCfg[key] = s(b[key]).trim(); smtpTouched = true; }
          }
          if (has("smtpPort") && s(b.smtpPort).trim()) {
            const port = Number(s(b.smtpPort).trim());
            if (!Number.isInteger(port) || port < 1 || port > 65535) throw new HttpError(400, "SMTP port must be a number like 587 or 465.");
            if (hadSmtp || smtpTouched) { smtpCfg.smtpPort = String(port); smtpTouched = true; }
          }
          if (has("smtpSecure") && (hadSmtp || smtpTouched)) {
            smtpCfg.smtpSecure = String(b.smtpSecure === true || s(b.smtpSecure) === "true");
            smtpTouched = true;
          }
          if (smtpTouched) setCol("smtp_enc", encryptSecret(JSON.stringify(smtpCfg)));
        }
        if (sets.length) {
          vals.push(tid);
          await query(`UPDATE tenants SET ${sets.join(",")} WHERE id=$${vals.length}`, vals);
        }
        await audit(s(user.id), tid, "integrations.save", sets.map((x) => x.split("=")[0]).join(","));
        const fresh = await one("SELECT * FROM tenants WHERE id=$1", [tid]);
        return { ok: true, integrationsConfigured: fresh ? integrationsConfiguredFor(fresh) : integrationsConfiguredFor(tenant) };
      }
      case "a.integration-test": {
        const kind = s(b.kind).trim().toLowerCase();
        const formatCheck = (label: string, value: string, re: RegExp, hint: string) => {
          if (!value) throw new HttpError(400, `Save your ${label} first, then test.`);
          if (!re.test(value)) throw new HttpError(400, `${label} format looks wrong — ${hint}.`);
          return { ok: true, message: `${label} format looks valid (${value}). It loads on your panel; confirm live hits in the provider dashboard.` };
        };
        if (kind === "ga" || kind === "google-analytics")
          return formatCheck("Google Analytics ID", s(tenant.ga_id), GA_RE, "it looks like G-XXXXXXXXXX");
        if (kind === "gtm" || kind === "google-tag-manager")
          return formatCheck("Google Tag Manager ID", s(tenant.gtm_id), GTM_RE, "it looks like GTM-XXXXXXX");
        if (kind === "meta" || kind === "meta-pixel")
          return formatCheck("Meta Pixel ID", s(tenant.meta_pixel_id), META_PIXEL_RE, "it is numbers only");
        if (kind === "tiktok" || kind === "tiktok-pixel")
          return formatCheck("TikTok Pixel ID", s(tenant.tiktok_pixel_id), TIKTOK_PIXEL_RE, "letters/numbers only, no spaces");
        if (kind === "turnstile") {
          if (!tenant.turnstile_site_key || !tenant.turnstile_secret_enc)
            throw new HttpError(400, "Save Turnstile site key and secret key first, then test.");
          if (!TURNSTILE_KEY_RE.test(s(tenant.turnstile_site_key)))
            throw new HttpError(400, "Turnstile site key format looks wrong — copy it again from Cloudflare.");
          return { ok: true, message: "Turnstile site key format looks valid and a secret key is saved. The widget verifies on your panel forms." };
        }
        if (kind === "discord" || kind === "slack") {
          const enc = kind === "discord" ? tenant.discord_webhook_enc : tenant.slack_webhook_enc;
          const label = kind === "discord" ? "Discord" : "Slack";
          if (!enc) throw new HttpError(400, `Save a ${label} webhook URL first.`);
          const text = `PanelForge test from ${s(tenant.name)} (${s(tenant.slug)}) — ${label} alerts are connected.`;
          const res = await fetch(decryptSecret(s(enc)), { method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(kind === "discord" ? { content: text } : { text }),
            signal: AbortSignal.timeout(10000),
          }).catch((e) => { throw new HttpError(502, `${label} webhook failed: ${e instanceof Error ? e.message : "network"}`); });
          if (!res.ok) throw new HttpError(502, `${label} webhook replied HTTP ${res.status}. Check the webhook URL is still active.`);
          return { ok: true, message: `${label} test message sent. Check your channel.` };
        }
        if (kind === "webhook") {
          if (!tenant.webhook_url) throw new HttpError(400, "Save a webhook URL first.");
          const payload = JSON.stringify({ event: "panelforge.test", panel: slug, at: new Date().toISOString() });
          const secret = tenant.webhook_secret_enc ? decryptSecret(s(tenant.webhook_secret_enc)) : "";
          const res = await fetch(s(tenant.webhook_url), { method: "POST",
            headers: { "content-type": "application/json",
              ...(secret ? { "x-panelforge-signature": createHmac("sha256", secret).update(payload).digest("hex") } : {}) },
            body: payload, signal: AbortSignal.timeout(10000) }).catch((e) => { throw new HttpError(502, `Webhook failed: ${e instanceof Error ? e.message : "network"}`); });
          if (!res.ok) throw new HttpError(502, `Webhook endpoint replied HTTP ${res.status}.`);
          return { ok: true, message: `Test webhook delivered (HTTP ${res.status}).` };
        }
        if (kind === "telegram") {
          if (!tenant.telegram_bot_token_enc || !tenant.telegram_chat_id)
            throw new HttpError(400, "Save Telegram bot token and chat ID first.");
          const botToken = decryptSecret(s(tenant.telegram_bot_token_enc));
          const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
            method: "POST", headers: { "content-type": "application/json" },
            body: JSON.stringify({ chat_id: s(tenant.telegram_chat_id), text: `PanelForge test from ${s(tenant.name)} (${s(tenant.slug)})` }),
            signal: AbortSignal.timeout(10000) });
          const data = await res.json().catch(() => ({})) as Record<string, unknown>;
          if (!res.ok || data.ok !== true) throw new HttpError(502, `Telegram test failed: ${s(data.description) || res.status}`);
          return { ok: true, message: "Telegram test message sent." };
        }
        if (kind === "smtp") {
          const to = s(b.to).trim() || s(tenant.support_email) || s(user.email);
          await sendTenantEmail(tenant, to, `PanelForge SMTP test — ${s(tenant.name)}`,
            "SMTP is working. Customer emails can be sent from this panel.");
          return { ok: true, message: `Test email sent to ${to}.` };
        }
        throw new HttpError(400, "Pick a test: ga, gtm, meta, tiktok, turnstile, discord, slack, webhook, telegram or smtp.");
      }
      case "a.customer-reset-password": {
        const cust = await one("SELECT id,email FROM users WHERE id=$1 AND tenant_id=$2", [s(b.customerId), tid]);
        if (!cust) throw new HttpError(404, "Customer not found on this panel.");
        const temp = "Temp-" + token().slice(0, 10) + "!";
        await query("UPDATE users SET password_hash=$1 WHERE id=$2", [hashPassword(temp), cust.id]);
        await query("DELETE FROM sessions WHERE user_id=$1", [cust.id]);
        await audit(s(user.id), tid, "customer.password_reset", s(cust.email));
        return { ok: true, tempPassword: temp, message: `Temporary password for ${s(cust.email)}: ${temp} — share it securely; customer should change it after login.` };
      }
      case "a.customer-api-reset": {
        const rows = await query("UPDATE users SET api_key_hash=NULL WHERE id=$1 AND tenant_id=$2 RETURNING id", [s(b.customerId), tid]);
        if (!rows.length) throw new HttpError(404, "Customer not found on this panel.");
        await audit(s(user.id), tid, "customer.api_reset", s(b.customerId));
        return { ok: true };
      }
      case "a.service-toggle": {
        const rows = await query("UPDATE services SET status=$1 WHERE id=$2 AND tenant_id=$3 RETURNING id",
          [s(b.status) === "disabled" ? "disabled" : "active", s(b.serviceId), tid]);
        if (!rows.length) throw new HttpError(404, "Service not found.");
        return { ok: true };
      }
      case "a.drip-status": {
        const status = ["paused", "canceled", "active"].includes(s(b.status)) ? s(b.status) : "";
        if (!status) throw new HttpError(400, "Pick pause, resume or cancel.");
        const rows = await query("UPDATE drip_orders SET status=$1, next_run_at=now(), updated_at=now() WHERE id=$2 AND tenant_id=$3 AND status<>'completed' RETURNING *",
          [status, s(b.dripId), tid]);
        if (!rows.length) throw new HttpError(404, "Drip-feed order not found.");
        await audit(s(user.id), tid, "drip.status", `${s(b.dripId)} ${status}`);
        return { drip: rows[0] };
      }
      case "a.coupon-toggle": {
        const rows = await query("UPDATE coupons SET status=$1 WHERE id=$2 AND tenant_id=$3 RETURNING id",
          [s(b.status) === "disabled" ? "disabled" : "active", s(b.couponId), tid]);
        if (!rows.length) throw new HttpError(404, "Coupon not found.");
        return { ok: true };
      }
      case "a.ticket-reply": {
        const t = await one("SELECT * FROM tickets WHERE id=$1 AND tenant_id=$2", [s(b.ticketId), tid]);
        if (!t) throw new HttpError(404, "Ticket not found.");
        if (!s(b.message).trim()) throw new HttpError(400, "Write a message first.");
        const msgId = id();
        await query("INSERT INTO ticket_messages(id,ticket_id,tenant_id,author_id,author_role,body) VALUES($1,$2,$3,$4,'admin',$5)", [msgId, t.id, tid, user.id, s(b.message).trim()]);
        await query("UPDATE tickets SET status='answered',solved_at=NULL,last_message_at=now(),updated_at=now() WHERE id=$1", [t.id]);
        await query("INSERT INTO notifications(id,tenant_id,user_id,title,body) VALUES($1,$2,$3,'Ticket reply',$4)", [id(), tid, t.user_id, s(t.subject)]);
        return { ok: true, messageId: msgId, status: "answered" };
      }
      case "a.customer-add": {
        const email = s(b.email).trim().toLowerCase();
        const temp = s(b.password).trim() || ("Temp-" + token().slice(0, 10) + "!");
        const created = await signupCustomer(slug, email, s(b.name), temp, undefined, { customFields: b.customFields ?? b.custom_fields, skipCustomFieldValidation: true });
        if (Number(b.discountPct) > 0) await query("UPDATE users SET discount_pct=$1 WHERE id=$2", [Math.min(90, Number(b.discountPct)), created.user.id]);
        if (Number(b.balance) > 0) await adjustBalance(tid, s(created.user.id), String(Number(b.balance)), "Starting balance added by admin", `adj:${id()}`);
        await audit(s(user.id), tid, "customer.add", email);
        return { ok: true, customer: created.user, tempPassword: s(b.password).trim() ? null : temp,
          message: s(b.password).trim() ? "Customer added." : `Customer added. Temporary password: ${temp}` };
      }
      case "a.customer-discount": {
        const pct = Math.min(90, Math.max(0, Number(b.discountPct) || 0));
        const rows = await query("UPDATE users SET discount_pct=$1 WHERE id=$2 AND tenant_id=$3 RETURNING id", [pct, s(b.customerId), tid]);
        if (!rows.length) throw new HttpError(404, "Customer not found.");
        await audit(s(user.id), tid, "customer.discount", `${s(b.customerId)} ${pct}%`);
        return { ok: true };
      }
      case "a.customer-custom-price": {
        const cust = await one("SELECT id FROM users WHERE id=$1 AND tenant_id=$2", [s(b.customerId), tid]);
        if (!cust) throw new HttpError(404, "Customer not found on this panel.");
        const svc = await one("SELECT id FROM services WHERE id=$1 AND tenant_id=$2", [s(b.serviceId), tid]);
        if (!svc) throw new HttpError(404, "Service not found on this panel.");
        const rateRaw = b.rate ?? b.ratePer1000 ?? b.rate_per_1000;
        if (rateRaw === undefined || rateRaw === null || s(rateRaw).trim() === "" || Number(rateRaw) === 0) {
          await query("DELETE FROM user_service_prices WHERE tenant_id=$1 AND user_id=$2 AND service_id=$3", [tid, cust.id, svc.id]);
          await audit(s(user.id), tid, "customer.custom_price_clear", `${s(cust.id)} ${s(svc.id)}`);
        } else {
          const rate = Number(rateRaw);
          if (!Number.isFinite(rate) || rate < 0 || rate > 1000000000)
            throw new HttpError(400, "Custom rate must be a positive number (empty or 0 clears it).");
          await query(`INSERT INTO user_service_prices(tenant_id,user_id,service_id,rate_per_1000)
            VALUES($1,$2,$3,$4) ON CONFLICT(user_id,service_id)
            DO UPDATE SET tenant_id=EXCLUDED.tenant_id, rate_per_1000=EXCLUDED.rate_per_1000, updated_at=now()`,
            [tid, cust.id, svc.id, rate.toFixed(6)]);
          await audit(s(user.id), tid, "customer.custom_price", `${s(cust.id)} ${s(svc.id)} ${rate}`);
        }
        const customPrices = (await query(`SELECT * FROM user_service_prices
          WHERE tenant_id=$1 AND user_id=$2 ORDER BY service_id`, [tid, cust.id])).map(publicCustomPrice);
        return { ok: true, customPrices };
      }
      case "a.customer-profile-update": {
        const cust = await one("SELECT id,name,email,scope_key FROM users WHERE id=$1 AND tenant_id=$2", [s(b.customerId), tid]);
        if (!cust) throw new HttpError(404, "Customer not found on this panel.");
        const name = b.name === undefined ? s(cust.name) : s(b.name).trim();
        if (!name) throw new HttpError(400, "Enter the customer's name.");
        const email = b.email === undefined ? s(cust.email) : s(b.email).trim().toLowerCase();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpError(400, "Enter a valid email address.");
        const clash = await one("SELECT id FROM users WHERE email=$1 AND scope_key=$2 AND id<>$3", [email, cust.scope_key, cust.id]);
        if (clash) throw new HttpError(409, "Another account on this panel already uses that email.");
        await query("UPDATE users SET name=$1,email=$2 WHERE id=$3 AND tenant_id=$4", [name.slice(0, 120), email, cust.id, tid]);
        await audit(s(user.id), tid, "customer.profile_update", `${s(cust.id)} ${email}`);
        return { ok: true, customer: { id: cust.id, name: name.slice(0, 120), email } };
      }
      case "a.customer-chat": {
        const cust = await one("SELECT id,name FROM users WHERE id=$1 AND tenant_id=$2", [s(b.customerId), tid]);
        if (!cust) throw new HttpError(404, "Customer not found on this panel.");
        const message = s(b.message).trim().slice(0, 4000);
        const ticketId = id();
        await query("INSERT INTO tickets(id,tenant_id,user_id,subject,category,priority,last_message_at) VALUES($1,$2,$3,$4,'general','normal',now())",
          [ticketId, tid, cust.id, message ? message.slice(0, 120) : "Chat with admin"]);
        if (message) {
          await query("INSERT INTO ticket_messages(id,ticket_id,tenant_id,author_id,author_role,body) VALUES($1,$2,$3,$4,'admin',$5)",
            [id(), ticketId, tid, user.id, message]);
          await query("UPDATE tickets SET status='answered',last_message_at=now(),updated_at=now() WHERE id=$1", [ticketId]);
          await query("INSERT INTO notifications(id,tenant_id,user_id,title,body) VALUES($1,$2,$3,'Message from admin',$4)",
            [id(), tid, cust.id, message.slice(0, 200)]);
        }
        await audit(s(user.id), tid, "customer.chat", `${s(cust.id)} ticket ${ticketId}`);
        return { ok: true, ticketId };
      }
      case "a.customer-login-as": {
        const cust = await one("SELECT * FROM users WHERE id=$1 AND tenant_id=$2 AND role='customer'", [s(b.customerId), tid]);
        if (!cust) throw new HttpError(404, "Customer not found.");
        await audit(s(user.id), tid, "admin.login_as_customer", s(cust.email));
        return { ok: true, redirect: `/panel/${slug}`,
          __session: await makeSessionFor(s(cust.id), user, `/panel/${slug}/admin`), __cookie: customerCookie(slug) };
      }
      case "a.customers-bulk": {
        const ids = Array.isArray(b.customerIds) ? b.customerIds.map(s).slice(0, 500) : [];
        if (!ids.length) throw new HttpError(400, "Select at least one customer.");
        const customers = await query("SELECT id,email FROM users WHERE tenant_id=$1 AND id = ANY($2)", [tid, ids]);
        if (s(b.bulkAction) === "ban" || s(b.bulkAction) === "unban") {
          const status = s(b.bulkAction) === "ban" ? "suspended" : "active";
          await query("UPDATE users SET status=$1 WHERE tenant_id=$2 AND id = ANY($3)", [status, tid, ids]);
          if (status === "suspended") await query("DELETE FROM sessions WHERE user_id = ANY($1)", [ids]);
          await audit(s(user.id), tid, "customers.bulk_status", `${status} ${customers.length}`);
          return { ok: true, count: customers.length, message: `${customers.length} customers ${status === "suspended" ? "banned" : "unbanned"}.` };
        }
        if (s(b.bulkAction) === "message") {
          const title = s(b.title).trim(); const bodyText = s(b.body).trim();
          if (!title || !bodyText) throw new HttpError(400, "Message title and body required.");
          let emailed = 0;
          for (const c of customers) {
            await query("INSERT INTO notifications(id,tenant_id,user_id,title,body) VALUES($1,$2,$3,$4,$5)", [id(), tid, c.id, title, bodyText]);
            if (tenant.smtp_enc) {
              try { await sendTenantEmail(tenant, s(c.email), title, bodyText); emailed++; } catch { /* in-app still delivered */ }
            }
          }
          await audit(s(user.id), tid, "customers.bulk_message", `${title} -> ${customers.length}, emailed ${emailed}`);
          return { ok: true, count: customers.length, emailed,
            message: tenant.smtp_enc ? `Sent in-app to ${customers.length}; emailed ${emailed}.` : `Sent in-app to ${customers.length}. Save SMTP in Integrations to also email.` };
        }
        throw new HttpError(400, "Pick ban, unban or message.");
      }
      case "a.services-bulk": {
        const ids = Array.isArray(b.serviceIds) ? b.serviceIds.map(s).slice(0, 1000) : [];
        if (!ids.length) throw new HttpError(400, "Select at least one service.");
        if (s(b.bulkAction) === "enable" || s(b.bulkAction) === "disable") {
          if (s(b.bulkAction) === "enable" && !isPremium(tenant)) {
            const activeRow = await one(`SELECT count(*)::int AS c FROM services
              WHERE tenant_id=$1 AND status='active' AND NOT (id = ANY($2))`, [tid, ids]);
            const enabling = await one(`SELECT count(*)::int AS c FROM services
              WHERE tenant_id=$1 AND id = ANY($2)`, [tid, ids]);
            if (Number(activeRow?.c ?? 0) + Number(enabling?.c ?? 0) > FREE_SERVICE_LIMIT)
              throw new HttpError(403, `Free panels can have up to ${FREE_SERVICE_LIMIT} active services. Upgrade to Premium ($${PREMIUM_PRICE_USD} lifetime) for unlimited services.`);
          }
          const rows = await query("UPDATE services SET status=$1 WHERE tenant_id=$2 AND id = ANY($3) RETURNING id",
            [s(b.bulkAction) === "enable" ? "active" : "disabled", tid, ids]);
          return { ok: true, count: rows.length };
        }
        if (s(b.bulkAction) === "markup") {
          const pct = Number(b.markup);
          if (!Number.isFinite(pct)) throw new HttpError(400, "Enter markup percent.");
          const rows = await query(`UPDATE services SET rate_per_1000=round(cost_per_1000*(1+$1::numeric/100),6)
            WHERE tenant_id=$2 AND id = ANY($3) AND cost_per_1000>0 RETURNING id`, [pct, tid, ids]);
          return { ok: true, count: rows.length };
        }
        if (s(b.bulkAction) === "category") {
          const rows = await query("UPDATE services SET category_id=$1 WHERE tenant_id=$2 AND id = ANY($3) RETURNING id",
            [s(b.categoryId) || null, tid, ids]);
          return { ok: true, count: rows.length };
        }
        if (s(b.bulkAction) === "delete") {
          const rows = await query("DELETE FROM services WHERE tenant_id=$1 AND id = ANY($2) RETURNING id", [tid, ids]);
          return { ok: true, count: rows.length };
        }
        throw new HttpError(400, "Pick enable, disable, markup, category or delete.");
      }
      case "a.popup-add": {
        // v12 fields: icon/kind/serviceIds/discountPct/promoCode/onlyCustomers
        // (snake_case accepted too); body HTML sanitised in normalizePopupInput.
        const pop = normalizePopupInput(b);
        const popupId = id();
        await query(`INSERT INTO popups(id,tenant_id,title,body,target,enabled,starts_at,ends_at,
            icon,kind,service_ids,discount_pct,promo_code,only_customers)
          VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
          [popupId, tid, pop.title, pop.body, pop.target, pop.enabled, pop.startsAt, pop.endsAt,
           pop.icon, pop.kind, pop.serviceIds, pop.discountPct, pop.promoCode, pop.onlyCustomers]);
        await audit(s(user.id), tid, "popup.add", pop.title);
        return { ok: true, popupId, id: popupId };
      }
      case "a.popup-update": {
        const pop = normalizePopupInput(b, { enabledDefault: false });
        const rows = await query(`UPDATE popups SET title=$1,body=$2,target=$3,enabled=$4,starts_at=$5,ends_at=$6,
            icon=$7,kind=$8,service_ids=$9,discount_pct=$10,promo_code=$11,only_customers=$12,updated_at=now()
          WHERE id=$13 AND tenant_id=$14 RETURNING id`,
          [pop.title, pop.body, pop.target, pop.enabled, pop.startsAt, pop.endsAt,
           pop.icon, pop.kind, pop.serviceIds, pop.discountPct, pop.promoCode, pop.onlyCustomers,
           s(b.popupId ?? b.id), tid]);
        if (!rows.length) throw new HttpError(404, "Pop-up not found.");
        return { ok: true };
      }
      case "a.popup-delete": {
        await query("DELETE FROM popups WHERE id=$1 AND tenant_id=$2", [s(b.popupId), tid]);
        return { ok: true };
      }
      case "a.service-settings": {
        const { action: _action, slug: _slug, ...rest } = b;
        const raw = b.settings ?? b.serviceSettings ?? b.service_settings ?? rest;
        const settings = normalizeServiceSettings(raw);
        await query("UPDATE tenants SET service_settings_json=$1 WHERE id=$2", [JSON.stringify(settings), tid]);
        await audit(s(user.id), tid, "service_settings.save", "");
        return { ok: true, service_settings: settings, serviceSettings: settings };
      }
      case "a.registration-fields": {
        const raw = b.fields ?? b.registrationFields ?? b.registration_fields;
        const fields = normalizeRegistrationFields(raw);
        await query("UPDATE tenants SET registration_fields_json=$1 WHERE id=$2", [JSON.stringify(fields), tid]);
        await audit(s(user.id), tid, "registration_fields.save", `${fields.length} field(s)`);
        return { ok: true, registration_fields: fields, registrationFields: fields };
      }
      case "a.page-save": {
        const pageSlug = s(b.pageSlug ?? b.slug).trim().toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/^-|-$/g, "");
        if (!pageSlug || !s(b.title).trim()) throw new HttpError(400, "Page slug and title required.");
        const kindRaw = b.kind === undefined ? null : s(b.kind).trim().toLowerCase();
        if (kindRaw !== null && !["page", "blog", "system"].includes(kindRaw)) throw new HttpError(400, "Page kind must be page or blog.");
        const pageType = b.pageType === undefined && b.page_type === undefined ? null
          : s(b.pageType ?? b.page_type).trim().toLowerCase();
        if (pageType !== null && !["page", "link"].includes(pageType))
          throw new HttpError(400, "Page type must be page or link.");
        const linkUrl = b.linkUrl === undefined && b.link_url === undefined ? null
          : s(b.linkUrl ?? b.link_url).trim().slice(0, 2000);
        if (pageType === "link" && linkUrl !== null && !/^(https?:\/\/|\/)/.test(linkUrl))
          throw new HttpError(400, "Link URL must start with https:// or /.");
        const visibility = b.visibility === undefined ? null : s(b.visibility).trim().toLowerCase();
        if (visibility !== null && !["footer", "sidebar", "customers", "hidden"].includes(visibility))
          throw new HttpError(400, "Visibility must be footer, sidebar, customers or hidden.");
        const coverUrl = b.coverUrl === undefined && b.cover_url === undefined ? null
          : s(b.coverUrl ?? b.cover_url).trim().slice(0, 2000);
        if (coverUrl && !/^(https?:\/\/|\/)/.test(coverUrl)) throw new HttpError(400, "Cover must be an https:// URL or an uploaded media path.");
        // Undefined optional fields stay untouched on update (COALESCE) and
        // fall back to column defaults on insert.
        const opt = (v: unknown, max: number) => v === undefined ? null : s(v).trim().slice(0, max);
        const fields = [tid, pageSlug, s(b.title).trim(), s(b.body), s(b.status) === "draft" ? "draft" : "published",
          Math.floor(Number(b.sort) || 0), kindRaw,
          opt(b.metaTitle ?? b.meta_title, 160), opt(b.metaDescription ?? b.meta_description, 320),
          opt(b.excerpt, 500), coverUrl,
          visibility !== null ? visibility === "footer"
            : b.showInFooter === undefined && b.show_in_footer === undefined ? null : Boolean(b.showInFooter ?? b.show_in_footer),
          pageType, linkUrl, visibility, opt(b.metaKeywords ?? b.meta_keywords, 300)];
        if (b.pageId) {
          const upd = await query(`UPDATE tenant_pages SET slug=$2,title=$3,body=$4,status=$5,sort=$6,
              kind=COALESCE($7,kind),meta_title=COALESCE($8,meta_title),meta_description=COALESCE($9,meta_description),
              excerpt=COALESCE($10,excerpt),cover_url=COALESCE($11,cover_url),show_in_footer=COALESCE($12,show_in_footer),
              page_type=COALESCE($13,page_type),link_url=COALESCE($14,link_url),
              visibility=COALESCE($15,visibility),meta_keywords=COALESCE($16,meta_keywords),
              updated_at=now()
            WHERE id=$17 AND tenant_id=$1 RETURNING id`, [...fields, s(b.pageId)]);
          if (!upd.length) throw new HttpError(404, "Page not found.");
        } else {
          try {
            await query(`INSERT INTO tenant_pages(id,tenant_id,slug,title,body,status,sort,kind,meta_title,meta_description,excerpt,cover_url,show_in_footer,page_type,link_url,visibility,meta_keywords)
              VALUES($17,$1,$2,$3,$4,$5,$6,COALESCE($7,'page'),COALESCE($8,''),COALESCE($9,''),COALESCE($10,''),COALESCE($11,''),COALESCE($12,true),COALESCE($13,'page'),COALESCE($14,''),COALESCE($15,'footer'),COALESCE($16,''))`,
              [...fields, id()]);
          } catch { throw new HttpError(409, "A page with that slug already exists."); }
        }
        await audit(s(user.id), tid, "page.save", `${kindRaw || "page"}:${pageSlug}`);
        return { ok: true };
      }
      case "a.seo-optimize": {
        // One-tap SEO fixes: fill missing meta with sensible generated text.
        const fix = s(b.fix);
        const name = s(tenant.name);
        if (fix === "meta") {
          await query(`UPDATE tenants SET
            seo_title=CASE WHEN seo_title='' THEN $1 ELSE seo_title END,
            seo_description=CASE WHEN seo_description='' THEN $2 ELSE seo_description END,
            seo_keywords=CASE WHEN seo_keywords='' THEN $3 ELSE seo_keywords END
            WHERE id=$4`,
            [`${name} — Cheap SMM Panel | Followers, Likes, Views`,
             `Buy Instagram followers, TikTok views and YouTube subscribers at honest prices on ${name}. Fast start, secure payments, refund protection.`,
             "smm panel, instagram followers, tiktok views, youtube subscribers, cheap smm", tid]);
          await audit(s(user.id), tid, "seo.optimize", "meta");
          return { ok: true, message: "Panel meta title, description and keywords filled." };
        }
        if (fix === "blog-meta" || fix === "page-meta") {
          const kind = fix === "blog-meta" ? "blog" : "page";
          const rows = await query(
            "SELECT id,title,body,excerpt FROM tenant_pages WHERE tenant_id=$1 AND kind=$2 AND status='published'", [tid, kind]);
          let fixed = 0;
          for (const pg of rows) {
            const plain = s(pg.body).replace(/[#*\[\]()]/g, "").replace(/\s+/g, " ").trim();
            const desc = (s(pg.excerpt) || plain).slice(0, 155);
            const upd = await query(`UPDATE tenant_pages SET
              meta_title=CASE WHEN meta_title='' THEN $1 ELSE meta_title END,
              meta_description=CASE WHEN meta_description='' THEN $2 ELSE meta_description END,
              excerpt=CASE WHEN excerpt='' THEN $3 ELSE excerpt END,
              meta_keywords=CASE WHEN meta_keywords='' THEN $4 ELSE meta_keywords END
              WHERE id=$5 RETURNING id`,
              [`${s(pg.title)} | ${name}`, desc, plain.slice(0, 160),
               s(pg.title).toLowerCase().replace(/[^a-z0-9 ]/g, "").split(" ").filter(Boolean).slice(0, 6).join(", "),
               pg.id]);
            if (upd.length) fixed++;
          }
          await audit(s(user.id), tid, "seo.optimize", fix);
          return { ok: true, message: `SEO meta checked on ${fixed} ${kind} page(s) — missing fields filled.` };
        }
        throw new HttpError(400, "Unknown SEO fix.");
      }
      case "a.page-delete": {
        await query("DELETE FROM tenant_pages WHERE id=$1 AND tenant_id=$2", [s(b.pageId), tid]);
        return { ok: true };
      }
      case "a.manager-save": {
        const email = s(b.email).trim().toLowerCase();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpError(400, "Enter the manager's platform-account email.");
        const role = MANAGER_ROLES[s(b.role).toLowerCase()] ? s(b.role).toLowerCase() : "agent";
        const perms = Array.isArray(b.permissions) && b.permissions.length
          ? b.permissions.map(s).filter((x) => MANAGER_PERMISSIONS.includes(x))
          : MANAGER_ROLES[role].permissions;
        // Accessible panels: owner selects from their own panels; one manager
        // row per panel, deselected panels lose access.
        const ownerPanels = await query("SELECT id,name FROM tenants WHERE owner_user_id=$1", [tenant.owner_user_id]);
        const wanted = Array.isArray(b.panelIds) && b.panelIds.length
          ? ownerPanels.filter((pn) => (b.panelIds as unknown[]).map(s).includes(s(pn.id)))
          : ownerPanels.filter((pn) => s(pn.id) === tid);
        if (!wanted.length) throw new HttpError(400, "Select at least one accessible panel.");
        for (const pn of wanted)
          await query(`INSERT INTO tenant_managers(id,tenant_id,email,role,permissions,status,invited_by)
            VALUES($1,$2,$3,$4,$5,'invited',$6)
            ON CONFLICT(tenant_id,email) DO UPDATE SET role=$4,permissions=$5,updated_at=now()`,
            [id(), pn.id, email, role, JSON.stringify(perms), user.id]);
        const removeIds = ownerPanels.filter((pn) => !wanted.some((w) => s(w.id) === s(pn.id))).map((pn) => pn.id);
        if (removeIds.length)
          await query("DELETE FROM tenant_managers WHERE email=$1 AND tenant_id = ANY($2)", [email, removeIds]);
        const existing = await one("SELECT id FROM users WHERE email=$1 AND scope_key='platform'", [email]);
        if (existing) await query("INSERT INTO notifications(id,tenant_id,user_id,title,body) VALUES($1,$2,$3,'Manager invite',$4)",
          [id(), tid, existing.id, `You can now manage ${wanted.map((pn) => s(pn.name)).join(", ")} as ${MANAGER_ROLES[role].label}.`]);
        await audit(s(user.id), tid, "manager.save", `${email} ${role} panels=${wanted.length} ${perms.join(",")}`);
        return { ok: true, message: existing
          ? `Manager saved as ${MANAGER_ROLES[role].label} for ${wanted.length} panel(s) and notified.`
          : "Invite saved. Ask them to create a platform account with this exact email, then open the panel admin." };
      }
      case "a.manager-delete": {
        await query("DELETE FROM tenant_managers WHERE id=$1 AND tenant_id=$2", [s(b.managerId), tid]);
        await audit(s(user.id), tid, "manager.delete", s(b.managerId));
        return { ok: true };
      }
      case "a.status-save": {
        const st = normalizeCustomerStatus(b);
        if (s(b.id)) {
          const rows = await query(`UPDATE customer_statuses SET name=$1,icon_url=$2,expenses_from=$3,
            expenses_to=$4,discount_pct=$5 WHERE id=$6 AND tenant_id=$7 RETURNING id`,
            [st.name, st.iconUrl, st.expensesFrom, st.expensesTo, st.discountPct, s(b.id), tid]);
          if (!rows.length) throw new HttpError(404, "Status not found.");
        } else {
          await query(`INSERT INTO customer_statuses(id,tenant_id,name,icon_url,expenses_from,expenses_to,discount_pct)
            VALUES($1,$2,$3,$4,$5,$6,$7)`,
            [id(), tid, st.name, st.iconUrl, st.expensesFrom, st.expensesTo, st.discountPct]);
        }
        await audit(s(user.id), tid, "status.save", st.name);
        return { ok: true, statuses: await customerStatusesFor(tid) };
      }
      case "a.status-delete": {
        await query("DELETE FROM customer_statuses WHERE id=$1 AND tenant_id=$2", [s(b.id), tid]);
        await audit(s(user.id), tid, "status.delete", s(b.id));
        return { ok: true, statuses: await customerStatusesFor(tid) };
      }
      case "a.affiliate-withdrawal-decide": {
        const w = await decideAffiliateWithdrawal(tid, s(b.id), b.approve === true);
        await audit(s(user.id), tid, "affiliate.withdrawal_decide", `${w.id} ${w.status}`);
        return { ok: true, withdrawal: w };
      }
      case "a.api-key-admin": {
        const key = "pf_admin_" + token();
        await query("UPDATE tenants SET admin_api_key_hash=$1 WHERE id=$2", [sha256(key), tid]);
        await audit(s(user.id), tid, "admin_api_key.generated", "");
        return { ok: true, apiKey: key, message: "Copy it now — shown once, stored hashed. Old admin key stops working." };
      }
      case "a.notification-matrix": {
        const matrix = (b.matrix && typeof b.matrix === "object") ? b.matrix : {};
        await query("UPDATE tenants SET notification_matrix=$1 WHERE id=$2", [JSON.stringify(matrix), tid]);
        return { ok: true };
      }
      case "a.canned-save": {
        const replies = Array.isArray(b.replies) ? b.replies.map(s).map((x) => x.trim()).filter(Boolean).slice(0, 50) : [];
        await query("UPDATE tenants SET canned_replies=$1 WHERE id=$2", [JSON.stringify(replies), tid]);
        return { ok: true };
      }
      case "a.ticket-close": {
        const rows = await query("UPDATE tickets SET status='closed',updated_at=now() WHERE id=$1 AND tenant_id=$2 RETURNING id", [s(b.ticketId), tid]);
        if (!rows.length) throw new HttpError(404, "Ticket not found.");
        return { ok: true, status: "closed", ticketStats: await ticketStatsFor(tid) };
      }
      case "a.ticket-solved": {
        const rows = await query("UPDATE tickets SET status='solved',solved_at=now(),updated_at=now() WHERE id=$1 AND tenant_id=$2 RETURNING *", [s(b.ticketId), tid]);
        if (!rows.length) throw new HttpError(404, "Ticket not found.");
        await query("INSERT INTO notifications(id,tenant_id,user_id,title,body) VALUES($1,$2,$3,'Ticket solved',$4)",
          [id(), tid, rows[0].user_id, s(rows[0].subject)]);
        return { ok: true, status: "solved", ticket: strip(rows)[0], ticketStats: await ticketStatsFor(tid) };
      }
      case "a.ticket-reopen": {
        const rows = await query("UPDATE tickets SET status='open',solved_at=NULL,updated_at=now() WHERE id=$1 AND tenant_id=$2 RETURNING *", [s(b.ticketId), tid]);
        if (!rows.length) throw new HttpError(404, "Ticket not found.");
        return { ok: true, status: "open", ticket: strip(rows)[0], ticketStats: await ticketStatsFor(tid) };
      }
      case "a.poll": {
        const [unread, pendingPayments, latestMsg] = await Promise.all([
          one("SELECT count(*)::int AS c FROM notifications WHERE user_id=$1 AND is_read=false", [user.id]),
          one("SELECT count(*)::int AS c FROM payments WHERE tenant_id=$1 AND status='pending'", [tid]),
          one("SELECT id,ticket_id,created_at FROM ticket_messages WHERE tenant_id=$1 ORDER BY created_at DESC LIMIT 1", [tid]).catch(() => null),
        ]);
        const fresh = await tenantBySlug(slug);
        return { ok: true, unreadNotifications: Number(unread?.c ?? 0),
          pendingPayments: Number(pendingPayments?.c ?? 0),
          ticketStats: await ticketStatsFor(tid),
          latestTicketMessageId: latestMsg?.id ?? null, latestTicketId: latestMsg?.ticket_id ?? null,
          latestTicketMessageAt: latestMsg?.created_at ?? null,
          platformBalance: s(fresh.platform_balance), balance: s(fresh.platform_balance),
          isPremium: isPremium(fresh), premiumLifetime: isPremium(fresh),
          announcementId: fresh.announcement_id ?? null,
          announcementExpiresAt: fresh.announcement_expires_at ?? null };
      }
      case "a.premium-buy": {
        if (permissions) throw new HttpError(403, "Only the panel owner can buy Premium.");
        const result = await buyPremium(tenant);
        await audit(s(user.id), tid, "premium.buy", result.alreadyPremium ? "already premium lifetime" : `$${result.charged} lifetime`);
        return { ok: true, ...result, isPremium: true,
          message: result.alreadyPremium
            ? "Premium Lifetime is already active on this panel — no charge, it never expires."
            : `Premium Lifetime active forever. Charged $${result.charged.toFixed(2)} one-time; wallet balance $${Number(result.balance).toFixed(2)}.` };
      }
      case "a.ip-blacklist": {
        if (!isPremium(tenant))
          throw new HttpError(403, `IP blacklist is a Premium feature. Upgrade to Premium ($${PREMIUM_PRICE_USD} lifetime) to block countries or IPs.`);
        const rawList = Array.isArray(b.list) ? b.list : Array.isArray(b.blacklist) ? b.blacklist
          : s(b.list ?? b.blacklist).split(/[\n,]/);
        const list = parseIpBlacklist(rawList);
        for (const entry of list) {
          if (!/^[A-Za-z]{2}$/.test(entry) && !/^[0-9a-fA-F.:*\/]+$/.test(entry))
            throw new HttpError(400, `"${entry}" is not a country code (PK), IP, CIDR (203.0.113.0/24) or prefix (203.0.113.*).`);
        }
        await query("UPDATE tenants SET ip_blacklist_json=$1 WHERE id=$2", [JSON.stringify(list), tid]);
        await audit(s(user.id), tid, "ip_blacklist.save", list.join(","));
        return { ok: true, ipBlacklist: list, ip_blacklist: list,
          message: list.length ? `Blacklist saved: ${list.join(", ")}.` : "Blacklist cleared." };
      }
    }
    throw new HttpError(400, "Unknown action.");
  }
  throw new HttpError(400, "Unknown action.");
}

// Panel reseller API: POST /api/v2 (key + action). Tenant from host, or ?panel=slug fallback.
async function panelApi(req: NextRequest, b: Record<string, unknown>) {
  const host = req.headers.get("host") || "";
  const url = new URL(req.url);
  let tenant = await tenantByHost(host);
  const slugParam = url.searchParams.get("panel") || s(b.panel);
  if (!tenant && slugParam) tenant = await one("SELECT * FROM tenants WHERE slug=$1", [slugParam.toLowerCase()]);
  if (!tenant) return json({ error: "Panel not found. Use your panel domain, or add ?panel=your-slug." }, 404);
  const key = s(b.key);
  if (!key) return json({ error: "API key required." }, 401);
  const user = await one("SELECT * FROM users WHERE api_key_hash=$1 AND tenant_id=$2 AND status='active'", [sha256(key), tenant.id]);
  if (!user) return json({ error: "Invalid API key for this panel." }, 401);
  await query("INSERT INTO api_logs(id,tenant_id,user_id,action) VALUES($1,$2,$3,$4)", [id(), tenant.id, user.id, s(b.action)]).catch(() => {});
  const tid = s(tenant.id);
  try {
    switch (s(b.action)) {
      case "services": {
        const rows = await query(`SELECT sv.id,sv.name,sv.rate_per_1000,sv.min_qty,sv.max_qty,sv.refill_enabled,sv.cancel_enabled,sv.drip_enabled,sv.service_type,sv.kind,sv.delivery_mode,
          (SELECT count(*)::int FROM service_inventory si WHERE si.service_id=sv.id AND si.status='available') AS stock_count,c.name AS category
          FROM services sv LEFT JOIN categories c ON c.id=sv.category_id WHERE sv.tenant_id=$1 AND sv.status='active' ORDER BY sv.name`, [tid]);
        return json(rows.map((r) => ({ service: r.id, name: r.name, category: r.category, rate: s(r.rate_per_1000),
          min: r.min_qty, max: r.max_qty, type: s(r.service_type) || "Default",
          refill: Boolean(r.refill_enabled), cancel: Boolean(r.cancel_enabled), dripfeed: Boolean(r.drip_enabled),
          ...(r.kind === "auto" ? { auto_delivery: true, delivery_mode: s(r.delivery_mode) || "inventory",
            stock: (s(r.delivery_mode) || "inventory") === "inventory" ? Number(r.stock_count ?? 0) : null } : {}) })));
      }
      case "balance": return json({ balance: await walletBalance(s(user.id)), currency: "USD" });
      case "add": {
        if (Number(b.runs) > 1) {
          const drip = await createDripOrder({ tenant, userId: s(user.id), serviceId: s(b.service), link: s(b.link),
            totalQuantity: Number(b.quantity), runs: Number(b.runs), intervalMinutes: Number(b.interval) || 60,
            idempotencyKey: s(b.idempotency_key) || `api-drip:${id()}` });
          return json({ order: drip.id, drip_feed: 1, runs: drip.runs, completed_runs: drip.completed_runs });
        }
        const order = await placeOrder({ tenant, userId: s(user.id), serviceId: s(b.service), link: s(b.link), quantity: Number(b.quantity),
          idempotencyKey: s(b.idempotency_key) || `api:${id()}` });
        const items = Array.isArray(order.delivery_items) ? order.delivery_items : [];
        return json({ order: order.id, status: s(order.status), ...(items.length ? { delivery: items } : {}) });
      }
      case "status": {
        const statusMap: Record<string, string> = { pending: "Pending", processing: "Processing", in_progress: "In progress", completed: "Completed", partial: "Partial", canceled: "Canceled", needs_review: "Pending" };
        const shape = (o: Row) => ({ charge: s(o.charge), start_count: o.start_count ?? 0,
          status: statusMap[s(o.status)] || "Pending", remains: o.remains ?? o.quantity, currency: "USD",
          ...(Array.isArray(o.delivery_items) && o.delivery_items.length ? { delivery: o.delivery_items } : {}) });
        const multi = s(b.orders).split(",").map((x) => x.trim()).filter(Boolean).slice(0, 100);
        if (multi.length) {
          const rows = await attachDeliveries(await query("SELECT * FROM orders WHERE tenant_id=$1 AND user_id=$2 AND id = ANY($3)", [tid, user.id, multi]));
          const out: Record<string, unknown> = {};
          for (const oid of multi) {
            const found = rows.find((r) => s(r.id) === oid);
            out[oid] = found ? shape(found) : { error: "Order not found." };
          }
          return json(out);
        }
        const o = await one("SELECT * FROM orders WHERE id=$1 AND tenant_id=$2 AND user_id=$3", [s(b.order), tid, user.id]);
        if (!o) return json({ error: "Order not found." }, 404);
        return json(shape((await attachDeliveries([o]))[0]));
      }
      case "cancel": {
        const multi = s(b.orders).split(",").map((x) => x.trim()).filter(Boolean).slice(0, 100);
        const targets = multi.length ? multi : [s(b.order)];
        const results: Record<string, unknown>[] = [];
        for (const oid of targets) {
          const o = await one("SELECT * FROM orders WHERE id=$1 AND tenant_id=$2 AND user_id=$3", [oid, tid, user.id]);
          if (!o) { results.push({ order: oid, cancel: 0, error: "Order not found." }); continue; }
          const svc = await one("SELECT cancel_enabled FROM services WHERE id=$1", [o.service_id]);
          if (svc && svc.cancel_enabled === false) { results.push({ order: oid, cancel: 0, error: "Cancel disabled for this service." }); continue; }
          if (!["pending", "needs_review"].includes(s(o.status))) { results.push({ order: oid, cancel: 0, error: "Order already started." }); continue; }
          await refundOrder(tid, s(o.id), "full");
          results.push({ order: oid, cancel: 1 });
        }
        return json(multi.length ? results : (results[0].cancel ? { cancel: 1 } : { error: results[0].error }));
      }
      case "refill": {
        const multi = s(b.orders).split(",").map((x) => x.trim()).filter(Boolean).slice(0, 100);
        const targets = multi.length ? multi : [s(b.order)];
        const results: Record<string, unknown>[] = [];
        for (const oid of targets) {
          const o = await one("SELECT * FROM orders WHERE id=$1 AND tenant_id=$2 AND user_id=$3", [oid, tid, user.id]);
          if (!o?.provider_order_id) { results.push({ order: oid, refill: 0, error: "Refill not available for this order." }); continue; }
          const svc = await one("SELECT provider_id,refill_enabled FROM services WHERE id=$1", [o.service_id]);
          if (svc && svc.refill_enabled === false) { results.push({ order: oid, refill: 0, error: "Refill disabled for this service." }); continue; }
          const provider = await one("SELECT * FROM providers WHERE id=$1 AND tenant_id=$2", [s(o.provider_id) || s(svc?.provider_id), tid]);
          if (!provider) { results.push({ order: oid, refill: 0, error: "Provider unavailable." }); continue; }
          try {
            const res = await providerCall(provider, { action: "refill", order: s(o.provider_order_id) });
            await logOrderEvent(tid, s(o.id), "refill_requested", "API refill", s(user.id));
            results.push({ order: oid, refill: res.refill ?? 1, provider: res });
          } catch (e) { results.push({ order: oid, refill: 0, error: e instanceof Error ? e.message : "Refill failed" }); }
        }
        return json(multi.length ? results : results[0]);
      }
      default: return json({ error: "Unknown action. Use services, balance, add, status, refill or cancel." }, 400);
    }
  } catch (e) { return errorJson(e); }
}

// ---- Payment gateways (tenant's own keys, encrypted; webhook credit exactly once) ----
function originFromReq(req: NextRequest): string {
  const host = req.headers.get("host") || "localhost:3000";
  const proto = req.headers.get("x-forwarded-proto") || (host.includes("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}
async function paypalToken(cfg: Record<string, string>): Promise<string> {
  const base = cfg.mode === "sandbox" ? "https://api-m.sandbox.paypal.com" : "https://api-m.paypal.com";
  const res = await fetch(`${base}/v1/oauth2/token`, {
    method: "POST",
    headers: { authorization: "Basic " + Buffer.from(`${cfg.clientId}:${cfg.clientSecret}`).toString("base64"),
      "content-type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials", signal: AbortSignal.timeout(15000),
  });
  const data = await res.json().catch(() => ({})) as Record<string, unknown>;
  if (!res.ok || !data.access_token) throw new HttpError(502, "PayPal rejected the saved client ID/secret. Check Payment Methods gateway settings.");
  return s(data.access_token);
}
export type GatewayCheckout = {
  url?: string;
  sdk?: { type: string; sessionId: string; mode: string };
  form?: { action: string; method: "POST"; fields: Record<string, string> };
  instructions?: string;
  manual?: boolean;
  message: string;
};
const md5 = (v: string) => createHash("md5").update(v).digest("hex");
const cryptomusSign = (bodyJson: string, apiKey: string) =>
  md5(Buffer.from(bodyJson).toString("base64") + apiKey);
function phpUrlEncode(v: string): string {
  return encodeURIComponent(v).replace(/%20/g, "+")
    .replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
}
function payfastSignature(fields: [string, string][], passphrase: string): string {
  let str = fields.filter(([, v]) => v !== "").map(([k, v]) => `${k}=${phpUrlEncode(v.trim())}`).join("&");
  if (passphrase) str += `&passphrase=${phpUrlEncode(passphrase.trim())}`;
  return md5(str);
}
function jazzcashHash(fields: Record<string, string>, integritySalt: string): string {
  const values = Object.keys(fields).filter((k) => k !== "pp_SecureHash" && fields[k] !== "")
    .sort().map((k) => fields[k]);
  return createHmac("sha256", integritySalt).update([integritySalt, ...values].join("&")).digest("hex");
}
function pktStamp(offsetMs = 0): string {
  const d = new Date(Date.now() + offsetMs + 5 * 3600000);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}`;
}
/** Convert USD panel amount into the gateway currency. Admin fxRate is an
 *  optional override; otherwise the live exchange rate (open.er-api.com,
 *  cached in currency_rates) is fetched automatically — checkout is never
 *  blocked just because fxRate was left blank. */
function fxFor(cfg: Record<string, string>, currency: string): number {
  const override = Number(cfg.fxRate);
  if (Number.isFinite(override) && override > 0) return override;
  try {
    const rates = JSON.parse(cfg.__rates || "{}") as Record<string, number>;
    const auto = Number(rates[currency]);
    return Number.isFinite(auto) && auto > 0 ? auto : 0;
  } catch { return 0; }
}
async function withAutoFx(cfg: Record<string, string>): Promise<Record<string, string>> {
  if (Number(cfg.fxRate) > 0) return cfg;
  try { const { rates } = await getRates(); cfg.__rates = JSON.stringify(rates); }
  catch { /* last-good rates are inside getRates; empty means USD-only */ }
  return cfg;
}
function gatewayAmount(cfg: Record<string, string>, amountUsd: number, currency: string): number | null {
  if (currency === "USD") return amountUsd;
  const fx = fxFor(cfg, currency);
  return fx > 0 ? Math.round(amountUsd * fx * 100) / 100 : null;
}
const callbackUrlFor = (req: NextRequest, tenant: Row, method: Row) =>
  `${originFromReq(req)}/api/gateway/callback/${normalizeGatewaySlug(s(method.gateway))}?panel=${encodeURIComponent(s(tenant.slug))}&method=${encodeURIComponent(s(method.name))}`;
const webhookUrlFor = (req: NextRequest, tenant: Row, method: Row) =>
  `${originFromReq(req)}/api/webhooks/${normalizeGatewaySlug(s(method.gateway))}?panel=${encodeURIComponent(s(tenant.slug))}&method=${encodeURIComponent(s(method.name))}`;


/** SOC operations log: every real gateway API call, webhook and callback
 *  (success and failure) lands here with endpoint/status/duration. Secrets
 *  and raw credential material are never logged. */
export async function logGatewayEvent(tenantId: string, gateway: string, methodName: string,
  paymentId: string | null, direction: "outbound" | "inbound", eventType: string,
  endpoint: string, httpStatus: number | null, status: string, detail = "", durationMs: number | null = null) {
  await query(`INSERT INTO gateway_events(id,tenant_id,gateway,method_name,payment_id,direction,event_type,endpoint,http_status,status,detail,duration_ms)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
    [id(), tenantId, gateway, methodName, paymentId, direction, eventType, endpoint,
     httpStatus, status, detail.slice(0, 500), durationMs]).catch(() => []);
}
const GATEWAY_ENDPOINTS: Record<string, string> = {
  stripe: "POST https://api.stripe.com/v1/checkout/sessions",
  paypal: "POST /v2/checkout/orders (api-m.paypal.com / api-m.sandbox.paypal.com)",
  crypto_gateway: "POST https://api.nowpayments.io/v1/invoice",
  cryptomus: "POST https://api.cryptomus.com/v1/payment",
  razorpay: "POST https://api.razorpay.com/v1/payment_links",
  jazzcash: "POST JazzCash merchantform (payments.jazzcash.com.pk)",
  easypaisa: "POST Easypaisa easypay/Index.jsf",
  payfast: "POST PayFast Pakistan PostTransaction (ipg1/ipguat.apps.net.pk)",
  binance_pay: "POST https://bpay.binanceapi.com/binancepay/openapi/v3/order",
  moonpay: "GET https://buy.moonpay.com signed widget URL",
  coingate: "POST https://api.coingate.com/api/v2/orders",
  cashfree: "POST https://api.cashfree.com/pg/orders",
  flutterwave: "POST https://api.flutterwave.com/v3/payments",
  paystack: "POST https://api.paystack.co/transaction/initialize",
  mercadopago: "POST https://api.mercadopago.com/checkout/preferences",
  phonepe: "POST https://api.phonepe.com/apis/pg/checkout/v2/pay",
  paytm: "POST https://secure.paytmpayments.com/theia/api/v1/initiateTransaction",
  upi_gateway: "POST https://merchant.upigateway.com/api/create_order",
  skrill: "POST https://pay.skrill.com (Quick Checkout form)",
  perfectmoney: "POST https://perfectmoney.is/api/step1.asp (SCI form)",
  payeer: "GET https://payeer.com/merchant/ signed redirect",
  square: "POST /v2/online-checkout/payment-links (connect.squareup.com / connect.squareupsandbox.com)",
  paddle: "POST /transactions (api.paddle.com / sandbox-api.paddle.com)",
  mollie: "POST https://api.mollie.com/v2/payments",
  xendit: "POST https://api.xendit.co/v2/invoices",
  midtrans: "POST /snap/v1/transactions (app.midtrans.com / app.sandbox.midtrans.com)",
  sslcommerz: "POST /gwprocess/v4/api.php (securepay.sslcommerz.com / sandbox.sslcommerz.com)",
  bkash: "POST /tokenized/checkout/create (tokenized.pay.bka.sh / tokenized.sandbox.bka.sh)",
  oxapay: "POST https://api.oxapay.com/v1/payment/invoice",
  btcpay: "POST {instanceUrl}/api/v1/stores/{storeId}/invoices",
};

// ---- Extra gateways (official-docs based; credit only after verified
// signature and/or server-side status re-query, exactly once) ----
const EXTRA_GATEWAYS = ["binance_pay","moonpay","coingate","cashfree","flutterwave","paystack",
  "mercadopago","phonepe","paytm","upi_gateway","skrill","perfectmoney","payeer",
  "square","paddle","mollie","xendit","midtrans","sslcommerz","bkash","oxapay","btcpay"];
const basicAuth = (user: string, pass = "") =>
  "Basic " + Buffer.from(`${user}:${pass}`).toString("base64");
/** Case-sensitive timing-safe compare (webhook tokens are case-sensitive). */
function safeEqualStr(a: string, b: string): boolean {
  try {
    const ba = Buffer.from(a); const bb = Buffer.from(b);
    return ba.length === bb.length && timingSafeEqual(ba, bb);
  } catch { return false; }
}
const ZERO_DECIMAL = new Set(["JPY","KRW","VND","CLP","ISK","UGX"]);
const minorUnits = (amount: number, currency: string) =>
  Math.round(amount * (ZERO_DECIMAL.has(currency) ? 1 : 100));
const majorUnits = (minor: number, currency: string) =>
  minor / (ZERO_DECIMAL.has(currency) ? 1 : 100);
/** Gateway-currency amount back to USD via owner's fxRate (null = cannot check). */
function usdFromGateway(cfg: Record<string, string>, amount: number, currency: string): number | null {
  if (!Number.isFinite(amount)) return null;
  if (currency === "USD") return amount;
  const fx = fxFor(cfg, currency);
  return fx > 0 ? amount / fx : null;
}
const squareBase = (cfg: Record<string, string>) => cfg.mode === "sandbox"
  ? "https://connect.squareupsandbox.com" : "https://connect.squareup.com";
const paddleBase = (cfg: Record<string, string>) => cfg.mode === "sandbox"
  ? "https://sandbox-api.paddle.com" : "https://api.paddle.com";
const sslBase = (cfg: Record<string, string>) => cfg.mode === "sandbox"
  ? "https://sandbox.sslcommerz.com" : "https://securepay.sslcommerz.com";
function bkashBase(cfg: Record<string, string>): string {
  const fallback = cfg.mode === "sandbox"
    ? "https://tokenized.sandbox.bka.sh/v1.2.0-beta" : "https://tokenized.pay.bka.sh/v1.2.0-beta";
  const given = (cfg.baseUrl || "").trim().replace(/\/+$/, "");
  if (!given) return fallback;
  // Only bKash's own tokenized hosts — never fetch an arbitrary saved URL.
  if (!/^https:\/\/tokenized\.(sandbox\.|pay\.)?bka\.sh(\/|$)/.test(given))
    throw new HttpError(400, "bKash Base URL must be the tokenized URL from bKash onboarding (https://tokenized.sandbox.bka.sh/v1.2.0-beta or https://tokenized.pay.bka.sh/v1.2.0-beta).");
  return given;
}
async function bkashToken(cfg: Record<string, string>): Promise<string> {
  const { res, data } = await gwFetch(`${bkashBase(cfg)}/tokenized/checkout/token/grant`, {
    method: "POST",
    headers: { username: cfg.username, password: cfg.password, "content-type": "application/json" },
    body: JSON.stringify({ app_key: cfg.appKey, app_secret: cfg.appSecret }) });
  const tok = s(data.id_token);
  if (!res.ok || !tok)
    throw new HttpError(502, `bKash token grant failed: ${s(data.statusMessage || data.message) || res.status}. Check App Key/Secret/Username/Password and Base URL.`);
  return tok;
}
const hmacHex = (algo: string, key: string, data: string) => createHmac(algo, key).update(data).digest("hex");
const sha256Hex = (data: string) => createHash("sha256").update(data).digest("hex");
async function gwFetch(url: string, init: RequestInit): Promise<{ res: Response; data: Record<string, any> }> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(20000) });
  const data = await res.json().catch(() => ({})) as Record<string, any>;
  return { res, data };
}
function binanceHeaders(cfg: Record<string, string>, body: string): Record<string, string> {
  const ts = String(Date.now());
  const nonce = token().replace(/[^A-Za-z0-9]/g, "").slice(0, 32).padEnd(32, "x");
  const sig = createHmac("sha512", cfg.secretKey).update(`${ts}\n${nonce}\n${body}\n`).digest("hex").toUpperCase();
  return { "content-type": "application/json", "BinancePay-Timestamp": ts, "BinancePay-Nonce": nonce,
    "BinancePay-Certificate-SN": cfg.apiKey, "BinancePay-Signature": sig };
}
async function binanceQuery(cfg: Record<string, string>, paymentId: string): Promise<Row | null> {
  const body = JSON.stringify({ merchantTradeNo: paymentId });
  const { res, data } = await gwFetch("https://bpay.binanceapi.com/binancepay/openapi/v2/order/query",
    { method: "POST", headers: binanceHeaders(cfg, body), body });
  return res.ok && data?.data?.status === "PAID" ? data.data : null;
}
async function phonepeToken(cfg: Record<string, string>): Promise<string> {
  const base = cfg.mode === "sandbox" ? "https://api-preprod.phonepe.com/apis/pg-sandbox" : "https://api.phonepe.com/apis/identity-manager";
  const path = cfg.mode === "sandbox" ? "/v1/oauth/token" : "/v1/oauth/token";
  const { res, data } = await gwFetch(`${base}${path}`, { method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: cfg.clientId, client_secret: cfg.clientSecret,
      client_version: cfg.clientVersion || "1", grant_type: "client_credentials" }) });
  const tok = s(data.access_token || data.accessToken);
  if (!res.ok || !tok) throw new HttpError(502, "PhonePe OAuth failed. Check Client ID / Client Secret / Client Version and mode.");
  return tok;
}
const phonepeBase = (cfg: Record<string, string>) => cfg.mode === "sandbox"
  ? "https://api-preprod.phonepe.com/apis/pg-sandbox" : "https://api.phonepe.com/apis/pg";
async function phonepeStatus(cfg: Record<string, string>, paymentId: string): Promise<boolean> {
  const tok = await phonepeToken(cfg);
  const { res, data } = await gwFetch(`${phonepeBase(cfg)}/checkout/v2/order/${encodeURIComponent(paymentId)}/status`,
    { headers: { authorization: `O-Bearer ${tok}` } });
  return res.ok && (data.state === "COMPLETED" || data?.data?.state === "COMPLETED");
}
// Paytm checksum (official algorithm): salt + sha256, AES-128-CBC merchant key.
function paytmChecksum(params: string, merchantKey: string): string {
  const salt = token().replace(/[^A-Za-z0-9]/g, "").slice(0, 4).padEnd(4, "x");
  const hash = sha256Hex(params + "|" + salt) + salt;
  const cipher = createCipheriv("aes-128-cbc", Buffer.from(merchantKey, "utf8").subarray(0, 16),
    Buffer.from("@@@@&&&&####$$$$", "utf8"));
  return Buffer.concat([cipher.update(hash, "utf8"), cipher.final()]).toString("base64");
}
function paytmVerify(params: string, merchantKey: string, checksum: string): boolean {
  try {
    const decipher = createDecipheriv("aes-128-cbc", Buffer.from(merchantKey, "utf8").subarray(0, 16),
      Buffer.from("@@@@&&&&####$$$$", "utf8"));
    const plain = Buffer.concat([decipher.update(Buffer.from(checksum, "base64")), decipher.final()]).toString("utf8");
    const salt = plain.slice(-4);
    return safeEqualHex(sha256Hex(params + "|" + salt) + salt, plain);
  } catch { return false; }
}
function paytmParamString(obj: Record<string, string>): string {
  return Object.keys(obj).sort().map((k) => obj[k] ?? "").join("|");
}

async function createExtraCheckout(req: NextRequest, tenant: Row, user: Row, method: Row,
  paymentId: string, amount: number): Promise<GatewayCheckout> {
  const cfg = await withAutoFx(gatewayConfig(method));
  const gateway = s(method.gateway);
  const origin = originFromReq(req);
  const successUrl = `${origin}/panel/${s(tenant.slug)}?payment=success`;
  const cancelUrl = `${origin}/panel/${s(tenant.slug)}?payment=cancelled`;
  const callback = callbackUrlFor(req, tenant, method);
  const webhook = webhookUrlFor(req, tenant, method);
  const instantMsg = "Opening secure checkout. Balance credits automatically after the gateway confirms payment.";
  const need = (keys: string[], label: string) => {
    const missing = keys.filter((k) => !cfg[k]);
    if (missing.length) throw new HttpError(400, `${label} is not fully set up (missing ${missing.join(", ")}). Admin: Payment Methods → ${label} → paste credentials.`);
  };
  const converted = (currency: string, label: string): number => {
    const v = gatewayAmount(cfg, amount, currency);
    if (v == null) throw new HttpError(502, `${label} checkout could not start right now. Please try again in a moment or use another payment method.`);
    return v;
  };
  const setExternal = (ext: string) => query("UPDATE payments SET external_id=$1 WHERE id=$2", [ext, paymentId]);

  if (gateway === "binance_pay") {
    need(["apiKey", "secretKey"], "Binance Pay");
    const currency = (cfg.currency || "USDT").trim().toUpperCase();
    const body = JSON.stringify({ env: { terminalType: "WEB" }, merchantTradeNo: paymentId,
      orderAmount: amount, currency, goods: { goodsType: "02", goodsCategory: "0000",
        referenceGoodsId: paymentId, goodsName: `Add funds — ${s(tenant.name)}` },
      returnUrl: successUrl, cancelUrl, webhookUrl: webhook, passThroughInfo: paymentId });
    const { res, data } = await gwFetch("https://bpay.binanceapi.com/binancepay/openapi/v3/order",
      { method: "POST", headers: binanceHeaders(cfg, body), body });
    const url = s(data?.data?.checkoutUrl || data?.data?.qrCodeLink || data?.data?.deeplink);
    if (!res.ok || !url) throw new HttpError(502, `Binance Pay order failed: ${s(data?.errorMessage || data?.msg) || res.status}`);
    await setExternal(s(data?.data?.prepayId || paymentId));
    return { url, message: instantMsg };
  }
  if (gateway === "moonpay") {
    need(["publishableKey", "secretKey", "walletAddress"], "MoonPay");
    const host = cfg.mode === "sandbox" || cfg.publishableKey.startsWith("pk_test")
      ? "https://buy-sandbox.moonpay.com" : "https://buy.moonpay.com";
    const qs = new URLSearchParams({ apiKey: cfg.publishableKey,
      currencyCode: (cfg.currency || "usdt").trim().toLowerCase(), walletAddress: cfg.walletAddress,
      baseCurrencyCode: "usd", baseCurrencyAmount: amount.toFixed(2), lockAmount: "true",
      externalTransactionId: paymentId, externalCustomerId: s(user.id), redirectURL: successUrl });
    const query = `?${qs.toString()}`;
    // MoonPay docs: append the URL-encoded base64 HMAC of the query string.
    const signature = createHmac("sha256", cfg.secretKey).update(query).digest("base64");
    await setExternal(paymentId);
    return { url: `${host}${query}&signature=${encodeURIComponent(signature)}`,
      instructions: "MoonPay is a fiat-to-crypto on-ramp: crypto is delivered to the panel wallet after KYC. Balance credits on the signed webhook.",
      message: instantMsg };
  }
  if (gateway === "coingate") {
    need(["apiKey"], "CoinGate");
    const base = cfg.mode === "sandbox" ? "https://api-sandbox.coingate.com" : "https://api.coingate.com";
    const orderToken = sha256Hex(paymentId + cfg.apiKey);
    const { res, data } = await gwFetch(`${base}/api/v2/orders`, { method: "POST",
      headers: { authorization: `Token ${cfg.apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({ price_amount: amount.toFixed(2), price_currency: "USD",
        receive_currency: (cfg.currency || "USDT").trim().toUpperCase(),
        title: `Add funds — ${s(tenant.name)}`, order_id: paymentId, token: orderToken,
        callback_url: webhook, success_url: successUrl, cancel_url: cancelUrl }) });
    if (!res.ok || !data.payment_url) throw new HttpError(502, `CoinGate order failed: ${s(data?.message || data?.reason) || res.status}`);
    await setExternal(s(data.id));
    return { url: s(data.payment_url), message: instantMsg };
  }
  if (gateway === "cashfree") {
    need(["clientId", "secretKey"], "Cashfree");
    const currency = (cfg.currency || "INR").trim().toUpperCase();
    const amt = converted(currency, "Cashfree");
    const base = cfg.mode === "sandbox" ? "https://sandbox.cashfree.com" : "https://api.cashfree.com";
    const { res, data } = await gwFetch(`${base}/pg/orders`, { method: "POST",
      headers: { "x-client-id": cfg.clientId, "x-client-secret": cfg.secretKey,
        "x-api-version": "2025-01-01", "content-type": "application/json" },
      body: JSON.stringify({ order_id: paymentId, order_amount: amt, order_currency: currency,
        customer_details: { customer_id: s(user.id), customer_email: s(user.email),
          customer_phone: s(user.phone) || "9999999999" },
        order_meta: { return_url: callback, notify_url: webhook } }) });
    if (!res.ok || !data.payment_session_id)
      throw new HttpError(502, `Cashfree order failed: ${s(data?.message) || res.status}`);
    await setExternal(s(data.cf_order_id || paymentId));
    return { sdk: { type: "cashfree", sessionId: s(data.payment_session_id),
        mode: cfg.mode === "sandbox" ? "sandbox" : "production" }, message: instantMsg };
  }
  if (gateway === "flutterwave") {
    need(["secretKey"], "Flutterwave");
    const currency = (cfg.currency || "USD").trim().toUpperCase();
    const amt = converted(currency, "Flutterwave");
    const { res, data } = await gwFetch("https://api.flutterwave.com/v3/payments", { method: "POST",
      headers: { authorization: `Bearer ${cfg.secretKey}`, "content-type": "application/json" },
      body: JSON.stringify({ tx_ref: paymentId, amount: amt, currency, redirect_url: callback,
        customer: { email: s(user.email), name: s(user.name) },
        customizations: { title: s(tenant.name) }, meta: { payment_id: paymentId } }) });
    const link = s(data?.data?.link);
    if (!res.ok || !link) throw new HttpError(502, `Flutterwave checkout failed: ${s(data?.message) || res.status}`);
    await setExternal(paymentId);
    return { url: link, message: instantMsg };
  }
  if (gateway === "paystack") {
    need(["secretKey"], "Paystack");
    const currency = (cfg.currency || "NGN").trim().toUpperCase();
    const amt = converted(currency, "Paystack");
    const { res, data } = await gwFetch("https://api.paystack.co/transaction/initialize", { method: "POST",
      headers: { authorization: `Bearer ${cfg.secretKey}`, "content-type": "application/json" },
      body: JSON.stringify({ email: s(user.email), amount: Math.round(amt * 100), currency,
        reference: paymentId, callback_url: callback, metadata: { payment_id: paymentId } }) });
    const url = s(data?.data?.authorization_url);
    if (!res.ok || !url) throw new HttpError(502, `Paystack checkout failed: ${s(data?.message) || res.status}`);
    await setExternal(paymentId);
    return { url, message: instantMsg };
  }
  if (gateway === "mercadopago") {
    need(["secretKey"], "Mercado Pago");
    const currency = (cfg.currency || "BRL").trim().toUpperCase();
    const amt = converted(currency, "Mercado Pago");
    const { res, data } = await gwFetch("https://api.mercadopago.com/checkout/preferences", { method: "POST",
      headers: { authorization: `Bearer ${cfg.secretKey}`, "content-type": "application/json",
        "x-idempotency-key": paymentId },
      body: JSON.stringify({ items: [{ title: `Add funds — ${s(tenant.name)}`, quantity: 1,
          unit_price: amt, currency_id: currency }],
        external_reference: paymentId, notification_url: webhook,
        back_urls: { success: successUrl, failure: cancelUrl, pending: successUrl }, auto_return: "approved" }) });
    if (!res.ok || !data.init_point) throw new HttpError(502, `Mercado Pago preference failed: ${s(data?.message) || res.status}`);
    await setExternal(s(data.id));
    return { url: s(data.init_point), message: instantMsg };
  }
  if (gateway === "phonepe") {
    need(["clientId", "clientSecret"], "PhonePe");
    const inr = converted("INR", "PhonePe");
    const tok = await phonepeToken(cfg);
    const { res, data } = await gwFetch(`${phonepeBase(cfg)}/checkout/v2/pay`, { method: "POST",
      headers: { authorization: `O-Bearer ${tok}`, "content-type": "application/json" },
      body: JSON.stringify({ merchantOrderId: paymentId, amount: Math.round(inr * 100), expireAfter: 1800,
        paymentFlow: { type: "PG_CHECKOUT", merchantUrls: { redirectUrl: callback } },
        metaInfo: { udf1: paymentId } }) });
    const url = s(data.redirectUrl || data?.data?.redirectUrl);
    if (!res.ok || !url) throw new HttpError(502, `PhonePe checkout failed: ${s(data?.message || data?.code) || res.status}`);
    await setExternal(s(data.orderId || paymentId));
    return { url, message: instantMsg };
  }
  if (gateway === "paytm") {
    need(["merchantId", "merchantKey"], "Paytm");
    const mid = cfg.merchantId.trim();
    const merchantKey = cfg.merchantKey.trim();
    // Paytm "System Error" root causes: stray spaces in MID/key, a merchant
    // key that is not exactly 16 chars (checksum AES key), websiteName not
    // matching the MID, and non-alphanumeric custId. Normalise all of them.
    if (merchantKey.length !== 16)
      throw new HttpError(502, "Paytm checkout could not start. Please try another payment method or contact support.");
    const inr = converted("INR", "Paytm");
    const host = cfg.mode === "sandbox" ? "https://securestage.paytmpayments.com" : "https://secure.paytmpayments.com";
    const bodyObj = { requestType: "Payment", mid,
      websiteName: (cfg.websiteName || "").trim() || (cfg.mode === "sandbox" ? "WEBSTAGING" : "DEFAULT"),
      orderId: paymentId, callbackUrl: callback,
      txnAmount: { value: inr.toFixed(2), currency: "INR" },
      userInfo: { custId: s(user.id).replace(/[^A-Za-z0-9]/g, "").slice(0, 64) || "customer" } };
    const { res, data } = await gwFetch(
      `${host}/theia/api/v1/initiateTransaction?mid=${encodeURIComponent(mid)}&orderId=${encodeURIComponent(paymentId)}`,
      { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ head: { signature: paytmChecksum(JSON.stringify(bodyObj), merchantKey) }, body: bodyObj }) });
    const txnToken = s(data?.body?.txnToken);
    if (!res.ok || !txnToken) {
      // Raw Paytm resultMsg ("System Error" etc.) goes to the gateway event
      // log for admin; customers only see a clean message.
      await logGatewayEvent(s(tenant.id), gateway, s(method.name), paymentId, "outbound",
        "checkout.create", GATEWAY_ENDPOINTS.paytm, res.status, "failed",
        `Paytm resultCode=${s(data?.body?.resultInfo?.resultCode)} resultMsg=${s(data?.body?.resultInfo?.resultMsg)} websiteName=${bodyObj.websiteName}`);
      throw new HttpError(502, "Paytm checkout could not start. Please try another payment method or contact support.");
    }
    await setExternal(paymentId);
    return { form: { action: `${host}/theia/api/v1/showPaymentPage?mid=${encodeURIComponent(mid)}&orderId=${encodeURIComponent(paymentId)}`,
        method: "POST", fields: { mid, orderId: paymentId, txnToken } },
      message: instantMsg };
  }
  if (gateway === "upi_gateway") {
    need(["apiKey"], "UPI Gateway");
    const inr = converted("INR", "UPI Gateway");
    const { res, data } = await gwFetch("https://merchant.upigateway.com/api/create_order", { method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ key: cfg.apiKey, client_txn_id: paymentId, amount: inr.toFixed(2),
        p_info: `Add funds — ${s(tenant.name)}`, customer_name: s(user.name), customer_email: s(user.email),
        customer_mobile: s(user.phone) || "9999999999", redirect_url: callback, udf1: paymentId }) });
    const url = s(data?.data?.payment_url);
    if (!res.ok || !url) throw new HttpError(502, `UPI Gateway order failed: ${s(data?.msg || data?.message) || res.status}`);
    await setExternal(s(data?.data?.order_id || paymentId));
    return { url, message: instantMsg };
  }
  if (gateway === "skrill") {
    need(["merchantId", "accountId", "secretWord"], "Skrill");
    await setExternal(paymentId);
    return { form: { action: "https://pay.skrill.com", method: "POST", fields: {
        pay_to_email: cfg.accountId, amount: amount.toFixed(2), currency: "USD",
        transaction_id: paymentId, status_url: webhook, return_url: successUrl, cancel_url: cancelUrl,
        recipient_description: s(tenant.name), detail1_description: "Payment", detail1_text: paymentId } },
      message: instantMsg };
  }
  if (gateway === "perfectmoney") {
    need(["accountId", "passphrase"], "Perfect Money");
    await setExternal(paymentId);
    return { form: { action: "https://perfectmoney.is/api/step1.asp", method: "POST", fields: {
        PAYEE_ACCOUNT: cfg.accountId, PAYEE_NAME: s(tenant.name), PAYMENT_AMOUNT: amount.toFixed(2),
        PAYMENT_UNITS: "USD", PAYMENT_ID: paymentId, STATUS_URL: webhook,
        PAYMENT_URL: successUrl, NOPAYMENT_URL: cancelUrl, SUGGESTED_MEMO: `Add funds ${paymentId}` } },
      message: instantMsg };
  }
  if (gateway === "payeer") {
    need(["merchantId", "secretKey"], "Payeer");
    const amt = amount.toFixed(2);
    const desc = Buffer.from(`Add funds — ${s(tenant.name)}`).toString("base64");
    const sign = sha256Hex(`${cfg.merchantId}:${paymentId}:${amt}:USD:${desc}:${cfg.secretKey}`).toUpperCase();
    await setExternal(paymentId);
    const qs = new URLSearchParams({ m_shop: cfg.merchantId, m_orderid: paymentId, m_amount: amt,
      m_curr: "USD", m_desc: desc, m_sign: sign });
    return { url: `https://payeer.com/merchant/?${qs.toString()}`, message: instantMsg };
  }
  if (gateway === "square") {
    need(["accessToken", "locationId", "webhookSecret"], "Square");
    const currency = (cfg.currency || "USD").trim().toUpperCase();
    const amt = converted(currency, "Square");
    const { res, data } = await gwFetch(`${squareBase(cfg)}/v2/online-checkout/payment-links`, {
      method: "POST",
      headers: { authorization: `Bearer ${cfg.accessToken}`, "content-type": "application/json",
        "Square-Version": "2025-01-23" },
      body: JSON.stringify({ idempotency_key: paymentId,
        order: { location_id: cfg.locationId, reference_id: paymentId,
          line_items: [{ name: `Add funds — ${s(tenant.name)}`, quantity: "1",
            base_price_money: { amount: minorUnits(amt, currency), currency } }] },
        checkout_options: { redirect_url: callback, ask_for_shipping_address: false },
        payment_note: paymentId }) });
    const link = data.payment_link ?? {};
    const url = s(link.url || link.long_url);
    if (!res.ok || !url)
      throw new HttpError(502, `Square payment link failed: ${s(data?.errors?.[0]?.detail || data?.errors?.[0]?.code) || res.status}`);
    await setExternal(s(link.order_id || link.id || paymentId));
    return { url, message: instantMsg };
  }
  if (gateway === "paddle") {
    need(["apiKey", "productId", "webhookSecret"], "Paddle");
    const { res, data } = await gwFetch(`${paddleBase(cfg)}/transactions`, {
      method: "POST",
      headers: { authorization: `Bearer ${cfg.apiKey}`, "content-type": "application/json",
        "Paddle-Version": "1" },
      body: JSON.stringify({ items: [{ price: { description: `Add funds — ${s(tenant.name)}`,
            product_id: cfg.productId, tax_mode: "internal",
            unit_price: { amount: String(Math.round(amount * 100)), currency_code: "USD" } },
          quantity: 1 }],
        customer: { email: s(user.email) },
        custom_data: { payment_id: paymentId, tenant_id: s(tenant.id) } }) });
    const txn = data.data ?? {};
    if (!res.ok || !txn.id)
      throw new HttpError(502, `Paddle transaction failed: ${s(data?.error?.detail || data?.error?.code) || res.status}`);
    await setExternal(s(txn.id));
    const url = s(txn.checkout?.url);
    if (!url)
      throw new HttpError(502, "Paddle created the transaction but returned no checkout link. Admin: Paddle → Checkout → Checkout settings → set the default payment link / enable hosted checkout, then try again.");
    return { url, message: instantMsg };
  }
  if (gateway === "mollie") {
    need(["apiKey"], "Mollie");
    const currency = (cfg.currency || "EUR").trim().toUpperCase();
    const amt = converted(currency, "Mollie");
    const value = ZERO_DECIMAL.has(currency) ? String(Math.round(amt)) : amt.toFixed(2);
    const { res, data } = await gwFetch("https://api.mollie.com/v2/payments", {
      method: "POST",
      headers: { authorization: `Bearer ${cfg.apiKey}`, "content-type": "application/json",
        "Idempotency-Key": paymentId },
      body: JSON.stringify({ amount: { currency, value },
        description: `Add funds — ${s(tenant.name)} (${paymentId})`,
        redirectUrl: callback, webhookUrl: webhook,
        metadata: { payment_id: paymentId, tenant_id: s(tenant.id) } }) });
    const url = s(data?._links?.checkout?.href);
    if (!res.ok || !url)
      throw new HttpError(502, `Mollie payment failed: ${s(data?.detail || data?.title) || res.status}`);
    await setExternal(s(data.id));
    return { url, message: instantMsg };
  }
  if (gateway === "xendit") {
    need(["secretKey", "webhookSecret"], "Xendit");
    const currency = (cfg.currency || "IDR").trim().toUpperCase();
    const amt = converted(currency, "Xendit");
    const { res, data } = await gwFetch("https://api.xendit.co/v2/invoices", {
      method: "POST",
      headers: { authorization: basicAuth(cfg.secretKey), "content-type": "application/json",
        "x-idempotency-key": paymentId },
      body: JSON.stringify({ external_id: paymentId,
        amount: currency === "IDR" ? Math.round(amt) : amt, currency,
        payer_email: s(user.email), description: `Add funds — ${s(tenant.name)}`,
        success_redirect_url: successUrl, failure_redirect_url: cancelUrl,
        should_send_email: false }) });
    if (!res.ok || !data.invoice_url)
      throw new HttpError(502, `Xendit invoice failed: ${s(data?.message || data?.error_code) || res.status}`);
    await setExternal(s(data.id));
    return { url: s(data.invoice_url), message: instantMsg };
  }
  if (gateway === "midtrans") {
    need(["secretKey"], "Midtrans");
    const idr = Math.round(converted("IDR", "Midtrans"));
    const host = cfg.mode === "sandbox" ? "https://app.sandbox.midtrans.com" : "https://app.midtrans.com";
    const { res, data } = await gwFetch(`${host}/snap/v1/transactions`, {
      method: "POST",
      headers: { authorization: basicAuth(cfg.secretKey), "content-type": "application/json",
        "X-Override-Notification": webhook },
      body: JSON.stringify({ transaction_details: { order_id: paymentId, gross_amount: idr },
        customer_details: { first_name: s(user.name) || "Customer", email: s(user.email) },
        callbacks: { finish: callback, error: cancelUrl, pending: callback } }) });
    if (!res.ok || !data.redirect_url)
      throw new HttpError(502, `Midtrans Snap failed: ${s(data?.error_messages?.[0] || data?.status_message) || res.status}`);
    await setExternal(paymentId);
    return { url: s(data.redirect_url), message: instantMsg };
  }
  if (gateway === "sslcommerz") {
    need(["storeId", "storePassword"], "SSLCommerz");
    const bdt = converted("BDT", "SSLCommerz");
    // tran_id is capped at 30 chars; the full payment id is recovered via external_id.
    const tranId = paymentId.slice(0, 30);
    const form = new URLSearchParams({ store_id: cfg.storeId, store_passwd: cfg.storePassword,
      total_amount: bdt.toFixed(2), currency: "BDT", tran_id: tranId,
      success_url: callback, fail_url: callback, cancel_url: callback, ipn_url: webhook,
      cus_name: s(user.name) || "Customer", cus_email: s(user.email),
      cus_add1: "N/A", cus_city: "Dhaka", cus_postcode: "1000", cus_country: "Bangladesh",
      cus_phone: s(user.phone) || "01000000000", shipping_method: "NO",
      product_name: `Add funds — ${s(tenant.name)}`, product_category: "Digital",
      product_profile: "general", value_a: paymentId });
    const { res, data } = await gwFetch(`${sslBase(cfg)}/gwprocess/v4/api.php`, {
      method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: form });
    if (!res.ok || !data.GatewayPageURL)
      throw new HttpError(502, `SSLCommerz session failed: ${s(data?.failedreason || data?.status) || res.status}`);
    await setExternal(tranId);
    return { url: s(data.GatewayPageURL), message: instantMsg };
  }
  if (gateway === "oxapay") {
    need(["apiKey"], "OxaPay");
    const { res, data } = await gwFetch("https://api.oxapay.com/v1/payment/invoice", { method: "POST",
      headers: { merchant_api_key: cfg.apiKey, "content-type": "application/json" },
      body: JSON.stringify({ amount: Number(amount.toFixed(2)), currency: "USD",
        order_id: paymentId, callback_url: webhook, return_url: successUrl,
        email: s(user.email), description: `Add funds — ${s(tenant.name)}`, lifetime: 60 }) });
    const url = s(data?.data?.payment_url);
    if (!res.ok || !url) throw new HttpError(502, `OxaPay invoice failed: ${s(data?.message) || res.status}`);
    await setExternal(s(data?.data?.track_id || paymentId));
    return { url, message: instantMsg };
  }
  if (gateway === "btcpay") {
    need(["instanceUrl", "storeId", "apiKey"], "BTCPay Server");
    const base = cfg.instanceUrl.trim().replace(/\/+$/, "");
    if (!/^https:\/\//.test(base)) throw new HttpError(400, "BTCPay Instance URL must start with https://");
    const { res, data } = await gwFetch(`${base}/api/v1/stores/${encodeURIComponent(cfg.storeId)}/invoices`,
      { method: "POST", headers: { authorization: `token ${cfg.apiKey}`, "content-type": "application/json" },
        body: JSON.stringify({ amount: amount.toFixed(2), currency: "USD",
          metadata: { orderId: paymentId, buyerEmail: s(user.email) },
          checkout: { redirectURL: successUrl } }) });
    if (!res.ok || !data.checkoutLink)
      throw new HttpError(502, `BTCPay invoice failed: ${s(data?.message) || res.status}`);
    await setExternal(s(data.id || paymentId));
    return { url: s(data.checkoutLink), message: instantMsg };
  }
  if (gateway === "bkash") {
    need(["appKey", "appSecret", "username", "password"], "bKash");
    const bdt = converted("BDT", "bKash");
    const tok = await bkashToken(cfg);
    const { res, data } = await gwFetch(`${bkashBase(cfg)}/tokenized/checkout/create`, {
      method: "POST",
      headers: { authorization: tok, "x-app-key": cfg.appKey, "content-type": "application/json" },
      body: JSON.stringify({ mode: "0011",
        payerReference: s(user.phone) || s(user.id),
        callbackURL: callback, amount: bdt.toFixed(2), currency: "BDT",
        intent: "sale", merchantInvoiceNumber: paymentId }) });
    if (!res.ok || !data.bkashURL)
      throw new HttpError(502, `bKash checkout failed: ${s(data?.statusMessage || data?.message) || res.status}`);
    await setExternal(s(data.paymentID || paymentId));
    return { url: s(data.bkashURL), message: instantMsg };
  }
  throw new HttpError(404, "Unknown gateway.");
}

async function processExtraGatewayEvent(gateway: string, tenant: Row, method: Row, raw: string,
  headers: Headers): Promise<{ paid: boolean; paymentId: string; eventKey: string; note: string }> {
  const cfg = gatewayConfig(method);
  const isForm = (headers.get("content-type") || "").includes("form")
    || ["skrill", "perfectmoney", "payeer", "paytm"].includes(gateway)
    || (raw.trim() !== "" && !raw.trim().startsWith("{"));
  const form: Record<string, string> = {};
  if (isForm) new URLSearchParams(raw).forEach((v, k) => { form[k] = v; });
  let event: Record<string, any> = {};
  if (!isForm && raw.trim()) { try { event = JSON.parse(raw); } catch { throw new HttpError(400, "Invalid JSON."); } }
  const amountOk = async (paymentId: string, usd: number | null) => {
    if (usd == null || !paymentId) return true;
    const p = await one("SELECT amount,payable_amount FROM payments WHERE id=$1 AND tenant_id=$2", [paymentId, tenant.id]);
    if (!p) return false;
    const expected = Number(p.payable_amount ?? p.amount);
    return Math.abs(expected - usd) <= Math.max(0.02, expected * 0.02);
  };
  if (gateway === "binance_pay") {
    // No trust in the webhook body alone: re-query Binance order status.
    let paymentId = s(event.merchantTradeNo);
    try { const d = JSON.parse(s(event.data || "{}")); paymentId = paymentId || s(d.merchantTradeNo); } catch { /* keep */ }
    const order = paymentId ? await binanceQuery(cfg, paymentId) : null;
    const orderAmount = Number(order?.orderAmount ?? order?.totalFee ?? NaN);
    const paid = Boolean(order) && (await amountOk(paymentId, Number.isFinite(orderAmount) ? orderAmount : null));
    return { paid, paymentId, eventKey: `binance:${paymentId}:${s(event.bizStatus)}`, note: s(event.bizStatus || "query") };
  }
  if (gateway === "moonpay") {
    if (!cfg.webhookSecret) throw new HttpError(400, "MoonPay webhook key not saved.");
    const sigHeader = headers.get("moonpay-signature-v2") || "";
    const parts = Object.fromEntries(sigHeader.split(",").map((x) => x.trim().split("=") as [string, string]));
    if (!parts.t || Math.abs(Date.now() / 1000 - Number(parts.t)) > 300
      || !safeEqualHex(hmacHex("sha256", cfg.webhookSecret, `${parts.t}.${raw}`), parts.s || ""))
      throw new HttpError(401, "Bad MoonPay signature.");
    const data = event.data ?? {};
    const paymentId = s(data.externalTransactionId);
    return { paid: data.status === "completed" && await amountOk(paymentId,
        data.baseCurrencyAmount != null ? Number(data.baseCurrencyAmount) : null),
      paymentId, eventKey: `moonpay:${s(data.id)}:${s(data.status)}`, note: s(data.status) };
  }
  if (gateway === "coingate") {
    const paymentId = s(form.order_id || event.order_id);
    const tokenSent = s(form.token || event.token);
    if (!cfg.apiKey || !safeEqualHex(sha256Hex(paymentId + cfg.apiKey), tokenSent))
      throw new HttpError(401, "Bad CoinGate callback token.");
    const extId = s(form.id || event.id);
    const base = cfg.mode === "sandbox" ? "https://api-sandbox.coingate.com" : "https://api.coingate.com";
    const { res, data } = await gwFetch(`${base}/api/v2/orders/${encodeURIComponent(extId)}`,
      { headers: { authorization: `Token ${cfg.apiKey}` } });
    const paid = res.ok && data.status === "paid" && s(data.order_id) === paymentId
      && await amountOk(paymentId, data.price_amount != null ? Number(data.price_amount) : null);
    return { paid, paymentId, eventKey: `coingate:${extId}:${s(data.status)}`, note: s(data.status) };
  }
  if (gateway === "cashfree") {
    if (!cfg.secretKey) throw new HttpError(400, "Cashfree secret key not saved.");
    if (event.__verify) {
      const paymentId = s(event.paymentId);
      if (!paymentId || !cfg.clientId)
        return { paid: false, paymentId, eventKey: `cashfree-verify:${paymentId}`, note: "verify" };
      const base = cfg.mode === "sandbox" ? "https://sandbox.cashfree.com" : "https://api.cashfree.com";
      const { res, data } = await gwFetch(`${base}/pg/orders/${encodeURIComponent(paymentId)}`, {
        headers: { "x-client-id": cfg.clientId, "x-client-secret": cfg.secretKey,
          "x-api-version": "2023-08-01" } });
      const currency = (cfg.currency || "INR").trim().toUpperCase();
      const fx = currency === "USD" ? 1 : Number(cfg.fxRate) || 0;
      const usd = fx > 0 && data.order_amount != null ? Number(data.order_amount) / fx : null;
      return { paid: res.ok && s(data.order_status) === "PAID" && s(data.order_id) === paymentId
          && await amountOk(paymentId, usd),
        paymentId, eventKey: `cashfree:${paymentId}:${s(data.order_status)}`,
        note: s(data.order_status || "verify") };
    }
    const ts = headers.get("x-webhook-timestamp") || "";
    const expected = createHmac("sha256", cfg.secretKey).update(ts + raw).digest("base64");
    // Cashfree signature is base64 — case-sensitive compare.
    if (!safeEqualStr(expected, headers.get("x-webhook-signature") || ""))
      throw new HttpError(401, "Bad Cashfree signature.");
    const order = event.data?.order ?? {};
    const payment = event.data?.payment ?? {};
    const paymentId = s(order.order_id);
    const currency = (cfg.currency || "INR").trim().toUpperCase();
    const fx = currency === "USD" ? 1 : Number(cfg.fxRate) || 0;
    const usd = fx > 0 && payment.payment_amount != null ? Number(payment.payment_amount) / fx : null;
    return { paid: s(event.type).includes("SUCCESS") && await amountOk(paymentId, usd),
      paymentId, eventKey: `cashfree:${s(payment.cf_payment_id || paymentId)}:${s(event.type)}`, note: s(event.type) };
  }
  if (gateway === "flutterwave") {
    if (event.__verify) {
      const paymentId = s(event.paymentId);
      const txnId = s(event.transactionId || event.externalId);
      if (!paymentId || !cfg.secretKey)
        return { paid: false, paymentId, eventKey: `flutterwave-verify:${txnId}`, note: "verify" };
      // Checkout stores our payment id as external_id, not Flutterwave's
      // transaction id — verify by tx_ref in that case.
      const verifyUrl = txnId && txnId !== paymentId
        ? `https://api.flutterwave.com/v3/transactions/${encodeURIComponent(txnId)}/verify`
        : `https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=${encodeURIComponent(paymentId)}`;
      const { res, data: v } = await gwFetch(verifyUrl,
        { headers: { authorization: `Bearer ${cfg.secretKey}` } });
      const currency = (cfg.currency || "USD").trim().toUpperCase();
      const fx = currency === "USD" ? 1 : Number(cfg.fxRate) || 0;
      const usd = fx > 0 && v?.data?.amount != null ? Number(v.data.amount) / fx : null;
      return { paid: res.ok && v?.data?.status === "successful"
          && s(v?.data?.tx_ref) === paymentId && await amountOk(paymentId, usd),
        paymentId, eventKey: `flutterwave:${txnId}:${s(v?.data?.status)}`,
        note: s(v?.data?.status || "verify") };
    }
    if (!cfg.webhookSecret || !safeEqualStr(headers.get("verif-hash") || "", cfg.webhookSecret))
      throw new HttpError(401, "Bad Flutterwave verif-hash.");
    const data = event.data ?? {};
    const paymentId = s(data.tx_ref);
    let paid = false;
    if (data.id && cfg.secretKey) {
      const { res, data: v } = await gwFetch(`https://api.flutterwave.com/v3/transactions/${encodeURIComponent(s(data.id))}/verify`,
        { headers: { authorization: `Bearer ${cfg.secretKey}` } });
      paid = res.ok && v?.data?.status === "successful" && s(v?.data?.tx_ref) === paymentId;
    }
    return { paid, paymentId, eventKey: `flutterwave:${s(data.id)}:${s(data.status)}`, note: s(data.status) };
  }
  if (gateway === "paystack") {
    if (!cfg.secretKey) throw new HttpError(400, "Paystack secret key not saved.");
    if (event.__verify) {
      const paymentId = s(event.paymentId);
      if (!paymentId)
        return { paid: false, paymentId, eventKey: "paystack-verify:", note: "verify" };
      const { res, data } = await gwFetch(
        `https://api.paystack.co/transaction/verify/${encodeURIComponent(paymentId)}`,
        { headers: { authorization: `Bearer ${cfg.secretKey}` } });
      const d = data.data ?? {};
      const currency = (cfg.currency || "NGN").trim().toUpperCase();
      const fx = currency === "USD" ? 1 : Number(cfg.fxRate) || 0;
      const usd = fx > 0 && d.amount != null ? Number(d.amount) / 100 / fx : null;
      return { paid: res.ok && d.status === "success" && s(d.reference) === paymentId
          && await amountOk(paymentId, usd),
        paymentId, eventKey: `paystack:${s(d.id)}:verify`, note: s(d.status || "verify") };
    }
    const expected = hmacHex("sha512", cfg.secretKey, raw);
    if (!safeEqualHex(expected, headers.get("x-paystack-signature") || ""))
      throw new HttpError(401, "Bad Paystack signature.");
    const data = event.data ?? {};
    const paymentId = s(data.reference);
    const currency = (cfg.currency || "NGN").trim().toUpperCase();
    const fx = currency === "USD" ? 1 : Number(cfg.fxRate) || 0;
    const usd = fx > 0 && data.amount != null ? Number(data.amount) / 100 / fx : null;
    return { paid: event.event === "charge.success" && await amountOk(paymentId, usd),
      paymentId, eventKey: `paystack:${s(data.id)}:${s(event.event)}`, note: s(event.event) };
  }
  if (gateway === "mercadopago") {
    if (event.__verify) {
      const paymentId = s(event.paymentId);
      if (!paymentId || !cfg.secretKey)
        return { paid: false, paymentId, eventKey: `mp-verify:${paymentId}`, note: "verify" };
      const { res, data } = await gwFetch(
        `https://api.mercadopago.com/v1/payments/search?external_reference=${encodeURIComponent(paymentId)}`,
        { headers: { authorization: `Bearer ${cfg.secretKey}` } });
      const found = (Array.isArray(data.results) ? data.results : [])
        .find((r: Row) => s(r.external_reference) === paymentId && r.status === "approved");
      const currency = (cfg.currency || "USD").trim().toUpperCase();
      const fx = currency === "USD" ? 1 : Number(cfg.fxRate) || 0;
      const usd = fx > 0 && found?.transaction_amount != null
        ? Number(found.transaction_amount) / fx : null;
      return { paid: res.ok && Boolean(found) && await amountOk(paymentId, usd), paymentId,
        eventKey: `mp:${s(found?.id || paymentId)}:${s(found?.status || "verify")}`,
        note: s(found?.status || "verify") };
    }
    const dataId = s(event.data?.id);
    if (cfg.webhookSecret) {
      const sig = headers.get("x-signature") || "";
      const parts = Object.fromEntries(sig.split(",").map((x) => x.trim().split("=") as [string, string]));
      const manifest = `id:${dataId.toLowerCase()};request-id:${headers.get("x-request-id") || ""};ts:${parts.ts || ""};`;
      if (!safeEqualHex(hmacHex("sha256", cfg.webhookSecret, manifest), parts.v1 || ""))
        throw new HttpError(401, "Bad Mercado Pago signature.");
    }
    if (!dataId || !cfg.secretKey) return { paid: false, paymentId: "", eventKey: `mp:${dataId}`, note: s(event.type) };
    const { res, data } = await gwFetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(dataId)}`,
      { headers: { authorization: `Bearer ${cfg.secretKey}` } });
    const paymentId = s(data.external_reference);
    return { paid: res.ok && data.status === "approved", paymentId,
      eventKey: `mp:${dataId}:${s(data.status)}`, note: s(data.status || event.type) };
  }
  if (gateway === "phonepe") {
    if (cfg.webhookUsername && cfg.webhookPassword) {
      const expected = sha256Hex(`${cfg.webhookUsername}:${cfg.webhookPassword}`);
      if (!safeEqualHex(expected, (headers.get("authorization") || "").replace(/^SHA256\s+/i, "")))
        throw new HttpError(401, "Bad PhonePe webhook authorization.");
    }
    const payload = event.payload ?? event.data ?? {};
    const paymentId = s(payload.merchantOrderId || event.merchantOrderId);
    const paid = Boolean(paymentId) && await phonepeStatus(cfg, paymentId).catch(() => false);
    return { paid, paymentId, eventKey: `phonepe:${paymentId}:${s(event.event || payload.state)}`,
      note: s(event.event || payload.state) };
  }
  if (gateway === "paytm") {
    if (!cfg.merchantKey) throw new HttpError(400, "Paytm merchant key not saved.");
    const { CHECKSUMHASH, ...rest } = form;
    if (!CHECKSUMHASH || !paytmVerify(paytmParamString(rest), cfg.merchantKey, CHECKSUMHASH))
      throw new HttpError(401, "Bad Paytm checksum.");
    const paymentId = form.ORDERID || "";
    const fx = Number(cfg.fxRate) || 0;
    const usd = fx > 0 && form.TXNAMOUNT ? Number(form.TXNAMOUNT) / fx : null;
    return { paid: form.STATUS === "TXN_SUCCESS" && await amountOk(paymentId, usd),
      paymentId, eventKey: `paytm:${form.TXNID || paymentId}:${form.STATUS}`, note: form.STATUS || "" };
  }
  if (gateway === "upi_gateway") {
    // No signed webhook: redirect is only a hint, status is re-queried.
    const paymentId = s(form.client_txn_id || event.client_txn_id);
    const p = paymentId ? await one("SELECT created_at FROM payments WHERE id=$1 AND tenant_id=$2", [paymentId, tenant.id]) : null;
    if (!p || !cfg.apiKey) return { paid: false, paymentId, eventKey: `upi:${paymentId}`, note: "unknown" };
    const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata",
      day: "2-digit", month: "2-digit", year: "numeric" }).formatToParts(new Date(s(p.created_at)));
    const part = (type: string) => parts.find((x) => x.type === type)?.value || "";
    const txnDate = `${part("day")}-${part("month")}-${part("year")}`;
    const { res, data } = await gwFetch("https://merchant.upigateway.com/api/check_order_status", { method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ key: cfg.apiKey, client_txn_id: paymentId, txn_date: txnDate }) });
    const status = s(data?.data?.status || data?.status).toLowerCase();
    return { paid: res.ok && ["success", "completed", "paid"].includes(status),
      paymentId, eventKey: `upi:${paymentId}:${status}`, note: status };
  }
  if (gateway === "skrill") {
    if (!cfg.secretWord || !cfg.merchantId) throw new HttpError(400, "Skrill merchant ID / secret word not saved.");
    const expected = md5(`${cfg.merchantId}${form.transaction_id}${md5(cfg.secretWord).toUpperCase()}${form.mb_amount}${form.mb_currency}${form.status}`).toUpperCase();
    if (!safeEqualHex(expected, (form.md5sig || "").toUpperCase())) throw new HttpError(401, "Bad Skrill md5sig.");
    const paymentId = form.transaction_id || "";
    return { paid: form.status === "2" && await amountOk(paymentId,
        form.mb_currency === "USD" ? Number(form.mb_amount) : null),
      paymentId, eventKey: `skrill:${paymentId}:${form.status}`, note: `status ${form.status}` };
  }
  if (gateway === "perfectmoney") {
    if (!cfg.passphrase) throw new HttpError(400, "Perfect Money alternate passphrase not saved.");
    const expected = md5(`${form.PAYMENT_ID}:${form.PAYEE_ACCOUNT}:${form.PAYMENT_AMOUNT}:${form.PAYMENT_UNITS}:${form.PAYMENT_BATCH_NUM}:${form.PAYER_ACCOUNT}:${md5(cfg.passphrase).toUpperCase()}:${form.TIMESTAMPGMT}`).toUpperCase();
    if (!safeEqualHex(expected, (form.V2_HASH || "").toUpperCase())) throw new HttpError(401, "Bad Perfect Money V2_HASH.");
    const paymentId = form.PAYMENT_ID || "";
    return { paid: form.PAYEE_ACCOUNT === cfg.accountId && await amountOk(paymentId,
        form.PAYMENT_UNITS === "USD" ? Number(form.PAYMENT_AMOUNT) : null),
      paymentId, eventKey: `pm:${form.PAYMENT_BATCH_NUM || paymentId}`, note: "paid" };
  }
  if (gateway === "payeer") {
    if (!cfg.secretKey) throw new HttpError(400, "Payeer secret key not saved.");
    const expected = sha256Hex([form.m_operation_id, form.m_operation_ps, form.m_operation_date,
      form.m_operation_pay_date, form.m_shop, form.m_orderid, form.m_amount, form.m_curr,
      form.m_desc, form.m_status, cfg.secretKey].join(":")).toUpperCase();
    if (!safeEqualHex(expected, (form.m_sign || "").toUpperCase())) throw new HttpError(401, "Bad Payeer m_sign.");
    const paymentId = form.m_orderid || "";
    return { paid: form.m_status === "success" && await amountOk(paymentId,
        form.m_curr === "USD" ? Number(form.m_amount) : null),
      paymentId, eventKey: `payeer:${form.m_operation_id || paymentId}:${form.m_status}`, note: form.m_status || "" };
  }
  // ---- Square / Paddle / Mollie / Xendit / Midtrans / SSLCommerz / bKash ----
  // `__verify` hints are built server-side by verifyGatewayPayment; every
  // handler below re-queries the gateway with the owner's credentials and
  // binds the result to our payment id before reporting paid, so a forged
  // hint can never credit an unpaid payment.
  if (gateway === "square") {
    const squareHeaders = { authorization: `Bearer ${cfg.accessToken}`,
      "Square-Version": "2025-01-23" };
    if (event.__verify) {
      const orderId = s(event.externalId);
      if (!orderId || !cfg.accessToken)
        return { paid: false, paymentId: s(event.paymentId), eventKey: `square-verify:${orderId}`, note: "verify" };
      const { res, data } = await gwFetch(
        `${squareBase(cfg)}/v2/orders/${encodeURIComponent(orderId)}`, { headers: squareHeaders });
      const order = data.order ?? {};
      const paymentId = s(order.reference_id);
      const tenderPaymentId = s(order.tenders?.[0]?.payment_id);
      let paid = false;
      if (res.ok && paymentId && tenderPaymentId) {
        const pay = await gwFetch(
          `${squareBase(cfg)}/v2/payments/${encodeURIComponent(tenderPaymentId)}`, { headers: squareHeaders });
        const p = pay.data.payment ?? {};
        const cur = s(p.amount_money?.currency || "USD").toUpperCase();
        paid = pay.res.ok && p.status === "COMPLETED" && await amountOk(paymentId,
          usdFromGateway(cfg, majorUnits(Number(p.amount_money?.amount), cur), cur));
      }
      return { paid, paymentId, eventKey: `square:${tenderPaymentId || orderId}:verify`, note: s(order.state || "verify") };
    }
    if (!cfg.webhookSecret) throw new HttpError(400, "Square webhook signature key not saved.");
    // Square signs notificationUrl + rawBody; the owner pasted our webhook
    // URL into Square exactly, so rebuild that same URL from this request.
    const host = headers.get("host") || "";
    const proto = headers.get("x-forwarded-proto") || (host.includes("localhost") ? "http" : "https");
    const notificationUrl = `${proto}://${host}/api/webhooks/square?panel=${encodeURIComponent(s(tenant.slug))}&method=${encodeURIComponent(s(method.name))}`;
    const expected = createHmac("sha256", cfg.webhookSecret)
      .update(notificationUrl + raw).digest("base64");
    if (!safeEqualStr(expected, headers.get("x-square-hmacsha256-signature") || ""))
      throw new HttpError(401, "Bad Square signature.");
    const payment = event.data?.object?.payment ?? {};
    let paymentId = s(payment.reference_id);
    if (!paymentId && payment.order_id && cfg.accessToken) {
      const { data } = await gwFetch(
        `${squareBase(cfg)}/v2/orders/${encodeURIComponent(s(payment.order_id))}`, { headers: squareHeaders });
      paymentId = s(data.order?.reference_id);
    }
    const cur = s(payment.amount_money?.currency || "USD").toUpperCase();
    const paid = s(event.type) === "payment.updated" && payment.status === "COMPLETED"
      && await amountOk(paymentId,
        usdFromGateway(cfg, majorUnits(Number(payment.amount_money?.amount), cur), cur));
    return { paid, paymentId, eventKey: `square:${s(payment.id)}:${s(payment.status)}`,
      note: s(event.type) };
  }
  if (gateway === "paddle") {
    const paddlePaid = async (txn: Record<string, any>) => {
      const paymentId = s(txn.custom_data?.payment_id);
      const totals = txn.details?.totals ?? {};
      const totalUsd = totals.grand_total != null && s(totals.currency_code || "USD") === "USD"
        ? Number(totals.grand_total) / 100 : null;
      return { paymentId,
        paid: ["completed", "paid"].includes(s(txn.status))
          && totalUsd != null && await amountOk(paymentId, totalUsd) };
    };
    if (event.__verify) {
      const txnId = s(event.externalId);
      if (!txnId || !cfg.apiKey)
        return { paid: false, paymentId: s(event.paymentId), eventKey: `paddle-verify:${txnId}`, note: "verify" };
      const { res, data } = await gwFetch(
        `${paddleBase(cfg)}/transactions/${encodeURIComponent(txnId)}`,
        { headers: { authorization: `Bearer ${cfg.apiKey}`, "Paddle-Version": "1" } });
      const txn = data.data ?? {};
      const verdict = res.ok ? await paddlePaid(txn) : { paymentId: "", paid: false };
      return { ...verdict, eventKey: `paddle:${txnId}:${s(txn.status)}`, note: s(txn.status || "verify") };
    }
    if (!cfg.webhookSecret) throw new HttpError(400, "Paddle notification secret key not saved.");
    const sig = headers.get("paddle-signature") || "";
    const parts = Object.fromEntries(sig.split(";").map((x) => x.trim().split("=") as [string, string]));
    if (!parts.ts || Math.abs(Date.now() / 1000 - Number(parts.ts)) > 300
      || !safeEqualHex(hmacHex("sha256", cfg.webhookSecret, `${parts.ts}:${raw}`), parts.h1 || ""))
      throw new HttpError(401, "Bad Paddle signature.");
    const txn = event.data ?? {};
    const verdict = ["transaction.completed", "transaction.paid"].includes(s(event.event_type))
      ? await paddlePaid(txn) : { paymentId: s(txn.custom_data?.payment_id), paid: false };
    return { ...verdict, eventKey: `paddle:${s(event.event_id || txn.id)}:${s(event.event_type)}`,
      note: s(event.event_type) };
  }
  if (gateway === "mollie") {
    // Classic Mollie webhook only carries id=tr_…; status is re-queried.
    const mollieId = s(form.id || event.id || event.externalId);
    if (!mollieId || !cfg.apiKey)
      return { paid: false, paymentId: s(event.paymentId), eventKey: `mollie:${mollieId}`, note: "unknown" };
    const { res, data } = await gwFetch(
      `https://api.mollie.com/v2/payments/${encodeURIComponent(mollieId)}`,
      { headers: { authorization: `Bearer ${cfg.apiKey}` } });
    const paymentId = s(data.metadata?.payment_id);
    const cur = s(data.amount?.currency || "EUR").toUpperCase();
    const paid = res.ok && data.status === "paid" && await amountOk(paymentId,
      usdFromGateway(cfg, Number(data.amount?.value), cur));
    return { paid, paymentId, eventKey: `mollie:${mollieId}:${s(data.status)}`, note: s(data.status) };
  }
  if (gateway === "xendit") {
    if (event.__verify) {
      const invoiceId = s(event.externalId);
      if (!invoiceId || !cfg.secretKey)
        return { paid: false, paymentId: s(event.paymentId), eventKey: `xendit-verify:${invoiceId}`, note: "verify" };
      const { res, data } = await gwFetch(
        `https://api.xendit.co/v2/invoices/${encodeURIComponent(invoiceId)}`,
        { headers: { authorization: basicAuth(cfg.secretKey) } });
      const paymentId = s(data.external_id);
      const cur = s(data.currency || "IDR").toUpperCase();
      const paid = res.ok && ["PAID", "SETTLED"].includes(s(data.status))
        && await amountOk(paymentId, usdFromGateway(cfg, Number(data.amount), cur));
      return { paid, paymentId, eventKey: `xendit:${invoiceId}:${s(data.status)}`, note: s(data.status) };
    }
    if (!cfg.webhookSecret) throw new HttpError(400, "Xendit webhook verification token not saved.");
    if (!safeEqualStr(cfg.webhookSecret, headers.get("x-callback-token") || ""))
      throw new HttpError(401, "Bad Xendit callback token.");
    const paymentId = s(event.external_id);
    const cur = s(event.currency || "IDR").toUpperCase();
    const paid = ["PAID", "SETTLED"].includes(s(event.status))
      && await amountOk(paymentId,
        usdFromGateway(cfg, Number(event.paid_amount ?? event.amount), cur));
    return { paid, paymentId, eventKey: `xendit:${s(event.id)}:${s(event.status)}`, note: s(event.status) };
  }
  if (gateway === "midtrans") {
    const midtransPaid = async (n: Record<string, any>) => {
      const paymentId = s(n.order_id);
      const status = s(n.transaction_status);
      const fraudOk = !n.fraud_status || s(n.fraud_status) === "accept";
      return { paymentId,
        paid: (status === "settlement" || (status === "capture" && fraudOk))
          && await amountOk(paymentId, usdFromGateway(cfg, Number(n.gross_amount), "IDR")) };
    };
    if (event.__verify) {
      const orderId = s(event.paymentId);
      if (!orderId || !cfg.secretKey)
        return { paid: false, paymentId: orderId, eventKey: `midtrans-verify:${orderId}`, note: "verify" };
      const apiHost = cfg.mode === "sandbox" ? "https://api.sandbox.midtrans.com" : "https://api.midtrans.com";
      const { res, data } = await gwFetch(
        `${apiHost}/v2/${encodeURIComponent(orderId)}/status`,
        { headers: { authorization: basicAuth(cfg.secretKey) } });
      const verdict = res.ok ? await midtransPaid(data) : { paymentId: orderId, paid: false };
      return { ...verdict, eventKey: `midtrans:${orderId}:${s(data.transaction_status)}`,
        note: s(data.transaction_status || "verify") };
    }
    if (!cfg.secretKey) throw new HttpError(400, "Midtrans Server Key not saved.");
    const signingKey = cfg.webhookSecret || cfg.secretKey;
    const expected = createHash("sha512")
      .update(`${s(event.order_id)}${s(event.status_code)}${s(event.gross_amount)}${signingKey}`)
      .digest("hex");
    if (!safeEqualHex(expected, s(event.signature_key)))
      throw new HttpError(401, "Bad Midtrans signature.");
    const verdict = await midtransPaid(event);
    return { ...verdict,
      eventKey: `midtrans:${s(event.transaction_id || event.order_id)}:${s(event.transaction_status)}`,
      note: s(event.transaction_status) };
  }
  if (gateway === "sslcommerz") {
    // Never trust the IPN body: validate val_id (or tran_id on Verify)
    // directly with SSLCommerz, then bind tran_id + BDT amount.
    const lookupPayment = async (tranId: string): Promise<string> => {
      if (!tranId) return "";
      const byId = await one("SELECT id FROM payments WHERE id=$1 AND tenant_id=$2", [tranId, tenant.id]);
      if (byId) return s(byId.id);
      const byExt = await one(
        "SELECT id FROM payments WHERE tenant_id=$1 AND external_id=$2 AND gateway='sslcommerz'",
        [tenant.id, tranId]);
      return s(byExt?.id);
    };
    if (!cfg.storeId || !cfg.storePassword)
      throw new HttpError(400, "SSLCommerz Store ID / Store Password not saved.");
    let verdict: Record<string, any> = {};
    let tranId = "";
    if (event.__verify) {
      tranId = s(event.externalId) || s(event.paymentId).slice(0, 30);
      const qs = new URLSearchParams({ tran_id: tranId, store_id: cfg.storeId,
        store_passwd: cfg.storePassword, format: "json" });
      const { res, data } = await gwFetch(
        `${sslBase(cfg)}/validator/api/merchantTransIDvalidationAPI.php?${qs.toString()}`, {});
      const element = Array.isArray(data.element) ? data.element[0] ?? {} : data;
      if (res.ok) verdict = element;
    } else {
      tranId = s(form.tran_id);
      const valId = s(form.val_id);
      if (!valId)
        return { paid: false, paymentId: await lookupPayment(tranId),
          eventKey: `sslcommerz:${tranId}:${s(form.status || "return")}`,
          note: s(form.status || "return") };
      const qs = new URLSearchParams({ val_id: valId, store_id: cfg.storeId,
        store_passwd: cfg.storePassword, format: "json" });
      const { res, data } = await gwFetch(
        `${sslBase(cfg)}/validator/api/validationserverAPI.php?${qs.toString()}`, {});
      if (res.ok) verdict = data;
      tranId = s(verdict.tran_id) || tranId;
    }
    const paymentId = await lookupPayment(tranId);
    const paid = ["VALID", "VALIDATED"].includes(s(verdict.status).toUpperCase())
      && Boolean(paymentId)
      && await amountOk(paymentId, usdFromGateway(cfg, Number(verdict.amount), "BDT"));
    return { paid, paymentId, eventKey: `sslcommerz:${tranId}:${s(verdict.status)}`,
      note: s(verdict.status || form.status) };
  }
  if (gateway === "oxapay") {
    if (!cfg.apiKey) throw new HttpError(400, "OxaPay Merchant API Key not saved.");
    const expected = createHmac("sha512", cfg.apiKey).update(raw).digest("hex");
    if (!safeEqualHex(expected, headers.get("hmac") || ""))
      throw new HttpError(401, "Bad OxaPay HMAC signature.");
    const paymentId = s(event.order_id);
    const status = s(event.status).toLowerCase();
    return { paid: status === "paid" && await amountOk(paymentId,
        event.amount != null ? Number(event.amount) : null),
      paymentId, eventKey: `oxapay:${s(event.track_id)}:${status}`, note: status };
  }
  if (gateway === "btcpay") {
    if (!cfg.webhookSecret) throw new HttpError(400, "BTCPay webhook secret not saved.");
    const sig = (headers.get("btcpay-sig") || "").replace(/^sha256=/i, "");
    if (!safeEqualHex(hmacHex("sha256", cfg.webhookSecret, raw), sig))
      throw new HttpError(401, "Bad BTCPay signature.");
    const paymentId = s(event.metadata?.orderId);
    const invoiceId = s(event.invoiceId);
    let paid = false;
    if (event.type === "InvoiceSettled" && invoiceId && cfg.instanceUrl && cfg.storeId && cfg.apiKey) {
      const base = cfg.instanceUrl.trim().replace(/\/+$/, "");
      const { res, data } = await gwFetch(
        `${base}/api/v1/stores/${encodeURIComponent(cfg.storeId)}/invoices/${encodeURIComponent(invoiceId)}`,
        { headers: { authorization: `token ${cfg.apiKey}` } });
      paid = res.ok && s(data.status) === "Settled"
        && s(data.metadata?.orderId) === paymentId
        && await amountOk(paymentId, data.amount != null ? Number(data.amount) : null);
    }
    return { paid, paymentId, eventKey: `btcpay:${invoiceId}:${s(event.type)}`, note: s(event.type) };
  }
  if (gateway === "bkash") {
    if (!cfg.appKey || !cfg.appSecret || !cfg.username || !cfg.password)
      throw new HttpError(400, "bKash App Key/Secret/Username/Password not saved.");
    const bkashPaymentId = s(event.bkashPaymentId || event.externalId || form.paymentID);
    if (!bkashPaymentId)
      return { paid: false, paymentId: s(event.paymentId), eventKey: "bkash:unknown", note: "unknown" };
    const tok = await bkashToken(cfg);
    const headers2 = { authorization: tok, "x-app-key": cfg.appKey, "content-type": "application/json" };
    // Callback (status=success) executes the authorized payment; Verify only
    // queries status so an unauthorized payment is never executed early.
    const action = event.__execute ? "execute" : "payment/status";
    const { res, data } = await gwFetch(`${bkashBase(cfg)}/tokenized/checkout/${action}`, {
      method: "POST", headers: headers2,
      body: JSON.stringify({ paymentID: bkashPaymentId }) });
    const paymentId = s(data.merchantInvoiceNumber);
    const paid = res.ok && s(data.transactionStatus) === "Completed" && Boolean(paymentId)
      && await amountOk(paymentId, usdFromGateway(cfg, Number(data.amount), "BDT"));
    return { paid, paymentId,
      eventKey: `bkash:${s(data.trxID || bkashPaymentId)}:${s(data.transactionStatus)}`,
      note: s(data.transactionStatus || data.statusMessage) };
  }
  throw new HttpError(404, "Unknown gateway.");
}

async function testExtraGateway(tenant: Row, method: Row): Promise<{ ok: boolean; detail: string; endpoint: string; httpStatus: number | null } | null> {
  const cfg = gatewayConfig(method);
  const gateway = s(method.gateway);
  if (!EXTRA_GATEWAYS.includes(gateway)) return null;
  const started = Date.now();
  const done = async (ok: boolean, detail: string, endpoint: string, httpStatus: number | null) => {
    await logGatewayEvent(s(tenant.id), gateway, s(method.name), null, "outbound",
      "connectivity.test", endpoint, httpStatus, ok ? "ok" : "failed", detail, Date.now() - started);
    return { ok, detail, endpoint, httpStatus };
  };
  const required: Record<string, string[]> = {
    binance_pay: ["apiKey", "secretKey"], moonpay: ["publishableKey", "secretKey", "walletAddress"],
    coingate: ["apiKey"], cashfree: ["clientId", "secretKey"], flutterwave: ["secretKey"],
    paystack: ["secretKey"], mercadopago: ["secretKey"], phonepe: ["clientId", "clientSecret"],
    paytm: ["merchantId", "merchantKey"], upi_gateway: ["apiKey"],
    skrill: ["merchantId", "accountId", "secretWord"], perfectmoney: ["accountId", "passphrase"],
    payeer: ["merchantId", "secretKey"],
    square: ["accessToken", "locationId", "webhookSecret"],
    paddle: ["apiKey", "productId", "webhookSecret"], mollie: ["apiKey"],
    xendit: ["secretKey", "webhookSecret"], midtrans: ["secretKey"],
    sslcommerz: ["storeId", "storePassword"],
    bkash: ["appKey", "appSecret", "username", "password"],
    oxapay: ["apiKey"], btcpay: ["instanceUrl", "storeId", "apiKey", "webhookSecret"] };
  const missing = (required[gateway] || []).filter((k) => !cfg[k]);
  const endpoint = GATEWAY_ENDPOINTS[gateway] || gateway;
  if (missing.length) return done(false, `Missing: ${missing.join(", ")}.`, endpoint, null);
  try {
    if (gateway === "paystack") {
      const { res } = await gwFetch("https://api.paystack.co/balance",
        { headers: { authorization: `Bearer ${cfg.secretKey}` } });
      return done(res.ok, res.ok ? "Paystack API reachable; secret key accepted." : `Paystack rejected the key (HTTP ${res.status}).`, "GET https://api.paystack.co/balance", res.status);
    }
    if (gateway === "flutterwave") {
      const { res } = await gwFetch("https://api.flutterwave.com/v3/balances",
        { headers: { authorization: `Bearer ${cfg.secretKey}` } });
      return done(res.ok, res.ok ? "Flutterwave API reachable; secret key accepted." : `Flutterwave rejected the key (HTTP ${res.status}).`, "GET https://api.flutterwave.com/v3/balances", res.status);
    }
    if (gateway === "coingate") {
      const base = cfg.mode === "sandbox" ? "https://api-sandbox.coingate.com" : "https://api.coingate.com";
      const { res } = await gwFetch(`${base}/api/v2/auth/test`,
        { headers: { authorization: `Token ${cfg.apiKey}` } });
      return done(res.ok, res.ok ? "CoinGate API reachable; token accepted." : `CoinGate rejected the token (HTTP ${res.status}).`, `GET ${base}/api/v2/auth/test`, res.status);
    }
    if (gateway === "mercadopago") {
      const { res } = await gwFetch("https://api.mercadopago.com/users/me",
        { headers: { authorization: `Bearer ${cfg.secretKey}` } });
      return done(res.ok, res.ok ? "Mercado Pago API reachable; access token accepted." : `Mercado Pago rejected the token (HTTP ${res.status}).`, "GET https://api.mercadopago.com/users/me", res.status);
    }
    if (gateway === "phonepe") {
      await phonepeToken(cfg);
      return done(true, "PhonePe OAuth token issued.", "POST PhonePe OAuth token", 200);
    }
    if (gateway === "binance_pay") {
      const body = JSON.stringify({ merchantTradeNo: "pf-connectivity-test" });
      const { res, data } = await gwFetch("https://bpay.binanceapi.com/binancepay/openapi/v2/order/query",
        { method: "POST", headers: binanceHeaders(cfg, body), body });
      const authOk = res.ok || !/signature|certificate|api/i.test(s(data?.errorMessage || data?.msg));
      return done(authOk, authOk ? "Binance Pay API reachable; signed request accepted (test order not found is expected)."
        : `Binance Pay rejected the signed request: ${s(data?.errorMessage || data?.msg)}`,
        "POST https://bpay.binanceapi.com/binancepay/openapi/v2/order/query", res.status);
    }
    if (gateway === "square") {
      const url = `${squareBase(cfg)}/v2/locations/${encodeURIComponent(cfg.locationId)}`;
      const { res } = await gwFetch(url, { headers: { authorization: `Bearer ${cfg.accessToken}`,
        "Square-Version": "2025-01-23" } });
      return done(res.ok, res.ok ? "Square API reachable; access token + location accepted."
        : `Square rejected the token/location (HTTP ${res.status}).`, `GET ${url}`, res.status);
    }
    if (gateway === "paddle") {
      const url = `${paddleBase(cfg)}/products/${encodeURIComponent(cfg.productId)}`;
      const { res } = await gwFetch(url, { headers: { authorization: `Bearer ${cfg.apiKey}`,
        "Paddle-Version": "1" } });
      return done(res.ok, res.ok ? "Paddle API reachable; API key + product accepted."
        : `Paddle rejected the API key/product (HTTP ${res.status}).`, `GET ${url}`, res.status);
    }
    if (gateway === "mollie") {
      const { res } = await gwFetch("https://api.mollie.com/v2/payments?limit=1",
        { headers: { authorization: `Bearer ${cfg.apiKey}` } });
      return done(res.ok, res.ok ? "Mollie API reachable; API key accepted."
        : `Mollie rejected the API key (HTTP ${res.status}).`,
        "GET https://api.mollie.com/v2/payments?limit=1", res.status);
    }
    if (gateway === "xendit") {
      const { res } = await gwFetch("https://api.xendit.co/balance",
        { headers: { authorization: basicAuth(cfg.secretKey) } });
      return done(res.ok, res.ok ? "Xendit API reachable; secret key accepted."
        : `Xendit rejected the secret key (HTTP ${res.status}).`,
        "GET https://api.xendit.co/balance", res.status);
    }
    if (gateway === "midtrans") {
      const apiHost = cfg.mode === "sandbox" ? "https://api.sandbox.midtrans.com" : "https://api.midtrans.com";
      const { res, data } = await gwFetch(`${apiHost}/v2/pf-connectivity-test/status`,
        { headers: { authorization: basicAuth(cfg.secretKey) } });
      // 404 "transaction not found" proves the Server Key was accepted.
      const authOk = res.ok || res.status === 404;
      return done(authOk, authOk ? "Midtrans API reachable; Server Key accepted (test order not found is expected)."
        : `Midtrans rejected the Server Key: ${s(data?.status_message) || res.status}`,
        `GET ${apiHost}/v2/{order_id}/status`, res.status);
    }
    if (gateway === "btcpay") {
      const base = cfg.instanceUrl.trim().replace(/\/+$/, "");
      const url = `${base}/api/v1/stores/${encodeURIComponent(cfg.storeId)}`;
      const { res } = await gwFetch(url, { headers: { authorization: `token ${cfg.apiKey}` } });
      return done(res.ok, res.ok ? "BTCPay instance reachable; API key + store accepted."
        : `BTCPay rejected the API key/store (HTTP ${res.status}).`, `GET ${url}`, res.status);
    }
    if (gateway === "bkash") {
      await bkashToken(cfg);
      return done(true, `bKash token grant succeeded (${bkashBase(cfg)}).`,
        `POST ${bkashBase(cfg)}/tokenized/checkout/token/grant`, 200);
    }
    return done(true, "Credentials complete. This gateway has no safe status ping — checkout is signed locally and verified on callback/webhook.", endpoint, null);
  } catch (e) {
    return done(false, e instanceof Error ? e.message : "Connection test failed.", endpoint, null);
  }
}

async function createGatewayCheckoutInner(req: NextRequest, tenant: Row, user: Row, method: Row, paymentId: string, amount: number): Promise<GatewayCheckout> {
  const cfg = await withAutoFx(gatewayConfig(method));
  const gateway = s(method.gateway);
  const origin = originFromReq(req);
  const successUrl = `${origin}/panel/${s(tenant.slug)}?payment=success`;
  const cancelUrl = `${origin}/panel/${s(tenant.slug)}?payment=cancelled`;
  const instantMsg = "Opening secure checkout. Balance credits automatically after the gateway confirms payment.";
  const manualFallback = (why: string): GatewayCheckout => ({
    manual: true,
    instructions: `${why} Pay using the details shown for ${s(method.name)}, then submit your transaction ID / proof here — admin approves manually.`,
    message: "Payment submitted for manual approval.",
  });
  if (gateway === "stripe") {
    if (!cfg.secretKey) throw new HttpError(400, "Stripe secret key is not saved. Admin: Payment Methods → Stripe → paste secret key.");
    const form = new URLSearchParams({
      mode: "payment", success_url: successUrl, cancel_url: cancelUrl,
      "line_items[0][quantity]": "1",
      "line_items[0][price_data][currency]": "usd",
      "line_items[0][price_data][unit_amount]": String(Math.round(amount * 100)),
      "line_items[0][price_data][product_data][name]": `Add funds — ${s(tenant.name)}`,
      client_reference_id: paymentId, "metadata[payment_id]": paymentId, "metadata[tenant_id]": s(tenant.id), "metadata[user_id]": s(user.id),
      customer_email: s(user.email),
    });
    const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST", headers: { authorization: `Bearer ${cfg.secretKey}`, "content-type": "application/x-www-form-urlencoded", "idempotency-key": `pf-checkout-${paymentId}` },
      body: form, signal: AbortSignal.timeout(15000),
    });
    const data = await res.json().catch(() => ({})) as Record<string, unknown>;
    if (!res.ok || !data.url) throw new HttpError(502, `Stripe checkout failed: ${s((data.error as Record<string, unknown>)?.message) || res.status}`);
    await query("UPDATE payments SET external_id=$1 WHERE id=$2", [s(data.id), paymentId]);
    return { url: s(data.url), message: instantMsg };
  }
  if (gateway === "paypal") {
    if (!cfg.clientId || !cfg.clientSecret) throw new HttpError(400, "PayPal client ID/secret are not saved. Admin: Payment Methods → PayPal → paste keys.");
    const base = cfg.mode === "sandbox" ? "https://api-m.sandbox.paypal.com" : "https://api-m.paypal.com";
    const access = await paypalToken(cfg);
    const res = await fetch(`${base}/v2/checkout/orders`, {
      method: "POST", headers: { authorization: `Bearer ${access}`, "content-type": "application/json", "paypal-request-id": `pf-order-${paymentId}` },
      body: JSON.stringify({ intent: "CAPTURE",
        purchase_units: [{ amount: { currency_code: "USD", value: amount.toFixed(2) }, custom_id: paymentId }],
        payment_source: { paypal: { experience_context: { return_url: successUrl, cancel_url: cancelUrl, user_action: "PAY_NOW" } } } }),
      signal: AbortSignal.timeout(15000),
    });
    const data = await res.json().catch(() => ({})) as Record<string, unknown>;
    const links = Array.isArray(data.links) ? data.links as Record<string, unknown>[] : [];
    const approve = links.find((l) => l.rel === "approve")?.href;
    if (!res.ok || !approve) throw new HttpError(502, "PayPal order creation failed. Check the Client ID and Secret.");
    await query("UPDATE payments SET external_id=$1 WHERE id=$2", [s(data.id), paymentId]);
    return { url: s(approve), message: instantMsg };
  }
  if (gateway === "crypto_gateway") {
    if (!cfg.apiKey) throw new HttpError(400, "Crypto gateway API key is not saved. Admin: Payment Methods → Crypto gateway → paste NOWPayments API key.");
    const res = await fetch(`${cfg.mode === "sandbox" ? "https://api-sandbox.nowpayments.io" : "https://api.nowpayments.io"}/v1/invoice`, {
      method: "POST", headers: { "x-api-key": cfg.apiKey, "content-type": "application/json" },
      body: JSON.stringify({ price_amount: amount, price_currency: "usd", order_id: paymentId,
        order_description: `Add funds — ${s(tenant.name)}`,
        ipn_callback_url: webhookUrlFor(req, tenant, method),
        success_url: successUrl, cancel_url: cancelUrl }),
      signal: AbortSignal.timeout(15000),
    });
    const data = await res.json().catch(() => ({})) as Record<string, unknown>;
    if (!res.ok || !data.invoice_url) throw new HttpError(502, "Crypto invoice creation failed. Check the NOWPayments API key.");
    await query("UPDATE payments SET external_id=$1 WHERE id=$2", [s(data.id), paymentId]);
    return { url: s(data.invoice_url), message: instantMsg };
  }
  if (gateway === "razorpay") {
    const keyId = cfg.keyId || cfg.publicKey;
    if (!keyId || !cfg.secretKey) throw new HttpError(400, "Razorpay key ID / key secret are not saved. Admin: Payment Methods → Razorpay → paste keys.");
    const currency = (cfg.currency || "USD").trim().toUpperCase();
    const converted = gatewayAmount(cfg, amount, currency);
    if (converted == null) throw new HttpError(502, "Razorpay checkout could not start right now. Please try again in a moment or use another payment method.");
    const res = await fetch("https://api.razorpay.com/v1/payment_links", {
      method: "POST",
      headers: { authorization: "Basic " + Buffer.from(`${keyId}:${cfg.secretKey}`).toString("base64"),
        "content-type": "application/json" },
      body: JSON.stringify({ amount: Math.round(converted * 100), currency,
        description: `Add funds — ${s(tenant.name)}`, reference_id: paymentId,
        callback_url: callbackUrlFor(req, tenant, method), callback_method: "get",
        customer: { email: s(user.email), name: s(user.name) }, notify: { sms: false, email: false },
        notes: { payment_id: paymentId, tenant_id: s(tenant.id) } }),
      signal: AbortSignal.timeout(15000),
    });
    const data = await res.json().catch(() => ({})) as Record<string, unknown>;
    if (!res.ok || !data.short_url) throw new HttpError(502, `Razorpay payment link failed: ${s((data.error as Record<string, unknown>)?.description) || res.status}`);
    await query("UPDATE payments SET external_id=$1 WHERE id=$2", [s(data.id), paymentId]);
    return { url: s(data.short_url), message: instantMsg };
  }
  if (gateway === "cryptomus") {
    if (!cfg.merchantId || !cfg.apiKey) throw new HttpError(400, "Cryptomus merchant UUID / payment API key are not saved. Admin: Payment Methods → Cryptomus → paste keys.");
    const bodyJson = JSON.stringify({ amount: amount.toFixed(2), currency: "USD", order_id: paymentId,
      url_callback: webhookUrlFor(req, tenant, method), url_return: successUrl, url_success: successUrl });
    const res = await fetch("https://api.cryptomus.com/v1/payment", {
      method: "POST",
      headers: { merchant: cfg.merchantId, sign: cryptomusSign(bodyJson, cfg.apiKey), "content-type": "application/json" },
      body: bodyJson, signal: AbortSignal.timeout(15000),
    });
    const data = await res.json().catch(() => ({})) as Record<string, unknown>;
    const result = (data.result ?? {}) as Record<string, unknown>;
    if (!res.ok || !result.url) throw new HttpError(502, `Cryptomus invoice failed: ${s(data.message) || res.status}. Check merchant UUID + payment API key.`);
    await query("UPDATE payments SET external_id=$1 WHERE id=$2", [s(result.uuid), paymentId]);
    return { url: s(result.url), message: instantMsg };
  }
  if (gateway === "jazzcash") {
    const pkr = gatewayAmount(cfg, amount, "PKR");
    if (!cfg.merchantId || !cfg.password || !cfg.integritySalt || pkr == null)
      return manualFallback("JazzCash hosted checkout is not fully set up (merchantId, password and integritySalt).");
    const txnRef = "PF" + paymentId.slice(0, 18);
    const fields: Record<string, string> = {
      pp_Version: "1.1", pp_TxnType: "MWALLET", pp_Language: "EN",
      pp_MerchantID: cfg.merchantId, pp_SubMerchantID: "", pp_Password: cfg.password,
      pp_TxnRefNo: txnRef, pp_Amount: String(Math.round(pkr * 100)), pp_TxnCurrency: "PKR",
      pp_TxnDateTime: pktStamp(), pp_BillReference: paymentId.slice(0, 20),
      pp_Description: `Add funds ${s(tenant.name)}`.slice(0, 100),
      pp_TxnExpiryDateTime: pktStamp(3600000), pp_ReturnURL: callbackUrlFor(req, tenant, method),
      ppmpf_1: paymentId, ppmpf_2: "", ppmpf_3: "", ppmpf_4: "", ppmpf_5: "",
    };
    fields.pp_SecureHash = jazzcashHash(fields, cfg.integritySalt).toUpperCase();
    await query("UPDATE payments SET external_id=$1 WHERE id=$2", [txnRef, paymentId]);
    return { form: { action: cfg.checkoutUrl || (cfg.mode === "sandbox"
        ? "https://sandbox.jazzcash.com.pk/CustomerPortal/transactionmanagement/merchantform/"
        : "https://payments.jazzcash.com.pk/CustomerPortal/transactionmanagement/merchantform/"),
      method: "POST", fields },
      instructions: `You will pay PKR ${pkr.toFixed(2)} on JazzCash. Balance credits automatically after JazzCash confirms.`,
      message: instantMsg };
  }
  if (gateway === "payfast") {
    // PayFast Pakistan (gopayfast.com / APPS) hosted checkout — NOT PayFast ZA.
    // Official docs: MERCHANT_ID + SECURED_KEY mint a one-time ACCESS_TOKEN,
    // browser posts the hosted form, callback carries validation_hash =
    // sha256(basket_id|SECURED_KEY|MERCHANT_ID|err_code), err_code 000 = paid.
    const pkrAmt = gatewayAmount(cfg, amount, "PKR");
    if (!cfg.merchantId || !cfg.securedKey || pkrAmt == null)
      return manualFallback("PayFast Pakistan checkout is not fully set up (MERCHANT_ID and SECURED_KEY).");
    const base = cfg.mode === "sandbox" ? "https://ipguat.apps.net.pk" : "https://ipg1.apps.net.pk";
    const pkr = pkrAmt.toFixed(2);
    const tokenRes = await fetch(`${base}/Ecommerce/api/Transaction/GetAccessToken`, {
      method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ MERCHANT_ID: cfg.merchantId, SECURED_KEY: cfg.securedKey,
        BASKET_ID: paymentId, TXNAMT: pkr, CURRENCY_CODE: "PKR" }),
      signal: AbortSignal.timeout(20000) });
    const tokenData = await tokenRes.json().catch(() => ({})) as Row;
    const accessToken = s(tokenData.ACCESS_TOKEN || tokenData.access_token || tokenData.token);
    if (!tokenRes.ok || !accessToken)
      throw new HttpError(502, `PayFast Pakistan token request failed (HTTP ${tokenRes.status}). Check Merchant ID / Secured Key / mode.`);
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const orderDate = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
    await query("UPDATE payments SET external_id=$1, gateway_currency='PKR', gateway_amount=$2 WHERE id=$3",
      [paymentId, pkr, paymentId]).catch(() => []);
    return { form: { action: cfg.checkoutUrl || `${base}/Ecommerce/api/Transaction/PostTransaction`, method: "POST", fields: {
      MERCHANT_ID: cfg.merchantId, TOKEN: accessToken, BASKET_ID: paymentId, TXNAMT: pkr,
      CURRENCY_CODE: "PKR", ORDER_DATE: orderDate, TXNDESC: `Add funds ${paymentId}`,
      SUCCESS_URL: successUrl, FAILURE_URL: cancelUrl, CHECKOUT_URL: webhookUrlFor(req, tenant, method),
      SIGNATURE: id() } },
      instructions: `You will pay PKR ${pkr} on PayFast Pakistan. Balance credits automatically after PayFast confirms.`,
      message: instantMsg };
  }
  if (gateway === "easypaisa") {
    const pkr = gatewayAmount(cfg, amount, "PKR");
    if (!cfg.storeId || !cfg.hashKey || pkr == null)
      return manualFallback("Easypaisa hosted checkout is not fully set up (storeId and hashKey).");
    const orderRef = paymentId.slice(0, 20);
    const expiry = pktStamp(3600000);
    const postBack = callbackUrlFor(req, tenant, method);
    // Easypaisa hosted checkout hash: AES-128-ECB over the sorted params
    // string with the merchant hash key, base64-encoded.
    const plain = `amount=${pkr.toFixed(1)}&autoRedirect=1&expiryDate=${expiry}&orderRefNum=${orderRef}&paymentMethod=MA_PAYMENT_METHOD&postBackURL=${postBack}&storeId=${cfg.storeId}`;
    let encrypted = "";
    try {
      const keyBuf = Buffer.from(cfg.hashKey, "utf8");
      const cipher = createCipheriv("aes-128-ecb", keyBuf.subarray(0, 16), null);
      encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]).toString("base64");
    } catch { return manualFallback("Easypaisa hash key could not be used (it must be a 16-character key)."); }
    await query("UPDATE payments SET external_id=$1 WHERE id=$2", [orderRef, paymentId]);
    return { form: { action: cfg.checkoutUrl || (cfg.mode === "sandbox"
        ? "https://easypaystg.easypaisa.com.pk/easypay/Index.jsf"
        : "https://easypay.easypaisa.com.pk/easypay/Index.jsf"),
      method: "POST",
      fields: { storeId: cfg.storeId, amount: pkr.toFixed(1), postBackURL: postBack,
        orderRefNum: orderRef, expiryDate: expiry, autoRedirect: "1",
        paymentMethod: "MA_PAYMENT_METHOD", encryptedHashRequest: encrypted } },
      instructions: `You will pay PKR ${pkr.toFixed(2)} on Easypaisa. Easypaisa sends no signed confirmation, so admin verifies and approves after you return — keep your transaction ID.`,
      message: "Opening Easypaisa checkout. Admin approves after verifying in the Easypaisa account." };
  }
  if (EXTRA_GATEWAYS.includes(gateway)) return createExtraCheckout(req, tenant, user, method, paymentId, amount);
  // custom + legacy gateway names: proof flow with the owner's instructions.
  return manualFallback(s(method.instructions) || GATEWAYS[gateway]?.instructions || GATEWAYS.custom.instructions);
}

export async function createGatewayCheckout(req: NextRequest, tenant: Row, user: Row, method: Row, paymentId: string, amount: number): Promise<GatewayCheckout> {
  const started = Date.now();
  const gateway = s(method.gateway);
  try {
    const checkout = await createGatewayCheckoutInner(req, tenant, user, method, paymentId, amount);
    await logGatewayEvent(s(tenant.id), gateway, s(method.name), paymentId, "outbound",
      checkout.manual ? "checkout.manual_fallback" : "checkout.create",
      GATEWAY_ENDPOINTS[gateway] || gateway, checkout.manual ? null : 200,
      checkout.manual ? "manual" : "ok",
      checkout.manual ? (checkout.instructions || "").slice(0, 300) : "Checkout created; awaiting verified payment.",
      Date.now() - started);
    if (checkout.url) await query("UPDATE payments SET checkout_url=$1 WHERE id=$2", [checkout.url, paymentId]).catch(() => []);
    return checkout;
  } catch (e) {
    await logGatewayEvent(s(tenant.id), gateway, s(method.name), paymentId, "outbound",
      "checkout.create", GATEWAY_ENDPOINTS[gateway] || gateway,
      e instanceof HttpError ? e.status : null, "failed",
      e instanceof Error ? e.message : "Checkout failed", Date.now() - started);
    await query("UPDATE payments SET failure_reason=$1 WHERE id=$2",
      [(e instanceof Error ? e.message : "Checkout failed").slice(0, 500), paymentId]).catch(() => []);
    throw e;
  }
}


/** Real connectivity check against the gateway's own API with the saved
 *  (encrypted) credentials. Form-only gateways have no status API, so the
 *  result says config-complete instead of faking a ping. */
async function testGatewayConnection(tenant: Row, method: Row): Promise<{ ok: boolean; detail: string; endpoint: string; httpStatus: number | null }> {
  const cfg = gatewayConfig(method);
  const gateway = s(method.gateway);
  const started = Date.now();
  const done = async (ok: boolean, detail: string, endpoint: string, httpStatus: number | null) => {
    await logGatewayEvent(s(tenant.id), gateway, s(method.name), null, "outbound",
      "connectivity.test", endpoint, httpStatus, ok ? "ok" : "failed", detail, Date.now() - started);
    return { ok, detail, endpoint, httpStatus };
  };
  try {
    const extraTest = await testExtraGateway(tenant, method);
    if (extraTest) return extraTest;
    if (gateway === "stripe") {
      if (!cfg.secretKey) return done(false, "Secret key is not saved.", "GET https://api.stripe.com/v1/balance", null);
      const res = await fetch("https://api.stripe.com/v1/balance", {
        headers: { authorization: `Bearer ${cfg.secretKey}` }, signal: AbortSignal.timeout(15000) });
      return done(res.ok, res.ok ? `Stripe API reachable (${cfg.secretKey.startsWith("sk_test") ? "test" : "live"} key accepted).`
        : `Stripe rejected the key (HTTP ${res.status}).`, "GET https://api.stripe.com/v1/balance", res.status);
    }
    if (gateway === "paypal") {
      if (!cfg.clientId || !cfg.clientSecret) return done(false, "Client ID / Client Secret are not saved.", "POST /v1/oauth2/token", null);
      await paypalToken(cfg);
      return done(true, "PayPal OAuth token issued.", "POST /v1/oauth2/token", 200);
    }
    if (gateway === "razorpay") {
      const keyId = cfg.keyId || cfg.publicKey;
      if (!keyId || !cfg.secretKey) return done(false, "Key ID / Key Secret are not saved.", "GET https://api.razorpay.com/v1/payments?count=1", null);
      const res = await fetch("https://api.razorpay.com/v1/payments?count=1", {
        headers: { authorization: "Basic " + Buffer.from(`${keyId}:${cfg.secretKey}`).toString("base64") },
        signal: AbortSignal.timeout(15000) });
      return done(res.ok, res.ok ? `Razorpay API reachable (${keyId.startsWith("rzp_test") ? "test" : "live"} keys accepted).`
        : `Razorpay rejected the keys (HTTP ${res.status}).`, "GET https://api.razorpay.com/v1/payments?count=1", res.status);
    }
    if (gateway === "crypto_gateway") {
      if (!cfg.apiKey) return done(false, "API key is not saved.", "GET /v1/status", null);
      const base = cfg.mode === "sandbox" ? "https://api-sandbox.nowpayments.io" : "https://api.nowpayments.io";
      const res = await fetch(`${base}/v1/status`, { headers: { "x-api-key": cfg.apiKey }, signal: AbortSignal.timeout(15000) });
      return done(res.ok, res.ok ? "NOWPayments API reachable." : `NOWPayments replied HTTP ${res.status}.`,
        `GET ${base}/v1/status`, res.status);
    }
    if (gateway === "cryptomus") {
      if (!cfg.merchantId || !cfg.apiKey) return done(false, "Merchant UUID / Payment API key are not saved.", "POST https://api.cryptomus.com/v1/balance", null);
      const bodyJson = JSON.stringify({});
      const res = await fetch("https://api.cryptomus.com/v1/balance", {
        method: "POST",
        headers: { merchant: cfg.merchantId, sign: cryptomusSign(bodyJson, cfg.apiKey), "content-type": "application/json" },
        body: bodyJson, signal: AbortSignal.timeout(15000) });
      return done(res.ok, res.ok ? "Cryptomus API reachable; merchant + payment key accepted."
        : `Cryptomus rejected the credentials (HTTP ${res.status}).`, "POST https://api.cryptomus.com/v1/balance", res.status);
    }
    if (["jazzcash", "easypaisa", "payfast"].includes(gateway)) {
      const need = gateway === "jazzcash" ? ["merchantId", "password", "integritySalt"]
        : gateway === "easypaisa" ? ["storeId", "hashKey"]
        : ["merchantId", "securedKey"];
      const missing = need.filter((k) => !cfg[k]);
      return done(missing.length === 0,
        missing.length ? `Missing: ${missing.join(", ")}. This gateway has no status API — hosted checkout is signed locally.`
          : "Credentials complete. This gateway has no status API — hosted checkout is signed locally and verified on callback.",
        GATEWAY_ENDPOINTS[gateway] || gateway, null);
    }
    return done(false, "Manual/custom methods have no gateway API to test.", gateway, null);
  } catch (e) {
    return done(false, e instanceof Error ? e.message : "Connection test failed.", GATEWAY_ENDPOINTS[gateway] || gateway, null);
  }
}

async function capturePayPalPayment(tenant: Row, payment: Row): Promise<Row> {
  const method = await one("SELECT * FROM payment_methods WHERE tenant_id=$1 AND name=$2", [tenant.id, payment.method]);
  const cfg = gatewayConfig(method);
  const base = cfg.mode === "sandbox" ? "https://api-m.sandbox.paypal.com" : "https://api-m.paypal.com";
  const access = await paypalToken(cfg);
  const res = await fetch(`${base}/v2/checkout/orders/${s(payment.external_id)}/capture`, {
    method: "POST", headers: { authorization: `Bearer ${access}`, "content-type": "application/json" },
    body: "{}", signal: AbortSignal.timeout(15000),
  });
  const data = await res.json().catch(() => ({})) as Record<string, unknown>;
  if (!res.ok || data.status !== "COMPLETED") throw new HttpError(400, "PayPal payment is not completed yet. Finish checkout, then press Verify.");
  return approvePayment(s(tenant.id), s(payment.id));
}
/** Poll Razorpay / Cryptomus for a pending payment (customer pressed Verify). */
async function verifyGatewayPayment(tenant: Row, payment: Row): Promise<boolean> {
  const method = await one("SELECT * FROM payment_methods WHERE tenant_id=$1 AND name=$2", [tenant.id, payment.method]);
  const cfg = gatewayConfig(method);
  const gateway = s(payment.gateway);
  if (gateway === "razorpay") {
    const keyId = cfg.keyId || cfg.publicKey;
    if (!keyId || !cfg.secretKey || !payment.external_id) return false;
    const res = await fetch(`https://api.razorpay.com/v1/payment_links/${s(payment.external_id)}`, {
      headers: { authorization: "Basic " + Buffer.from(`${keyId}:${cfg.secretKey}`).toString("base64") },
      signal: AbortSignal.timeout(15000) });
    const data = await res.json().catch(() => ({})) as Record<string, unknown>;
    if (res.ok && data.status === "paid" && s(data.reference_id) === s(payment.id)) {
      await approvePayment(s(tenant.id), s(payment.id)); return true;
    }
    return false;
  }
  if (gateway === "cryptomus") {
    if (!cfg.merchantId || !cfg.apiKey) return false;
    const bodyJson = JSON.stringify({ order_id: s(payment.id) });
    const res = await fetch("https://api.cryptomus.com/v1/payment/info", {
      method: "POST",
      headers: { merchant: cfg.merchantId, sign: cryptomusSign(bodyJson, cfg.apiKey), "content-type": "application/json" },
      body: bodyJson, signal: AbortSignal.timeout(15000) });
    const data = await res.json().catch(() => ({})) as Record<string, unknown>;
    const result = (data.result ?? {}) as Record<string, unknown>;
    if (res.ok && ["paid", "paid_over"].includes(s(result.status))) {
      await approvePayment(s(tenant.id), s(payment.id)); return true;
    }
    return false;
  }
  if (EXTRA_GATEWAYS.includes(gateway)) {
    // Re-run the verified-event path with an empty hint payload; each
    // handler re-queries the gateway status server-side before crediting.
    const methodRow = await one("SELECT * FROM payment_methods WHERE tenant_id=$1 AND name=$2", [tenant.id, payment.method]);
    if (!methodRow) return false;
    const hint = gateway === "binance_pay" ? JSON.stringify({ merchantTradeNo: s(payment.id), bizStatus: "PAY_SUCCESS" })
      : gateway === "phonepe" ? JSON.stringify({ payload: { merchantOrderId: s(payment.id) } })
      : gateway === "upi_gateway" ? JSON.stringify({ client_txn_id: s(payment.id) })
      : gateway === "coingate" ? JSON.stringify({ order_id: s(payment.id), id: s(payment.external_id),
          token: sha256Hex(s(payment.id) + gatewayConfig(methodRow).apiKey) })
      : gateway === "flutterwave" ? JSON.stringify({ __verify: true, paymentId: s(payment.id),
            transactionId: s(payment.external_id) })
      : gateway === "paystack" ? JSON.stringify({ __verify: true, paymentId: s(payment.id) })
      : gateway === "cashfree" ? JSON.stringify({ __verify: true, paymentId: s(payment.id) })
      : gateway === "mercadopago" ? JSON.stringify({ data: { id: s(payment.external_id) } })
      : ["square", "paddle", "mollie", "xendit", "midtrans", "sslcommerz", "bkash"].includes(gateway)
        ? JSON.stringify({ __verify: true, paymentId: s(payment.id),
            externalId: s(payment.external_id) })
      : "{}";
    const result = await processExtraGatewayEvent(gateway, tenant, methodRow, hint,
      new Headers({ "content-type": "application/json",
        ...(gateway === "flutterwave" ? { "verif-hash": gatewayConfig(methodRow).webhookSecret || "" } : {}) }));
    if (result.paid && result.paymentId === s(payment.id)) {
      await approvePayment(s(tenant.id), s(payment.id)); return true;
    }
    return false;
  }
  return false;
}
function safeEqualHex(a: string, b: string): boolean {
  try {
    const ba = Buffer.from(a.toLowerCase()); const bb = Buffer.from(b.toLowerCase());
    return ba.length === bb.length && timingSafeEqual(ba, bb);
  } catch { return false; }
}
async function gatewayMethodFor(tenant: Row, gateway: string, methodName: string): Promise<Row | null> {
  const gw = normalizeGatewaySlug(gateway);
  const name = methodName.trim();
  if (name) {
    // Exact name first, then case-insensitive (method=JazzCash vs saved
    // "jazzcash"), always bound to this gateway so one gateway's keys can
    // never verify another gateway's event.
    const exact = await one(
      "SELECT * FROM payment_methods WHERE tenant_id=$1 AND gateway=$2 AND name=$3",
      [tenant.id, gw, name]);
    if (exact) return exact;
    const folded = await one(
      "SELECT * FROM payment_methods WHERE tenant_id=$1 AND gateway=$2 AND lower(name)=lower($3) ORDER BY sort LIMIT 1",
      [tenant.id, gw, name]);
    if (folded) return folded;
  }
  return one("SELECT * FROM payment_methods WHERE tenant_id=$1 AND gateway=$2 ORDER BY sort LIMIT 1",
    [tenant.id, gw]);
}
/** Verify one gateway event (webhook or browser callback POST) and report
 *  whether it proves payment. Throws HttpError on a bad signature. Amount
 *  is checked against the stored payment where the gateway reports it. */
async function processGatewayEvent(
  gateway: string, tenant: Row, method: Row, raw: string, headers: Headers,
): Promise<{ paid: boolean; paymentId: string; eventKey: string; note: string }> {
  const cfg = gatewayConfig(method);
  const isForm = (headers.get("content-type") || "").includes("form")
    || ["payfast", "jazzcash", "easypaisa"].includes(gateway);
  const form: Record<string, string> = {};
  if (isForm) new URLSearchParams(raw).forEach((v, k) => { form[k] = v; });
  let event: Record<string, unknown> = {};
  if (!isForm) {
    try { event = JSON.parse(raw) as Record<string, unknown>; }
    catch { throw new HttpError(400, "Invalid JSON."); }
  }
  const amountMatches = async (paymentId: string, gatewayAmountUsd: number | null): Promise<boolean> => {
    if (gatewayAmountUsd == null || !paymentId) return true;
    const p = await one("SELECT amount,payable_amount FROM payments WHERE id=$1 AND tenant_id=$2", [paymentId, tenant.id]);
    if (!p) return false;
    const expected = Number(p.payable_amount ?? p.amount);
    return Math.abs(expected - gatewayAmountUsd) <= Math.max(0.02, expected * 0.02);
  };
  if (gateway === "stripe") {
    if (!cfg.webhookSecret) throw new HttpError(400, "Stripe webhook secret not saved.");
    const sig = headers.get("stripe-signature") || "";
    const parts = Object.fromEntries(sig.split(",").map((x) => x.split("=") as [string, string]));
    const expected = createHmac("sha256", cfg.webhookSecret).update(`${parts.t}.${raw}`).digest("hex");
    const tsAge = Math.abs(Date.now() / 1000 - Number(parts.t || 0));
    if (!parts.t || tsAge > 300 || !safeEqualHex(expected, parts.v1 || "")) throw new HttpError(401, "Bad Stripe signature.");
    const obj = ((event.data as Record<string, unknown>)?.object ?? {}) as Record<string, unknown>;
    const paymentId = s((obj.metadata as Record<string, unknown>)?.payment_id);
    const paid = event.type === "checkout.session.completed" && obj.payment_status === "paid"
      && await amountMatches(paymentId, Number(obj.amount_total) / 100);
    return { paid, paymentId, eventKey: `stripe:${s(event.id)}`, note: s(event.type) };
  }
  if (gateway === "paypal") {
    if (!cfg.webhookId) throw new HttpError(400, "PayPal webhook ID not saved.");
    const base = cfg.mode === "sandbox" ? "https://api-m.sandbox.paypal.com" : "https://api-m.paypal.com";
    const access = await paypalToken(cfg);
    const verify = await fetch(`${base}/v1/notifications/verify-webhook-signature`, {
      method: "POST", headers: { authorization: `Bearer ${access}`, "content-type": "application/json" },
      body: JSON.stringify({
        transmission_id: headers.get("paypal-transmission-id"),
        transmission_time: headers.get("paypal-transmission-time"),
        cert_url: headers.get("paypal-cert-url"),
        auth_algo: headers.get("paypal-auth-algo"),
        transmission_sig: headers.get("paypal-transmission-sig"),
        webhook_id: cfg.webhookId, webhook_event: event,
      }), signal: AbortSignal.timeout(15000),
    });
    const verdict = await verify.json().catch(() => ({})) as Record<string, unknown>;
    if (verdict.verification_status !== "SUCCESS") throw new HttpError(401, "Bad PayPal signature.");
    const resource = (event.resource ?? {}) as Record<string, unknown>;
    const paymentId = s(resource.custom_id) || s(resource.invoice_id);
    return { paid: event.event_type === "PAYMENT.CAPTURE.COMPLETED", paymentId,
      eventKey: `paypal:${s(event.id)}`, note: s(event.event_type) };
  }
  if (gateway === "crypto_gateway") {
    if (!cfg.ipnSecret) throw new HttpError(400, "Crypto IPN secret not saved.");
    const sortDeep = (v: unknown): unknown => Array.isArray(v) ? v.map(sortDeep)
      : v && typeof v === "object"
        ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)).map(([k, x]) => [k, sortDeep(x)]))
        : v;
    const sorted = JSON.stringify(sortDeep(event));
    const expected = createHmac("sha512", cfg.ipnSecret).update(sorted).digest("hex");
    if (!safeEqualHex(expected, headers.get("x-nowpayments-sig") || "")) throw new HttpError(401, "Bad crypto IPN signature.");
    return { paid: ["finished", "confirmed"].includes(s(event.payment_status)),
      paymentId: s(event.order_id), eventKey: `crypto:${s(event.payment_id)}:${s(event.payment_status)}`,
      note: s(event.payment_status) };
  }
  if (gateway === "razorpay") {
    if (!cfg.webhookSecret) throw new HttpError(400, "Razorpay webhook secret not saved.");
    const expected = createHmac("sha256", cfg.webhookSecret).update(raw).digest("hex");
    if (!safeEqualHex(expected, headers.get("x-razorpay-signature") || ""))
      throw new HttpError(401, "Bad Razorpay signature.");
    const payload = (event.payload ?? {}) as Record<string, unknown>;
    const linkEntity = (((payload.payment_link as Record<string, unknown>)?.entity) ?? {}) as Record<string, unknown>;
    const payEntity = (((payload.payment as Record<string, unknown>)?.entity) ?? {}) as Record<string, unknown>;
    const notes = (payEntity.notes ?? linkEntity.notes ?? {}) as Record<string, unknown>;
    const paymentId = s(linkEntity.reference_id) || s(notes.payment_id);
    const currency = (cfg.currency || "USD").trim().toUpperCase();
    const fx = currency === "USD" ? 1 : Number(cfg.fxRate) || 0;
    const paidUsd = fx > 0 && payEntity.amount != null ? Number(payEntity.amount) / 100 / fx : null;
    const paid = ["payment_link.paid", "payment.captured"].includes(s(event.event))
      && await amountMatches(paymentId, paidUsd);
    return { paid, paymentId, eventKey: `razorpay:${headers.get("x-razorpay-event-id") || `${s(payEntity.id) || s(linkEntity.id)}:${s(event.event)}`}`,
      note: s(event.event) };
  }
  if (gateway === "cryptomus") {
    if (!cfg.apiKey) throw new HttpError(400, "Cryptomus payment API key not saved.");
    const { sign, ...rest } = event as Record<string, unknown> & { sign?: string };
    const expected = cryptomusSign(JSON.stringify(rest), cfg.apiKey);
    if (!sign || !safeEqualHex(expected, s(sign))) throw new HttpError(401, "Bad Cryptomus signature.");
    const paymentId = s(event.order_id);
    const paid = ["paid", "paid_over"].includes(s(event.status))
      && await amountMatches(paymentId, event.amount != null ? Number(event.amount) : null);
    return { paid, paymentId, eventKey: `cryptomus:${s(event.uuid)}:${s(event.status)}`, note: s(event.status) };
  }
  if (gateway === "payfast") {
    // PayFast Pakistan callback/IPN: basket_id, err_code, transaction_id,
    // validation_hash = sha256(basket_id|SECURED_KEY|MERCHANT_ID|err_code).
    const basketId = s(form.basket_id || form.BASKET_ID);
    const errCode = s(form.err_code || form.ERR_CODE);
    const validationHash = s(form.validation_hash || form.VALIDATION_HASH).toLowerCase();
    if (!cfg.merchantId || !cfg.securedKey) throw new HttpError(400, "PayFast Pakistan credentials are not configured.");
    const expected = createHash("sha256")
      .update(`${basketId}|${cfg.securedKey}|${cfg.merchantId}|${errCode}`).digest("hex");
    if (!basketId || !validationHash || !safeEqualHex(expected, validationHash))
      throw new HttpError(401, "Bad PayFast Pakistan validation hash.");
    const paid = errCode === "000";
    return { paymentId: basketId, paid, note: paid ? "payfast-paid" : `payfast-${errCode || "failed"}`,
      eventKey: `payfast:${s(form.transaction_id || form.TRANSACTION_ID) || basketId}:${errCode}` };
  }
  if (gateway === "jazzcash") {
    if (!cfg.integritySalt) throw new HttpError(400, "JazzCash integrity salt not saved.");
    const expected = jazzcashHash(form, cfg.integritySalt);
    if (!form.pp_SecureHash || !safeEqualHex(expected, form.pp_SecureHash))
      throw new HttpError(401, "Bad JazzCash signature.");
    let paymentId = form.ppmpf_1 || "";
    if (!paymentId && form.pp_TxnRefNo) {
      const p = await one("SELECT id FROM payments WHERE tenant_id=$1 AND external_id=$2", [tenant.id, form.pp_TxnRefNo]);
      paymentId = s(p?.id);
    }
    const fx = Number(cfg.fxRate) || 0;
    const paidUsd = fx > 0 && form.pp_Amount ? Number(form.pp_Amount) / 100 / fx : null;
    const paid = form.pp_ResponseCode === "000" && await amountMatches(paymentId, paidUsd);
    return { paid, paymentId, eventKey: `jazzcash:${form.pp_TxnRefNo}:${form.pp_ResponseCode}`,
      note: form.pp_ResponseMessage || form.pp_ResponseCode || "" };
  }
  if (gateway === "easypaisa") {
    // Easypaisa returns no signature we can verify server-side; record the
    // return and leave approval to the admin (honest pending state).
    const ref = form.orderRefNum || form.order_ref_num || "";
    const p = ref ? await one("SELECT id FROM payments WHERE tenant_id=$1 AND external_id=$2", [tenant.id, ref]) : null;
    return { paid: false, paymentId: s(p?.id), eventKey: `easypaisa:${ref}:${form.status || form.transactionStatus || "return"}`,
      note: "Easypaisa return received; admin verification required (no signed callback)." };
  }
  if (EXTRA_GATEWAYS.includes(gateway)) return processExtraGatewayEvent(gateway, tenant, method, raw, headers);
  throw new HttpError(404, "Unknown gateway.");
}
async function applyGatewayEvent(tenant: Row, gateway: string, result: { paid: boolean; paymentId: string; eventKey: string; note: string }, raw: string): Promise<boolean> {
  await query("INSERT INTO webhook_events(id,tenant_id,source,event_key,payload,status) VALUES($1,$2,$3,$4,$5,'received') ON CONFLICT(event_key) DO NOTHING",
    [id(), tenant.id, gateway, result.eventKey, raw.slice(0, 4000)]);
  if (!result.paid || !result.paymentId) return false;
  const payment = await one("SELECT * FROM payments WHERE id=$1 AND tenant_id=$2", [result.paymentId, tenant.id]);
  if (!payment || s(payment.gateway) !== gateway) return false;
  await approvePayment(s(tenant.id), result.paymentId); // idempotent: credits exactly once
  await query("UPDATE payments SET verified_at=coalesce(verified_at,now()) WHERE id=$1", [result.paymentId]).catch(() => []);
  await query("UPDATE webhook_events SET status='processed' WHERE event_key=$1", [result.eventKey]);
  return true;
}
/** Headers with host/proto filled from the request URL when a proxy (or a
 *  test harness) omits them — Square signs the full notification URL. */
function headersWithHost(req: NextRequest): Headers {
  const headers = new Headers(req.headers);
  try {
    const url = new URL(req.url);
    if (!headers.get("host")) headers.set("host", url.host);
    if (!headers.get("x-forwarded-proto")) headers.set("x-forwarded-proto", url.protocol.replace(":", ""));
  } catch { /* keep original headers */ }
  return headers;
}
/** GET on a webhook URL: a human (or a gateway health check) opening the
 *  copied URL gets the friendly status page. A gateway that genuinely
 *  returns by GET with signed return parameters is processed as a callback
 *  instead — plain GETs never credit anything. */
async function gatewayWebhookGet(req: NextRequest, rawGateway: string) {
  const gateway = normalizeGatewaySlug(rawGateway);
  const url = new URL(req.url);
  if (GATEWAYS[gateway] && gateway !== "manual" && gateway !== "custom"
      && hasGatewayReturnParams(url))
    return gatewayCallback(req, gateway);
  return gatewayStatusPage(req, "webhook", rawGateway);
}

async function gatewayWebhook(req: NextRequest, rawGateway: string) {
  const gateway = normalizeGatewaySlug(rawGateway);
  const started = Date.now();
  let tenant: Row | null = null; let method: Row | null = null;
  try {
    if (!GATEWAYS[gateway])
      return json({ error: `Unknown payment gateway “${rawGateway}”. Use the exact webhook URL from Admin → Payment Methods (for example /api/webhooks/jazzcash?panel=your-panel&method=YourMethod). No balance was changed.` }, 404);
    if (gateway === "manual" || gateway === "custom")
      return json({ error: "Manual / custom payments have no webhook. The customer submits transaction ID / proof in Add funds and the panel owner approves it in Admin → Transactions. No balance was changed." }, 400);
    const url = new URL(req.url);
    const panelSlug = (url.searchParams.get("panel") || "").trim();
    if (!panelSlug)
      return json({ error: `Panel is missing from this ${GATEWAYS[gateway].label} webhook URL. Copy the exact URL from Admin → Payment Methods (it includes ?panel=your-panel&method=YourMethod). No balance was changed.` }, 400);
    tenant = await tenantBySlug(panelSlug).catch(() => null);
    if (!tenant)
      return json({ error: `Panel “${panelSlug}” was not found for this ${GATEWAYS[gateway].label} webhook. Copy the exact URL from Admin → Payment Methods. No balance was changed.` }, 404);
    method = await gatewayMethodFor(tenant, gateway, url.searchParams.get("method") || "");
    if (!method)
      return json({ error: `No ${GATEWAYS[gateway].label} payment method is saved on panel “${s(tenant.slug)}” yet. Save it in Admin → Payment Methods with your merchant keys first. No balance was changed.` }, 404);
    const raw = await req.text();
    const result = await processGatewayEvent(gateway, tenant, method, raw, headersWithHost(req));
    if (result.paymentId) {
      // A verified event naming an order that does not exist on this panel
      // (or belongs to another gateway) is an invalid order — clear JSON
      // error, never a credit. Events with no order id (health checks,
      // non-payment notifications) keep the received response below.
      const order = await one("SELECT id,gateway FROM payments WHERE id=$1 AND tenant_id=$2",
        [result.paymentId, tenant.id]);
      if (!order || s(order.gateway) !== gateway) {
        await logGatewayEvent(s(tenant.id), gateway, s(method.name), result.paymentId || null, "inbound",
          "webhook.invalid_order", `/api/webhooks/${gateway}`, 400, "failed",
          "Event carried an order id that does not exist on this panel. No balance was changed.",
          Date.now() - started);
        return json({ error: "invalid order id" }, 400);
      }
    }
    const credited = await applyGatewayEvent(tenant, gateway, result, raw);
    await logGatewayEvent(s(tenant.id), gateway, s(method.name), result.paymentId || null, "inbound",
      `webhook.${result.note || "event"}`, `/api/webhooks/${gateway}`, 200,
      credited ? "credited" : result.paid ? "verified" : "received",
      credited ? "Signature verified; balance credited exactly once." : result.note, Date.now() - started);
    // Payeer expects a plain-text "<shopId>|success" acknowledgement.
    if (gateway === "payeer" && result.paid)
      return new NextResponse(`${gatewayConfig(method).merchantId || ""}|success`,
        { headers: { "content-type": "text/plain" } });
    return json({ received: true, credited, note: result.note });
  } catch (e) {
    if (tenant) await logGatewayEvent(s(tenant.id), gateway, s(method?.name), null, "inbound",
      "webhook.rejected", `/api/webhooks/${gateway}`, e instanceof HttpError ? e.status : 500,
      "failed", e instanceof Error ? e.message : "Webhook failed", Date.now() - started);
    return errorJson(e);
  }
}

/** Browser return URL: /api/gateway/callback/<gateway>?panel=slug&method=name
 *  A plain GET (owner opening the copied URL) shows the friendly status
 *  page. A real gateway return carries return parameters: Razorpay and
 *  Cryptomus GET signatures are verified, bKash executes, and
 *  Flutterwave/Paystack/Cashfree/Midtrans/UPI returns are re-queried with
 *  the owner's credentials before credit. Form gateways POST here (or to
 *  the webhook URL — both work). Always lands the customer back on the
 *  panel after a real return. */
async function gatewayCallback(req: NextRequest, rawGateway: string) {
  const gateway = normalizeGatewaySlug(rawGateway);
  const url = new URL(req.url);
  const slug = (url.searchParams.get("panel") || "").trim();
  const back = (state: string) => NextResponse.redirect(
    `${originFromReq(req)}/panel/${encodeURIComponent(slug)}?payment=${state}`, 303);
  // Plain browser open of the copied callback URL -> status page, never a
  // raw 404 and never a confusing redirect to payment=pending/cancelled.
  if (req.method === "GET" && !hasGatewayReturnParams(url))
    return gatewayStatusPage(req, "callback", rawGateway);
  try {
    if (!GATEWAYS[gateway] || gateway === "manual" || gateway === "custom")
      return gatewayStatusPage(req, "callback", rawGateway);
    const tenant = slug ? await tenantBySlug(slug).catch(() => null) : null;
    if (!tenant) return gatewayStatusPage(req, "callback", rawGateway);
    const method = await gatewayMethodFor(tenant, gateway, url.searchParams.get("method") || "");
    if (!method) return back("unknown-method");
    if (req.method === "GET") {
      const cfg = gatewayConfig(method);
      const finish = async (result: { paid: boolean; paymentId: string; eventKey: string; note: string },
          rawForLog: string) => {
        const credited = await applyGatewayEvent(tenant, gateway, result, rawForLog);
        await logGatewayEvent(s(tenant.id), gateway, s(method.name), result.paymentId || null,
          "inbound", `callback.${result.note || "return"}`, `/api/gateway/callback/${gateway}`, 200,
          credited ? "credited" : result.paid ? "verified" : "received", result.note);
        return back(credited ? "success" : "pending");
      };
      if (gateway === "razorpay") {
        const linkId = url.searchParams.get("razorpay_payment_link_id") || "";
        const referenceId = url.searchParams.get("razorpay_payment_link_reference_id") || "";
        const status = url.searchParams.get("razorpay_payment_link_status") || "";
        const paymentRef = url.searchParams.get("razorpay_payment_id") || "";
        const signature = url.searchParams.get("razorpay_signature") || "";
        if (cfg.secretKey && linkId && referenceId && signature) {
          const expected = createHmac("sha256", cfg.secretKey)
            .update(`${linkId}|${referenceId}|${status}|${paymentRef}`).digest("hex");
          if (!safeEqualHex(expected, signature)) return back("verification-failed");
          if (status === "paid")
            return finish({ paid: true, paymentId: referenceId,
              eventKey: `razorpay-callback:${paymentRef}`, note: status }, url.search.slice(1));
        }
        return back(status === "paid" ? "pending" : "cancelled");
      }
      if (gateway === "bkash") {
        // bKash redirects here with paymentID + status; on success the
        // payment must be executed server-side before it counts as paid.
        const bkashPaymentId = url.searchParams.get("paymentID") || "";
        const status = url.searchParams.get("status") || "";
        if (status !== "success" || !bkashPaymentId)
          return back(status === "cancel" || status === "failure" ? "cancelled" : "pending");
        const result = await processExtraGatewayEvent(gateway, tenant, method,
          JSON.stringify({ __execute: true, bkashPaymentId }),
          new Headers({ "content-type": "application/json" }));
        return finish(result, url.search.slice(1));
      }
      if (gateway === "cryptomus") {
        // Cryptomus is created with callback_method:"get": the signed
        // callback arrives as query parameters. Rebuild the signed object
        // in received order and verify exactly like the POST webhook.
        const params: Record<string, string> = {};
        url.searchParams.forEach((v, k) => { if (k !== "panel" && k !== "method") params[k] = v; });
        const result = await processGatewayEvent(gateway, tenant, method,
          JSON.stringify(params), new Headers({ "content-type": "application/json" }));
        return finish(result, url.search.slice(1));
      }
      if (gateway === "upi_gateway" || gateway === "flutterwave" || gateway === "paystack"
          || gateway === "cashfree" || gateway === "midtrans") {
        // Redirect is only a hint: re-query the gateway with the owner's
        // credentials and bind the result to our payment id before credit.
        const statusParam = (url.searchParams.get("status") || "").toLowerCase();
        if (["cancelled", "canceled", "failed", "failure"].includes(statusParam)
            && gateway !== "midtrans")
          return back("cancelled");
        const hint = gateway === "upi_gateway"
          ? JSON.stringify({ client_txn_id: url.searchParams.get("client_txn_id") || "" })
          : gateway === "flutterwave"
            ? JSON.stringify({ __verify: true,
                transactionId: url.searchParams.get("transaction_id") || "",
                paymentId: url.searchParams.get("tx_ref") || "" })
          : gateway === "paystack"
            ? JSON.stringify({ __verify: true,
                paymentId: url.searchParams.get("reference") || url.searchParams.get("trxref") || "" })
          : gateway === "cashfree"
            ? JSON.stringify({ __verify: true, paymentId: url.searchParams.get("order_id") || "" })
            : JSON.stringify({ __verify: true, paymentId: url.searchParams.get("order_id") || "" });
        const result = await processExtraGatewayEvent(gateway, tenant, method, hint,
          new Headers({ "content-type": "application/json" }));
        return finish(result, url.search.slice(1));
      }
      if (["jazzcash", "payfast", "easypaisa", "paytm", "skrill", "perfectmoney", "payeer"]
          .includes(gateway)) {
        // Signed form fields arriving by GET (some dashboards/returns do
        // this): verify exactly like the POST form, never trust the URL.
        const params = new URLSearchParams();
        url.searchParams.forEach((v, k) => { if (k !== "panel" && k !== "method") params.set(k, v); });
        const result = await processGatewayEvent(gateway, tenant, method, params.toString(),
          new Headers({ "content-type": "application/x-www-form-urlencoded" }));
        return finish(result, params.toString());
      }
      // Other gateways confirm server-to-server; the return just lands here.
      return back("pending");
    }
    const raw = await req.text();
    const result = await processGatewayEvent(gateway, tenant, method, raw, headersWithHost(req));
    const credited = await applyGatewayEvent(tenant, gateway, result, raw);
    await logGatewayEvent(s(tenant.id), gateway, s(method.name), result.paymentId || null, "inbound",
      `callback.${result.note || "return"}`, `/api/gateway/callback/${gateway}`, 200,
      credited ? "credited" : result.paid ? "verified" : "received", result.note);
    // A gateway server POSTing JSON here gets JSON back (any gateway);
    // browser form returns still redirect the customer to the panel.
    if ((req.headers.get("content-type") || "").includes("json"))
      return json({ received: true, credited, note: result.note });
    return back(credited ? "success" : "pending");
  } catch (e) {
    const cbTenant = slug ? await tenantBySlug(slug).catch(() => null) : null;
    if (cbTenant) await logGatewayEvent(s(cbTenant.id), gateway, url.searchParams.get("method") || "", null,
      "inbound", "callback.rejected", `/api/gateway/callback/${gateway}`,
      e instanceof HttpError ? e.status : 500, "failed",
      e instanceof Error ? e.message : "Callback failed");
    if (e instanceof HttpError && slug) return back("verification-failed");
    return errorJson(e);
  }
}

// ---- Tenant Admin API (separate key, read + order control) ----
async function adminApi(req: NextRequest, b: Record<string, unknown>) {
  try {
    const url = new URL(req.url);
    let tenant = await tenantByHost(req.headers.get("host") || "");
    const slugParam = url.searchParams.get("panel") || s(b.panel);
    if (!tenant && slugParam) tenant = await one("SELECT * FROM tenants WHERE slug=$1", [slugParam.toLowerCase()]);
    if (!tenant) return json({ error: "Panel not found. Use your panel domain or ?panel=your-slug." }, 404);
    const key = req.headers.get("x-admin-api-key") || s(b.key);
    if (!key || !tenant.admin_api_key_hash || sha256(key) !== s(tenant.admin_api_key_hash))
      return json({ error: "Invalid admin API key." }, 401);
    await query("INSERT INTO api_logs(id,tenant_id,action,detail) VALUES($1,$2,$3,'admin-api')", [id(), tenant.id, s(b.action)]).catch(() => {});
    const tid = s(tenant.id);
    switch (s(b.action)) {
      case "stats": {
        const stats = await one(`SELECT (SELECT count(*)::int FROM users WHERE tenant_id=$1) AS users,
          (SELECT count(*)::int FROM orders WHERE tenant_id=$1) AS orders,
          (SELECT coalesce(sum(charge),0) FROM orders WHERE tenant_id=$1 AND status='completed') AS gmv_completed,
          (SELECT coalesce(sum(commission_amount),0) FROM orders WHERE tenant_id=$1) AS commission`, [tid]);
        return json({ panel: s(tenant.slug), address: publicTenant(tenant).address, stats, wallet: await platformWalletState(tenant) });
      }
      case "wallet": return json({ wallet: await platformWalletState(tenant),
        transactions: strip(await query("SELECT * FROM platform_transactions WHERE tenant_id=$1 ORDER BY created_at DESC LIMIT 100", [tid])) });
      case "orders": return json({ orders: strip(await query(
        "SELECT o.*,u.email AS customer_email FROM orders o JOIN users u ON u.id=o.user_id WHERE o.tenant_id=$1 ORDER BY o.created_at DESC LIMIT 200", [tid])) });
      case "users": return json({ users: strip(await query(
        `SELECT u.id,u.email,u.name,u.status,u.discount_pct,w.balance FROM users u LEFT JOIN wallets w ON w.user_id=u.id
         WHERE u.tenant_id=$1 ORDER BY u.created_at DESC LIMIT 500`, [tid])) });
      case "services": return json({ services: strip(await query("SELECT * FROM services WHERE tenant_id=$1 ORDER BY name LIMIT 1000", [tid])) });
      case "order-complete": return json({ order: await completeOrder(tid, s(b.order)) });
      case "order-cancel": return json({ order: await refundOrder(tid, s(b.order), "full", undefined, s(b.reason)) });
      default: return json({ error: "Unknown action. Use stats, wallet, orders, users, services, order-complete or order-cancel." }, 400);
    }
  } catch (e) { return errorJson(e); }
}

// ---- Tenant SMTP email (tenant's own server, encrypted config) ----
async function sendTenantEmail(tenant: Row, to: string, subject: string, bodyText: string): Promise<void> {
  if (!tenant.smtp_enc) throw new HttpError(400, "SMTP is not saved. Admin: Integrations → SMTP host/user/password/from.");
  let cfg: Record<string, string> = {};
  try { cfg = JSON.parse(decryptSecret(s(tenant.smtp_enc))) as Record<string, string>; } catch { cfg = {}; }
  const host = cfg.smtpHost; const port = Number(cfg.smtpPort || 587);
  const from = cfg.smtpFrom || cfg.smtpUser;
  if (!host || !cfg.smtpUser || !cfg.smtpPass || !from) throw new HttpError(400, "SMTP host, user, password and from address are required.");
  const net = await import("node:net");
  const tls = await import("node:tls");
  let socket: import("node:net").Socket = cfg.smtpSecure === "true" || port === 465
    ? tls.connect({ host, port, servername: host })
    : net.connect({ host, port });
  socket.setTimeout(15000);
  let buffer = "";
  const waiters: ((line: string) => void)[] = [];
  const lines: string[] = [];
  const onData = (chunk: Buffer) => {
    buffer += chunk.toString("utf8");
    let idx: number;
    while ((idx = buffer.indexOf("\r\n")) >= 0) {
      const line = buffer.slice(0, idx); buffer = buffer.slice(idx + 2);
      if (waiters.length) waiters.shift()!(line); else lines.push(line);
    }
  };
  socket.on("data", onData);
  const readLine = () => new Promise<string>((resolve, reject) => {
    if (lines.length) return resolve(lines.shift()!);
    const timer = setTimeout(() => reject(new Error("SMTP timeout")), 15000);
    waiters.push((line) => { clearTimeout(timer); resolve(line); });
  });
  const readReply = async (): Promise<string> => {
    let line = await readLine();
    const code = line.slice(0, 3);
    while (line[3] === "-") line = await readLine();
    if (!/^[23]/.test(code)) throw new HttpError(502, `SMTP error: ${line}`);
    return line;
  };
  const send = async (cmd: string) => { socket.write(cmd + "\r\n"); return readReply(); };
  try {
    await new Promise<void>((resolve, reject) => {
      socket.once("connect", resolve); socket.once("secureConnect", resolve);
      socket.once("error", reject);
    });
    await readReply();
    await send(`EHLO panelforge.local`);
    if (!(cfg.smtpSecure === "true" || port === 465)) {
      // Upgrade to TLS when the server offers STARTTLS (587 submission).
      try {
        socket.write("STARTTLS\r\n");
        const reply = await readReply();
        if (reply.startsWith("220")) {
          const plain = socket;
          plain.removeListener("data", onData);
          socket = tls.connect({ socket: plain, servername: host });
          socket.setTimeout(15000);
          buffer = ""; lines.length = 0;
          socket.on("data", onData);
          await new Promise<void>((resolve, reject) => {
            socket.once("secureConnect", resolve); socket.once("error", reject);
          });
          await send(`EHLO panelforge.local`);
        }
      } catch { /* plain SMTP servers may not offer STARTTLS; continue */ }
    }
    await send("AUTH LOGIN");
    await send(Buffer.from(cfg.smtpUser).toString("base64"));
    await send(Buffer.from(cfg.smtpPass).toString("base64"));
    await send(`MAIL FROM:<${from}>`);
    await send(`RCPT TO:<${to}>`);
    await send("DATA");
    const safeBody = bodyText.replace(/\r?\n\./g, "\n..");
    socket.write([
      `From: ${s(tenant.name)} <${from}>`, `To: <${to}>`,
      `Subject: ${subject.replace(/[\r\n]/g, " ")}`,
      "Content-Type: text/plain; charset=utf-8", "", safeBody, ".", "",
    ].join("\r\n"));
    await readReply();
    socket.write("QUIT\r\n");
  } finally {
    socket.end();
  }
}
