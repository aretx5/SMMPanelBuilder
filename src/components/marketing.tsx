"use client";
import Link from "next/link";
import { useState } from "react";
import {
  Store, Wallet, Plug, Palette, Globe, ShieldCheck, Ticket, Code2, ArrowRight, Check, Zap,
  Megaphone, Repeat, Blocks, ListOrdered, CreditCard, Languages, Gauge, LayoutDashboard,
  Users, LifeBuoy, BadgePercent, MonitorSmartphone, Search,
} from "lucide-react";
import { Header, Footer, api, useLoad, useMsg, Field, Loading, money, ThemePreview, BusyBtn, SocialBadge, navColor, type R } from "./ui";
import { THEMES } from "@/lib/themes";

const FEATURES = [
  [Store, "Your own storefront", "Customers register on your panel, add funds and order under your brand, on your subdomain or your own domain."],
  [Plug, "Connect any provider", "Paste a provider API URL and key, import thousands of services with your markup, and orders submit automatically."],
  [Repeat, "Drip-feed & subscriptions", "Split any order into runs over minutes, hours or days. Each run is charged when it starts — pause or cancel any time."],
  [BadgePercent, "Promocodes", "Balance coupons and deposit-bonus codes with min, expiry, per-user and first-deposit rules."],
  [Megaphone, "Pop-up messages", "Target guests or customers with scheduled pop-ups and view/dismiss stats, plus announcements to everyone."],
  [CreditCard, "Payments your customers use", "Easypaisa, JazzCash, bank and manual crypto with proof review — or Stripe, PayPal and NOWPayments with your own keys and verified webhooks."],
  [Palette, "Real layout themes", "Six themes that change layout, navigation and landing page — not just colour. Light and dark in every theme."],
  [Code2, "Reseller API", "SMM API v2 with multi-status/cancel/refill, plus a separate Tenant Admin API key for stats, wallet, orders and users."],
  [Blocks, "Integrations", "WhatsApp/Telegram, socials, GA, Meta Pixel, SMTP email, signed webhooks and Telegram bot alerts — with test buttons."],
  [Wallet, "Wallet that adds up", "Append-only ledger, server-side pricing, refunds exactly once. Balances can never go below zero."],
  [Globe, "Subdomain + custom domain", "Start on yourname subdomain. Connect your own domain later with guided DNS records and real verification."],
  [ShieldCheck, "Isolated by design", "Each panel's customers, orders and money are scoped on the server. The same email can join different panels separately."],
] as const;

function DashboardMock() {
  return (
    <div className="preview" aria-label="Preview of a PanelForge panel dashboard">
      <div className="preview-bar"><span className="dot" /><span className="dot" /><span className="dot" />
        <span style={{ marginInlineStart: 8 }}>smm-panel-builder.vercel.app/panel/yourpanel</span>
        <span className="chip chip-ok" style={{ marginInlineStart: "auto" }}>Live</span></div>
      <div className="mock">
        <div className="mock-side">
          <strong style={{ padding: "2px 10px 12px" }}>YourPanel</strong>
          {["Dashboard", "New order", "Drip-feed", "Orders", "Services", "Add funds", "Support"].map((l, i) => (
            <span key={l} className={`mlink ${i === 1 ? "on" : ""}`}>{l}</span>
          ))}
          <span className="mlink" style={{ marginTop: "auto" }}>Balance $24.50</span>
        </div>
        <div className="mock-main">
          <div className="spread"><strong>New order</strong><span className="chip chip-accent">API connected</span></div>
          <div className="grid grid-3" style={{ gap: 10 }}>
            {[["Balance", "$24.50"], ["Spent", "$131.20"], ["Orders", "48"]].map(([k, v]) => (
              <div key={k} className="card card-flat" style={{ padding: 12 }}><div className="small muted">{k}</div><div className="stat-num" style={{ fontSize: "1.25rem" }}>{v}</div></div>
            ))}
          </div>
          {[["Instagram Followers — Real-looking", "1,000 × $2.80 / 1000", "completed", "chip-ok"],
            ["TikTok Views — drip-feed 10 runs", "10,000 × $0.35 / 1000", "in progress", "chip-warn"],
            ["YouTube Views — Retention", "2,000 × $4.20 / 1000", "pending", "chip-warn"]].map(([name, detail, st, cls]) => (
            <div key={name} className="spread card card-flat" style={{ padding: "12px 14px" }}>
              <div style={{ minWidth: 0 }}><strong className="small">{name}</strong><div className="small muted tnum">{detail}</div></div>
              <span className={`chip ${cls}`}>{st}</span>
            </div>
          ))}
          <Link className="btn btn-primary" href="/signup">This could be your panel <ArrowRight size={16} aria-hidden /></Link>
        </div>
      </div>
    </div>
  );
}

