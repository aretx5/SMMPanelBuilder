# PanelForge V2 — Progress, Audit & Honest Limits

Date: 26 December 2026. Repo `aretx5/SMMPanelBuilder`, live V1 at
https://smm-panel-builder.vercel.app (Neon connected). V2 in this folder is
**not pushed/deployed by the builder** — parent pushes + deploys after report.
Old single panel `aretx5/SmmPanel` untouched.

## 1. Audit result (before V2 checklist work)

V1 backend was strong (ledger money, tenant isolation, orders, provider
submit/sync, manual payments, drip-feed, themes/landing/subdomain logic) but
Anas rejected the design as not SocPanel-like, and the JSON checklist exposed
missing management depth: activation/trial wallet model, SocPanel nav,
statistics, top providers, managers, pop-ups manager, child panels, pages,
gateway payments, full promocode rules, order resend/change-provider/log,
service profit calculator/bulk/reorder, user discount/login-as/bulk, provider
priority/low alerts/logs, guest order, favourites, affiliate, 2FA, PWA,
Admin API, multi-order API v2, owner GMV/custom commission/top-ups/broadcast/
abuse. Four UI/API mismatches were also found and fixed (integrations social
field names, domain DNS response shape, announcement message, owner activate
flag). PROGRESS/README were stale V1 and are rewritten here.

## 2. Features added by section (V2)

### Design / landing / themes / loading
- Platform landing redesign: sticky nav, hero + pure-CSS dashboard mockup,
  honest live stats, speed/features/design/ecosystem, activation/commission
  pricing, themes showcase, how-it-works, use-cases (no fake testimonials),
  FAQ, CTA/footer. Flat colours, no AI gradients, lucide SVG icons.
- Tenant landing: 6 layouts, real prices/stats, FAQ, auth, guest order,
  child-panel CTA, popup, WhatsApp/socials/GA/Pixel, custom pages footer.
- 6 layout themes (sidebar/dark-sidebar/topbar/rail/compact/wide, density,
  typography, radius) light+dark, live desktop/mobile preview in wizard/admin.
- Branded boot loading, skeletons, empty/error states, BusyBtn spinners,
  mobile drawer + bottom nav, 44px targets.

### Subdomains
- Hostname-first resolution (`src/lib/host.ts` + proxy rewrite): subdomain →
  panel, `/admin` → tenant admin, custom domain → panel. `/panel/[slug]` only
  silent fallback. Address shown as subdomain everywhere.
- Verified locally: `Host: demo.localhost:3100` serves DemoBoost landing and
  `/admin` 200. True wildcard needs owner's domain (see Keys).

### Money model
- Free trial (default 10 orders, owner-configurable) → $10 activation top-up
  (owner-configurable) → 5% commission only on completed orders from platform
  wallet + ledger; custom per-tenant commission %; low-wallet warning; orders
  pause before customer charge when commission cannot be covered.
- My Panels: status/wallet/today/checklist deep-links/top-ups/billing.

### Tenant admin
SocPanel nav (Main/Setup/Grow/Money & API) with Dashboard, Users, Orders,
Services, Support, Statistics, Top Providers, General, Providers, Payment
Methods, Design, Managers, Language, Support & FAQ, Integrations,
Notifications, Promocodes, Pop-ups, Announcements, Child Panels, Pages,
Domain, My Wallet/Commission, Drip-feed, API Settings. Search/filter/sort/
pagination/CSV/bulk where listed in README. Order actions incl. resend,
change-provider, partial/cancel refund + reason, counts, refill, log timeline.
Service profit calculator/reorder/bulk/toggles/types. Provider priority/low
alerts/logs/price-rise warning. User discount/login-as/bulk. Gateway payment
methods with encrypted keys + webhook URL. Full promocode rules. Popup
targeting/schedule/stats. Child panel selling. Managers permissions enforced
server-side. Pages CRUD. Statistics reconciled + CSV. Integrations SMTP/
webhook/Telegram bot with real test sends. Notification matrix saved.

### Customer
Guest/fast order, favourites, affiliate, child panel buy/list, discount-aware
ordering, orders tabs/CSV, funds promo/gateway/verify, ticket category/
priority, Settings 2FA TOTP + notification prefs + language/currency, PWA
service worker + manifest, impersonation banner, custom page route.

### APIs
Panel `/api/v2` all actions incl. multi-status/cancel/refill up to 100 and
drip-feed. Tenant Admin API separate hashed key. Provider error log.

### Owner
GMV/commission dashboard + 90-day chart/CSV, tenant wallet/trial/custom
commission/login-as-tenant, top-up approve/reject, Top Providers manager,
plans/activation/trial/low settings, broadcast, abuse blocklist, audit/exports.

### Schema
Additive/idempotent only (74 ADD COLUMN IF NOT EXISTS + new tables:
order_events, provider_logs, favorites, popups, tenant_pages, tenant_managers,
top_providers, platform_topups, child_panel_purchases, blocked_identities,
promo_uses, guest_orders). Existing Neon data compatible; existing tenants
get trial allowance, not falsely activated. `schema.sql` regenerated
(36 tables incl. RLS section).

## 3. Keys still needed + exact paste place

- **True subdomains:** owner attaches domain + `*.domain` in Vercel Settings →
  Domains; DNS `A @ 76.76.21.21`, `CNAME * cname.vercel-dns.com` (or Vercel's
  records); set `NEXT_PUBLIC_BASE_DOMAIN=domain` in Vercel env, redeploy.
  Impossible on `*.vercel.app`; commercial wildcard may need paid Vercel plan.
