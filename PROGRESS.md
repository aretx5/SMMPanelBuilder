# PROGRESS — PanelForge SMM Panel Builder

Brand-new project in `~/workspace/projects/SMMPanelBuilder`. The old single-panel
project (`~/workspace/projects/SMMPanel`, repo `aretx5/SmmPanel`) was not touched,
reused, pushed to, or deployed over. Target repo (parent pushes): `aretx5/SMMPanelBuilder`.

## Skills used (installed inspect-only, no scripts run)

Already local, read before building:
- `frontend-design` (Anthropic skills) — distinctive, non-templated design direction.
- `ui-ux-pro-max` — accessibility/touch/responsive rules (44px targets, no horizontal scroll, SVG icons).
- `impeccable` — craft/operate-mode guidance.

Installed 2026-12-26 into `~/workspace/custom-skills/<name>/` (SKILL.md + references + SOURCE.md):
- `react-best-practices` — https://github.com/vercel-labs/agent-skills/tree/main/skills/react-best-practices — MIT.
- `web-design-guidelines` — https://github.com/vercel-labs/agent-skills/tree/main/skills/web-design-guidelines — MIT.
  Applied: labels on all fields, aria-labels on icon buttons, focus-visible rings,
  tabular numbers, empty states, reduced-motion, semantic buttons/links.
- `neon-postgres` — https://github.com/neondatabase/agent-skills/tree/main/skills/neon-postgres — Apache-2.0.
  Applied: pooled `DATABASE_URL` for app traffic, direct `DATABASE_URL_UNPOOLED`
  for migrations/DDL, `@neondatabase/serverless` Pool for transactions.

SocPanel research (parent, public pages): no-code panel builder, 5% commission on
completed orders, $10 activation, 200+ payment systems, 20+ languages, promo codes,
drip-feed, custom domain, themes/colours/HTML editor, provider list/API.
PanelForge is an original alternative: own name, copy, themes and code.

## Done and verified

- Main website, wizard, customer panel, tenant admin, owner panel, panel API v2 —
  see README "What works". Every visible button/form is wired to a real action;
  unbuilt features are absent from the UI, listed below.
- Demo mode (embedded Postgres, seeded) and Neon mode (Pool + transactions) share
  the same SQL; tables auto-create idempotently; `schema.sql` delivered.
- Money: numeric(18,6), micro-unit arithmetic, append-only ledger, one-transaction
  orders, idempotency, exactly-once refund/credit/commission, provider timeout →
  `needs_review` (never auto-resent), SSRF guard on provider URLs.
- Custom domain: exact DNS records shown, real TXT+CNAME verification, optional
  Vercel Domains API when `VERCEL_TOKEN`/`VERCEL_PROJECT_ID` are set; status is
  never faked as verified.
- Currency rates: live fetch from open.er-api.com verified during smoke test,
  12h cache, last-good fallback, no hardcoded rates.

Verification (26 Dec 2026, this machine):
- `npm run typecheck` — pass.
- `npm run lint` — 0 errors, 3 warnings (intentional full-page reload after auth/logout).
- `npm test` — **18/18 pass**: reserved/taken slugs, one-panel limit, same email on
  two panels, cross-tenant order/refund/payment blocked, 20 parallel $1 orders on
  $10 → exactly 10 succeed and balance ends at 0, ledger never negative, idempotent
  order charged once, min-qty server enforcement, refund/payment credited exactly
  once, 5% commission exactly once, provider private-address blocked.
- `npm run build` — pass (Next.js 16.5.3, 17 routes).
- HTTP smoke against production build — **39/39 pass**: all marketing/auth/panel/
  admin/owner/legal pages 200, plans, slug check, demo services, rates, customer/
  tenant/owner login, order placement, API key + `/api/v2` balance/services/status,
  bad key rejected, admin completes order, new signup → wizard → panel → admin,
  customer blocked from admin (403).
- Mobile: bottom navigation + sidebar, tables scroll inside wrappers,
  `overflow-x: clip` on html/body, 44px touch targets. Not screenshot-verified on a
  real phone (no browser in this environment) — Anas's phone test is the verdict.

## Honest deviations / not yet built

- **Auth is custom** (scrypt + hashed session tokens), **not Better Auth**.
  No Google login, email verification, self-service password reset (support reset
  via contact), or TOTP 2FA yet.
- **Payments**: manual Easypaisa/JazzCash/bank/crypto proof + approval only.
  No Stripe/PayPal/crypto-gateway automation, no custom gateway builder, no
  inbound payment webhooks yet. Approval credit is idempotent by ledger reference.
- **Files/uploads**: none. Payment proof is a transaction-ID text field; no logos,
  banners, ticket attachments, delivery files, R2/Blob storage yet.
- **Push/PWA**: manifest + in-app notifications only; no Web Push service worker yet.
- **Themes**: 6 original themes change palette/typography/radius; layout is shared.
  No drag-and-drop page builder, blog, menus, popups, visual editor, or custom
  design/CSS upload yet. Announcements + settings cover the basics.
- **Custom services**: create/list/order with packages text and manual status flow
  (complete/partial/cancel). No form builder, order chat, delivery files, revisions,
  or digital stock yet.
- **Not in UI**: drip-feed, subscriptions, scheduled orders, staff roles/permissions,
  favourites, reviews, referral bonuses (referral code + count only), email/SMTP,
  Telegram bot alerts, GA/Meta Pixel, live chat (WhatsApp/Telegram links only),
  IP blocking, fraud queue, impersonation-as-customer (owner can open tenant admin,
  audit-logged; no banner session).
- **Urdu**: RTL direction switch works; UI text is English, not translated yet.
- **RLS**: policies are in `schema.sql` but not auto-applied or FORCEd; isolation is
  enforced in server queries and proven by tests. To enforce RLS, use a non-owner
  DB role, set `app.tenant_id` per transaction, then `FORCE ROW LEVEL SECURITY`.
- **Drizzle**: schema mirror in `src/db/schema.ts` + `drizzle.config.ts`; runtime
  uses parameterised SQL through the Neon Pool so demo and Neon share one path.
- **Plan billing**: plans/commission/platform balance are real; collecting monthly
  plan payment is manual (owner applies plan after payment confirmation).
- Live provider, real custom domain, and Neon production mode were **not**
  live-tested here (no keys/domain/DB provided); code paths are implemented and
  fail honestly. First real test: deploy with Neon env, connect one provider,
  place one small order.

## How to run / test

```bash
npm install && npm run dev     # demo mode, seeded logins in README
npm run typecheck && npm run lint && npm test && npm run build
```

## Next step needed from Anas

Parent pushes this folder to `aretx5/SMMPanelBuilder` and deploys to Vercel.
Anas then needs (in Vercel/Neon only, never chat): a **new Neon database** for this
platform, env vars from `.env.example` (owner email/password, `ENCRYPTION_KEY`,
`CRON_SECRET`), and later a domain for subdomains/custom domains (paid Vercel plan
for commercial use). Provider API key goes in tenant admin, not chat.
