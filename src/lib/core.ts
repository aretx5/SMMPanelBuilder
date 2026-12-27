import { query, one, tx, type Row, type QueryFn } from "./db";
import { id, token, sha256, hashPassword, verifyPassword, encryptSecret, decryptSecret, verifyTotp } from "./crypto";
import { createHmac, createHash, timingSafeEqual } from "node:crypto";
import { toMicro, fromMicro, chargeFor } from "./money";
import { RESERVED, themeBySlug } from "./themes";
import { parseTenantHost, panelAddress } from "./host";

export class HttpError extends Error { constructor(public status: number, message: string) { super(message); } }
export const s = (v: unknown) => (v == null ? "" : String(v));
export const cleanEmail = (e: unknown) => s(e).trim().toLowerCase();

// ---- v11 premium / pricing (platform wallet charges, USD) ----
export const FREE_SERVICE_LIMIT = 1000;
/** One email = 5 panels on Free; Premium (any panel) = unlimited panels. */
export const FREE_PANEL_LIMIT = 5;
export const PREMIUM_PANEL_LIMIT = 9999; // stored/displayed as "Unlimited"
export const PREMIUM_PRICE_USD = 0.99; // one-time, lifetime (never renews)
export const ANNOUNCE_PRICES = { notification: 0.19, banner: 0.49, both: 0.68 } as const;
export type AnnounceKind = keyof typeof ANNOUNCE_PRICES;
/** Premium is LIFETIME: plan_id 'premium', the premium_lifetime flag, or
 *  any legacy premium_until (bought under the old 30-day model) all mean
 *  premium forever — there is no expiry and no renewal. Watermark removal,
 *  the service limit and IP blacklist derive from this. Own logo/logo
 *  text/favicon/share image are free for every panel — the watermark is
 *  the only premium branding gate. */
export function isPremium(tenant: Row | null | undefined): boolean {
  if (!tenant) return false;
  if (s(tenant.plan_id) === "premium") return true;
  if (tenant.premium_lifetime === true || tenant.premium_lifetime === 1 || tenant.premium_lifetime === "true") return true;
  return Boolean(tenant.premium_until);
}
export function parseIpBlacklist(raw: unknown): string[] {
  let list: unknown = raw;
  if (typeof raw === "string") { try { list = JSON.parse(raw || "[]"); } catch { list = raw.split(/[,\n]/); } }
  if (!Array.isArray(list)) return [];
  return [...new Set(list.map((x) => s(x).trim()).filter(Boolean))].slice(0, 500);
}
function ipv4ToInt(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let n = 0;
  for (const p of parts) { const v = Number(p); if (!Number.isInteger(v) || v < 0 || v > 255) return null; n = n * 256 + v; }
  return n;
}
/** Blacklist entries: 2-letter country code (PK), exact IP, IPv4 CIDR
 *  (203.0.113.0/24), or trailing-* prefix (203.0.113.*). */
export function isBlacklisted(list: string[], country: string, ip: string): boolean {
  const cc = country.trim().toUpperCase(); const addr = ip.trim().toLowerCase();
  for (const raw of list) {
    const entry = raw.trim();
    if (/^[A-Za-z]{2}$/.test(entry)) { if (cc && entry.toUpperCase() === cc) return true; continue; }
    const e = entry.toLowerCase();
    if (addr && e === addr) return true;
    if (addr && e.endsWith("*") && addr.startsWith(e.slice(0, -1))) return true;
    if (addr && e.includes("/")) {
      const [base, bitsRaw] = e.split("/"); const bits = Number(bitsRaw);
      const a = ipv4ToInt(addr); const b = ipv4ToInt(base);
      if (a != null && b != null && Number.isInteger(bits) && bits >= 0 && bits <= 32) {
        const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
        if (((a >>> 0) & mask) === ((b >>> 0) & mask)) return true;
      }
    }
  }
  return false;
}
export function assertNotBlacklisted(tenant: Row, country: string, ip: string): void {
  if (!isPremium(tenant)) return; // feature is premium-only; stale lists never lock a free panel
  if (isBlacklisted(parseIpBlacklist(tenant.ip_blacklist_json), country, ip))
    throw new HttpError(403, "This panel is not available in your region.");
}
/** Free panels hold at most FREE_SERVICE_LIMIT services (all rows). Throws a
 *  clear upgrade error; premium is unlimited. */
export async function assertServiceCapacity(tenant: Row, adding: number, q: QueryFn = query): Promise<void> {
  if (adding <= 0 || isPremium(tenant)) return;
  const row = (await q("SELECT count(*)::int AS c FROM services WHERE tenant_id=$1", [tenant.id]))[0];
  const current = Number(row?.c ?? 0);
  if (current + adding > FREE_SERVICE_LIMIT)
    throw new HttpError(403, `Free panels can have up to ${FREE_SERVICE_LIMIT} services (you have ${current}). Upgrade to Premium ($${PREMIUM_PRICE_USD} lifetime) for unlimited services, or delete some services first.`);
}

// ---- Service settings + custom registration fields (v5) ----
// Canonical service_settings shape (aliases accepted on save, normalised here):
// { dripFeedEnabled, multipleOrderEnabled, apiEnabled, showApiPage,
//   packagesEnabled, packageQuantities:number[], defaultQuantity:number,
//   showPricePer1000:boolean, priceDisplay:'per1000'|'per100'|'per10000',
//   showPopularBadge:boolean, popularServiceIds:string[],
//   cancelFailedAuto:boolean, avgTimeEnabled:boolean, fastOrderEnabled:boolean,
//   discountEnabled:boolean, discountTiers:{spent:number,pct:number}[],
//   affiliateEnabled:boolean, top10Enabled:boolean, displayCurrencies:string[] }
// Unknown JSON-safe keys are preserved (size-capped) so admin UI additions
// never silently lose data.
export type DiscountTier = { spent: number; pct: number };
export type ServiceSettings = Record<string, unknown> & {
  dripFeedEnabled: boolean; multipleOrderEnabled: boolean; apiEnabled: boolean;
  showApiPage: boolean; packagesEnabled: boolean; packageQuantities: number[];
  defaultQuantity: number; showPricePer1000: boolean;
  priceDisplay: "per1000" | "per100" | "per10000";
  showPopularBadge: boolean; popularServiceIds: string[];
  cancelFailedAuto: boolean; avgTimeEnabled: boolean; fastOrderEnabled: boolean;
  discountEnabled: boolean; discountTiers: DiscountTier[];
  affiliateEnabled: boolean; top10Enabled: boolean; displayCurrencies: string[];
  top10Sort: "payments" | "spent" | "orders"; top10PrizesEnabled: boolean; top10Prizes: number[];
  affiliateWithdrawEnabled: boolean; affiliateMinWithdrawal: number;
  affiliatePayoutSystems: string[]; affiliatePromoMaterials: { title: string; body: string }[];
};
export const DEFAULT_DISPLAY_CURRENCIES = ["USD", "PKR", "CAD", "EUR", "BDT", "INR"];
export const DEFAULT_SERVICE_SETTINGS: ServiceSettings = {
  dripFeedEnabled: true, multipleOrderEnabled: true, apiEnabled: true,
  showApiPage: true, packagesEnabled: true, packageQuantities: [100, 500, 1000, 2500, 5000],
  defaultQuantity: 100, showPricePer1000: true, priceDisplay: "per1000",
  showPopularBadge: true, popularServiceIds: [],
  cancelFailedAuto: false, avgTimeEnabled: true, fastOrderEnabled: true,
  discountEnabled: false, discountTiers: [],
  affiliateEnabled: true, top10Enabled: false,
  top10Sort: "payments", top10PrizesEnabled: false, top10Prizes: [0, 0, 0, 0, 0],
  affiliateWithdrawEnabled: true, affiliateMinWithdrawal: 5,
  affiliatePayoutSystems: ["Panel balance", "Bank transfer", "PayPal", "Crypto (USDT)"],
  affiliatePromoMaterials: [],
  displayCurrencies: [...DEFAULT_DISPLAY_CURRENCIES],
};
const asRecord = (v: unknown): Record<string, unknown> | null => {
  if (typeof v === "string") { try { v = JSON.parse(v); } catch { return null; } }
  return v && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : null;
};
const pickBool = (o: Record<string, unknown>, keys: string[]): boolean | undefined => {
  for (const k of keys) if (o[k] !== undefined) return o[k] === true || o[k] === "true" || o[k] === 1 || o[k] === "1";
  return undefined;
};
const pickNum = (o: Record<string, unknown>, keys: string[]): number | undefined => {
  for (const k of keys) if (o[k] !== undefined && Number.isFinite(Number(o[k]))) return Number(o[k]);
  return undefined;
};
const pickList = (o: Record<string, unknown>, keys: string[]): unknown[] | undefined => {
  for (const k of keys) {
    if (Array.isArray(o[k])) return o[k] as unknown[];
    if (typeof o[k] === "string" && (o[k] as string).trim()) return (o[k] as string).split(/[,\n]/);
  }
  return undefined;
};
export function normalizeServiceSettings(input: unknown): ServiceSettings {
  const o = asRecord(input);
  if (!o) throw new HttpError(400, "Service settings must be an object.");
  if (JSON.stringify(o).length > 20000) throw new HttpError(400, "Service settings are too large.");
  const out: Record<string, unknown> = { ...o };
  const drip = pickBool(o, ["dripFeedEnabled", "drip_feed_enabled", "dripEnabled", "drip_enabled", "showDripFeed", "dripFeed"]);
  const multi = pickBool(o, ["multipleOrderEnabled", "multiple_order_enabled", "massOrderEnabled", "mass_order_enabled", "multipleOrdersEnabled", "showMultipleOrder", "multipleOrder", "massOrder", "multipleOrderPage", "multiple_order_page"]);
  const api = pickBool(o, ["apiEnabled", "api_enabled", "showApiPage", "show_api_page", "apiPageEnabled", "customerApiEnabled"]);
  const pkgs = pickBool(o, ["packagesEnabled", "packages_enabled", "showPackages", "packageQuantitiesEnabled", "formPackagesAuto", "form_packages_auto"]);
  const showPer1000 = pickBool(o, ["showPricePer1000", "show_price_per_1000", "pricePer1000", "showPer1000"]);
  const popular = pickBool(o, ["showPopularBadge", "show_popular_badge", "popularMarkEnabled", "markPopular", "showPopular", "showPopularMark", "show_popular_mark"]);
  let priceDisplay = s(o.priceDisplay ?? o.price_display).trim().toLowerCase().replace(/[\s_-]/g, "");
  if (priceDisplay === "1000" || priceDisplay === "per1000") priceDisplay = "per1000";
  else if (priceDisplay === "100" || priceDisplay === "per100") priceDisplay = "per100";
  else if (priceDisplay === "10000" || priceDisplay === "per10000") priceDisplay = "per10000";
  else if (priceDisplay) throw new HttpError(400, "priceDisplay must be per1000, per100 or per10000.");
  else priceDisplay = showPer1000 === false ? "per100" : "per1000";
  const quantities = pickList(o, ["packageQuantities", "package_quantities", "packages", "quantities", "packageSizes"]);
  const packageQuantities = quantities === undefined ? [...DEFAULT_SERVICE_SETTINGS.packageQuantities]
    : [...new Set(quantities.map((x) => Math.floor(Number(x))).filter((x) => Number.isFinite(x) && x > 0 && x <= 100000000))].slice(0, 20);
  const defaultQuantityRaw = pickNum(o, ["defaultQuantity", "default_quantity", "defaultPackageQuantity", "defaultQty"]);
  const defaultQuantity = defaultQuantityRaw === undefined ? DEFAULT_SERVICE_SETTINGS.defaultQuantity
    : Math.min(100000000, Math.max(1, Math.floor(defaultQuantityRaw)));
  const popularIds = pickList(o, ["popularServiceIds", "popular_service_ids", "popularServices", "popularIds"]);
  const popularServiceIds = popularIds === undefined ? []
    : [...new Set(popularIds.map((x) => s(x).trim()).filter(Boolean))].slice(0, 200);
  const cancelFailedAuto = pickBool(o, ["cancelFailedAuto", "cancel_failed_auto", "autoCancelFailed", "auto_cancel_failed", "cancelFailedOrdersAuto"]);
  const avgTimeEnabled = pickBool(o, ["avgTimeEnabled", "avg_time_enabled", "showAvgTime", "show_avg_time", "averageTimeEnabled"]);
  const fastOrderEnabled = pickBool(o, ["fastOrderEnabled", "fast_order_enabled", "showFastOrder", "fastOrder"]);
  const discountEnabled = pickBool(o, ["discountEnabled", "discount_enabled", "discountsEnabled", "showDiscount"]);
  const affiliateEnabled = pickBool(o, ["affiliateEnabled", "affiliate_enabled", "showAffiliate", "affiliatesEnabled"]);
  const affiliateWithdrawEnabled = pickBool(o, ["affiliateWithdrawEnabled", "affiliate_withdraw_enabled", "affiliateWithdrawing"]);
  const affiliateMinWithdrawalRaw = pickNum(o, ["affiliateMinWithdrawal", "affiliate_min_withdrawal", "minWithdrawal"]);
  const payoutList = pickList(o, ["affiliatePayoutSystems", "affiliate_payout_systems", "payoutSystems"]);
  const affiliatePayoutSystems = payoutList === undefined
    ? [...DEFAULT_SERVICE_SETTINGS.affiliatePayoutSystems]
    : [...new Set(payoutList.map((x) => s(x).trim().slice(0, 60)).filter(Boolean))].slice(0, 12);
  let promoRaw: unknown = o.affiliatePromoMaterials ?? o.affiliate_promo_materials ?? o.promoMaterials;
  if (typeof promoRaw === "string" && promoRaw.trim()) { try { promoRaw = JSON.parse(promoRaw); } catch { promoRaw = []; } }
  const affiliatePromoMaterials = (Array.isArray(promoRaw) ? promoRaw : [])
    .map((m) => { const r = asRecord(m); return r ? { title: s(r.title).trim().slice(0, 80),
      body: s(r.body).trim().slice(0, 2000) } : null; })
    .filter((m): m is { title: string; body: string } => Boolean(m && (m.title || m.body))).slice(0, 10);
  const top10Enabled = pickBool(o, ["top10Enabled", "top10_enabled", "top_10_enabled", "showTop10", "show_top_10", "topUsersEnabled"]);
  const top10SortRaw = s(o.top10Sort ?? o.top10_sort ?? o.topUsersSort).trim().toLowerCase();
  const top10Sort = (["payments", "spent", "orders"].includes(top10SortRaw) ? top10SortRaw : "payments") as ServiceSettings["top10Sort"];
  const top10PrizesEnabled = pickBool(o, ["top10PrizesEnabled", "top10_prizes_enabled", "top10PrizesOn"]);
  const prizesRaw = pickList(o, ["top10Prizes", "top10_prizes", "topUsersPrizes"]) ?? [];
  const top10Prizes = [0, 1, 2, 3, 4].map((i) =>
    Math.min(1000000, Math.max(0, Math.round(Number(prizesRaw[i]) * 100) / 100 || 0)));
  // Discount tiers: [{spent,pct}] (aliases threshold/min_spent, percent/discount_pct).
  let rawTiers: unknown = o.discountTiers ?? o.discount_tiers ?? o.discount_tier_list;
  if (typeof rawTiers === "string" && rawTiers.trim()) {
    try { rawTiers = JSON.parse(rawTiers); } catch { throw new HttpError(400, "discountTiers must be an array of {spent, pct}."); }
  }
  if (rawTiers !== undefined && !Array.isArray(rawTiers)) throw new HttpError(400, "discountTiers must be an array of {spent, pct}.");
  const tierBySpent = new Map<number, number>();
  for (const raw of (rawTiers as unknown[] | undefined) ?? []) {
    const t = asRecord(raw);
    if (!t) continue;
    const spent = Number(t.spent ?? t.threshold ?? t.minSpent ?? t.min_spent ?? t.amount);
    const pct = Number(t.pct ?? t.percent ?? t.discountPct ?? t.discount_pct ?? t.discount);
    if (!Number.isFinite(spent) || spent < 0 || !Number.isFinite(pct)) continue;
    const key = Math.round(spent * 1e6) / 1e6;
    tierBySpent.set(key, Math.max(tierBySpent.get(key) ?? 0, Math.min(90, Math.max(0, pct))));
  }
  const discountTiers: DiscountTier[] = [...tierBySpent.entries()]
    .map(([spent, pct]) => ({ spent, pct }))
    .sort((a, b) => a.spent - b.spent)
    .slice(0, 10);
  const currencyList = pickList(o, ["displayCurrencies", "display_currencies", "currencies", "currencyList"]);
  const displayCurrencies = currencyList === undefined ? [...DEFAULT_DISPLAY_CURRENCIES]
    : ["USD", ...new Set(currencyList.map((x) => s(x).trim().toUpperCase())
        .filter((x) => /^[A-Z]{3}$/.test(x) && x !== "USD"))].slice(0, 20);
  Object.assign(out, {
    dripFeedEnabled: drip ?? true, multipleOrderEnabled: multi ?? true,
    apiEnabled: api ?? true, showApiPage: api ?? true,
    packagesEnabled: pkgs ?? true, packageQuantities, defaultQuantity,
    showPricePer1000: priceDisplay === "per1000", priceDisplay,
    showPopularBadge: popular ?? true, popularServiceIds,
    cancelFailedAuto: cancelFailedAuto ?? false,
    avgTimeEnabled: avgTimeEnabled ?? true,
    fastOrderEnabled: fastOrderEnabled ?? true,
    discountEnabled: discountEnabled ?? false,
    discountTiers,
    affiliateEnabled: affiliateEnabled ?? true,
    affiliateWithdrawEnabled: affiliateWithdrawEnabled ?? true,
    affiliateMinWithdrawal: Math.min(100000, Math.max(0,
      Math.round((affiliateMinWithdrawalRaw ?? 5) * 100) / 100)),
    affiliatePayoutSystems: affiliatePayoutSystems.length ? affiliatePayoutSystems : ["Panel balance"],
    affiliatePromoMaterials,
    top10Enabled: top10Enabled ?? false, top10Sort,
    top10PrizesEnabled: top10PrizesEnabled ?? false, top10Prizes,
    displayCurrencies,
  });
  return out as ServiceSettings;
}
export function parseServiceSettings(raw: unknown): ServiceSettings {
  try { return normalizeServiceSettings(asRecord(raw) ?? {}); }
  catch { return { ...DEFAULT_SERVICE_SETTINGS, packageQuantities: [...DEFAULT_SERVICE_SETTINGS.packageQuantities],
    discountTiers: [], top10Prizes: [0, 0, 0, 0, 0], affiliatePayoutSystems: [...DEFAULT_SERVICE_SETTINGS.affiliatePayoutSystems],
    affiliatePromoMaterials: [], displayCurrencies: [...DEFAULT_DISPLAY_CURRENCIES] }; }
}

/** Tier discount % for a buyer who has spent `spent` so far. 0 when the
 *  tenant's discount feature is off or no tier threshold is reached. */
export function discountTierPct(
  settings: Pick<ServiceSettings, "discountEnabled" | "discountTiers"> | null | undefined,
  spent: number,
): number {
  if (!settings?.discountEnabled || !Number.isFinite(spent)) return 0;
  let pct = 0;
  for (const tier of settings.discountTiers ?? []) {
    if (tier.spent <= spent) pct = Math.max(pct, Math.min(90, Math.max(0, Number(tier.pct) || 0)));
  }
  return pct;
}
/** Effective discount: the better of the per-user discount_pct (always on,
 *  pre-existing feature) and the spent-tier pct (only when discountEnabled). */