- **Tenant custom domain:** Admin → Domain (records shown, verify).
  Optional platform env `VERCEL_TOKEN` + `VERCEL_PROJECT_ID` in Vercel.
- **Provider API:** Admin → Providers / Top Providers → Connect. Paste API URL
  + key there (encrypted).
- **Stripe:** Admin → Payment Methods → Stripe method: secret key + webhook
  secret. Webhook URL shown on save → paste in Stripe dashboard.
- **PayPal:** Admin → Payment Methods → PayPal: client ID/secret/webhook ID/mode.
  Webhook URL shown on save → paste in PayPal dashboard.
- **NOWPayments crypto:** Admin → Payment Methods → Crypto gateway: API key +
  IPN secret. IPN callback auto-set on invoice.
- **SMTP:** Admin → Integrations → SMTP host/port/user/password/from/secure.
- **Telegram bot:** Admin → Integrations: bot token + chat ID, then Test.
- **Webhook:** Admin → Integrations: URL + signing secret, then Test.
- **GA / Meta Pixel:** Admin → Integrations IDs (render only when set).
- **Cron:** `CRON_SECRET` in Vercel env; external scheduler POST
  `/api/cron/sync` with bearer secret every few minutes for minute-level
  drip-feed/provider sync (Vercel cron in repo is daily).
- **Neon rotation:** chat-shared Neon password must be rotated in Neon;
  new `DATABASE_URL` only in Vercel env, never chat.

## 4. Test proof (this build, local demo mode)

- `npm run typecheck` — pass.
- `npm run lint` — 0 errors, 14 warnings (intentional full-page reloads after
  auth/impersonation, unused-var style warnings).
- `npm test` — **69/69 pass**: isolation, parallel orders never negative,
  idempotency, refunds, payment exactly-once, commission, SSRF, subdomain
  parsing, themes, popup schedule/targeting, drip split/per-run charge,
  payment bonus, trial gate, activated wallet, low-wallet pause, discount,
  custom commission, refund reason, order events, fee+promo+referral,
  child panel buy/idempotent/catalogue, TOTP login gate, blocked domain,
  ledger/commission reconciliation.
- `npm run build` — pass (14 routes incl. `/panel/[slug]/page/[page]`).
- HTTP smoke vs production build — **84/84 pass**: public pages, stats, demo
  payload, signup/wizard, My Panels, top-up→owner approve→activation $10 once,
  admin payload, service, Stripe method save (no secret echo), popup+stats,
  page route, child settings, top provider, customer funds promo $60, favourite,
  order/mass/drip/ticket, complete→$0.10 commission, counts/partial, API v2
  balance/services/add/multi-status/multi-cancel/drip, Admin API + wrong key,
  child buy, guest order→approve→confirm, manager allowed/forbidden 403,
  login-as + stop, custom commission, broadcast, abuse block, Stripe webhook
  signature accept/reject, customer blocked from admin/owner.
- Subdomain Host-header check via curl: landing + admin 200 on
  `demo.localhost`. **Not screenshot-verified** (no browser tooling here);
  Anas's phone test is the visual verdict. No console-error claim.

## 5. What is NOT done / honest limits

- Gateway checkout/webhooks coded (Stripe signature smoke-tested with dummy
  secret) but **not live-tested with real Stripe/PayPal/NOWPayments keys**.
  NOWPayments signature uses top-level sorted JSON; verify with a real IPN.
- SMTP/Telegram/webhook test actions coded, not live-tested with real
  server/bot/endpoint. Notification matrix saved; full email/Telegram/webhook
  dispatch for every event is not wired (in-app is; bulk email uses SMTP).
- Child panels: copied catalogue + manual fulfilment; **no parent-provider
  auto-forwarding**. Provider **automatic fallback** not implemented (priority
  ordering + manual resend/change-provider instead).
- Language switcher/RTL works; full UI translation for all languages incomplete.
- PWA offline shell only; no Web Push. No file uploads, Google login, email
  verification, self-service password reset. Custom auth, not Better Auth.
- RLS policies present but not FORCE-enabled; server tenant scoping is primary.
- Plan monthly payment collection manual/owner-applied.
- Minute-level drip-feed depends on external cron frequency.
- Manager admin GET returns full payload; actions are permission-enforced
  server-side and UI sections should be treated as visible-but-guarded.
- Demo seed panel is activated with $25 platform balance for trying flows;
  production tenants follow trial→activation.

## V8 (26 Dec 2026 evening, Anas screenshots)
- Users: compact single-line rows + 3-dot action menu; adjust/discount popup; 10/page.
- No cut-off content: global wrap rules, API endpoint/key wrap, filter chips scroll, tables scroll inside card.
- Sidebar closed by default on PC and phone; hamburger toggles both.
- Session root cause: platform admin and per-panel customer logins now use separate
  cookies (pf_session vs pf_c_<slug>); customer login no longer overwrites admin
  session, refresh keeps both logged in. 7-day httpOnly cookie + 7-day server session.
- 2FA two-step: password first, separate code screen only when 2FA enabled
  (5-minute single-use login_challenges, schema v8).
- 12 pre-built themes (6 new), customizable accent, sidebar colours applied.
- Tests 113/113, build passes; lint 10 pre-existing errors unchanged.