export function Home() {
  const stats = useLoad("/api/platform-stats");
  const plans = useLoad("/api/plans");
  const st = stats.data?.stats ?? {};
  const fee = stats.data?.activationFee ?? "10";
  return (<>
    <Header />
    <main>
      <section className="hero"><div className="wrap-wide grid grid-2" style={{ alignItems: "center", gap: 36 }}>
        <div>
          <span className="eyebrow"><Zap size={15} aria-hidden /> No coding · Panel ready in minutes</span>
          <h1 style={{ marginTop: 16 }}>Create your own SMM panel. Start selling today.</h1>
          <p className="lead">Pick a name, choose a layout theme, connect a provider and open for business on your own subdomain. Customers, wallet, drip-feed, promocodes, payments and support are built in — you just set prices and collect money.</p>
          <div className="row" style={{ marginTop: 24 }}>
            <Link className="btn btn-primary btn-lg" href="/signup">Create my panel <ArrowRight size={18} aria-hidden /></Link>
            <Link className="btn btn-lg" href="/panel/demo">See a live demo panel</Link>
          </div>
          <div className="row small muted" style={{ marginTop: 16, gap: 18 }}>
            <span className="tick"><Check size={16} aria-hidden /> Free to start</span>
            <span className="tick"><Check size={16} aria-hidden /> 5% only on completed orders</span>
            <span className="tick"><Check size={16} aria-hidden /> No sale, no fee</span>
          </div>
          <div className="trust-grid">
            {[["6", "Layout themes, light + dark"], ["20+", "Payment methods built in"], ["60+", "Currencies · 40 languages"], ["API v2", "Reseller + admin API"]].map(([v, k]) => (
              <div key={k} className="trust-card"><div className="stat-num">{v}</div><div className="small muted">{k}</div></div>
            ))}
          </div>
        </div>
        <DashboardMock />
      </div></section>

      <section className="section" style={{ paddingTop: 10 }}><div className="wrap-wide">
        <p className="small muted" style={{ textAlign: "center", fontWeight: 700, marginBottom: 12 }}>Sell services for every platform your customers use</p>
        <div className="social-marquee" aria-label="What panels sell"><div className="social-track">
          {[0, 1].map((copy) => ["YouTube", "TikTok", "Instagram", "Telegram", "Facebook", "WhatsApp", "X / Twitter", "Spotify", "Discord", "Twitch", "Snapchat", "LinkedIn", "Pinterest"].map((x) => (
            <span key={`${copy}-${x}`} className="social-item"><SocialBadge name={x} />{x}</span>
          )))}
        </div></div>
      </div></section>

      <section className="section band"><div className="wrap-wide">
        <span className="eyebrow">Speed</span>
        <h2 style={{ marginTop: 14 }}>From signup to first sale, same evening</h2>
        <p className="sub">The wizard publishes your panel instantly. Import a provider catalogue in one click, add your Easypaisa or JazzCash details, share your subdomain link — customers can register and order straight away.</p>
        <div className="grid grid-4" style={{ marginTop: 28 }}>
          {[[Gauge, "Instant publish", "Your landing page, customer panel and admin exist the moment you press Publish."],
            [Plug, "One-click import", "Thousands of provider services imported with your markup already applied."],
            [Repeat, "Automatic delivery", "Orders submit to your provider, statuses sync, refunds happen exactly once."],
            [MonitorSmartphone, "Phone-first", "Full admin and customer panels on mobile, with bottom navigation and large touch targets."]].map(([Icon, t, b]) => (
            <article key={String(t)} className="card">
              <span className="feature-ic"><Icon size={20} aria-hidden /></span>
              <h3 style={{ margin: "12px 0 6px", fontSize: "1.12rem" }}>{String(t)}</h3>
              <p className="muted" style={{ margin: 0 }}>{String(b)}</p>
            </article>
          ))}
        </div>
      </div></section>

      <section className="section"><div className="wrap-wide">
        <span className="eyebrow">Features</span>
        <h2 style={{ marginTop: 14 }}>Everything a serious panel needs</h2>
        <p className="sub">The full management set: orders, services, providers, users, payments, promocodes, pop-ups, drip-feed, integrations, appearance and tickets — every option working, nothing decorative.</p>
        <div className="grid grid-3" style={{ marginTop: 28 }}>
          {FEATURES.map(([Icon, title, body], i) => (
            <article key={title} className="card">
              <span className="feature-ic" style={{ background: navColor(i) + "1f", color: navColor(i) }}><Icon size={20} aria-hidden /></span>
              <h3 style={{ margin: "12px 0 6px", fontSize: "1.12rem" }}>{title}</h3>
              <p className="muted" style={{ margin: 0 }}>{body}</p>
            </article>
          ))}
        </div>
        <p style={{ marginTop: 22 }}><Link className="btn" href="/features">See every feature <ArrowRight size={16} aria-hidden /></Link></p>
      </div></section>

      <section className="section" style={{ background: "var(--surface)", borderBlock: "1px solid var(--line)" }}><div className="wrap-wide">
        <div className="spread">
          <div><span className="eyebrow">Design</span>
            <h2 style={{ marginTop: 14 }}>Themes that change the layout, not just the colour</h2>
            <p className="sub">Sidebar, icon rail, top-bar, compact or wide dashboards. Six landing-page layouts. Light and dark everywhere. Preview live, apply instantly.</p></div>
          <Link className="btn btn-primary" href="/themes">Browse themes</Link>
        </div>
        <div className="grid grid-3" style={{ marginTop: 26 }}>
          {THEMES.map((t) => (
            <article key={t.slug} className="theme-card">
              <ThemePreview theme={t} compact />
              <div style={{ padding: 16 }}>
                <div className="spread"><strong>{t.name}</strong><span className="chip">{t.layout} · {t.landing}</span></div>
                <p className="muted small" style={{ margin: "6px 0 12px" }}>{t.blurb}</p>
                <Link className="btn btn-sm" href={`/signup?theme=${t.slug}`}>Use {t.name}</Link>
              </div>
            </article>
          ))}
        </div>
      </div></section>

      <section className="section"><div className="wrap-wide">
        <span className="eyebrow">How it works</span>
        <h2 style={{ marginTop: 14 }}>Three steps to your own panel business</h2>
        <div className="grid grid-3" style={{ marginTop: 26 }}>
          {[["1", "Name your panel", "Choose your subdomain, layout theme and landing style in the wizard. Your panel publishes instantly with its own landing page."],
            ["2", "Add services & payments", "Connect a provider and import services with your markup, or add custom services. Set Easypaisa, JazzCash or bank details and your minimum deposit."],
            ["3", "Share your link & earn", "Customers register on your subdomain, add funds and order. You approve payments, watch profit and answer tickets from one admin."]].map(([n, t, b]) => (
            <article key={n} className="card">
              <span className="step-num">{n}</span>
              <h3 style={{ margin: "14px 0 6px", fontSize: "1.2rem" }}>{t}</h3>
              <p className="muted" style={{ margin: 0 }}>{b}</p>
            </article>
          ))}
        </div>
      </div></section>

      <section className="section band"><div className="wrap-wide grid grid-2" style={{ alignItems: "center", gap: 32 }}>
        <div>
          <span className="eyebrow">Ecosystem</span>
          <h2 style={{ marginTop: 14 }}>Providers, payments and resellers — connected</h2>
          <p className="sub">Bring any standard SMM API v2 provider. Take money the way your customers already pay. Then expose your own API so other panels buy from you, while your provider and cost stay hidden.</p>
          <div style={{ display: "grid", gap: 10, marginTop: 20 }}>
            {["Any SMM API v2 provider: import/sync, balance, priority, low-balance alerts, resend/change provider",
              "Easypaisa, JazzCash, bank, crypto — plus Stripe/PayPal/NOWPayments with your own keys",
              "Reseller API v2 + Tenant Admin API, keys hashed and shown once",
              "Child panels, managers with permissions, statistics, top-provider directory",
              "WhatsApp, Telegram, GA, Meta Pixel, SMTP and webhook integrations"].map((x) => (
              <span key={x} className="tick"><Check size={17} aria-hidden /> {x}</span>
            ))}
          </div>
        </div>
        <div className="card">
          <h3 style={{ fontSize: "1.3rem", marginBottom: 6 }}>Honest pricing</h3>
          <p className="muted">Create free and sell from day one — no trial, no activation fee. The free plan takes <strong>5% commission only on completed orders</strong>, recorded in your wallet ledger. Canceled or refunded orders cost you nothing.</p>
          <div className="grid grid-3" style={{ marginTop: 16, gap: 10 }}>
            {(plans.data?.plans ?? []).map((p: R) => (
              <div key={p.id} className="card card-flat" style={{ padding: 14 }}>
                <strong>{p.name}</strong>
                <div className="stat-num" style={{ fontSize: "1.3rem", margin: "4px 0" }}>{Number(p.price_usd) === 0 ? "Free" : `${money(p.price_usd)}/mo`}</div>
                <div className="small muted">{Number(p.commission_pct) > 0 ? `${Number(p.commission_pct)}% commission` : "0% commission"}</div>
              </div>
            ))}
          </div>
          <div className="row" style={{ marginTop: 18 }}>
            <Link className="btn btn-primary" href="/signup">Start free</Link>
            <Link className="btn" href="/pricing">Full pricing</Link>
          </div>
        </div>
      </div></section>

      <section className="section"><div className="wrap-wide">
        <span className="eyebrow">Who it is for</span>
        <h2 style={{ marginTop: 14 }}>Built for real panel owners</h2>
        <div className="grid grid-3" style={{ marginTop: 26 }}>
          {[[Users, "Resellers going independent", "Stop renting someone else's panel. Own your customers, prices and brand, and keep the margin on every order."],
            [Store, "Agencies & shops", "Sell followers, views and custom services like design or editing from one storefront, with tickets and order tracking included."],
            [LayoutDashboard, "First-time founders", "No code, no hosting, no developer. If you can use WhatsApp, you can run this admin panel from your phone."]].map(([Icon, t, b]) => (
            <article key={String(t)} className="card">
              <span className="feature-ic"><Icon size={20} aria-hidden /></span>
              <h3 style={{ margin: "12px 0 6px", fontSize: "1.15rem" }}>{String(t)}</h3>
              <p className="muted" style={{ margin: 0 }}>{String(b)}</p>
            </article>
          ))}
        </div>
        <div className="card" style={{ marginTop: 22 }}>
          <div className="spread">
            <div>
              <h3 style={{ fontSize: "1.35rem" }}>Try the demo panel before you sign up</h3>
              <p className="muted" style={{ margin: "6px 0 0" }}>Real services, real prices, working order flow. Log in as the demo customer and place a test order.</p>
            </div>
            <Link className="btn btn-primary btn-lg" href="/panel/demo">Open demo panel</Link>
          </div>
        </div>
      </div></section>

      <section className="section" style={{ paddingTop: 0 }}><div className="wrap" style={{ maxWidth: 860 }}>
        <h2 style={{ textAlign: "center" }}>Questions, answered plainly</h2>
        <div style={{ display: "grid", gap: 12, marginTop: 24 }}>
          {FAQS.slice(0, 5).map(([q, a]) => (
            <details key={q} className="faq"><summary>{q}<span aria-hidden>+</span></summary><p className="muted" style={{ margin: 0 }}>{a}</p></details>
          ))}
        </div>
        <p style={{ textAlign: "center", marginTop: 20 }}><Link className="btn" href="/faq">All questions</Link></p>
      </div></section>

      <section className="section band" style={{ textAlign: "center" }}><div className="wrap">
        <h2>Your panel could be live before dinner.</h2>
        <p className="sub" style={{ margin: "10px auto 24px" }}>Free to start, 5% only when an order completes. Create your account and publish your panel now.</p>
        <Link className="btn btn-primary btn-lg" href="/signup">Create my panel <ArrowRight size={18} aria-hidden /></Link>
      </div></section>
    </main>
    <Footer />
  </>);
}

