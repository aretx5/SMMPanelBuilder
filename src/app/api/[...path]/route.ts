import { NextRequest, NextResponse } from "next/server";
import { query, one, isDemo, type Row } from "@/lib/db";
import {
  HttpError, s, signupPlatform, signupCustomer, login, logout, userFromSession, publicUser,
  tenantBySlug, tenantByHost, publicTenant, slugAvailable, createPanel, placeOrder, refundOrder,
  completeOrder, approvePayment, adjustBalance, providerCall, importProviderServices, syncOrderFromProvider,
  getRates, verifyDomain, audit, walletBalance, encryptSecret,
} from "@/lib/core";
import { id, token, sha256, hashPassword, verifyPassword } from "@/lib/crypto";
import { toMicro, fromMicro } from "@/lib/money";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const COOKIE = "pf_session";
function json(data: unknown, status = 200, session?: string | null, req?: NextRequest) {
  const res = NextResponse.json(data, { status });
  if (session !== undefined) {
    const proto = req?.headers.get("x-forwarded-proto") || (req ? new URL(req.url).protocol.replace(":", "") : "https");
    if (session) res.cookies.set(COOKIE, session, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 30 * 24 * 3600, secure: proto === "https" });
    else res.cookies.set(COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
  }
  return res;
}
const strip = (rows: Row[]) => rows.map((r) => { const c = { ...r }; delete c.password_hash; delete c.key_enc; delete c.api_key_hash; return c; });
async function requireUser(req: NextRequest): Promise<Row> {
  const user = await userFromSession(req.cookies.get(COOKIE)?.value);
  if (!user) throw new HttpError(401, "Log in first.");
  return user;
}
async function requireTenantAdmin(req: NextRequest, slug: string): Promise<{ user: Row; tenant: Row }> {
  const user = await requireUser(req);
  const tenant = await tenantBySlug(slug);
  if (user.role !== "owner" && s(tenant.owner_user_id) !== s(user.id)) throw new HttpError(403, "You do not manage this panel.");
  return { user, tenant };
}
async function requireCustomer(req: NextRequest, slug: string): Promise<{ user: Row; tenant: Row }> {
  const user = await requireUser(req);
  const tenant = await tenantBySlug(slug);
  if (user.role !== "customer" || s(user.tenant_id) !== s(tenant.id)) throw new HttpError(403, "Log in on this panel first.");
  return { user, tenant };
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  try {
    const path = (await ctx.params).path.join("/");
    const url = new URL(req.url);
    if (path === "cron/sync") {
      const secret = process.env.CRON_SECRET;
      if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) throw new HttpError(401, "Bad cron secret.");
      const open = await query("SELECT * FROM orders WHERE provider_order_id IS NOT NULL AND status IN ('pending','processing','in_progress') ORDER BY updated_at LIMIT 50");
      let synced = 0;
      for (const o of open) { try { await syncOrderFromProvider(o); synced++; } catch { /* keep going */ } }
      await getRates().catch(() => null);
      return json({ ok: true, synced, checked: open.length });
    }
    if (path === "health") { await one("SELECT 1 AS ok"); return json({ ok: true, mode: isDemo() ? "demo" : "neon" }); }
    if (path === "me") {
      const user = await userFromSession(req.cookies.get(COOKIE)?.value);
      if (!user) return json({ user: null, demo: isDemo() });
      const panels = user.role === "tenant" || user.role === "owner"
        ? strip(await query("SELECT * FROM tenants WHERE owner_user_id=$1 ORDER BY created_at", [user.id])) : [];
      return json({ user: publicUser(user), panels: panels.map(publicTenant), demo: isDemo(), balance: await walletBalance(s(user.id)) });
    }
    if (path === "plans") return json({ plans: strip(await query("SELECT * FROM plans ORDER BY price_usd")) });
    if (path === "slug-check") return json(await slugAvailable(url.searchParams.get("slug") || ""));
    if (path === "rates") return json(await getRates());
    if (path.startsWith("panel/")) {
      const tenant = await tenantBySlug(path.slice(6));
      const services = await query(`SELECT sv.id,sv.name,sv.description,sv.rate_per_1000,sv.min_qty,sv.max_qty,sv.avg_time,sv.kind,sv.packages,c.name AS category
        FROM services sv LEFT JOIN categories c ON c.id=sv.category_id WHERE sv.tenant_id=$1 AND sv.status='active' ORDER BY c.name, sv.sort, sv.name`, [tenant.id]);
      return json({ tenant: publicTenant(tenant), services: strip(services) });
    }
    if (path.startsWith("customer/")) {
      const { user, tenant } = await requireCustomer(req, path.slice(9));
      const [orders, ledger, payments, tickets, notifications, services, referrals] = await Promise.all([
        query("SELECT * FROM orders WHERE tenant_id=$1 AND user_id=$2 ORDER BY created_at DESC LIMIT 200", [tenant.id, user.id]),
        query("SELECT * FROM ledger WHERE user_id=$1 ORDER BY created_at DESC LIMIT 200", [user.id]),
        query("SELECT * FROM payments WHERE tenant_id=$1 AND user_id=$2 ORDER BY created_at DESC LIMIT 100", [tenant.id, user.id]),
        query("SELECT * FROM tickets WHERE tenant_id=$1 AND user_id=$2 ORDER BY created_at DESC LIMIT 100", [tenant.id, user.id]),
        query("SELECT * FROM notifications WHERE user_id=$1 ORDER BY created_at DESC LIMIT 50", [user.id]),
        query(`SELECT sv.*,c.name AS category FROM services sv LEFT JOIN categories c ON c.id=sv.category_id WHERE sv.tenant_id=$1 AND sv.status='active' ORDER BY c.name,sv.name`, [tenant.id]),
        one("SELECT count(*)::int AS c FROM users WHERE referred_by=$1", [user.id]),
      ]);
      const spent = await one("SELECT coalesce(sum(charge),0) AS total FROM orders WHERE tenant_id=$1 AND user_id=$2 AND status<>'canceled'", [tenant.id, user.id]);
      const msgs = tickets.length ? await query("SELECT * FROM ticket_messages WHERE ticket_id = ANY($1) ORDER BY created_at", [tickets.map((t) => t.id)]) : [];
      return json({ user: publicUser(user), tenant: publicTenant(tenant), balance: await walletBalance(s(user.id)), spent: spent?.total ?? "0",
        orders: strip(orders), ledger: strip(ledger), payments: strip(payments), tickets: strip(tickets), ticketMessages: strip(msgs),
        notifications: strip(notifications), services: strip(services).map((x) => { delete x.cost_per_1000; delete x.provider_id; delete x.provider_service_id; return x; }),
        referrals: referrals?.c ?? 0 });
    }
    if (path.startsWith("admin/")) {
      const { user: adminUser, tenant } = await requireTenantAdmin(req, path.slice(6));
      if (adminUser.role === "owner" && s(tenant.owner_user_id) !== s(adminUser.id)) {
        await audit(s(adminUser.id), s(tenant.id), "owner.admin_access", s(tenant.slug));
      }
      const [customers, providers, services, categories, orders, payments, coupons, tickets, stats, daily] = await Promise.all([
        query(`SELECT u.id,u.email,u.name,u.status,u.created_at,u.referral_code,w.balance FROM users u LEFT JOIN wallets w ON w.user_id=u.id WHERE u.tenant_id=$1 ORDER BY u.created_at DESC LIMIT 500`, [tenant.id]),
        query("SELECT id,tenant_id,name,url,balance,currency,status,last_checked_at,created_at FROM providers WHERE tenant_id=$1 ORDER BY created_at", [tenant.id]),
        query("SELECT sv.*,c.name AS category FROM services sv LEFT JOIN categories c ON c.id=sv.category_id WHERE sv.tenant_id=$1 ORDER BY c.name,sv.name LIMIT 1000", [tenant.id]),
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
        query(`SELECT date_trunc('day',created_at)::date AS day, count(*)::int AS orders, coalesce(sum(charge),0) AS revenue
          FROM orders WHERE tenant_id=$1 AND created_at > now() - interval '14 days' GROUP BY 1 ORDER BY 1`, [tenant.id]),
      ]);
      const msgs = tickets.length ? await query("SELECT * FROM ticket_messages WHERE ticket_id = ANY($1) ORDER BY created_at", [tickets.map((t) => t.id)]) : [];
      return json({ tenant: publicTenant(tenant), customers: strip(customers), providers: strip(providers), services: strip(services),
        categories: strip(categories), orders: strip(orders), payments: strip(payments), coupons: strip(coupons),
        tickets: strip(tickets), ticketMessages: strip(msgs), stats, daily: strip(daily) });
    }
    if (path === "owner/data") {
      const user = await requireUser(req);
      if (user.role !== "owner") throw new HttpError(403, "Owner access only.");
      const [tenants, plans, auditLogs, stats, platformTx] = await Promise.all([
        query(`SELECT t.*,u.email AS owner_email,u.panel_limit FROM tenants t JOIN users u ON u.id=t.owner_user_id ORDER BY t.created_at DESC LIMIT 500`),
        query("SELECT * FROM plans ORDER BY price_usd"),
        query("SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 100"),
        one(`SELECT (SELECT count(*)::int FROM tenants) AS panels,(SELECT count(*)::int FROM users WHERE role='tenant') AS tenants,
          (SELECT count(*)::int FROM users WHERE role='customer') AS customers,(SELECT count(*)::int FROM orders) AS orders,
          (SELECT coalesce(sum(charge),0) FROM orders WHERE status='completed') AS volume,
          (SELECT coalesce(-sum(amount),0) FROM platform_transactions WHERE type='commission') AS commission`),
        query("SELECT * FROM platform_transactions ORDER BY created_at DESC LIMIT 100"),
      ]);
      return json({ tenants: strip(tenants).map((t) => ({ ...publicTenant(t), owner_email: t.owner_email, panel_limit: t.panel_limit })),
        plans: strip(plans), audit: strip(auditLogs), stats, platformTx: strip(platformTx) });
    }
    throw new HttpError(404, "Not found.");
  } catch (e) { return errorJson(e); }
}

