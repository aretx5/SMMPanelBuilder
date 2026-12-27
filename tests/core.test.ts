/* Core money + tenant-isolation tests. Run: npm test (demo PGlite, no DATABASE_URL). */
process.env.DATABASE_URL = "";
import assert from "node:assert";
import { query, one, ensureOwnerFromEnv } from "../src/lib/db";
import {
  signupPlatform, signupCustomer, createPanel, tenantBySlug, slugAvailable, placeOrder,
  refundOrder, completeOrder, approvePayment, adjustBalance, walletBalance, providerCall, s,
  splitDrip, createDripOrder, processDripRun, isPopupActive, ensurePaymentMethods,
  platformWalletState, activePopup, sanitizePopupHtml, normalizePopupInput, login,
  verifyTelegramLogin, oauthLoginCustomer, oauthProvidersFor, parseLandingText, normalizeLandingText,
  statusForSpent, normalizeCustomerStatus, requestAffiliateWithdrawal, decideAffiliateWithdrawal,
  normalizeServiceSettings, normalizeRegistrationFields, validateCustomFields, ensureSystemPages,
  paymentQuote, parseVerificationMeta, GATEWAYS, GATEWAY_IDS,
  discountTierPct, effectiveRate,
  normalizeProviderUrl, importProviderServices,
  isPremium, parseDeliveryResponse, addInventoryItems, inventoryCounts, FREE_SERVICE_LIMIT, FREE_PANEL_LIMIT, PREMIUM_PANEL_LIMIT, PREMIUM_PRICE_USD, ANNOUNCE_PRICES, isBlacklisted, parseIpBlacklist, domainCheck,
} from "../src/lib/core";
import { createHash, createHmac } from "node:crypto";
import { parseTenantHost, panelAddress } from "../src/lib/host";
import { THEMES, LANDING_LAYOUTS, themeBySlug, resolveThemeSlug } from "../src/lib/themes";
import { id, newTotpSecret, verifyTotp, encryptSecret, currentTotp, sha256 } from "../src/lib/crypto";
import { formatDisplayMoney, currencySymbol, displayToUsd } from "../src/lib/money";
import { SCHEMA_VERSION } from "../src/lib/schema";
import { compressLibraryImage, LIBRARY_IMAGE_TARGET_BYTES } from "../src/lib/image";
import { NextRequest } from "next/server";
import { GET as apiGet, POST as apiPost } from "../src/app/api/[...path]/route";

let passed = 0;
const check = (name: string, cond: boolean) => { assert(cond, name); passed++; console.log(`ok ${passed} - ${name}`); };
const suffix = Math.random().toString(36).slice(2, 8);