export function Features() {
  const groups: [string, string[]][] = [
    ["Selling", ["New order with live server-priced total and per-user discounts", "Mass order (service|link|quantity per line)", "Drip-feed & subscriptions with runs and intervals", "Fast/guest order on the landing page when enabled", "Favourites, affiliate referrals and child-panel purchase", "Refill/cancel toggles per service, order log timeline"]],
    ["Money", ["Free to sell from day one — no trial, no activation fee", "Commission only on completed orders, full wallet ledger", "Easypaisa, JazzCash, bank, crypto + Stripe/PayPal/NOWPayments settings", "Per-method fee, bonus, min/max and countries", "Promocodes: balance or deposit bonus with full rules", "Wallet ledger, statistics and CSV exports"]],
    ["Management", ["Users, Orders, Services, Support, Statistics, Top Providers", "Setup: General, Providers, Payment Methods, Design, Managers, Language", "Support & FAQ, Integrations, Notifications, Pop-ups, Pages", "Orders: resend, change provider, partial/cancel refund with reason", "Services: profit calculator, category reorder, bulk edit, price-rise warning", "Providers: priority, low-balance alerts, API error log"]],
    ["Growth & trust", ["Child panels you sell to your customers", "Managers with server-enforced permissions and audit log", "Login-as-user / login-as-tenant with banner and audit", "2FA authenticator for customers", "PWA installable panel with offline shell", "Tenant isolation: same email can join different panels"]],
  ];
  return (<><Header /><main>
    <section className="hero" style={{ paddingBottom: 30 }}><div className="wrap-wide">
      <span className="eyebrow">Features</span>
      <h1 style={{ marginTop: 14, maxWidth: "18ch" }}>Every option a panel builder should have — working.</h1>
      <p className="lead">No decorative buttons. If it is on this page, it works in the admin today, on phone and desktop, in light and dark mode.</p>
      <div className="row" style={{ marginTop: 20 }}>
        <Link className="btn btn-primary btn-lg" href="/signup">Create my panel</Link>
        <Link className="btn btn-lg" href="/panel/demo">Try the demo</Link>
      </div>
    </div></section>
    <section className="section" style={{ paddingTop: 10 }}><div className="wrap-wide">
      <div className="grid grid-3">
        {FEATURES.map(([Icon, title, body], i) => (
          <article key={title} className="card"><span className="feature-ic" style={{ background: navColor(i) + "1f", color: navColor(i) }}><Icon size={20} aria-hidden /></span>
            <h2 style={{ fontSize: "1.18rem", margin: "12px 0 6px" }}>{title}</h2>
            <p className="muted" style={{ margin: 0 }}>{body}</p></article>
        ))}
      </div>
      <div className="grid grid-2" style={{ marginTop: 22 }}>
        {groups.map(([title, items]) => (
          <article key={title} className="card">
            <h2 style={{ fontSize: "1.3rem", marginBottom: 14 }}>{title}</h2>
            <div style={{ display: "grid", gap: 10 }}>
              {items.map((x) => <span key={x} className="tick"><Check size={17} aria-hidden /> {x}</span>)}
            </div>
          </article>
        ))}
      </div>
      <div className="card" style={{ marginTop: 22 }}>
        <div className="spread">
          <div><h2 style={{ fontSize: "1.35rem" }}>Languages, currencies, devices</h2>
            <p className="muted" style={{ margin: "6px 0 0", maxWidth: "62ch" }}>Language switcher with RTL for Urdu/Arabic, display in PKR, INR, BDT, AED, SAR, EUR, GBP and more at live rates, and a full mobile admin with bottom navigation and drawer. Full translation of every string is still being expanded.</p></div>
          <span className="row"><span className="chip"><Languages size={14} aria-hidden /> EN / اردو / العربية + more</span><span className="chip">16 currencies</span><span className="chip">Light + dark</span></span>
        </div>
      </div>
    </div></section>
  </main><Footer /></>);
}

