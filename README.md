# PanelForge — SMM Panel Builder Platform

A multi-tenant SaaS where anyone can create their own branded SMM panel without
coding: platform owner → tenants (panel owners) → customers. Original code,
text and design. Built fresh; it shares nothing with the earlier single-panel
project.

## What works

- **Main website**: home, features, themes gallery (6 original themes, light/dark
  preview), pricing from the live `plans` table, FAQ, docs/API docs, contact
  (delivers to owner notifications), Terms/Privacy/Refund.
- **Panel creation wizard**: name, subdomain with live availability + reserved-name
  blocking, theme, accent colour, language, currency, live preview, publish.
  One panel per account by default; owner can raise the limit.
- **Tenant resolution**: custom domain or `slug.<NEXT_PUBLIC_BASE_DOMAIN>`
  hostname, plus `/panel/[slug]` path fallback that works on a plain Vercel domain.
- **Customer panel**: dashboard, new order (search, min/max, server-priced total),
  mass order, orders with cancel/refill, services, add funds (Easypaisa / JazzCash /
  bank / manual crypto proof + admin approval), coupons, transaction history with
  CSV export, support tickets, profile, password change, API key (hashed, shown once),
  referrals, in-app notifications, multi-currency display.
- **Tenant admin**: revenue/cost/profit/deposit stats + 14-day chart, customers
  (balance adjust with ledger reason, suspend), providers (AES-256-GCM encrypted
  keys, test/balance, SMM API v2 import with markup), services/categories CRUD +
  bulk markup + custom/manual services with packages, orders (complete / in-progress /
  partial refund / cancel+refund / provider sync), payments approve/reject, coupons,
  tickets, settings (theme, announcement, payment details, WhatsApp/Telegram),
  custom domain add with exact DNS records + real DNS verification.
- **Owner panel**: platform stats, tenants (suspend, plan change, platform-balance
  adjustment with reason, panel limit), plan editor, audit log. Opening a tenant's
  admin as owner is audit-logged and stated in the Terms.
- **Money**: USD `numeric(18,6)`, integer micro-unit arithmetic, append-only ledger
  with before/after, order = one transaction (lock wallet → check → deduct → ledger →
  create), idempotency keys, refunds and payment credits exactly once, balance never
  negative (DB check constraint + tests). Free-plan commission (5%) is taken only on
  completed orders, exactly once.
- **Panel API**: `POST /api/v2` per panel (host-resolved, or `?panel=slug`) with
  `services / balance / add / status / refill / cancel`. Provider and cost never exposed.
- **Providers**: standard SMM API v2 (`services, balance, add, status, refill, cancel`),
  15s timeout; a timed-out `add` marks the order `needs_review` and is never resent.
  Private-address provider URLs are blocked.
- **Currencies**: rates fetched from `https://open.er-api.com/v6/latest/USD`
  (ExchangeRate-API, attribution in Privacy), cached 12h, last-good fallback.

## Run locally (demo mode)

```bash
npm install
npm run dev        # http://localhost:3000
```

Without `DATABASE_URL` the app uses an embedded Postgres (PGlite) with the same
SQL as Neon, seeded with a demo panel. Demo data resets on restart.

Demo logins (demo mode only):

| Role | Email | Password | Where |
|---|---|---|---|
| Owner | `owner@panelforge.local` | `Owner123!` | `/login` → `/owner` |
| Tenant | `tenant@demo.local` | `Tenant123!` | `/login` → `/dashboard`, admin at `/panel/demo/admin` |
| Customer | `customer@demo.local` | `Customer123!` | `/panel/demo` (balance $25, coupon `WELCOME1`) |

## Production: Neon + Vercel

1. Create a **new** Neon project/database for this platform (do not reuse another
   project's database). Copy the **pooled** connection string (`-pooler` in host).
2. Create a Vercel project from this repo and set env vars from `.env.example`:
   `DATABASE_URL` (pooled), `DATABASE_URL_UNPOOLED` (direct, migrations only),
   `OWNER_EMAIL`, `OWNER_PASSWORD`, `OWNER_NAME`, `ENCRYPTION_KEY` (long random),
   `CRON_SECRET`, `NEXT_PUBLIC_SITE_URL`.
3. Deploy. Tables auto-create idempotently on first load and the owner is seeded
   from env. `schema.sql` is the same schema if you prefer running it yourself
   (use the direct connection for DDL).
4. Check `https://your-domain/api/health` → `{"ok":true,"mode":"neon"}`.
5. Change the owner password after first login (Account flows / support reset),
   and never paste secrets in chat — Vercel env only.

### Domains

- Path mode works immediately: `your-project.vercel.app/panel/<slug>`.
- Subdomains: add wildcard `*.<your-domain>` in Vercel Domains and set
  `NEXT_PUBLIC_BASE_DOMAIN=<your-domain>`. Tenant panels then resolve by hostname.
- Custom domains: tenant adds the domain in admin; the app shows exact CNAME + TXT
  records and verifies real DNS. Set `VERCEL_TOKEN` + `VERCEL_PROJECT_ID` to have
  the app add domains to the Vercel project automatically; otherwise add them in
  Vercel manually. **Commercial wildcard/custom-domain use needs a paid Vercel plan.**

### Cron

`vercel.json` runs `GET /api/cron/sync` daily (Hobby limit): syncs open provider
orders and refreshes currency rates. For faster sync use an external scheduler
(e.g. cron-job.org) calling `POST /api/cron/sync` with
`Authorization: Bearer <CRON_SECRET>` every few minutes.

### Webhooks / payments

Customer payments are manual-proof + admin approval; approval credits exactly once
(ledger reference `payment:<id>`), so double-clicks/retries cannot double-credit.
There is no card gateway automation yet — see PROGRESS.md for the honest list.

## Tests & checks

```bash
npm run typecheck
npm run lint
npm test           # tenant isolation, parallel wallet, idempotency, commission
npm run build
```

## Security notes

- Passwords: scrypt hashes. Sessions: random tokens, SHA-256 hashed at rest,
  httpOnly cookies (Secure on HTTPS). Customer API keys hashed, shown once.
- Provider keys: AES-256-GCM with `ENCRYPTION_KEY` (required when `DATABASE_URL` set).
- Every tenant query is scoped by `tenant_id` on the server; the browser is never
  trusted for price, role, balance or tenant. RLS policies are included in
  `schema.sql` for a least-privilege role — see PROGRESS.md before enabling FORCE.