export function effectiveDiscountPct(
  settings: Pick<ServiceSettings, "discountEnabled" | "discountTiers"> | null | undefined,
  userDiscountPct: number,
  spent: number,
  statusPct = 0,
): number {
  const userPct = Math.min(90, Math.max(0, Number(userDiscountPct) || 0));
  const stPct = Math.min(90, Math.max(0, Number(statusPct) || 0));
  return Math.min(90, Math.max(userPct, discountTierPct(settings, spent), stPct));
}
// ---- Status discount system (SocPanel-style) ----
// Admin statuses: name, icon, expenses (lifetime total spent) from-to range,
// discount %. A customer's status is automatic from total spent; its discount
// applies on orders (best of user %, spent tier, status % — never worse).
export type CustomerStatus = { id: string; name: string; icon_url: string;
  expenses_from: number; expenses_to: number | null; discount_pct: number };
export function statusForSpent(statuses: CustomerStatus[], spent: number): CustomerStatus | null {
  const sorted = [...statuses].sort((a, b) => a.expenses_from - b.expenses_from);
  let current: CustomerStatus | null = null;
  for (const st of sorted)
    if (spent >= st.expenses_from && (st.expenses_to === null || spent <= st.expenses_to)) current = st;
  return current;
}
export function normalizeCustomerStatus(input: Record<string, unknown>) {
  const name = s(input.name).trim().slice(0, 60);
  if (!name) throw new HttpError(400, "Status name is required.");
  const from = Number(input.expensesFrom ?? input.expenses_from);
  if (!Number.isFinite(from) || from < 0) throw new HttpError(400, "Expenses from must be 0 or more.");
  const toRaw = input.expensesTo ?? input.expenses_to;
  const to = toRaw === undefined || toRaw === null || s(toRaw).trim() === "" ? null : Number(toRaw);
  if (to !== null && (!Number.isFinite(to) || to < from))
    throw new HttpError(400, "Expenses to must be blank (no limit) or at least the from amount.");
  const pct = Number(input.discountPct ?? input.discount_pct ?? 0);
  if (!Number.isFinite(pct) || pct < 0 || pct > 90)
    throw new HttpError(400, "Discount % must be between 0 and 90.");
  return { name, iconUrl: s(input.iconUrl ?? input.icon_url).trim().slice(0, 500),
    expensesFrom: Math.round(from * 100) / 100,
    expensesTo: to === null ? null : Math.round(to * 100) / 100,
    discountPct: Math.round(pct * 100) / 100 };
}
export async function customerStatusesFor(tenantId: string): Promise<CustomerStatus[]> {
  const rows = await query(`SELECT id,name,icon_url,expenses_from,expenses_to,discount_pct
    FROM customer_statuses WHERE tenant_id=$1 ORDER BY expenses_from, sort, created_at`, [tenantId]).catch(() => []);
  return rows.map((r) => ({ id: s(r.id), name: s(r.name), icon_url: s(r.icon_url),
    expenses_from: Number(r.expenses_from ?? 0),
    expenses_to: r.expenses_to === null || r.expenses_to === undefined ? null : Number(r.expenses_to),
    discount_pct: Number(r.discount_pct ?? 0) }));
}
export type EffectiveRate = {
  ratePer1000: string; listCharge: string; charge: string;
  discountPct: number; tierPct: number; statusPct: number; customPrice: boolean;
};
/** Pure pricing helper shared by placeOrder (and therefore drip runs, which
 *  place real orders). A per-user custom price replaces the list rate; for
 *  kind='custom' services the rate is a fixed price, not per-1000;
 * kind='auto' (auto-delivery) the rate is a fixed price per item. */
export function effectiveRate(opts: {
  listRate: string | number; customRate?: string | number | null;
  kind?: string; quantity: number; userDiscountPct?: number;
  settings?: Pick<ServiceSettings, "discountEnabled" | "discountTiers"> | null;
  spent?: number; statusPct?: number;
}): EffectiveRate {
  const customPrice = opts.customRate != null && s(opts.customRate).trim() !== ""
    && Number.isFinite(Number(opts.customRate)) && Number(opts.customRate) > 0;
  const ratePer1000 = customPrice ? s(opts.customRate) : s(opts.listRate);
  const qty = Math.floor(opts.quantity);
  const listCharge = opts.kind === "custom"
    ? fromMicro(toMicro(ratePer1000))
    : opts.kind === "auto" // fixed price per delivered item
      ? fromMicro(toMicro(ratePer1000) * BigInt(Math.max(0, qty)))
      : chargeFor(ratePer1000, qty);
  const tierPct = discountTierPct(opts.settings, Number(opts.spent ?? 0));
  const statusPct = Math.min(90, Math.max(0, Number(opts.statusPct ?? 0)));
  const discountPct = effectiveDiscountPct(opts.settings, Number(opts.userDiscountPct ?? 0), Number(opts.spent ?? 0), statusPct);
  const chargeMicro = discountPct > 0
    ? (toMicro(listCharge) * BigInt(Math.round((100 - discountPct) * 100))) / 10000n
    : toMicro(listCharge);
  return { ratePer1000, listCharge, charge: fromMicro(chargeMicro), discountPct, tierPct, statusPct, customPrice };
}

export type RegistrationField = {
  key: string; label: string;
  type: "text" | "textarea" | "number" | "tel" | "email" | "url" | "date" | "select" | "radio" | "checkbox";
  required: boolean; options: string[]; placeholder: string; helpText: string;
};
const REG_FIELD_TYPES = ["text", "textarea", "number", "tel", "phone", "email", "url", "date", "select", "radio", "checkbox"];
export function normalizeRegistrationFields(input: unknown): RegistrationField[] {
  let list: unknown = input;
  if (typeof list === "string") { try { list = JSON.parse(list); } catch { throw new HttpError(400, "Registration fields must be a JSON array."); } }
  if (!Array.isArray(list)) throw new HttpError(400, "Registration fields must be an array.");
  if (list.length > 20) throw new HttpError(400, "At most 20 custom registration fields are allowed.");
  const seen = new Set<string>();
  return list.map((raw, i) => {
    const o = asRecord(raw);
    if (!o) throw new HttpError(400, `Registration field ${i + 1} must be an object.`);
    const label = s(o.label ?? o.name ?? o.title).trim().slice(0, 120);
    if (!label) throw new HttpError(400, `Registration field ${i + 1} needs a label.`);
    let type = s(o.type ?? "text").trim().toLowerCase();
    if (!REG_FIELD_TYPES.includes(type)) throw new HttpError(400, `Registration field "${label}" has an unsupported type "${type}".`);
    if (type === "phone") type = "tel";
    let key = s(o.key ?? o.id ?? o.name).trim().toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 60);
    if (!key) key = label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 60) || `field_${i + 1}`;
    if (seen.has(key)) throw new HttpError(400, `Duplicate registration field key "${key}".`);
    seen.add(key);
    const rawOptions = Array.isArray(o.options) ? o.options
      : typeof o.options === "string" ? o.options.split(/[,\n]/) : [];
    const options = [...new Set(rawOptions.map((x) => s(x).trim().slice(0, 120)).filter(Boolean))].slice(0, 50);
    if ((type === "select" || type === "radio") && !options.length)
      throw new HttpError(400, `Registration field "${label}" needs at least one option.`);
    return {
      key, label, type: type as RegistrationField["type"],
      required: o.required === true || o.required === "true" || o.required === 1,
      options, placeholder: s(o.placeholder).trim().slice(0, 160),
      helpText: s(o.helpText ?? o.help_text ?? o.help).trim().slice(0, 240),
    };
  });
}
export function parseRegistrationFields(raw: unknown): RegistrationField[] {
  try { return normalizeRegistrationFields(typeof raw === "string" && !raw.trim() ? [] : raw ?? []); }
  catch { return []; }
}
export function parseCustomFields(raw: unknown): Record<string, string | boolean> {
  const o = asRecord(raw);
  if (!o) return {};
  const out: Record<string, string | boolean> = {};
  for (const [k, v] of Object.entries(o).slice(0, 50)) {
    if (typeof v === "boolean") out[k] = v;
    else if (v != null) out[k] = s(v).slice(0, 2000);
  }
  return out;
}
// Validates submitted values against the tenant's field definitions; returns
// only defined keys. Required checkbox must be ticked; select/radio values
// must be one of the configured options.
export function validateCustomFields(fields: RegistrationField[], input: unknown): Record<string, string | boolean> {
  const submitted = asRecord(input) ?? {};
  const out: Record<string, string | boolean> = {};
  for (const f of fields) {
    const raw = submitted[f.key] ?? submitted[f.label];
    if (f.type === "checkbox") {
      const val = raw === true || raw === "true" || raw === "on" || raw === 1;
      if (f.required && !val) throw new HttpError(400, `${f.label} is required.`);
      out[f.key] = val;
      continue;
    }
    const val = s(raw).trim().slice(0, 2000);
    if (!val) {
      if (f.required) throw new HttpError(400, `${f.label} is required.`);
      continue;
    }
    if ((f.type === "select" || f.type === "radio") && f.options.length && !f.options.includes(val))
      throw new HttpError(400, `Pick a valid option for ${f.label}.`);
    if (f.type === "number" && !Number.isFinite(Number(val))) throw new HttpError(400, `${f.label} must be a number.`);
    if (f.type === "email" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(val)) throw new HttpError(400, `${f.label} must be a valid email address.`);
    if (f.type === "url" && !/^https?:\/\/[^\s]+$/i.test(val)) throw new HttpError(400, `${f.label} must be a valid http(s) URL.`);
    if (f.type === "tel" && val.replace(/[^0-9]/g, "").length < 7) throw new HttpError(400, `${f.label} must be a valid phone number.`);
    if (f.type === "date" && Number.isNaN(Date.parse(val))) throw new HttpError(400, `${f.label} must be a valid date.`);
    out[f.key] = val;
  }
  return out;
}

// System pages every panel ships with. UNIQUE(tenant_id, slug) makes seeding
// idempotent: existing (possibly edited) pages are never overwritten.
export const SYSTEM_PAGES: { slug: string; title: string; sort: number; body: (name: string) => string }[] = [
  { slug: "terms", title: "Terms of Service", sort: 90, body: (name) =>
    `By registering on ${name} you agree to these terms.\n\nOrders are delivered as described on each service. Prices are shown before you order and charged from your wallet balance. Canceled or partially delivered orders are refunded to your wallet for the undelivered part.\n\nDo not use ${name} for unlawful content or to mislead others. Accounts that abuse the panel may be suspended.` },
  { slug: "privacy", title: "Privacy Policy", sort: 91, body: (name) =>
    `${name} collects only what is needed to run your account: your name, email, order links and payment proof.\n\nWe never sell your data. Order links are shared only with the provider fulfilling your order. You can ask support to delete your account and personal data at any time.` },
  { slug: "contact", title: "Contact Us", sort: 92, body: (name) =>
    `Need help with an order or payment on ${name}?\n\nRegister or log in and open a support ticket from your dashboard — that is the fastest way to reach us. Include your order ID so we can check it right away.` },
];
export async function ensureSystemPages(tenant: Row | string, q: QueryFn = query): Promise<void> {
  const tenantId = typeof tenant === "string" ? tenant : s(tenant.id);
  const name = typeof tenant === "string" ? "this panel" : s(tenant.name) || "this panel";
  if (!tenantId) return;
  const values = SYSTEM_PAGES.map((_, j) => {
    const b = j * 6;
    return `($${b + 1},$${b + 2},$${b + 3},$${b + 4},$${b + 5},'published',$${b + 6},'page',true)`;
  }).join(",");
  await q(`INSERT INTO tenant_pages(id,tenant_id,slug,title,body,status,sort,kind,show_in_footer)
    VALUES ${values} ON CONFLICT(tenant_id,slug) DO NOTHING`,
    SYSTEM_PAGES.flatMap((pg) => [id(), tenantId, pg.slug, pg.title, pg.body(name), pg.sort])).catch(() => []);
}


export async function audit(actorId: string | null, tenantId: string | null, action: string, detail = "") {
  await query("INSERT INTO audit_logs(id,actor_id,tenant_id,action,detail) VALUES($1,$2,$3,$4,$5)", [id(), actorId, tenantId, action, detail]).catch(() => {});
}
export async function notify(q: QueryFn, tenantId: string | null, userId: string, title: string, body = "") {
  await q("INSERT INTO notifications(id,tenant_id,user_id,title,body) VALUES($1,$2,$3,$4,$5)", [id(), tenantId, userId, title, body]);
}

export async function userFromSession(rawToken: string | undefined): Promise<Row | null> {
  if (!rawToken) return null;
  const row = await one(`SELECT u.* FROM sessions se JOIN users u ON u.id=se.user_id
    WHERE se.token_hash=$1 AND se.expires_at > now() AND u.status='active'`, [sha256(rawToken)]);
  // Throttled last-seen touch (at most one write per 5 min per user).
  if (row) await query(`UPDATE users SET last_seen_at=now() WHERE id=$1
    AND (last_seen_at IS NULL OR last_seen_at < now() - interval '5 minutes')`, [row.id]).catch(() => []);
  return row;
}
async function makeSession(userId: string): Promise<string> {
  const raw = token();
  await query("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES($1,$2, now() + interval '7 days')", [sha256(raw), userId]);
  await query("UPDATE users SET last_seen_at=now() WHERE id=$1", [userId]).catch(() => []);
  return raw;
}
export const publicUser = (u: Row) => ({ id: u.id, email: u.email, name: u.name, role: u.role, tenant_id: u.tenant_id, panel_limit: u.panel_limit, referral_code: u.referral_code, currency: u.currency, language: u.language, status: u.status, discount_pct: u.discount_pct ?? 0, affiliate_balance: u.affiliate_balance ?? "0", totp_enabled: Boolean(u.totp_enabled), custom_fields: parseCustomFields(u.custom_fields_json) });

