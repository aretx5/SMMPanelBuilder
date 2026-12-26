/* Core money + tenant-isolation tests. Run: npm test (demo PGlite, no DATABASE_URL). */
process.env.DATABASE_URL = "";
import assert from "node:assert";
import { query, one } from "../src/lib/db";
import {
  signupPlatform, signupCustomer, createPanel, tenantBySlug, slugAvailable, placeOrder,
  refundOrder, completeOrder, approvePayment, adjustBalance, walletBalance, providerCall, s,
} from "../src/lib/core";
import { id } from "../src/lib/crypto";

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

  // Idempotency: same key twice = one order, one charge
  await adjustBalance(s(tenantA.id), s(custA.user.id), "5", "test fund 2", `fund2:${suffix}`);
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
  check("5% commission applied exactly once (-$0.05)", Math.abs(Number(tAfter.platform_balance) + 0.05) < 0.000001);

  // Provider SSRF guard
  await assert.rejects(
    () => providerCall({ url: "http://127.0.0.1:9999/api/v2", key_enc: "x" }, { action: "balance" }),
    /private address/);
  check("provider private-address URL blocked", true);

  console.log(`\n${passed}/${passed} tests passed`);
}
main().then(() => process.exit(0)).catch((e) => { console.error("FAIL", e); process.exit(1); });