export function Themes() {
  const [dark, setDark] = useState(false);
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [picked, setPicked] = useState(THEMES[0]);
  return (<><Header /><main className="section"><div className="wrap-wide">
    <div className="spread">
      <div><span className="eyebrow">Themes</span>
        <h1 style={{ fontSize: "2.5rem", marginTop: 12 }}>Layout themes, not colour swaps</h1>
        <p className="muted" style={{ maxWidth: "64ch" }}>Each theme changes navigation structure, dashboard density, landing-page layout, typography and corners. Pick one in the wizard, switch any time in Admin → Design, preview on desktop and mobile.</p></div>
      <div className="row">
        <span className="device-toggle" role="group" aria-label="Preview device">
          <button className={device === "desktop" ? "on" : ""} onClick={() => setDevice("desktop")}>Desktop</button>
          <button className={device === "mobile" ? "on" : ""} onClick={() => setDevice("mobile")}>Mobile</button>
        </span>
        <button className="btn" onClick={() => setDark(!dark)}>{dark ? "Preview light" : "Preview dark"}</button>
      </div>
    </div>
    <div className="card" style={{ marginTop: 26 }}>
      <div className="spread" style={{ marginBottom: 16 }}>
        <div><strong style={{ fontSize: "1.2rem" }}>{picked.name}</strong>
          <span className="muted small"> · {picked.layout} dashboard · {picked.landing} landing · {picked.density}</span></div>
        <Link className="btn btn-primary btn-sm" href={`/signup?theme=${picked.slug}`}>Create panel with {picked.name}</Link>
      </div>
      {device === "mobile"
        ? <div className="phone-frame"><ThemePreview theme={picked} dark={dark} /></div>
        : <div className="theme-card"><ThemePreview theme={picked} dark={dark} /></div>}
    </div>
    <div className="grid grid-3" style={{ marginTop: 22 }}>
      {THEMES.map((t) => (
        <article key={t.slug} className="theme-card" style={picked.slug === t.slug ? { borderColor: "var(--accent)", borderWidth: 2 } : undefined}>
          <ThemePreview theme={t} dark={dark} compact />
          <div style={{ padding: 16 }}>
            <div className="spread"><strong>{t.name}</strong><span className="chip">{t.layout}</span></div>
            <p className="muted small" style={{ margin: "6px 0 12px" }}>{t.blurb}</p>
            <div className="row">
              <button className="btn btn-sm" onClick={() => setPicked(t)}>Preview</button>
              <Link className="btn btn-sm btn-primary" href={`/signup?theme=${t.slug}`}>Use {t.name}</Link>
            </div>
          </div>
        </article>
      ))}
    </div>
  </div></main><Footer /></>);
}

