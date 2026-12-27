# PanelForge — auto-delivery + library compression (27 Dec 2026)

- New service kind "Auto delivery" (admin Services → Add service → Auto
  delivery tab), price per item, delivered instantly after payment and
  shown in the buyer's order detail with copy buttons. Three modes:
  Stock items (one item per line — accounts/codes; atomic FIFO claim with
  FOR UPDATE SKIP LOCKED inside the money transaction, so an item can
  never be sold twice; out-of-stock rejects before charge), Unlimited
  (same item text to every buyer), Webhook (POST order JSON to the admin
  URL with optional encrypted secret + HMAC header; {items:[...]} or
  plain-text response is delivered; failure = automatic full refund +
  owner notification). Optional webhook notify also fires after
  stock/unlimited deliveries.
- Stock count on admin service cards + customer availability ("X in
  stock" / "Out of stock", hideable per service); Stock popup manages
  remaining/delivered (10/page), add items, remove unsold, clear all.
  Delivered orders cannot be canceled/refunded; drip-feed blocked.
  Guest/fast order + reseller API support auto services (API returns
  delivery items + stock).
- Library uploads are silently compressed on the server to ~50 KB
  (sharp resize + WebP, quality stepped; small/SVG/GIF untouched,
  failure keeps original). No UI change for the uploader.
- Gateway Operations: outside "Event log" section removed entirely;
  logs only under the Logs button popup, top 10 newest.
- Schema v18 additive/idempotent (delivery columns, service_inventory,
  order_deliveries); app auto-migrates, schema.sql mirrors it — no manual
  SQL run needed. Tests 334/334.

# PanelForge — latest round (27 Dec 2026, black/white + lifetime + sidebar)

- Premium is now $0.99 LIFETIME everywhere (pricing, plans, wallet, landing,
  footer, admin): one-time, no expiry, no renewal, already-premium panels
  are never charged again, legacy premium_until converts to lifetime.
  Schema v17 (additive premium_lifetime flag, app auto-migrates; schema.sql
  updated — running it manually is optional, same additive statements).
- Landing payments: one-line auto-sliding marquee of official logos (no text
  chips). Payeer logo added; every gateway resolves to a real local logo on
  a clean white tile in light and dark. TEST account/panel verified locally:
  7 methods saved (manual/Stripe/PayPal/Payeer/Easypaisa/JazzCash/
  NOWPayments), public add-funds list + lifetime buy/no-recharge verified.
- Setup checklist deleted from admin dashboard and account panels (UI +
  API checklist query removed).
- Sidebar: category headings no longer cut in half (flex-shrink root cause),
  refined Lucide line icons (1.75 stroke) in subtle tinted chips, classic
  sidebar; no top chip slider; drawer fully covers with backdrop.

- Dark theme is now true black (#000 paper/sidebar, #111 surface, #1a1a1a
  surface2, #262626 borders, white/#a3a3a3 text) — navy/slate-blue removed
  from landing hero/bands, auth side, admin, customer panel, sidebar/drawer/
  bottom nav, footer, modals/popups and theme previews. Light theme is true
  white (#fff paper/surface, #f5f5f5 surface2, #0a0a0a ink). Blue/indigo stays
  only as accent (buttons/links/active/icon chips/brand logos).
- Sidebar glitch fixed: no horizontal chip slider/tabrow on top in any layout
  (topbar theme included); phone sidebar never renders as a squeezed
  letter-per-line column behind the drawer — drawer + backdrop fully cover,
  PC uses the classic sidebar via the hamburger in every layout.
- Tenant shell no longer forces a white sidebar / pale accent-soft in dark
  mode; it follows the global light/dark setting. 4 themes, prices and all
  plan rules unchanged. CSS/theme values only — no SQL/schema change.

# PanelForge — latest round (27 Dec 2026, design fixes)

- Compact footer (brand + short line + badges, 2-column links on phone).
- Exactly 4 themes: Harbour Classic (sidebar/classic), Ledger Rail (rail/minimal),
  Violet Topbar (topbar/centred), Rose Shop (shop/shop-grid) — distinct layout,
  typography, animation and SVG decor. Removed slugs (signal, brick, slate-shop,
  mono, emerald-pro, royal-blue, sunset, carbon-rail) alias to the nearest theme;
  no SQL/schema change. Auto-sliding carousel (swipe/arrows/dots) with proper mini
  landing-page previews on home, /themes, create-panel and Admin → Design.
- Free vs Premium = ONE phone-readable comparison table (pricing, home, Pakistan,
  dashboard billing); prices unchanged ($0.99/30d, banner $0.49, notification $0.19).
- Create-panel: slug suffix contained inside the field, short address text,
  theme carousel + compact landing-layout chips.
- Classic SocPanel-style sidebar/drawer: rounded 12px items, subtle tinted icons,
  rounded drawer, floating pill bottom nav. Topbar theme gets a horizontal nav strip.
- Tests 298/298, typecheck + build pass.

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

## V10 (26 Dec 2026 night, Anas phone screenshot + SocPanel comparison)

### Header root cause + fix
Screenshot (tenant admin Managers, dark, phone): hamburger alone, "View panel"
cut at right edge, "Search settings…" indented and running past the edge.
Root cause: AdminSearch lived inside `.header-actions` with
`flex:1 1 100%` (v5 mobile CSS) while v9 made the mobile topbar
`flex-wrap:nowrap` — menu + title + search + View panel + theme exceeded the
viewport and `overflow-x:clip` on body cut the right side instead of wrapping.
Fix (shared Shell): one compact row — hamburger, truncating title
(flex:1, min-width:0, ellipsis), icon actions; header buttons are icon-only
on phone (label returns ≥701px, aria-label kept, unread badge on Alerts);
search moved to its own full-width row below the header (`subHeader` prop),
same padding as header, only on settings-type tabs. Public/panel headers
audited: logo truncates, actions flex-none. Bottom-nav labels ellipsis.

### SocPanel comparison (public pages only, 26 Dec 2026)
Sources: socpanel.com, /smm-panel-script, /providers, /smm-panel-pakistan
(public marketing; secondary competitor pages only where noted). Own words,
no copied text/assets.

| Section / feature | SocPanel position + look | PanelForge before | Implemented now / where |
|---|---|---|---|
| Pricing model | Homepage pricing block: $10 first deposit activates, 5% completed orders, no monthly fee | No activation, 5% completed | Kept (better wedge); copy already matches code. Flag: Anas to confirm he does NOT want $10 activation |
| Customer login/signup | Each panel has own login/signup forms/pages; header Log in/Register | Inline form on landing only; header buttons scrolled to #join | **New separate pages** `/panel/[slug]/login` + `/signup`: panel header, Log in/Sign up tabs, centered card, 2FA second screen, redirect to panel; landing header buttons now go there |
| Direct providers | Flagship ranked public directory (50 providers, currency, categories) | Top Providers only inside admin | **New public `/providers`** ranked directory from owner-managed top_providers + how-connecting steps; nav link added; honest empty state until owner lists verified providers |
| Regional pages | Country pages (Pakistan): local payments, margin examples, 3 steps, local FAQ | None | **New `/smm-panel-pakistan`**: Easypaisa/JazzCash, 3 steps, profit table (example labelled), FAQ |
| Themes / preview | FAQ text only: colours/themes/text, HTML editor, 10 landing pages; no public gallery found | 12 themes, gallery with desktop/mobile + light/dark preview, admin Design preview | Ahead publicly; **added theme backup export/import** (JSON) in Admin → Design |
| Landing layouts | 10 landing pages claimed | 6 landing layouts | Still fewer; flag |
| Payments | 200+ systems headline | Stripe/PayPal/NOWPayments + manual Easypaisa/JazzCash/bank/crypto, per-method fee/bonus/countries | Count not matchable; compete on named local methods. Flag |
| Languages | 20+ localisations headline | 33 listed, translation incomplete | Count ahead, depth behind; flag |
| Orders | Drip-feed tile; mass/subscriptions secondary; provider switching card | Drip, mass, subscriptions, resend/change-provider, log | Parity |
| Per-user pricing | Fixed special prices + % discounts marketed | % discount per user | Fixed per-user-per-service price missing — needs schema + money-path change, flagged, not done |
| Child panels | Script-page card; price not public | Sell child panels, copied catalogue + markup | Parity; auto-forwarding to parent provider still missing (flag) |
| API | User API + Admin API (FAQ) | API v2 + Admin API + webhooks named | Parity/ahead on specificity |
| Promo/pop-ups | Homepage tiles | Promocodes full rules, pop-ups manager | Parity |
| Tickets/stats/logs | Script-page card | Tickets, statistics, order/provider logs | Parity |
| SEO/pages/blog | SEO settings, HTML page editor; no blog found | SEO fields, pages, blog | Ahead |
| Domains | Own domain anytime, free subdomain (secondary) | Panel link today, custom domain flow, subdomain needs platform domain | Behind on free subdomain until owner domain attached |
| Security | 2FA not found publicly | 2FA two-step, 7-day sessions | Ahead (claim as "not marketed publicly") |
| Referral | Not found publicly | Affiliate/referral | Ahead |
| Managers/staff | Not found publicly | Managers with permissions | Ahead |
| PWA/app | Mobile-optimised claim; no PWA found | PWA shell | Ahead |
| Support/docs | 24/7 + Telegram, gated; no public help centre found | Public docs/FAQ/blog | Ahead on public docs |
| Scale proof | 307k panels / 359M orders claimed | Honest live stats | Cannot match numbers; do not fake |
| Admin/customer sections | Admin not public; described sections users/orders/stats/tickets/providers | Grouped admin (Overview/Sales/Catalogue/Money/Support/Settings), customer menu New order→Settings, bottom bar | Kept; compact rows, 3-dot actions, popups, 10/page |

### Still missing / flagged
- $10 activation: NOT implemented (money logic; Anas decision).
- Per-user fixed special prices; child-panel auto-forwarding; provider
  auto-fallback (deliberately manual: auto-resend risks double orders).
- 200+ gateways, 10 landing layouts, free subdomain, scale proof.
- Real-phone visual check is Anas's; no live browser here.

## v11 — provider fetch fix, loading, speed, payment defaults (26 Dec 2026)
- Provider root cause: slow provider (>15s) + raw fetch/abort errors shown as
  "failed to fetch"; service import did 3 DB queries per service (thousands of
  services over Neon timed out). Fix: server-side form-encoded calls, 30s
  timeout, one retry for balance/services/status, URL normalization (bare
  domain -> /api/v2), human error messages, bulk import (chunked multi-row
  insert/update; 600-service mock import in tests), bulk currency upsert,
  one-query system pages, trimmed admin payload, parallel admin tail queries.
- Loading: provider Test/Import/Save buttons show "Testing connection…" /
  "Importing services…" with progress note, buttons disabled while busy;
  BusyBtn shows its label; client api() maps network failure to a human
  message instead of "Failed to fetch".
- Payment methods: NO default/seeded methods on new panels (tenant adds
  manually; existing tenants untouched; demo panel has clearly-labelled demo
  samples). Logo picker with proper preset brand badges (Visa, Mastercard,
  PayPal, Stripe, bank, BTC, USDT, Wise, Skrill, Payeer, Binance, Cash App…)
  + custom upload; customer Add funds shows logo method cards + empty state.
- No JazzCash/Easypaisa focus/labels/defaults anywhere in src (global site);
  tenant may still add any method manually. Currency default USD everywhere
  (create-panel form was PKR, demo customer was PKR — both now USD).
- Tests 121/121 (mock SMM API: retry, human invalid-key/timeout errors,
  bulk import + re-import no duplicates, no-default-methods, USD default).

## v9 backend: SocPanel restructure (2026-12-26)

Backend only (core/schema/route/tests); frontend in parallel.

- ServiceSettings extended (snake_case aliases accepted): `cancelFailedAuto:false`,
  `avgTimeEnabled:true`, `fastOrderEnabled:true`, `discountEnabled:false`,
  `discountTiers:[{spent,pct}]` (max 10, spent>=0, pct clamped 0-90, deduped by
  spent keeping max pct, sorted asc), `affiliateEnabled:true`, `top10Enabled:false`,
  `displayCurrencies` default `["USD","PKR","CAD","EUR","BDT","INR"]` (3-letter
  uppercase, max 20, USD always first). Package defaults now
  `[100,500,1000,2500,5000]`, `defaultQuantity:100`.
- Schema v9 (pf_schema_meta 8->9, idempotent in schema.ts + schema.sql):
  `user_service_prices(tenant_id,user_id,service_id,rate_per_1000,created_at,
  updated_at, PK(user_id,service_id))` + tenant index; `users.last_seen_at`
  (touched on login and throttled 5-min on session use).
- Pricing: `placeOrder` (hence drip runs too) uses exported pure helpers
  `discountTierPct(settings, spent)`, `effectiveDiscountPct(...)`,
  `effectiveRate({listRate,customRate,kind,quantity,userDiscountPct,settings,spent})`.
  Per-user custom price replaces list rate (fixed price for kind=custom).
  Discount = max(user discount_pct, tier pct) capped 90; tier only when
  discountEnabled, base = SUM(charge) of buyer's orders on the tenant.
  Order-created event notes custom price/discount source.
- Admin actions (permission `users` via existing a.customer-* mapping):
  `a.customer-custom-price {customerId,serviceId,rate}` (empty/0 deletes,
  returns `{ok,customPrices}` for that customer),
  `a.customer-profile-update {customerId,name,email}` (email unique per scope,
  returns `{ok,customer}`), `a.customer-chat {customerId,message?}` (creates
  ticket, subject = message or "Chat with admin", returns `{ok,ticketId}`).
- Admin data adds `customPrices` (all tenant rows), `topUsers`
  (`{id,name,spent,orders}`, spent excludes canceled), `users` alias of
  `customers`; customer rows include `spent`, `last_seen_at`, `last_seen`.
  Customer data adds `myCustomPrices` (+`customPrices` alias), `topUsers`
  (only when top10Enabled, else []), `myDiscountPct`, `discountEnabled`,
  `discountTiers`, `discountInfo{enabled,myDiscountPct,userDiscountPct,tierPct,tiers,spent}`.
- Cancel-failed-auto: provider "Canceled" already auto-refunded in full
  (unchanged, exactly-once via refundOrder guards). Provider "Failed"/"Error"
  now maps to `failed`: auto full refund only when `cancelFailedAuto` is on,
  otherwise order -> needs_review with note + event. Not live-provider tested.
- Tests 137/137 (16 new v9 checks). Typecheck clean for backend files;
  one in-progress frontend error in src/components/admin.tsx at time of writing.

## v14: modern pill customer panel + currency everywhere (2026-12-26)

- Customer Settings redesigned (screenshot pattern): Settings / Balance
  history tabs; label-above fully-rounded pill fields with icon inside —
  Login copy icon, Old password + Change password eye show/hide, Revoke
  old sessions checkbox, big rounded outline Change password button;
  Email settings (email pill + copy, outline Save, blue primary Confirm
  email); profile Save outline. Pill fields also on auth password, search
  (panel + admin), 2FA password. Balance history tab = balance card +
  ledger history.
- Backend: `c.change-password` verifies old password, `revokeSessions`
  deletes every other session (current panel cookie kept, count returned,
  audit-logged). `c.profile` email change: validated, unique per panel
  scope, requires current password. No customer email-confirmation mailer
  exists — Confirm email button states this honestly instead of faking a
  verification state; saved email becomes the login immediately.
- Balance-pill `+` (customer header, admin header + Control/Users head
  pills) opens a bottom sheet: Redeem code / Add funds. Customer redeem
  is wired to `c.coupon`, Add funds goes to the Add funds tab. Admin Add
  funds goes to platform-wallet top-up; admin Redeem routes to Promo
  codes management (no platform-coupon backend exists — no fake credit).
- Currency display follows the selected currency everywhere: new
  `DisplayCurrencyProvider` (customer user currency, else tenant; admin
  + public panel tenant currency) makes every `money()` render converted
  at the live `/api/rates` rate (PKR 2,800.00 / ₹840.00), $ only for USD.
  Covers header pill, dashboard, orders, service rates, add funds, admin
  users/profile/statistics/orders/services/coupons/payments/wallet.
  Pure helper `formatDisplayMoney`/`currencySymbol`/`displayToUsd` in
  lib/money; missing rate falls back to honest USD, never a wrong number.
  `MoneyInput` pill inputs show/type the display currency with the symbol
  inside while parent state stays USD (add funds, top-up, adjust/starting
  balance, service rate/cost, custom price, coupons, min/max deposit,
  thresholds, discount tiers, child-panel price). Provider balances show
  in the provider's own currency, unconverted. Customer-facing backend
  messages (coupon credit, min/max deposit) use the customer's currency.
  Converted amounts carry a "converted from USD wallet at live rate" note
  on dashboard/settings/add-funds. Platform-owner/marketing amounts stay
  USD (true platform pricing).
- Marketing hero: black, bold centred headline, gradient pill CTA, big
  stat numbers from real constants only (12 themes / 61 currencies / 40
  languages / 6 landing layouts — computed from lib/themes, no fake
  counts; stale 47/33 chip fixed the same way). Demo mock below hero.
- Tests 148/148 (11 new: formatter PKR/INR/USD/fallback/precision,
  symbol+round-trip, email-change password gate + save, wrong old
  password, revoke-other-sessions keeps current, relogin new email+pw).
  Typecheck + build clean. Lint: pre-existing errors remain elsewhere;
  no new lint errors from this round. Not pushed/deployed.

## v15: icon grid fix + Library + extra-text cleanup (2026-12-26)

- Icon picker root cause: `label.field>span{display:block}` beat
  `.soc-icon-pick{display:flex}` (specificity), so buttons stacked in one
  column. Fixed to `>span:first-child`; picker is now a responsive grid
  (auto-fill minmax(46px,1fr), ~6-8 cols on phone). Payment-logo picker
  had the same span bug — fixed.
- Extra clutter removed from admin/dashboard: Wallet cards "Panel price:
  Free", "Status: Live — free to sell", "Commission 5%"; dashboard panel
  card Plan/Theme/Landing/"Live — free to sell"/status chip; admin
  subtitle "Free · Platform wallet"; setup checklist live item + wallet/
  commission footer; owner tenant summary Plan/Live/Commission. Pricing
  page/terms/billing explanation unchanged.
- Custom icons: service form upload tile (kind=icon) with preview/remove;
  category icon upload per category. `services.icon` now persisted
  (schema v10) alongside existing `icon_url`; customer panel already
  renders icon_url via SocialBadge.
- Library: new tenant-admin section (sidebar Settings group + Control
  Panel row, tab=library). All uploads (logo, dark logo, favicon, share
  image, payment logo, blog cover, icons, direct upload) register in
  `media_assets` with file name + kind (schema v10 `media_assets.name`).
  Grid gallery: preview, name, kind, date, Copy URL, upload, search,
  24/page, delete with confirm; in-use images (logo/favicon/OG/dark-logo
  settings, service/category icons, payment logos, page covers) warn
  first and need explicit force. Bucket object deleted via storageDelete.
- Tests 156/156 (6 new). Typecheck clean.

## v14 — Extra gateways, real logos, services cards (26 Dec 2026)
- Add Payment Method is two-step: search + gateway list only (real brand
  logos, white tile, badge fallback); clicking a row opens only that
  gateway's setup form (back button; edit opens form directly). No form
  below the list. Manual/custom keep custom logo upload + details editing.
- 13 new real gateways (official docs): Binance Pay, MoonPay (on-ramp,
  wallet delivery), CoinGate, Cashfree (JS SDK checkout), Flutterwave,
  Paystack, Mercado Pago, PhonePe PG v2 OAuth, Paytm, UPI Gateway
  (status re-query, no signed webhook), Skrill, Perfect Money, Payeer.
  Coinbase Commerce NOT added — retired 31 Mar 2026.
- Signed webhook/callback verification and/or server-side status re-query
  before credit; idempotent exactly-once credit; fxRate required for
  non-USD currencies (never guessed). Schema v14 additive, no new tables.
- Services admin: responsive cards (no squeezed table on phone), select-all
  page, bulk delete services; category select + bulk delete, delete
  category with/without its services — all behind confirm popups.
- Tests 232/232, build pass.

## Webhook/callback GET status pages + payment UX (2026-12-26)
- Root cause of reported `GET /api/webhooks/jazzcash?panel=akbm&method=JazzCash`
  -> `{"error":"Not found."}`: the GET handler routed `gateway/callback/*`
  only; `webhooks/*` existed in POST only, so every webhook URL opened in a
  browser fell through to the generic 404. Panel akbm also has no JazzCash
  method saved yet (only Razorpay active), which the old error never said.
- GET on every webhook/callback URL (all 28 gateways + manual/custom) now
  returns a friendly HTML status page: gateway, panel, method, exact URL,
  "endpoint active — waiting for POST from gateway", setup state (method not
  saved / disabled / keys missing / panel not found / unknown gateway 404
  HTML / manual needs no webhook) and next steps. Plain GET never credits.
- Gateway slug + method name resolution is case-insensitive and
  gateway-bound (JazzCash/jazz-cash/Binance -> jazzcash/binance_pay;
  method=JazzCash matches a saved JazzCash method). Admin URLs (setup form,
  after-save box, saved list) show BOTH webhook and callback URLs with copy
  + "Open to test", status explanation and inline Test-connection feedback.
- Real GET returns still process: Razorpay + Cryptomus (callback_method
  "get") signed GET, bKash execute, and Flutterwave/Paystack/Cashfree/
  Midtrans/UPI returns are re-queried with owner credentials before credit
  (new __verify handlers; Verify-payment uses them too). Signed form fields
  arriving by GET (JazzCash/PayFast/Easypaisa/Paytm/Skrill/PerfectMoney/
  Payeer) verify exactly like POST. POST signature/idempotency unchanged;
  unknown/manual webhook POSTs get clear errors, no credit.
- Custom/manual: customer panel no longer treats `custom` as instant;
  transaction ID + proof always offered (required only if owner enabled),
  step-by-step manual instructions, proof images stored whole (were
  truncated at 4000 chars), guest order accepts custom methods, admin
  preview shows customer steps + require flags, approve/reject confirms
  explain credit-exactly-once / no-credit.
- Loading: page/list loading is skeleton only (app + panel loading, panel
  boot, Loading component, providers list); centered circle-dots +
  "Processing Request" only for busy actions (BusyBtn forces that label).
- No schema change. Tests 264/264 (17 new).
- Owner env seeding fix: `ensureOwnerFromEnv` runs on every boot (was:
  only when the users table was empty, so an existing production DB never
  applied OWNER_EMAIL/OWNER_PASSWORD). Existing platform user with that
  email is promoted to role=owner and password reset to the env value
  (hashed, never logged); new email creates the owner; panel customers
  with the same email are untouched; idempotent. Rotating the owner
  password = update OWNER_PASSWORD in Vercel env + redeploy.
- Webhook status page now names missing credential keys (e.g. Razorpay
  webhookSecret) instead of a generic "keys saved".

## v15 — SocPanel-style payment method form + options (26 Dec 2026)
- Add/Edit payment method is now SocPanel-style: back arrow + "Add payment
  method" title, gateway logo centered in a circle, gateway name centered,
  Name, Payment system icon dropdown (No icon / gateway icon / custom upload
  / presets), Connection ("Take this info from payment system cabinet") with
  the exact credential fields (encrypted, blank keeps saved), Verification
  method ("Only if required": verification file + meta tag, both functional —
  file served at panel domain root via proxy rewrite + /api/verification-file,
  meta injected into panel page head), Webhooks ("Add this to payment system
  cabinet") with single-line URL pills (copy icon inside right end, toast on
  copy — fixes word-per-line wrapping), Options toggles closed by default.
- Options are functional and enforced server-side: Description (shown in
  Add funds), Payment bonus % (credits extra), Extra Fee % + fixed (added to
  payable; checkout charges payable, entered amount credits in full),
  Minimum total payment (payable incl. fee), Payment limits (min/max per
  payment + daily limit per customer). Payments snapshot payable_amount +
  bonus_pct at creation; legacy pending payments keep old fee-deducted
  behaviour. Customer Add funds shows description, limits and a live
  pay/credit quote. Manual/custom use the same form style.
- Uploaded real logos (optimized, local public/gateways/*.png + .svg
  wrappers): bKash (pink origami bird), Flutterwave (colourful rings),
  Cashfree (blue arrows), Stripe (purple S), PayPal, Easypaisa (green e),
  JazzCash. Other gateways keep their existing official logos.
- Webhook POST naming an unknown order returns {"error":"invalid order id"}
  (400, no credit); bad signatures keep clear JSON errors; GET status pages
  unchanged. Schema v15 additive only (description, fee_fixed,
  min_total_amount, daily_limit, verification_* on payment_methods;
  payable_amount, bonus_pct on payments). Tests 284/284, build pass.

## Payment setup cleanup (27 December 2026)
- Docs links verified live; fixed bKash, MoonPay, Cashfree, Flutterwave,
  Skrill, Square, Paystack, Payeer. Perfect Money docs link removed (official
  page unverifiable from here). Easypaisa/JazzCash link to official business
  pages. PayFast/SSLCommerz/Easypaisa/JazzCash bot-block curl (403/timeout)
  though the official pages exist.
- One primary Webhook URL per gateway in admin; Callback/return URL shown
  only for Easypaisa, JazzCash, Payeer (portal registration). Both endpoints
  still work for every gateway; JSON POST to callback returns JSON.
- Require proof / transaction ID / allowed countries: manual/custom only
  (UI + server-forced). Allowed countries now enforced in add-funds.
- Live only: Sandbox/Live selector removed, saves force live; old saved
  sandbox config still honoured until re-save.
- Short plain setup instructions; long status paragraphs removed.
- Verification file served at /panel/<slug>/<file>.txt (proxy) and domain
  root; meta tag rendered in panel page head. Short instructions.
- All gateway/preset logos local in public/gateways (transparent, soft
  rounded tile, immutable cache headers + service-worker cache). Preset
  picker shows the real icon next to each option; custom upload saves to
  tenant Library. Payeer has no local logo file (coloured badge fallback).
- Webhook fixes: MoonPay URL-encoded base64 signature, Cashfree
  case-sensitive signature compare, Flutterwave timing-safe verif-hash +
  verify-by-reference, Mercado Pago verify by external_reference, Binance
  amount check on re-query, UPI txn_date in Asia/Kolkata, Payeer
  "<shopId>|success" acknowledgement.
- Schema unchanged (no SQL run needed). Tests 296/296, typecheck + build OK.
- Honest limits: real merchant keys + a small real payment are still needed
  to prove each gateway live. Easypaisa has no signed callback, so hosted
  payments stay pending admin approval.

## Payment form fixes + OxaPay/BTCPay (27 December 2026)
- Category ⋯ menu flips above the row near the bottom, scrollable, fully visible.
- Webhook URL pill: start visible, tap copies, no sideways slide.
- NOWPayments logo: white wordmark on white tile fixed to dark text.
- Verification file: direct upload from device (name+content read from file),
  no filename/content text fields.
- Payment icon picker: default gateway logo only, change via device upload;
  other gateway logos no longer listed.
- Gateway connectivity card: test result wraps to its own row (vertical
  letter glitch fixed).
- After saving a payment method, a popup shows the Webhook URL (and callback
  where required) with copy + open-to-test, instead of only a message.
- New crypto gateways (official docs): OxaPay (Merchant API Key, invoice API,
  HMAC-SHA512 webhook) and BTCPay Server (instance URL/store/API key/webhook
  secret, Greenfield invoices, BTCPay-Sig verify + settled re-query).
  Heleket NOT added: UK sanctions designation (Oct 2026) linked to Cryptomus.
  Catalogue now 32 methods. Schema unchanged, no SQL run needed.

## 2026-12-27 round: fx auto + Paytm clean error + logs popup + custom icon upload
- fxRate is now an optional override only: checkout auto-fetches live rate (open.er-api.com, cached currency_rates) when blank; no fx error blocks checkout.
- Paytm System Error hardening: trim MID/key, 16-char key check, alphanumeric custId, websiteName default; customer sees clean message, raw resultCode/resultMsg in gateway log.
- Logs button (Gateway Operations header + per connectivity card) opens popup with top 10 newest logs only.
- Custom icon click fixed: iconCustom state keeps upload field open; ImageUpload uses explicit button + file input ref.

## 2026-12-27 round 2: auto-delivery live + SocPanel feature round (schema v19)
- Auto-delivery services (inventory/unlimited/webhook), atomic claim, stock
  popup, delivered items in orders; library images auto-compress ~50KB silent.
  Event log section removed (Logs popup top 10 only). Commit 908a99d live.
- Child panel option removed entirely (admin/user/routes/marketing; DB kept).
- Social login: Google/Discord/VK OAuth + Telegram Login Widget, per-panel
  credentials encrypted in Integrations (top group, clean connect rows, real
  logos, copyable callback URL, simple steps), functional customer login.
- Landing: AI/eyebrow tag removed all themes, landing text editable
  (Design -> Landing page), dedicated Join section + separate login/signup pages.
- Customer panel distinct clean classic style; SocPanel clean fields/buttons site-wide.
- Affiliate ON by default (admin can disable -> hidden): referral %, affiliate
  balance, withdrawing toggle, min amount, payout systems, promo materials,
  user withdraw requests, admin approve/reject.
- Top-10: sort by payments/spent/orders, prizes toggle + 1st-5th prize money.
- Status discount: name/icon upload/expenses from-to/discount %, auto by spent.
- Services settings: all toggles + Package 1-5/default/price-per/popular applied.
- Managers: Admin/Moderator/Agent/SEO roles with SVG art, accessible panels
  selection, per-role permissions enforced server-side.
- Promo code form clean SocPanel style (type cards, generate, limits, summary).
- Extra pages: Page/Link type, visibility (footer/sidebar/customers/hidden),
  SEO fields incl. keywords, content editor toolbar + markdown-lite rendering.
- Meta SEO Blog: indexing checks + warnings list + one-tap Optimize buttons.
- Schema v19 additive/idempotent, app auto-migrates; schema.sql mirror updated.

## 2026-12-27 round 3: premium SaaS sidebar redesign (no SQL)
- Desktop sidebar, phone drawer and landing drawer share one system: 24px
  Lucide icons in 44px rounded-square soft-tint containers (muted accent
  palette, dark-mode tint lifted for true black), 58px items, section
  headings, soft active wash + indicator bar, brand row with logo + close,
  nav scrolls independently with brand/logout pinned. Sidebar 292px PC,
  drawer min(320px,88vw) phone. All nav items/routes/functionality kept.
  Tests 346/346, build pass.

## 2026-12-27 round 4: premium UI polish + licensed theme art (no SQL)
- Sidebar premium system (round 3) plus overall polish: type hierarchy,
  flat solid surfaces (gradient washes removed), hairline cards, focus
  states, tables/modals/sheets, theme preview framing, customer landing.
- Watermarked IconScout illustration removed everywhere (it carried an
  IconScout credit bar + wrong aspect). Theme previews now use original
  dashboard art with real Instagram/TikTok/YouTube brand badges; service
  rows show real brand logos instead of IG/TT/YT text tags. NOWPayments
  logo viewBox fixed for correct scaling. Colours/branding/features and
  backend unchanged. Tests 346/346, build pass.

## 2026-12-27 round 5: sidebar normal scale (screenshot feedback, no SQL)
- Sidebar/drawer de-zoomed: 40px icon containers, 22px icons (stroke 2),
  52px rows, drawer min(300px,86vw), PC sidebar 272px. Icon container
  tint darker/stronger only — sidebar background stays true white (light)
  / true black (dark). Section headings flex:none with full line-height,
  never clipped. Duplicate nav icons replaced with matched Lucide icons
  (Statistics chart, Orders checklist, Transactions receipt, Payment
  methods wallet-cards, Profile circle-user, Pop-ups app-window, Control
  gauge, Affiliate hand-coins, Blog newspaper). Tests 346/346.
