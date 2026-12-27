import { SCHEMA_SQL, SCHEMA_VERSION } from "./schema";
import { hashPassword, verifyPassword, id } from "./crypto";

export type Row = Record<string, unknown>;
export type QueryFn = (sql: string, params?: unknown[]) => Promise<Row[]>;

type GlobalDb = { ready?: Promise<void>; query?: QueryFn; tx?: <T>(fn: (q: QueryFn) => Promise<T>) => Promise<T> };
const g = globalThis as unknown as { __pfDb?: GlobalDb };
g.__pfDb ??= {};
const state = g.__pfDb;

export const isDemo = () => !process.env.DATABASE_URL;

async function init(): Promise<void> {
  if (process.env.DATABASE_URL) {
    const { Pool, neonConfig } = await import("@neondatabase/serverless");
    const ws = await import("ws"); neonConfig.webSocketConstructor = ws.default;
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    state.query = async (sql, params = []) => (await pool.query(sql, params as never[])).rows as Row[];
    state.tx = async (fn) => {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const q: QueryFn = async (sql, params = []) => (await client.query(sql, params as never[])).rows as Row[];
        const out = await fn(q);
        await client.query("COMMIT");
        return out;
      } catch (e) { await client.query("ROLLBACK").catch(() => {}); throw e; }
      finally { client.release(); }
    };
  } else {
    // Demo mode: embedded Postgres (PGlite), same SQL as Neon, seeded, in-memory.
    const { PGlite } = await import("@electric-sql/pglite");
    const db = new PGlite();
    let queue: Promise<unknown> = Promise.resolve();
    const run = <T>(fn: () => Promise<T>): Promise<T> => { const p = queue.then(fn, fn); queue = p.catch(() => {}); return p; };
    const raw: QueryFn = async (sql, params = []) => (await db.query(sql, params as never[])).rows as Row[];
    state.query = (sql, params) => run(() => raw(sql, params));
    state.tx = (fn) => run(async () => {
      await raw("BEGIN");
      try { const out = await fn(raw); await raw("COMMIT"); return out; }
      catch (e) { await raw("ROLLBACK").catch(() => {}); throw e; }
    });
  }
  // Speed: 150 DDL statements on every cold start made first requests
  // (signup/login) take tens of seconds. One marker check skips them.
  let current = false;
  try {
    const rows = await state.query!("SELECT version FROM pf_schema_meta WHERE id=1");
    current = Number(rows[0]?.version ?? 0) >= SCHEMA_VERSION;
  } catch { current = false; }
  if (!current) {
    for (const stmt of SCHEMA_SQL.split(";\n").map((s) => s.trim()).filter(Boolean)) {
      await state.query!(stmt);
    }
    await state.query!("CREATE TABLE IF NOT EXISTS pf_schema_meta (id int PRIMARY KEY, version int NOT NULL)");
    await state.query!("INSERT INTO pf_schema_meta(id,version) VALUES(1,$1) ON CONFLICT(id) DO UPDATE SET version=$1", [SCHEMA_VERSION]);
  }
  await seed(state.query!);
}

export async function ensureDb(): Promise<void> {
  state.ready ??= init().catch((e) => { state.ready = undefined; throw e; });
  return state.ready;
}
export async function query(sql: string, params?: unknown[]): Promise<Row[]> {
  await ensureDb(); return state.query!(sql, params);
}
export async function tx<T>(fn: (q: QueryFn) => Promise<T>): Promise<T> {
  await ensureDb(); return state.tx!(fn);
}
export const one = async (sql: string, params?: unknown[]): Promise<Row | null> => (await query(sql, params))[0] ?? null;

/** Platform owner from OWNER_EMAIL / OWNER_PASSWORD env (set in Vercel,
 *  never in code/chat). Runs on every boot and is idempotent:
 *  - no platform user with that email -> create owner (hashed password)
 *  - existing platform user -> promote to role=owner and reset the
 *    password to the env value (hashed), so rotating the env var +
 *    redeploy is the supported way to change the owner password.
 *  A customer account with the same email on a panel (different scope)
 *  is never touched. The password is never logged or returned. */