export function Pricing() {
  const { data, error } = useLoad("/api/plans");
  const stats = useLoad("/api/platform-stats");
  const fee = stats.data?.activationFee ?? "10";
  return (<><Header /><main className="section"><div className="wrap-wide">
    <span className="eyebrow">Pricing</span>
    <h1 style={{ fontSize: "2.5rem", marginTop: 12 }}>Start free. Pay only when you earn.</h1>
    <p className="muted" style={{ maxWidth: "66ch", fontSize: "1.05rem" }}>Create and set up your panel free. A first platform top-up of <strong>${fee}</strong> activates full selling, and on the free plan we take <strong>5% commission only on completed orders</strong>. No completed order, no fee — ever.</p>
    {error && <div className="toast toast-err">{error}</div>}
    {!data && !error && <Loading label="Loading plans…" />}
    <div className="grid grid-3" style={{ marginTop: 26 }}>
      {(data?.plans ?? []).map((p: R) => (
        <article key={p.id} className={`card price-card ${p.id === "growth" ? "price-pop" : ""}`}>
          {p.id === "growth" && <span className="chip chip-accent" style={{ position: "absolute", top: 16, insetInlineEnd: 16 }}>Most popular</span>}
          <h2 style={{ fontSize: "1.4rem" }}>{p.name}</h2>
          <p style={{ margin: "12px 0" }}><span className="stat-num">{Number(p.price_usd) === 0 ? "Free" : money(p.price_usd)}</span>
            {Number(p.price_usd) > 0 && <span className="muted"> / month</span>}</p>
          <p className="muted">{Number(p.commission_pct) > 0 ? `${Number(p.commission_pct)}% commission on completed orders` : "0% commission — keep every rupee"}</p>
          <div style={{ display: "grid", gap: 9, margin: "16px 0 22px" }}>
            {String(p.features).split(", ").map((f: string) => <span key={f} className="tick"><Check size={17} aria-hidden />{f}</span>)}
            <span className="tick"><Check size={17} aria-hidden />{p.panel_limit} panel{Number(p.panel_limit) > 1 ? "s" : ""}</span>
            <span className="tick"><Check size={17} aria-hidden />All layout themes + landing layouts</span>
            <span className="tick"><Check size={17} aria-hidden />Drip-feed, promocodes, pop-ups, API</span>
          </div>
          <Link className={`btn ${p.id === "growth" ? "btn-primary" : ""}`} href="/signup" style={{ width: "100%" }}>Start with {p.name}</Link>
        </article>
      ))}
    </div>
    <div className="grid grid-3" style={{ marginTop: 22 }}>
      {[[Wallet, "Free to sell", "Your panel is live the moment you create it. No trial orders, no activation top-up — connect a provider, add payment methods and start selling."],
        [BadgePercent, "How commission works", "5% is deducted from your platform balance only when an order completes, exactly once. Canceled and refunded orders are never charged commission."],
        [ShieldCheck, "No lock-in", "Your customers pay you directly. Export transaction history as CSV any time. Upgrade, downgrade or leave — your data stays yours."]].map(([Icon, t, b]) => (
        <article key={String(t)} className="card"><span className="feature-ic"><Icon size={20} aria-hidden /></span>
          <h3 style={{ margin: "12px 0 6px", fontSize: "1.12rem" }}>{String(t)}</h3>
          <p className="muted" style={{ margin: 0 }}>{String(b)}</p></article>
      ))}
    </div>
  </div></main><Footer /></>);
}