function errorJson(e: unknown) {
  if (e instanceof HttpError) return json({ error: e.message }, e.status);
  console.error(e);
  return json({ error: e instanceof Error ? e.message : "Something went wrong." }, 500);
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  try {
    const path = (await ctx.params).path.join("/");
    const ct = req.headers.get("content-type") || "";
    let body: Record<string, unknown> = {};
    if (ct.includes("application/json")) body = await req.json().catch(() => ({}));
    else if (ct.includes("form")) { const f = await req.formData(); f.forEach((v, k) => { body[k] = String(v); }); }

    if (path === "v2") return panelApi(req, body);
    if (path === "cron/sync") {
      const secret = process.env.CRON_SECRET;
      if (secret && req.headers.get("authorization") !== `Bearer ${secret}` && body.secret !== secret) throw new HttpError(401, "Bad cron secret.");
      const open = await query("SELECT * FROM orders WHERE provider_order_id IS NOT NULL AND status IN ('pending','processing','in_progress') ORDER BY updated_at LIMIT 50");
      let synced = 0;
      for (const o of open) { try { await syncOrderFromProvider(o); synced++; } catch { /* keep going */ } }
      await getRates().catch(() => null);
      return json({ ok: true, synced, checked: open.length });
    }
    if (path === "auth/signup") { const r = await signupPlatform(s(body.email), s(body.name), s(body.password)); const { session, ...rest } = r; return json(rest, 200, session, req); }
    if (path === "auth/signup-customer") { const r = await signupCustomer(s(body.slug), s(body.email), s(body.name), s(body.password), s(body.ref)); const { session, ...rest } = r; return json(rest, 200, session, req); }
    if (path === "auth/login") { const r = await login(body.slug ? s(body.slug) : null, s(body.email), s(body.password)); const { session, ...rest } = r; return json(rest, 200, session, req); }
    if (path === "auth/logout") { await logout(req.cookies.get(COOKIE)?.value); return json({ ok: true }, 200, null, req); }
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
    if (path === "action") return json(await runAction(req, body));
    throw new HttpError(404, "Not found.");
  } catch (e) { return errorJson(e); }
}

