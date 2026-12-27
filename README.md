# PanelForge — SMM Panel Builder Platform

Multi-tenant SaaS: anyone creates their own branded SMM panel without coding.
Three levels: **platform owner** (runs PanelForge) → **tenant** (owns a panel) →
**customer** (registers on a panel, adds funds, orders).

Live: https://smm-panel-builder.vercel.app · Repo: `aretx5/SMMPanelBuilder`
The old single SMM panel (`aretx5/SmmPanel`) is a separate project, untouched.

## Money model

- **Free forever, no commission, no trial, no activation fee.** One email =
  **5 panels** on Free, up to 1,000 services per panel, **custom domain
  included**, own logo/favicon, all payment gateways + manual methods, fast
  support + live chat, "Built on SmmBuild" watermark.
- **Premium $0.99/30 days** (platform wallet): **unlimited panels**,
  unlimited services, custom domain, no watermark, IP/country blacklist,
  priority support + live chat. Add-ons: banner $0.49, notification $0.19.
- Platform owner logs in at `/owner-login` (not linked publicly); panel
  owners use `/login`. Landing page has a functional custom-domain check
  (`/api/domain-check`) that guides into panel creation / Admin → Domain.
- Customer wallet USD `numeric(18,6)`, append-only ledger, server pricing,
  idempotency, exactly-once refunds/credits, never negative. Converted
  display amounts always show exactly 2 decimals.
- Provider timeout on `add` → `needs_review`, never auto-resent.

## Platform website

Home (hero + pure-CSS dashboard mockup, honest live counts, speed/features/
design/ecosystem, activation+commission pricing, themes showcase, how-it-works,
use-cases, FAQ), Features, Themes (desktop/mobile + light/dark previews),
Pricing, FAQ, Docs/API, Contact, legal pages. Branded loading/skeletons,
button loading states everywhere.

## Themes & tenant landing

Four layout themes only — Harbour Classic (sidebar), Ledger Rail (icon rail),
Violet Topbar (top bar), Rose Shop (shop storefront) — each with its own landing
layout, typography, radius, animation style and SVG decoration (light+dark).
Panels saved with a removed theme slug map to the nearest of the four. Six
landing layouts remain selectable (classic, centred, shop, bold, minimal,
price-first split). Auto-sliding carousel with mini landing-page previews on the
home/themes pages, in the wizard and in Admin → Design. Free vs Premium is one
phone-readable comparison table (pricing, home, billing).
Landing: real services/prices, stats, why-us, payment methods, FAQ, login/signup,
optional fast/guest order + child-panel offer, announcement, targeted pop-up,
WhatsApp float, socials, GA/Pixel when saved, custom pages in footer.

## Subdomain-first hosting

Hostname resolution: `<slug>.<base-domain>` → panel, `.../admin` → tenant admin,
verified custom domain → panel. `/panel/[slug]` only silent fallback for hosts
without wildcard DNS (current `*.vercel.app`). Wizard/admin/My Panels show the
subdomain address prominently.

True subdomains need the owner's own domain (impossible on `*.vercel.app`):
1. Vercel → Settings → Domains: add `yourdomain.com` + `*.yourdomain.com`.
2. DNS `A @ 76.76.21.21`, `CNAME * cname.vercel-dns.com` (or records Vercel shows).
3. `NEXT_PUBLIC_BASE_DOMAIN=yourdomain.com` in Vercel env + redeploy. Zero code change.
4. Commercial wildcard/custom domains may need a paid Vercel plan.

Tenant custom domain (Free + Premium): Admin → Domain, exact CNAME/TXT records, live verification.
Optional `VERCEL_TOKEN` + `VERCEL_PROJECT_ID` auto-attaches domains to Vercel.

## My Panels

Status, address, wallet, activation/trial, low warning, today's orders/revenue,
setup checklist deep-links, top-up history, plan & billing.

## Tenant admin (SocPanel-style nav)