const FAQS: [string, string][] = [
  ["Do I need coding or hosting?", "No. You create the panel here, it opens on a subdomain with its own landing page, and we run the servers, database and updates."],
  ["Where do services come from?", "You connect your own SMM provider with its API URL and key, then import its services with your markup. You can also sell custom services you deliver yourself, like logo design or editing."],
  ["How do my customers pay me?", "Money goes to you directly. Configure Easypaisa, JazzCash, bank or manual crypto in Admin → Payment Methods and approve proof, or paste your own Stripe, PayPal or NOWPayments keys for gateway checkout with verified-webhook credit. Balance credits exactly once, with fee/bonus/promo rules you set."],
  ["What does the free plan cost?", "Nothing to start. Create free, sell immediately, 5% commission only on completed orders recorded in your platform wallet ledger. Orders are never blocked by trial or activation. Canceled/refunded orders take no commission."],
  ["Is my panel on a subdomain or a link?", "A real subdomain: smm-panel-builder.vercel.app/panel/yourname once the platform domain is attached, or your own custom domain. Until a domain is attached, a preview link keeps everything working and testable."],
  ["Can I use my own domain?", "Yes. Add the domain in Admin → Domain, paste the exact DNS records we show, and press Verify. We check the real DNS records before marking it verified."],
  ["What is drip-feed?", "An order split into runs over time — for example 10,000 views in 10 runs of 1,000 every hour. Each run is charged when it starts; you can pause or cancel any time, and it pauses itself if balance runs out."],
  ["Can the same customer join two panels?", "Yes. Each panel has separate accounts, balances and orders, even for the same email address."],
  ["Do you offer APIs?", "Every panel has SMM API v2 (services, balance, add, drip-feed, multi-status/cancel/refill up to 100) plus a separate Tenant Admin API key for stats, wallet, orders and users. Your provider and cost are never exposed to resellers."],
  ["Can I sell child panels or invite managers?", "Yes. Enable Child Panels with your price/commission/markup and customers buy a working sub-panel from their account. Invite managers by email with per-area permissions enforced on the server and audit-logged."],
  ["What if a provider order times out?", "The order is marked needs review and is never resent automatically, so you cannot be charged twice by accident. You check the provider, then complete, cancel or refund from admin."],
];
export function Faq() {
  return (<><Header /><main className="section"><div className="wrap" style={{ maxWidth: 860 }}>
    <span className="eyebrow">FAQ</span>
    <h1 style={{ fontSize: "2.5rem", margin: "12px 0 22px" }}>Questions, answered plainly</h1>
    <div style={{ display: "grid", gap: 12 }}>
      {FAQS.map(([q, a]) => <details key={q} className="faq"><summary>{q}<span aria-hidden>+</span></summary><p className="muted" style={{ margin: 0 }}>{a}</p></details>)}
    </div>
    <div className="card" style={{ marginTop: 24 }}>
      <div className="spread"><div><strong>Still stuck?</strong><p className="muted" style={{ margin: "4px 0 0" }}>Support replies after registration — include your panel subdomain.</p></div>
        <Link className="btn btn-primary" href="/contact">Contact support</Link></div>
    </div>
  </div></main><Footer /></>);
}