export async function ensureOwnerFromEnv(q: QueryFn): Promise<boolean> {
  const demo = isDemo() || process.env.SEED_DEMO === "true";
  const email = (process.env.OWNER_EMAIL || (demo ? "owner@panelforge.local" : "")).trim().toLowerCase();
  const pw = process.env.OWNER_PASSWORD || (demo ? "Owner123!" : "");
  if (!email || !pw) return false;
  const rows = await q(
    "SELECT id,role,status,panel_limit,password_hash FROM users WHERE email=$1 AND scope_key='platform'",
    [email]);
  const existing = rows[0];
  if (existing) {
    const pwOk = verifyPassword(pw, String(existing.password_hash || ""));
    if (existing.role !== "owner" || existing.status !== "active"
        || Number(existing.panel_limit ?? 0) < 99 || !pwOk) {
      await q(`UPDATE users SET role='owner', status='active',
          panel_limit=GREATEST(panel_limit,99)
          ${pwOk ? "" : ", password_hash=$2"} WHERE id=$1`,
        pwOk ? [existing.id] : [existing.id, hashPassword(pw)]);
    }
    await q("INSERT INTO wallets(user_id,balance) VALUES($1,0) ON CONFLICT(user_id) DO NOTHING",
      [existing.id]);
    return true;
  }
  const ownerId = id();
  await q(`INSERT INTO users(id,email,scope_key,name,password_hash,role,panel_limit,referral_code)
      VALUES($1,$2,'platform',$3,$4,'owner',99,$5)
      ON CONFLICT(email,scope_key) DO NOTHING`,
    [ownerId, email, process.env.OWNER_NAME || "Platform Owner", hashPassword(pw),
     "OWNER" + ownerId.slice(0, 6).toUpperCase()]);
  const created = await q(
    "SELECT id FROM users WHERE email=$1 AND scope_key='platform'", [email]);
  if (created[0])
    await q("INSERT INTO wallets(user_id,balance) VALUES($1,0) ON CONFLICT(user_id) DO NOTHING",
      [created[0].id]);
  return true;
}