async function createUser(email: string, name: string, password: string, role: string, scope: string, tenantId: string | null, refCode?: string, customFields: Record<string, string | boolean> = {}): Promise<Row> {
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpError(400, "Enter a valid email address.");
  if (password.length < 8) throw new HttpError(400, "Password must be at least 8 characters.");
  if (!name.trim()) throw new HttpError(400, "Enter your name.");
  const blocked = await one("SELECT id FROM blocked_identities WHERE (kind='email' AND value=$1) OR (kind='domain' AND value=$2)",
    [email, email.split("@")[1] || ""]).catch(() => null);
  if (blocked) throw new HttpError(403, "Registration is not available for this email. Contact support.");
  let referredBy: string | null = null;
  if (refCode) {
    const ref = await one("SELECT id FROM users WHERE referral_code=$1 AND scope_key=$2", [refCode.trim().toUpperCase(), scope]);
    if (ref) referredBy = s(ref.id);
  }
  const userId = id();
  try {
    await query(`INSERT INTO users(id,email,scope_key,tenant_id,name,password_hash,role,panel_limit,referral_code,referred_by,custom_fields_json)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [userId, email, scope, tenantId, name.trim(), hashPassword(password), role,
       scope === "platform" ? FREE_PANEL_LIMIT : 1,
       userId.slice(0, 8).toUpperCase(), referredBy, JSON.stringify(customFields)]);
  } catch { throw new HttpError(409, "An account with this email already exists here. Log in instead."); }
  await query("INSERT INTO wallets(user_id,tenant_id,balance) VALUES($1,$2,0)", [userId, tenantId]);
  return (await one("SELECT * FROM users WHERE id=$1", [userId]))!;
}

export async function signupPlatform(email: string, name: string, password: string) {
  const user = await createUser(cleanEmail(email), name, password, "tenant", "platform", null);
  return { user: publicUser(user), session: await makeSession(s(user.id)) };
}
export async function signupCustomer(slug: string, email: string, name: string, password: string, refCode?: string,
  opts: { customFields?: unknown; skipCustomFieldValidation?: boolean } = {}) {
  const tenant = await tenantBySlug(slug);
  if (tenant.status !== "active") throw new HttpError(403, "This panel is currently suspended.");
  if (tenant.maintenance_mode) throw new HttpError(403, s(tenant.maintenance_message) || "This panel is under maintenance. Please try again soon.");
  if (tenant.registration_enabled === false) throw new HttpError(403, "Registration is closed on this panel. Contact support.");
  // Admin-created and guest-order accounts skip required-field checks (they
  // never saw the registration form); submitted values are still validated.
  const customFields = opts.skipCustomFieldValidation
    ? parseCustomFields(opts.customFields)
    : validateCustomFields(parseRegistrationFields(tenant.registration_fields_json), opts.customFields);
  const user = await createUser(cleanEmail(email), name, password, "customer", s(tenant.id), s(tenant.id), refCode, customFields);
  return { user: publicUser(user), session: await makeSession(s(user.id)), tenant: publicTenant(tenant) };
}
export async function login(scopeSlug: string | null, email: string, password: string, totpCode = "", challenge = "") {
  let scope = "platform"; let tenant: Row | null = null;
  if (scopeSlug) { tenant = await tenantBySlug(scopeSlug); scope = s(tenant.id); }
  // Step 2 of 2FA: password was already verified; the one-time challenge
  // (5 minutes, single use) proves it, so only the authenticator code is asked.
  if (challenge) {
    const row = await one(`SELECT lc.id AS challenge_id, u.* FROM login_challenges lc JOIN users u ON u.id=lc.user_id
      WHERE lc.token_hash=$1 AND lc.expires_at > now() AND u.scope_key=$2`, [sha256(challenge), scope]);
    if (!row) throw new HttpError(401, "This login attempt expired. Enter your email and password again.");
    if (row.status !== "active") throw new HttpError(403, "This account is suspended. Contact support to appeal.");
    let secret = "";
    try { secret = decryptSecret(s(row.totp_secret_enc)); } catch { secret = ""; }
    if (!verifyTotp(secret, totpCode)) throw new HttpError(401, "That code is not correct. Check your authenticator app and try again.");
    await query("DELETE FROM login_challenges WHERE id=$1", [row.challenge_id]);
    return { user: publicUser(row), session: await makeSession(s(row.id)), tenant: tenant ? publicTenant(tenant) : null, requires2fa: false, challenge: "" };
  }
  const user = await one("SELECT * FROM users WHERE email=$1 AND scope_key=$2", [cleanEmail(email), scope]);
  if (!user || !verifyPassword(password, s(user.password_hash))) throw new HttpError(401, "Email or password is incorrect.");
  if (user.status !== "active") throw new HttpError(403, "This account is suspended. Contact support to appeal.");
  if (user.totp_enabled) {
    if (totpCode) { // direct code still accepted (API/back-compat), UI uses step 2
      let secret = "";
      try { secret = decryptSecret(s(user.totp_secret_enc)); } catch { secret = ""; }
      if (!verifyTotp(secret, totpCode)) throw new HttpError(401, "Enter the 6-digit code from your authenticator app.");
    } else {
      const raw = token();
      await query("DELETE FROM login_challenges WHERE user_id=$1", [user.id]);
      await query(`INSERT INTO login_challenges(id,token_hash,user_id,expires_at)
        VALUES($1,$2,$3, now() + interval '5 minutes')`, [id(), sha256(raw), user.id]);
      return { user: null, session: "", tenant: tenant ? publicTenant(tenant) : null, requires2fa: true, challenge: raw };
    }
  }
  return { user: publicUser(user), session: await makeSession(s(user.id)), tenant: tenant ? publicTenant(tenant) : null, requires2fa: false, challenge: "" };
}
export async function logout(raw: string | undefined) {
  if (raw) await query("DELETE FROM sessions WHERE token_hash=$1", [sha256(raw)]);
}

export const baseDomain = () => (process.env.NEXT_PUBLIC_BASE_DOMAIN || "").trim().toLowerCase();
export const publicTenant = (t: Row) => ({
  id: t.id, name: t.name, slug: t.slug, theme: t.theme, accent: t.accent, language: t.language,
  currency: t.currency, status: t.status, plan_id: t.plan_id, custom_domain: t.custom_domain,
  domain_status: t.domain_status,
  // Expired paid banners stop showing everywhere (admin sets a new one via announce/settings).
  announcement: t.announcement_expires_at && new Date(s(t.announcement_expires_at)) <= new Date() ? "" : t.announcement,
  announcement_expires_at: t.announcement_expires_at ?? null, announcement_id: t.announcement_id ?? null,
  is_premium: isPremium(t), premium_lifetime: isPremium(t), premium_until: null,
  branding_enabled: true, premium_price_usd: PREMIUM_PRICE_USD, // v12: own branding is free; premium only removes the watermark
  service_limit: isPremium(t) ? null : FREE_SERVICE_LIMIT, free_service_limit: FREE_SERVICE_LIMIT,
  ip_blacklist: parseIpBlacklist(t.ip_blacklist_json),
  announce_prices: { ...ANNOUNCE_PRICES },
  payment_details: t.payment_details,
  whatsapp: t.whatsapp, telegram: t.telegram, markup_pct: t.markup_pct, platform_balance: t.platform_balance,
  owner_user_id: t.owner_user_id, created_at: t.created_at,
  landing_layout: s(t.landing_layout) || themeBySlug(s(t.theme)).landing,
  logo_text: t.logo_text || "", hero_title: t.hero_title || "", hero_subtitle: t.hero_subtitle || "",
  faq_json: t.faq_json || "", min_deposit: t.min_deposit ?? "1",
  landing_text: parseLandingText(t.landing_text_json),
  oauth_providers: oauthProvidersFor(t),
  ga_id: t.ga_id || "", meta_pixel_id: t.meta_pixel_id || "",
  social_instagram: t.social_instagram || "", social_tiktok: t.social_tiktok || "",
  social_youtube: t.social_youtube || "", social_facebook: t.social_facebook || "",
  support_email: t.support_email || "", activated_at: t.activated_at ?? null,
  guest_order_enabled: Boolean(t.guest_order_enabled), referral_bonus_pct: t.referral_bonus_pct ?? "0",
  low_balance_threshold: t.low_balance_threshold ?? "2",
  commission_pct_override: t.commission_pct_override ?? null,
  popup_title: t.popup_title || "", popup_body: t.popup_body || "",
  popup_enabled: Boolean(t.popup_enabled), popup_starts_at: t.popup_starts_at ?? null, popup_ends_at: t.popup_ends_at ?? null,
  registration_enabled: t.registration_enabled !== false, maintenance_mode: Boolean(t.maintenance_mode),
  maintenance_message: t.maintenance_message || "", timezone: t.timezone || "Asia/Karachi", favicon_url: t.favicon_url || "",
  logo_url: t.logo_url || "", seo_title: t.seo_title || "", seo_description: t.seo_description || "",
  seo_keywords: t.seo_keywords || "", og_image_url: t.og_image_url || "",
  service_settings: parseServiceSettings(t.service_settings_json),
  serviceSettings: parseServiceSettings(t.service_settings_json),
  registration_fields: parseRegistrationFields(t.registration_fields_json),
  registrationFields: parseRegistrationFields(t.registration_fields_json),
  address: panelAddress(s(t.slug), baseDomain(), s(t.custom_domain) || null, s(t.domain_status)),
  base_domain: baseDomain(),
});
export function isPopupActive(t: Row, now = new Date()): boolean {
  if (!t.popup_enabled || !s(t.popup_title).trim()) return false;
  if (t.popup_starts_at && new Date(s(t.popup_starts_at)) > now) return false;
  if (t.popup_ends_at && new Date(s(t.popup_ends_at)) < now) return false;
  return true;
}
export async function platformSetting(key: string, fallback = "", q: QueryFn = query): Promise<string> {
  const row = (await q("SELECT value FROM platform_settings WHERE key=$1", [key]).catch(() => []))[0] ?? null;
  return row ? s(row.value) : fallback;
}
export async function logOrderEvent(tenantId: string, orderId: string, event: string, detail = "", actorId: string | null = null, q: QueryFn = query) {
  await q("INSERT INTO order_events(id,tenant_id,order_id,event,detail,actor_id) VALUES($1,$2,$3,$4,$5,$6)",
    [id(), tenantId, orderId, event, detail.slice(0, 500), actorId]).catch(() => {});
}
/** Commission is ZERO for every plan (free + premium). Columns stay for
 *  history/reporting; nothing is ever deducted on completed orders. */
export async function commissionPctFor(_tenantId: string, _q: QueryFn = query): Promise<number> {
  return 0;
}
/** Atomically debit the tenant platform wallet. Insufficient -> 402, no
 *  partial state. Caller may pass its own tx query fn to compose. */
export async function debitPlatformWallet(
  q: QueryFn, tenantId: string, amountUsd: number, type: string, reference: string, reason: string,
): Promise<{ balance: string; charged: number }> {
  const amountMicro = toMicro(amountUsd.toFixed(6));
  const rows = await q("SELECT platform_balance FROM tenants WHERE id=$1 FOR UPDATE", [tenantId]);
  if (!rows.length) throw new HttpError(404, "Panel not found.");
  const before = toMicro(s(rows[0].platform_balance));
  if (before < amountMicro)
    throw new HttpError(402, `Platform wallet balance is $${fromMicro(before)} — this costs $${amountUsd.toFixed(2)}. Top up My Wallet first, then try again. Nothing was charged or sent.`);
  const after = before - amountMicro;
  await q("UPDATE tenants SET platform_balance=$1 WHERE id=$2", [fromMicro(after), tenantId]);
  await q(`INSERT INTO platform_transactions(id,tenant_id,amount,balance_before,balance_after,type,reference,reason)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,
    [id(), tenantId, fromMicro(-amountMicro), fromMicro(before), fromMicro(after), type, reference, reason]);
  return { balance: fromMicro(after), charged: amountUsd };
}
export async function platformWalletState(tenant: Row, q: QueryFn = query) {
  const fee = Number(await platformSetting("activation_fee", "10", q));
  const lowThreshold = Number(tenant.low_balance_threshold ?? await platformSetting("low_wallet_threshold", "2", q));
  const trialLimit = Math.max(0, Number(await platformSetting("trial_order_limit", "10", q)) || 0);
  const countRow = (await q("SELECT count(*)::int AS c FROM orders WHERE tenant_id=$1 AND status<>'canceled'", [tenant.id]))[0] ?? null;
  const ordersUsed = Number(countRow?.c ?? 0);
  const activated = true; // free to go: no trial / activation gating
  const balance = Number(tenant.platform_balance ?? 0);
  return {
    activationFee: fee, lowThreshold, trialLimit, ordersUsed,
    trialRemaining: Math.max(0, trialLimit - ordersUsed), activated,
    balance, lowBalance: activated && balance < lowThreshold,
    commissionPct: await commissionPctFor(s(tenant.id), q),
  };
}
async function assertCanAcceptOrder(tenant: Row, estimatedChargeMicro: bigint, q: QueryFn = query) {
  void estimatedChargeMicro;
  // Free to go: orders are never blocked by trial, activation or commission
  // wallet balance. Commission (if any) is recorded on completion only.
  return platformWalletState(tenant, q);
}
/** Paid announcement. kind: notification ($0.19, in-app to all active
 *  customers), banner ($0.49, panel banner for `days`), both ($0.68).
 *  Charged atomically from the platform wallet; insufficient -> 402 and
 *  nothing is sent. days 0 = banner until replaced (no expiry). */
export async function sendAnnouncement(tenant: Row, input: {
  title: string; body: string; kind: string; days?: number;
}): Promise<{ announcementId: string; sent: number; charged: number; balance: string; kind: AnnounceKind; expiresAt: string | null }> {
  const title = input.title.trim().slice(0, 160); const body = input.body.trim().slice(0, 2000);
  if (!title || !body) throw new HttpError(400, "Announcement title and message required.");
  const kind = (["notification", "banner", "both"].includes(input.kind) ? input.kind : "") as AnnounceKind | "";
  if (!kind) throw new HttpError(400, "Pick notification ($0.19), banner ($0.49) or both ($0.68).");
  const days = Math.floor(Number(input.days ?? 7));
  if (!Number.isFinite(days) || days < 0 || days > 30) throw new HttpError(400, "Banner days must be between 0 and 30 (0 = until you replace it).");
  const price = ANNOUNCE_PRICES[kind];
  const announcementId = id();
  const expiresAt = kind === "notification" || days === 0 ? null
    : new Date(Date.now() + days * 86400000).toISOString();
  return tx(async (q) => {
    const { balance, charged } = await debitPlatformWallet(q, s(tenant.id), price, "announcement",
      `announce:${announcementId}`, `${kind} announcement: ${title}`);
    await q("INSERT INTO announcements(id,tenant_id,title,body,kind,expires_at) VALUES($1,$2,$3,$4,$5,$6)",
      [announcementId, tenant.id, title, body, kind === "both" ? "banner" : kind, expiresAt]);
    let sent = 0;
    if (kind === "notification" || kind === "both") {
      const customers = await q("SELECT id FROM users WHERE tenant_id=$1 AND role='customer' AND status='active'", [tenant.id]);
      for (const c of customers) {
        await q("INSERT INTO notifications(id,tenant_id,user_id,title,body) VALUES($1,$2,$3,$4,$5)",
          [id(), tenant.id, c.id, title, body]);
      }
      sent = customers.length;
    }
    if (kind === "banner" || kind === "both") {
      await q("UPDATE tenants SET announcement=$1,announcement_expires_at=$2,announcement_id=$3 WHERE id=$4",
        [`${title}: ${body}`, expiresAt, announcementId, tenant.id]);
    }
    return { announcementId, sent, charged, balance, kind, expiresAt };
  });
}
/** Buy Premium LIFETIME: one-time $0.99 from the platform wallet, never
 *  renews, never expires. Already-premium panels are not charged again. */
export async function buyPremium(tenant: Row): Promise<{ charged: number; balance: string; premiumLifetime: true; alreadyPremium: boolean }> {
  return tx(async (q) => {
    const fresh = (await q("SELECT * FROM tenants WHERE id=$1 FOR UPDATE", [tenant.id]))[0] ?? tenant;
    if (isPremium(fresh)) {
      await q("UPDATE tenants SET plan_id='premium', premium_lifetime=true, premium_until=NULL WHERE id=$1", [tenant.id]);
      const bal = await platformWalletState(fresh, q);
      return { charged: 0, balance: s(bal.balance), premiumLifetime: true as const, alreadyPremium: true };
    }
    const { balance, charged } = await debitPlatformWallet(q, s(tenant.id), PREMIUM_PRICE_USD, "premium",
      `premium:${id()}`, "Premium lifetime (one-time)");
    await q("UPDATE tenants SET plan_id='premium', premium_lifetime=true, premium_until=NULL WHERE id=$1", [tenant.id]);
    return { charged, balance, premiumLifetime: true as const, alreadyPremium: false };
  });
}

/** Payment methods are NEVER seeded: a new panel starts with none and the
 *  tenant adds their own manually (Admin -> Payment Methods). Existing
 *  tenants' methods are returned untouched. */
export async function ensurePaymentMethods(tenant: Row): Promise<Row[]> {
  return query("SELECT * FROM payment_methods WHERE tenant_id=$1 ORDER BY sort,name", [tenant.id]);
}
export async function tenantBySlug(slug: string): Promise<Row> {
  const t = await one("SELECT * FROM tenants WHERE slug=$1", [slug.toLowerCase()]);
  if (!t) throw new HttpError(404, "Panel not found.");
  return t;
}
export async function tenantByHost(host: string): Promise<Row | null> {
  const parsed = parseTenantHost(host, baseDomain());
  if (parsed.kind === "subdomain") return one("SELECT * FROM tenants WHERE slug=$1", [parsed.slug]);
  if (parsed.kind === "custom") {
    return one("SELECT * FROM tenants WHERE custom_domain=$1 AND domain_status='verified'", [parsed.host]);
  }
  return null;
}
export function validSlug(slug: string): string | null {
  if (!/^[a-z0-9][a-z0-9-]{2,29}$/.test(slug)) return "Use 3–30 lowercase letters, numbers or hyphens, starting with a letter or number.";
  if (RESERVED.has(slug)) return "That name is reserved. Pick another subdomain.";
  return null;
}
export async function slugAvailable(slug: string): Promise<{ available: boolean; reason?: string }> {
  const clean = slug.trim().toLowerCase();
  const err = validSlug(clean);
  if (err) return { available: false, reason: err };
  const taken = await one("SELECT id FROM tenants WHERE slug=$1", [clean]);
  return taken ? { available: false, reason: "That subdomain is taken." } : { available: true };
}

/** Landing-page custom-domain check (free on every plan): validates the
 *  domain and reports whether another panel already connected it. */
export async function domainCheck(raw: string): Promise<{ domain: string; available: boolean; reason?: string }> {
  const domain = s(raw).trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
  if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(domain) || !/\.[a-z]{2,}$/.test(domain))
    return { domain, available: false, reason: "Enter a domain like yourpanel.com or panel.yourshop.com." };
  const taken = await one("SELECT id FROM tenants WHERE custom_domain=$1", [domain]);
  return taken
    ? { domain, available: false, reason: "That domain is already connected to a panel here." }
    : { domain, available: true };
}