export function Docs() {
  return (<><Header /><main className="section"><div className="wrap" style={{ maxWidth: 920 }}>
    <span className="eyebrow">Docs & API</span>
    <h1 style={{ fontSize: "2.5rem", marginTop: 12 }}>Launch checklist & API</h1>
    <section style={{ marginTop: 28 }}><h2>Launch checklist</h2>
      <ol className="muted" style={{ display: "grid", gap: 9, paddingInlineStart: 20 }}>
        <li>Create your account and publish your panel from the wizard — pick theme and landing layout.</li>
        <li>Admin → Design: theme, landing layout, logo text, hero, FAQ. Admin → Integrations: WhatsApp, Telegram, socials, GA/Pixel, SMTP, webhook, bot.</li>
        <li>Admin → Payment Methods: Easypaisa/JazzCash/bank details or Stripe/PayPal/NOWPayments keys, fee/bonus/min/max.</li>
        <li>Admin → Providers: add provider API URL + key, press Test, then Import services with your markup.</li>
        <li>Admin → Pop-ups + Promocodes + Announcements: welcome offer with targeting, schedule and stats.</li>
        <li>Share your panel link (smm-panel-builder.vercel.app/panel/yourname) and approve payments in Payment Methods → Transactions.</li>
      </ol></section>
    <section style={{ marginTop: 34 }}><h2>Subdomains & custom domains</h2>
      <p className="muted">Panels are subdomain-first: <code>smm-panel-builder.vercel.app/panel/yourname</code> is the landing page and <code>smm-panel-builder.vercel.app/panel/yourname/admin</code> is the admin. This needs a real domain attached to the platform with a wildcard record — it cannot work on a free <code>*.vercel.app</code> address. Platform owner steps:</p>
      <ol className="muted" style={{ display: "grid", gap: 9, paddingInlineStart: 20 }}>
        <li>Buy/attach your domain in Vercel → Project → Settings → Domains, including <code>*.your-domain.com</code> (commercial wildcard use needs a paid Vercel plan).</li>
        <li>At your DNS provider add: <code>A @ → 76.76.21.21</code> (or the value Vercel shows) and <code>CNAME * → cname.vercel-dns.com</code>.</li>
        <li>Set env <code>NEXT_PUBLIC_BASE_DOMAIN=your-domain.com</code> in Vercel and redeploy. Every panel subdomain then works with zero code change.</li>
        <li>Tenants can also connect their own domain in Admin → Domain with guided CNAME + TXT verification.</li>
      </ol></section>
    <section style={{ marginTop: 34 }}><h2>Panel API (SMM API v2)</h2>
      <p className="muted">Each panel exposes <code>POST /api/v2</code> on its own domain. On a shared preview domain, add <code>?panel=your-slug</code>. Customers generate their key under Account → API. Send form fields or JSON:</p>
      <pre>{`POST /api/v2
key=YOUR_KEY&action=services
key=YOUR_KEY&action=balance
key=YOUR_KEY&action=add&service=SERVICE_ID&link=https://…&quantity=1000
key=YOUR_KEY&action=add&service=SERVICE_ID&link=https://…&quantity=10000&runs=10&interval=60
key=YOUR_KEY&action=status&order=ORDER_ID
key=YOUR_KEY&action=refill&order=ORDER_ID
key=YOUR_KEY&action=cancel&order=ORDER_ID`}</pre>
      <p className="muted">Prices are server-calculated in USD. <code>runs</code> + <code>interval</code> (minutes) creates a drip-feed order. <code>orders=ID1,ID2</code> supports multi-status/cancel/refill up to 100. Add an <code>idempotency_key</code> so a retried request never creates a second order or charge.</p>
      <h3 style={{ marginTop: 22 }}>Tenant Admin API</h3>
      <p className="muted">Generate a separate key in Admin → API Settings. Send <code>POST /api/admin-api?panel=your-slug</code> with header <code>x-admin-api-key</code> and JSON action <code>stats</code>, <code>wallet</code>, <code>orders</code>, <code>users</code>, <code>services</code>, <code>order-complete</code> or <code>order-cancel</code>.</p>
      <h3 style={{ marginTop: 22 }}>Gateway webhooks</h3>
      <p className="muted">Paste gateway keys in Admin → Payment Methods. The save screen shows the exact webhook URL to paste into Stripe/PayPal; NOWPayments IPN is set on invoice creation. Verified webhooks credit exactly once.</p>
      <h3 style={{ marginTop: 22 }}>Scheduler</h3>
      <p className="muted">Drip-feed runs and provider sync process from <code>POST /api/cron/sync</code> with the platform cron secret. For minute-level drip-feed, call it every few minutes from an external scheduler; a daily cron means daily processing.</p></section>
    <section style={{ marginTop: 34 }}><h2>Money rules</h2>
      <ul className="muted" style={{ display: "grid", gap: 9, paddingInlineStart: 18 }}>
        <li>Balances are stored in USD; other currencies are display conversions at live rates.</li>
        <li>Every balance change writes a ledger entry with before/after amounts.</li>
        <li>Refunds and payment credits happen exactly once, even on double-clicks.</li>
        <li>Commission is taken only when an order completes. Drip-feed runs charge when each run starts. Child-panel catalogue copies parent prices + markup; child fulfilment is manual unless the child connects a provider.</li>
      </ul></section>
  </div></main><Footer /></>);
}