async function runAction(req: NextRequest, b: Record<string, unknown>): Promise<Record<string, unknown>> {
  const action = s(b.action); const slug = s(b.slug);
  // Customer actions
  if (action.startsWith("c.")) {
    const { user, tenant } = await requireCustomer(req, slug);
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
      case "c.add-funds": {
        const amount = Number(b.amount);
        if (!Number.isFinite(amount) || amount <= 0 || amount > 100000) throw new HttpError(400, "Enter an amount in USD (example: 10).");
        if (!["Easypaisa", "JazzCash", "Bank transfer", "Crypto (manual)"].includes(s(b.method))) throw new HttpError(400, "Pick a payment method.");
        if (s(b.proof).trim().length < 4) throw new HttpError(400, "Paste your transaction ID / proof so admin can verify.");
        const pid = id();
        await query("INSERT INTO payments(id,tenant_id,user_id,method,amount,proof,reference) VALUES($1,$2,$3,$4,$5,$6,$7)",
          [pid, tid, uid, s(b.method), amount.toFixed(6), s(b.proof).trim(), `pay:${pid}`]);
        const owner = await one("SELECT owner_user_id FROM tenants WHERE id=$1", [tid]);
        if (owner) await query("INSERT INTO notifications(id,tenant_id,user_id,title,body) VALUES($1,$2,$3,'New payment to review',$4)", [id(), tid, owner.owner_user_id, `$${amount} via ${s(b.method)}`]);
        return { ok: true, message: "Payment submitted. Balance is credited after admin verifies your proof." };
      }
      case "c.ticket": {
        if (s(b.subject).trim().length < 3 || s(b.message).trim().length < 3) throw new HttpError(400, "Write a subject and message.");
        const ticketId = id();
        await query("INSERT INTO tickets(id,tenant_id,user_id,subject,order_id) VALUES($1,$2,$3,$4,$5)", [ticketId, tid, uid, s(b.subject).trim(), s(b.orderId) || null]);
        await query("INSERT INTO ticket_messages(id,ticket_id,tenant_id,author_id,author_role,body) VALUES($1,$2,$3,$4,'customer',$5)", [id(), ticketId, tid, uid, s(b.message).trim()]);
        return { ok: true };
      }
      case "c.ticket-reply": {
        const t = await one("SELECT * FROM tickets WHERE id=$1 AND tenant_id=$2 AND user_id=$3", [s(b.ticketId), tid, uid]);
        if (!t) throw new HttpError(404, "Ticket not found.");
        await query("INSERT INTO ticket_messages(id,ticket_id,tenant_id,author_id,author_role,body) VALUES($1,$2,$3,$4,'customer',$5)", [id(), t.id, tid, uid, s(b.message).trim()]);
        await query("UPDATE tickets SET status='open',updated_at=now() WHERE id=$1", [t.id]);
        return { ok: true };
      }
      case "c.coupon": {
        const code = s(b.code).trim().toUpperCase();
        const coupon = await one("SELECT * FROM coupons WHERE tenant_id=$1 AND code=$2 AND status='active'", [tid, code]);
        if (!coupon) throw new HttpError(404, "Coupon not found or inactive.");
        if (Number(coupon.used_count) >= Number(coupon.max_uses)) throw new HttpError(400, "This coupon is fully used.");
        try { await query("INSERT INTO coupon_redemptions(coupon_id,user_id) VALUES($1,$2)", [coupon.id, uid]); }
        catch { throw new HttpError(400, "You already used this coupon."); }
        await query("UPDATE coupons SET used_count=used_count+1 WHERE id=$1", [coupon.id]);
        const balance = await adjustBalance(tid, uid, s(coupon.amount), `Coupon ${code}`, `coupon:${s(coupon.id)}:${uid}`);
        return { ok: true, balance, message: `$${s(coupon.amount)} coupon credited.` };
      }
      case "c.order-cancel": {
        const o = await one("SELECT * FROM orders WHERE id=$1 AND tenant_id=$2 AND user_id=$3", [s(b.orderId), tid, uid]);
        if (!o) throw new HttpError(404, "Order not found.");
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
        if (!o.provider_order_id) throw new HttpError(400, "Refill is only available on provider orders. Open a ticket for manual help.");
        const svc = await one("SELECT provider_id FROM services WHERE id=$1", [o.service_id]);
        const provider = svc?.provider_id ? await one("SELECT * FROM providers WHERE id=$1 AND tenant_id=$2", [svc.provider_id, tid]) : null;
        if (!provider) throw new HttpError(400, "Provider is no longer connected. Open a ticket.");
        return { provider: await providerCall(provider, { action: "refill", order: s(o.provider_order_id) }) };
      }
      case "c.notif-read": await query("UPDATE notifications SET is_read=true WHERE user_id=$1", [uid]); return { ok: true };
      case "c.profile": {
        await query("UPDATE users SET name=$1,currency=$2,language=$3 WHERE id=$4", [s(b.name).trim() || user.name, s(b.currency) || "USD", s(b.language) || "en", uid]);
        return { ok: true };
      }
      case "c.api-key": {
        const key = "pf_" + token();
        await query("UPDATE users SET api_key_hash=$1 WHERE id=$2", [sha256(key), uid]);
        return { apiKey: key, message: "Copy it now — it is shown once and stored hashed." };
      }
      case "c.change-password": {
        if (!verifyPassword(s(b.current), s(user.password_hash))) throw new HttpError(400, "Current password is wrong.");
        if (s(b.next).length < 8) throw new HttpError(400, "New password must be at least 8 characters.");
        await query("UPDATE users SET password_hash=$1 WHERE id=$2", [hashPassword(s(b.next)), uid]);
        return { ok: true };
      }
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
        const t = await one("UPDATE tenants SET plan_id=$1 WHERE id=$2 RETURNING *", [plan.id, s(b.tenantId)]);
        if (!t) throw new HttpError(404, "Panel not found.");
        await query("UPDATE users SET panel_limit=GREATEST(panel_limit,$1) WHERE id=$2", [plan.panel_limit, t.owner_user_id]);
        await audit(s(user.id), s(t.id), "tenant.plan", s(plan.id));
        return { ok: true };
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
        await audit(s(user.id), s(t.id), "tenant.balance", `${amount} — ${s(b.reason)}`);
        return { ok: true, balance: fromMicro(after) };
      }
      case "o.panel-limit": {
        const t = await one("SELECT owner_user_id FROM tenants WHERE id=$1", [s(b.tenantId)]);
        if (!t) throw new HttpError(404, "Panel not found.");
        await query("UPDATE users SET panel_limit=$1 WHERE id=$2", [Math.max(1, Number(b.limit) || 1), t.owner_user_id]);
        await audit(s(user.id), s(b.tenantId), "user.panel_limit", s(b.limit));
        return { ok: true };
      }
      case "o.plan-save": {
        const planId = s(b.id).trim().toLowerCase().replace(/[^a-z0-9-]/g, "-") || id().slice(0, 8);
        await query(`INSERT INTO plans(id,name,kind,price_usd,commission_pct,panel_limit,features) VALUES($1,$2,$3,$4,$5,$6,$7)
          ON CONFLICT(id) DO UPDATE SET name=$2,kind=$3,price_usd=$4,commission_pct=$5,panel_limit=$6,features=$7`,
          [planId, s(b.name) || planId, s(b.kind) || "free", Number(b.price) || 0, Number(b.commission) || 0, Math.max(1, Number(b.panelLimit) || 1), s(b.features)]);
        await audit(s(user.id), null, "plan.save", planId);
        return { ok: true };
      }
    }
    throw new HttpError(400, "Unknown action.");
  }
  // Tenant admin actions
  if (action.startsWith("a.")) {
    const { user, tenant } = await requireTenantAdmin(req, slug);
    const tid = s(tenant.id);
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
        await query("INSERT INTO providers(id,tenant_id,name,url,key_enc) VALUES($1,$2,$3,$4,$5)", [pid, tid, s(b.name).trim(), s(b.url).trim(), encryptSecret(s(b.key).trim())]);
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
        const count = await importProviderServices(tenant, s(b.providerId), Number(b.markup ?? tenant.markup_pct ?? 30));
        await audit(s(user.id), tid, "provider.import", `${count} services`);
        return { ok: true, imported: count };
      }
      case "a.provider-toggle": await query("UPDATE providers SET status=$1 WHERE id=$2 AND tenant_id=$3", [b.status === "disabled" ? "disabled" : "active", s(b.providerId), tid]); return { ok: true };
      case "a.provider-delete": await query("DELETE FROM providers WHERE id=$1 AND tenant_id=$2", [s(b.providerId), tid]); return { ok: true };
      case "a.category-add": {
        if (!s(b.name).trim()) throw new HttpError(400, "Category name required.");
        await query("INSERT INTO categories(id,tenant_id,name) VALUES($1,$2,$3)", [id(), tid, s(b.name).trim()]);
        return { ok: true };
      }
      case "a.category-delete": await query("DELETE FROM categories WHERE id=$1 AND tenant_id=$2", [s(b.categoryId), tid]); return { ok: true };
      case "a.service-save": {
        const rate = Number(b.rate); const min = Math.max(1, Number(b.min) || 1); const max = Math.max(min, Number(b.max) || min);
        if (!s(b.name).trim() || !Number.isFinite(rate) || rate < 0) throw new HttpError(400, "Service name and a valid price are required.");
        const fields = [tid, s(b.categoryId) || null, s(b.name).trim(), s(b.description), rate.toFixed(6), (Number(b.cost) || 0).toFixed(6), min, max, s(b.avgTime), s(b.kind) === "custom" ? "custom" : "standard", s(b.packages), s(b.status) === "disabled" ? "disabled" : "active"];
        if (b.serviceId) {
          const upd = await query(`UPDATE services SET category_id=$2,name=$3,description=$4,rate_per_1000=$5,cost_per_1000=$6,min_qty=$7,max_qty=$8,avg_time=$9,kind=$10,packages=$11,status=$12
            WHERE id=$13 AND tenant_id=$1 RETURNING id`, [...fields, s(b.serviceId)]);
          if (!upd.length) throw new HttpError(404, "Service not found on this panel.");
        } else {
          await query(`INSERT INTO services(id,tenant_id,category_id,name,description,rate_per_1000,cost_per_1000,min_qty,max_qty,avg_time,kind,packages,status)
            VALUES($13,$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`, [...fields, id()]);
        }
        return { ok: true };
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
      case "a.order-cancel": return { order: await refundOrder(tid, s(b.orderId), "full") };
      case "a.order-partial": return { order: await refundOrder(tid, s(b.orderId), "partial", Number(b.remains)) };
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
        if (!code || !(Number(b.amount) > 0)) throw new HttpError(400, "Coupon code and amount required.");
        try { await query("INSERT INTO coupons(id,tenant_id,code,amount,max_uses) VALUES($1,$2,$3,$4,$5)", [id(), tid, code, Number(b.amount).toFixed(6), Math.max(1, Number(b.maxUses) || 100)]); }
        catch { throw new HttpError(409, "That coupon code already exists."); }
        return { ok: true };
      }
      case "a.coupon-delete": await query("DELETE FROM coupons WHERE id=$1 AND tenant_id=$2", [s(b.couponId), tid]); return { ok: true };
      case "a.settings": {
        await query(`UPDATE tenants SET name=$1,theme=$2,accent=$3,announcement=$4,payment_details=$5,whatsapp=$6,telegram=$7,language=$8,currency=$9 WHERE id=$10`,
          [s(b.name).trim() || tenant.name, s(b.theme) || tenant.theme, /^#[0-9a-fA-F]{6}$/.test(s(b.accent)) ? s(b.accent) : tenant.accent,
           s(b.announcement), s(b.paymentDetails), s(b.whatsapp), s(b.telegram), s(b.language) || "en", s(b.currency) || "USD", tid]);
        return { ok: true };
      }
      case "a.domain-add": {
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
        return { ok: true, domain, status: "pending", vercelNote, dns: [
          { type: "CNAME", name: domain.split(".").slice(0, -2).join(".") || "@", value: process.env.NEXT_PUBLIC_CNAME_TARGET || "cname.vercel-dns.com" },
          { type: "TXT", name: `_panelforge.${domain}`, value: `panelforge-verify=${domainToken}` },
        ] };
      }
      case "a.domain-verify": return { ...(await verifyDomain(tenant)) };
      case "a.domain-remove": await query("UPDATE tenants SET custom_domain=NULL,domain_status='none',domain_token=NULL WHERE id=$1", [tid]); return { ok: true };
      case "a.ticket-reply": {
        const t = await one("SELECT * FROM tickets WHERE id=$1 AND tenant_id=$2", [s(b.ticketId), tid]);
        if (!t) throw new HttpError(404, "Ticket not found.");
        await query("INSERT INTO ticket_messages(id,ticket_id,tenant_id,author_id,author_role,body) VALUES($1,$2,$3,$4,'admin',$5)", [id(), t.id, tid, user.id, s(b.message).trim()]);
        await query("UPDATE tickets SET status='answered',updated_at=now() WHERE id=$1", [t.id]);
        await query("INSERT INTO notifications(id,tenant_id,user_id,title,body) VALUES($1,$2,$3,'Ticket reply',$4)", [id(), tid, t.user_id, s(t.subject)]);
        return { ok: true };
      }
      case "a.ticket-close": await query("UPDATE tickets SET status='closed',updated_at=now() WHERE id=$1 AND tenant_id=$2", [s(b.ticketId), tid]); return { ok: true };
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
        const rows = await query(`SELECT sv.id,sv.name,sv.rate_per_1000,sv.min_qty,sv.max_qty,c.name AS category
          FROM services sv LEFT JOIN categories c ON c.id=sv.category_id WHERE sv.tenant_id=$1 AND sv.status='active' ORDER BY sv.name`, [tid]);
        return json(rows.map((r) => ({ service: r.id, name: r.name, category: r.category, rate: s(r.rate_per_1000), min: r.min_qty, max: r.max_qty, type: "Default" })));
      }
      case "balance": return json({ balance: await walletBalance(s(user.id)), currency: "USD" });
      case "add": {
        const order = await placeOrder({ tenant, userId: s(user.id), serviceId: s(b.service), link: s(b.link), quantity: Number(b.quantity),
          idempotencyKey: s(b.idempotency_key) || `api:${id()}` });
        return json({ order: order.id });
      }
      case "status": {
        const o = await one("SELECT * FROM orders WHERE id=$1 AND tenant_id=$2 AND user_id=$3", [s(b.order), tid, user.id]);
        if (!o) return json({ error: "Order not found." }, 404);
        const statusMap: Record<string, string> = { pending: "Pending", processing: "Processing", in_progress: "In progress", completed: "Completed", partial: "Partial", canceled: "Canceled", needs_review: "Pending" };
        return json({ charge: s(o.charge), start_count: o.start_count ?? 0, status: statusMap[s(o.status)] || "Pending", remains: o.remains ?? o.quantity, currency: "USD" });
      }
      case "cancel": {
        const o = await one("SELECT * FROM orders WHERE id=$1 AND tenant_id=$2 AND user_id=$3", [s(b.order), tid, user.id]);
        if (!o) return json({ error: "Order not found." }, 404);
        if (!["pending", "needs_review"].includes(s(o.status))) return json({ error: "Order already started." }, 400);
        await refundOrder(tid, s(o.id), "full");
        return json({ cancel: 1 });
      }
      case "refill": {
        const o = await one("SELECT * FROM orders WHERE id=$1 AND tenant_id=$2 AND user_id=$3", [s(b.order), tid, user.id]);
        if (!o?.provider_order_id) return json({ error: "Refill not available for this order." }, 400);
        const svc = await one("SELECT provider_id FROM services WHERE id=$1", [o.service_id]);
        const provider = svc?.provider_id ? await one("SELECT * FROM providers WHERE id=$1 AND tenant_id=$2", [svc.provider_id, tid]) : null;
        if (!provider) return json({ error: "Provider unavailable." }, 400);
        return json(await providerCall(provider, { action: "refill", order: s(o.provider_order_id) }));
      }
      default: return json({ error: "Unknown action. Use services, balance, add, status, refill or cancel." }, 400);
    }
  } catch (e) { return errorJson(e); }
}
