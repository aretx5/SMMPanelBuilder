-- PanelForge SMM Panel Builder — complete idempotent schema v19 (safe to re-run, additive only)
-- App also auto-creates/updates tables on first load (auto-migrates to v19). No manual SQL run needed.
-- v16: Free = 5 panels per email + custom domain included; Premium = unlimited panels (9999).
-- v17: Premium LIFETIME — one-time $0.99, premium_lifetime flag, no expiry/renewal.
-- v18: Auto-delivery services (inventory/unlimited/webhook) + order deliveries.
-- v19: Social login OAuth (Google/Discord/VK/Telegram), editable landing text,
--      customer statuses, affiliate balance + withdrawals, manager roles,
--      extra pages type/visibility/SEO. Child-panel tables kept (feature removed).
CREATE TABLE IF NOT EXISTS plans (id text PRIMARY KEY, name text NOT NULL, kind text NOT NULL DEFAULT 'free', price_usd numeric(18,6) NOT NULL DEFAULT 0, commission_pct numeric(8,4) NOT NULL DEFAULT 0, panel_limit int NOT NULL DEFAULT 5, features text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS users (id text PRIMARY KEY, email text NOT NULL, scope_key text NOT NULL, tenant_id text, name text NOT NULL, password_hash text NOT NULL, role text NOT NULL, status text NOT NULL DEFAULT 'active', panel_limit int NOT NULL DEFAULT 5, referral_code text UNIQUE, referred_by text, api_key_hash text, currency text NOT NULL DEFAULT 'USD', language text NOT NULL DEFAULT 'en', created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(email, scope_key));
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
-- v2 additions (idempotent, safe on existing Neon data)
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS landing_layout text NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS logo_text text NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS hero_title text NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS hero_subtitle text NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS faq_json text NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS popup_title text NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS popup_body text NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS popup_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS popup_starts_at timestamptz;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS popup_ends_at timestamptz;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS min_deposit numeric(18,6) NOT NULL DEFAULT 1;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS ga_id text NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS meta_pixel_id text NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS social_instagram text NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS social_tiktok text NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS social_youtube text NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS social_facebook text NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS support_email text NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS activated_at timestamptz;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS drip_id text;
CREATE TABLE IF NOT EXISTS payment_methods (id text PRIMARY KEY, tenant_id text NOT NULL, name text NOT NULL, details text NOT NULL DEFAULT '', instructions text NOT NULL DEFAULT '', min_amount numeric(18,6) NOT NULL DEFAULT 0, bonus_pct numeric(8,4) NOT NULL DEFAULT 0, status text NOT NULL DEFAULT 'active', sort int NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(tenant_id, name));
CREATE TABLE IF NOT EXISTS drip_orders (id text PRIMARY KEY, tenant_id text NOT NULL, user_id text NOT NULL, service_id text NOT NULL, service_name text NOT NULL, link text NOT NULL, total_quantity int NOT NULL, runs int NOT NULL, interval_minutes int NOT NULL, completed_runs int NOT NULL DEFAULT 0, delivered_quantity int NOT NULL DEFAULT 0, status text NOT NULL DEFAULT 'active', next_run_at timestamptz NOT NULL DEFAULT now(), idempotency_key text UNIQUE NOT NULL, note text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS platform_settings (key text PRIMARY KEY, value text NOT NULL DEFAULT '', updated_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS idx_drip_due ON drip_orders(status, next_run_at);
CREATE INDEX IF NOT EXISTS idx_payment_methods_tenant ON payment_methods(tenant_id, status);

-- v2 checklist additions (additive only, safe on existing Neon data)
ALTER TABLE users ADD COLUMN IF NOT EXISTS discount_pct numeric(8,4) NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_secret_enc text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS notification_prefs text NOT NULL DEFAULT '{}';
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS impersonator_id text;
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS impersonator_role text;
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS return_path text;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS commission_pct_override numeric(8,4);
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS parent_tenant_id text;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS child_panel_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS child_panel_price numeric(18,6) NOT NULL DEFAULT 25;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS child_panel_commission_pct numeric(8,4) NOT NULL DEFAULT 5;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS child_panel_markup_pct numeric(8,4) NOT NULL DEFAULT 20;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS guest_order_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS referral_bonus_pct numeric(8,4) NOT NULL DEFAULT 0;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS admin_api_key_hash text;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS smtp_enc text;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS webhook_url text NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS webhook_secret_enc text;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS telegram_bot_token_enc text;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS telegram_chat_id text NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS notification_matrix text NOT NULL DEFAULT '{}';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS canned_replies text NOT NULL DEFAULT '[]';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS low_balance_threshold numeric(18,6) NOT NULL DEFAULT 2;
ALTER TABLE providers ADD COLUMN IF NOT EXISTS priority int NOT NULL DEFAULT 100;
ALTER TABLE providers ADD COLUMN IF NOT EXISTS low_balance_threshold numeric(18,6) NOT NULL DEFAULT 5;
ALTER TABLE providers ADD COLUMN IF NOT EXISTS last_error text NOT NULL DEFAULT '';
ALTER TABLE services ADD COLUMN IF NOT EXISTS refill_enabled boolean NOT NULL DEFAULT true;
ALTER TABLE services ADD COLUMN IF NOT EXISTS cancel_enabled boolean NOT NULL DEFAULT true;
ALTER TABLE services ADD COLUMN IF NOT EXISTS drip_enabled boolean NOT NULL DEFAULT true;
ALTER TABLE services ADD COLUMN IF NOT EXISTS service_type text NOT NULL DEFAULT 'default';
ALTER TABLE services ADD COLUMN IF NOT EXISTS parent_service_id text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS provider_id text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS refund_reason text NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS commission_amount numeric(18,6) NOT NULL DEFAULT 0;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS promo_code text NOT NULL DEFAULT '';
ALTER TABLE payments ADD COLUMN IF NOT EXISTS fee_amount numeric(18,6) NOT NULL DEFAULT 0;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS gateway text NOT NULL DEFAULT 'manual';
ALTER TABLE payments ADD COLUMN IF NOT EXISTS external_id text;
ALTER TABLE payment_methods ADD COLUMN IF NOT EXISTS gateway text NOT NULL DEFAULT 'manual';
ALTER TABLE payment_methods ADD COLUMN IF NOT EXISTS fee_pct numeric(8,4) NOT NULL DEFAULT 0;
ALTER TABLE payment_methods ADD COLUMN IF NOT EXISTS max_amount numeric(18,6) NOT NULL DEFAULT 0;
ALTER TABLE payment_methods ADD COLUMN IF NOT EXISTS countries text NOT NULL DEFAULT '';
ALTER TABLE payment_methods ADD COLUMN IF NOT EXISTS config_enc text;
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'balance';
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS percent numeric(8,4) NOT NULL DEFAULT 0;
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS min_amount numeric(18,6) NOT NULL DEFAULT 0;
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS expires_at timestamptz;
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS max_per_user int NOT NULL DEFAULT 1;
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS first_deposit_only boolean NOT NULL DEFAULT false;
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'general';
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS priority text NOT NULL DEFAULT 'normal';
ALTER TABLE api_logs ADD COLUMN IF NOT EXISTS detail text NOT NULL DEFAULT '';
ALTER TABLE api_logs ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'ok';
CREATE TABLE IF NOT EXISTS order_events (id text PRIMARY KEY, tenant_id text NOT NULL, order_id text NOT NULL, event text NOT NULL, detail text NOT NULL DEFAULT '', actor_id text, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS provider_logs (id text PRIMARY KEY, tenant_id text, provider_id text, action text NOT NULL, status text NOT NULL, detail text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS favorites (tenant_id text NOT NULL, user_id text NOT NULL, service_id text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(user_id, service_id));
CREATE TABLE IF NOT EXISTS popups (id text PRIMARY KEY, tenant_id text NOT NULL, title text NOT NULL, body text NOT NULL DEFAULT '', target text NOT NULL DEFAULT 'all', enabled boolean NOT NULL DEFAULT true, starts_at timestamptz, ends_at timestamptz, views int NOT NULL DEFAULT 0, dismissals int NOT NULL DEFAULT 0, clicks int NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS tenant_pages (id text PRIMARY KEY, tenant_id text NOT NULL, slug text NOT NULL, title text NOT NULL, body text NOT NULL DEFAULT '', status text NOT NULL DEFAULT 'published', sort int NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(tenant_id, slug));
CREATE TABLE IF NOT EXISTS tenant_managers (id text PRIMARY KEY, tenant_id text NOT NULL, email text NOT NULL, role text NOT NULL DEFAULT 'manager', permissions text NOT NULL DEFAULT '[]', status text NOT NULL DEFAULT 'invited', invited_by text, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(tenant_id, email));
CREATE TABLE IF NOT EXISTS top_providers (id text PRIMARY KEY, name text NOT NULL, url text NOT NULL, description text NOT NULL DEFAULT '', category text NOT NULL DEFAULT '', status text NOT NULL DEFAULT 'active', sort int NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS platform_topups (id text PRIMARY KEY, tenant_id text NOT NULL, user_id text NOT NULL, amount numeric(18,6) NOT NULL, method text NOT NULL DEFAULT '', proof text NOT NULL DEFAULT '', status text NOT NULL DEFAULT 'pending', reference text UNIQUE NOT NULL, reviewed_by text, created_at timestamptz NOT NULL DEFAULT now(), reviewed_at timestamptz);
CREATE TABLE IF NOT EXISTS child_panel_purchases (id text PRIMARY KEY, parent_tenant_id text NOT NULL, buyer_user_id text NOT NULL, child_tenant_id text, price numeric(18,6) NOT NULL, reference text UNIQUE NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS blocked_identities (id text PRIMARY KEY, kind text NOT NULL, value text NOT NULL, reason text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(kind, value));
CREATE TABLE IF NOT EXISTS promo_uses (id text PRIMARY KEY, coupon_id text NOT NULL, user_id text NOT NULL, payment_id text UNIQUE NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS guest_orders (id text PRIMARY KEY, tenant_id text NOT NULL, user_id text NOT NULL, service_id text NOT NULL, service_name text NOT NULL, link text NOT NULL, quantity int NOT NULL, charge numeric(18,6) NOT NULL, payment_id text, order_id text, status text NOT NULL DEFAULT 'awaiting_payment', created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS idx_order_events_order ON order_events(order_id, created_at);
CREATE INDEX IF NOT EXISTS idx_provider_logs_tenant ON provider_logs(tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_popups_tenant ON popups(tenant_id, enabled);
CREATE INDEX IF NOT EXISTS idx_tenant_pages_tenant ON tenant_pages(tenant_id, status, sort);
CREATE INDEX IF NOT EXISTS idx_managers_tenant ON tenant_managers(tenant_id, email);
CREATE INDEX IF NOT EXISTS idx_platform_topups_status ON platform_topups(status, created_at DESC);

-- v3 redesign additions (idempotent): media uploads, logos, custom icons, SEO
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS logo_url text NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS seo_title text NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS seo_description text NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS seo_keywords text NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS og_image_url text NOT NULL DEFAULT '';
ALTER TABLE services ADD COLUMN IF NOT EXISTS icon_url text NOT NULL DEFAULT '';
ALTER TABLE categories ADD COLUMN IF NOT EXISTS icon_url text NOT NULL DEFAULT '';
ALTER TABLE payment_methods ADD COLUMN IF NOT EXISTS logo_url text NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS media_assets (id text PRIMARY KEY, tenant_id text, kind text NOT NULL DEFAULT 'image', mime text NOT NULL DEFAULT 'image/png', data_url text NOT NULL DEFAULT '', storage_key text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS idx_media_tenant ON media_assets(tenant_id, created_at DESC);

-- v4 integrations additions (idempotent): GTM/TikTok pixel, X/Discord socials, Discord/Slack
-- webhooks (encrypted), Turnstile, live chat, custom head/footer code
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS gtm_id text NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS tiktok_pixel_id text NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS social_x text NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS social_discord text NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS discord_webhook_enc text NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS slack_webhook_enc text NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS turnstile_site_key text NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS turnstile_secret_enc text NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS livechat_provider text NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS livechat_id text NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS custom_head_code text NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS custom_footer_code text NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS registration_enabled boolean NOT NULL DEFAULT true;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS maintenance_mode boolean NOT NULL DEFAULT false;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS maintenance_message text NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS timezone text NOT NULL DEFAULT 'Asia/Karachi';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS favicon_url text NOT NULL DEFAULT '';

-- v5 service settings / registration fields / pages+blog additions (idempotent, additive)
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS service_settings_json text NOT NULL DEFAULT '{}';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS registration_fields_json text NOT NULL DEFAULT '[]';
ALTER TABLE users ADD COLUMN IF NOT EXISTS custom_fields_json text NOT NULL DEFAULT '{}';
ALTER TABLE tenant_pages ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'page';
ALTER TABLE tenant_pages ADD COLUMN IF NOT EXISTS meta_title text NOT NULL DEFAULT '';
ALTER TABLE tenant_pages ADD COLUMN IF NOT EXISTS meta_description text NOT NULL DEFAULT '';
ALTER TABLE tenant_pages ADD COLUMN IF NOT EXISTS excerpt text NOT NULL DEFAULT '';
ALTER TABLE tenant_pages ADD COLUMN IF NOT EXISTS cover_url text NOT NULL DEFAULT '';
ALTER TABLE tenant_pages ADD COLUMN IF NOT EXISTS show_in_footer boolean NOT NULL DEFAULT true;
CREATE INDEX IF NOT EXISTS idx_tenant_pages_kind ON tenant_pages(tenant_id, kind, status, sort);
-- v8 two-step 2FA challenges
CREATE TABLE IF NOT EXISTS login_challenges (id text PRIMARY KEY, token_hash text UNIQUE NOT NULL, user_id text NOT NULL, expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
-- v9 SocPanel restructure: per-user custom service prices + last-seen tracking
CREATE TABLE IF NOT EXISTS user_service_prices (tenant_id text NOT NULL, user_id text NOT NULL, service_id text NOT NULL, rate_per_1000 numeric(18,6) NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(user_id, service_id));
CREATE INDEX IF NOT EXISTS idx_user_service_prices_tenant ON user_service_prices(tenant_id);
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_seen_at timestamptz;
-- v10 Library: uploaded-image names + persisted service icon choice
ALTER TABLE media_assets ADD COLUMN IF NOT EXISTS name text NOT NULL DEFAULT '';
ALTER TABLE services ADD COLUMN IF NOT EXISTS icon text NOT NULL DEFAULT 'star';
-- v11 premium / paid announcements / payment proof flags / ticket live-chat (additive)
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS premium_until timestamptz;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS announcement_expires_at timestamptz;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS announcement_id text;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS ip_blacklist_json text NOT NULL DEFAULT '[]';
ALTER TABLE payment_methods ADD COLUMN IF NOT EXISTS require_txn_id boolean NOT NULL DEFAULT false;
ALTER TABLE payment_methods ADD COLUMN IF NOT EXISTS require_proof boolean NOT NULL DEFAULT false;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS txn_id text NOT NULL DEFAULT '';
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS solved_at timestamptz;
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS last_message_at timestamptz;
CREATE TABLE IF NOT EXISTS announcements (id text PRIMARY KEY, tenant_id text NOT NULL, title text NOT NULL, body text NOT NULL DEFAULT '', kind text NOT NULL DEFAULT 'notification', expires_at timestamptz, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS announcement_dismissals (user_id text NOT NULL, announcement_id text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(user_id, announcement_id));
CREATE INDEX IF NOT EXISTS idx_announcements_tenant ON announcements(tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tickets_tenant_lastmsg ON tickets(tenant_id, last_message_at DESC);
UPDATE tickets SET last_message_at=updated_at WHERE last_message_at IS NULL;
-- v12 popup offers (additive): icon/kind/service offer/promo/only-customers
ALTER TABLE popups ADD COLUMN IF NOT EXISTS icon text NOT NULL DEFAULT '';
ALTER TABLE popups ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'standard';
ALTER TABLE popups ADD COLUMN IF NOT EXISTS service_ids text NOT NULL DEFAULT '';
ALTER TABLE popups ADD COLUMN IF NOT EXISTS discount_pct numeric(8,4) NOT NULL DEFAULT 0;
ALTER TABLE popups ADD COLUMN IF NOT EXISTS promo_code text NOT NULL DEFAULT '';
ALTER TABLE popups ADD COLUMN IF NOT EXISTS only_customers boolean NOT NULL DEFAULT false;
INSERT INTO plans(id,name,kind,price_usd,commission_pct,panel_limit,features) VALUES('free','Free','free',0,0,5,'5 panels, up to 1000 services, custom domain, own logo/favicon, all payment gateways + manual methods, fast support + live chat, Built on SmmBuild watermark, 0% commission') ON CONFLICT(id) DO UPDATE SET commission_pct=0, panel_limit=5, features=EXCLUDED.features;
INSERT INTO plans(id,name,kind,price_usd,commission_pct,panel_limit,features) VALUES('premium','Premium','monthly',0.99,0,9999,'Unlimited panels, unlimited services, custom domain, own logo/favicon, no watermark, IP/country blacklist, priority support + live chat, 0% commission') ON CONFLICT(id) DO UPDATE SET commission_pct=0, panel_limit=9999, features=EXCLUDED.features;
UPDATE plans SET commission_pct=0;
UPDATE tenants SET commission_pct_override=0 WHERE commission_pct_override IS NOT NULL;
-- v13 payment gateway SOC operations (additive): real API/webhook event log,
-- gateway transaction metadata, idempotency + verified-credit tracking.
CREATE TABLE IF NOT EXISTS gateway_events (
  id text PRIMARY KEY, tenant_id text NOT NULL, gateway text NOT NULL DEFAULT '',
  method_name text NOT NULL DEFAULT '', payment_id text,
  direction text NOT NULL DEFAULT 'inbound', event_type text NOT NULL DEFAULT '',
  endpoint text NOT NULL DEFAULT '', http_status int, status text NOT NULL DEFAULT 'received',
  detail text NOT NULL DEFAULT '', duration_ms int, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS idx_gateway_events_tenant ON gateway_events(tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_gateway_events_payment ON gateway_events(payment_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_gateway_events_status ON gateway_events(tenant_id, status, created_at DESC);
ALTER TABLE payments ADD COLUMN IF NOT EXISTS gateway_mode text NOT NULL DEFAULT '';
ALTER TABLE payments ADD COLUMN IF NOT EXISTS gateway_currency text NOT NULL DEFAULT '';
ALTER TABLE payments ADD COLUMN IF NOT EXISTS gateway_amount numeric(18,6);
ALTER TABLE payments ADD COLUMN IF NOT EXISTS idempotency_key text;
CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_idempotency ON payments(tenant_id, idempotency_key) WHERE idempotency_key IS NOT NULL;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS checkout_url text NOT NULL DEFAULT '';
ALTER TABLE payments ADD COLUMN IF NOT EXISTS verified_at timestamptz;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS failure_reason text NOT NULL DEFAULT '';
ALTER TABLE webhook_events ADD COLUMN IF NOT EXISTS signature_valid boolean;
ALTER TABLE webhook_events ADD COLUMN IF NOT EXISTS payment_id text;
CREATE INDEX IF NOT EXISTS idx_payments_gateway_status ON payments(tenant_id, gateway, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payments_external_unique ON payments(tenant_id, gateway, external_id) WHERE external_id IS NOT NULL AND external_id <> '';

-- v15 SocPanel-style payment options (additive only): description, extra fee
-- fixed amount, minimum total payment, daily limit, domain verification
-- file/meta per method; payments snapshot payable total + bonus percent so
-- later method edits never change an in-flight payment.
ALTER TABLE payment_methods ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '';
ALTER TABLE payment_methods ADD COLUMN IF NOT EXISTS fee_fixed numeric(18,6) NOT NULL DEFAULT 0;
ALTER TABLE payment_methods ADD COLUMN IF NOT EXISTS min_total_amount numeric(18,6) NOT NULL DEFAULT 0;
ALTER TABLE payment_methods ADD COLUMN IF NOT EXISTS daily_limit numeric(18,6) NOT NULL DEFAULT 0;
ALTER TABLE payment_methods ADD COLUMN IF NOT EXISTS verification_file_name text NOT NULL DEFAULT '';
ALTER TABLE payment_methods ADD COLUMN IF NOT EXISTS verification_file_content text NOT NULL DEFAULT '';
ALTER TABLE payment_methods ADD COLUMN IF NOT EXISTS verification_meta text NOT NULL DEFAULT '';
ALTER TABLE payments ADD COLUMN IF NOT EXISTS payable_amount numeric(18,6);
ALTER TABLE payments ADD COLUMN IF NOT EXISTS bonus_pct numeric(8,4);
-- v16 plan model (additive/idempotent): Free = 5 panels per email with
-- custom domain included, Premium = unlimited panels (9999). Existing
-- platform users are raised to at least 5 (owner keeps 99+).
ALTER TABLE users ALTER COLUMN panel_limit SET DEFAULT 5;
ALTER TABLE plans ALTER COLUMN panel_limit SET DEFAULT 5;
UPDATE users SET panel_limit=GREATEST(panel_limit,5) WHERE scope_key='platform' AND role<>'owner';
INSERT INTO plans(id,name,kind,price_usd,commission_pct,panel_limit,features) VALUES('free','Free','free',0,0,5,'5 panels, up to 1000 services, custom domain, own logo/favicon, all payment gateways + manual methods, fast support + live chat, Built on SmmBuild watermark, 0% commission') ON CONFLICT(id) DO UPDATE SET commission_pct=0, panel_limit=5, features=EXCLUDED.features;
INSERT INTO plans(id,name,kind,price_usd,commission_pct,panel_limit,features) VALUES('premium','Premium','monthly',0.99,0,9999,'Unlimited panels, unlimited services, custom domain, own logo/favicon, no watermark, IP/country blacklist, priority support + live chat, 0% commission') ON CONFLICT(id) DO UPDATE SET commission_pct=0, panel_limit=9999, features=EXCLUDED.features;
-- v17 Premium LIFETIME (additive/idempotent): one-time $0.99, never expires,
-- never renews. Existing premium panels (plan or legacy premium_until) are
-- converted to lifetime; premium_until is no longer enforced anywhere.
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS premium_lifetime boolean NOT NULL DEFAULT false;
UPDATE tenants SET premium_lifetime=true, plan_id='premium', premium_until=NULL
  WHERE plan_id='premium' OR premium_until IS NOT NULL;
INSERT INTO plans(id,name,kind,price_usd,commission_pct,panel_limit,features) VALUES('premium','Premium','lifetime',0.99,0,9999,'Unlimited panels, unlimited services, custom domain, own logo/favicon, no watermark, IP/country blacklist, priority support + live chat, 0% commission, lifetime — one-time payment, never renews') ON CONFLICT(id) DO UPDATE SET kind='lifetime', price_usd=0.99, commission_pct=0, panel_limit=9999, features=EXCLUDED.features;
-- v18 auto-delivery services (additive/idempotent): kind='auto' services
-- deliver instantly after payment. delivery_mode: inventory (one stock item
-- per line, claimed atomically), unlimited (same item text every order) or
-- webhook (POST to the admin URL, its response is delivered). Optional
-- webhook notify also fires for inventory/unlimited deliveries.
ALTER TABLE services ADD COLUMN IF NOT EXISTS delivery_mode text NOT NULL DEFAULT 'inventory';
ALTER TABLE services ADD COLUMN IF NOT EXISTS delivery_item text NOT NULL DEFAULT '';
ALTER TABLE services ADD COLUMN IF NOT EXISTS delivery_webhook_url text NOT NULL DEFAULT '';
ALTER TABLE services ADD COLUMN IF NOT EXISTS delivery_webhook_secret_enc text NOT NULL DEFAULT '';
ALTER TABLE services ADD COLUMN IF NOT EXISTS delivery_webhook_notify boolean NOT NULL DEFAULT false;
ALTER TABLE services ADD COLUMN IF NOT EXISTS show_stock boolean NOT NULL DEFAULT true;
CREATE TABLE IF NOT EXISTS service_inventory (
  id text PRIMARY KEY, tenant_id text NOT NULL, service_id text NOT NULL,
  item text NOT NULL, status text NOT NULL DEFAULT 'available',
  order_id text, delivered_to text, created_at timestamptz NOT NULL DEFAULT now(),
  delivered_at timestamptz, seq bigserial);
CREATE INDEX IF NOT EXISTS idx_inventory_stock ON service_inventory(service_id, status, created_at);
CREATE INDEX IF NOT EXISTS idx_inventory_tenant ON service_inventory(tenant_id, service_id, status);
CREATE TABLE IF NOT EXISTS order_deliveries (
  id text PRIMARY KEY, tenant_id text NOT NULL, order_id text NOT NULL,
  service_id text NOT NULL, user_id text NOT NULL, item text NOT NULL,
  source text NOT NULL DEFAULT 'inventory', inventory_id text, position int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS idx_deliveries_order ON order_deliveries(order_id, position, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_deliveries_inventory_once ON order_deliveries(inventory_id) WHERE inventory_id IS NOT NULL;
-- v19 social login + editable landing text (additive/idempotent).
-- Child-panel columns/tables stay (no drops); the feature is removed in code.
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS landing_text_json text NOT NULL DEFAULT '{}';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS oauth_google_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS oauth_google_client_id text NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS oauth_google_secret_enc text NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS oauth_discord_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS oauth_discord_client_id text NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS oauth_discord_secret_enc text NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS oauth_vk_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS oauth_vk_client_id text NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS oauth_vk_secret_enc text NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS oauth_telegram_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS oauth_telegram_bot_username text NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS oauth_telegram_bot_token_enc text NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS oauth_provider text NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS oauth_subject text NOT NULL DEFAULT '';
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_oauth ON users(scope_key, oauth_provider, oauth_subject) WHERE oauth_subject <> '';
CREATE TABLE IF NOT EXISTS oauth_states (
  id text PRIMARY KEY, state_hash text UNIQUE NOT NULL, tenant_id text NOT NULL,
  provider text NOT NULL, code_verifier text NOT NULL DEFAULT '',
  expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS idx_oauth_states_expiry ON oauth_states(expires_at);
-- Status discount system (SocPanel-style): admin statuses with icon, expenses
-- (total spent) from-to range and discount %; user status is automatic.
CREATE TABLE IF NOT EXISTS customer_statuses (
  id text PRIMARY KEY, tenant_id text NOT NULL, name text NOT NULL,
  icon_url text NOT NULL DEFAULT '', expenses_from numeric NOT NULL DEFAULT 0,
  expenses_to numeric, discount_pct numeric NOT NULL DEFAULT 0,
  sort int NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS idx_customer_statuses_tenant ON customer_statuses(tenant_id, expenses_from);
-- Affiliate system: separate affiliate balance + withdrawal requests.
ALTER TABLE users ADD COLUMN IF NOT EXISTS affiliate_balance numeric NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS affiliate_withdrawals (
  id text PRIMARY KEY, tenant_id text NOT NULL, user_id text NOT NULL,
  amount numeric NOT NULL, payout_system text NOT NULL DEFAULT 'Panel balance',
  details text NOT NULL DEFAULT '', status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(), decided_at timestamptz);
CREATE INDEX IF NOT EXISTS idx_affiliate_withdrawals_tenant ON affiliate_withdrawals(tenant_id, status, created_at);
-- Manager roles (Admin/Moderator/Agent/SEO): role column + one row per
-- accessible panel (selection syncs rows across the owner's panels).
ALTER TABLE tenant_managers ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'agent';
-- Extra pages: Page/Link type, visibility, SEO keywords.
ALTER TABLE tenant_pages ADD COLUMN IF NOT EXISTS page_type text NOT NULL DEFAULT 'page';
ALTER TABLE tenant_pages ADD COLUMN IF NOT EXISTS link_url text NOT NULL DEFAULT '';
ALTER TABLE tenant_pages ADD COLUMN IF NOT EXISTS visibility text NOT NULL DEFAULT 'footer';
ALTER TABLE tenant_pages ADD COLUMN IF NOT EXISTS meta_keywords text NOT NULL DEFAULT '';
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

CREATE TABLE IF NOT EXISTS pf_schema_meta (id int PRIMARY KEY, version int NOT NULL);
INSERT INTO pf_schema_meta(id,version) VALUES(1,19) ON CONFLICT(id) DO UPDATE SET version=19;
