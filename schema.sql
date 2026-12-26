-- PanelForge SMM Panel Builder — idempotent schema (safe to re-run)
-- Tables also auto-create on first app load.

CREATE TABLE IF NOT EXISTS plans (id text PRIMARY KEY, name text NOT NULL, kind text NOT NULL DEFAULT 'free', price_usd numeric(18,6) NOT NULL DEFAULT 0, commission_pct numeric(8,4) NOT NULL DEFAULT 0, panel_limit int NOT NULL DEFAULT 1, features text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS users (id text PRIMARY KEY, email text NOT NULL, scope_key text NOT NULL, tenant_id text, name text NOT NULL, password_hash text NOT NULL, role text NOT NULL, status text NOT NULL DEFAULT 'active', panel_limit int NOT NULL DEFAULT 1, referral_code text UNIQUE, referred_by text, api_key_hash text, currency text NOT NULL DEFAULT 'USD', language text NOT NULL DEFAULT 'en', created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(email, scope_key));
CREATE TABLE IF NOT EXISTS tenants (id text PRIMARY KEY, owner_user_id text NOT NULL, name text NOT NULL, slug text UNIQUE NOT NULL, theme text NOT NULL DEFAULT 'harbour', accent text NOT NULL DEFAULT '#0f766e', language text NOT NULL DEFAULT 'en', currency text NOT NULL DEFAULT 'USD', status text NOT NULL DEFAULT 'active', plan_id text NOT NULL DEFAULT 'free', platform_balance numeric(18,6) NOT NULL DEFAULT 0, custom_domain text, domain_status text NOT NULL DEFAULT 'none', domain_token text, announcement text NOT NULL DEFAULT '', payment_details text NOT NULL DEFAULT '', whatsapp text NOT NULL DEFAULT '', telegram text NOT NULL DEFAULT '', markup_pct numeric(10,4) NOT NULL DEFAULT 30, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS sessions (token_hash text PRIMARY KEY, user_id text NOT NULL, expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS wallets (user_id text PRIMARY KEY, tenant_id text, balance numeric(18,6) NOT NULL DEFAULT 0 CHECK (balance >= 0));
CREATE TABLE IF NOT EXISTS ledger (id text PRIMARY KEY, tenant_id text, user_id text NOT NULL, amount numeric(18,6) NOT NULL, balance_before numeric(18,6) NOT NULL, balance_after numeric(18,6) NOT NULL, type text NOT NULL, reference text UNIQUE NOT NULL, reason text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS platform_transactions (id text PRIMARY KEY, tenant_id text NOT NULL, amount numeric(18,6) NOT NULL, balance_before numeric(18,6) NOT NULL, balance_after numeric(18,6) NOT NULL, type text NOT NULL, reference text UNIQUE NOT NULL, reason text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS categories (id text PRIMARY KEY, tenant_id text NOT NULL, name text NOT NULL, sort int NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS providers (id text PRIMARY KEY, tenant_id text NOT NULL, name text NOT NULL, url text NOT NULL, key_enc text NOT NULL, balance numeric(18,6), currency text NOT NULL DEFAULT 'USD', status text NOT NULL DEFAULT 'active', last_checked_at timestamptz, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS services (id text PRIMARY KEY, tenant_id text NOT NULL, category_id text, provider_id text, provider_service_id text, name text NOT NULL, description text NOT NULL DEFAULT '', rate_per_1000 numeric(18,6) NOT NULL, cost_per_1000 numeric(18,6) NOT NULL DEFAULT 0, min_qty int NOT NULL DEFAULT 10, max_qty int NOT NULL DEFAULT 100000, avg_time text NOT NULL DEFAULT '', kind text NOT NULL DEFAULT 'standard', packages text NOT NULL DEFAULT '', status text NOT NULL DEFAULT 'active', sort int NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS orders (id text PRIMARY KEY, tenant_id text NOT NULL, user_id text NOT NULL, service_id text NOT NULL, service_name text NOT NULL, link text NOT NULL, quantity int NOT NULL, charge numeric(18,6) NOT NULL, cost numeric(18,6) NOT NULL DEFAULT 0, start_count int, remains int, status text NOT NULL DEFAULT 'pending', provider_order_id text, idempotency_key text UNIQUE NOT NULL, note text NOT NULL DEFAULT '', refunded boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS payments (id text PRIMARY KEY, tenant_id text NOT NULL, user_id text NOT NULL, method text NOT NULL, amount numeric(18,6) NOT NULL, proof text NOT NULL DEFAULT '', status text NOT NULL DEFAULT 'pending', reference text UNIQUE NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), reviewed_at timestamptz);
CREATE TABLE IF NOT EXISTS tickets (id text PRIMARY KEY, tenant_id text NOT NULL, user_id text NOT NULL, subject text NOT NULL, order_id text, status text NOT NULL DEFAULT 'open', created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS ticket_messages (id text PRIMARY KEY, ticket_id text NOT NULL, tenant_id text NOT NULL, author_id text NOT NULL, author_role text NOT NULL, body text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS coupons (id text PRIMARY KEY, tenant_id text NOT NULL, code text NOT NULL, amount numeric(18,6) NOT NULL, max_uses int NOT NULL DEFAULT 100, used_count int NOT NULL DEFAULT 0, status text NOT NULL DEFAULT 'active', created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(tenant_id, code));
CREATE TABLE IF NOT EXISTS coupon_redemptions (coupon_id text NOT NULL, user_id text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(coupon_id, user_id));
CREATE TABLE IF NOT EXISTS notifications (id text PRIMARY KEY, tenant_id text, user_id text NOT NULL, title text NOT NULL, body text NOT NULL DEFAULT '', is_read boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS audit_logs (id text PRIMARY KEY, actor_id text, tenant_id text, action text NOT NULL, detail text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS currency_rates (code text PRIMARY KEY, rate numeric(24,10) NOT NULL, fetched_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS webhook_events (id text PRIMARY KEY, tenant_id text, source text NOT NULL, event_key text UNIQUE NOT NULL, payload text NOT NULL DEFAULT '', status text NOT NULL DEFAULT 'received', created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS api_logs (id text PRIMARY KEY, tenant_id text, user_id text, action text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS idx_users_tenant ON users(tenant_id);
CREATE INDEX IF NOT EXISTS idx_orders_tenant_user ON orders(tenant_id, user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_services_tenant ON services(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_ledger_user ON ledger(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tickets_tenant ON tickets(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_payments_tenant ON payments(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);


-- Row-level security policies for a least-privilege (non-owner) app role.
-- The app also enforces tenant_id in every query. To enforce RLS in production,
-- create a non-owner role, grant it DML on these tables, connect with it, and run:
--   ALTER TABLE orders FORCE ROW LEVEL SECURITY; (and likewise for tenant tables)
-- while setting app.tenant_id per transaction. See README.
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE services ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE tickets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON orders;
CREATE POLICY tenant_isolation ON orders USING (tenant_id = current_setting('app.tenant_id', true));
DROP POLICY IF EXISTS tenant_isolation ON services;
CREATE POLICY tenant_isolation ON services USING (tenant_id = current_setting('app.tenant_id', true));
DROP POLICY IF EXISTS tenant_isolation ON payments;
CREATE POLICY tenant_isolation ON payments USING (tenant_id = current_setting('app.tenant_id', true));
DROP POLICY IF EXISTS tenant_isolation ON tickets;
CREATE POLICY tenant_isolation ON tickets USING (tenant_id = current_setting('app.tenant_id', true));
