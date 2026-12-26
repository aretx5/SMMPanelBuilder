import { query, one, tx, type Row, type QueryFn } from "./db";
import { id, token, sha256, hashPassword, verifyPassword, encryptSecret, decryptSecret } from "./crypto";
import { toMicro, fromMicro, chargeFor } from "./money";
import { RESERVED } from "./themes";

export class HttpError extends Error { constructor(public status: number, message: string) { super(message); } }
export const s = (v: unknown) => (v == null ? "" : String(v));
export const cleanEmail = (e: unknown) => s(e).trim().toLowerCase();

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
  return row;
}
async function makeSession(userId: string): Promise<string> {
  const raw = token();
  await query("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES($1,$2, now() + interval '30 days')", [sha256(raw), userId]);
  return raw;
}
export const publicUser = (u: Row) => ({ id: u.id, email: u.email, name: u.name, role: u.role, tenant_id: u.tenant_id, panel_limit: u.panel_limit, referral_code: u.referral_code, currency: u.currency, language: u.language, status: u.status });

async function createUser(email: string, name: string, password: string, role: string, scope: string, tenantId: string | null, refCode?: string): Promise<Row> {
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpError(400, "Enter a valid email address.");
  if (password.length < 8) throw new HttpError(400, "Password must be at least 8 characters.");
  if (!name.trim()) throw new HttpError(400, "Enter your name.");
  let referredBy: string | null = null;
  if (refCode) {
    const ref = await one("SELECT id FROM users WHERE referral_code=$1 AND scope_key=$2", [refCode.trim().toUpperCase(), scope]);
    if (ref) referredBy = s(ref.id);
  }
  const userId = id();
  try {
    await query(`INSERT INTO users(id,email,scope_key,tenant_id,name,password_hash,role,referral_code,referred_by)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [userId, email, scope, tenantId, name.trim(), hashPassword(password), role, userId.slice(0, 8).toUpperCase(), referredBy]);
  } catch { throw new HttpError(409, "An account with this email already exists here. Log in instead."); }
  await query("INSERT INTO wallets(user_id,tenant_id,balance) VALUES($1,$2,0)", [userId, tenantId]);
  return (await one("SELECT * FROM users WHERE id=$1", [userId]))!;
}

export async function signupPlatform(email: string, name: string, password: string) {
  const user = await createUser(cleanEmail(email), name, password, "tenant", "platform", null);
  return { user: publicUser(user), session: await makeSession(s(user.id)) };
}
export async function signupCustomer(slug: string, email: string, name: string, password: string, refCode?: string) {
  const tenant = await tenantBySlug(slug);
  if (tenant.status !== "active") throw new HttpError(403, "This panel is currently suspended.");
  const user = await createUser(cleanEmail(email), name, password, "customer", s(tenant.id), s(tenant.id), refCode);
  return { user: publicUser(user), session: await makeSession(s(user.id)), tenant: publicTenant(tenant) };
}
export async function login(scopeSlug: string | null, email: string, password: string) {
  let scope = "platform"; let tenant: Row | null = null;
  if (scopeSlug) { tenant = await tenantBySlug(scopeSlug); scope = s(tenant.id); }
  const user = await one("SELECT * FROM users WHERE email=$1 AND scope_key=$2", [cleanEmail(email), scope]);
  if (!user || !verifyPassword(password, s(user.password_hash))) throw new HttpError(401, "Email or password is incorrect.");
  if (user.status !== "active") throw new HttpError(403, "This account is suspended. Contact support to appeal.");
  return { user: publicUser(user), session: await makeSession(s(user.id)), tenant: tenant ? publicTenant(tenant) : null };
}
export async function logout(raw: string | undefined) {
  if (raw) await query("DELETE FROM sessions WHERE token_hash=$1", [sha256(raw)]);
}

export const publicTenant = (t: Row) => ({
  id: t.id, name: t.name, slug: t.slug, theme: t.theme, accent: t.accent, language: t.language,
  currency: t.currency, status: t.status, plan_id: t.plan_id, custom_domain: t.custom_domain,
  domain_status: t.domain_status, announcement: t.announcement, payment_details: t.payment_details,
  whatsapp: t.whatsapp, telegram: t.telegram, markup_pct: t.markup_pct, platform_balance: t.platform_balance,
  owner_user_id: t.owner_user_id, created_at: t.created_at,
});
export async function tenantBySlug(slug: string): Promise<Row> {
  const t = await one("SELECT * FROM tenants WHERE slug=$1", [slug.toLowerCase()]);
  if (!t) throw new HttpError(404, "Panel not found.");
  return t;
}
export async function tenantByHost(host: string): Promise<Row | null> {
  const clean = host.split(":")[0].toLowerCase();
  const byDomain = await one("SELECT * FROM tenants WHERE custom_domain=$1 AND domain_status='verified'", [clean]);
  if (byDomain) return byDomain;
  const base = (process.env.NEXT_PUBLIC_BASE_DOMAIN || "").toLowerCase();
  if (base && clean.endsWith("." + base)) {
    const sub = clean.slice(0, -(base.length + 1));
    if (sub && !sub.includes(".")) return one("SELECT * FROM tenants WHERE slug=$1", [sub]);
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

export async function createPanel(user: Row, input: Record<string, unknown>): Promise<Row> {
  const name = s(input.name).trim();
  const slug = s(input.slug).trim().toLowerCase();
  if (name.length < 2) throw new HttpError(400, "Give your panel a name.");
  const avail = await slugAvailable(slug);
  if (!avail.available) throw new HttpError(400, avail.reason || "Subdomain unavailable.");
  const count = await one("SELECT count(*)::int AS c FROM tenants WHERE owner_user_id=$1", [user.id]);
  const limit = Number(user.panel_limit ?? 1);
  if (Number(count?.c ?? 0) >= limit) throw new HttpError(403, `Your account allows ${limit} panel(s). Ask the platform owner to raise your limit, or upgrade your plan.`);
  const tenantId = id();
  const theme = s(input.theme) || "harbour";
  const accent = /^#[0-9a-fA-F]{6}$/.test(s(input.accent)) ? s(input.accent) : "#0f766e";
  try {
    await query(`INSERT INTO tenants(id,owner_user_id,name,slug,theme,accent,language,currency,payment_details)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [tenantId, user.id, name, slug, theme, accent, s(input.language) || "en", s(input.currency) || "USD",
       "Add your Easypaisa / JazzCash / bank details in Admin → Settings so customers know where to pay."]);
  } catch { throw new HttpError(409, "That subdomain was just taken. Pick another."); }
  const cats = ["Instagram", "TikTok", "YouTube", "Custom services"];
  for (const c of cats) await query("INSERT INTO categories(id,tenant_id,name) VALUES($1,$2,$3)", [id(), tenantId, c]);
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
  if (!opts.link.trim()) throw new HttpError(400, "Enter the link / username for this order.");
  const order = await tx(async (q) => {
    const dup = await q("SELECT * FROM orders WHERE idempotency_key=$1", [opts.idempotencyKey]);
    if (dup.length) {
      if (s(dup[0].user_id) !== userId || s(dup[0].tenant_id) !== s(tenant.id)) throw new HttpError(409, "Idempotency key already used.");
      return dup[0];
    }
    const svcRows = await q("SELECT * FROM services WHERE id=$1 AND tenant_id=$2 AND status='active'", [opts.serviceId, tenant.id]);
    if (!svcRows.length) throw new HttpError(404, "Service not found on this panel.");
    const svc = svcRows[0];
    const qty = Math.floor(opts.quantity);
    if (!Number.isFinite(qty) || qty < Number(svc.min_qty) || qty > Number(svc.max_qty))
      throw new HttpError(400, `Quantity must be between ${svc.min_qty} and ${svc.max_qty}.`);
    const charge = svc.kind === "custom" ? fromMicro(toMicro(s(svc.rate_per_1000))) : chargeFor(s(svc.rate_per_1000), qty);
    const cost = svc.kind === "custom" ? fromMicro(toMicro(s(svc.cost_per_1000))) : chargeFor(s(svc.cost_per_1000), qty);
    const orderId = id();
    await moveMoney(q, s(tenant.id), userId, -toMicro(charge), "order", `order:${orderId}`, `Order: ${s(svc.name)}`);
    await q(`INSERT INTO orders(id,tenant_id,user_id,service_id,service_name,link,quantity,charge,cost,status,idempotency_key,note)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,'pending',$10,$11)`,
      [orderId, tenant.id, userId, svc.id, svc.name, opts.link.trim(), qty, charge, cost, opts.idempotencyKey, opts.note || ""]);
    await notify(q, s(tenant.id), userId, "Order placed", `${s(svc.name)} × ${qty} — $${charge}`);
    return (await q("SELECT * FROM orders WHERE id=$1", [orderId]))[0];
  });
  // Submit to provider outside the money transaction. Timeout => needs_review, never auto-resend.
  if (order.status === "pending") {
    const svc = await one("SELECT * FROM services WHERE id=$1", [order.service_id]);
    if (svc?.provider_id && svc.provider_service_id) {
      const provider = await one("SELECT * FROM providers WHERE id=$1 AND tenant_id=$2", [svc.provider_id, tenant.id]);
      if (provider && provider.status === "active") {
        try {
          const res = await providerCall(provider, { action: "add", service: s(svc.provider_service_id), link: s(order.link), quantity: s(order.quantity) });
          const pid = (res as Record<string, unknown>).order;
          if (pid) await query("UPDATE orders SET provider_order_id=$1,status='processing',updated_at=now() WHERE id=$2", [s(pid), order.id]);
          else await query("UPDATE orders SET status='needs_review',note=$1,updated_at=now() WHERE id=$2", [`Provider reply: ${JSON.stringify(res).slice(0, 300)}`, order.id]);
        } catch (e) {
          await query("UPDATE orders SET status='needs_review',note=$1,updated_at=now() WHERE id=$2",
            [`Provider submit failed or timed out (${e instanceof Error ? e.message : "error"}). Not resent automatically — check the provider before retrying.`, order.id]);
        }
        return (await one("SELECT * FROM orders WHERE id=$1", [order.id]))!;
      }
    }
  }
  return order;
}