export async function createPanel(user: Row, input: Record<string, unknown>): Promise<Row> {
  const name = s(input.name).trim();
  const slug = s(input.slug).trim().toLowerCase();
  if (name.length < 2) throw new HttpError(400, "Give your panel a name.");
  const avail = await slugAvailable(slug);
  if (!avail.available) throw new HttpError(400, avail.reason || "Subdomain unavailable.");
  const owned = await query("SELECT plan_id,premium_lifetime,premium_until FROM tenants WHERE owner_user_id=$1", [user.id]);
  // Free = 5 panels per email (owner-raised limits above 5 still honoured);
  // any active Premium panel on the account = unlimited panels.
  const unlimited = s(user.role) === "owner" || Number(user.panel_limit ?? 0) >= PREMIUM_PANEL_LIMIT
    || owned.some((t) => isPremium(t));
  const limit = Math.max(FREE_PANEL_LIMIT, Number(user.panel_limit ?? FREE_PANEL_LIMIT) || FREE_PANEL_LIMIT);
  if (!unlimited && owned.length >= limit)
    throw new HttpError(403, `Free plan allows ${limit} panels per email (you have ${owned.length}). Upgrade any panel to Premium ($${PREMIUM_PRICE_USD} lifetime) for unlimited panels.`);
  const tenantId = id();
  const theme = themeBySlug(s(input.theme) || "harbour");
  const accent = /^#[0-9a-fA-F]{6}$/.test(s(input.accent)) ? s(input.accent) : theme.accent;
  const landing = ["classic", "centered", "shop", "bold", "minimal", "split"].includes(s(input.landingLayout)) ? s(input.landingLayout) : theme.landing;
  const faq = JSON.stringify([
    { q: "How do I add funds?", a: "Register, open Add funds, pay using any method shown on Add funds, then submit your transaction ID. Your balance is credited after admin verification." },
    { q: "How fast do orders start?", a: "Most services start within minutes to a few hours. Each service shows its average start time before you order." },
    { q: "What if my order does not complete?", a: "Canceled or partially delivered orders are refunded to your wallet automatically for the undelivered part." },
  ]);
  try {
    await query(`INSERT INTO tenants(id,owner_user_id,name,slug,theme,accent,language,currency,payment_details,landing_layout,logo_text,hero_title,hero_subtitle,faq_json,announcement)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
      [tenantId, user.id, name, slug, theme.slug, accent, s(input.language) || "en", s(input.currency) || "USD",
       "",
       landing, name, `Grow your accounts with ${name}`,
       "Followers, likes and views at honest prices. Register, add funds, and order in minutes — delivery starts automatically.",
       faq, `Welcome to ${name}. New here? Register, add funds, and place your first order in minutes.`]);
  } catch { throw new HttpError(409, "That subdomain was just taken. Pick another."); }
  const cats = ["Instagram", "TikTok", "YouTube", "Custom services"];
  for (const c of cats) await query("INSERT INTO categories(id,tenant_id,name) VALUES($1,$2,$3)", [id(), tenantId, c]);
  const createdTenant = await tenantBySlug(slug);
  await ensurePaymentMethods(createdTenant);
  await ensureSystemPages(createdTenant);
  await audit(s(user.id), tenantId, "panel.created", slug);
  return publicTenant(await tenantBySlug(slug));
}

// ---- Wallet (append-only ledger, integer micro-units) ----
export async function walletBalance(userId: string): Promise<string> {
  const w = await one("SELECT balance FROM wallets WHERE user_id=$1", [userId]);
  return s(w?.balance ?? "0");
}
async function moveMoney(q: QueryFn, tenantId: string | null, userId: string, amountMicro: bigint, type: string, reference: string, reason: string): Promise<string> {
  const existing = await q("SELECT balance_after FROM ledger WHERE reference=$1", [reference]);
  if (existing.length) return s(existing[0].balance_after);
  const rows = await q("SELECT balance FROM wallets WHERE user_id=$1 FOR UPDATE", [userId]);
  if (!rows.length) throw new HttpError(404, "Wallet not found.");
  const before = toMicro(s(rows[0].balance));
  const after = before + amountMicro;
  if (after < 0n) throw new HttpError(400, "Insufficient balance. Add funds first.");
  await q("UPDATE wallets SET balance=$1 WHERE user_id=$2", [fromMicro(after), userId]);
  await q(`INSERT INTO ledger(id,tenant_id,user_id,amount,balance_before,balance_after,type,reference,reason)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [id(), tenantId, userId, fromMicro(amountMicro), fromMicro(before), fromMicro(after), type, reference, reason]);
  return fromMicro(after);
}
export async function adjustBalance(tenantId: string, userId: string, amount: string, reason: string, reference: string) {
  return tx((q) => moveMoney(q, tenantId, userId, toMicro(amount), "adjustment", reference, reason));
}

// ---- Orders ----
export async function placeOrder(opts: { tenant: Row; userId: string; serviceId: string; link: string; quantity: number; idempotencyKey: string; note?: string }): Promise<Row> {
  const { tenant, userId } = opts;
  if (tenant.status !== "active") throw new HttpError(403, "This panel is currently suspended.");
  const order = await tx(async (q) => {
    const dup = await q("SELECT * FROM orders WHERE idempotency_key=$1", [opts.idempotencyKey]);
    if (dup.length) {
      if (s(dup[0].user_id) !== userId || s(dup[0].tenant_id) !== s(tenant.id)) throw new HttpError(409, "Idempotency key already used.");
      return dup[0];
    }
    const svcRows = await q("SELECT * FROM services WHERE id=$1 AND tenant_id=$2 AND status='active'", [opts.serviceId, tenant.id]);
    if (!svcRows.length) throw new HttpError(404, "Service not found on this panel.");
    const svc = svcRows[0];
    const isAuto = svc.kind === "auto";
    if (!isAuto && !opts.link.trim()) throw new HttpError(400, "Enter the link / username for this order.");
    const qty = Math.floor(opts.quantity);
    if (!Number.isFinite(qty) || qty < Number(svc.min_qty) || qty > Number(svc.max_qty))
      throw new HttpError(400, `Quantity must be between ${svc.min_qty} and ${svc.max_qty}.`);
    const freshTenant = (await q("SELECT * FROM tenants WHERE id=$1", [tenant.id]))[0] ?? tenant;
    const settings = parseServiceSettings(freshTenant.service_settings_json);
    const buyer = (await q("SELECT discount_pct FROM users WHERE id=$1", [userId]))[0];
    const customRow = (await q(`SELECT rate_per_1000 FROM user_service_prices
      WHERE tenant_id=$1 AND user_id=$2 AND service_id=$3`, [tenant.id, userId, svc.id]).catch(() => []))[0];
    // Tier base: buyer's lifetime spent on this panel (SUM of order charges).
    const statusRows = await q(`SELECT id,name,icon_url,expenses_from,expenses_to,discount_pct
      FROM customer_statuses WHERE tenant_id=$1 ORDER BY expenses_from`, [tenant.id]).catch(() => []);
    let spentSoFar = 0;
    if ((settings.discountEnabled && settings.discountTiers.length) || statusRows.length) {
      const spentRow = (await q(`SELECT coalesce(sum(charge),0) AS total FROM orders
        WHERE tenant_id=$1 AND user_id=$2 AND status<>'canceled'`, [tenant.id, userId]))[0];
      spentSoFar = Number(spentRow?.total ?? 0);
    }
    const buyerStatus = statusForSpent(statusRows.map((r) => ({ id: s(r.id), name: s(r.name),
      icon_url: s(r.icon_url), expenses_from: Number(r.expenses_from ?? 0),
      expenses_to: r.expenses_to === null ? null : Number(r.expenses_to),
      discount_pct: Number(r.discount_pct ?? 0) })), spentSoFar);
    const pricing = effectiveRate({
      listRate: s(svc.rate_per_1000), customRate: customRow ? s(customRow.rate_per_1000) : null,
      kind: s(svc.kind), quantity: qty,
      userDiscountPct: Number(buyer?.discount_pct ?? 0), settings, spent: spentSoFar,
      statusPct: buyerStatus?.discount_pct ?? 0,
    });
    const { discountPct, charge } = pricing;
    const chargeMicro = toMicro(charge);
    const cost = svc.kind === "custom" ? fromMicro(toMicro(s(svc.cost_per_1000)))
      : isAuto ? fromMicro(toMicro(s(svc.cost_per_1000)) * BigInt(qty))
      : chargeFor(s(svc.cost_per_1000), qty);
    await assertCanAcceptOrder(freshTenant, chargeMicro, q);
    // Auto-delivery (inventory): claim stock rows first, inside the money
    // transaction. FOR UPDATE SKIP LOCKED means two buyers can never claim
    // the same item; too little stock aborts before any charge.
    const deliveryMode = isAuto ? (s(svc.delivery_mode) || "inventory") : "";
    let claimed: Row[] = [];
    if (isAuto && deliveryMode === "inventory") {
      claimed = await q(`SELECT id,item FROM service_inventory
        WHERE tenant_id=$1 AND service_id=$2 AND status='available'
        ORDER BY seq LIMIT $3 FOR UPDATE SKIP LOCKED`, [tenant.id, svc.id, qty]);
      if (claimed.length < qty)
        throw new HttpError(409, claimed.length === 0
          ? "Out of stock. This item is sold out — please check back later."
          : `Only ${claimed.length} left in stock. Reduce the quantity to ${claimed.length} or less.`);
    }
    if (isAuto && deliveryMode === "unlimited" && !s(svc.delivery_item).trim())
      throw new HttpError(409, "This service is not ready for delivery yet. Please contact support.");
    if (isAuto && deliveryMode === "webhook" && !s(svc.delivery_webhook_url).trim())
      throw new HttpError(409, "This service is not ready for delivery yet. Please contact support.");
    const orderId = id();
    await moveMoney(q, s(tenant.id), userId, -toMicro(charge), "order", `order:${orderId}`, `Order: ${s(svc.name)}`);
    const instant = isAuto && deliveryMode !== "webhook";
    await q(`INSERT INTO orders(id,tenant_id,user_id,service_id,service_name,link,quantity,charge,cost,status,idempotency_key,note,provider_id,remains)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$13,$10,$11,$12,$14)`,
      [orderId, tenant.id, userId, svc.id, svc.name, opts.link.trim() || "Auto delivery", qty, charge, cost, opts.idempotencyKey, opts.note || "", isAuto ? null : (svc.provider_id ?? null),
       instant ? "completed" : "pending", instant ? 0 : null]);
    if (instant) {
      const items = deliveryMode === "unlimited"
        ? Array.from({ length: qty }, () => ({ id: null as string | null, item: s(svc.delivery_item) }))
        : claimed.map((r) => ({ id: s(r.id), item: s(r.item) }));
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (it.id) await q(`UPDATE service_inventory SET status='delivered',order_id=$1,delivered_to=$2,delivered_at=now()
          WHERE id=$3 AND status='available'`, [orderId, userId, it.id]);
        await q(`INSERT INTO order_deliveries(id,tenant_id,order_id,service_id,user_id,item,source,inventory_id,position)
          VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [id(), tenant.id, orderId, svc.id, userId, it.item, deliveryMode, it.id, i]);
      }
    }
    const priceNotes = [
      pricing.customPrice ? `custom price $${pricing.ratePer1000}${svc.kind === "custom" ? " fixed" : "/1000"}` : "",
      discountPct > 0 ? `${discountPct}% discount${pricing.statusPct >= discountPct && pricing.statusPct > 0 ? ` (status ${buyerStatus?.name ?? ""})` : pricing.tierPct >= discountPct && pricing.tierPct > 0 ? " (spent tier)" : " (user)"}` : "",
    ].filter(Boolean).join(", ");
    await logOrderEvent(s(tenant.id), orderId, "created", `${s(svc.name)} x ${qty}; charged $${charge}${priceNotes ? ` (${priceNotes})` : ""}`, userId, q);
    if (instant) await logOrderEvent(s(tenant.id), orderId, "delivered", `${qty} item(s) delivered instantly (${deliveryMode}).`, userId, q);
    await notify(q, s(tenant.id), userId, instant ? "Order delivered" : "Order placed",
      instant ? `${s(svc.name)} × ${qty} delivered — open Orders to see your item(s).` : `${s(svc.name)} × ${qty} — $${charge}`);
    return (await q("SELECT * FROM orders WHERE id=$1", [orderId]))[0];
  });
  // Auto-delivery webhook mode: POST outside the money transaction; the
  // response is delivered, failure refunds in full (see deliverViaWebhook).
  const svcKind = await one("SELECT kind,delivery_mode,delivery_webhook_notify,delivery_webhook_url FROM services WHERE id=$1", [order.service_id]).catch(() => null);
  if (svcKind?.kind === "auto") {
    if (order.status === "pending") return deliverViaWebhook(order, tenant);
    if (svcKind.delivery_webhook_notify && s(svcKind.delivery_webhook_url).trim())
      await notifyDeliveryWebhook(order, tenant).catch(() => {});
    return withDeliveries(order);
  }
  // Submit to provider outside the money transaction. Timeout => needs_review, never auto-resend.
  if (order.status === "pending") return submitOrderToProvider(order, tenant);
  return order;
}

/** Attach delivered item texts to an order row (order detail views). */
export async function withDeliveries(order: Row): Promise<Row> {
  const rows = await query("SELECT item,source,created_at FROM order_deliveries WHERE order_id=$1 ORDER BY position,created_at", [order.id]).catch(() => []);
  return { ...order, delivery_items: rows.map((r) => s(r.item)), deliveries: rows };
}
export async function attachDeliveries(orders: Row[]): Promise<Row[]> {
  if (!orders.length) return orders;
  const rows = await query(`SELECT order_id,item FROM order_deliveries
    WHERE order_id = ANY($1) ORDER BY position,created_at`, [orders.map((o) => s(o.id))]).catch(() => []);
  const byOrder = new Map<string, string[]>();
  for (const r of rows) { const k = s(r.order_id); byOrder.set(k, [...(byOrder.get(k) ?? []), s(r.item)]); }
  return orders.map((o) => ({ ...o, delivery_items: byOrder.get(s(o.id)) ?? [] }));
}

/** Parse an admin delivery-webhook response into item texts. Accepts JSON
 *  {item|items|delivery|deliveries|code|codes|data} or plain text (one item
 *  per line). Returns at most `qty` items; fewer than qty = failed delivery. */
export function parseDeliveryResponse(bodyText: string, qty: number): string[] {
  const text = (bodyText || "").trim();
  if (!text) return [];
  try {
    const j = JSON.parse(text) as Record<string, unknown>;
    if (j && typeof j === "object") {
      for (const key of ["items", "deliveries", "codes", "data", "item", "delivery", "code", "result"]) {
        const v = j[key];
        if (Array.isArray(v)) {
          const items = v.map((x) => (typeof x === "string" ? x : JSON.stringify(x))).map((x) => x.trim()).filter(Boolean);
          if (items.length) return items.slice(0, qty);
        } else if (typeof v === "string" && v.trim()) {
          return v.split(/\r?\n/).map((x) => x.trim()).filter(Boolean).slice(0, qty);
        }
      }
      return [];
    }
  } catch { /* plain text below */ }
  return text.split(/\r?\n/).map((x) => x.trim()).filter(Boolean).slice(0, qty);
}

async function deliveryWebhookPost(svc: Row, payload: Record<string, unknown>): Promise<Response> {
  let secret = "";
  try { secret = svc.delivery_webhook_secret_enc ? decryptSecret(s(svc.delivery_webhook_secret_enc)) : ""; } catch { secret = ""; }
  const body = JSON.stringify(payload);
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (secret) {
    headers["x-delivery-secret"] = secret;
    headers["x-delivery-signature"] = "sha256=" + createHmac("sha256", secret).update(body).digest("hex");
  }
  return fetch(s(svc.delivery_webhook_url), {
    method: "POST", headers, body, signal: AbortSignal.timeout(15000),
  });
}

/** Webhook-mode auto delivery. Exactly once: only the caller that flips
 *  pending -> processing may call the webhook; the order id is sent as the
 *  idempotency key so the admin server can dedupe its side too. On any
 *  failure the customer is refunded in full automatically. */
export async function deliverViaWebhook(order: Row, tenant: Row): Promise<Row> {
  const claimed = await query(`UPDATE orders SET status='processing',updated_at=now()
    WHERE id=$1 AND status='pending' RETURNING *`, [order.id]);
  if (!claimed.length) return withDeliveries((await one("SELECT * FROM orders WHERE id=$1", [order.id])) ?? order);
  const o = claimed[0];
  const svc = await one("SELECT * FROM services WHERE id=$1 AND tenant_id=$2", [o.service_id, tenant.id]);
  const buyer = await one("SELECT email,name FROM users WHERE id=$1", [o.user_id]).catch(() => null);
  const fail = async (reason: string): Promise<Row> => {
    await logOrderEvent(s(tenant.id), s(o.id), "delivery_failed", reason.slice(0, 400));
    const refunded = await refundOrder(s(tenant.id), s(o.id), "full", undefined,
      "Auto delivery failed — full refund. Please try again or contact support.").catch(() => null);
    const ownerId = s(tenant.owner_user_id);
    if (ownerId) await query("INSERT INTO notifications(id,tenant_id,user_id,title,body) VALUES($1,$2,$3,'Auto delivery failed',$4)",
      [id(), tenant.id, ownerId, `${s(o.service_name)} order ${s(o.id).slice(0, 8)}: ${reason.slice(0, 200)} Customer refunded.`]).catch(() => {});
    return withDeliveries(refunded ?? (await one("SELECT * FROM orders WHERE id=$1", [o.id])) ?? o);
  };
  if (!svc || !s(svc.delivery_webhook_url).trim()) return fail("Delivery webhook URL is missing.");
  let items: string[] = [];
  try {
    const res = await deliveryWebhookPost(svc, {
      event: "auto_delivery", order_id: s(o.id), idempotency_key: s(o.id),
      tenant_id: s(tenant.id), panel: s(tenant.slug), service_id: s(o.service_id),
      service_name: s(o.service_name), quantity: Number(o.quantity), charge: s(o.charge),
      link: s(o.link), note: s(o.note), customer_email: s(buyer?.email), customer_name: s(buyer?.name),
    });
    const text = (await res.text()).slice(0, 100000);
    if (!res.ok) return fail(`Delivery webhook returned HTTP ${res.status}.`);
    items = parseDeliveryResponse(text, Number(o.quantity));
  } catch (e) {
    return fail(`Delivery webhook unreachable (${e instanceof Error ? e.message : "error"}).`);
  }
  if (items.length < Number(o.quantity))
    return fail(`Delivery webhook returned ${items.length} item(s) for quantity ${o.quantity}.`);
  await tx(async (q) => {
    const cur = (await q("SELECT status FROM orders WHERE id=$1 FOR UPDATE", [o.id]))[0];
    if (!cur || cur.status !== "processing") return; // already settled elsewhere
    for (let i = 0; i < items.length; i++)
      await q(`INSERT INTO order_deliveries(id,tenant_id,order_id,service_id,user_id,item,source,position)
        VALUES($1,$2,$3,$4,$5,$6,'webhook',$7)`, [id(), tenant.id, o.id, o.service_id, o.user_id, items[i], i]);
    await q("UPDATE orders SET status='completed',remains=0,updated_at=now() WHERE id=$1", [o.id]);
    await logOrderEvent(s(tenant.id), s(o.id), "delivered", `${items.length} item(s) delivered via webhook.`, null, q);
    await notify(q, s(tenant.id), s(o.user_id), "Order delivered",
      `${s(o.service_name)} × ${o.quantity} delivered — open Orders to see your item(s).`);
  });
  return withDeliveries((await one("SELECT * FROM orders WHERE id=$1", [o.id])) ?? o);
}

/** Optional notify POST after an inventory/unlimited delivery. Best-effort:
 *  the delivery already happened; a notify failure never undoes it. */
export async function notifyDeliveryWebhook(order: Row, tenant: Row): Promise<void> {
  const svc = await one("SELECT * FROM services WHERE id=$1 AND tenant_id=$2", [order.service_id, tenant.id]);
  if (!svc || !s(svc.delivery_webhook_url).trim()) return;
  const full = await withDeliveries(order);
  const buyer = await one("SELECT email,name FROM users WHERE id=$1", [order.user_id]).catch(() => null);
  const res = await deliveryWebhookPost(svc, {
    event: "auto_delivery_notify", order_id: s(order.id), idempotency_key: s(order.id),
    tenant_id: s(tenant.id), panel: s(tenant.slug), service_id: s(order.service_id),
    service_name: s(order.service_name), quantity: Number(order.quantity), charge: s(order.charge),
    link: s(order.link), note: s(order.note), customer_email: s(buyer?.email),
    customer_name: s(buyer?.name), delivered_items: full.delivery_items ?? [],
  });
  await logOrderEvent(s(tenant.id), s(order.id), "delivery_webhook_notify",
    `Notify POST ${res.ok ? "ok" : `HTTP ${res.status}`}.`);
}

/** Add inventory items (one per line). Returns how many were added. */
export async function addInventoryItems(tenantId: string, serviceId: string, raw: string): Promise<number> {
  const lines = s(raw).split(/\r?\n/).map((x) => x.trim()).filter(Boolean).slice(0, 5000);
  for (const line of lines)
    await query("INSERT INTO service_inventory(id,tenant_id,service_id,item) VALUES($1,$2,$3,$4)",
      [id(), tenantId, serviceId, line.slice(0, 2000)]);
  return lines.length;
}
export async function inventoryCounts(tenantId: string, serviceId: string) {
  const row = await one(`SELECT
    count(*) FILTER (WHERE status='available')::int AS available,
    count(*) FILTER (WHERE status='delivered')::int AS delivered
    FROM service_inventory WHERE tenant_id=$1 AND service_id=$2`, [tenantId, serviceId]);
  return { available: Number(row?.available ?? 0), delivered: Number(row?.delivered ?? 0) };
}

export async function submitOrderToProvider(order: Row, tenant: Row, override?: { providerId: string; providerServiceId: string; costPer1000?: string }): Promise<Row> {
  const svc = await one("SELECT * FROM services WHERE id=$1", [order.service_id]);
  const providerId = override?.providerId || s(order.provider_id) || s(svc?.provider_id);
  const providerServiceId = override?.providerServiceId || s(svc?.provider_service_id);
  if (!providerId || !providerServiceId) {
    await logOrderEvent(s(tenant.id), s(order.id), "manual", "No provider mapping; waiting for manual fulfilment.");
    return (await one("SELECT * FROM orders WHERE id=$1", [order.id]))!;
  }
  const provider = await one("SELECT * FROM providers WHERE id=$1 AND tenant_id=$2", [providerId, tenant.id]);
  if (!provider || provider.status !== "active") {
    await query("UPDATE orders SET status='needs_review',note=$1,provider_id=$2,updated_at=now() WHERE id=$3",
      ["Provider is disabled or missing. Resend to another provider from Orders.", providerId, order.id]);
    await logOrderEvent(s(tenant.id), s(order.id), "needs_review", "Provider disabled or missing.");
    return (await one("SELECT * FROM orders WHERE id=$1", [order.id]))!;
  }
  try {
    const res = await providerCall(provider, { action: "add", service: providerServiceId, link: s(order.link), quantity: s(order.quantity) });
    const pid = (res as Record<string, unknown>).order;
    if (pid) {
      const cost = override?.costPer1000 != null ? chargeFor(override.costPer1000, Number(order.quantity)) : s(order.cost);
      await query("UPDATE orders SET provider_order_id=$1,provider_id=$2,cost=$3,status='processing',note='',updated_at=now() WHERE id=$4",
        [s(pid), providerId, cost, order.id]);
      await logOrderEvent(s(tenant.id), s(order.id), "provider_submitted", `${s(provider.name)} order #${s(pid)}`);
    } else {
      await query("UPDATE orders SET status='needs_review',provider_id=$1,note=$2,updated_at=now() WHERE id=$3",
        [providerId, `Provider reply: ${JSON.stringify(res).slice(0, 300)}`, order.id]);
      await logOrderEvent(s(tenant.id), s(order.id), "needs_review", `Provider reply without order id: ${JSON.stringify(res).slice(0, 200)}`);
    }
  } catch (e) {
    await query("UPDATE orders SET status='needs_review',provider_id=$1,note=$2,updated_at=now() WHERE id=$3",
      [providerId, `Provider submit failed or timed out (${e instanceof Error ? e.message : "error"}). Not resent automatically — check the provider before retrying.`, order.id]);
    await logOrderEvent(s(tenant.id), s(order.id), "needs_review", e instanceof Error ? e.message : "Provider submit failed");
  }
  return (await one("SELECT * FROM orders WHERE id=$1", [order.id]))!;
}

export async function refundOrder(tenantId: string, orderId: string, mode: "full" | "partial", remains?: number, reason = ""): Promise<Row> {
  return tx(async (q) => {
    const rows = await q("SELECT * FROM orders WHERE id=$1 AND tenant_id=$2 FOR UPDATE", [orderId, tenantId]);
    if (!rows.length) throw new HttpError(404, "Order not found.");
    const o = rows[0];
    if (o.refunded || o.status === "canceled" || o.status === "partial") return o; // exactly once
    const delivered = (await q("SELECT count(*)::int AS c FROM order_deliveries WHERE order_id=$1", [orderId]).catch(() => [{ c: 0 }]))[0];
    if (Number(delivered?.c ?? 0) > 0)
      throw new HttpError(400, "This order was already auto-delivered, so it cannot be canceled or refunded.");
    let refundMicro: bigint;
    if (mode === "partial") {
      const rem = Math.max(0, Math.min(Number(o.quantity), Math.floor(remains ?? 0)));
      refundMicro = (toMicro(s(o.charge)) * BigInt(rem)) / BigInt(Number(o.quantity) || 1);
      await q("UPDATE orders SET status='partial',remains=$1,refunded=true,refund_reason=$2,updated_at=now() WHERE id=$3", [rem, reason, orderId]);
    } else {
      refundMicro = toMicro(s(o.charge));
      await q("UPDATE orders SET status='canceled',remains=quantity,refunded=true,refund_reason=$1,updated_at=now() WHERE id=$2", [reason, orderId]);
    }
    if (refundMicro > 0n) await moveMoney(q, tenantId, s(o.user_id), refundMicro, "refund", `refund:${orderId}`, reason || `Refund for order ${orderId.slice(0, 8)}`);
    await logOrderEvent(tenantId, orderId, mode === "partial" ? "partial_refund" : "canceled_refund",
      `$${fromMicro(refundMicro)} refunded${reason ? `: ${reason}` : ""}`, null, q);
    await notify(q, tenantId, s(o.user_id), "Order refunded", `$${fromMicro(refundMicro)} returned to your balance.`);
    return (await q("SELECT * FROM orders WHERE id=$1", [orderId]))[0];
  });
}

export async function completeOrder(tenantId: string, orderId: string): Promise<Row> {
  const rows = await query("UPDATE orders SET status='completed',remains=0,updated_at=now() WHERE id=$1 AND tenant_id=$2 AND status NOT IN ('completed','canceled','partial') RETURNING *", [orderId, tenantId]);
  if (!rows.length) {
    const o = await one("SELECT * FROM orders WHERE id=$1 AND tenant_id=$2", [orderId, tenantId]);
    if (!o) throw new HttpError(404, "Order not found.");
    return o;
  }
  const o = rows[0];
  await logOrderEvent(tenantId, orderId, "completed", "Order marked completed. No commission is charged.");
  await query("INSERT INTO notifications(id,tenant_id,user_id,title,body) VALUES($1,$2,$3,'Order completed',$4)", [id(), tenantId, o.user_id, s(o.service_name)]);
  return o;
}
// ---- Payments (manual proof + approve; credit exactly once) ----
/** SocPanel-style payment options quote. The customer enters the amount to
 *  credit; Extra Fee (% + fixed) is ADDED to what they pay (payable), and
 *  Payment bonus % credits extra on top of the entered amount. Pure. */
export function paymentQuote(method: Row | null | undefined, amount: number) {
  const feePct = Math.min(100, Math.max(0, Number(method?.fee_pct ?? 0) || 0));
  const feeFixed = Math.max(0, Number(method?.fee_fixed ?? 0) || 0);
  const bonusPct = Math.min(100, Math.max(0, Number(method?.bonus_pct ?? 0) || 0));
  const fee = amount * feePct / 100 + feeFixed;
  const payable = amount + fee;
  const bonus = amount * bonusPct / 100;
  return { feePct, feeFixed, bonusPct, fee, payable, bonus, credit: amount + bonus };
}

export async function approvePayment(tenantId: string, paymentId: string): Promise<Row> {
  return tx(async (q) => {
    const rows = await q("SELECT * FROM payments WHERE id=$1 AND tenant_id=$2 FOR UPDATE", [paymentId, tenantId]);
    if (!rows.length) throw new HttpError(404, "Payment not found.");
    const p = rows[0];
    if (p.status === "approved") return p;
    if (p.status === "rejected") throw new HttpError(400, "This payment was already rejected.");
    const method = (await q("SELECT * FROM payment_methods WHERE tenant_id=$1 AND name=$2", [tenantId, p.method]))[0];
    const grossMicro = toMicro(s(p.amount));
    // v15 payments snapshot payable_amount at checkout: the extra fee was
    // already added to what the customer paid, so the full entered amount
    // credits. Legacy pending payments (no snapshot) keep the old
    // fee-deducted-from-credit behaviour they were created under.
    const hasSnapshot = p.payable_amount != null;
    const feePct = Number(method?.fee_pct ?? 0);
    const feeMicro = hasSnapshot
      ? toMicro(s(p.payable_amount)) - grossMicro
      : feePct > 0 ? (grossMicro * BigInt(Math.round(feePct * 100))) / 10000n : 0n;
    const netMicro = hasSnapshot ? grossMicro : grossMicro - feeMicro;
    if (netMicro <= 0n) throw new HttpError(400, "Payment fee leaves nothing to credit. Check the method fee.");
    await moveMoney(q, tenantId, s(p.user_id), netMicro, "deposit", `payment:${paymentId}`,
      `Add funds via ${s(p.method)}${feeMicro > 0n ? (hasSnapshot ? ` (extra fee $${fromMicro(feeMicro)} paid on top)` : ` (fee $${fromMicro(feeMicro)})`) : ""}`);
    const bonusPct = p.bonus_pct != null ? Number(p.bonus_pct) : Number(method?.bonus_pct ?? 0);
    let bonusNote = "";
    if (bonusPct > 0) {
      const bonusMicro = (netMicro * BigInt(Math.round(bonusPct * 100))) / 10000n;
      if (bonusMicro > 0n) {
        await moveMoney(q, tenantId, s(p.user_id), bonusMicro, "bonus", `payment-bonus:${paymentId}`, `${bonusPct}% deposit bonus via ${s(p.method)}`);
        bonusNote += ` Includes ${bonusPct}% method bonus.`;
      }
    }
    // Deposit promocode (percent or fixed), validated again at approval, credited once.
    const promoCode = s(p.promo_code).trim().toUpperCase();
    if (promoCode) {
      const coupon = (await q("SELECT * FROM coupons WHERE tenant_id=$1 AND code=$2 AND status='active'", [tenantId, promoCode]))[0];
      const prior = (await q("SELECT count(*)::int AS c FROM payments WHERE tenant_id=$1 AND user_id=$2 AND status='approved'", [tenantId, p.user_id]))[0];
      const userUses = coupon ? (await q("SELECT count(*)::int AS c FROM promo_uses WHERE coupon_id=$1 AND user_id=$2", [coupon.id, p.user_id]))[0] : null;
      const valid = coupon && coupon.kind === "deposit_bonus"
        && Number(p.amount) >= Number(coupon.min_amount ?? 0)
        && (!coupon.expires_at || new Date(s(coupon.expires_at)) > new Date())
        && Number(coupon.used_count) < Number(coupon.max_uses)
        && Number(userUses?.c ?? 0) < Math.max(1, Number(coupon.max_per_user ?? 1))
        && (!coupon.first_deposit_only || Number(prior?.c ?? 0) === 0);
      if (valid) {
        const promoMicro = Number(coupon.percent) > 0
          ? (netMicro * BigInt(Math.round(Number(coupon.percent) * 100))) / 10000n
          : toMicro(s(coupon.amount));
        if (promoMicro > 0n) {
          // Redemption row is the exactly-once guard for max-per-user; ledger ref guards money.
          await q("INSERT INTO promo_uses(id,coupon_id,user_id,payment_id) VALUES($1,$2,$3,$4) ON CONFLICT(payment_id) DO NOTHING", [id(), coupon.id, p.user_id, paymentId]);
          await q("UPDATE coupons SET used_count=used_count+1 WHERE id=$1", [coupon.id]);
          await moveMoney(q, tenantId, s(p.user_id), promoMicro, "promo_bonus", `payment-promo:${paymentId}`, `Promocode ${promoCode} deposit bonus`);
          bonusNote += ` Promocode ${promoCode} bonus $${fromMicro(promoMicro)} added.`;
        }
      }
    }
    // Referral bonus to the inviter on this customer's approved deposit.
    const tenant = (await q("SELECT referral_bonus_pct FROM tenants WHERE id=$1", [tenantId]))[0];
    const referralPct = Number(tenant?.referral_bonus_pct ?? 0);
    if (referralPct > 0) {
      const buyer = (await q("SELECT referred_by FROM users WHERE id=$1", [p.user_id]))[0];
      if (buyer?.referred_by) {
        const refMicro = (netMicro * BigInt(Math.round(referralPct * 100))) / 10000n;
        if (refMicro > 0n) {
          const ref = `referral:${paymentId}`;
          const seen = await q("SELECT id FROM ledger WHERE reference=$1", [ref]);
          if (!seen.length) {
            const rows = await q("SELECT affiliate_balance FROM users WHERE id=$1 FOR UPDATE", [buyer.referred_by]);
            const before = toMicro(s(rows[0]?.affiliate_balance ?? "0"));
            const after = before + refMicro;
            await q("UPDATE users SET affiliate_balance=$1 WHERE id=$2", [fromMicro(after), buyer.referred_by]);
            await q(`INSERT INTO ledger(id,tenant_id,user_id,amount,balance_before,balance_after,type,reference,reason)
              VALUES($1,$2,$3,$4,$5,$6,'referral_bonus',$7,$8)`,
              [id(), tenantId, s(buyer.referred_by), fromMicro(refMicro), fromMicro(before),
               fromMicro(after), ref, `${referralPct}% referral bonus from a friend's deposit`]);
            await notify(q, tenantId, s(buyer.referred_by), "Referral bonus",
              `$${fromMicro(refMicro)} added to your affiliate balance from your referral's deposit.`);
          }
        }
      }
    }
    await q("UPDATE payments SET status='approved',fee_amount=$1,reviewed_at=now() WHERE id=$2", [fromMicro(feeMicro), paymentId]);
    await q("UPDATE guest_orders SET status='ready',updated_at=now() WHERE payment_id=$1 AND status='awaiting_payment'", [paymentId]).catch(() => []);
    await notify(q, tenantId, s(p.user_id), "Funds added", `$${fromMicro(netMicro)} credited to your balance.${bonusNote}`);
    return (await q("SELECT * FROM payments WHERE id=$1", [paymentId]))[0];
  });
}

// ---- Drip-feed / subscriptions (real splitting, charged per run) ----
export function splitDrip(totalQuantity: number, runs: number): number[] {
  const total = Math.floor(totalQuantity); const n = Math.floor(runs);
  if (total <= 0 || n <= 0) return [];
  const base = Math.floor(total / n); const extra = total - base * n;
  return Array.from({ length: n }, (_, i) => base + (i < extra ? 1 : 0));
}
export async function createDripOrder(opts: {
  tenant: Row; userId: string; serviceId: string; link: string;
  totalQuantity: number; runs: number; intervalMinutes: number; idempotencyKey: string; note?: string;
}): Promise<Row> {
  const { tenant, userId } = opts;
  if (tenant.status !== "active") throw new HttpError(403, "This panel is currently suspended.");
  if (!opts.link.trim()) throw new HttpError(400, "Enter the link / username for this drip-feed order.");
  const runs = Math.floor(opts.runs); const total = Math.floor(opts.totalQuantity);
  const interval = Math.floor(opts.intervalMinutes);
  if (runs < 2 || runs > 100) throw new HttpError(400, "Runs must be between 2 and 100.");
  if (interval < 5 || interval > 43200) throw new HttpError(400, "Interval must be between 5 minutes and 30 days.");
  const svc = await one("SELECT * FROM services WHERE id=$1 AND tenant_id=$2 AND status='active'", [opts.serviceId, tenant.id]);
  if (!svc) throw new HttpError(404, "Service not found on this panel.");
  if (svc.kind === "custom" || svc.kind === "auto") throw new HttpError(400, "Drip-feed works on standard services, not custom/auto-delivery ones.");
  if (svc.drip_enabled === false) throw new HttpError(400, "Drip-feed is disabled for this service.");
  const parts = splitDrip(total, runs);
  if (parts.some((q) => q < Number(svc.min_qty))) throw new HttpError(400, `Each run must be at least ${svc.min_qty}. Increase total quantity or reduce runs.`);
  if (parts.some((q) => q > Number(svc.max_qty))) throw new HttpError(400, `Each run can be at most ${svc.max_qty}. Reduce total quantity or add runs.`);
  const dup = await one("SELECT * FROM drip_orders WHERE idempotency_key=$1", [opts.idempotencyKey]);
  if (dup) {
    if (s(dup.user_id) !== userId || s(dup.tenant_id) !== s(tenant.id)) throw new HttpError(409, "Idempotency key already used.");
    return dup;
  }
  const dripId = id();
  await query(`INSERT INTO drip_orders(id,tenant_id,user_id,service_id,service_name,link,total_quantity,runs,interval_minutes,idempotency_key,note)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [dripId, tenant.id, userId, svc.id, svc.name, opts.link.trim(), total, runs, interval, opts.idempotencyKey, opts.note || ""]);
  // First run immediately so the customer sees it start; the rest run on schedule via cron.
  await processDripRun(dripId).catch(() => {});
  return (await one("SELECT * FROM drip_orders WHERE id=$1", [dripId]))!;
}
export async function processDripRun(dripId: string): Promise<boolean> {
  const drip = await one("SELECT * FROM drip_orders WHERE id=$1 AND status='active'", [dripId]);
  if (!drip) return false;
  const done = Number(drip.completed_runs); const runs = Number(drip.runs);
  if (done >= runs) { await query("UPDATE drip_orders SET status='completed',updated_at=now() WHERE id=$1", [dripId]); return false; }
  const qty = splitDrip(Number(drip.total_quantity), runs)[done];
  const tenant = await one("SELECT * FROM tenants WHERE id=$1", [drip.tenant_id]);
  if (!tenant) return false;
  try {
    const order = await placeOrder({
      tenant, userId: s(drip.user_id), serviceId: s(drip.service_id), link: s(drip.link),
      quantity: qty, idempotencyKey: `drip:${dripId}:${done}`, note: `Drip-feed run ${done + 1}/${runs}`,
    });
    await query("UPDATE orders SET drip_id=$1 WHERE id=$2", [dripId, order.id]);
    const nextDone = done + 1;
    await query(`UPDATE drip_orders SET completed_runs=$1, delivered_quantity=delivered_quantity+$2,
      status=$3, next_run_at=now() + ($4 || ' minutes')::interval, updated_at=now() WHERE id=$5`,
      [nextDone, qty, nextDone >= runs ? "completed" : "active", Number(drip.interval_minutes), dripId]);
    return true;
  } catch (e) {
    // Insufficient balance etc: pause, notify, never charge partially.
    await query("UPDATE drip_orders SET status='paused',updated_at=now() WHERE id=$1", [dripId]);
    await query("INSERT INTO notifications(id,tenant_id,user_id,title,body) VALUES($1,$2,$3,'Drip-feed paused',$4)",
      [id(), drip.tenant_id, drip.user_id, `${s(drip.service_name)} paused at run ${done + 1}/${runs}: ${e instanceof Error ? e.message : "error"} Add funds and resume from Drip-feed.`]).catch(() => {});
    return false;
  }
}
export async function processDueDrips(limit = 50): Promise<number> {
  const due = await query("SELECT id FROM drip_orders WHERE status='active' AND next_run_at <= now() ORDER BY next_run_at LIMIT $1", [limit]);
  let ran = 0;
  for (const d of due) { if (await processDripRun(s(d.id))) ran++; }
  return ran;
}

// ---- Provider SMM API v2 ----
/** Accept what admins actually paste: bare domain, trailing slash, or full /api/v2. */
export function normalizeProviderUrl(raw: string): string {
  let u = s(raw).trim();
  if (!u) throw new HttpError(400, "Provider API URL is required.");
  if (!/^https?:\/\//i.test(u)) u = "https://" + u;
  let parsed: URL;
  try { parsed = new URL(u); } catch { throw new HttpError(400, "Provider URL is not valid. Paste the full API URL, e.g. https://provider.com/api/v2"); }
  if (!["https:", "http:"].includes(parsed.protocol)) throw new HttpError(400, "Provider URL must start with https://");
  const host = parsed.hostname;
  if (/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1)/.test(host))
    throw new HttpError(400, "Provider URL points to a private address and was blocked.");
  parsed.hash = ""; parsed.search = "";
  let path = parsed.pathname.replace(/\/+$/, "");
  if (!path) path = "/api/v2"; // bare domain pasted
  parsed.pathname = path;
  return parsed.toString().replace(/\/$/, path === "/" ? "/" : "");
}
const IDEMPOTENT_PROVIDER_ACTIONS = new Set(["balance", "services", "status", "refill_status"]);
export async function providerCall(
  provider: Row, params: Record<string, string>,
  opts: { fetchFn?: typeof fetch; timeoutMs?: number } = {},
): Promise<Record<string, unknown>> {
  const url = normalizeProviderUrl(s(provider.url));
  const host = new URL(url).hostname;
  const key = decryptSecret(s(provider.key_enc));
  if (!key) throw new HttpError(400, "Provider API key is missing. Delete this provider and add it again with the key from their API Docs page.");
  const body = new URLSearchParams({ key, ...params }).toString();
  const timeoutMs = opts.timeoutMs ?? 30000;
  const doFetch = opts.fetchFn ?? fetch;
  const attempts = IDEMPOTENT_PROVIDER_ACTIONS.has(params.action || "") ? 2 : 1;
  let lastError: HttpError | null = null;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await doFetch(url, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json", "user-agent": "PanelForge/1.0" },
        body, signal: ctrl.signal,
      });
      const text = await res.text();
      let parsedRes: Record<string, unknown>;
      try { parsedRes = JSON.parse(text) as Record<string, unknown>; }
      catch {
        throw new HttpError(502, res.status === 404
          ? `Provider page not found (HTTP 404) at ${url}. Check the API URL — it usually ends with /api/v2.`
          : `Provider ${host} sent a reply we could not read (HTTP ${res.status}). Check the API URL ends with /api/v2, then try again.`);
      }
      const errText = Array.isArray(parsedRes) ? "" : s((parsedRes as Record<string, unknown>).error);
      if (errText) {
        const friendly = /invalid.*key|incorrect.*key|api key/i.test(errText)
          ? `Provider rejected the API key: "${errText}". Copy the key again from the provider's API Docs page.`
          : `Provider said: ${errText}`;
        await logProviderCall(provider, params, "error", errText);
        throw new HttpError(502, friendly);
      }
      await logProviderCall(provider, params, "ok", `HTTP ${res.status}`);
      return parsedRes;
    } catch (e) {
      if (e instanceof HttpError) throw e;
      const aborted = e instanceof Error && (e.name === "AbortError" || /abort/i.test(e.message));
      lastError = new HttpError(502, aborted
        ? `Provider ${host} took too long to reply (over ${Math.round(timeoutMs / 1000)}s). Their site may be slow — wait a minute and press Test again.`
        : `Could not reach provider ${host}. Check the API URL (${url}) is correct and their site is online, then try again.`);
      if (attempt < attempts) await new Promise((r) => setTimeout(r, 1200));
    } finally { clearTimeout(timer); }
  }
  await logProviderCall(provider, params, "error", lastError?.message || "Provider request failed");
  throw lastError ?? new HttpError(502, "Provider request failed. Try again.");
}
async function logProviderCall(provider: Row, params: Record<string, string>, status: string, detail: string) {
  await query("INSERT INTO provider_logs(id,tenant_id,provider_id,action,status,detail) VALUES($1,$2,$3,$4,$5,$6)",
    [id(), provider.tenant_id ?? null, provider.id ?? null, params.action || "", status, detail.slice(0, 400)]).catch(() => {});
  if (provider.id) await query("UPDATE providers SET last_error=$1 WHERE id=$2",
    [status === "ok" ? "" : detail.slice(0, 300), provider.id]).catch(() => {});
}
export async function importProviderServices(tenant: Row, providerId: string, markupPct: number): Promise<{ count: number; priceRises: { name: string; oldCost: string; newCost: string }[] }> {
  const provider = await one("SELECT * FROM providers WHERE id=$1 AND tenant_id=$2", [providerId, tenant.id]);
  if (!provider) throw new HttpError(404, "Provider not found.");
  const res = await providerCall(provider, { action: "services" });
  const list = Array.isArray(res) ? res : (res as { services?: unknown[] }).services;
  if (!Array.isArray(list)) throw new HttpError(502, "Provider did not return a service list. Check the API URL and key, then import again.");
  // Bulk import: a few chunked queries total, not 3 queries per service
  // (thousands of services over Neon used to time out -> "failed to fetch").
  const valid = (list as Record<string, unknown>[]).filter((raw) =>
    raw.service && raw.name && Number.isFinite(Number(raw.rate)));
  const [existingCats, existingSvcs] = await Promise.all([
    query("SELECT id,name FROM categories WHERE tenant_id=$1", [tenant.id]),
    query("SELECT id,provider_service_id,rate_per_1000,cost_per_1000 FROM services WHERE tenant_id=$1 AND provider_id=$2", [tenant.id, providerId]),
  ]);
  // Free-plan service limit: re-import updates never count, only NEW rows do.
  // Reject the whole import (no partial catalogue) with an upgrade message.
  if (!isPremium(tenant)) {
    const have = new Set(existingSvcs.map((x) => s(x.provider_service_id)));
    const freshIds = new Set(valid.map((raw) => s(raw.service)).filter((pid) => !have.has(pid)));
    await assertServiceCapacity(tenant, freshIds.size);
  }
  const catByName = new Map(existingCats.map((c) => [s(c.name), s(c.id)]));
  const newCatNames = [...new Set(valid.map((raw) => s(raw.category) || "Imported"))]
    .filter((name) => !catByName.has(name));
  for (let i = 0; i < newCatNames.length; i += 200) {
    const chunk = newCatNames.slice(i, i + 200);
    const values = chunk.map((_, j) => `($${j * 3 + 1},$${j * 3 + 2},$${j * 3 + 3})`).join(",");
    const params: unknown[] = [];
    for (const name of chunk) { const cid = id(); catByName.set(name, cid); params.push(cid, tenant.id, name); }
    await query(`INSERT INTO categories(id,tenant_id,name) VALUES ${values} ON CONFLICT DO NOTHING`, params);
  }
  const existingByPid = new Map(existingSvcs.map((x) => [s(x.provider_service_id), x]));
  const priceRises: { name: string; oldCost: string; newCost: string }[] = [];
  type InsertRow = [string, string, string, string, string, string, number, number, boolean, boolean, string];
  type UpdateRow = [string, string, string, string, string, number, number, boolean, boolean, string];
  const inserts: InsertRow[] = []; const updates: UpdateRow[] = [];
  for (const raw of valid) {
    const cost = Number(raw.rate);
    const catId = catByName.get(s(raw.category) || "Imported")!;
    const rate = (cost * (1 + markupPct / 100)).toFixed(6);
    const refill = raw.refill === true || s(raw.refill).toLowerCase() === "true";
    const cancel = raw.cancel === true || s(raw.cancel).toLowerCase() === "true";
    const existing = existingByPid.get(s(raw.service));
    if (existing) {
      const oldCost = Number(existing.cost_per_1000);
      const rose = cost > oldCost + 0.0000005;
      if (rose) priceRises.push({ name: s(raw.name), oldCost: oldCost.toFixed(6), newCost: cost.toFixed(6) });
      // Price-rise protection: update cost, keep old selling price, warn admin.
      updates.push([s(existing.id), catId, s(raw.name), rose ? s(existing.rate_per_1000) : rate,
        cost.toFixed(6), Number(raw.min) || 10, Number(raw.max) || 100000, refill, cancel,
        s(raw.type) || "default"]);
    } else {
      inserts.push([id(), catId, s(raw.name), rate, cost.toFixed(6), s(raw.service),
        Number(raw.min) || 10, Number(raw.max) || 100000, refill, cancel, s(raw.type) || "default"]);
    }
  }
  for (let i = 0; i < inserts.length; i += 100) {
    const chunk = inserts.slice(i, i + 100);
    const values = chunk.map((_, j) => {
      const b = j * 13;
      return `(${Array.from({ length: 13 }, (_, k) => `$${b + k + 1}`).join(",")})`;
    }).join(",");
    const params: unknown[] = [];
    for (const [sid, catId, name, rate, cost, pid, min, max, refill, cancel, type] of chunk)
      params.push(sid, tenant.id, catId, providerId, pid, name, rate, cost, min, max, refill, cancel, type);
    await query(`INSERT INTO services(id,tenant_id,category_id,provider_id,provider_service_id,name,rate_per_1000,cost_per_1000,min_qty,max_qty,refill_enabled,cancel_enabled,service_type)
      VALUES ${values}`, params);
  }
  for (let i = 0; i < updates.length; i += 100) {
    const chunk = updates.slice(i, i + 100);
    const values = chunk.map((_, j) => {
      const b = j * 10;
      return `($${b + 1}::text,$${b + 2}::text,$${b + 3}::text,$${b + 4}::numeric,$${b + 5}::numeric,$${b + 6}::int,$${b + 7}::int,$${b + 8}::boolean,$${b + 9}::boolean,$${b + 10}::text)`;
    }).join(",");
    const params: unknown[] = [];
    for (const [sid, catId, name, rate, cost, min, max, refill, cancel, type] of chunk)
      params.push(sid, catId, name, rate, cost, min, max, refill, cancel, type);
    await query(`UPDATE services sv SET category_id=v.cat, name=v.name, rate_per_1000=v.rate,
        cost_per_1000=v.cost, min_qty=v.min, max_qty=v.max, refill_enabled=v.refill,
        cancel_enabled=v.cancel, service_type=v.type
      FROM (VALUES ${values}) AS v(id,cat,name,rate,cost,min,max,refill,cancel,type)
      WHERE sv.id=v.id`, params);
  }
  await query("UPDATE providers SET last_checked_at=now() WHERE id=$1", [providerId]).catch(() => {});
  return { count: valid.length, priceRises };
}
export const PROVIDER_STATUS: Record<string, string> = {
  Pending: "pending", "In progress": "in_progress", Processing: "processing",
  Completed: "completed", Partial: "partial", Canceled: "canceled", Cancelled: "canceled",
  Failed: "failed", Error: "failed",
};
export async function syncOrderFromProvider(order: Row): Promise<Row> {
  if (!order.provider_order_id) return order;
  const svc = await one("SELECT provider_id FROM services WHERE id=$1", [order.service_id]);
  const providerId = s(order.provider_id) || s(svc?.provider_id);
  if (!providerId) return order;
  const provider = await one("SELECT * FROM providers WHERE id=$1 AND tenant_id=$2", [providerId, order.tenant_id]);
  if (!provider) return order;
  const res = await providerCall(provider, { action: "status", order: s(order.provider_order_id) });
  const mapped = PROVIDER_STATUS[s(res.status)];
  if (!mapped) return order;
  if (mapped === "completed") return completeOrder(s(order.tenant_id), s(order.id));
  // Provider-canceled orders have always auto-refunded in full (refundOrder
  // is exactly-once). Provider-"failed" orders only auto-refund when the
  // tenant enabled cancelFailedAuto; otherwise they wait for admin review.
  if (mapped === "canceled") return refundOrder(s(order.tenant_id), s(order.id), "full", undefined, "Provider canceled the order");
  if (mapped === "failed") {
    const tenant = await one("SELECT service_settings_json FROM tenants WHERE id=$1", [order.tenant_id]);
    if (parseServiceSettings(tenant?.service_settings_json).cancelFailedAuto)
      return refundOrder(s(order.tenant_id), s(order.id), "full", undefined, "Provider failed the order (auto-cancel on)");
    await query(`UPDATE orders SET status='needs_review',note=$1,updated_at=now()
      WHERE id=$2 AND status NOT IN ('completed','canceled','partial')`,
      [`Provider reported: ${s(res.status)}. Enable "auto-cancel failed orders" or cancel/refund manually.`, order.id]);
    await logOrderEvent(s(order.tenant_id), s(order.id), "provider_failed", `Provider status: ${s(res.status)} (auto-cancel off)`);
    return (await one("SELECT * FROM orders WHERE id=$1", [order.id]))!;
  }
  if (mapped === "partial") return refundOrder(s(order.tenant_id), s(order.id), "partial", Number(res.remains) || 0);
  await query(`UPDATE orders SET status=$1,
      start_count=COALESCE($2,start_count), remains=COALESCE($3,remains), updated_at=now() WHERE id=$4`,
    [mapped, res.start_count != null ? Number(res.start_count) : null, res.remains != null ? Number(res.remains) : null, order.id]);
  await logOrderEvent(s(order.tenant_id), s(order.id), "provider_sync", `Provider status: ${s(res.status)}`);
  return (await one("SELECT * FROM orders WHERE id=$1", [order.id]))!;
}

// ---- Currency rates (open.er-api.com, last-good fallback, never hardcoded) ----
export async function getRates(): Promise<{ rates: Record<string, number>; fetched_at: string | null; stale: boolean }> {
  const cached = await query("SELECT code, rate, fetched_at FROM currency_rates");
  const newest = cached.reduce<string | null>((acc, r) => (!acc || s(r.fetched_at) > acc ? s(r.fetched_at) : acc), null);
  const fresh = newest && Date.now() - new Date(newest).getTime() < 12 * 3600 * 1000;
  if (!fresh) {
    try {
      const res = await fetch("https://open.er-api.com/v6/latest/USD", { signal: AbortSignal.timeout(8000) });
      const data = (await res.json()) as { result?: string; rates?: Record<string, number> };
      if (data.result === "success" && data.rates) {
        const entries = Object.entries(data.rates);
        for (let i = 0; i < entries.length; i += 100) {
          const chunk = entries.slice(i, i + 100);
          const values = chunk.map((_, j) => `($${j * 2 + 1},$${j * 2 + 2},now())`).join(",");
          await query(`INSERT INTO currency_rates(code,rate,fetched_at) VALUES ${values}
            ON CONFLICT(code) DO UPDATE SET rate=EXCLUDED.rate,fetched_at=now()`,
            chunk.flatMap(([code, rate]) => [code, rate]));
        }
        return { rates: data.rates, fetched_at: new Date().toISOString(), stale: false };
      }
    } catch { /* fall through to last good */ }
  }
  const rates: Record<string, number> = { USD: 1 };
  for (const r of cached) rates[s(r.code)] = Number(r.rate);
  return { rates, fetched_at: newest, stale: !fresh };
}

// ---- Custom domain verification (real DNS check, honest status) ----
export async function verifyDomain(tenant: Row): Promise<{ verified: boolean; detail: string }> {
  const domain = s(tenant.custom_domain);
  if (!domain) throw new HttpError(400, "Add a custom domain first.");
  const { resolveTxt, resolveCname } = await import("node:dns/promises");
  const expectedTxt = `panelforge-verify=${s(tenant.domain_token)}`;
  let txtOk = false; let cnameOk = false; const notes: string[] = [];
  try {
    const txt = await resolveTxt(`_panelforge.${domain}`);
    txtOk = txt.flat().join("").includes(expectedTxt);
    notes.push(txtOk ? "TXT record found." : "TXT record found but value does not match.");
  } catch { notes.push("TXT record not found yet (DNS can take time)."); }
  try {
    const cname = await resolveCname(domain);
    cnameOk = cname.length > 0;
    notes.push(`CNAME points to ${cname.join(", ")}.`);
  } catch { notes.push("No CNAME found yet."); }
  const verified = txtOk && cnameOk;
  await query("UPDATE tenants SET domain_status=$1 WHERE id=$2", [verified ? "verified" : "pending", tenant.id]);
  return { verified, detail: notes.join(" ") };
}
export { encryptSecret };

// ---- Popup body HTML sanitiser + input validation (v12) ----
// Tenant admins write rich-text pop-ups; customers render the body as HTML,
// so the server strips everything except a small formatting allow-list:
// b/strong, i/em, u, s, code, a, img, ul/ol/li, p, div, span, br, font and a
// limited set of inline styles. script/style/iframe/object/embed (and other
// active-content containers) are removed with their contents, on* handlers
// and javascript:/data:text/html URLs never survive.
const POPUP_ALLOWED_TAGS = new Set(["b", "strong", "i", "em", "u", "s", "code", "a", "img",
  "ul", "ol", "li", "p", "div", "span", "br", "font"]);
const POPUP_DROP_CONTENT_TAGS = new Set(["script", "style", "iframe", "object", "embed",
  "svg", "math", "template", "noscript", "form", "head", "title", "textarea", "select",
  "video", "audio", "canvas", "frameset", "frame", "applet"]);
const POPUP_VOID_TAGS = new Set(["br", "img", "embed", "link", "meta", "base", "input", "hr", "source", "track", "wbr", "col"]);
const POPUP_STYLE_PROPS = new Set(["color", "background-color", "font-size", "font-weight",
  "font-style", "text-decoration", "text-align", "line-height"]);
const decodeHtmlEntities = (v: string): string => v
  .replace(/&#x([0-9a-fA-F]+);?/g, (_m, h: string) => String.fromCodePoint(parseInt(h, 16) || 0))
  .replace(/&#(\d+);?/g, (_m, d: string) => String.fromCodePoint(parseInt(d, 10) || 0))
  .replace(/&(amp|lt|gt|quot|apos|nbsp|colon|tab|newline);/gi, (_m, n: string) =>
    ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0", colon: ":", tab: "\t", newline: "\n" } as Record<string, string>)[n.toLowerCase()] ?? _m);
const escapeHtmlText = (v: string): string => v
  .replace(/&(?!(?:#\d+|#x[0-9a-fA-F]+|[a-zA-Z][a-zA-Z0-9]+);)/g, "&amp;")
  .replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escapeHtmlAttr = (v: string): string => v
  .replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
function safePopupUrl(raw: string, kind: "href" | "src"): string | null {
  // Decode entities and drop control/space chars first so obfuscated schemes
  // (&#106;avascript:, java\tscript:) are judged as the browser would see them.
  const url = decodeHtmlEntities(raw).replace(/[\u0000-\u0020\u007f]/g, "");
  if (!url || url.startsWith("\\")) return null;
  const scheme = url.match(/^([a-z][a-z0-9+.-]*):/i)?.[1]?.toLowerCase();
  if (scheme) {
    if (kind === "href" && ["http", "https", "mailto", "tel"].includes(scheme)) return url;
    if (kind === "src" && ["http", "https"].includes(scheme)) return url;
    if (kind === "src" && scheme === "data" && /^data:image\/(?:png|jpe?g|gif|webp);base64,[a-z0-9+/=]+$/i.test(url)) return url;
    return null;
  }
  return url; // relative path, /path, #anchor, ?query or //host
}
function safePopupStyle(raw: string): string {
  const out: string[] = [];
  for (const decl of decodeHtmlEntities(raw).split(";")) {
    const idx = decl.indexOf(":");
    if (idx < 0) continue;
    const prop = decl.slice(0, idx).trim().toLowerCase();
    const value = decl.slice(idx + 1).trim();
    if (!POPUP_STYLE_PROPS.has(prop) || !value) continue;
    if (/url\s*\(|expression|javascript:|behavior|-moz-binding|[<>"'\\]/i.test(value)) continue;
    if (!/^[a-zA-Z0-9#(),.%+\- ]+$/.test(value)) continue;
    out.push(`${prop}: ${value}`);
  }
  return out.join("; ");
}
const safePopupColor = (raw: string): string | null => {
  const v = decodeHtmlEntities(raw).trim();
  return /^(?:#[0-9a-fA-F]{3,8}|[a-zA-Z]{1,30}|(?:rgb|rgba|hsl|hsla)\([0-9.,%\s/]+\))$/.test(v) ? v : null;
};
export function sanitizePopupHtml(input: unknown): string {
  const html = s(input);
  let out = "";
  const stack: string[] = [];
  let dropTag = ""; let dropDepth = 0;
  let i = 0;
  while (i < html.length) {
    const lt = html.indexOf("<", i);
    if (lt < 0) { if (!dropTag) out += escapeHtmlText(html.slice(i)); break; }
    if (lt > i && !dropTag) out += escapeHtmlText(html.slice(i, lt));
    if (html.startsWith("<!--", lt)) {
      const end = html.indexOf("-->", lt + 4);
      i = end < 0 ? html.length : end + 3;
      continue;
    }
    const tagMatch = html.slice(lt).match(/^<(\/?)([a-zA-Z][a-zA-Z0-9-]*)/);
    if (!tagMatch) { if (!dropTag) out += "&lt;"; i = lt + 1; continue; }
    // Scan to the closing '>' respecting quoted attribute values.
    let j = lt + tagMatch[0].length; let quote = "";
    while (j < html.length) {
      const c = html[j];
      if (quote) { if (c === quote) quote = ""; }
      else if (c === '"' || c === "'") quote = c;
      else if (c === ">") break;
      j++;
    }
    if (j >= html.length) { if (!dropTag) out += escapeHtmlText(html.slice(lt)); break; }
    const rawAttrs = html.slice(lt + tagMatch[0].length, j);
    const closing = tagMatch[1] === "/";
    const tag = tagMatch[2].toLowerCase();
    const selfClosing = /\/\s*$/.test(rawAttrs) || POPUP_VOID_TAGS.has(tag);
    i = j + 1;
    if (dropTag) {
      if (tag === dropTag && !POPUP_VOID_TAGS.has(tag)) {
        if (closing) { dropDepth--; if (dropDepth <= 0) dropTag = ""; }
        else if (!selfClosing) dropDepth++;
      }
      continue;
    }
    if (POPUP_DROP_CONTENT_TAGS.has(tag)) {
      if (!closing && !selfClosing) { dropTag = tag; dropDepth = 1; }
      continue;
    }
    if (!POPUP_ALLOWED_TAGS.has(tag)) continue; // unwrap: keep inner text/children
    if (closing) {
      const at = stack.lastIndexOf(tag);
      if (at < 0) continue; // stray closer
      while (stack.length > at) out += `</${stack.pop()}>`;
      continue;
    }
    const attrs = new Map<string, string>();
    for (const m of rawAttrs.matchAll(/([a-zA-Z_:][a-zA-Z0-9_:\-.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g))
      if (!attrs.has(m[1].toLowerCase())) attrs.set(m[1].toLowerCase(), m[2] ?? m[3] ?? m[4] ?? "");
    const parts: string[] = [];
    const style = attrs.has("style") ? safePopupStyle(attrs.get("style")!) : "";
    if (style) parts.push(`style="${escapeHtmlAttr(style)}"`);
    if ((tag === "p" || tag === "div") && /^(?:left|center|right|justify)$/.test(attrs.get("align") ?? ""))
      parts.push(`align="${attrs.get("align")}"`);
    if (tag === "a") {
      const href = attrs.has("href") ? safePopupUrl(attrs.get("href")!, "href") : null;
      if (href) parts.push(`href="${escapeHtmlAttr(href)}"`);
      if (attrs.get("target") === "_blank") parts.push(`target="_blank"`, `rel="noopener noreferrer"`);
      const title = decodeHtmlEntities(attrs.get("title") ?? "").trim().slice(0, 200);
      if (title) parts.push(`title="${escapeHtmlAttr(title)}"`);
    }
    if (tag === "img") {
      const src = attrs.has("src") ? safePopupUrl(attrs.get("src")!, "src") : null;
      if (!src) continue; // an image with an unsafe/missing src is dropped whole
      parts.push(`src="${escapeHtmlAttr(src)}"`);
      const alt = decodeHtmlEntities(attrs.get("alt") ?? "").trim().slice(0, 200);
      parts.push(`alt="${escapeHtmlAttr(alt)}"`);
      for (const dim of ["width", "height"]) {
        const v = Number(attrs.get(dim));
        if (Number.isInteger(v) && v > 0 && v <= 2000) parts.push(`${dim}="${v}"`);
      }
    }
    if (tag === "font") {
      const color = attrs.has("color") ? safePopupColor(attrs.get("color")!) : null;
      if (color) parts.push(`color="${escapeHtmlAttr(color)}"`);
      if (/^[1-7]$/.test(attrs.get("size") ?? "")) parts.push(`size="${attrs.get("size")}"`);
      const face = decodeHtmlEntities(attrs.get("face") ?? "").trim();
      if (/^[a-zA-Z0-9 ,\-]{1,80}$/.test(face)) parts.push(`face="${escapeHtmlAttr(face)}"`);
    }
    out += `<${tag}${parts.length ? " " + parts.join(" ") : ""}>`;
    if (POPUP_VOID_TAGS.has(tag)) continue;
    if (selfClosing) { out += `</${tag}>`; continue; }
    stack.push(tag);
  }
  while (stack.length) out += `</${stack.pop()}>`;
  return out.trim();
}

export const POPUP_KINDS = ["standard", "service", "promo"] as const;
export type PopupKind = typeof POPUP_KINDS[number];
export type NormalizedPopup = {
  title: string; body: string; target: string; enabled: boolean;
  startsAt: string | null; endsAt: string | null;
  icon: string; kind: PopupKind; serviceIds: string; discountPct: number;
  promoCode: string; onlyCustomers: boolean;
};
/** Validate + normalise a pop-up add/update payload (camelCase or snake_case
 *  keys). Body HTML is sanitised here so every write path stores safe HTML. */
export function normalizePopupInput(input: Record<string, unknown>,
  opts: { enabledDefault?: boolean } = {}): NormalizedPopup {
  const pick = (...keys: string[]) => {
    for (const k of keys) if (input[k] !== undefined) return input[k];
    return undefined;
  };
  const asBool = (v: unknown) => v === true || v === 1 || v === "1" || v === "true";
  const title = s(input.title).trim().slice(0, 200);
  if (!title) throw new HttpError(400, "Pop-up title required.");
  const kindRaw = s(pick("kind")).trim().toLowerCase();
  const kind = (kindRaw || "standard") as PopupKind;
  if (!POPUP_KINDS.includes(kind))
    throw new HttpError(400, "Pop-up kind must be standard, service or promo.");
  const discountRaw = pick("discountPct", "discount_pct", "discount");
  const discountPct = discountRaw === undefined || discountRaw === "" ? 0 : Number(discountRaw);
  if (!Number.isFinite(discountPct) || discountPct < 0 || discountPct > 90)
    throw new HttpError(400, "Pop-up discount must be between 0 and 90%.");
  const serviceRaw = pick("serviceIds", "service_ids", "serviceId", "service_id");
  const serviceList = Array.isArray(serviceRaw) ? serviceRaw
    : s(serviceRaw).split(/[,\n]/);
  const serviceIds = [...new Set(serviceList.map((x) => s(x).trim().slice(0, 100)).filter(Boolean))]
    .slice(0, 50).join(",");
  const promoCode = s(pick("promoCode", "promo_code")).trim().toUpperCase().slice(0, 64);
  if (kind === "promo" && !promoCode)
    throw new HttpError(400, "Promo pop-ups need a promo code.");
  if (kind === "service" && !serviceIds && discountPct <= 0)
    throw new HttpError(400, "Service pop-ups need at least one service ID or a discount above 0%.");
  const dateOrNull = (v: unknown, label: string): string | null => {
    if (v === undefined || v === null || s(v).trim() === "") return null;
    const d = new Date(s(v));
    if (Number.isNaN(d.getTime())) throw new HttpError(400, `Pop-up ${label} date is invalid.`);
    return d.toISOString();
  };
  const enabledRaw = pick("enabled");
  return {
    title,
    body: sanitizePopupHtml(s(input.body).slice(0, 20000)),
    target: ["all", "guest", "customer"].includes(s(input.target)) ? s(input.target) : "all",
    enabled: enabledRaw === undefined ? (opts.enabledDefault ?? true) : asBool(enabledRaw),
    startsAt: dateOrNull(pick("startsAt", "starts_at"), "start"),
    endsAt: dateOrNull(pick("endsAt", "ends_at"), "end"),
    icon: s(pick("icon")).trim().replace(/[<>"']/g, "").slice(0, 500),
    kind, serviceIds,
    discountPct: Math.round(discountPct * 10000) / 10000,
    promoCode,
    onlyCustomers: asBool(pick("onlyCustomers", "only_customers")),
  };
}

// ---- Pop-ups manager (targeted, scheduled, stats) ----
export async function activePopup(tenant: Row, target: "guest" | "customer"): Promise<Row | null> {
  // only_customers pop-ups are for signed-in customers only: the guest query
  // excludes them outright, the customer query may return them.
  const rows = await query(`SELECT id,title,body,target,icon,kind,service_ids,discount_pct,promo_code,only_customers FROM popups
    WHERE tenant_id=$1 AND enabled=true AND (target='all' OR target=$2)
      ${target === "guest" ? "AND only_customers=false" : ""}
      AND (starts_at IS NULL OR starts_at <= now()) AND (ends_at IS NULL OR ends_at >= now())
    ORDER BY created_at DESC LIMIT 1`, [tenant.id, target]).catch(() => []);
  if (rows.length) {
    const r = rows[0];
    // Sanitise on read too: rows written before v12 stored raw body text.
    return { ...r, body: sanitizePopupHtml(r.body),
      icon: r.icon || "", kind: r.kind || "standard",
      service_ids: r.service_ids || "", serviceIds: r.service_ids || "",
      discount_pct: Number(r.discount_pct ?? 0), discountPct: Number(r.discount_pct ?? 0),
      promo_code: r.promo_code || "", promoCode: r.promo_code || "",
      only_customers: Boolean(r.only_customers), onlyCustomers: Boolean(r.only_customers) };
  }
  // Legacy single pop-up from earlier v2 keeps working until manager rows exist.
  if (isPopupActive(tenant)) return { id: null, title: tenant.popup_title,
    body: sanitizePopupHtml(tenant.popup_body), target: "all",
    icon: "", kind: "standard", service_ids: "", serviceIds: "",
    discount_pct: 0, discountPct: 0, promo_code: "", promoCode: "",
    only_customers: false, onlyCustomers: false };
  return null;
}

// ---- Gateway config (encrypted JSON on payment_methods.config_enc) ----
export function gatewayConfig(method: Row | null | undefined): Record<string, string> {
  if (!method?.config_enc) return {};
  try { return JSON.parse(decryptSecret(s(method.config_enc))) as Record<string, string>; }
  catch { return {}; }
}
/** Supported gateways. `instant` = hosted checkout with automatic credit on
 *  verified callback/webhook. Others collect proof for admin approval unless
 *  signed-form keys are saved (jazzcash/payfast/easypaisa). */
export const GATEWAYS: Record<string, { label: string; instant: boolean; instructions: string; configKeys: string[]; docsUrl?: string; callbackRequired?: boolean; credentialFields?: { key: string; label: string; secret?: boolean; hint?: string }[] }> = {
  manual: { label: "Manual (bank / wallet transfer)", instant: false, configKeys: [], credentialFields: [],
    instructions: "1) Write your account details. 2) Customer pays and submits proof. 3) You approve in Transactions." },
  custom: { label: "Custom / other", instant: false, configKeys: [], credentialFields: [],
    instructions: "1) Write your payment details. 2) Customer pays and submits proof. 3) You approve in Transactions." },
  stripe: { label: "Stripe (card)", instant: true, configKeys: ["secretKey", "webhookSecret"],
    docsUrl: "https://docs.stripe.com/api/checkout/sessions/create", credentialFields: [{key:"secretKey",label:"Secret key (sk_live_…)",secret:true},{key:"webhookSecret",label:"Webhook signing secret (whsec_…)",secret:true}],
    instructions: "1) Stripe → Developers → API keys: copy the live secret key. 2) Developers → Webhooks: add the Webhook URL below, then paste its signing secret here." },
  paypal: { label: "PayPal", instant: true, configKeys: ["clientId", "clientSecret", "webhookId"],
    docsUrl: "https://developer.paypal.com/api/orders/v2/", credentialFields: [{key:"clientId",label:"Client ID"},{key:"clientSecret",label:"Client Secret",secret:true},{key:"webhookId",label:"Webhook ID"}],
    instructions: "1) developer.paypal.com → Apps & Credentials (Live): copy Client ID + Secret. 2) Add a webhook with the Webhook URL below and paste its Webhook ID here." },
  crypto_gateway: { label: "Crypto (NOWPayments)", instant: true, configKeys: ["apiKey", "ipnSecret"],
    docsUrl: "https://documenter.getpostman.com/view/7907941/2s93JusNJt", credentialFields: [{key:"apiKey",label:"API key",secret:true},{key:"ipnSecret",label:"IPN secret key",secret:true}],
    instructions: "1) NOWPayments → Store settings: copy the API key + IPN secret. 2) Paste both here and save. The Webhook URL is sent automatically with each invoice." },
  cryptomus: { label: "Cryptomus (crypto)", instant: true, configKeys: ["merchantId", "apiKey"],
    docsUrl: "https://doc.cryptomus.com/merchant-api/payments/creating-invoice", credentialFields: [{key:"merchantId",label:"Merchant UUID"},{key:"apiKey",label:"Payment API key",secret:true}],
    instructions: "1) Cryptomus → your merchant: copy the Merchant UUID + payment API key. 2) Paste both here and save." },
  razorpay: { label: "Razorpay", instant: true, configKeys: ["keyId", "secretKey", "webhookSecret", "currency"],
    docsUrl: "https://razorpay.com/docs/payments/payment-links/", credentialFields: [{key:"keyId",label:"Key ID (rzp_live_…)"},{key:"secretKey",label:"Key Secret",secret:true},{key:"webhookSecret",label:"Webhook Secret",secret:true},{key:"currency",label:"Currency (e.g. INR, USD)"},{key:"fxRate",label:"fxRate override (optional, auto if blank)",hint:"Leave blank — live rate is fetched automatically. Fill only to override."}],
    instructions: "1) Razorpay → Settings → API Keys: copy the live Key ID + Key Secret. 2) Settings → Webhooks: add the Webhook URL below and paste its secret here." },
  easypaisa: { label: "Easypaisa", instant: false, callbackRequired: true, configKeys: ["storeId", "hashKey", "fxRate"],
    docsUrl: "https://easypaisa.com.pk/business/",
    credentialFields: [{key:"storeId",label:"Store ID"},{key:"hashKey",label:"Hash Key (16 characters)",secret:true},{key:"fxRate",label:"fxRate override (optional, auto if blank)",hint:"Leave blank — live rate is fetched automatically. Fill only to override."}],
    instructions: "1) Easypaisa merchant portal: copy Store ID + Hash Key. 2) Paste the Callback URL below as the post-back URL in the portal. Payments stay pending until you approve them (Easypaisa sends no signed confirmation)." },
  jazzcash: { label: "JazzCash", instant: false, callbackRequired: true, configKeys: ["merchantId", "password", "integritySalt", "fxRate"],
    docsUrl: "https://www.jazzcash.com.pk/business/",
    credentialFields: [{key:"merchantId",label:"Merchant ID (pp_MerchantID)"},{key:"password",label:"Password (pp_Password)",secret:true},{key:"integritySalt",label:"Integrity Salt",secret:true},{key:"fxRate",label:"fxRate override (optional, auto if blank)",hint:"Leave blank — live rate is fetched automatically. Fill only to override."}],
    instructions: "1) JazzCash merchant portal: copy Merchant ID, Password + Integrity Salt. 2) Paste the Callback URL below as the return URL in the portal." },
  payfast: { label: "PayFast", instant: false, configKeys: ["merchantId", "securedKey", "fxRate"],
    docsUrl: "https://gopayfast.com/docs/", credentialFields: [{key:"merchantId",label:"MERCHANT_ID"},{key:"securedKey",label:"SECURED_KEY",secret:true},{key:"fxRate",label:"fxRate override (optional, auto if blank)",hint:"Leave blank — live rate is fetched automatically. Fill only to override."}],
    instructions: "1) PayFast merchant account: copy MERCHANT_ID + SECURED_KEY. 2) Paste both here and save." },
  binance_pay: { label: "Binance Pay", instant: true, configKeys: ["apiKey", "secretKey", "currency"],
    docsUrl: "https://developers.binance.com/docs/binance-pay/api-order-create-v2", credentialFields: [{key:"apiKey",label:"API Key (Certificate SN)"},{key:"secretKey",label:"API Secret",secret:true},{key:"currency",label:"Currency (e.g. USDT, USD)"}],
    instructions: "1) Binance Merchant → API Keys: copy the API Key + API Secret. 2) Paste both here and save." },
  moonpay: { label: "MoonPay", instant: true, configKeys: ["publishableKey", "secretKey", "webhookSecret", "walletAddress", "currency"],
    docsUrl: "https://dev.moonpay.com/widget/on-ramp/customization/url-signing", credentialFields: [{key:"publishableKey",label:"Publishable key (pk_live_…)"},{key:"secretKey",label:"Secret key (sk_live_…)",secret:true},{key:"webhookSecret",label:"Webhook key",secret:true},{key:"walletAddress",label:"Wallet address (receives crypto)"},{key:"currency",label:"Crypto currency code (e.g. usdt, btc, eth)"}],
    instructions: "1) MoonPay → Developers: copy the live publishable + secret key and webhook key. 2) Add the Webhook URL below in MoonPay, then paste your wallet address here." },
  coingate: { label: "CoinGate", instant: true, configKeys: ["apiKey", "currency"],
    docsUrl: "https://developer.coingate.com/docs/create-order", credentialFields: [{key:"apiKey",label:"API token",secret:true},{key:"currency",label:"Receive currency (e.g. USDT, BTC, EUR)"}],
    instructions: "1) CoinGate → API: copy the API token. 2) Paste it here and save." },
  cashfree: { label: "Cashfree (UPI / cards)", instant: true, configKeys: ["clientId", "secretKey", "currency", "fxRate"],
    docsUrl: "https://www.cashfree.com/docs/payments/online/web/redirect", credentialFields: [{key:"clientId",label:"x-client-id (App ID)"},{key:"secretKey",label:"x-client-secret (Secret Key)",secret:true},{key:"currency",label:"Currency (INR)"},{key:"fxRate",label:"fxRate override (optional, auto if blank)",hint:"Leave blank — live rate is fetched automatically. Fill only to override."}],
    instructions: "1) Cashfree → Developers → API Keys: copy x-client-id + x-client-secret. 2) Whitelist this panel domain in Cashfree, then save here." },
  flutterwave: { label: "Flutterwave", instant: true, configKeys: ["secretKey", "webhookSecret", "currency", "fxRate"],
    docsUrl: "https://developer.flutterwave.com/docs/collections-inflow/flutterwave-standard", credentialFields: [{key:"secretKey",label:"Secret Key (FLWSECK_…)",secret:true},{key:"webhookSecret",label:"Webhook secret hash",secret:true},{key:"currency",label:"Currency (e.g. USD, NGN, KES)"},{key:"fxRate",label:"fxRate override (optional, auto if blank)",hint:"Leave blank — live rate is fetched automatically. Fill only to override."}],
    instructions: "1) Flutterwave → Settings → API Keys: copy the Secret Key. 2) Settings → Webhooks: paste the Webhook URL below and set the same secret hash here." },
  paystack: { label: "Paystack", instant: true, configKeys: ["secretKey", "currency", "fxRate"],
    docsUrl: "https://docs-v2.paystack.com/api/transaction/", credentialFields: [{key:"secretKey",label:"Secret Key (sk_live_…)",secret:true},{key:"currency",label:"Currency (e.g. NGN, GHS, ZAR, USD)"},{key:"fxRate",label:"fxRate override (optional, auto if blank)",hint:"Leave blank — live rate is fetched automatically. Fill only to override."}],
    instructions: "1) Paystack → Settings → API Keys: copy the live Secret Key. 2) Settings → Webhooks: paste the Webhook URL below." },
  mercadopago: { label: "Mercado Pago", instant: true, configKeys: ["secretKey", "webhookSecret", "currency", "fxRate"],
    docsUrl: "https://www.mercadopago.com/developers/en/reference/preferences/_checkout_preferences/post", credentialFields: [{key:"secretKey",label:"Access Token (APP_USR-…)",secret:true},{key:"webhookSecret",label:"Webhook secret signature",secret:true},{key:"currency",label:"Currency (e.g. BRL, MXN, ARS)"},{key:"fxRate",label:"fxRate override (optional, auto if blank)",hint:"Leave blank — live rate is fetched automatically. Fill only to override."}],
    instructions: "1) Mercado Pago Developers → your application: copy the Access Token. 2) Webhooks: paste the Webhook URL below and copy the secret signature here." },
  phonepe: { label: "PhonePe (UPI)", instant: true, configKeys: ["clientId", "clientSecret", "clientVersion", "webhookUsername", "webhookPassword", "fxRate"],
    docsUrl: "https://developer.phonepe.com/payment-gateway/website-integration-2/api-reference/order-status", credentialFields: [{key:"clientId",label:"Client ID"},{key:"clientSecret",label:"Client Secret",secret:true},{key:"clientVersion",label:"Client Version"},{key:"webhookUsername",label:"Webhook Username"},{key:"webhookPassword",label:"Webhook Password",secret:true},{key:"fxRate",label:"fxRate override (optional, auto if blank)",hint:"Leave blank — live rate is fetched automatically. Fill only to override."}],
    instructions: "1) PhonePe Business → Developers: copy Client ID, Client Secret + Client Version. 2) Webhooks: paste the Webhook URL below with the same username/password you save here." },
  paytm: { label: "Paytm (UPI)", instant: false, configKeys: ["merchantId", "merchantKey", "websiteName", "fxRate"],
    docsUrl: "https://www.paytmpayments.com/docs", credentialFields: [{key:"merchantId",label:"MID (Merchant ID)"},{key:"merchantKey",label:"Merchant Key",secret:true},{key:"websiteName",label:"Website Name (DEFAULT)"},{key:"fxRate",label:"fxRate override (optional, auto if blank)",hint:"Leave blank — live rate is fetched automatically. Fill only to override."}],
    instructions: "1) Paytm Dashboard → Developer Settings: copy MID + Merchant Key. 2) Paste both here with Website Name and save." },
  upi_gateway: { label: "UPI Gateway", instant: false, configKeys: ["apiKey", "fxRate"],
    docsUrl: "https://upigateway.com/", credentialFields: [{key:"apiKey",label:"API Key",secret:true},{key:"fxRate",label:"fxRate override (optional, auto if blank)",hint:"Leave blank — live rate is fetched automatically. Fill only to override."}],
    instructions: "1) UPI Gateway merchant dashboard: copy the API Key. 2) Paste it here and save." },
  skrill: { label: "Skrill", instant: false, configKeys: ["merchantId", "accountId", "secretWord"],
    docsUrl: "https://www.skrill.com/fileadmin/content/pdf/Skrill_Quick_Checkout_Guide_v10.5.pdf", credentialFields: [{key:"merchantId",label:"Merchant ID"},{key:"accountId",label:"Merchant email (pay_to_email)"},{key:"secretWord",label:"Secret word",secret:true}],
    instructions: "1) Skrill → Settings → Developer Settings: set the secret word. 2) Paste Merchant ID, merchant email + secret word here." },
  perfectmoney: { label: "Perfect Money", instant: false, configKeys: ["accountId", "passphrase"],
    credentialFields: [{key:"accountId",label:"Payee account (U12345678)"},{key:"passphrase",label:"Alternate passphrase",secret:true}],
    instructions: "1) Perfect Money → Settings: set the alternate passphrase. 2) Paste your USD account (U…) + passphrase here." },
  payeer: { label: "Payeer", instant: false, callbackRequired: true, configKeys: ["merchantId", "secretKey"],
    docsUrl: "https://github.com/payeer/docs/blob/main/rest-api/en.md", credentialFields: [{key:"merchantId",label:"Shop ID (m_shop)"},{key:"secretKey",label:"Secret key",secret:true}],
    instructions: "1) Payeer → Business → your shop: copy Shop ID + secret key. 2) In the shop settings, set Status URL = Webhook URL below and Success/Fail URL = Callback URL below." },
  square: { label: "Square", instant: true, configKeys: ["accessToken", "locationId", "webhookSecret", "currency", "fxRate"],
    docsUrl: "https://developer.squareup.com/docs/checkout-api",
    credentialFields: [{key:"accessToken",label:"Access Token",secret:true},{key:"locationId",label:"Location ID"},{key:"webhookSecret",label:"Webhook Signature Key",secret:true},{key:"currency",label:"Currency (e.g. USD, GBP, EUR)"},{key:"fxRate",label:"fxRate override (optional, auto if blank)",hint:"Leave blank — live rate is fetched automatically. Fill only to override."}],
    instructions: "1) developer.squareup.com → your app (Production): copy Access Token + Location ID. 2) Webhooks: add the Webhook URL below for payment.updated and copy the Signature Key here." },
  paddle: { label: "Paddle", instant: true, configKeys: ["apiKey", "productId", "webhookSecret"],
    docsUrl: "https://developer.paddle.com/api-reference/transactions/create-transaction",
    credentialFields: [{key:"apiKey",label:"API Key",secret:true},{key:"productId",label:"Product ID (pro_…)"},{key:"webhookSecret",label:"Notification Secret Key",secret:true}],
    instructions: "1) Paddle → Developer tools → Authentication: copy an API key. 2) Catalog → Products: copy a Product ID. 3) Notifications: add the Webhook URL below and copy its secret here." },
  mollie: { label: "Mollie", instant: true, configKeys: ["apiKey", "currency", "fxRate"],
    docsUrl: "https://docs.mollie.com/reference/create-payment",
    credentialFields: [{key:"apiKey",label:"API Key (live_…)",secret:true},{key:"currency",label:"Currency (e.g. EUR, USD, GBP)"},{key:"fxRate",label:"fxRate override (optional, auto if blank)",hint:"Leave blank — live rate is fetched automatically. Fill only to override."}],
    instructions: "1) Mollie → Developers → API keys: copy the live_ key. 2) Paste it here and save. The Webhook URL is sent automatically with each payment." },
  xendit: { label: "Xendit", instant: true, configKeys: ["secretKey", "webhookSecret", "currency", "fxRate"],
    docsUrl: "https://developers.xendit.co/api-reference/#create-invoice",
    credentialFields: [{key:"secretKey",label:"Secret API Key",secret:true},{key:"webhookSecret",label:"Webhook Verification Token",secret:true},{key:"currency",label:"Currency (e.g. IDR, PHP, USD)"},{key:"fxRate",label:"fxRate override (optional, auto if blank)",hint:"Leave blank — live rate is fetched automatically. Fill only to override."}],
    instructions: "1) Xendit → Settings → Developers → API Keys: create a secret key (Money-in write). 2) Webhooks: set the Invoices paid URL to the Webhook URL below and copy the verification token here." },
  midtrans: { label: "Midtrans (Snap)", instant: true, configKeys: ["secretKey", "webhookSecret", "fxRate"],
    docsUrl: "https://docs.midtrans.com/reference/snap-advanced-feature",
    credentialFields: [{key:"secretKey",label:"Server Key",secret:true},{key:"webhookSecret",label:"Signature Secret Key (if shown, optional)",secret:true},{key:"fxRate",label:"fxRate override (optional, auto if blank)",hint:"Leave blank — live rate is fetched automatically. Fill only to override."}],
    instructions: "1) Midtrans → Settings → Access Keys: copy the Server Key. 2) Settings → Configuration: paste the Webhook URL below as Payment Notification URL." },
  sslcommerz: { label: "SSLCommerz", instant: true, configKeys: ["storeId", "storePassword", "fxRate"],
    docsUrl: "https://developer.sslcommerz.com/doc/v4/",
    credentialFields: [{key:"storeId",label:"Store ID"},{key:"storePassword",label:"Store Password",secret:true},{key:"fxRate",label:"fxRate override (optional, auto if blank)",hint:"Leave blank — live rate is fetched automatically. Fill only to override."}],
    instructions: "1) SSLCommerz merchant panel: copy Store ID + Store Password. 2) Paste both here and save." },
  oxapay: { label: "OxaPay (crypto)", instant: true, configKeys: ["apiKey"],
    docsUrl: "https://docs.oxapay.com/api-reference/payment/generate-invoice",
    credentialFields: [{key:"apiKey",label:"Merchant API Key",secret:true}],
    instructions: "1) OxaPay → Merchant → API keys: copy the Merchant API Key. 2) Paste it here and save. The Webhook URL is sent automatically with each invoice." },
  btcpay: { label: "BTCPay Server (crypto)", instant: true, configKeys: ["instanceUrl", "storeId", "apiKey", "webhookSecret"],
    docsUrl: "https://docs.btcpayserver.org/Development/ecommerce-integration-guide/",
    credentialFields: [{key:"instanceUrl",label:"Instance URL (https://your-btcpay.example)"},{key:"storeId",label:"Store ID"},{key:"apiKey",label:"API Key",secret:true},{key:"webhookSecret",label:"Webhook Secret",secret:true}],
    instructions: "1) Your BTCPay Server → Store → Settings: copy Store ID. 2) Account → API Keys: create a key with invoice create/view permission. 3) Store → Webhooks: add the Webhook URL below and paste its secret here." },
  bkash: { label: "bKash", instant: true, configKeys: ["appKey", "appSecret", "username", "password", "baseUrl", "fxRate"],
    docsUrl: "https://developer.bka.sh/v1.2.0-beta/docs/tokenized-checkout-process",
    credentialFields: [{key:"appKey",label:"App Key"},{key:"appSecret",label:"App Secret",secret:true},{key:"username",label:"Username"},{key:"password",label:"Password",secret:true},{key:"baseUrl",label:"Base URL (from bKash onboarding)",hint:"Live: https://tokenized.pay.bka.sh/v1.2.0-beta"},{key:"fxRate",label:"fxRate override (optional, auto if blank)",hint:"Leave blank — live rate is fetched automatically. Fill only to override."}],
    instructions: "1) bKash onboarding gives you App Key, App Secret, Username, Password + Base URL. 2) Paste all of them here and save." },
};
export const GATEWAY_IDS = [...Object.keys(GATEWAYS),
  // Legacy values already saved on some panels keep working as manual proof.
  "coinbase", "neteller", "cashapp", "venmo", "zelle", "wise", "upi", "nagad"];
export const publicPaymentMethod = (m: Row) => {
  const cfg = gatewayConfig(m);
  const { config_enc: _drop, verification_file_content: _vf, verification_meta: _vm, ...rest } = m;
  const gw = GATEWAYS[s(m.gateway || "manual")];
  return { ...rest,
    require_txn_id: Boolean(m.require_txn_id), requireTxnId: Boolean(m.require_txn_id),
    require_proof: Boolean(m.require_proof), requireProof: Boolean(m.require_proof),
    gateway_label: gw?.label || s(m.gateway || "manual"), gateway_instant: Boolean(gw?.instant),
    gateway_instructions: gw?.instructions || GATEWAYS.custom.instructions,
    gateway_config_keys: gw?.configKeys || [],
    gateway_configured: Object.keys(cfg).length > 0,
    gateway_mode: cfg.mode || "live", callback_required: Boolean(gw?.callbackRequired), has_webhook_secret: Boolean(cfg.webhookSecret || cfg.ipnSecret),
    has_verification_file: Boolean(s(m.verification_file_name) && s(m.verification_file_content)),
    has_verification_meta: Boolean(s(m.verification_meta)) };
};


/** Parse a saved verification meta tag ("<meta name=\"x\" content=\"y\">" or
 *  just "name=content") into {name, content}; null when unusable. Pure. */
export function parseVerificationMeta(raw: string): { name: string; content: string } | null {
  const text = s(raw).trim();
  if (!text) return null;
  const name = text.match(/name\s*=\s*["']([^"']+)["']/i)?.[1]
    || text.match(/^([A-Za-z0-9_.:-]+)\s*=/)?.[1] || "";
  const content = text.match(/content\s*=\s*["']([^"']*)["']/i)?.[1]
    ?? (name && text.includes("=") ? text.slice(text.indexOf("=") + 1).trim().replace(/^["']|["']$/g, "") : "");
  if (!/^[A-Za-z0-9_.:-]{1,80}$/.test(name) || !content || content.length > 500) return null;
  return { name, content };
}
/** Verification meta tags saved on a panel's payment methods (public head). */
export async function panelVerificationMetas(tenantId: string): Promise<{ name: string; content: string }[]> {
  const rows = await query(
    "SELECT verification_meta FROM payment_methods WHERE tenant_id=$1 AND verification_meta<>''", [tenantId])
    .catch(() => [] as Row[]);
  return rows.map((r) => parseVerificationMeta(s(r.verification_meta))).filter(Boolean) as { name: string; content: string }[];
}


// ---- Editable landing text (admin Design -> Landing page) ----
export type LandingText = {
  topText: string; ctaText: string; secondaryCtaText: string;
  servicesHeading: string; whyHeading: string; faqHeading: string;
  feature1Title: string; feature1Body: string; feature2Title: string; feature2Body: string;
  feature3Title: string; feature3Body: string;
};
export const LANDING_TEXT_DEFAULTS: LandingText = {
  topText: "", ctaText: "Register free", secondaryCtaText: "See prices",
  servicesHeading: "Popular services", whyHeading: "", faqHeading: "Frequently asked questions",
  feature1Title: "Fast automatic start", feature1Body: "Orders submit instantly and statuses update in your dashboard. Drip-feed available for natural growth.",
  feature2Title: "Refund protection", feature2Body: "Canceled or partial orders refund to your wallet automatically — exactly once, with a full ledger.",
  feature3Title: "Honest prices", feature3Body: "Real per-1000 prices shown before you register. Coupons and deposit bonuses when available.",
};
export function parseLandingText(raw: unknown): LandingText {
  const o = asRecord(raw) ?? {};
  const out = { ...LANDING_TEXT_DEFAULTS };
  for (const k of Object.keys(out) as (keyof LandingText)[])
    if (typeof o[k] === "string" && s(o[k]).trim()) out[k] = s(o[k]).trim().slice(0, 300);
    else if (k === "topText" && typeof o[k] === "string") out[k] = "";
  return out;
}
export function normalizeLandingText(input: unknown): LandingText {
  const o = asRecord(input);
  if (!o) throw new HttpError(400, "Landing text must be an object.");
  const out = { ...LANDING_TEXT_DEFAULTS };
  for (const k of Object.keys(out) as (keyof LandingText)[])
    if (o[k] !== undefined) out[k] = s(o[k]).trim().slice(0, 300);
  return out;
}

// ---- Social login (Google / Discord / VK / Telegram) ----
// Per-panel credentials saved by the panel admin in Integrations (secrets
// encrypted). Customer-panel login only: each panel registers its own app
// with its own callback URL. Telegram uses the official Login Widget
// (bot-token HMAC verification), the rest are OAuth 2.0 / VK ID OAuth 2.1+PKCE.
export type OAuthProvider = "google" | "discord" | "vk" | "telegram";
export const OAUTH_PROVIDERS: OAuthProvider[] = ["google", "discord", "vk", "telegram"];
export function oauthProvidersFor(t: Row): { provider: OAuthProvider; label: string; botUsername?: string }[] {
  const out: { provider: OAuthProvider; label: string; botUsername?: string }[] = [];
  if (t.oauth_google_enabled && s(t.oauth_google_client_id)) out.push({ provider: "google", label: "Google" });
  if (t.oauth_discord_enabled && s(t.oauth_discord_client_id)) out.push({ provider: "discord", label: "Discord" });
  if (t.oauth_vk_enabled && s(t.oauth_vk_client_id)) out.push({ provider: "vk", label: "VK" });
  if (t.oauth_telegram_enabled && s(t.oauth_telegram_bot_username))
    out.push({ provider: "telegram", label: "Telegram", botUsername: s(t.oauth_telegram_bot_username).replace(/^@/, "") });
  return out;
}
export function oauthConfigFor(t: Row, provider: OAuthProvider) {
  const dec = (v: unknown) => { try { return v ? decryptSecret(s(v)) : ""; } catch { return ""; } };
  if (provider === "google") return { enabled: Boolean(t.oauth_google_enabled),
    clientId: s(t.oauth_google_client_id), clientSecret: dec(t.oauth_google_secret_enc) };
  if (provider === "discord") return { enabled: Boolean(t.oauth_discord_enabled),
    clientId: s(t.oauth_discord_client_id), clientSecret: dec(t.oauth_discord_secret_enc) };
  if (provider === "vk") return { enabled: Boolean(t.oauth_vk_enabled),
    clientId: s(t.oauth_vk_client_id), clientSecret: dec(t.oauth_vk_secret_enc) };
  return { enabled: Boolean(t.oauth_telegram_enabled),
    clientId: s(t.oauth_telegram_bot_username).replace(/^@/, ""), clientSecret: dec(t.oauth_telegram_bot_token_enc) };
}
/** Verify a Telegram Login Widget payload (official HMAC check). Pure. */
export function verifyTelegramLogin(params: Record<string, string>, botToken: string): boolean {
  const hash = params.hash || "";
  if (!hash || !botToken || !params.id) return false;
  const authDate = Number(params.auth_date || 0);
  if (!authDate || Math.abs(Date.now() / 1000 - authDate) > 86400) return false;
  const check = Object.keys(params).filter((k) => k !== "hash" && params[k] !== "")
    .sort().map((k) => `${k}=${params[k]}`).join("\n");
  const secret = createHash("sha256").update(botToken).digest();
  const calc = createHmac("sha256", secret).update(check).digest("hex");
  const a = Buffer.from(calc), b = Buffer.from(hash);
  return a.length === b.length && timingSafeEqual(a, b);
}
/** Find or create the customer account for a verified social profile and
 *  return a session. Links by verified email when the account exists. */
export async function oauthLoginCustomer(tenant: Row, provider: OAuthProvider, profile: {
  subject: string; email?: string; emailVerified?: boolean; name?: string;
}): Promise<{ user: Row; session: string; created: boolean }> {
  if (tenant.status !== "active") throw new HttpError(403, "This panel is currently suspended.");
  const subject = s(profile.subject).trim();
  if (!subject) throw new HttpError(400, "Social login did not return an account id.");
  let user = await one("SELECT * FROM users WHERE scope_key=$1 AND oauth_provider=$2 AND oauth_subject=$3",
    [tenant.id, provider, subject]);
  let created = false;
  if (!user && profile.email && profile.emailVerified) {
    user = await one("SELECT * FROM users WHERE scope_key=$1 AND email=$2",
      [tenant.id, cleanEmail(profile.email)]);
    if (user) await query("UPDATE users SET oauth_provider=$1,oauth_subject=$2 WHERE id=$3",
      [provider, subject, user.id]);
  }
  if (!user) {
    if (tenant.registration_enabled === false)
      throw new HttpError(403, "Registration is closed on this panel. Contact support.");
    const email = profile.email && profile.emailVerified ? cleanEmail(profile.email)
      : `${provider}_${subject.replace(/[^a-zA-Z0-9._-]/g, "")}@oauth.local`;
    const name = s(profile.name).trim() || `${provider[0].toUpperCase()}${provider.slice(1)} user`;
    user = await createUser(email, name, token(), "customer", s(tenant.id), s(tenant.id));
    await query("UPDATE users SET oauth_provider=$1,oauth_subject=$2 WHERE id=$3", [provider, subject, user.id]);
    created = true;
  }
  if (user.status !== "active") throw new HttpError(403, "This account is suspended. Contact support to appeal.");
  await audit(s(user.id), s(tenant.id), "customer.oauth_login", provider).catch(() => {});
  return { user: publicUser(user), session: await makeSession(s(user.id)), created };
}

/** Request an affiliate withdrawal: holds the amount from affiliate balance
 *  immediately; admin approve pays out (wallet credit for "Panel balance",
 *  external systems are paid by the admin outside), reject refunds the hold. */
export async function requestAffiliateWithdrawal(opts: {
  tenant: Row; userId: string; amount: number; payoutSystem: string; details: string;
}): Promise<Row> {
  const settings = parseServiceSettings(opts.tenant.service_settings_json);
  if (!settings.affiliateEnabled) throw new HttpError(403, "Affiliate system is disabled on this panel.");
  if (!settings.affiliateWithdrawEnabled) throw new HttpError(403, "Affiliate withdrawals are currently disabled.");
  const amountMicro = toMicro(String(opts.amount));
  if (amountMicro <= 0n) throw new HttpError(400, "Enter a withdrawal amount.");
  if (Number(opts.amount) < settings.affiliateMinWithdrawal)
    throw new HttpError(400, `Minimum withdrawal is $${settings.affiliateMinWithdrawal}.`);
  const system = s(opts.payoutSystem).trim() || settings.affiliatePayoutSystems[0];
  if (!settings.affiliatePayoutSystems.includes(system))
    throw new HttpError(400, "Choose one of the available payout systems.");
  if (system !== "Panel balance" && !s(opts.details).trim())
    throw new HttpError(400, "Enter your payout details (account / wallet address).");
  return tx(async (q) => {
    const rows = await q("SELECT affiliate_balance FROM users WHERE id=$1 FOR UPDATE", [opts.userId]);
    const before = toMicro(s(rows[0]?.affiliate_balance ?? "0"));
    if (before < amountMicro) throw new HttpError(400, "Amount is more than your affiliate balance.");
    await q("UPDATE users SET affiliate_balance=$1 WHERE id=$2",
      [fromMicro(before - amountMicro), opts.userId]);
    const wid = id();
    await q(`INSERT INTO affiliate_withdrawals(id,tenant_id,user_id,amount,payout_system,details)
      VALUES($1,$2,$3,$4,$5,$6)`,
      [wid, opts.tenant.id, opts.userId, fromMicro(amountMicro), system, s(opts.details).trim().slice(0, 500)]);
    await notify(q, s(opts.tenant.id), s(opts.tenant.owner_user_id), "Affiliate withdrawal request",
      `$${fromMicro(amountMicro)} via ${system} is waiting for approval.`);
    return (await q("SELECT * FROM affiliate_withdrawals WHERE id=$1", [wid]))[0];
  });
}
export async function decideAffiliateWithdrawal(tenantId: string, withdrawalId: string, approve: boolean): Promise<Row> {
  return tx(async (q) => {
    const rows = await q("SELECT * FROM affiliate_withdrawals WHERE id=$1 AND tenant_id=$2 FOR UPDATE",
      [withdrawalId, tenantId]);
    if (!rows.length) throw new HttpError(404, "Withdrawal request not found.");
    const w = rows[0];
    if (w.status !== "pending") throw new HttpError(409, `This request is already ${w.status}.`);
    const amountMicro = toMicro(s(w.amount));
    if (approve && s(w.payout_system) === "Panel balance")
      await moveMoney(q, tenantId, s(w.user_id), amountMicro, "affiliate_withdrawal",
        `affiliate-withdrawal:${w.id}`, "Affiliate balance withdrawal to panel balance");
    if (!approve) {
      const u = await q("SELECT affiliate_balance FROM users WHERE id=$1 FOR UPDATE", [w.user_id]);
      await q("UPDATE users SET affiliate_balance=$1 WHERE id=$2",
        [fromMicro(toMicro(s(u[0]?.affiliate_balance ?? "0")) + amountMicro), w.user_id]);
    }
    await q("UPDATE affiliate_withdrawals SET status=$1,decided_at=now() WHERE id=$2",
      [approve ? "approved" : "rejected", w.id]);
    await notify(q, tenantId, s(w.user_id), approve ? "Withdrawal approved" : "Withdrawal rejected",
      approve ? (s(w.payout_system) === "Panel balance"
          ? `$${s(w.amount)} added to your panel balance.`
          : `$${s(w.amount)} payout via ${s(w.payout_system)} was approved.`)
        : `$${s(w.amount)} returned to your affiliate balance.`);
    return (await q("SELECT * FROM affiliate_withdrawals WHERE id=$1", [w.id]))[0];
  });
}