Main: Dashboard, Users, Orders, Services, Support, Statistics, Top Providers.
Setup: General, Providers, Payment Methods, Design, Managers, Language,
Support & FAQ, Integrations, Notifications.
Grow: Promocodes, Pop-ups, Announcements, Child Panels, Pages, Domain.
Money & API: My Wallet / Commission, Drip-feed, API Settings.

- Orders: status tabs, search/sort/pagination/CSV, profit/cost/commission,
  complete/in-progress/sync/resend/change-provider+resend/cancel+refund/
  partial+refund/refund reason/start-remains/refill/order-log timeline.
- Services: profit calculator, types, refill/cancel/drip toggles, category
  reorder, bulk enable/disable/markup/move, CSV, custom services.
- Providers: test+live balance, import/sync markup + price-rise warning,
  priority, low-balance alerts, API error log, Top Providers connect pre-fill.
- Users: tabs/CSV/add user/funds with reason/discount %/ban/reset/login-as
  (audit+banner)/bulk ban/message/email/export.
- Payments: transactions approve/reject/CSV; manual Easypaisa/JazzCash/bank/
  crypto or Stripe/PayPal/NOWPayments gateway, fee/bonus/min/max/countries,
  encrypted keys, verified webhook exactly-once credit.
- Promocodes: balance/deposit-bonus, percent/amount, min, expiry, max total/
  per-user, first-deposit-only. Pop-ups: target/schedule/stats.
- Child Panels: sell sub-panels (price/commission/markup), customer buy flow,
  copied catalogue; child fulfilment manual unless child connects a provider.
- Managers: invite + server-enforced per-area permissions + audit.
- Pages CRUD, Statistics range/cards/chart/CSV, Integrations (WhatsApp/Telegram/
  socials/GA/Pixel/SMTP/webhook/bot + test buttons), Notifications matrix,
  Support categories/priorities/canned replies, Language RTL + currencies.

## Customer panel

Dashboard (guest confirm, favourites), New/Mass/Drip-feed orders, Orders tabs/CSV,
Services favourites/flags, Add funds (manual/gateway/promo/verify), History CSV,
Affiliate, Child Panel, API, Support, Settings (profile/currency/language/
password/API key/2FA/notification prefs). PWA manifest + service worker
(static cache, network-first, API never cached, offline fallback).

## APIs

- Reseller `POST /api/v2`: services/balance/add (+drip runs/interval)/status/
  refill/cancel, multi `orders=` up to 100, flags, idempotency.
- Tenant Admin API `POST /api/admin-api?panel=slug` + `x-admin-api-key`:
  stats/wallet/orders/users/services/order-complete/order-cancel.
- Provider calls logged without keys.

## Owner panel

GMV/commission dashboard + chart/CSV, tenants (wallet/trial/custom commission/
login-as/suspend/plan/balance/limit), top-up approvals, Top Providers manager,
plans & activation settings, broadcast, abuse blocklist, audit + exports.

## Stack & security

Next.js App Router, TypeScript strict, Tailwind, lucide, Neon PostgreSQL
(pooled + Pool transactions), Drizzle mirror, PGlite demo mode without
`DATABASE_URL`. Additive idempotent schema auto-created; `schema.sql` mirrors it.
Hashed passwords, httpOnly sessions, AES-256-GCM secrets, tenant scoping
(same email per panel), SSRF guard, audit log. Custom auth (not Better Auth);
no Google login/email verification/self-service reset/file uploads yet.

## Run

```bash
npm install
npm run dev     # demo mode, seeded DemoBoost panel
npm test        # 69 core tests
npm run typecheck && npm run lint && npm run build
```

Demo logins (local only): owner `owner@panelforge.local`/`Owner123!`,
tenant `tenant@demo.local`/`Tenant123!`, customer `customer@demo.local`/
`Customer123!` on `/panel/demo`.

Env: `.env.example`. Tenant keys pasted in tenant admin only. Cron daily in
`vercel.json`; external scheduler every few minutes with `CRON_SECRET` for
minute-level drip-feed/provider sync.