async function seed(q: QueryFn): Promise<void> {
  const plans: [string, string, string, string, string, number, string][] = [
    ["free", "Free", "free", "0", "0", 5, "5 panels, up to 1000 services, custom domain, own logo/favicon, all payment gateways + manual methods, fast support + live chat, Built on SmmBuild watermark, 0% commission"],
    ["premium", "Premium", "lifetime", "0.99", "0", 9999, "Unlimited panels, unlimited services, custom domain, own logo/favicon, no watermark, IP/country blacklist, priority support + live chat, 0% commission"],
  ];
  for (const p of plans) await q(`INSERT INTO plans(id,name,kind,price_usd,commission_pct,panel_limit,features) VALUES($1,$2,$3,$4,$5,$6,$7)
    ON CONFLICT(id) DO UPDATE SET kind=EXCLUDED.kind, price_usd=EXCLUDED.price_usd, commission_pct=0, panel_limit=EXCLUDED.panel_limit, features=EXCLUDED.features`, p);
  // Owner env seeding runs even when users already exist (existing
  // production DB): promote/reset the env owner on every boot.
  await ensureOwnerFromEnv(q);
  const demo = isDemo() || process.env.SEED_DEMO === "true";
  if (!demo) return;
  const existing = await q("SELECT id FROM tenants LIMIT 1");
  if (existing.length) return;
  // Seeded demo panel so every screen can be tried without setup.
  const tenantUserId = id(); const tenantId = id(); const customerId = id();
  await q("INSERT INTO users(id,email,scope_key,name,password_hash,role,referral_code) VALUES($1,'tenant@demo.local','platform','Demo Tenant',$2,'tenant','TENANT01')", [tenantUserId, hashPassword("Tenant123!")]);
  await q("INSERT INTO wallets(user_id,balance) VALUES($1,0)", [tenantUserId]);
  await q(`INSERT INTO tenants(id,owner_user_id,name,slug,theme,accent,announcement,payment_details,markup_pct,
      landing_layout,logo_text,hero_title,hero_subtitle,faq_json,activated_at,platform_balance,
      guest_order_enabled,child_panel_enabled,child_panel_price,referral_bonus_pct)
    VALUES($1,$2,'DemoBoost','demo','harbour','#0f766e','Welcome to DemoBoost. Orders usually start within a few minutes.','',40,
      'classic','DemoBoost','Grow your accounts with DemoBoost','Followers, likes and views at honest prices. Register, add funds, and order in minutes.',
      '[{"q":"How do I add funds?","a":"Register, open Add funds, pay with any enabled payment method."},{"q":"What if my order does not complete?","a":"Canceled or partial orders refund to your wallet."}]',
      now(),25,true,true,25,5)`, [tenantId, tenantUserId]);
  await q("INSERT INTO users(id,email,scope_key,tenant_id,name,password_hash,role,referral_code,currency) VALUES($1,'customer@demo.local',$2,$2,'Demo Customer',$3,'customer','CUST0001','USD')", [customerId, tenantId, hashPassword("Customer123!")]);
  await q("INSERT INTO wallets(user_id,tenant_id,balance) VALUES($1,$2,25)", [customerId, tenantId]);
  await q("INSERT INTO ledger(id,tenant_id,user_id,amount,balance_before,balance_after,type,reference,reason) VALUES($1,$2,$3,25,0,25,'seed',$4,'Demo starting balance')", [id(), tenantId, customerId, "seed:" + customerId]);
  const cats: Record<string, string> = {};
  for (const name of ["Instagram", "TikTok", "YouTube", "Custom services"]) {
    cats[name] = id();
    await q("INSERT INTO categories(id,tenant_id,name) VALUES($1,$2,$3)", [cats[name], tenantId, name]);
  }
  const services: [string, string, string, number, number, string, string][] = [
    ["Instagram", "Instagram Followers — Real-looking", "2.80", 100, 50000, "0–1 hour", "standard"],
    ["Instagram", "Instagram Likes — Fast", "0.90", 50, 100000, "0–15 min", "standard"],
    ["TikTok", "TikTok Views", "0.35", 100, 1000000, "0–30 min", "standard"],
    ["TikTok", "TikTok Followers", "3.40", 100, 20000, "1–6 hours", "standard"],
    ["YouTube", "YouTube Views — Retention", "4.20", 500, 100000, "6–24 hours", "standard"],
    ["YouTube", "YouTube Subscribers", "18.00", 50, 5000, "1–3 days", "standard"],
    ["Custom services", "Logo Design (manual delivery)", "25.00", 1, 1, "2 days", "custom"],
  ];
  for (const [cat, name, rate, min, max, avg, kind] of services) {
    await q(`INSERT INTO services(id,tenant_id,category_id,name,description,rate_per_1000,cost_per_1000,min_qty,max_qty,avg_time,kind,packages)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [id(), tenantId, cats[cat], name, kind === "custom" ? "Tell us your brand name and style in the order link field. Delivered by our designer with one revision." : "Demo catalogue entry. Connect a provider in admin to import live services.", rate, (Number(rate) / 1.4).toFixed(6), min, max, avg, kind, kind === "custom" ? "Basic: 1 concept | Standard: 3 concepts | Premium: 3 concepts + source files" : ""]);
  }
  await q("INSERT INTO coupons(id,tenant_id,code,amount) VALUES($1,$2,'WELCOME1',1)", [id(), tenantId]);
  // Demo-only sample methods (real panels start with none; tenant adds their own).
  await q(`INSERT INTO payment_methods(id,tenant_id,name,details,instructions,sort,gateway,logo_url) VALUES
    ($1,$3,'Demo bank transfer','Demo Bank — IBAN PK00DEMO0000000000000000 (sample only)','Send, then submit your reference.',0,'manual','preset:bank'),
    ($2,$3,'Demo card / PayPal','Sample only — no real payment is taken on the demo panel.','Submit any reference to try the flow.',1,'manual','preset:paypal')`,
    [id(), id(), tenantId]);
}