export async function refundOrder(tenantId: string, orderId: string, mode: "full" | "partial", remains?: number): Promise<Row> {
  return tx(async (q) => {
    const rows = await q("SELECT * FROM orders WHERE id=$1 AND tenant_id=$2 FOR UPDATE", [orderId, tenantId]);
    if (!rows.length) throw new HttpError(404, "Order not found.");
    const o = rows[0];
    if (o.refunded || o.status === "canceled" || o.status === "partial") return o; // exactly once
    let refundMicro: bigint;
    if (mode === "partial") {
      const rem = Math.max(0, Math.min(Number(o.quantity), Math.floor(remains ?? 0)));
      refundMicro = (toMicro(s(o.charge)) * BigInt(rem)) / BigInt(Number(o.quantity) || 1);
      await q("UPDATE orders SET status='partial',remains=$1,refunded=true,updated_at=now() WHERE id=$2", [rem, orderId]);
    } else {
      refundMicro = toMicro(s(o.charge));
      await q("UPDATE orders SET status='canceled',remains=quantity,refunded=true,updated_at=now() WHERE id=$1", [orderId]);
    }
    if (refundMicro > 0n) await moveMoney(q, tenantId, s(o.user_id), refundMicro, "refund", `refund:${orderId}`, `Refund for order ${orderId.slice(0, 8)}`);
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
  await applyCommission(o);
  await query("INSERT INTO notifications(id,tenant_id,user_id,title,body) VALUES($1,$2,$3,'Order completed',$4)", [id(), tenantId, o.user_id, s(o.service_name)]);
  return o;
}
async function applyCommission(order: Row) {
  const tenant = await one("SELECT t.*, p.commission_pct FROM tenants t LEFT JOIN plans p ON p.id=t.plan_id WHERE t.id=$1", [order.tenant_id]);
  const pct = Number(tenant?.commission_pct ?? 0);
  if (!tenant || pct <= 0) return;
  const amountMicro = (toMicro(s(order.charge)) * BigInt(Math.round(pct * 100))) / 10000n;
  if (amountMicro <= 0n) return;
  await tx(async (q) => {
    const ref = `commission:${s(order.id)}`;
    if ((await q("SELECT id FROM platform_transactions WHERE reference=$1", [ref])).length) return;
    const t = (await q("SELECT platform_balance FROM tenants WHERE id=$1 FOR UPDATE", [order.tenant_id]))[0];
    const before = toMicro(s(t.platform_balance)); const after = before - amountMicro;
    await q("UPDATE tenants SET platform_balance=$1 WHERE id=$2", [fromMicro(after), order.tenant_id]);
    await q(`INSERT INTO platform_transactions(id,tenant_id,amount,balance_before,balance_after,type,reference,reason)
      VALUES($1,$2,$3,$4,$5,'commission',$6,$7)`,
      [id(), order.tenant_id, fromMicro(-amountMicro), fromMicro(before), fromMicro(after), ref, `${pct}% commission on completed order`]);
  });
}

// ---- Payments (manual proof + approve; credit exactly once) ----
export async function approvePayment(tenantId: string, paymentId: string): Promise<Row> {
  return tx(async (q) => {
    const rows = await q("SELECT * FROM payments WHERE id=$1 AND tenant_id=$2 FOR UPDATE", [paymentId, tenantId]);
    if (!rows.length) throw new HttpError(404, "Payment not found.");
    const p = rows[0];
    if (p.status === "approved") return p;
    if (p.status === "rejected") throw new HttpError(400, "This payment was already rejected.");
    await moveMoney(q, tenantId, s(p.user_id), toMicro(s(p.amount)), "deposit", `payment:${paymentId}`, `Add funds via ${s(p.method)}`);
    await q("UPDATE payments SET status='approved',reviewed_at=now() WHERE id=$1", [paymentId]);
    await notify(q, tenantId, s(p.user_id), "Funds added", `$${s(p.amount)} credited to your balance.`);
    return (await q("SELECT * FROM payments WHERE id=$1", [paymentId]))[0];
  });
}

// ---- Provider SMM API v2 ----
export async function providerCall(provider: Row, params: Record<string, string>): Promise<Record<string, unknown>> {
  const url = s(provider.url);
  let parsed: URL;
  try { parsed = new URL(url); } catch { throw new HttpError(400, "Provider URL is not valid."); }
  if (!["https:", "http:"].includes(parsed.protocol)) throw new HttpError(400, "Provider URL must start with https://");
  const host = parsed.hostname;
  if (/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1)/.test(host)) throw new HttpError(400, "Provider URL points to a private address and was blocked.");
  const body = new URLSearchParams({ key: decryptSecret(s(provider.key_enc)), ...params });
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(url, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body, signal: ctrl.signal });
    const text = await res.text();
    try { return JSON.parse(text) as Record<string, unknown>; }
    catch { throw new HttpError(502, `Provider returned a non-JSON reply (HTTP ${res.status}).`); }
  } finally { clearTimeout(timer); }
}
export async function importProviderServices(tenant: Row, providerId: string, markupPct: number): Promise<number> {
  const provider = await one("SELECT * FROM providers WHERE id=$1 AND tenant_id=$2", [providerId, tenant.id]);
  if (!provider) throw new HttpError(404, "Provider not found.");
  const res = await providerCall(provider, { action: "services" });
  const list = Array.isArray(res) ? res : (res as { services?: unknown[] }).services;
  if (!Array.isArray(list)) throw new HttpError(502, `Provider did not return a service list: ${JSON.stringify(res).slice(0, 200)}`);
  let count = 0;
  for (const raw of list as Record<string, unknown>[]) {
    const cost = Number(raw.rate);
    if (!raw.service || !raw.name || !Number.isFinite(cost)) continue;
    const catName = s(raw.category) || "Imported";
    let cat = await one("SELECT id FROM categories WHERE tenant_id=$1 AND name=$2", [tenant.id, catName]);
    if (!cat) { const cid = id(); await query("INSERT INTO categories(id,tenant_id,name) VALUES($1,$2,$3)", [cid, tenant.id, catName]); cat = { id: cid }; }
    const rate = (cost * (1 + markupPct / 100)).toFixed(6);
    const existing = await one("SELECT id FROM services WHERE tenant_id=$1 AND provider_id=$2 AND provider_service_id=$3", [tenant.id, providerId, s(raw.service)]);
    if (existing) {
      await query("UPDATE services SET name=$1,category_id=$2,rate_per_1000=$3,cost_per_1000=$4,min_qty=$5,max_qty=$6 WHERE id=$7",
        [s(raw.name), cat.id, rate, cost.toFixed(6), Number(raw.min) || 10, Number(raw.max) || 100000, existing.id]);
    } else {
      await query(`INSERT INTO services(id,tenant_id,category_id,provider_id,provider_service_id,name,rate_per_1000,cost_per_1000,min_qty,max_qty)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [id(), tenant.id, cat.id, providerId, s(raw.service), s(raw.name), rate, cost.toFixed(6), Number(raw.min) || 10, Number(raw.max) || 100000]);
    }
    count++;
  }
  return count;
}
export const PROVIDER_STATUS: Record<string, string> = {
  Pending: "pending", "In progress": "in_progress", Processing: "processing",
  Completed: "completed", Partial: "partial", Canceled: "canceled", Cancelled: "canceled",
};
export async function syncOrderFromProvider(order: Row): Promise<Row> {
  if (!order.provider_order_id) return order;
  const svc = await one("SELECT provider_id FROM services WHERE id=$1", [order.service_id]);
  if (!svc?.provider_id) return order;
  const provider = await one("SELECT * FROM providers WHERE id=$1 AND tenant_id=$2", [svc.provider_id, order.tenant_id]);
  if (!provider) return order;
  const res = await providerCall(provider, { action: "status", order: s(order.provider_order_id) });
  const mapped = PROVIDER_STATUS[s(res.status)];
  if (!mapped) return order;
  if (mapped === "completed") return completeOrder(s(order.tenant_id), s(order.id));
  if (mapped === "canceled") return refundOrder(s(order.tenant_id), s(order.id), "full");
  if (mapped === "partial") return refundOrder(s(order.tenant_id), s(order.id), "partial", Number(res.remains) || 0);
  await query("UPDATE orders SET status=$1,start_count=$2,remains=$3,updated_at=now() WHERE id=$4",
    [mapped, res.start_count != null ? Number(res.start_count) : null, res.remains != null ? Number(res.remains) : null, order.id]);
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
        for (const [code, rate] of Object.entries(data.rates)) {
          await query("INSERT INTO currency_rates(code,rate,fetched_at) VALUES($1,$2,now()) ON CONFLICT(code) DO UPDATE SET rate=$2,fetched_at=now()", [code, rate]);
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