export function Contact() {
  const { ok, err, node } = useMsg();
  const [form, setForm] = useState({ name: "", email: "", subject: "", message: "" });
  const [busy, setBusy] = useState(false);
  return (<><Header /><main className="section"><div className="wrap grid grid-2" style={{ alignItems: "start" }}>
    <div>
      <span className="eyebrow">Support</span>
      <h1 style={{ fontSize: "2.5rem", marginTop: 12 }}>Talk to a human</h1>
      <p className="muted" style={{ fontSize: "1.05rem" }}>Panel owners: include your panel subdomain so we can find your account quickly. Domain help, provider issues, payment questions — send the details and we reply by email.</p>
      <div style={{ display: "grid", gap: 10, marginTop: 20 }}>
        {[[LifeBuoy, "Registered owners first", "Support is prioritised for panel owners after registration."],
          [Search, "Check the FAQ first", "Most launch questions are answered plainly on the FAQ page."],
          [Globe, "Domain help", "Send a screenshot of your DNS records and we will tell you exactly what to fix."]].map(([Icon, t, b]) => (
          <div key={String(t)} className="tick"><span className="feature-ic"><Icon size={19} aria-hidden /></span>
            <span><strong>{String(t)}</strong><br /><span className="muted small">{String(b)}</span></span></div>
        ))}
      </div>
    </div>
    <div>
      {node}
      <form className="card" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true);
        try { const r = await api("/api/contact", form); ok(r.message); setForm({ name: "", email: "", subject: "", message: "" }); }
        catch (ex) { err(ex); } finally { setBusy(false); }
      }}>
        <Field label="Your name"><input className="input" name="name" autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></Field>
        <Field label="Email"><input className="input" name="email" type="email" autoComplete="email" spellCheck={false} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></Field>
        <Field label="Subject"><input className="input" name="subject" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} placeholder="Example: domain help, provider issue…" /></Field>
        <Field label="Message"><textarea className="input" name="message" value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} required /></Field>
        <BusyBtn busy={busy} busyLabel="Sending…">Send message</BusyBtn>
      </form>
    </div>
  </div></main><Footer /></>);
}

const LEGAL: Record<string, { title: string; body: string[] }> = {
  terms: { title: "Terms of service", body: [
    "PanelForge provides software to create and run an SMM panel. You are responsible for the services you sell, the providers you connect, and complying with the terms of the social platforms your services relate to.",
    "On commission plans, the stated percentage is deducted from your platform balance when an order completes. A first platform top-up activates full selling. Monthly plans renew until cancelled; panels may be suspended for non-payment after a grace period, fraud, or abuse.",
    "The platform owner may access tenant panels for support, abuse investigation and legal compliance. Such access is logged in an audit trail. Passwords are hashed and can never be viewed, only reset.",
    "Do not sell illegal services, impersonate brands, or use the platform for spam that breaks the law in your country. Panels that do may be suspended with an appeal ticket."] },
  privacy: { title: "Privacy policy", body: [
    "We store account details, panel settings, orders, wallet ledger entries, tickets and login/session records needed to run your panel and prevent fraud.",
    "Provider API keys are encrypted at rest. Customer API keys and passwords are hashed. Payment proofs you submit are visible to your panel admin for verification.",
    "We do not sell personal data. Currency rates are fetched from open.er-api.com (ExchangeRate-API) without sending your data. Panel owners may add their own analytics (Google Analytics / Meta Pixel) to their landing page.",
    "You may request export or deletion of your account data through support. Financial ledger records may be retained where the law requires."] },
  refund: { title: "Refund policy", body: [
    "Customer balances: if an order is canceled or partially delivered, the undelivered amount returns to the customer wallet automatically, exactly once. Drip-feed runs that have not started are never charged.",
    "Deposits that were approved in error can be reversed by the panel admin with a ledger reason. Unused balance withdrawal is arranged with your panel admin, since payments go directly to them.",
    "Platform plans: monthly fees are refundable within 7 days if the panel made no completed sales in that period. Commission on completed orders is not refundable."] },
};
export function Legal({ doc }: { doc: string }) {
  const page = LEGAL[doc] ?? LEGAL.terms;
  return (<><Header /><main className="section"><div className="wrap" style={{ maxWidth: 840 }}>
    <h1 style={{ fontSize: "2.5rem", marginBottom: 18 }}>{page.title}</h1>
    {page.body.map((p) => <p key={p.slice(0, 24)} className="muted" style={{ marginBottom: 14 }}>{p}</p>)}
    <p className="small muted">Last updated 26 December 2026. Questions: <Link href="/contact">contact us</Link>.</p>
  </div></main><Footer /></>);
}
