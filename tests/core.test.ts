/* Core money + tenant-isolation tests. Run: npm test (demo PGlite, no DATABASE_URL). */
process.env.DATABASE_URL = "";
import assert from "node:assert";
import { query, one } from "../src/lib/db";
import {
  signupPlatform, signupCustomer, createPanel, tenantBySlug, slugAvailable, placeOrder,
  refundOrder, completeOrder, approvePayment, adjustBalance, walletBalance, providerCall, s,
  splitDrip, createDripOrder, processDripRun, isPopupActive, ensurePaymentMethods,
  platformWalletState, createChildPanel, activePopup, login,
  normalizeServiceSettings, normalizeRegistrationFields, validateCustomFields, ensureSystemPages,
  discountTierPct, effectiveRate,
  normalizeProviderUrl, importProviderServices,
} from "../src/lib/core";
import { parseTenantHost, panelAddress } from "../src/lib/host";
import { THEMES, LANDING_LAYOUTS } from "../src/lib/themes";
import { id, newTotpSecret, verifyTotp, encryptSecret, currentTotp, sha256 } from "../src/lib/crypto";
import { formatDisplayMoney, currencySymbol, displayToUsd } from "../src/lib/money";
import { SCHEMA_VERSION } from "../src/lib/schema";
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

  // One panel per account by default
  await assert.rejects(() => createPanel(userA, { name: "Second", slug: `second-${suffix}` }), /allows 1 panel/);
  check("one panel per account enforced", true);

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
  check("wallet state free/activated", walletState.activated && Number(walletState.balance) === 10 && walletState.commissionPct === 5);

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

  // Commission: completing a $1 order on free plan deducts 5% from platform balance, once
  const o3 = await placeOrder({ tenant: tenantA, userId: s(custA.user.id), serviceId: svcId, link: "https://x.com/a", quantity: 1000, idempotencyKey: `comm-${suffix}` });
  await completeOrder(s(tenantA.id), s(o3.id));
  await completeOrder(s(tenantA.id), s(o3.id));
  const tAfter = await tenantBySlug(s(panelA.slug));
  check("5% commission applied exactly once ($10-$0.05)", Math.abs(Number(tAfter.platform_balance) - 9.95) < 0.000001);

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
  check("twelve themes", THEMES.length === 12);
  check("at least four distinct shell layouts", new Set(THEMES.map((x) => x.layout)).size >= 4);
  check("six distinct landing layouts", new Set(LANDING_LAYOUTS.map((x) => x.slug)).size === 6 && new Set(THEMES.map((x) => x.landing)).size >= 3);
  check("every theme has sidebar colours/fonts/radius", THEMES.every((x) => x.sidebarBg && x.sidebarInk && x.headingFont && x.font && x.radius));

  // ---- V2: popup scheduling ----
  const now = new Date("2026-12-26T12:00:00Z");
  check("popup disabled hidden", !isPopupActive({ popup_enabled: false, popup_title: "Sale" }, now));
  check("popup enabled shows", isPopupActive({ popup_enabled: true, popup_title: "Sale" }, now));
  check("popup future start hidden", !isPopupActive({ popup_enabled: true, popup_title: "Sale", popup_starts_at: "2026-12-27T00:00:00Z" }, now));
  check("popup past end hidden", !isPopupActive({ popup_enabled: true, popup_title: "Sale", popup_ends_at: "2026-12-25T00:00:00Z" }, now));
  check("popup inside window shows", isPopupActive({ popup_enabled: true, popup_title: "Sale", popup_starts_at: "2026-12-26T00:00:00Z", popup_ends_at: "2026-12-27T00:00:00Z" }, now));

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
  check("custom commission 10% of $0.50 = $0.05 stored", Math.abs(Number(commRow?.commission_amount) - 0.05) < 0.000001);
  await query("UPDATE tenants SET commission_pct_override=NULL WHERE id=$1", [tenantA.id]);
  const oRefund = await placeOrder({ tenant: tenantA, userId: s(custA.user.id), serviceId: svcId, link: "https://x.com/a", quantity: 1000, idempotencyKey: `refund-reason-${suffix}` });
  await refundOrder(s(tenantA.id), s(oRefund.id), "partial", 400, "Provider delivered 600 only");
  const refundRow = await one("SELECT refund_reason,status FROM orders WHERE id=$1", [oRefund.id]);
  check("partial refund stores reason", refundRow?.status === "partial" && String(refundRow?.refund_reason).includes("600"));
  const events = await query("SELECT event FROM order_events WHERE order_id=$1", [oDisc.id]);
  check("order events logged (created/completed/commission)",
    ["created", "completed", "commission"].every((e) => events.some((x) => x.event === e)));

  // ---- Checklist: payment fee + deposit promo + referral, exactly once ----
  await query("UPDATE tenants SET referral_bonus_pct=10 WHERE id=$1", [tenantA.id]);
  await query(`INSERT INTO coupons(id,tenant_id,code,amount,kind,percent,min_amount,max_uses,max_per_user)
    VALUES($1,$2,$3,0,'deposit_bonus',20,5,100,1)`, [id(), tenantA.id, `BONUS-${suffix}`.toUpperCase()]);
  await query("UPDATE payment_methods SET fee_pct=10, bonus_pct=0 WHERE tenant_id=$1 AND name='Bank transfer'", [tenantA.id]);
  const refCode = s((await one("SELECT referral_code FROM users WHERE id=$1", [custA.user.id]))?.referral_code);
  const referred = await signupCustomer(s(panelA.slug), `referred-${suffix}@test.local`, "Referred", "Password123!", refCode);
  const referrerBefore = Number(await walletBalance(s(custA.user.id)));
  const promoPayId = id();
  await query("INSERT INTO payments(id,tenant_id,user_id,method,amount,proof,reference,promo_code) VALUES($1,$2,$3,'Bank transfer',10,'TIDPROMO',$4,$5)",
    [promoPayId, tenantA.id, referred.user.id, `pay:${promoPayId}`, `BONUS-${suffix}`.toUpperCase()]);
  await approvePayment(s(tenantA.id), promoPayId);
  await approvePayment(s(tenantA.id), promoPayId);
  // $10 - 10% fee = $9 net + 20% promo on net ($1.80) = $10.80; referrer +10% of net ($0.90), once.
  check("fee + deposit promo credited exactly once", Math.abs(Number(await walletBalance(s(referred.user.id))) - 10.8) < 0.000001);
  check("referral bonus credited exactly once", Math.abs(Number(await walletBalance(s(custA.user.id))) - (referrerBefore + 0.9)) < 0.000001);
  await query("UPDATE payment_methods SET fee_pct=0 WHERE tenant_id=$1 AND name='Bank transfer'", [tenantA.id]);
  await query("UPDATE tenants SET referral_bonus_pct=0 WHERE id=$1", [tenantA.id]);

  // ---- Checklist: child panel purchase ----
  await query("UPDATE tenants SET child_panel_enabled=true, child_panel_price=5, child_panel_commission_pct=7, child_panel_markup_pct=20 WHERE id=$1", [tenantA.id]);
  const buyerRow = (await one("SELECT * FROM users WHERE id=$1", [custA.user.id]))!;
  const parentFresh = await tenantBySlug(s(panelA.slug));
  const buyerBefore = Number(await walletBalance(s(custA.user.id)));
  const child = await createChildPanel({ parent: parentFresh, buyer: buyerRow, name: "Child Shop",
    slug: `child-${suffix}`, idempotencyKey: `buy-${suffix}` });
  check("child panel created with address", String(child.slug) === `child-${suffix}`);
  check("child price debited once", Math.abs(Number(await walletBalance(s(custA.user.id))) - (buyerBefore - 5)) < 0.000001);
  const childAgain = await createChildPanel({ parent: parentFresh, buyer: buyerRow, name: "Child Shop",
    slug: `child-${suffix}`, idempotencyKey: `buy-${suffix}` });
  check("child purchase idempotent", childAgain.id === child.id &&
    Math.abs(Number(await walletBalance(s(custA.user.id))) - (buyerBefore - 5)) < 0.000001);
  const childServices = await query("SELECT * FROM services WHERE tenant_id=$1", [child.id]);
  check("child catalogue copied with markup, no provider mapping",
    childServices.length >= 1 && childServices.every((x) => !x.provider_id) &&
    Math.abs(Number(childServices[0].rate_per_1000) - 1.2) < 0.000001);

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
  const ledgerSum = await one("SELECT COALESCE(SUM(amount),0) AS total FROM ledger WHERE user_id=$1", [custA.user.id]);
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
  check("12 pre-built themes", THEMES.length >= 12);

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
  check("formatter small converted rate keeps precision", formatDisplayMoney(0.1, "EUR", 0.9).includes("0.09"));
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

  console.log(`\n${passed}/${passed} tests passed`);
}
main().then(() => process.exit(0)).catch((e) => { console.error("FAIL", e); process.exit(1); });