async function main() {
  // Reserved + taken slugs
  check("reserved slug blocked", !(await slugAvailable("admin")).available);
  check("demo slug taken", !(await slugAvailable("demo")).available);
  check("fresh slug available", (await slugAvailable(`fresh-${suffix}`)).available);

  // Two tenants
  const a = await signupPlatform(`a-${suffix}@test.local`, "Tenant A", "Password123!");
  const b = await signupPlatform(`b-${suffix}@test.local`, "Tenant B", "Password123!");
  const userA = (await one("SELECT * FROM users WHERE id=$1", [a.user.id]))!;
  const userB = (await one("SELECT * FROM users WHERE id=$1", [b.user.id]))!;
  const panelA = await createPanel(userA, { name: "Panel A", slug: `panel-a-${suffix}` });
  const panelB = await createPanel(userB, { name: "Panel B", slug: `panel-b-${suffix}` });
  const tenantA = await tenantBySlug(s(panelA.slug));
  const tenantB = await tenantBySlug(s(panelB.slug));

  // Free plan: 5 panels per email by default
  check("free panel limit is 5 on signup", Number(userA.panel_limit) === 5 && FREE_PANEL_LIMIT === 5);

  // Same email on both panels = separate accounts
  const custA = await signupCustomer(s(panelA.slug), "same@test.local", "Same", "Password123!");
  const custB = await signupCustomer(s(panelB.slug), "same@test.local", "Same", "Password123!");
  check("same email separate per panel", custA.user.id !== custB.user.id);

  // Service on A only
  const svcId = id();
  await query(`INSERT INTO services(id,tenant_id,name,rate_per_1000,cost_per_1000,min_qty,max_qty)
    VALUES($1,$2,'Test Followers',1,0.5,10,100000)`, [svcId, tenantA.id]);

  // Tenant isolation: B's customer cannot order A's service; wrong-tenant refund/payment rejected
  await assert.rejects(
    () => placeOrder({ tenant: tenantB, userId: s(custB.user.id), serviceId: svcId, link: "https://x.com/a", quantity: 1000, idempotencyKey: `iso-${suffix}` }),
    /Service not found/);
  check("cross-tenant service order blocked", true);

  // Wallet: fund $10, 20 parallel $1 orders -> exactly 10 succeed, balance 0, never negative
  await adjustBalance(s(tenantA.id), s(custA.user.id), "10", "test fund", `fund:${suffix}`);
  const attempts = await Promise.allSettled(Array.from({ length: 20 }, (_, i) =>
    placeOrder({ tenant: tenantA, userId: s(custA.user.id), serviceId: svcId, link: "https://x.com/a", quantity: 1000, idempotencyKey: `par-${suffix}-${i}` })));
  const succeeded = attempts.filter((r) => r.status === "fulfilled").length;
  check("parallel orders: exactly 10 of 20 succeed on $10", succeeded === 10);
  check("balance ends at exactly 0, never negative", Number(await walletBalance(s(custA.user.id))) === 0);
  const minBal = await one("SELECT min(balance_after) AS m FROM ledger WHERE user_id=$1", [custA.user.id]);
  check("ledger balance_after never negative", Number(minBal?.m) >= 0);

  // Free to sell: no trial/activation gate — order after 10 orders still works
  await adjustBalance(s(tenantA.id), s(custA.user.id), "6", "test fund 2", `fund2:${suffix}`);
  const freeOrder = await placeOrder({ tenant: tenantA, userId: s(custA.user.id), serviceId: svcId, link: "https://x.com/a", quantity: 1000, idempotencyKey: `free-${suffix}` });
  check("no trial gate: order beyond old trial limit succeeds", Boolean(freeOrder.id));
  check("free order charged once ($6-$1=$5)", Number(await walletBalance(s(custA.user.id))) === 5);
  await query("UPDATE tenants SET activated_at=now(), platform_balance=10 WHERE id=$1", [tenantA.id]);
  const walletState = await platformWalletState(await tenantBySlug(s(panelA.slug)));
  check("wallet state free/activated, commission 0%", walletState.activated && Number(walletState.balance) === 10 && walletState.commissionPct === 0);

  // Idempotency: same key twice = one order, one charge
  const o1 = await placeOrder({ tenant: tenantA, userId: s(custA.user.id), serviceId: svcId, link: "https://x.com/a", quantity: 1000, idempotencyKey: `idem-${suffix}` });
  const o2 = await placeOrder({ tenant: tenantA, userId: s(custA.user.id), serviceId: svcId, link: "https://x.com/a", quantity: 1000, idempotencyKey: `idem-${suffix}` });
  check("idempotent order returns same order", o1.id === o2.id);
  check("idempotent order charged once ($5-$1=$4)", Number(await walletBalance(s(custA.user.id))) === 4);

  // Server-side pricing: qty below min rejected, charge computed from rate
  await assert.rejects(
    () => placeOrder({ tenant: tenantA, userId: s(custA.user.id), serviceId: svcId, link: "x", quantity: 5, idempotencyKey: `min-${suffix}` }),
    /between 10 and/);
  check("min quantity enforced server-side", true);

  // Refund exactly once + wrong tenant cannot refund
  await assert.rejects(() => refundOrder(s(tenantB.id), s(o1.id), "full"), /not found/i);
  check("cross-tenant refund blocked", true);
  await refundOrder(s(tenantA.id), s(o1.id), "full");
  await refundOrder(s(tenantA.id), s(o1.id), "full");
  check("refund credited exactly once ($4+$1=$5)", Number(await walletBalance(s(custA.user.id))) === 5);

  // Payment approve exactly once (webhook/double-click safe)
  const payId = id();
  await query("INSERT INTO payments(id,tenant_id,user_id,method,amount,proof,reference) VALUES($1,$2,$3,'Easypaisa',7,'TID123',$4)",
    [payId, tenantA.id, custA.user.id, `pay:${payId}`]);
  await assert.rejects(() => approvePayment(s(tenantB.id), payId), /not found/i);
  check("cross-tenant payment approve blocked", true);
  await approvePayment(s(tenantA.id), payId);
  await approvePayment(s(tenantA.id), payId);
  check("payment credited exactly once ($5+$7=$12)", Number(await walletBalance(s(custA.user.id))) === 12);

  // Commission is ZERO: completing orders never deducts from platform balance
  const o3 = await placeOrder({ tenant: tenantA, userId: s(custA.user.id), serviceId: svcId, link: "https://x.com/a", quantity: 1000, idempotencyKey: `comm-${suffix}` });
  await completeOrder(s(tenantA.id), s(o3.id));
  await completeOrder(s(tenantA.id), s(o3.id));
  const tAfter = await tenantBySlug(s(panelA.slug));
  check("zero commission: platform balance untouched ($10)", Math.abs(Number(tAfter.platform_balance) - 10) < 0.000001);

  // Provider SSRF guard
  await assert.rejects(
    () => providerCall({ url: "http://127.0.0.1:9999/api/v2", key_enc: "x" }, { action: "balance" }),
    /private address/);
  check("provider private-address URL blocked", true);

  // ---- Provider fetch fixes: URL normalize, mock SMM API, human errors, bulk import ----
  check("provider URL bare domain normalized", normalizeProviderUrl("www.socialranksmmpannel.com") === "https://www.socialranksmmpannel.com/api/v2");
  check("provider URL trailing slash normalized", normalizeProviderUrl("https://www.socialranksmmpannel.com/api/v2/") === "https://www.socialranksmmpannel.com/api/v2");
  const mockServices = Array.from({ length: 600 }, (_, i) => ({
    service: String(1000 + i), name: `Mock Service ${i}`, type: "Default",
    category: `Cat ${i % 12}`, rate: "1.50", min: "10", max: "100000", refill: true, cancel: false,
  }));
  let mockCalls = 0;
  const mockFetch = (async (_url: string, init: { body: string }) => {
    mockCalls++;
    const params = new URLSearchParams(init.body);
    assert(params.get("key") === "mock-key", "provider key sent form-encoded");
    const actionName = params.get("action");
    if (actionName === "balance" && mockCalls === 1) throw new TypeError("fetch failed");
    const payload = actionName === "balance" ? { balance: "42.50", currency: "USD" }
      : actionName === "services" ? mockServices
      : actionName === "status" ? { status: "Completed", start_count: "0", remains: "0" }
      : { error: "Invalid API key" };
    return new Response(JSON.stringify(payload), { status: 200, headers: { "content-type": "application/json" } });
  }) as never;
  const mockProvider = { id: null, tenant_id: tenantA.id, url: "https://provider.example/api/v2", key_enc: encryptSecret("mock-key") };
  const bal = await providerCall(mockProvider, { action: "balance" }, { fetchFn: mockFetch });
  check("provider balance retries once after network failure", bal.balance === "42.50" && mockCalls === 2);
  await assert.rejects(
    () => providerCall(mockProvider, { action: "add", service: "1", link: "https://x.com", quantity: "10" }, { fetchFn: mockFetch }),
    /Provider rejected the API key/);
  check("provider invalid-key error is human, not raw fetch error", true);
  const slowFetch = ((_u: string, init: { signal: AbortSignal }) => new Promise((_res, rej) => {
    init.signal.addEventListener("abort", () => rej(Object.assign(new Error("aborted"), { name: "AbortError" })));
  })) as never;
  await assert.rejects(
    () => providerCall(mockProvider, { action: "add", service: "1", link: "https://x.com", quantity: "10" },
      { fetchFn: slowFetch, timeoutMs: 50 }),
    /took too long to reply/);
  check("provider timeout error is human", true);
  // Bulk import against mock via a real provider row (fetchFn not injectable here,
  // so stub global fetch for this block only).
  const realFetch = globalThis.fetch;
  globalThis.fetch = mockFetch as never;
  try {
    const pid = id();
    await query("INSERT INTO providers(id,tenant_id,name,url,key_enc) VALUES($1,$2,'Mock','https://provider.example/api/v2',$3)",
      [pid, tenantA.id, encryptSecret("mock-key")]);
    const t0 = Date.now();
    const imported = await importProviderServices(tenantA, pid, 30);
    const importMs = Date.now() - t0;
    const svcCount = await one("SELECT count(*)::int AS c FROM services WHERE tenant_id=$1 AND provider_id=$2", [tenantA.id, pid]);
    check(`bulk import 600 services (${importMs}ms)`, imported.count === 600 && Number(svcCount?.c) === 600);
    const again = await importProviderServices(tenantA, pid, 30);
    const svcCount2 = await one("SELECT count(*)::int AS c FROM services WHERE tenant_id=$1 AND provider_id=$2", [tenantA.id, pid]);
    check("re-import updates in bulk, no duplicates", again.count === 600 && Number(svcCount2?.c) === 600);
  } finally { globalThis.fetch = realFetch; }


  // ---- V2: subdomain hostname parsing ----
  check("subdomain host resolves to slug", JSON.stringify(parseTenantHost("demo.panelforge.com", "panelforge.com")) === JSON.stringify({ kind: "subdomain", slug: "demo" }));
  check("base + www are platform", parseTenantHost("panelforge.com", "panelforge.com").kind === "platform" && parseTenantHost("www.panelforge.com", "panelforge.com").kind === "platform");
  check("vercel.app host is platform", parseTenantHost("smm-panel-builder.vercel.app", "").kind === "platform");
  check("localhost subdomain resolves", JSON.stringify(parseTenantHost("demo.localhost:3000", "")) === JSON.stringify({ kind: "subdomain", slug: "demo" }));
  check("custom domain detected", parseTenantHost("yourpanel.com", "panelforge.com").kind === "custom");
  check("reserved subdomain is platform", parseTenantHost("admin.panelforge.com", "panelforge.com").kind === "platform");
  check("panel address uses subdomain", panelAddress("demo", "panelforge.com", null, null) === "demo.panelforge.com");
  check("verified custom domain wins", panelAddress("demo", "panelforge.com", "yourpanel.com", "verified") === "yourpanel.com");
  check("no base domain shows vercel panel address", panelAddress("demo", "", null, null) === "smm-panel-builder.vercel.app/panel/demo");

  // ---- V2: themes change layout ----
  check("exactly four themes", THEMES.length === 4);
  check("four distinct shell layouts sidebar/rail/topbar/shop",
    JSON.stringify(THEMES.map((x) => x.layout).sort()) === JSON.stringify(["rail", "shop", "sidebar", "topbar"]));
  check("themes differ in landing/typography/animation/decor, not colour only",
    new Set(THEMES.map((x) => x.landing)).size === 4 && new Set(THEMES.map((x) => x.headingFont)).size === 4 &&
    new Set(THEMES.map((x) => x.anim)).size === 4 && new Set(THEMES.map((x) => x.decor)).size === 4);
  check("removed themes map to nearest of the four",
    themeBySlug("signal").slug === "violet-desk" && themeBySlug("carbon-rail").slug === "ledger" &&
    themeBySlug("sunset").slug === "rose-shop" && themeBySlug("emerald-pro").slug === "harbour" &&
    resolveThemeSlug("unknown-theme") === "harbour" && resolveThemeSlug("ledger") === "ledger");
  check("six distinct landing layouts kept for existing panels", new Set(LANDING_LAYOUTS.map((x) => x.slug)).size === 6);
  check("every theme has sidebar colours/fonts/radius", THEMES.every((x) => x.sidebarBg && x.sidebarInk && x.headingFont && x.font && x.radius));
  check("themes are true white/black based, no navy or tinted paper (27 Dec)",
    THEMES.every((x) => x.paper === "#ffffff" && x.surface === "#ffffff" && x.ink === "#0a0a0a" &&
      x.sidebarBg === "#ffffff" && x.sidebarInk === "#0a0a0a" && x.accentSoft === "#f5f5f5"));

  // ---- V2: popup scheduling ----
  const now = new Date("2026-12-26T12:00:00Z");
  check("popup disabled hidden", !isPopupActive({ popup_enabled: false, popup_title: "Sale" }, now));
  check("popup enabled shows", isPopupActive({ popup_enabled: true, popup_title: "Sale" }, now));
  check("popup future start hidden", !isPopupActive({ popup_enabled: true, popup_title: "Sale", popup_starts_at: "2026-12-27T00:00:00Z" }, now));
  check("popup past end hidden", !isPopupActive({ popup_enabled: true, popup_title: "Sale", popup_ends_at: "2026-12-25T00:00:00Z" }, now));
  check("popup inside window shows", isPopupActive({ popup_enabled: true, popup_title: "Sale", popup_starts_at: "2026-12-26T00:00:00Z", popup_ends_at: "2026-12-27T00:00:00Z" }, now));

  // ---- v12: popup HTML sanitiser + input validation (pure) ----
  const cleanHtml = sanitizePopupHtml(
    `<p style="color:#ff0000;position:fixed;background:url(javascript:alert(1))">Hi <b>bold</b> <i>it</i> <u>u</u> <s>s</s> <code>c</code></p>` +
    `<script>alert(1)</script><style>body{display:none}</style><iframe src="https://evil.example"></iframe>` +
    `<object data="x"></object><embed src="x"><div onclick="alert(1)">tap</div>` +
    `<a href="javascript:alert(1)" onclick="x()">bad link</a> <a href="&#106;avascript:alert(1)">bad2</a>` +
    `<a href="https://example.com/?a=1&b=2" target="_blank">good link</a>` +
    `<img src="/api/media/abc" alt="pic" onerror="alert(1)" width="120">` +
    `<img src="data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==">` +
    `<font color="#00aa00" size="5" face="Arial">green</font><ul><li>one</li></ul>` +
    `<marquee>unwrap me</marquee> 1 < 2 <span style="font-size:20px;text-align:center">big</span>`);
  check("sanitize keeps allowed popup formatting", cleanHtml.includes("<b>bold</b>") &&
    cleanHtml.includes('style="color: #ff0000"') && cleanHtml.includes('href="https://example.com/?a=1&amp;b=2"') &&
    cleanHtml.includes('rel="noopener noreferrer"') && cleanHtml.includes('<img src="/api/media/abc"') &&
    cleanHtml.includes('width="120"') && cleanHtml.includes('<font color="#00aa00" size="5" face="Arial">green</font>') &&
    cleanHtml.includes("<li>one</li>") && cleanHtml.includes("unwrap me") && !cleanHtml.includes("<marquee") &&
    cleanHtml.includes("1 &lt; 2") && cleanHtml.includes("font-size: 20px"));
  check("sanitize strips script/style/iframe/object/embed + handlers + js urls",
    !/script|iframe|object|embed|onclick|onerror|javascript:|data:text\/html|position:|url\(/i.test(cleanHtml) &&
    !cleanHtml.includes("alert(1)") && !cleanHtml.includes("display:none"));
  check("sanitize closes unclosed tags, drops stray closers",
    sanitizePopupHtml("<b>bold") === "<b>bold</b>" && sanitizePopupHtml("hi</b>") === "hi");
  const popDefaults = normalizePopupInput({ title: " Hello ", body: "<b>Hi</b><script>x</script>" });
  check("normalizePopupInput defaults + sanitised body", popDefaults.title === "Hello" &&
    popDefaults.kind === "standard" && popDefaults.body === "<b>Hi</b>" && popDefaults.enabled === true &&
    popDefaults.discountPct === 0 && popDefaults.onlyCustomers === false && popDefaults.serviceIds === "");
  const popSnake = normalizePopupInput({ title: "Deal", kind: "service", service_ids: "svc-1, svc-2,svc-1",
    discount_pct: "12.5", only_customers: "true", icon: "gift" });
  check("normalizePopupInput snake_case aliases", popSnake.serviceIds === "svc-1,svc-2" &&
    popSnake.discountPct === 12.5 && popSnake.onlyCustomers === true && popSnake.icon === "gift");
  check("normalizePopupInput service discount-only + promo uppercase",
    normalizePopupInput({ title: "S", kind: "service", discountPct: 10 }).discountPct === 10 &&
    normalizePopupInput({ title: "P", kind: "promo", promoCode: " save10 " }).promoCode === "SAVE10");
  assert.throws(() => normalizePopupInput({ title: " " }), /title required/);
  assert.throws(() => normalizePopupInput({ title: "X", kind: "banner" }), /kind must be/);
  assert.throws(() => normalizePopupInput({ title: "X", discountPct: 91 }), /between 0 and 90/);
  assert.throws(() => normalizePopupInput({ title: "X", discountPct: -1 }), /between 0 and 90/);
  assert.throws(() => normalizePopupInput({ title: "X", kind: "promo" }), /promo code/);
  assert.throws(() => normalizePopupInput({ title: "X", kind: "service" }), /service ID or a discount/);
  check("normalizePopupInput rejects bad title/kind/discount/promo/service", true);

  // ---- V2: drip-feed splitting + charging per run ----
  check("drip split even", JSON.stringify(splitDrip(10000, 10)) === JSON.stringify(Array(10).fill(1000)));
  check("drip split remainder to early runs", JSON.stringify(splitDrip(1000, 3)) === JSON.stringify([334, 333, 333]));
  check("drip split sums to total", splitDrip(12345, 7).reduce((a, b) => a + b, 0) === 12345);
  const balBeforeDrip = Number(await walletBalance(s(custA.user.id)));
  const drip = await createDripOrder({ tenant: tenantA, userId: s(custA.user.id), serviceId: svcId,
    link: "https://x.com/a", totalQuantity: 3000, runs: 3, intervalMinutes: 60, idempotencyKey: `drip-${suffix}` });
  check("drip first run placed immediately", Number(drip.completed_runs) === 1 && drip.status === "active");
  check("drip charged only first run ($1)", Math.abs(Number(await walletBalance(s(custA.user.id))) - (balBeforeDrip - 1)) < 0.000001);
  const dripAgain = await createDripOrder({ tenant: tenantA, userId: s(custA.user.id), serviceId: svcId,
    link: "https://x.com/a", totalQuantity: 3000, runs: 3, intervalMinutes: 60, idempotencyKey: `drip-${suffix}` });
  check("drip creation idempotent", dripAgain.id === drip.id && Math.abs(Number(await walletBalance(s(custA.user.id))) - (balBeforeDrip - 1)) < 0.000001);
  await assert.rejects(() => createDripOrder({ tenant: tenantB, userId: s(custB.user.id), serviceId: svcId,
    link: "https://x.com/a", totalQuantity: 3000, runs: 3, intervalMinutes: 60, idempotencyKey: `drip-iso-${suffix}` }), /Service not found/);
  check("cross-tenant drip blocked", true);
  check("drip second run processes", await processDripRun(s(drip.id)));
  check("drip second run charged $1", Math.abs(Number(await walletBalance(s(custA.user.id))) - (balBeforeDrip - 2)) < 0.000001);
  const dripOrders = await query("SELECT * FROM orders WHERE drip_id=$1", [drip.id]);
  check("drip runs are real tagged orders", dripOrders.length === 2);
  await query("UPDATE drip_orders SET status='paused' WHERE id=$1", [drip.id]);
  check("paused drip does not process", !(await processDripRun(s(drip.id))));

  // ---- Payment methods: none by default; tenant adds manually; bonus once ----
  const methods = await ensurePaymentMethods(tenantA);
  check("no payment methods by default on a new panel", methods.length === 0);
  check("new panel currency defaults to USD", s(tenantA.currency) === "USD");
  await query("INSERT INTO payment_methods(id,tenant_id,name,details,bonus_pct,logo_url) VALUES($1,$2,'Bank transfer','Demo account',10,'preset:bank')",
    [id(), tenantA.id]);
  const balBeforeBonus = Number(await walletBalance(s(custA.user.id)));
  const bonusPayId = id();
  await query("INSERT INTO payments(id,tenant_id,user_id,method,amount,proof,reference) VALUES($1,$2,$3,'Bank transfer',10,'TIDBONUS',$4)",
    [bonusPayId, tenantA.id, custA.user.id, `pay:${bonusPayId}`]);
  await approvePayment(s(tenantA.id), bonusPayId);
  await approvePayment(s(tenantA.id), bonusPayId);
  check("deposit + 10% bonus credited exactly once", Math.abs(Number(await walletBalance(s(custA.user.id))) - (balBeforeBonus + 11)) < 0.000001);

  // ---- Checklist: low wallet pause, discount, custom commission, refund reason, events ----
  await query("UPDATE tenants SET platform_balance=0.01 WHERE id=$1", [tenantA.id]);
  const balBeforeLow = Number(await walletBalance(s(custA.user.id)));
  const lowOrder = await placeOrder({ tenant: tenantA, userId: s(custA.user.id), serviceId: svcId, link: "https://x.com/a", quantity: 1000, idempotencyKey: `low-${suffix}` });
  check("low platform wallet never blocks order (free selling)", Boolean(lowOrder.id) && Number(await walletBalance(s(custA.user.id))) === balBeforeLow - 1);
  await query("UPDATE tenants SET platform_balance=10, commission_pct_override=10 WHERE id=$1", [tenantA.id]);
  await query("UPDATE users SET discount_pct=50 WHERE id=$1", [custA.user.id]);
  const balBeforeDiscount = Number(await walletBalance(s(custA.user.id)));
  const oDisc = await placeOrder({ tenant: tenantA, userId: s(custA.user.id), serviceId: svcId, link: "https://x.com/a", quantity: 1000, idempotencyKey: `disc-${suffix}` });
  check("per-user 50% discount applied server-side", Math.abs(Number(oDisc.charge) - 0.5) < 0.000001 &&
    Math.abs(Number(await walletBalance(s(custA.user.id))) - (balBeforeDiscount - 0.5)) < 0.000001);
  await query("UPDATE users SET discount_pct=0 WHERE id=$1", [custA.user.id]);
  await completeOrder(s(tenantA.id), s(oDisc.id));
  const commRow = await one("SELECT commission_amount FROM orders WHERE id=$1", [oDisc.id]);
  check("commission_amount stays 0 even with old override set", Math.abs(Number(commRow?.commission_amount)) < 0.000001);
  await query("UPDATE tenants SET commission_pct_override=NULL WHERE id=$1", [tenantA.id]);
  const oRefund = await placeOrder({ tenant: tenantA, userId: s(custA.user.id), serviceId: svcId, link: "https://x.com/a", quantity: 1000, idempotencyKey: `refund-reason-${suffix}` });
  await refundOrder(s(tenantA.id), s(oRefund.id), "partial", 400, "Provider delivered 600 only");
  const refundRow = await one("SELECT refund_reason,status FROM orders WHERE id=$1", [oRefund.id]);
  check("partial refund stores reason", refundRow?.status === "partial" && String(refundRow?.refund_reason).includes("600"));
  const events = await query("SELECT event FROM order_events WHERE order_id=$1", [oDisc.id]);
  check("order events logged (created/completed, no commission)",
    ["created", "completed"].every((e) => events.some((x) => x.event === e)) &&
    !events.some((x) => x.event === "commission"));

  // ---- Checklist: payment fee + deposit promo + referral, exactly once ----
  await query("UPDATE tenants SET referral_bonus_pct=10 WHERE id=$1", [tenantA.id]);
  await query(`INSERT INTO coupons(id,tenant_id,code,amount,kind,percent,min_amount,max_uses,max_per_user)
    VALUES($1,$2,$3,0,'deposit_bonus',20,5,100,1)`, [id(), tenantA.id, `BONUS-${suffix}`.toUpperCase()]);
  await query("UPDATE payment_methods SET fee_pct=10, bonus_pct=0 WHERE tenant_id=$1 AND name='Bank transfer'", [tenantA.id]);
  const refCode = s((await one("SELECT referral_code FROM users WHERE id=$1", [custA.user.id]))?.referral_code);
  const referred = await signupCustomer(s(panelA.slug), `referred-${suffix}@test.local`, "Referred", "Password123!", refCode);
  const referrerBefore = Number((await one("SELECT affiliate_balance FROM users WHERE id=$1", [custA.user.id]))?.affiliate_balance ?? 0);
  const promoPayId = id();
  await query("INSERT INTO payments(id,tenant_id,user_id,method,amount,proof,reference,promo_code) VALUES($1,$2,$3,'Bank transfer',10,'TIDPROMO',$4,$5)",
    [promoPayId, tenantA.id, referred.user.id, `pay:${promoPayId}`, `BONUS-${suffix}`.toUpperCase()]);
  await approvePayment(s(tenantA.id), promoPayId);
  await approvePayment(s(tenantA.id), promoPayId);
  // $10 - 10% fee = $9 net + 20% promo on net ($1.80) = $10.80; referrer +10% of net ($0.90), once.
  check("fee + deposit promo credited exactly once", Math.abs(Number(await walletBalance(s(referred.user.id))) - 10.8) < 0.000001);
  check("referral bonus to affiliate balance exactly once",
    Math.abs(Number((await one("SELECT affiliate_balance FROM users WHERE id=$1", [custA.user.id]))?.affiliate_balance ?? 0) - (referrerBefore + 0.9)) < 0.000001);
  await query("UPDATE payment_methods SET fee_pct=0 WHERE tenant_id=$1 AND name='Bank transfer'", [tenantA.id]);
  await query("UPDATE tenants SET referral_bonus_pct=0 WHERE id=$1", [tenantA.id]);

  const parentFresh = await tenantBySlug(s(panelA.slug));
  // ---- Checklist: popups targeting, TOTP, blocked identity ----
  await query("INSERT INTO popups(id,tenant_id,title,body,target,enabled) VALUES($1,$2,'Guest sale','Guests only','guest',true)",
    [id(), tenantA.id]);
  const guestPopup = await activePopup(parentFresh, "guest");
  const customerPopup = await activePopup(parentFresh, "customer");
  check("popup targeting guest vs customer", guestPopup?.title === "Guest sale" && customerPopup?.title !== "Guest sale");
  const secret = newTotpSecret();
  check("totp secret generated", secret.length >= 16);
  check("totp wrong code rejected", !verifyTotp(secret, "000000") || verifyTotp(secret, "000000") === false);
  await query("UPDATE users SET totp_secret_enc=$1, totp_enabled=true WHERE id=$2", [encryptSecret(secret), custB.user.id]);
  const step1 = await login(s(panelB.slug), "same@test.local", "Password123!", "");
  check("2FA step 1: password ok -> challenge, no session yet",
    step1.requires2fa === true && Boolean(step1.challenge) && !step1.session && !step1.user);
  await assert.rejects(() => login(s(panelB.slug), "", "", "000000", step1.challenge), /not correct|authenticator/);
  check("2FA step 2: wrong code rejected", true);
  const step2 = await login(s(panelB.slug), "", "", currentTotp(secret), step1.challenge);
  check("2FA step 2: correct code logs in", Boolean(step2.session) && step2.user?.email === "same@test.local");
  await assert.rejects(() => login(s(panelB.slug), "", "", currentTotp(secret), step1.challenge), /expired/);
  check("2FA challenge is single-use", true);
  const sessRow = await one("SELECT expires_at, now() AS now FROM sessions WHERE user_id=$1 ORDER BY created_at DESC LIMIT 1", [custB.user.id]);
  const days = (new Date(String(sessRow!.expires_at)).getTime() - new Date(String(sessRow!.now)).getTime()) / 86400000;
  check("server session lasts 7 days", days > 6.9 && days <= 7.01);
  await query("INSERT INTO blocked_identities(id,kind,value,reason) VALUES($1,'domain','blocked.test','test')", [id()]);
  await assert.rejects(() => signupPlatform(`x-${suffix}@blocked.test`, "Blocked", "Password123!"), /Registration is not available/);
  check("blocked domain signup rejected", true);

  // ---- Checklist: statistics reconcile with ledger ----
  const ledgerSum = await one("SELECT COALESCE(SUM(amount),0) AS total FROM ledger WHERE user_id=$1 AND type<>'referral_bonus'", [custA.user.id]);
  check("wallet balance equals ledger sum", Math.abs(Number(ledgerSum?.total) - Number(await walletBalance(s(custA.user.id)))) < 0.000001);
  const commSum = await one("SELECT COALESCE(SUM(commission_amount),0) AS total FROM orders WHERE tenant_id=$1", [tenantA.id]);
  const commTx = await one("SELECT COALESCE(SUM(-amount),0) AS total FROM platform_transactions WHERE tenant_id=$1 AND type='commission'", [tenantA.id]);
  check("order commission equals commission ledger", Math.abs(Number(commSum?.total) - Number(commTx?.total)) < 0.000001);


  // ---- V4 integrations: partial updates, secrets, public exposure ----
  const act = async (body: Record<string, unknown>) => {
    const req = new NextRequest("http://localhost/api/action", { method: "POST",
      headers: { "content-type": "application/json", cookie: `pf_session=${a.session}` },
      body: JSON.stringify({ slug: panelA.slug, ...body }) });
    const res = await apiPost(req, { params: Promise.resolve({ path: ["action"] }) });
    return { status: res.status, data: await res.json() as Record<string, any> };
  };
  const getApi = async (path: string[], cookie = "") => {
    const req = new NextRequest(`http://localhost/api/${path.join("/")}`,
      { headers: cookie ? { cookie: `pf_session=${cookie}` } : {} });
    const res = await apiGet(req, { params: Promise.resolve({ path }) });
    return { status: res.status, data: await res.json() as Record<string, any> };
  };
  check("v4 tenant columns default empty", tenantA.gtm_id === "" && tenantA.discord_webhook_enc === "" &&
    tenantA.custom_head_code === "" && tenantA.turnstile_site_key === "");
  const saved = await act({ action: "a.integrations", gaId: "G-TEST123", gtmId: "gtm-abc123",
    tiktokPixelId: "C123ABC456", socialX: "@panelx", socialDiscord: "discord.gg/panel",
    discordWebhook: "https://discord.com/api/webhooks/123/secret-token",
    slackWebhook: "https://hooks.slack.com/services/T000/B000/secret",
    turnstileSiteKey: "0x4AAAAAAAtest", turnstileSecret: "0x4AAAAAAA-secret",
    livechatProvider: "Tawk", livechatId: "abc123/widget1",
    customHeadCode: "<meta name=\"x\" content=\"1\">", customFooterCode: "<!-- foot -->" });
  check("v4 integrations save ok + configured flags", saved.status === 200 &&
    saved.data.integrationsConfigured.gtm === true && saved.data.integrationsConfigured.discordWebhook === true &&
    saved.data.integrationsConfigured.slackWebhook === true && saved.data.integrationsConfigured.turnstile === true &&
    saved.data.integrationsConfigured.livechat === true);
  const tV4 = await tenantBySlug(s(panelA.slug));
  check("v4 plain fields stored, gtm uppercased", tV4.gtm_id === "GTM-ABC123" && tV4.social_x === "@panelx" &&
    tV4.livechat_provider === "tawk" && String(tV4.custom_head_code).includes("meta"));
  check("v4 secrets encrypted at rest", !String(tV4.discord_webhook_enc).includes("secret-token") &&
    !String(tV4.slack_webhook_enc).includes("hooks.slack.com") && !String(tV4.turnstile_secret_enc).includes("secret"));
  const encBefore = String(tV4.discord_webhook_enc);
  await act({ action: "a.integrations", socialX: "@newx" });
  const tPartial = await tenantBySlug(s(panelA.slug));
  check("partial update touches only sent fields", tPartial.social_x === "@newx" &&
    tPartial.gtm_id === "GTM-ABC123" && String(tPartial.discord_webhook_enc) === encBefore);
  await act({ action: "a.integrations", discordWebhook: "" });
  check("blank secret keeps saved value", String((await tenantBySlug(s(panelA.slug))).discord_webhook_enc) === encBefore);
  check("invalid GTM rejected", (await act({ action: "a.integrations", gtmId: "GTM" })).status === 400);
  check("http discord webhook rejected", (await act({ action: "a.integrations",
    discordWebhook: "http://discord.com/api/webhooks/1/x" })).status === 400);
  check("non-slack host rejected", (await act({ action: "a.integrations",
    slackWebhook: "https://example.com/hook" })).status === 400);
  const panelPub = await getApi(["panel", s(panelA.slug)]);
  check("panel public data exposes non-secret v4 fields", panelPub.data.tenant.gtm_id === "GTM-ABC123" &&
    panelPub.data.tenant.tiktok_pixel_id === "C123ABC456" && panelPub.data.tenant.social_x === "@newx" &&
    panelPub.data.tenant.turnstile_site_key === "0x4AAAAAAAtest" &&
    panelPub.data.tenant.livechat_provider === "tawk" && String(panelPub.data.tenant.custom_footer_code).includes("foot"));
  const pubJson = JSON.stringify(panelPub.data);
  check("panel public data never leaks secrets", !pubJson.includes("secret-token") &&
    !("discord_webhook_enc" in panelPub.data.tenant) && !("turnstile_secret_enc" in panelPub.data.tenant) &&
    !("slack_webhook_enc" in panelPub.data.tenant));
  for (const kind of ["ga", "gtm", "tiktok", "turnstile"]) {
    const r = await act({ action: "a.integration-test", kind });
    check(`integration-test ${kind} format ok`, r.status === 200 && String(r.data.message).includes("valid"));
  }
  check("integration-test meta unsaved rejected",
    (await act({ action: "a.integration-test", kind: "meta" })).status === 400);
  await act({ action: "a.integrations", clearDiscordWebhook: true });
  const tCleared = await tenantBySlug(s(panelA.slug));
  check("clearDiscordWebhook removes secret, slack kept", tCleared.discord_webhook_enc === "" &&
    Boolean(tCleared.slack_webhook_enc));
  check("integration-test discord unconfigured rejected",
    (await act({ action: "a.integration-test", kind: "discord" })).status === 400);
  const adminData = await getApi(["admin", s(panelA.slug)], a.session);
  check("admin integrationsConfigured booleans", adminData.data.integrationsConfigured.discordWebhook === false &&
    adminData.data.integrationsConfigured.slackWebhook === true &&
    adminData.data.integrationsConfigured.gtm === true &&
    !JSON.stringify(adminData.data).includes("hooks.slack.com"));


  // ---- V5: service settings, registration fields, pages/blog ----
  const normSettings = normalizeServiceSettings({ drip_feed_enabled: false, massOrder: false,
    showApiPage: false, packageQuantities: "250, 1000, 1000", defaultQuantity: 500,
    priceDisplay: "per100", popularServiceIds: [svcId] });
  check("service settings aliases normalised", normSettings.dripFeedEnabled === false &&
    normSettings.multipleOrderEnabled === false && normSettings.apiEnabled === false &&
    normSettings.showApiPage === false && JSON.stringify(normSettings.packageQuantities) === "[250,1000]" &&
    normSettings.defaultQuantity === 500 && normSettings.priceDisplay === "per100" &&
    normSettings.showPricePer1000 === false && normSettings.popularServiceIds[0] === svcId);
  assert.throws(() => normalizeServiceSettings({ priceDisplay: "per7" }), /priceDisplay/);
  check("bad priceDisplay rejected", true);
  const regFieldsNorm = normalizeRegistrationFields([
    { label: "WhatsApp number", type: "phone", required: true },
    { label: "Country", type: "select", required: true, options: ["Pakistan", "India"] },
    { label: "Agree to rules", type: "checkbox", required: true }]);
  check("registration fields normalised (phone->tel, keys derived)",
    regFieldsNorm[0].type === "tel" && regFieldsNorm[0].key === "whatsapp_number" && regFieldsNorm[1].options.length === 2);
  assert.throws(() => normalizeRegistrationFields(Array.from({ length: 21 }, (_, i) => ({ label: `F${i}` }))), /20/);
  check("more than 20 registration fields rejected", true);
  assert.throws(() => validateCustomFields(regFieldsNorm, { whatsapp_number: "03001234567", country: "Mars", agree_to_rules: true }), /valid option/);
  check("select value outside options rejected", true);

  const settingsSaved = await act({ action: "a.service-settings", settings: { dripFeedEnabled: false, defaultQuantity: 250 } });
  check("a.service-settings saves + returns parsed", settingsSaved.status === 200 &&
    settingsSaved.data.service_settings.dripFeedEnabled === false && settingsSaved.data.service_settings.defaultQuantity === 250);
  const fieldsSaved = await act({ action: "a.registration-fields", fields: regFieldsNorm });
  check("a.registration-fields saves + returns parsed", fieldsSaved.status === 200 &&
    fieldsSaved.data.registration_fields.length === 3);
  const pubV5 = await getApi(["panel", s(panelA.slug)]);
  check("publicTenant exposes parsed settings + fields", pubV5.data.tenant.service_settings.dripFeedEnabled === false &&
    pubV5.data.tenant.registration_fields.length === 3);
  check("system pages seeded on panel creation", ["terms", "privacy", "contact"].every((slug) =>
    pubV5.data.pages.some((pg: Record<string, unknown>) => pg.slug === slug && pg.kind === "page" && pg.show_in_footer === true)));

  await assert.rejects(() => signupCustomer(s(panelA.slug), `nocustom-${suffix}@test.local`, "No Custom", "Password123!"),
    /WhatsApp number is required/);
  check("signup without required custom fields rejected", true);
  const withCustom = await signupCustomer(s(panelA.slug), `custom-${suffix}@test.local`, "Custom", "Password123!", undefined,
    { customFields: { whatsapp_number: "03001234567", country: "Pakistan", agree_to_rules: true, injected: "x" } });
  const customRow = await one("SELECT custom_fields_json FROM users WHERE id=$1", [withCustom.user.id]);
  const storedCustom = JSON.parse(String(customRow?.custom_fields_json || "{}"));
  check("custom fields stored, unknown keys dropped", storedCustom.country === "Pakistan" &&
    storedCustom.agree_to_rules === true && !("injected" in storedCustom) &&
    (withCustom.user as unknown as { custom_fields: Record<string, unknown> }).custom_fields.country === "Pakistan");

  const blogSaved = await act({ action: "a.page-save", pageSlug: "first-post", title: "First Post",
    body: "Hello blog", kind: "blog", metaTitle: "First Post | Panel A", metaDescription: "Intro",
    excerpt: "Short intro", coverUrl: "https://example.com/cover.png", showInFooter: false });
  check("a.page-save blog with meta/excerpt/cover", blogSaved.status === 200);
  const pubBlog = await getApi(["panel", s(panelA.slug)]);
  const blogRow = pubBlog.data.pages.find((pg: Record<string, unknown>) => pg.slug === "first-post");
  check("pages query exposes kind/meta/excerpt/cover/show_in_footer", blogRow?.kind === "blog" &&
    blogRow?.meta_title === "First Post | Panel A" && blogRow?.excerpt === "Short intro" &&
    blogRow?.cover_url === "https://example.com/cover.png" && blogRow?.show_in_footer === false);
  check("bad page kind rejected", (await act({ action: "a.page-save", pageSlug: "x1", title: "X", kind: "wiki" })).status === 400);
  await ensureSystemPages(await tenantBySlug(s(panelA.slug)));
  const systemCount = await one("SELECT count(*)::int AS c FROM tenant_pages WHERE tenant_id=$1 AND slug IN ('terms','privacy','contact')", [tenantA.id]);
  check("ensureSystemPages idempotent (no duplicates)", Number(systemCount?.c) === 3);
  // Reset so later/manual checks see defaults again
  await act({ action: "a.registration-fields", fields: [] });
  await act({ action: "a.service-settings", settings: {} });

  // ---- V8: scoped session cookies (admin + customer stay logged in together) ----
  const loginReq = (body: Record<string, unknown>) => apiPost(new NextRequest("https://example.com/api/auth/login", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
    { params: Promise.resolve({ path: ["auth", "login"] }) });
  const adminLogin = await loginReq({ email: `a-${suffix}@test.local`, password: "Password123!" });
  const adminCookie = adminLogin.headers.get("set-cookie") || "";
  check("platform login sets pf_session 7-day httpOnly cookie",
    adminCookie.includes("pf_session=") && /Max-Age=604800/i.test(adminCookie) && /HttpOnly/i.test(adminCookie));
  const custLogin = await loginReq({ slug: panelA.slug, email: "same@test.local", password: "Password123!" });
  const custCookie = custLogin.headers.get("set-cookie") || "";
  check("customer login sets separate panel cookie (admin session untouched)",
    custCookie.includes(`pf_c_${panelA.slug}=`) && !custCookie.startsWith("pf_session="));
  const adminToken = /pf_session=([^;]+)/.exec(adminCookie)?.[1] || "";
  const custToken = new RegExp(`pf_c_${panelA.slug}=([^;]+)`).exec(custCookie)?.[1] || "";
  const both = `pf_session=${adminToken}; pf_c_${panelA.slug}=${custToken}`;
  const adminAfter = await apiGet(new NextRequest(`https://example.com/api/admin/${panelA.slug}`,
    { headers: { cookie: both } }), { params: Promise.resolve({ path: ["admin", s(panelA.slug)] }) });
  check("admin still logged in after customer login (refresh-safe)", adminAfter.status === 200);
  const custAfter = await apiGet(new NextRequest(`https://example.com/api/customer/${panelA.slug}`,
    { headers: { cookie: both } }), { params: Promise.resolve({ path: ["customer", s(panelA.slug)] }) });
  check("customer still logged in alongside admin", custAfter.status === 200);
  check("4 pre-built themes", THEMES.length === 4);

  // ---- V9: SocPanel settings, custom prices, discount tiers, top users ----
  const def9 = normalizeServiceSettings({});
  check("v9 settings defaults", def9.cancelFailedAuto === false && def9.avgTimeEnabled === true &&
    def9.fastOrderEnabled === true && def9.discountEnabled === false && def9.discountTiers.length === 0 &&
    def9.affiliateEnabled === true && def9.top10Enabled === false &&
    JSON.stringify(def9.displayCurrencies) === JSON.stringify(["USD", "PKR", "CAD", "EUR", "BDT", "INR"]) &&
    JSON.stringify(def9.packageQuantities) === "[100,500,1000,2500,5000]" && def9.defaultQuantity === 100);
  const norm9 = normalizeServiceSettings({ cancel_failed_auto: true, avg_time_enabled: false,
    fast_order_enabled: false, discount_enabled: true, affiliate_enabled: false, top_10_enabled: true,
    discount_tiers: [{ spent: 100, pct: 5 }, { spent: 50, pct: 120 }, { spent: 100, pct: 8 }, { spent: -1, pct: 5 }],
    display_currencies: ["pkr", "usd", "PKR", "x", "EURO", "eur"] });
  check("v9 settings snake_case aliases + tier/currency normalisation",
    norm9.cancelFailedAuto === true && norm9.avgTimeEnabled === false && norm9.fastOrderEnabled === false &&
    norm9.discountEnabled === true && norm9.affiliateEnabled === false && norm9.top10Enabled === true &&
    JSON.stringify(norm9.discountTiers) === JSON.stringify([{ spent: 50, pct: 90 }, { spent: 100, pct: 8 }]) &&
    JSON.stringify(norm9.displayCurrencies) === JSON.stringify(["USD", "PKR", "EUR"]));
  check("discountTierPct picks highest reached tier, off = 0",
    discountTierPct(norm9, 49) === 0 && discountTierPct(norm9, 50) === 90 &&
    discountTierPct({ discountEnabled: false, discountTiers: norm9.discountTiers }, 1000) === 0);
  const erCustom = effectiveRate({ listRate: "2", customRate: "0.5", quantity: 1000, userDiscountPct: 0,
    settings: { discountEnabled: true, discountTiers: [{ spent: 5, pct: 10 }] }, spent: 10 });
  check("effectiveRate custom price + tier discount", erCustom.customPrice && erCustom.charge === "0.450000" &&
    erCustom.discountPct === 10 && erCustom.tierPct === 10);
  const erFixed = effectiveRate({ listRate: "20", customRate: "15", kind: "custom", quantity: 1 });
  check("effectiveRate custom-kind fixed price override", erFixed.charge === "15.000000" && erFixed.customPrice);

  const cust9 = await signupCustomer(s(panelA.slug), `v9-${suffix}@test.local`, "V9 Buyer", "Password123!");
  await adjustBalance(s(tenantA.id), s(cust9.user.id), "100", "v9 fund", `v9fund:${suffix}`);
  await act({ action: "a.service-settings", settings: { discountEnabled: true,
    discountTiers: [{ spent: 5, pct: 10 }], top10Enabled: true } });
  const v9o1 = await placeOrder({ tenant: tenantA, userId: s(cust9.user.id), serviceId: svcId,
    link: "https://x.com/v9", quantity: 10000, idempotencyKey: `v9-1-${suffix}` });
  check("tier not applied before threshold spent", Number(v9o1.charge) === 10);
  const v9o2 = await placeOrder({ tenant: tenantA, userId: s(cust9.user.id), serviceId: svcId,
    link: "https://x.com/v9", quantity: 1000, idempotencyKey: `v9-2-${suffix}` });
  check("tier discount charge after threshold ($1 -> $0.90)", Number(v9o2.charge) === 0.9);
  const cpSet = await act({ action: "a.customer-custom-price", customerId: cust9.user.id, serviceId: svcId, rate: 0.5 });
  check("a.customer-custom-price sets + returns customer prices", cpSet.status === 200 &&
    cpSet.data.customPrices.length === 1 && Number(cpSet.data.customPrices[0].rate_per_1000) === 0.5 &&
    cpSet.data.customPrices[0].customer_id === cust9.user.id);
  const custData9 = await getApi(["customer", s(panelA.slug)], cust9.session);
  check("customer data: myCustomPrices/topUsers/myDiscountPct", custData9.status === 200 &&
    custData9.data.myCustomPrices.length === 1 && custData9.data.topUsers.length > 0 &&
    custData9.data.myDiscountPct === 10 && custData9.data.discountTiers.length === 1);
  const v9o3 = await placeOrder({ tenant: tenantA, userId: s(cust9.user.id), serviceId: svcId,
    link: "https://x.com/v9", quantity: 1000, idempotencyKey: `v9-3-${suffix}` });
  check("custom price charge with tier discount ($0.50 -> $0.45)", Number(v9o3.charge) === 0.45);
  const v9Event = await one("SELECT detail FROM order_events WHERE order_id=$1 AND event='created'", [v9o3.id]);
  check("order event mentions custom price + discount", /custom price/.test(s(v9Event?.detail)) && /discount/.test(s(v9Event?.detail)));
  const admin9 = await getApi(["admin", s(panelA.slug)], a.session);
  check("admin data: customPrices/topUsers/users spent+last_seen", admin9.status === 200 &&
    admin9.data.customPrices.length >= 1 && admin9.data.topUsers.length > 0 &&
    typeof admin9.data.topUsers[0].spent === "string" && typeof admin9.data.topUsers[0].orders === "number" &&
    admin9.data.users.length === admin9.data.customers.length &&
    admin9.data.users.every((u: Record<string, unknown>) => "spent" in u && "last_seen" in u));
  const cpClear = await act({ action: "a.customer-custom-price", customerId: cust9.user.id, serviceId: svcId, rate: "" });
  check("custom price cleared by empty rate", cpClear.status === 200 && cpClear.data.customPrices.length === 0);
  const prof9 = await act({ action: "a.customer-profile-update", customerId: cust9.user.id,
    name: "V9 Renamed", email: `v9-new-${suffix}@test.local` });
  const profRow = await one("SELECT name,email FROM users WHERE id=$1", [cust9.user.id]);
  check("a.customer-profile-update", prof9.status === 200 && profRow?.name === "V9 Renamed" &&
    profRow?.email === `v9-new-${suffix}@test.local`);
  check("profile email clash rejected", (await act({ action: "a.customer-profile-update",
    customerId: cust9.user.id, name: "X", email: "same@test.local" })).status === 409);
  const chat9 = await act({ action: "a.customer-chat", customerId: cust9.user.id, message: "Hello from admin" });
  const chatTicket = chat9.data.ticketId ? await one("SELECT subject FROM tickets WHERE id=$1", [chat9.data.ticketId]) : null;
  check("a.customer-chat creates ticket", chat9.status === 200 && Boolean(chat9.data.ticketId) &&
    chatTicket?.subject === "Hello from admin");
  await act({ action: "a.service-settings", settings: {} });

  // ---- v14: display-currency formatter (wallet stays USD) ----
  check("formatter PKR converts, no $", formatDisplayMoney(10, "PKR", 280) === "PKR 2,800.00");
  check("formatter INR symbol, no $", formatDisplayMoney(10, "INR", 84).includes("₹") &&
    !formatDisplayMoney(10, "INR", 84).includes("$"));
  check("formatter USD keeps $ style", formatDisplayMoney(10, "USD", 1) === "$10.00" &&
    formatDisplayMoney("0.35", "USD", 1) === "$0.35");
  check("formatter missing rate falls back to honest USD", formatDisplayMoney(10, "PKR", 0) === "$10.00");
  check("formatter converted amounts exactly 2 decimals", formatDisplayMoney(0.1, "EUR", 0.9).includes("0.09") &&
    formatDisplayMoney(1, "PKR", 276.00272) === "PKR 276.00" &&
    formatDisplayMoney(0.001, "PKR", 276.00272) === "PKR 0.28");
  check("currencySymbol + displayToUsd round-trip", currencySymbol("INR") === "₹" &&
    currencySymbol("PKR") === "PKR" && displayToUsd(2800, "PKR", 280) === 10 &&
    displayToUsd(10, "USD", 1) === 10);

  // ---- v14: customer settings — email change + revoke old sessions ----
  const custAct = async (body: Record<string, unknown>) => {
    const req = new NextRequest("http://localhost/api/action", { method: "POST",
      headers: { "content-type": "application/json",
        cookie: `pf_c_${s(panelA.slug)}=${cust9.session}` },
      body: JSON.stringify({ slug: panelA.slug, ...body }) });
    const res = await apiPost(req, { params: Promise.resolve({ path: ["action"] }) });
    return { status: res.status, data: await res.json() as Record<string, unknown> };
  };
  const emailNoPw = await custAct({ action: "c.profile", name: "V9 Renamed", currency: "PKR",
    language: "en", email: `v14-${suffix}@test.local` });
  check("c.profile email change needs current password", emailNoPw.status === 400);
  const emailOk = await custAct({ action: "c.profile", name: "V9 Renamed", currency: "PKR",
    language: "en", email: `v14-${suffix}@test.local`, currentPassword: "Password123!" });
  const emailRow = await one("SELECT email,currency FROM users WHERE id=$1", [cust9.user.id]);
  check("c.profile email + currency saved", emailOk.status === 200 && emailOk.data.emailChanged === true &&
    emailRow?.email === `v14-${suffix}@test.local` && emailRow?.currency === "PKR");
  const pwWrong = await custAct({ action: "c.change-password", current: "WrongPass123",
    next: "NewPassword123!", revokeSessions: true });
  check("c.change-password wrong old password rejected", pwWrong.status === 400);
  for (const extra of ["extra1", "extra2"])
    await query("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES($1,$2,now() + interval '7 days')",
      [sha256(`${extra}-${suffix}`), cust9.user.id]);
  const pwOk = await custAct({ action: "c.change-password", current: "Password123!",
    next: "NewPassword123!", revokeSessions: true });
  const sessLeft = await one("SELECT count(*)::int AS c FROM sessions WHERE user_id=$1", [cust9.user.id]);
  check("c.change-password revokes other sessions, keeps current",
    pwOk.status === 200 && pwOk.data.revokedSessions === 2 && Number(sessLeft?.c) === 1);
  const relogin = await login(s(panelA.slug), `v14-${suffix}@test.local`, "NewPassword123!", "");
  check("login works with new email + new password", Boolean(relogin.session));

  // Regression (live 500, 26 Dec): schema v9 shipped but db.ts migration gate
  // stayed at 8, so live Neon never got user_service_prices/last_seen_at and
  // /api/admin/<slug> 500'd. Marker must reach SCHEMA_VERSION after init.
  const meta = await one("SELECT version FROM pf_schema_meta WHERE id=1");
  check("schema marker reaches SCHEMA_VERSION", Number(meta?.version) === SCHEMA_VERSION);
  const v9cols = await one(`SELECT
    (SELECT count(*)::int FROM information_schema.columns WHERE table_name='users' AND column_name='last_seen_at') AS last_seen,
    (SELECT count(*)::int FROM information_schema.tables WHERE table_name='user_service_prices') AS custom_prices`);
  check("v9 objects exist (last_seen_at + user_service_prices)",
    Number(v9cols?.last_seen) === 1 && Number(v9cols?.custom_prices) === 1);

  // ---- v15: Library (media name/kind, in-use delete warning) + service icon ----
  const png1x1 = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=";
  const up = await act({ action: "a.media-upload", dataUrl: png1x1, kind: "icon", name: "my-icon.png" });
  check("media upload returns library url", up.status === 200 && String(up.data.url).startsWith("/api/media/"));
  const mediaId = String(up.data.url).split("/").pop();
  const adminLib = await getApi(["admin", s(panelA.slug)], a.session);
  check("admin data media library lists upload with name+kind", adminLib.status === 200 &&
    (adminLib.data.media as Record<string, unknown>[]).some((m) => m.id === mediaId && m.name === "my-icon.png" && m.kind === "icon"));
  const svcIcon = await act({ action: "a.service-save", name: "Icon Service", rate: 2, min: 10, max: 1000,
    icon: "heart", iconUrl: up.data.url });
  const iconRow = await one("SELECT icon,icon_url FROM services WHERE tenant_id=$1 AND name='Icon Service'", [tenantA.id]);
  check("service-save persists icon + custom icon_url", svcIcon.status === 200 &&
    iconRow?.icon === "heart" && iconRow?.icon_url === up.data.url);
  const delBlocked = await act({ action: "a.media-delete", mediaId });
  check("media delete warns when in use", delBlocked.status === 200 && delBlocked.data.ok === false &&
    Array.isArray(delBlocked.data.inUse) && (delBlocked.data.inUse as string[]).some((x) => x.includes("Service icon")));
  const delForce = await act({ action: "a.media-delete", mediaId, force: true });
  const gone = await one("SELECT id FROM media_assets WHERE id=$1", [mediaId]);
  check("media force delete removes library row", delForce.status === 200 && delForce.data.ok === true && !gone);
  check("media delete unknown id 404", (await act({ action: "a.media-delete", mediaId })).status === 404);


  // ---- v11: premium, paid announcements, limits, branding, blacklist ----
  check("v11 prices", PREMIUM_PRICE_USD === 0.99 && ANNOUNCE_PRICES.notification === 0.19 &&
    ANNOUNCE_PRICES.banner === 0.49 && ANNOUNCE_PRICES.both === 0.68 && FREE_SERVICE_LIMIT === 1000);
  check("isPremium lifetime: plan/flag/legacy premium_until, no expiry", isPremium({ plan_id: "premium" }) &&
    isPremium({ plan_id: "free", premium_lifetime: true }) &&
    isPremium({ plan_id: "free", premium_until: new Date(Date.now() + 86400000).toISOString() }) &&
    isPremium({ plan_id: "free", premium_until: new Date(Date.now() - 1000).toISOString() }) &&
    !isPremium({ plan_id: "free" }));
  check("blacklist country/ip/cidr/prefix", isBlacklisted(["PK"], "pk", "") &&
    isBlacklisted(["203.0.113.0/24"], "", "203.0.113.9") &&
    isBlacklisted(["203.0.113.*"], "", "203.0.113.9") &&
    !isBlacklisted(["PK", "203.0.113.0/24"], "US", "198.51.100.9") &&
    JSON.stringify(parseIpBlacklist('["PK","PK"]')) === '["PK"]');
  const v11cols = await one(`SELECT
    (SELECT count(*)::int FROM information_schema.columns WHERE table_name='tenants' AND column_name IN ('premium_until','announcement_expires_at','announcement_id','ip_blacklist_json')) AS tenant_cols,
    (SELECT count(*)::int FROM information_schema.columns WHERE table_name='payment_methods' AND column_name IN ('require_txn_id','require_proof')) AS method_cols,
    (SELECT count(*)::int FROM information_schema.columns WHERE table_name='payments' AND column_name='txn_id') AS txn_col,
    (SELECT count(*)::int FROM information_schema.columns WHERE table_name='tickets' AND column_name IN ('solved_at','last_message_at')) AS ticket_cols,
    (SELECT count(*)::int FROM information_schema.tables WHERE table_name IN ('announcements','announcement_dismissals')) AS ann_tables`);
  check("v11 schema objects exist", Number(v11cols?.tenant_cols) === 4 && Number(v11cols?.method_cols) === 2 &&
    Number(v11cols?.txn_col) === 1 && Number(v11cols?.ticket_cols) === 2 && Number(v11cols?.ann_tables) === 2);
  const premiumPlan = await one("SELECT * FROM plans WHERE id='premium'");
  const freePlan = await one("SELECT * FROM plans WHERE id='free'");
  check("plans seeded premium $0.99 lifetime, commission 0", Number(premiumPlan?.price_usd) === 0.99 &&
    premiumPlan?.kind === "lifetime" &&
    Number(premiumPlan?.commission_pct) === 0 && Number(freePlan?.commission_pct) === 0);
  const v12cols = await one(`SELECT count(*)::int AS c FROM information_schema.columns
    WHERE table_name='popups' AND column_name IN
      ('icon','kind','service_ids','discount_pct','promo_code','only_customers')`);
  check("v12 popup columns exist + schema version 19", Number(v12cols?.c) === 6 && SCHEMA_VERSION === 19);
  check("plan seed: free 5 panels + custom domain, premium unlimited panels",
    Number(freePlan?.panel_limit) === 5 && Number(premiumPlan?.panel_limit) === PREMIUM_PANEL_LIMIT &&
    String(freePlan?.features).includes("5 panels") && String(freePlan?.features).includes("custom domain") &&
    String(freePlan?.features).includes("own logo/favicon") && String(freePlan?.features).includes("watermark") &&
    !String(freePlan?.features).includes("no watermark") &&
    String(premiumPlan?.features).includes("Unlimited panels") &&
    String(premiumPlan?.features).includes("custom domain") &&
    String(premiumPlan?.features).includes("no watermark"));
  // New panel: no payment methods by default
  const freshOwner = await signupPlatform(`fresh-${suffix}@test.local`, "Fresh", "Password123!");
  const freshPanel = await createPanel((await one("SELECT * FROM users WHERE id=$1", [freshOwner.user.id]))!,
    { name: "Fresh Panel", slug: `fresh-panel-${suffix}` });
  check("new panel starts with zero payment methods",
    (await ensurePaymentMethods(await tenantBySlug(s(freshPanel.slug)))).length === 0);
  check("publicTenant premium fields on free panel", freshPanel.is_premium === false &&
    freshPanel.service_limit === 1000 && freshPanel.branding_enabled === true);

  // v12: own branding is free on panel A; blacklist stays premium-only
  check("free branding logo/favicon/og change allowed", (await act({ action: "a.appearance",
    logoUrl: "/api/media/abc", logoText: "Panel A",
    faviconUrl: "/api/media/fav", ogImageUrl: "/api/media/og" })).status === 200);
  const tenantABranding = await tenantBySlug(s(panelA.slug));
  check("free branding logo text change allowed", (await act({ action: "a.settings",
    logoText: "New Brand", announcement: tenantABranding.announcement,
    paymentDetails: tenantABranding.payment_details, whatsapp: tenantABranding.whatsapp,
    telegram: tenantABranding.telegram })).status === 200);
  check("free ip-blacklist 403", (await act({ action: "a.ip-blacklist", list: ["PK"] })).status === 403);

  // ---- v12: popup add/update validation, sanitising, only-customers ----
  check("popup promo without code 400", (await act({ action: "a.popup-add",
    title: "Promo", kind: "promo" })).status === 400);
  check("popup service without ids/discount 400", (await act({ action: "a.popup-add",
    title: "Svc", kind: "service" })).status === 400);
  check("popup discount over 90 400", (await act({ action: "a.popup-add",
    title: "Big", kind: "service", serviceIds: [svcId], discountPct: 95 })).status === 400);
  check("popup bad kind 400", (await act({ action: "a.popup-add",
    title: "Bad", kind: "banner" })).status === 400);
  const popAdd = await act({ action: "a.popup-add", title: "Members deal", kind: "service",
    icon: "gift", serviceIds: [svcId], discountPct: 25, onlyCustomers: true,
    body: `<p><b>25% off</b></p><script>alert(1)</script><a href="javascript:alert(1)" onclick="x()">x</a>` });
  const popRow = popAdd.data.popupId
    ? await one("SELECT * FROM popups WHERE id=$1", [popAdd.data.popupId]) : null;
  check("popup-add stores v12 fields + sanitised body", popAdd.status === 200 && Boolean(popRow) &&
    popRow?.kind === "service" && popRow?.icon === "gift" && popRow?.service_ids === svcId &&
    Number(popRow?.discount_pct) === 25 && popRow?.only_customers === true &&
    String(popRow?.body).includes("<b>25% off</b>") &&
    !/script|onclick|javascript:/i.test(String(popRow?.body)));
  const tenantAPopup = await tenantBySlug(s(panelA.slug));
  const guestV12 = await activePopup(tenantAPopup, "guest");
  const customerV12 = await activePopup(tenantAPopup, "customer");
  check("only_customers popup hidden from guests, shown to customers with fields",
    guestV12?.title !== "Members deal" && customerV12?.title === "Members deal" &&
    customerV12?.kind === "service" && customerV12?.icon === "gift" &&
    customerV12?.serviceIds === svcId && customerV12?.discountPct === 25 &&
    customerV12?.onlyCustomers === true);
  const popUpdate = await act({ action: "a.popup-update", popupId: popAdd.data.popupId,
    title: "Members promo", kind: "promo", promoCode: "save10", discountPct: 10,
    onlyCustomers: false, enabled: true, body: "<i>Use the code</i>" });
  const popRow2 = await one("SELECT * FROM popups WHERE id=$1", [popAdd.data.popupId]);
  check("popup-update promo fields stored", popUpdate.status === 200 && popRow2?.kind === "promo" &&
    popRow2?.promo_code === "SAVE10" && Number(popRow2?.discount_pct) === 10 &&
    popRow2?.only_customers === false);
  await act({ action: "a.popup-delete", popupId: popAdd.data.popupId });

  // Service limit: fill panel A to 1000, next save + import rejected
  const svcNow = await one("SELECT count(*)::int AS c FROM services WHERE tenant_id=$1", [tenantA.id]);
  const filler = 1000 - Number(svcNow?.c ?? 0);
  if (filler > 0) await query(`INSERT INTO services(id,tenant_id,name,rate_per_1000)
    SELECT md5(random()::text || g::text), $1, 'Filler ' || g, 1 FROM generate_series(1,$2) g`, [tenantA.id, filler]);
  const overLimit = await act({ action: "a.service-save", name: "One Too Many", rate: 1, min: 10, max: 1000 });
  check("free service limit 1000 enforced with upgrade error", overLimit.status === 403 &&
    /1000|Premium/.test(String(overLimit.data.error)));
  const limitProviderId = id();
  await query("INSERT INTO providers(id,tenant_id,name,url,key_enc) VALUES($1,$2,'LimitMock','https://provider.example/api/v2',$3)",
    [limitProviderId, tenantA.id, encryptSecret("mock-key")]);
  globalThis.fetch = (async () => new Response(JSON.stringify([
    { service: "999999", name: "Brand New", category: "Cat", rate: "1.00", min: "10", max: "1000" },
  ]), { status: 200, headers: { "content-type": "application/json" } })) as never;
  try {
    const limitTenant = await tenantBySlug(s(panelA.slug));
    await assert.rejects(() => importProviderServices(limitTenant, limitProviderId, 30),
      /1000|Premium/);
    check("provider import over free limit rejected whole", true);
  } finally { globalThis.fetch = realFetch; }
  await query("DELETE FROM services WHERE tenant_id=$1 AND name LIKE 'Filler %'", [tenantA.id]);

  // Paid announcements: insufficient -> 402, nothing sent
  await query("UPDATE tenants SET platform_balance=0.10 WHERE id=$1", [tenantA.id]);
  const notifBefore = await one("SELECT count(*)::int AS c FROM notifications WHERE tenant_id=$1", [tenantA.id]);
  const annPoor = await act({ action: "a.announce", title: "Sale", body: "Big sale", kind: "notification" });
  const notifAfterPoor = await one("SELECT count(*)::int AS c FROM notifications WHERE tenant_id=$1", [tenantA.id]);
  check("announce insufficient wallet 402, nothing sent", annPoor.status === 402 &&
    Number(notifAfterPoor?.c) === Number(notifBefore?.c));
  await query("UPDATE tenants SET platform_balance=5 WHERE id=$1", [tenantA.id]);
  const annNotif = await act({ action: "a.announce", title: "Hello", body: "News for you", kind: "notification" });
  check("announce notification charges $0.19", annNotif.status === 200 &&
    annNotif.data.charged === 0.19 && Math.abs(Number(annNotif.data.balance) - 4.81) < 0.000001 &&
    Number(annNotif.data.sent) >= 1);
  const annBoth = await act({ action: "a.announce", title: "Banner Sale", body: "50% off", kind: "both", days: 3 });
  const tenantAnn = await tenantBySlug(s(panelA.slug));
  check("announce both charges $0.68 + banner+expiry set", annBoth.status === 200 &&
    annBoth.data.charged === 0.68 && Math.abs(Number(annBoth.data.balance) - 4.13) < 0.000001 &&
    String(tenantAnn.announcement).includes("Banner Sale") && Boolean(tenantAnn.announcement_expires_at) &&
    Boolean(tenantAnn.announcement_id));
  const annTx = await one("SELECT count(*)::int AS c FROM platform_transactions WHERE tenant_id=$1 AND type='announcement'", [tenantA.id]);
  check("announcement platform_transactions recorded", Number(annTx?.c) === 2);
  const pubAnn = await getApi(["panel", s(panelA.slug)]);
  check("public tenant announcement id/expiry/prices", pubAnn.data.tenant.announcement_id === tenantAnn.announcement_id &&
    Boolean(pubAnn.data.tenant.announcement_expires_at) && pubAnn.data.tenant.announce_prices.both === 0.68);

  // Premium buy: insufficient -> 402, then one-time $0.99 lifetime success
  await query("UPDATE tenants SET platform_balance=0.50, plan_id='free', premium_lifetime=false, premium_until=NULL WHERE id=$1", [tenantA.id]);
  const premPoor = await act({ action: "a.premium-buy" });
  check("premium-buy insufficient 402 mentions $0.99", premPoor.status === 402 &&
    String(premPoor.data.error).includes("0.99"));
  await query("UPDATE tenants SET platform_balance=5 WHERE id=$1", [tenantA.id]);
  const premBuy = await act({ action: "a.premium-buy" });
  const tenantPrem = await tenantBySlug(s(panelA.slug));
  check("premium-buy $0.99 lifetime sets plan+flag, no expiry", premBuy.status === 200 && premBuy.data.charged === 0.99 &&
    premBuy.data.premiumLifetime === true && String(premBuy.data.message).includes("Lifetime") &&
    Math.abs(Number(premBuy.data.balance) - 4.01) < 0.000001 && tenantPrem.plan_id === "premium" &&
    tenantPrem.premium_lifetime === true && !tenantPrem.premium_until);
  const premAgain = await act({ action: "a.premium-buy" });
  check("premium-buy again: already lifetime, no second charge", premAgain.status === 200 &&
    premAgain.data.charged === 0 && premAgain.data.alreadyPremium === true &&
    Math.abs(Number(premAgain.data.balance) - 4.01) < 0.000001);
  check("premium branding allowed", (await act({ action: "a.appearance",
    logoUrl: "/api/media/abc", logoText: "Panel A" })).status === 200);
  const overPremium = await act({ action: "a.service-save", name: "Premium Extra", rate: 1, min: 10, max: 1000 });
  check("premium service save unlimited path ok", overPremium.status === 200);

  // IP blacklist enforcement (premium)
  const blSave = await act({ action: "a.ip-blacklist", list: ["PK", "203.0.113.0/24"] });
  check("premium ip-blacklist saves", blSave.status === 200 &&
    JSON.stringify(blSave.data.ipBlacklist) === JSON.stringify(["PK", "203.0.113.0/24"]));
  const blockedPanel = await apiGet(new NextRequest(`https://example.com/api/panel/${panelA.slug}`,
    { headers: { "x-vercel-ip-country": "PK" } }),
    { params: Promise.resolve({ path: ["panel", s(panelA.slug)] }) });
  check("blacklisted country panel GET 403", blockedPanel.status === 403);
  const blockedSignup = await apiPost(new NextRequest("https://example.com/api/auth/signup-customer", {
    method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.9" },
    body: JSON.stringify({ slug: panelA.slug, email: `bl-${suffix}@test.local`, name: "BL", password: "Password123!" }) }),
    { params: Promise.resolve({ path: ["auth", "signup-customer"] }) });
  check("blacklisted IP signup 403", blockedSignup.status === 403);
  const allowedPanel = await apiGet(new NextRequest(`https://example.com/api/panel/${panelA.slug}`,
    { headers: { "x-vercel-ip-country": "US" } }),
    { params: Promise.resolve({ path: ["panel", s(panelA.slug)] }) });
  check("non-blacklisted country panel GET ok", allowedPanel.status === 200);
  await act({ action: "a.ip-blacklist", list: [] });

  // Owner can set premium / revoke via o.tenant-plan
  const ownerLogin = await login(null, "owner@panelforge.local", "Owner123!", "");
  const ownerAct = async (body: Record<string, unknown>) => {
    const res = await apiPost(new NextRequest("http://localhost/api/action", { method: "POST",
      headers: { "content-type": "application/json", cookie: `pf_session=${ownerLogin.session}` },
      body: JSON.stringify(body) }), { params: Promise.resolve({ path: ["action"] }) });
    return { status: res.status, data: await res.json() as Record<string, any> };
  };
  const ownerPrem = await ownerAct({ action: "o.tenant-plan", tenantId: tenantB.id, planId: "premium" });
  check("owner o.tenant-plan premium", ownerPrem.status === 200 && ownerPrem.data.isPremium === true &&
    isPremium(await tenantBySlug(s(panelB.slug))));
  const ownerFree = await ownerAct({ action: "o.tenant-plan", tenantId: tenantB.id, planId: "free" });
  check("owner o.tenant-plan free revokes premium", ownerFree.status === 200 &&
    ownerFree.data.isPremium === false && !isPremium(await tenantBySlug(s(panelB.slug))));

  // ---- v11 payments: require txn/proof, gateway save contract ----
  const easySave = await act({ action: "a.payment-method-save", name: "Easypaisa Manual", gateway: "easypaisa",
    details: "Easypaisa 0300-0000000", instructions: "Send then submit txn id",
    requireTxnId: true, requireProof: false, status: "active" });
  // Gateway methods never carry proof/txn/countries options (manual only),
  // even if a client sends them; mode is always live on save.
  check("payment-method-save returns callbackUrl+instructions, gateway flags forced off",
    easySave.status === 200 &&
    String(easySave.data.callbackUrl).includes("/api/gateway/callback/easypaisa") &&
    String(easySave.data.instructions).includes("Easypaisa") &&
    easySave.data.method.require_txn_id === false && easySave.data.method.require_proof === false &&
    easySave.data.method.gateway_mode === "live" && easySave.data.method.callback_required === true);
  await act({ action: "a.payment-method-save", name: "Manual Txn", gateway: "manual",
    details: "Bank 123", requireTxnId: true, requireProof: false, countries: "PK", status: "active" });
  const noTxn = await custAct({ action: "c.add-funds", method: "Manual Txn", amount: 5 });
  check("add-funds missing required txnId rejected", noTxn.status === 400 &&
    /transaction ID/i.test(String(noTxn.data.error)));
  const withTxn = await custAct({ action: "c.add-funds", method: "Easypaisa Manual", amount: 5, txnId: "TXN-12345" });
  const txnRow = withTxn.data.paymentId
    ? await one("SELECT txn_id,status,gateway FROM payments WHERE id=$1", [withTxn.data.paymentId]) : null;
  check("add-funds with txnId pending + stored (proof optional)", withTxn.status === 200 &&
    txnRow?.txn_id === "TXN-12345" && txnRow?.status === "pending" && txnRow?.gateway === "easypaisa");
  const proofSave = await act({ action: "a.payment-method-save", name: "Bank Proof", gateway: "manual",
    details: "IBAN PK00", requireTxnId: false, requireProof: true, status: "active" });
  check("manual method save ok, no callbackUrl", proofSave.status === 200 && proofSave.data.callbackUrl === null);
  check("add-funds missing required proof rejected",
    (await custAct({ action: "c.add-funds", method: "Bank Proof", amount: 5 })).status === 400);
  check("add-funds inactive/unknown method rejected",
    (await custAct({ action: "c.add-funds", method: "No Such Method", amount: 5, proof: "x1234" })).status === 400);
  const adminV11 = await getApi(["admin", s(panelA.slug)], a.session);
  check("admin data ticketStats/gateways/announcements", adminV11.status === 200 &&
    typeof adminV11.data.ticketStats.total === "number" &&
    (adminV11.data.gateways as Record<string, unknown>[]).some((g) => g.id === "jazzcash") &&
    (adminV11.data.announcements as unknown[]).length >= 2 &&
    adminV11.data.tenant.is_premium === true);

  // ---- v11 gateway callbacks credit exactly once ----
  const postRaw = async (path: string[], rawBody: string, headers: Record<string, string>) => {
    const res = await apiPost(new NextRequest(`https://example.com/api/${path.join("/")}`, {
      method: "POST", headers, body: rawBody }), { params: Promise.resolve({ path }) });
    return { status: res.status, location: res.headers.get("location") || "",
      data: await res.json().catch(() => ({})) as Record<string, any> };
  };
  const mkPayment = async (method: string, gateway: string, amount: number) => {
    const pid2 = id();
    await query(`INSERT INTO payments(id,tenant_id,user_id,method,amount,proof,reference,gateway)
      VALUES($1,$2,$3,$4,$5,'',$6,$7)`, [pid2, tenantA.id, custA.user.id, method, amount, `pay:${pid2}`, gateway]);
    return pid2;
  };
  // Razorpay webhook HMAC
  await act({ action: "a.payment-method-save", name: "Razorpay Test", gateway: "razorpay",
    keyId: "rzp_test_x", secretKey: "rzp-secret", webhookSecret: "rzp-hook", status: "active" });
  const rzPay = await mkPayment("Razorpay Test", "razorpay", 5);
  const rzBody = JSON.stringify({ event: "payment_link.paid", payload: {
    payment_link: { entity: { id: "plink_1", reference_id: rzPay } },
    payment: { entity: { id: "pay_1", amount: 500, notes: { payment_id: rzPay } } } } });
  const rzSig = createHmac("sha256", "rzp-hook").update(rzBody).digest("hex");
  const balBeforeRz = Number(await walletBalance(s(custA.user.id)));
  const rzHook = await postRaw(["webhooks", "razorpay"],
    rzBody, { "content-type": "application/json", "x-razorpay-signature": rzSig });
  // panel/method travel in query string in production; emulate via callback path params below instead
  check("razorpay webhook bad panel rejected safely", rzHook.status !== 200 || rzHook.data.credited !== true);
  const rzHook2 = await (async () => {
    const res = await apiPost(new NextRequest(
      `https://example.com/api/webhooks/razorpay?panel=${panelA.slug}&method=${encodeURIComponent("Razorpay Test")}`, {
        method: "POST", headers: { "content-type": "application/json", "x-razorpay-signature": rzSig }, body: rzBody }),
      { params: Promise.resolve({ path: ["webhooks", "razorpay"] }) });
    return { status: res.status, data: await res.json() as Record<string, any> };
  })();
  check("razorpay webhook credits once", rzHook2.status === 200 && rzHook2.data.credited === true &&
    Math.abs(Number(await walletBalance(s(custA.user.id))) - (balBeforeRz + 5)) < 0.000001);
  const rzBad = await (async () => {
    const res = await apiPost(new NextRequest(
      `https://example.com/api/webhooks/razorpay?panel=${panelA.slug}&method=${encodeURIComponent("Razorpay Test")}`, {
        method: "POST", headers: { "content-type": "application/json", "x-razorpay-signature": "deadbeef" }, body: rzBody }),
      { params: Promise.resolve({ path: ["webhooks", "razorpay"] }) });
    return res.status;
  })();
  check("razorpay bad signature 401, no double credit", rzBad === 401 &&
    Math.abs(Number(await walletBalance(s(custA.user.id))) - (balBeforeRz + 5)) < 0.000001);
  // Cryptomus md5 sign
  await act({ action: "a.payment-method-save", name: "Cryptomus Test", gateway: "cryptomus",
    merchantId: "uuid-1", apiKey: "cm-key", status: "active" });
  const cmPay = await mkPayment("Cryptomus Test", "cryptomus", 5);
  const cmObj: Record<string, unknown> = { uuid: "cm-uuid-1", order_id: cmPay, amount: "5.00", status: "paid" };
  cmObj.sign = createHash("md5").update(Buffer.from(JSON.stringify(cmObj)).toString("base64") + "cm-key").digest("hex");
  const balBeforeCm = Number(await walletBalance(s(custA.user.id)));
  const cmRes = await (async () => {
    const res = await apiPost(new NextRequest(
      `https://example.com/api/webhooks/cryptomus?panel=${panelA.slug}&method=${encodeURIComponent("Cryptomus Test")}`, {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(cmObj) }),
      { params: Promise.resolve({ path: ["webhooks", "cryptomus"] }) });
    return { status: res.status, data: await res.json() as Record<string, any> };
  })();
  check("cryptomus webhook credits once", cmRes.status === 200 && cmRes.data.credited === true &&
    Math.abs(Number(await walletBalance(s(custA.user.id))) - (balBeforeCm + 5)) < 0.000001);
  // PayFast Pakistan validation_hash = sha256(basket_id|SECURED_KEY|MERCHANT_ID|err_code)
  await act({ action: "a.payment-method-save", name: "PayFast Test", gateway: "payfast",
    merchantId: "26290", securedKey: "pf-secured", fxRate: "280", status: "active" });
  const pfPay = await mkPayment("PayFast Test", "payfast", 10);
  const pfHash = createHash("sha256").update(`${pfPay}|pf-secured|26290|000`).digest("hex");
  const balBeforePf = Number(await walletBalance(s(custA.user.id)));
  const pfRes = await (async () => {
    const res = await apiPost(new NextRequest(
      `https://example.com/api/webhooks/payfast?panel=${panelA.slug}&method=${encodeURIComponent("PayFast Test")}`, {
        method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ basket_id: pfPay, err_code: "000", transaction_id: "PF123",
          validation_hash: pfHash }).toString() }),
      { params: Promise.resolve({ path: ["webhooks", "payfast"] }) });
    return { status: res.status, data: await res.json() as Record<string, any> };
  })();
  check("payfast pakistan validation_hash credits once", pfRes.status === 200 && pfRes.data.credited === true &&
    Math.abs(Number(await walletBalance(s(custA.user.id))) - (balBeforePf + 10)) < 0.000001);
  // JazzCash signed return (fxRate 280 PKR/USD, $10 = PKR 2800 = 280000 paisa)
  await act({ action: "a.payment-method-save", name: "JazzCash Test", gateway: "jazzcash",
    merchantId: "MC123", password: "jc-pass", integritySalt: "jc-salt", fxRate: "280", status: "active" });
  const jcPay = await mkPayment("JazzCash Test", "jazzcash", 10);
  const jcFields: Record<string, string> = { pp_ResponseCode: "000", pp_Amount: "280000",
    pp_TxnRefNo: "PF" + jcPay.slice(0, 18), ppmpf_1: jcPay, pp_ResponseMessage: "Success" };
  jcFields.pp_SecureHash = createHmac("sha256", "jc-salt")
    .update(["jc-salt", ...Object.keys(jcFields).sort().map((k) => jcFields[k])].join("&"))
    .digest("hex").toUpperCase();
  const balBeforeJc = Number(await walletBalance(s(custA.user.id)));
  const jcRes = await (async () => {
    const res = await apiPost(new NextRequest(
      `https://example.com/api/gateway/callback/jazzcash?panel=${panelA.slug}&method=${encodeURIComponent("JazzCash Test")}`, {
        method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams(jcFields).toString() }),
      { params: Promise.resolve({ path: ["gateway", "callback", "jazzcash"] }) });
    return { status: res.status, location: res.headers.get("location") || "" };
  })();
  check("jazzcash callback credits + redirects success", jcRes.status === 303 &&
    jcRes.location.includes("payment=success") &&
    Math.abs(Number(await walletBalance(s(custA.user.id))) - (balBeforeJc + 10)) < 0.000001);
  // Easypaisa return: recorded, NOT auto-credited (no signed callback)
  const epPay = await mkPayment("Easypaisa Manual", "easypaisa", 5);
  await query("UPDATE payments SET external_id=$1 WHERE id=$2", [epPay.slice(0, 20), epPay]);
  const balBeforeEp = Number(await walletBalance(s(custA.user.id)));
  const epRes = await (async () => {
    const res = await apiPost(new NextRequest(
      `https://example.com/api/gateway/callback/easypaisa?panel=${panelA.slug}&method=${encodeURIComponent("Easypaisa Manual")}`, {
        method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ orderRefNum: epPay.slice(0, 20), status: "SUCCESS" }).toString() }),
      { params: Promise.resolve({ path: ["gateway", "callback", "easypaisa"] }) });
    return { status: res.status, location: res.headers.get("location") || "" };
  })();
  const epRow = await one("SELECT status FROM payments WHERE id=$1", [epPay]);
  check("easypaisa return stays pending for admin approval", epRes.location.includes("payment=pending") &&
    epRow?.status === "pending" &&
    Math.abs(Number(await walletBalance(s(custA.user.id))) - balBeforeEp) < 0.000001);

  // ---- v11 tickets live-chat + polling + profile name ----
  const ticketNew = await custAct({ action: "c.ticket", subject: "Need help", message: "Order stuck" });
  check("c.ticket returns ticketId", ticketNew.status === 200 && Boolean(ticketNew.data.ticketId));
  const solved = await act({ action: "a.ticket-solved", ticketId: ticketNew.data.ticketId });
  check("a.ticket-solved + stats recovered", solved.status === 200 && solved.data.status === "solved" &&
    Number(solved.data.ticketStats.recovered) >= 1 && Boolean(solved.data.ticket.solved_at));
  const custReply = await custAct({ action: "c.ticket-reply", ticketId: ticketNew.data.ticketId, message: "Still stuck" });
  const ticketRow = await one("SELECT status,last_message_at FROM tickets WHERE id=$1", [ticketNew.data.ticketId]);
  check("customer reply reopens solved ticket + last_message_at", custReply.status === 200 &&
    ticketRow?.status === "open" && Boolean(ticketRow?.last_message_at));
  const adminReply = await act({ action: "a.ticket-reply", ticketId: ticketNew.data.ticketId, message: "Checking now" });
  check("a.ticket-reply answered", adminReply.status === 200 && adminReply.data.status === "answered");
  const reopened = await act({ action: "a.ticket-reopen", ticketId: ticketNew.data.ticketId });
  check("a.ticket-reopen", reopened.status === 200 && reopened.data.status === "open" &&
    Number(reopened.data.ticketStats.pending) >= 1);
  const aPoll = await act({ action: "a.poll" });
  check("a.poll shape", aPoll.status === 200 && typeof aPoll.data.unreadNotifications === "number" &&
    typeof aPoll.data.pendingPayments === "number" && Boolean(aPoll.data.latestTicketMessageId) &&
    aPoll.data.isPremium === true && typeof aPoll.data.ticketStats.total === "number");
  const cPoll = await custAct({ action: "c.poll" });
  check("c.poll shape", cPoll.status === 200 && typeof cPoll.data.unreadNotifications === "number" &&
    Boolean(cPoll.data.latestTicketMessageId) && typeof cPoll.data.balance === "string" &&
    cPoll.data.announcementId === tenantAnn.announcement_id);
  const dismiss = await custAct({ action: "c.announcement-dismiss" });
  const custDataDismiss = await getApi(["customer", s(panelA.slug)], cust9.session);
  check("announcement dismiss persisted", dismiss.status === 200 &&
    custDataDismiss.data.announcementDismissed === true);
  const nameEdit = await custAct({ action: "c.profile", name: "V9 Final" });
  const nameRow = await one("SELECT name,currency FROM users WHERE id=$1", [cust9.user.id]);
  check("c.profile name-only edit keeps currency", nameEdit.status === 200 &&
    nameRow?.name === "V9 Final" && nameRow?.currency === "PKR");


  // ---- v13 gateway SOC ops: event log, idempotency, ops snapshot ----
  const gwEvents = await query("SELECT * FROM gateway_events WHERE tenant_id=$1", [tenantA.id]);
  check("gateway_events logged webhook success+failure", gwEvents.some((e:any)=>e.status==="credited") &&
    gwEvents.some((e:any)=>e.status==="failed"));
  const adminOps = await getApi(["admin", s(panelA.slug)], a.session);
  check("admin gatewayOps real stats+events", adminOps.status===200 &&
    Array.isArray(adminOps.data.gatewayOps?.events) && adminOps.data.gatewayOps.events.length>0 &&
    typeof adminOps.data.gatewayOps.stats.failed_24h==="number");
  const idem1 = await custAct({action:"c.add-funds",method:"Bank Proof",amount:3,proof:"IDEM-1",idempotencyKey:"test-idem-1"});
  const idem2 = await custAct({action:"c.add-funds",method:"Bank Proof",amount:3,proof:"IDEM-1",idempotencyKey:"test-idem-1"});
  check("add-funds idempotency no duplicate payment", idem1.data.paymentId===idem2.data.paymentId && idem2.data.duplicate===true);
  const gwTest = await act({action:"a.gateway-test",methodId:(await one("SELECT id FROM payment_methods WHERE tenant_id=$1 AND name='JazzCash Test'",[tenantA.id]))?.id});
  check("gateway-test form gateway config-complete honest", gwTest.status===200 && gwTest.data.ok===true);

  // ---- v14 extra gateways + services/category delete ----
  const adminV14 = await getApi(["admin", s(panelA.slug)], a.session);
  const gwIds = (adminV14.data.gateways as Record<string, any>[]).map((g) => g.id);
  check("v14 catalogue has 13 extra gateways with credential fields",
    ["binance_pay","moonpay","coingate","cashfree","flutterwave","paystack","mercadopago",
     "phonepe","paytm","upi_gateway","skrill","perfectmoney","payeer"].every((g) => gwIds.includes(g)) &&
    (adminV14.data.gateways as Record<string, any>[]).every((g) => Array.isArray(g.credentialFields)));
  await act({ action: "a.payment-method-save", name: "Paystack Test", gateway: "paystack",
    secretKey: "sk_test_ps", currency: "USD", status: "active" });
  const psPay = await mkPayment("Paystack Test", "paystack", 4);
  const psBody = JSON.stringify({ event: "charge.success",
    data: { id: 991, reference: psPay, amount: 400, currency: "USD" } });
  const psSig = createHmac("sha512", "sk_test_ps").update(psBody).digest("hex");
  const balBeforePs = Number(await walletBalance(s(custA.user.id)));
  const psHook = await (async () => {
    const res = await apiPost(new NextRequest(
      `https://example.com/api/webhooks/paystack?panel=${panelA.slug}&method=${encodeURIComponent("Paystack Test")}`, {
        method: "POST", headers: { "content-type": "application/json", "x-paystack-signature": psSig }, body: psBody }),
      { params: Promise.resolve({ path: ["webhooks", "paystack"] }) });
    return { status: res.status, data: await res.json() as Record<string, any> };
  })();
  const psHook2 = await (async () => {
    const res = await apiPost(new NextRequest(
      `https://example.com/api/webhooks/paystack?panel=${panelA.slug}&method=${encodeURIComponent("Paystack Test")}`, {
        method: "POST", headers: { "content-type": "application/json", "x-paystack-signature": psSig }, body: psBody }),
      { params: Promise.resolve({ path: ["webhooks", "paystack"] }) });
    return { status: res.status, data: await res.json() as Record<string, any> };
  })();
  check("paystack webhook credits exactly once", psHook.status === 200 && psHook.data.credited === true &&
    Math.abs(Number(await walletBalance(s(custA.user.id))) - (balBeforePs + 4)) < 0.000001);
  const psBad = await (async () => {
    const res = await apiPost(new NextRequest(
      `https://example.com/api/webhooks/paystack?panel=${panelA.slug}&method=${encodeURIComponent("Paystack Test")}`, {
        method: "POST", headers: { "content-type": "application/json", "x-paystack-signature": "deadbeef" }, body: psBody }),
      { params: Promise.resolve({ path: ["webhooks", "paystack"] }) });
    return res.status;
  })();
  check("paystack bad signature 401", psBad === 401);
  await act({ action: "a.payment-method-save", name: "Skrill Test", gateway: "skrill",
    merchantId: "123456", accountId: "merchant@example.com", secretWord: "skrill-secret", status: "active" });
  const skPay = await mkPayment("Skrill Test", "skrill", 2);
  const { createHash: ch } = await import("node:crypto");
  const md5t = (x: string) => ch("md5").update(x).digest("hex");
  const skSig = md5t(`123456${skPay}${md5t("skrill-secret").toUpperCase()}2.00USD2`).toUpperCase();
  const balBeforeSk = Number(await walletBalance(s(custA.user.id)));
  const skHook = await (async () => {
    const res = await apiPost(new NextRequest(
      `https://example.com/api/webhooks/skrill?panel=${panelA.slug}&method=${encodeURIComponent("Skrill Test")}`, {
        method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ transaction_id: skPay, mb_amount: "2.00", mb_currency: "USD",
          status: "2", md5sig: skSig }).toString() }),
      { params: Promise.resolve({ path: ["webhooks", "skrill"] }) });
    return { status: res.status, data: await res.json() as Record<string, any> };
  })();
  check("skrill md5sig webhook credits", skHook.status === 200 && skHook.data.credited === true &&
    Math.abs(Number(await walletBalance(s(custA.user.id))) - (balBeforeSk + 2)) < 0.000001);
  // services + category delete (bulk + single, with services)
  await act({ action: "a.category-add", name: "Delete Me Cat" });
  const delCat = await one("SELECT id FROM categories WHERE tenant_id=$1 AND name='Delete Me Cat'", [tenantA.id]);
  await act({ action: "a.service-save", name: "Bulk Delete Svc 1", categoryId: delCat!.id, rate: "1", cost: "0.5", min: "10", max: "1000" });
  await act({ action: "a.service-save", name: "Bulk Delete Svc 2", categoryId: delCat!.id, rate: "1", cost: "0.5", min: "10", max: "1000" });
  const delSvc1 = await one("SELECT id FROM services WHERE tenant_id=$1 AND name='Bulk Delete Svc 1'", [tenantA.id]);
  const bulkDel = await act({ action: "a.services-bulk", serviceIds: [delSvc1!.id], bulkAction: "delete" });
  check("bulk delete services", bulkDel.status === 200 && bulkDel.data.count === 1 &&
    !(await one("SELECT id FROM services WHERE id=$1", [delSvc1!.id])));
  const catBulkDel = await act({ action: "a.categories-bulk-delete", categoryIds: [delCat!.id], deleteServices: true });
  check("bulk delete category with its services", catBulkDel.status === 200 && catBulkDel.data.count === 1 &&
    !(await one("SELECT id FROM categories WHERE id=$1", [delCat!.id])) &&
    !(await one("SELECT id FROM services WHERE tenant_id=$1 AND name='Bulk Delete Svc 2'", [tenantA.id])));


  // ---- v15 famous gateways: Square/Paddle/Mollie/Xendit/Midtrans/SSLCommerz/bKash ----
  const adminV15 = await getApi(["admin", s(panelA.slug)], a.session);
  const gw15 = adminV15.data.gateways as Record<string, any>[];
  check("v15 catalogue has 7 famous gateways with fields+instructions+docs",
    ["square", "paddle", "mollie", "xendit", "midtrans", "sslcommerz", "bkash"].every((g) => {
      const row = gw15.find((x) => x.id === g);
      return row && row.instant === true && row.credentialFields.length >= 2 &&
        String(row.instructions).length > 40 && String(row.instructions).length < 400 &&
        !/sandbox/i.test(String(row.instructions)) &&
        !(row.configKeys as string[]).includes("mode") &&
        String(row.docsUrl).startsWith("https://");
    }));
  const postHook = async (gateway: string, methodName: string, body: string,
    headers: Record<string, string>) => {
    const res = await apiPost(new NextRequest(
      `https://example.com/api/webhooks/${gateway}?panel=${panelA.slug}&method=${encodeURIComponent(methodName)}`,
      { method: "POST", headers, body }),
      { params: Promise.resolve({ path: ["webhooks", gateway] }) });
    return { status: res.status, data: await res.json().catch(() => ({})) as Record<string, any> };
  };
  const bal15 = async () => Number(await walletBalance(s(custA.user.id)));
  // Square: base64 HMAC(notificationUrl + rawBody)
  await act({ action: "a.payment-method-save", name: "Square Test", gateway: "square",
    accessToken: "sq-token", locationId: "LOC1", webhookSecret: "sq-hook", status: "active" });
  const sqPay = await mkPayment("Square Test", "square", 5);
  const sqBody = JSON.stringify({ type: "payment.updated", data: { object: { payment: {
    id: "sqpay1", status: "COMPLETED", reference_id: sqPay,
    amount_money: { amount: 500, currency: "USD" } } } } });
  const sqUrl = `https://example.com/api/webhooks/square?panel=${panelA.slug}&method=${encodeURIComponent("Square Test")}`;
  const sqSig = createHmac("sha256", "sq-hook").update(sqUrl + sqBody).digest("base64");
  const balSq = await bal15();
  const sqHook = await postHook("square", "Square Test", sqBody,
    { "content-type": "application/json", "x-square-hmacsha256-signature": sqSig });
  check("square signed webhook credits once", sqHook.status === 200 && sqHook.data.credited === true &&
    Math.abs((await bal15()) - (balSq + 5)) < 0.000001);
  const sqBad = await postHook("square", "Square Test", sqBody,
    { "content-type": "application/json", "x-square-hmacsha256-signature": "bad" });
  check("square bad signature 401", sqBad.status === 401);
  // Paddle: Paddle-Signature ts;h1 over `${ts}:${raw}`, amount validated
  await act({ action: "a.payment-method-save", name: "Paddle Test", gateway: "paddle",
    apiKey: "pdl-key", productId: "pro_1", webhookSecret: "pdl-hook", status: "active" });
  const pdPay = await mkPayment("Paddle Test", "paddle", 3);
  const pdBody = JSON.stringify({ event_type: "transaction.completed", event_id: "evt_pd1",
    data: { id: "txn_pd1", status: "completed", custom_data: { payment_id: pdPay },
      details: { totals: { grand_total: "300", currency_code: "USD" } } } });
  const pdTs = Math.floor(Date.now() / 1000);
  const pdSig = `ts=${pdTs};h1=${createHmac("sha256", "pdl-hook").update(`${pdTs}:${pdBody}`).digest("hex")}`;
  const balPd = await bal15();
  const pdHook = await postHook("paddle", "Paddle Test", pdBody,
    { "content-type": "application/json", "paddle-signature": pdSig });
  const pdHook2 = await postHook("paddle", "Paddle Test", pdBody,
    { "content-type": "application/json", "paddle-signature": pdSig });
  check("paddle signed webhook credits exactly once", pdHook.status === 200 &&
    pdHook.data.credited === true && pdHook2.status === 200 &&
    Math.abs((await bal15()) - (balPd + 3)) < 0.000001);
  const pdMismatchPay = await mkPayment("Paddle Test", "paddle", 3);
  const pdMismatchBody = JSON.stringify({ event_type: "transaction.completed", event_id: "evt_pd2",
    data: { id: "txn_pd2", status: "completed", custom_data: { payment_id: pdMismatchPay },
      details: { totals: { grand_total: "999", currency_code: "USD" } } } });
  const pdMismatchSig = `ts=${pdTs};h1=${createHmac("sha256", "pdl-hook").update(`${pdTs}:${pdMismatchBody}`).digest("hex")}`;
  const pdMismatch = await postHook("paddle", "Paddle Test", pdMismatchBody,
    { "content-type": "application/json", "paddle-signature": pdMismatchSig });
  check("paddle amount mismatch not credited", pdMismatch.data.credited !== true &&
    Math.abs((await bal15()) - (balPd + 3)) < 0.000001);
  // Xendit: x-callback-token equality
  await act({ action: "a.payment-method-save", name: "Xendit Test", gateway: "xendit",
    secretKey: "xnd-secret", webhookSecret: "xnd-token", currency: "USD", status: "active" });
  const xnPay = await mkPayment("Xendit Test", "xendit", 4);
  const xnBody = JSON.stringify({ id: "inv_1", external_id: xnPay, status: "PAID",
    amount: 4, currency: "USD" });
  const balXn = await bal15();
  const xnHook = await postHook("xendit", "Xendit Test", xnBody,
    { "content-type": "application/json", "x-callback-token": "xnd-token" });
  check("xendit token webhook credits", xnHook.status === 200 && xnHook.data.credited === true &&
    Math.abs((await bal15()) - (balXn + 4)) < 0.000001);
  const xnBad = await postHook("xendit", "Xendit Test", xnBody,
    { "content-type": "application/json", "x-callback-token": "wrong" });
  check("xendit bad token 401", xnBad.status === 401);
  // Midtrans: SHA512(order_id+status_code+gross_amount+serverKey), IDR fx
  await act({ action: "a.payment-method-save", name: "Midtrans Test", gateway: "midtrans",
    secretKey: "mt-server", fxRate: "16000", status: "active" });
  const mtPay = await mkPayment("Midtrans Test", "midtrans", 2);
  const mtSig = createHash("sha512").update(`${mtPay}20032000.00mt-server`).digest("hex");
  const mtBody = JSON.stringify({ order_id: mtPay, status_code: "200",
    gross_amount: "32000.00", transaction_status: "settlement", fraud_status: "accept",
    transaction_id: "mt-txn-1", signature_key: mtSig });
  const balMt = await bal15();
  const mtHook = await postHook("midtrans", "Midtrans Test", mtBody,
    { "content-type": "application/json" });
  check("midtrans signed notification credits", mtHook.status === 200 &&
    mtHook.data.credited === true && Math.abs((await bal15()) - (balMt + 2)) < 0.000001);
  const mtBad = await postHook("midtrans", "Midtrans Test",
    mtBody.replace(mtSig, "deadbeef"), { "content-type": "application/json" });
  check("midtrans bad signature 401", mtBad.status === 401);
  // Mollie / SSLCommerz / bKash re-query the gateway: stub fetch (no network)
  await act({ action: "a.payment-method-save", name: "Mollie Test", gateway: "mollie",
    apiKey: "test_mollie", currency: "USD", status: "active" });
  const moPay = await mkPayment("Mollie Test", "mollie", 3);
  await act({ action: "a.payment-method-save", name: "SSL Test", gateway: "sslcommerz",
    storeId: "store1", storePassword: "store-pass", fxRate: "110", status: "active" });
  const sslPay = await mkPayment("SSL Test", "sslcommerz", 2);
  const sslTran = sslPay.slice(0, 30);
  await query("UPDATE payments SET external_id=$1 WHERE id=$2", [sslTran, sslPay]);
  await act({ action: "a.payment-method-save", name: "bKash Test", gateway: "bkash",
    appKey: "bk-app", appSecret: "bk-secret", username: "bk-user", password: "bk-pass",
    baseUrl: "https://tokenized.sandbox.bka.sh/v1.2.0-beta", fxRate: "110", status: "active" });
  const bkPay = await mkPayment("bKash Test", "bkash", 2);
  const realFetch15 = globalThis.fetch;
  const stubFetch = (handler: (url: string) => Record<string, unknown>) => {
    globalThis.fetch = (async (input: unknown) => new Response(
      JSON.stringify(handler(String(input))),
      { status: 200, headers: { "content-type": "application/json" } })) as typeof fetch;
  };
  try {
    stubFetch(() => ({ id: "tr_mo1", status: "paid", metadata: { payment_id: moPay },
      amount: { value: "3.00", currency: "USD" } }));
    const balMo = await bal15();
    const moHook = await postHook("mollie", "Mollie Test", "id=tr_mo1",
      { "content-type": "application/x-www-form-urlencoded" });
    check("mollie webhook re-query credits", moHook.status === 200 &&
      moHook.data.credited === true && Math.abs((await bal15()) - (balMo + 3)) < 0.000001);
    // Mollie checkout creation returns hosted URL + stores external id
    stubFetch(() => ({ id: "tr_mo2", _links: { checkout: { href: "https://mollie.example/pay" } } }));
    const moCheckout = await custAct({ action: "c.add-funds", method: "Mollie Test", amount: 3 });
    check("mollie checkout url returned", moCheckout.status === 200 &&
      moCheckout.data.checkoutUrl === "https://mollie.example/pay");
    stubFetch(() => ({ status: "VALID", tran_id: sslTran, amount: "220.00", currency: "BDT" }));
    const balSsl = await bal15();
    const sslHook = await postHook("sslcommerz", "SSL Test",
      new URLSearchParams({ val_id: "VAL1", tran_id: sslTran, status: "VALID" }).toString(),
      { "content-type": "application/x-www-form-urlencoded" });
    check("sslcommerz validated IPN credits (tran mapped to payment)",
      sslHook.status === 200 && sslHook.data.credited === true &&
      Math.abs((await bal15()) - (balSsl + 2)) < 0.000001);
    stubFetch((url) => url.includes("/token/grant")
      ? { id_token: "bk-token" }
      : { transactionStatus: "Completed", merchantInvoiceNumber: bkPay,
          amount: "220.00", currency: "BDT", trxID: "BKTRX1" });
    const balBk = await bal15();
    const bkRes = await apiGet(new NextRequest(
      `https://example.com/api/gateway/callback/bkash?panel=${panelA.slug}&method=${encodeURIComponent("bKash Test")}&paymentID=BK123&status=success`),
      { params: Promise.resolve({ path: ["gateway", "callback", "bkash"] }) });
    check("bkash callback execute credits + redirects success", bkRes.status === 303 &&
      (bkRes.headers.get("location") || "").includes("payment=success") &&
      Math.abs((await bal15()) - (balBk + 2)) < 0.000001);
    // bKash checkout creation: grant + create returns bkashURL
    stubFetch((url) => url.includes("/token/grant")
      ? { id_token: "bk-token" }
      : { paymentID: "BK999", bkashURL: "https://bkash.example/pay", statusCode: "0000" });
    const bkCheckout = await custAct({ action: "c.add-funds", method: "bKash Test", amount: 2 });
    check("bkash checkout url returned", bkCheckout.status === 200 &&
      bkCheckout.data.checkoutUrl === "https://bkash.example/pay");
  } finally { globalThis.fetch = realFetch15; }
  // Gateway test with no credentials is honest (no fake success, no network)
  await act({ action: "a.payment-method-save", name: "Square Empty", gateway: "square", status: "active" });
  const sqTest = await act({ action: "a.gateway-test",
    methodId: (await one("SELECT id FROM payment_methods WHERE tenant_id=$1 AND name='Square Empty'", [tenantA.id]))?.id });
  check("gateway-test missing credentials honest", sqTest.status === 200 &&
    sqTest.data.ok === false && String(sqTest.data.detail).includes("Missing"));


  // ---- Webhook/callback GET status pages (reported JazzCash 404) ----
  const getRaw = async (path: string[], qs: string) => {
    const res = await apiGet(new NextRequest(
      `https://example.com/api/${path.join("/")}?${qs}`),
      { params: Promise.resolve({ path }) });
    return { status: res.status, type: res.headers.get("content-type") || "",
      location: res.headers.get("location") || "", body: await res.text() };
  };
  const allGwIds = (adminV15.data.gateways as Record<string, any>[]).map((g) => String(g.id));
  let gwGetOk = 0;
  for (const gw of allGwIds) {
    const r = await getRaw(["webhooks", gw],
      `panel=${panelA.slug}&method=${encodeURIComponent("Test Method")}`);
    if (r.status === 200 && r.type.includes("text/html")
        && !r.body.includes('{"error":"Not found."}')
        && (r.body.includes("waiting for POST from gateway")
          || r.body.includes("does not use a webhook")
          || r.body.includes("not saved on panel")
          || r.body.includes("keys are not saved")
          || r.body.includes("endpoint is active"))) gwGetOk++;
    else console.log(`gateway GET status failed: ${gw} ${r.status} ${r.body.slice(0, 160)}`);
  }
  check(`GET webhook status page friendly for all ${allGwIds.length} gateways (incl manual/custom)`,
    gwGetOk === allGwIds.length && allGwIds.length >= 30);
  let cbGetOk = 0;
  for (const gw of allGwIds) {
    const r = await getRaw(["gateway", "callback", gw],
      `panel=${panelA.slug}&method=${encodeURIComponent("Test Method")}`);
    if (r.status === 200 && r.type.includes("text/html")
        && !r.body.includes('{"error":"Not found."}')) cbGetOk++;
    else console.log(`callback GET status failed: ${gw} ${r.status}`);
  }
  check("GET callback status page friendly for all gateways (no pending redirect)",
    cbGetOk === allGwIds.length);
  // Exact reported shape: /api/webhooks/jazzcash?panel=<slug>&method=JazzCash
  const jcGet = await getRaw(["webhooks", "jazzcash"],
    `panel=${panelA.slug}&method=JazzCash`);
  check("reported jazzcash webhook GET is friendly active page, not Not found",
    jcGet.status === 200 && jcGet.body.includes("JazzCash")
    && jcGet.body.includes("waiting for POST from gateway")
    && !jcGet.body.includes('{"error":"Not found."}'));
  const jcCase = await getRaw(["webhooks", "JazzCash"],
    `panel=${panelA.slug}&method=jazzcash%20test`);
  check("gateway slug + method casing variants resolve (JazzCash / jazzcash test)",
    jcCase.status === 200 && jcCase.body.includes("JazzCash"));
  const unknownGw = await getRaw(["webhooks", "notagateway"], `panel=${panelA.slug}&method=X`);
  check("unknown gateway GET friendly HTML explanation (404)",
    unknownGw.status === 404 && unknownGw.type.includes("text/html")
    && unknownGw.body.includes("Unknown gateway"));
  const badPanel = await getRaw(["webhooks", "stripe"], "panel=no-such-panel-xyz&method=Stripe");
  check("invalid panel GET friendly explanation, not raw Not found",
    badPanel.status === 200 && badPanel.body.includes("was not found")
    && !badPanel.body.includes('{"error":"Not found."}'));
  const manualGet = await getRaw(["webhooks", "manual"], `panel=${panelA.slug}&method=Bank%20Proof`);
  check("manual webhook GET explains proof approval, no webhook needed",
    manualGet.status === 200 && manualGet.body.includes("does not use a webhook"));
  // POST security unchanged: bad JazzCash signature rejected, no credit
  const balBeforeBadJc = await bal15();
  const badJc = await (async () => {
    const res = await apiPost(new NextRequest(
      `https://example.com/api/webhooks/jazzcash?panel=${panelA.slug}&method=JazzCash`, {
        method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ pp_ResponseCode: "000", pp_Amount: "280000",
          pp_TxnRefNo: "BAD1", ppmpf_1: jcPay, pp_SecureHash: "deadbeef" }).toString() }),
      { params: Promise.resolve({ path: ["webhooks", "jazzcash"] }) });
    return res.status;
  })();
  check("jazzcash POST bad signature 401, no credit",
    badJc === 401 && Math.abs((await bal15()) - balBeforeBadJc) < 0.000001);
  const unknownPost = await postHook("notagateway", "X", "{}", { "content-type": "application/json" });
  check("unknown gateway POST clear error, no credit",
    unknownPost.status === 404 && String(unknownPost.data.error).includes("Unknown payment gateway"));
  const manualPost = await postHook("manual", "Bank Proof", "{}", { "content-type": "application/json" });
  check("manual webhook POST clear error (proof approval flow)",
    manualPost.status === 400 && String(manualPost.data.error).includes("no webhook"));
  // Cryptomus GET signed callback (callback_method:"get") credits once
  const cmGetPay = await mkPayment("Cryptomus Test", "cryptomus", 5);
  const cmParams: Record<string, string> = { uuid: "cm-uuid-get", order_id: cmGetPay,
    amount: "5.00", status: "paid" };
  cmParams.sign = createHash("md5")
    .update(Buffer.from(JSON.stringify(cmParams)).toString("base64") + "cm-key").digest("hex");
  const balBeforeCmGet = await bal15();
  const cmGet = await getRaw(["gateway", "callback", "cryptomus"],
    `panel=${panelA.slug}&method=${encodeURIComponent("Cryptomus Test")}&${new URLSearchParams(cmParams).toString()}`);
  check("cryptomus GET signed callback credits + redirects success",
    cmGet.status === 303 && cmGet.location.includes("payment=success")
    && Math.abs((await bal15()) - (balBeforeCmGet + 5)) < 0.000001);
  // Return-URL re-query gateways: Paystack / Flutterwave / Cashfree / UPI
  await act({ action: "a.payment-method-save", name: "Flutterwave Test", gateway: "flutterwave",
    secretKey: "flw-secret", webhookSecret: "flw-hash", currency: "USD", status: "active" });
  await act({ action: "a.payment-method-save", name: "Cashfree Test", gateway: "cashfree",
    clientId: "cf-id", secretKey: "cf-secret", currency: "USD", status: "active" });
  await act({ action: "a.payment-method-save", name: "UPI Test", gateway: "upi_gateway",
    apiKey: "upi-key", fxRate: "80", status: "active" });
  const psRetPay = await mkPayment("Paystack Test", "paystack", 4);
  const flRetPay = await mkPayment("Flutterwave Test", "flutterwave", 4);
  const cfRetPay = await mkPayment("Cashfree Test", "cashfree", 4);
  const upiRetPay = await mkPayment("UPI Test", "upi_gateway", 4);
  const realFetchRet = globalThis.fetch;
  try {
    const balRet = await bal15();
    globalThis.fetch = (async (input: unknown) => {
      const u = String(input);
      const payload = u.includes("paystack.co")
        ? { status: true, data: { id: 777, status: "success", reference: psRetPay, amount: 400 } }
        : u.includes("flutterwave.com")
          ? { status: "success", data: { id: 888, status: "successful", tx_ref: flRetPay, amount: 4 } }
        : u.includes("cashfree.com")
          ? { order_id: cfRetPay, order_status: "PAID", order_amount: 4 }
          : { status: true, data: { status: "success" } };
      return new Response(JSON.stringify(payload),
        { status: 200, headers: { "content-type": "application/json" } });
    }) as typeof fetch;
    const psRet = await getRaw(["gateway", "callback", "paystack"],
      `panel=${panelA.slug}&method=${encodeURIComponent("Paystack Test")}&reference=${psRetPay}&trxref=${psRetPay}`);
    check("paystack return re-query credits + redirects success",
      psRet.status === 303 && psRet.location.includes("payment=success"));
    const flRet = await getRaw(["gateway", "callback", "flutterwave"],
      `panel=${panelA.slug}&method=${encodeURIComponent("Flutterwave Test")}&status=successful&tx_ref=${flRetPay}&transaction_id=888`);
    check("flutterwave return re-query credits + redirects success",
      flRet.status === 303 && flRet.location.includes("payment=success"));
    const cfRet = await getRaw(["gateway", "callback", "cashfree"],
      `panel=${panelA.slug}&method=${encodeURIComponent("Cashfree Test")}&order_id=${cfRetPay}`);
    check("cashfree return re-query credits + redirects success",
      cfRet.status === 303 && cfRet.location.includes("payment=success"));
    const upiRet = await getRaw(["gateway", "callback", "upi_gateway"],
      `panel=${panelA.slug}&method=${encodeURIComponent("UPI Test")}&client_txn_id=${upiRetPay}`);
    check("upi gateway return re-query credits + redirects success",
      upiRet.status === 303 && upiRet.location.includes("payment=success")
      && Math.abs((await bal15()) - (balRet + 16)) < 0.000001);
  } finally { globalThis.fetch = realFetchRet; }
  // Custom method is manual proof flow end-to-end (not instant)
  const customSave = await act({ action: "a.payment-method-save", name: "Custom Wallet",
    gateway: "custom", details: "Wallet 0300-1111111", requireTxnId: true, status: "active" });
  check("custom method save has no webhook/callback URL",
    customSave.status === 200 && customSave.data.webhookUrl === null
    && customSave.data.callbackUrl === null);
  const customPay = await custAct({ action: "c.add-funds", method: "Custom Wallet",
    amount: 3, txnId: "CUST-1", proof: "data:image/png;base64,iVBORw0KGgo=" });
  const customPayRow = customPay.data.paymentId
    ? await one("SELECT status,gateway,txn_id,proof FROM payments WHERE id=$1", [customPay.data.paymentId]) : null;
  check("custom add-funds pending proof payment with txn + proof stored",
    customPay.status === 200 && customPayRow?.status === "pending"
    && customPayRow?.gateway === "custom" && customPayRow?.txn_id === "CUST-1"
    && String(customPayRow?.proof).startsWith("data:image/png"));



  // ---- v15 SocPanel payment options: bonus / extra fee / limits ----
  const quote15 = paymentQuote({ fee_pct: 10, fee_fixed: 0.5, bonus_pct: 20 } as never, 10);
  check("paymentQuote fee added to payable, bonus on credit",
    Math.abs(quote15.fee - 1.5) < 1e-9 && Math.abs(quote15.payable - 11.5) < 1e-9 &&
    Math.abs(quote15.credit - 12) < 1e-9);
  check("parseVerificationMeta parses tag and rejects junk",
    parseVerificationMeta('<meta name="verification" content="abc123">')?.content === "abc123" &&
    parseVerificationMeta("not a tag") === null);
  const optSave = await act({ action: "a.payment-method-save", name: "Options Wallet",
    gateway: "manual", details: "0300-2222222", description: "Fast manual top-up",
    bonusPct: 10, feePct: 10, feeFixed: 0.5, minTotalAmount: 5,
    minAmount: 1, maxAmount: 100, dailyLimit: 15, logoUrl: "none", status: "active" });
  check("options method saved with description + no-icon",
    optSave.status === 200 && optSave.data.method?.description === "Fast manual top-up" &&
    optSave.data.method?.logo_url === "none" && Number(optSave.data.method?.daily_limit) === 15);
  const tooSmallTotal = await custAct({ action: "c.add-funds", method: "Options Wallet", amount: 4 });
  check("minimum total payment enforced incl. extra fee",
    tooSmallTotal.status === 400 && String((tooSmallTotal.data as any).error).includes("Minimum total payment"));
  const overMax = await custAct({ action: "c.add-funds", method: "Options Wallet", amount: 101 });
  check("payment limit maximum enforced", overMax.status === 400 &&
    String((overMax.data as any).error).includes("Maximum deposit"));
  const balOptBefore = Number(await walletBalance(s(cust9.user.id)));
  const optPay = await custAct({ action: "c.add-funds", method: "Options Wallet", amount: 10, txnId: "OPT-1" });
  const optRow = (optPay.data as any).paymentId
    ? await one("SELECT amount,payable_amount,bonus_pct,fee_amount FROM payments WHERE id=$1", [(optPay.data as any).paymentId])
    : null;
  check("add-funds snapshots payable (fee on top) + bonus",
    optPay.status === 200 && Math.abs(Number((optPay.data as any).payableAmount) - 11.5) < 1e-9 &&
    Math.abs(Number(optRow?.payable_amount) - 11.5) < 1e-9 && Number(optRow?.bonus_pct) === 10 &&
    Math.abs(Number(optRow?.fee_amount) - 1.5) < 1e-9);
  await approvePayment(s(tenantA.id), String((optPay.data as any).paymentId));
  await approvePayment(s(tenantA.id), String((optPay.data as any).paymentId));
  check("approve credits amount + bonus exactly once (fee not deducted)",
    Math.abs(Number(await walletBalance(s(cust9.user.id))) - (balOptBefore + 11)) < 0.000001);
  const overDaily = await custAct({ action: "c.add-funds", method: "Options Wallet", amount: 10 });
  check("daily limit enforced server-side", overDaily.status === 400 &&
    String((overDaily.data as any).error).includes("Daily limit"));
  // Verification file + meta saved on a gateway method, file served publicly
  const verSave = await act({ action: "a.payment-method-save", name: "Stripe Verify", gateway: "stripe",
    verificationFileName: "verify-abc.txt", verificationFileContent: "stripe-verification-token",
    verificationMeta: '<meta name="stripe-verification" content="tok123">', status: "disabled" });
  check("verification file/meta saved (admin view returns them)",
    verSave.status === 200 && verSave.data.method?.verification_file_name === "verify-abc.txt" &&
    String(verSave.data.method?.verification_meta).includes("tok123"));
  const verFileRes = await apiGet(new NextRequest(
    `https://example.com/api/verification-file?panel=${panelA.slug}&file=verify-abc.txt`),
    { params: Promise.resolve({ path: ["verification-file"] }) });
  check("verification file served with exact content",
    verFileRes.status === 200 && (await verFileRes.text()) === "stripe-verification-token");
  const verBad = await act({ action: "a.payment-method-save", name: "Stripe Verify", gateway: "stripe",
    methodId: verSave.data.method?.id, verificationMeta: "junk", status: "disabled" });
  check("invalid verification meta rejected", verBad.status === 400);
  // Paid webhook for an unknown order: invalid order id, no credit
  const rzUnknownBody = JSON.stringify({ event: "payment_link.paid", payload: {
    payment_link: { entity: { id: "plink_x", reference_id: "no-such-order" } },
    payment: { entity: { id: "pay_x", amount: 500, notes: { payment_id: "no-such-order" } } } } });
  const rzUnknownSig = createHmac("sha256", "rzp-hook").update(rzUnknownBody).digest("hex");
  const balBeforeUnknown = Number(await walletBalance(s(custA.user.id)));
  const rzUnknown = await (async () => {
    const res = await apiPost(new NextRequest(
      `https://example.com/api/webhooks/razorpay?panel=${panelA.slug}&method=${encodeURIComponent("Razorpay Test")}`, {
        method: "POST", headers: { "content-type": "application/json", "x-razorpay-signature": rzUnknownSig },
        body: rzUnknownBody }),
      { params: Promise.resolve({ path: ["webhooks", "razorpay"] }) });
    return { status: res.status, data: await res.json() as Record<string, any> };
  })();
  check("webhook paid event with unknown order -> invalid order id, no credit",
    rzUnknown.status === 400 && rzUnknown.data.error === "invalid order id" &&
    Math.abs(Number(await walletBalance(s(custA.user.id))) - balBeforeUnknown) < 0.000001);
  // Local uploaded gateway logos + single-line URL pill are in the build
  const { existsSync, readFileSync } = await import("node:fs");
  check("uploaded gateway logos exist as local public assets",
    ["bkash", "flutterwave", "cashfree", "stripe", "paypal", "easypaisa", "jazzcash"]
      .every((g) => existsSync(`public/gateways/${g}.png`) && existsSync(`public/gateways/${g}.svg`)));
  const adminSrc = readFileSync("src/components/admin.tsx", "utf8");
  const cssSrc = readFileSync("src/app/globals.css", "utf8");
  check("webhook/callback URLs use single-line copy pill (no word-per-line wrap)",
    adminSrc.includes('<CopyField label="Webhook URL"') &&
    adminSrc.includes('<CopyField label="Callback / return URL"') &&
    cssSrc.includes(".url-pill .input{white-space:nowrap"));
  // ---- Payment setup cleanup: docs, one webhook, live-only, local logos ----
  check("catalogue: 32 methods (30 gateways + manual/custom), no mode key, short instructions, no sandbox wording",
    Object.keys(GATEWAYS).length === 32 && Object.values(GATEWAYS).every((g) =>
      !g.configKeys.includes("mode") && g.instructions.length < 420 &&
      !/sandbox/i.test(g.instructions)));
  check("broken docs URLs replaced (bkash/moonpay/cashfree/flutterwave/skrill/square/paystack)",
    GATEWAYS.bkash.docsUrl === "https://developer.bka.sh/v1.2.0-beta/docs/tokenized-checkout-process" &&
    GATEWAYS.moonpay.docsUrl!.includes("/widget/on-ramp/customization/url-signing") &&
    GATEWAYS.cashfree.docsUrl!.endsWith("/payments/online/web/redirect") &&
    GATEWAYS.flutterwave.docsUrl!.includes("flutterwave-standard") &&
    GATEWAYS.skrill.docsUrl!.endsWith(".pdf") &&
    GATEWAYS.square.docsUrl === "https://developer.squareup.com/docs/checkout-api" &&
    GATEWAYS.paystack.docsUrl!.startsWith("https://docs-v2.paystack.com/") &&
    GATEWAYS.perfectmoney.docsUrl === undefined);
  check("callback URL only required for easypaisa/jazzcash/payeer",
    ["easypaisa", "jazzcash", "payeer"].every((g) => GATEWAYS[g].callbackRequired === true) &&
    ["stripe", "paypal", "razorpay", "bkash", "square"].every((g) => !GATEWAYS[g].callbackRequired));
  const uiSrc = readFileSync("src/components/ui.tsx", "utf8");
  const logoKeys = ["visa", "mastercard", "card", "paypal", "stripe", "bank", "btc", "usdt",
    "crypto", "wise", "skrill", "binance", "cashapp", "razorpay", "easypaisa", "jazzcash",
    "payfast", "cryptomus", "nowpayments", "moonpay", "coingate", "cashfree", "flutterwave",
    "paystack", "mercadopago", "phonepe", "paytm", "upi_gateway", "perfectmoney", "square",
    "paddle", "mollie", "xendit", "midtrans", "sslcommerz", "bkash", "wallet", "oxapay", "btcpay"];
  check("all preset/gateway logos are local files, no remote hotlinks in ui",
    logoKeys.every((k) => existsSync(`public/gateways/${k}.svg`)) &&
    !uiSrc.includes("https://") && uiSrc.includes("/gateways/${k}.svg"));
  check("logo tile is soft rounded, not plain white; cache headers + SW cache",
    !cssSrc.includes(".pay-logo-real{display:inline-grid;place-items:center;background:#fff") &&
    readFileSync("next.config.ts", "utf8").includes("max-age=31536000, immutable") &&
    readFileSync("public/sw.js", "utf8").includes('"/gateways/"'));
  check("admin form: no mode selector, proof/countries manual-only, one webhook, icon list",
    !adminSrc.includes("Sandbox / test") && !adminSrc.includes("Opening either URL") &&
    adminSrc.includes("{!isGateway && <div>") &&
    adminSrc.includes("{callbackRequired && <CopyField label=\"Callback / return URL\"") &&
    adminSrc.includes("pm-icon-list") && adminSrc.includes("Custom icon (upload from device)"));
  check("icon picker: default gateway logo + device upload only, no other gateway logos",
    !adminSrc.includes("PAYMENT_LOGO_PRESETS.map") &&
    adminSrc.includes("icon (default)"));
  check("verification file: direct device upload, no filename/content text fields",
    adminSrc.includes('type="file" name="verificationFileUpload"') &&
    !adminSrc.includes('name="verificationFileName"') &&
    !adminSrc.includes('name="verificationFileContent"'));
  check("category action menu flips up; webhook pill tap-copy shows start; NOWPayments logo visible",
    uiSrc.includes("action-menu-pop-up") && uiSrc.includes("scrollLeft = 0") &&
    cssSrc.includes(".action-menu-pop-up{top:auto") &&
    !readFileSync("public/gateways/nowpayments.svg", "utf8").includes("#FEFEFE"));
  check("oxapay + btcpay gateways with docs and credential fields",
    GATEWAYS.oxapay.docsUrl!.includes("docs.oxapay.com") &&
    GATEWAYS.btcpay.docsUrl!.includes("docs.btcpayserver.org") &&
    GATEWAYS.oxapay.credentialFields![0].label === "Merchant API Key" &&
    GATEWAYS.btcpay.configKeys.includes("instanceUrl"));
  check("connectivity card wraps test result; saved webhook shows popup",
    cssSrc.includes(".gw-conn{flex-wrap:wrap}") &&
    adminSrc.includes('<Modal title="Payment method saved"'));
  check("saved payment method full-width card, webhook pill not squeezed",
    adminSrc.includes("pm-saved-card") && cssSrc.includes(".pm-saved-card{display:grid"));
  check("no top chip slider/tabrow; phone sidebar hidden, drawer covers (27 Dec glitch)",
    !uiSrc.includes("topnav-strip") && !uiSrc.includes('className="tabrow"') &&
    cssSrc.includes(".tabrow,.topnav-strip{display:none!important}") &&
    cssSrc.includes(".shell .sidebar{display:none!important}") &&
    cssSrc.includes(".drawer-back{position:fixed;inset:0;z-index:110") &&
    cssSrc.includes(".side-label{flex:1;min-width:0;white-space:nowrap"));
  check("setup checklist deleted from panel; payment logo marquee; lifetime copy",
    !adminSrc.includes("Setup checklist") &&
    !readFileSync("src/components/account.tsx", "utf8").includes("checklist") &&
    readFileSync("src/components/marketing.tsx", "utf8").includes("pay-marquee-track") &&
    !readFileSync("src/components/marketing.tsx", "utf8").includes("pf6-pay-chip") &&
    existsSync("public/gateways/payeer.svg") && uiSrc.includes('"payeer"') &&
    ![adminSrc, uiSrc, readFileSync("src/components/marketing.tsx", "utf8"),
      readFileSync("src/components/account.tsx", "utf8")].some((x) => /0\.99 ?\/ ?30|Renew Premium/.test(x)));
  check("proxy serves verification file at /panel/<slug>/<file>.txt",
    readFileSync("src/proxy.ts", "utf8").includes("panelFile") &&
    readFileSync("src/app/panel/[slug]/page.tsx", "utf8").includes("panelVerificationMetas"));

  // ---- Owner env seeding: promote existing platform user + reset pw ----
  const promoteEmail = `promote-${suffix}@test.local`;
  await signupPlatform(promoteEmail, "Promote Me", "Password123!");
  const promoteCust = await signupCustomer(s(panelA.slug), promoteEmail, "Cust Same Email", "Password123!");
  process.env.OWNER_EMAIL = promoteEmail;
  process.env.OWNER_PASSWORD = "OwnerEnv123!";
  try {
    check("ensureOwnerFromEnv promotes existing platform user",
      await ensureOwnerFromEnv(query) === true);
    const promoted = await one(
      "SELECT id,role,panel_limit FROM users WHERE email=$1 AND scope_key='platform'", [promoteEmail]);
    check("promoted user role=owner panel_limit>=99",
      promoted?.role === "owner" && Number(promoted?.panel_limit) >= 99);
    const ownerLogin2 = await login(null, promoteEmail, "OwnerEnv123!", "");
    check("owner login works with env password", Boolean(ownerLogin2.session));
    await assert.rejects(() => login(null, promoteEmail, "Password123!", ""), /incorrect/);
    check("old password no longer works after env reset", true);
    await ensureOwnerFromEnv(query);
    const promoted2 = await one(
      "SELECT id,role FROM users WHERE email=$1 AND scope_key='platform'", [promoteEmail]);
    check("ensureOwnerFromEnv idempotent (same user, still owner)",
      promoted2?.id === promoted?.id && promoted2?.role === "owner");
    const custSame = await one("SELECT role FROM users WHERE id=$1", [promoteCust.user.id]);
    check("panel customer with same email untouched", custSame?.role === "customer");
  } finally {
    delete process.env.OWNER_EMAIL;
    delete process.env.OWNER_PASSWORD;
  }

  // ---- v16: 5 free panels, premium unlimited, domain check (free) ----
  const limitUser = await signupPlatform(`limit-${suffix}@test.local`, "Limit User", "Password123!");
  const limitRow = (await one("SELECT * FROM users WHERE id=$1", [limitUser.user.id]))!;
  for (let i = 1; i <= 5; i++)
    await createPanel(limitRow, { name: `Limit Panel ${i}`, slug: `limit-${i}-${suffix}` });
  check("free user created 5 panels", true);
  await assert.rejects(
    () => createPanel(limitRow, { name: "Sixth", slug: `limit-6-${suffix}` }), /Free plan allows 5 panels/);
  check("6th free panel rejected", true);
  await query("UPDATE tenants SET plan_id='premium' WHERE slug=$1", [`limit-1-${suffix}`]);
  const sixth = await createPanel(limitRow, { name: "Sixth Premium", slug: `limit-6-${suffix}` });
  check("premium on any panel = unlimited panels", Boolean(sixth.slug));
  const dcFree = await domainCheck(`free-domain-${suffix}.com`);
  const dcBad = await domainCheck("not a domain");
  await query("UPDATE tenants SET custom_domain=$1 WHERE slug=$2",
    [`taken-${suffix}.com`, `limit-1-${suffix}`]);
  const dcTaken = await domainCheck(`https://taken-${suffix}.com/path`);
  check("domainCheck available/invalid/taken",
    dcFree.available && !dcBad.available && !dcTaken.available && dcTaken.domain === `taken-${suffix}.com`);
  const dcApi = await (async () => {
    const res = await apiGet(new NextRequest(
      `http://localhost/api/domain-check?domain=api-free-${suffix}.com`),
      { params: Promise.resolve({ path: ["domain-check"] }) });
    return { status: res.status, data: await res.json() as Record<string, any> };
  })();
  check("GET /api/domain-check available", dcApi.status === 200 && dcApi.data.available === true);

  {
    const { readFileSync: rf } = await import("node:fs");
    const routeSrc = rf("src/app/api/[...path]/route.ts", "utf8");
    const coreSrc = rf("src/lib/core.ts", "utf8");
    const admSrc = rf("src/components/admin.tsx", "utf8");
    check("fxRate auto-fetch, override optional, no checkout block",
      routeSrc.includes("withAutoFx") && coreSrc.includes("fxRate override (optional, auto if blank)")
      && !routeSrc.includes("no fxRate ("));
    check("Paytm clean customer error, raw result only in log",
      routeSrc.includes("Paytm checkout could not start. Please try another payment method")
      && !routeSrc.includes("Paytm initiate failed"));
    check("custom icon click opens upload (iconCustom state + file button)",
      admSrc.includes("setIconCustom(o.value === \"custom\")")
      && rf("src/components/ui.tsx", "utf8").includes("fileRef.current?.click()"));
    check("logs popup shows top 10 newest only",
      admSrc.includes("events.slice(0, 10)") && admSrc.includes("newest logs only"));
  }

  // ---- v18 auto-delivery services ----
  {
    const autoSvc = id();
    await query(`INSERT INTO services(id,tenant_id,name,rate_per_1000,cost_per_1000,min_qty,max_qty,kind,delivery_mode)
      VALUES($1,$2,'Netflix Accounts',2,1,1,10,'auto','inventory')`, [autoSvc, tenantA.id]);
    const added = await addInventoryItems(s(tenantA.id), autoSvc, "acc1@mail.com:pw1\nacc2@mail.com:pw2\nacc3@mail.com:pw3\n\n");
    check("inventory add one-per-line", added === 3 && (await inventoryCounts(s(tenantA.id), autoSvc)).available === 3);
    const autoBuyer = await signupCustomer(s(panelA.slug), `auto-buyer-${suffix}@test.local`, "Auto Buyer", "Password123!");
    const custA2 = { user: autoBuyer.user };
    await adjustBalance(s(tenantA.id), s(custA2.user.id), "50", "test topup", `auto-topup-${suffix}`);
    const balBefore = Number(await walletBalance(s(custA2.user.id)));
    const autoOrder = await placeOrder({ tenant: tenantA, userId: s(custA2.user.id), serviceId: autoSvc,
      link: "", quantity: 2, idempotencyKey: `auto-1-${suffix}` });
    check("auto inventory order completed instantly, per-item price, items delivered",
      autoOrder.status === "completed" && Number(autoOrder.charge) === 4 &&
      Array.isArray(autoOrder.delivery_items) && autoOrder.delivery_items.length === 2 &&
      autoOrder.delivery_items[0] === "acc1@mail.com:pw1" && autoOrder.delivery_items[1] === "acc2@mail.com:pw2");
    check("stock decremented atomically", (await inventoryCounts(s(tenantA.id), autoSvc)).available === 1);
    // idempotent retry: same order, no second delivery / charge
    const retry = await placeOrder({ tenant: tenantA, userId: s(custA2.user.id), serviceId: autoSvc,
      link: "", quantity: 2, idempotencyKey: `auto-1-${suffix}` });
    check("auto order retry is idempotent (no duplicate delivery)",
      retry.id === autoOrder.id && (retry.delivery_items as string[]).length === 2 &&
      (await inventoryCounts(s(tenantA.id), autoSvc)).available === 1 &&
      Math.abs(Number(await walletBalance(s(custA2.user.id))) - (balBefore - 4)) < 0.000001);
    // out of stock: qty > remaining rejected before charge
    await assert.rejects(() => placeOrder({ tenant: tenantA, userId: s(custA2.user.id), serviceId: autoSvc,
      link: "", quantity: 2, idempotencyKey: `auto-oos-${suffix}` }), /Only 1 left/);
    check("out-of-stock order rejected, balance untouched",
      Math.abs(Number(await walletBalance(s(custA2.user.id))) - (balBefore - 4)) < 0.000001);
    const last = await placeOrder({ tenant: tenantA, userId: s(custA2.user.id), serviceId: autoSvc,
      link: "", quantity: 1, idempotencyKey: `auto-2-${suffix}` });
    check("last item delivered, stock now 0",
      (last.delivery_items as string[])[0] === "acc3@mail.com:pw3" &&
      (await inventoryCounts(s(tenantA.id), autoSvc)).available === 0);
    await assert.rejects(() => placeOrder({ tenant: tenantA, userId: s(custA2.user.id), serviceId: autoSvc,
      link: "", quantity: 1, idempotencyKey: `auto-oos2-${suffix}` }), /Out of stock/);
    check("sold-out service rejects new orders", true);
    // delivered order cannot be refunded/canceled
    await assert.rejects(() => refundOrder(s(tenantA.id), s(autoOrder.id), "full"), /already auto-delivered/);
    check("delivered auto order cannot be refunded", true);
    // no inventory row delivered twice
    const dupes = await one(`SELECT count(*)::int AS c FROM (SELECT inventory_id FROM order_deliveries
      WHERE inventory_id IS NOT NULL GROUP BY inventory_id HAVING count(*) > 1) d`);
    check("no inventory item delivered twice", Number(dupes?.c) === 0);

    // unlimited mode
    const unlSvc = id();
    await query(`INSERT INTO services(id,tenant_id,name,rate_per_1000,min_qty,max_qty,kind,delivery_mode,delivery_item)
      VALUES($1,$2,'Invite Link',0.5,1,5,'auto','unlimited','https://example.com/invite')`, [unlSvc, tenantA.id]);
    const unl = await placeOrder({ tenant: tenantA, userId: s(custA2.user.id), serviceId: unlSvc,
      link: "", quantity: 3, idempotencyKey: `auto-unl-${suffix}` });
    check("unlimited delivery repeats item, per-item charge",
      unl.status === "completed" && Number(unl.charge) === 1.5 &&
      (unl.delivery_items as string[]).every((x) => x === "https://example.com/invite") &&
      (unl.delivery_items as string[]).length === 3);

    // webhook mode: local stub server
    const { createServer } = await import("node:http");
    let webhookHits = 0; let lastPayload: Record<string, unknown> | null = null;
    const server = createServer((req, res) => {
      let body = ""; req.on("data", (c) => { body += c; });
      req.on("end", () => {
        webhookHits++; try { lastPayload = JSON.parse(body); } catch { lastPayload = null; }
        if (String(req.url).includes("fail")) { res.writeHead(500); res.end("nope"); return; }
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ items: ["WH-CODE-1", "WH-CODE-2"] }));
      });
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const port = (server.address() as { port: number }).port;
    const whSvc = id();
    await query(`INSERT INTO services(id,tenant_id,name,rate_per_1000,min_qty,max_qty,kind,delivery_mode,delivery_webhook_url)
      VALUES($1,$2,'Webhook Keys',3,1,5,'auto','webhook',$3)`,
      [whSvc, tenantA.id, `http://127.0.0.1:${port}/deliver`]);
    const wh = await placeOrder({ tenant: tenantA, userId: s(custA2.user.id), serviceId: whSvc,
      link: "", quantity: 2, idempotencyKey: `auto-wh-${suffix}` });
    check("webhook delivery delivers response items",
      wh.status === "completed" && (wh.delivery_items as string[]).join(",") === "WH-CODE-1,WH-CODE-2" &&
      webhookHits === 1 && (lastPayload as Record<string, unknown> | null)?.order_id === wh.id &&
      (lastPayload as Record<string, unknown> | null)?.quantity === 2);
    const whRetry = await placeOrder({ tenant: tenantA, userId: s(custA2.user.id), serviceId: whSvc,
      link: "", quantity: 2, idempotencyKey: `auto-wh-${suffix}` });
    check("webhook retry does not call webhook again", whRetry.id === wh.id && webhookHits === 1);
    // webhook failure -> automatic full refund
    await query("UPDATE services SET delivery_webhook_url=$1 WHERE id=$2",
      [`http://127.0.0.1:${port}/fail`, whSvc]);
    const balPreFail = Number(await walletBalance(s(custA2.user.id)));
    const whFail = await placeOrder({ tenant: tenantA, userId: s(custA2.user.id), serviceId: whSvc,
      link: "", quantity: 1, idempotencyKey: `auto-whfail-${suffix}` });
    check("webhook failure cancels + refunds in full",
      whFail.status === "canceled" && whFail.refunded === true &&
      Math.abs(Number(await walletBalance(s(custA2.user.id))) - balPreFail) < 0.000001);
    server.close();

    // response parsing shapes
    check("parseDeliveryResponse JSON/plain/short",
      parseDeliveryResponse('{"items":["a","b","c"]}', 2).join() === "a,b" &&
      parseDeliveryResponse('{"code":"XYZ"}', 1).join() === "XYZ" &&
      parseDeliveryResponse("line1\nline2", 5).join() === "line1,line2" &&
      parseDeliveryResponse('{"ok":true}', 1).length === 0 &&
      parseDeliveryResponse("", 1).length === 0);
    check("effectiveRate auto = price per item x qty",
      effectiveRate({ listRate: "2.5", kind: "auto", quantity: 4 }).charge === "10.000000");
  }

  // ---- library image compression (~50 KB, silent) ----
  {
    const sharp = (await import("sharp")).default;
    // noisy photo-like PNG, well over target
    const w = 900, h = 900; const raw = Buffer.alloc(w * h * 3);
    let seed = 42; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let i = 0; i < raw.length; i++) raw[i] = Math.floor(rnd() * 255);
    const bigPng = await sharp(raw, { raw: { width: w, height: h, channels: 3 } }).png().toBuffer();
    const out = await compressLibraryImage(bigPng, "image/png");
    check("big library image compressed to ~50KB webp",
      bigPng.length > 200 * 1024 && out.mime === "image/webp" &&
      out.buffer.length <= LIBRARY_IMAGE_TARGET_BYTES);
    const meta = await sharp(out.buffer).metadata();
    check("compressed image still valid + reasonable size", meta.format === "webp" && (meta.width ?? 0) >= 320);
    const small = await sharp({ create: { width: 64, height: 64, channels: 3, background: { r: 10, g: 120, b: 200 } } }).png().toBuffer();
    const smallOut = await compressLibraryImage(small, "image/png");
    check("already-small image untouched", smallOut.buffer.equals(small) && smallOut.mime === "image/png");
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>');
    const svgOut = await compressLibraryImage(svg, "image/svg+xml");
    check("SVG untouched", svgOut.buffer.equals(svg));
    const junkOut = await compressLibraryImage(Buffer.alloc(200 * 1024, 7), "image/png");
    check("invalid image falls back to original", junkOut.buffer.length === 200 * 1024);
  }

  // ---- Event log section removed; logs only in Logs popup (top 10) ----
  {
    const { readFileSync: rf2 } = await import("node:fs");
    const adm = rf2("src/components/admin.tsx", "utf8");
    check("no Event log section on page, Logs popup top 10 only",
      !adm.includes("Event log") && adm.includes("events.slice(0, 10)") &&
      adm.includes("newest logs only"));
    check("auto delivery UI present (tab, stock popup, availability)",
      adm.includes("Auto delivery") && adm.includes("StockPopup") &&
      rf2("src/components/panel.tsx", "utf8").includes("Out of stock"));
  }

  // ---- v19: child removal, OAuth, landing text, status, affiliate, top10, managers, pages, SEO ----
  {
    const { readFileSync: rf3 } = await import("node:fs");
    const adm = rf3("src/components/admin.tsx", "utf8");
    const pan = rf3("src/components/panel.tsx", "utf8");
    const route = rf3("src/app/api/[...path]/route.ts", "utf8");
    check("child panel removed from admin/user/routes/marketing",
      !adm.includes("ChildPanelsAdmin") && !pan.includes("ChildPanelTab") &&
      !route.includes("child-panel-buy") && !route.includes("a.child-settings") &&
      !rf3("src/components/marketing.tsx", "utf8").toLowerCase().includes("child panel"));
    check("landing: no eyebrow tag, join section, editable text, social login",
      !pan.includes('className="eyebrow"><Star') && pan.includes('id="join"') &&
      pan.includes("landing_text") && pan.includes("SocialLogin") &&
      adm.includes("Landing text") && adm.includes("Social login") &&
      adm.includes("callbackUrl") && pan.includes("pf-customer"));
    check("affiliate default on + withdraw/promo UI; top10 prizes; status UI",
      normalizeServiceSettings({}).affiliateEnabled === true &&
      adm.includes("Balance withdrawing") && adm.includes("Promo materials") &&
      pan.includes("Withdraw affiliate balance") && pan.includes("Promo materials") &&
      adm.includes("Sort top users by") && pan.includes("Prize") &&
      adm.includes("Customer statuses") && pan.includes("Your status"));
    check("managers roles + pages type/visibility + seo warnings + integrations rows",
      adm.includes("MANAGER_ROLE_ART") && adm.includes("Accessible panels") &&
      adm.includes("Visibility") && adm.includes("SeoWarnings") &&
      adm.includes("SEO warnings") && adm.includes("Not connected") &&
      adm.includes("Generate") && route.includes("a.seo-optimize"));
    // Telegram HMAC verify (official algorithm)
    const botToken = "123456:test-token";
    const params: Record<string, string> = { id: "42", first_name: "Test",
      auth_date: String(Math.floor(Date.now() / 1000)) };
    const checkStr = Object.keys(params).sort().map((k) => `${k}=${params[k]}`).join("\n");
    params.hash = createHmac("sha256", createHash("sha256").update(botToken).digest())
      .update(checkStr).digest("hex");
    check("telegram login hash verifies, tamper rejected",
      verifyTelegramLogin(params, botToken) &&
      !verifyTelegramLogin({ ...params, id: "43" }, botToken) &&
      !verifyTelegramLogin(params, "wrong-token"));
    // OAuth find-or-create / link / synthetic
    const tenantRow = await tenantBySlug(s(panelA.slug));
    const o1 = await oauthLoginCustomer(tenantRow, "google",
      { subject: `g-${suffix}`, email: `oauth-${suffix}@test.local`, emailVerified: true, name: "OAuth User" });
    const o2 = await oauthLoginCustomer(tenantRow, "google",
      { subject: `g-${suffix}`, email: `oauth-${suffix}@test.local`, emailVerified: true, name: "OAuth User" });
    check("oauth creates once then reuses account", o1.created && !o2.created && o1.user.id === o2.user.id && Boolean(o1.session));
    const o3 = await oauthLoginCustomer(tenantRow, "discord",
      { subject: `d-${suffix}`, email: "same@test.local", emailVerified: true, name: "Same" });
    check("oauth verified email links existing customer", !o3.created && o3.user.email === "same@test.local");
    const o4 = await oauthLoginCustomer(tenantRow, "vk",
      { subject: `99${suffix}`, email: "unverified@test.local", emailVerified: false, name: "VK User" });
    check("oauth unverified email gets synthetic account", o4.created && String(o4.user.email).endsWith("@oauth.local"));
    check("oauth providers list only enabled+configured",
      oauthProvidersFor({ oauth_google_enabled: true, oauth_google_client_id: "x",
        oauth_discord_enabled: true, oauth_discord_client_id: "",
        oauth_telegram_enabled: true, oauth_telegram_bot_username: "@bot" } as never)
        .map((x) => x.provider).join() === "google,telegram");
    // Landing text
    const lt = normalizeLandingText({ topText: " Hello ", ctaText: "Join now" });
    check("landing text normalize/parse defaults",
      lt.topText === "Hello" && lt.ctaText === "Join now" &&
      parseLandingText(JSON.stringify(lt)).ctaText === "Join now" &&
      parseLandingText("{}").topText === "");
    // Status discount
    const statuses = [
      { id: "1", name: "Bronze", icon_url: "", expenses_from: 0, expenses_to: 99, discount_pct: 0 },
      { id: "2", name: "Gold", icon_url: "", expenses_from: 100, expenses_to: null, discount_pct: 10 },
    ];
    check("status by spent range + normalize validation",
      statusForSpent(statuses, 50)?.name === "Bronze" &&
      statusForSpent(statuses, 150)?.name === "Gold" &&
      normalizeCustomerStatus({ name: "Gold", expensesFrom: 100, expensesTo: "", discountPct: 10 }).expensesTo === null);
    check("effectiveRate status discount applies",
      effectiveRate({ listRate: "10", quantity: 1000, statusPct: 10 }).charge === "9.000000" &&
      effectiveRate({ listRate: "10", quantity: 1000, statusPct: 10 }).statusPct === 10);
    // Top10 settings parse
    const t10 = normalizeServiceSettings({ top10Enabled: true, top10Sort: "payments",
      top10PrizesEnabled: true, top10Prizes: [50, 30, 20, 10, 5, 999] });
    check("top10 sort/prizes settings", t10.top10Sort === "payments" &&
      t10.top10Prizes.join() === "50,30,20,10,5" && t10.affiliateWithdrawEnabled === true &&
      t10.affiliateMinWithdrawal === 5);
    // Affiliate withdrawal approve (wallet) + reject refund
    await query("UPDATE users SET affiliate_balance=20 WHERE id=$1", [custA.user.id]);
    const w1 = await requestAffiliateWithdrawal({ tenant: tenantRow, userId: s(custA.user.id),
      amount: 8, payoutSystem: "Panel balance", details: "" });
    const balAfterHold = Number((await one("SELECT affiliate_balance FROM users WHERE id=$1", [custA.user.id]))?.affiliate_balance);
    const walletBefore = Number(await walletBalance(s(custA.user.id)));
    await decideAffiliateWithdrawal(s(tenantA.id), s(w1.id), true);
    check("affiliate withdrawal hold + approve credits wallet",
      balAfterHold === 12 && Math.abs(Number(await walletBalance(s(custA.user.id))) - (walletBefore + 8)) < 0.000001);
    const w2 = await requestAffiliateWithdrawal({ tenant: tenantRow, userId: s(custA.user.id),
      amount: 5, payoutSystem: "PayPal", details: "me@test.local" });
    await decideAffiliateWithdrawal(s(tenantA.id), s(w2.id), false);
    check("affiliate withdrawal reject refunds hold",
      Number((await one("SELECT affiliate_balance FROM users WHERE id=$1", [custA.user.id]))?.affiliate_balance) === 12);
    let minBlocked = false;
    try { await requestAffiliateWithdrawal({ tenant: tenantRow, userId: s(custA.user.id),
      amount: 1, payoutSystem: "Panel balance", details: "" }); } catch { minBlocked = true; }
    check("affiliate min withdrawal enforced", minBlocked);
  }

  console.log(`\n${passed}/${passed} tests passed`);
}
main().then(() => process.exit(0)).catch((e) => { console.error("FAIL", e); process.exit(1); });

