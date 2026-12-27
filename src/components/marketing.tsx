"use client";
import Link from "next/link";
import { useState } from "react";
import {
  Store, Wallet, Plug, Palette, Globe, ShieldCheck, Ticket, Code2, ArrowRight, Check, Zap,
  Megaphone, Repeat, Blocks, ListOrdered, CreditCard, Languages, Gauge, LayoutDashboard,
  Users, LifeBuoy, BadgePercent, MonitorSmartphone, Search, Play, TrendingUp, MousePointerClick,
} from "lucide-react";
import { Header, Footer, api, useLoad, useMsg, Field, Loading, money, ThemePreview, BusyBtn, SocialBadge, navColor, type R } from "./ui";
import { THEMES, LANDING_LAYOUTS, CURRENCY_OPTIONS, LANGUAGES } from "@/lib/themes";

const FEATURES = [
  [Store, "Your own storefront", "Customers register on your panel, add funds and order under your brand, on your panel link, subdomain or your own domain."],
  [Plug, "Connect any provider", "Paste a provider API URL and key, import thousands of services with your markup, and orders submit automatically."],
  [Repeat, "Drip-feed & subscriptions", "Split any order into runs over minutes, hours or days. Each run is charged when it starts — pause or cancel any time."],
  [BadgePercent, "Promocodes", "Balance coupons and deposit-bonus codes with min, expiry, per-user and first-deposit rules."],
  [Megaphone, "Pop-up messages", "Target guests or customers with scheduled pop-ups and view/dismiss stats, plus announcements to everyone."],
  [CreditCard, "Payments your customers use", "Bank transfer, card, PayPal and manual crypto with proof review — or Stripe and NOWPayments with your own keys and verified webhooks."],
  [Palette, "Real layout themes", "Six themes that change layout, navigation and landing page — not just colour. Light and dark in every theme."],
  [Code2, "Reseller API", "SMM API v2 with multi-status/cancel/refill, plus a separate Tenant Admin API key for stats, wallet, orders and users."],
  [Blocks, "Integrations", "WhatsApp/Telegram, socials, GA, Meta Pixel, SMTP email, signed webhooks and Telegram bot alerts — with test buttons."],
  [Wallet, "Wallet that adds up", "Append-only ledger, server-side pricing, refunds exactly once. Balances can never go below zero."],
  [Globe, "Subdomain + custom domain", "Start instantly on your panel link (yourname). Connect your own custom domain on Free or Premium any time, with guided DNS records and real verification."],
  [ShieldCheck, "Isolated by design", "Each panel's customers, orders and money are scoped on the server. The same email can join different panels separately."],
] as const;

const PF6_SOCIALS = ["Instagram", "TikTok", "YouTube", "Telegram", "Facebook", "WhatsApp", "X / Twitter", "Spotify", "Discord", "Twitch", "Snapchat", "LinkedIn"];
const PF6_PAYMENTS = ["Visa", "Mastercard", "PayPal", "Stripe", "Bank transfer", "USDT", "Bitcoin", "Binance Pay", "Wise", "Skrill", "Neteller", "Payeer", "Perfect Money", "Razorpay", "Paystack", "Flutterwave", "Mercado Pago", "Coinbase Commerce", "NOWPayments", "Cash App", "Venmo", "Zelle", "UPI", "bKash"];

// Plan model: Free forever with NO commission; Premium $0.99/30 days.
const FREE_FEATURES = [
  "Free forever — no commission, ever",
  "5 panels per email",
  "Up to 1,000 services per panel",
  "Custom domain included",
  "Your own logo, favicon & share image",
  "All payment gateways + your own manual methods",
  "Fast support + live chat",
  "Announcements, pop-ups and promocodes",
  "Drip-feed, mass orders and reseller API",
  "All layout themes + landing layouts",
  "Small “Built on SmmBuild” watermark",
];
const PREMIUM_FEATURES = [
  "Everything in Free",
  "Unlimited panels",
  "Unlimited services",
  "Custom domain included",
  "Your own logo, favicon & share image",
  "No watermark",
  "IP / country blacklist",
  "Priority support + live chat",
  "All payment gateways + manual methods",
  "Still no commission, ever",
];
const PLAN_COMPARISON: [string, string, string][] = [
  ["Price", "Free forever", "$0.99 / 30 days"],
  ["Panels per email", "5 panels", "Unlimited panels"],
  ["Commission on orders", "None", "None"],
  ["Services", "Up to 1,000 per panel", "Unlimited"],
  ["Custom domain", "Included", "Included"],
  ["Logo & favicon", "Your own logo + favicon", "Your own logo + favicon"],
  ["Customer support", "Fast support + live chat", "Priority support + live chat"],
  ["Payment gateways", "All gateways + manual methods", "All gateways + manual methods"],
  ["Watermark", "“Built on SmmBuild” watermark", "No watermark"],
  ["IP / country blacklist", "Not included", "Included"],
  ["Announcements & pop-ups", "Included", "Included"],
  ["Drip-feed, promocodes, API", "Included", "Included"],
];
function PlanCards() {
  return (
    <div className="grid grid-2" style={{ alignItems: "start" }}>
      <article className="card price-card">
        <h3 style={{ fontSize: "1.4rem", margin: 0 }}>Free</h3>
        <p style={{ margin: "12px 0" }}><span className="stat-num">Free</span> <span className="muted">forever</span></p>
        <p className="muted">5 panels, custom domain and up to 1,000 services — sell from day one with no commission.</p>
        <div style={{ display: "grid", gap: 9, margin: "16px 0 22px" }}>
          {FREE_FEATURES.map((f) => <span key={f} className="tick"><Check size={17} aria-hidden />{f}</span>)}
        </div>
        <Link className="btn" href="/signup" style={{ width: "100%" }}>Start free</Link>
      </article>
      <article className="card price-card price-pop">
        <span className="chip chip-accent" style={{ position: "absolute", top: 16, insetInlineEnd: 16 }}>Best value</span>
        <h3 style={{ fontSize: "1.4rem", margin: 0 }}>Premium</h3>
        <p style={{ margin: "12px 0" }}><span className="stat-num">$0.99</span> <span className="muted">/ month</span></p>
        <p className="muted">Unlimited panels and services, no watermark, priority support — still no commission.</p>
        <div style={{ display: "grid", gap: 9, margin: "16px 0 22px" }}>
          {PREMIUM_FEATURES.map((f) => <span key={f} className="tick"><Check size={17} aria-hidden />{f}</span>)}
        </div>
        <Link className="btn btn-primary" href="/signup" style={{ width: "100%" }}>Start free, upgrade any time</Link>
      </article>
    </div>
  );
}
function PlanComparison() {
  const card = (name: string, price: string, pick: (row: [string, string, string]) => string, pop: boolean) => (
    <article className={`card pf-compare-card${pop ? " price-pop" : ""}`}>
      <div className="spread">
        <h3 style={{ fontSize: "1.25rem", margin: 0 }}>{name}</h3>
        {pop && <span className="chip chip-accent">Best value</span>}
      </div>
      <p style={{ margin: "10px 0 4px" }}><span className="stat-num">{price}</span></p>
      <dl className="pf-compare-list">
        {PLAN_COMPARISON.slice(1).map((row) => (
          <div key={row[0]} className="pf-compare-row">
            <dt>{row[0]}</dt>
            <dd>{pick(row) === "Not included"
              ? <span className="muted">Not included</span>
              : <span className="tick"><Check size={16} aria-hidden />{pick(row)}</span>}</dd>
          </div>
        ))}
      </dl>
    </article>
  );
  return (
    <div style={{ marginTop: 22 }}>
      <h3 style={{ fontSize: "1.3rem", marginBottom: 14 }}>Free vs Premium — side by side</h3>
      <div className="pf-compare-grid">
        {card("Free", "Free forever", (r) => r[1], false)}
        {card("Premium", "$0.99 / 30 days", (r) => r[2], true)}
      </div>
      <p className="small muted" style={{ marginTop: 12 }}>
        Custom domain is included on both plans. Optional add-ons: Banner $0.49 · Notification $0.19.
        Neither plan takes any commission on your orders.</p>
    </div>
  );
}

/** Custom-domain entry: real availability check against connected panels,
 *  then a guided path to create a panel / attach the domain. Free plan too. */
function DomainCheck() {
  const [domain, setDomain] = useState("");
  const [result, setResult] = useState<{ domain: string; available: boolean; reason?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const check = async () => {
    setBusy(true); setError(""); setResult(null);
    try { setResult(await api(`/api/domain-check?domain=${encodeURIComponent(domain.trim())}`) as { domain: string; available: boolean; reason?: string }); }
    catch (e) { setError(e instanceof Error ? e.message : "Check failed. Try again."); }
    finally { setBusy(false); }
  };
  return (
    <section className="section pf-domain-section"><div className="wrap-wide">
      <div className="pf-domain-grid">
        <div>
          <span className="eyebrow"><Globe size={14} aria-hidden /> Custom domain — Free &amp; Premium</span>
          <h2 style={{ marginTop: 14 }}>Use your own domain, even on the Free plan.</h2>
          <p className="sub">Type the domain you own and check it here. Then create your free panel
            (5 panels per email), open <strong>Admin → Domain</strong>, add the domain and paste the
            exact DNS records we show — we verify the real records before it goes live.</p>
          <ol className="pf-domain-steps">
            <li><strong>Check your domain</strong> — we confirm no other panel here is using it.</li>
            <li><strong>Create your panel free</strong> — your domain carries over to the wizard.</li>
            <li><strong>Attach + verify DNS</strong> — guided CNAME/TXT records in Admin → Domain.</li>
          </ol>
        </div>
        <div className="card pf-domain-card">
          <h3 style={{ fontSize: "1.2rem", marginBottom: 6 }}>Check your domain</h3>
          <p className="muted small" style={{ marginTop: 0 }}>Works on Free and Premium. You keep owning the domain at your registrar.</p>
          <form onSubmit={(e) => { e.preventDefault(); void check(); }}>
            <Field label="Your domain">
              <input className="input" name="domain" spellCheck={false} autoComplete="off"
                value={domain} onChange={(e) => setDomain(e.target.value)}
                placeholder="yourpanel.com…" required />
            </Field>
            <BusyBtn busy={busy} busyLabel="Processing Request" className="btn btn-primary" >
              Check domain</BusyBtn>
          </form>
          {error && <div className="toast toast-err" role="alert" style={{ marginTop: 14 }}>{error}</div>}
          {result && (result.available ? (
            <div className="toast toast-ok" role="status" style={{ marginTop: 14 }}>
              <strong>{result.domain} can be connected.</strong>
              <div className="small" style={{ margin: "6px 0 12px" }}>
                Create your free panel now, then attach this domain in Admin → Domain.
                Already have a panel? Log in and open Admin → Domain instead.</div>
              <div className="row">
                <Link className="btn btn-primary btn-sm" href={`/create-panel?domain=${encodeURIComponent(result.domain)}`}>
                  Create panel &amp; attach domain</Link>
                <Link className="btn btn-sm" href="/dashboard">I have a panel</Link>
              </div>
            </div>
          ) : (
            <div className="toast toast-err" role="status" style={{ marginTop: 14 }}>
              <strong>{result.domain || "That domain"} cannot be connected yet.</strong>
              <div className="small" style={{ marginTop: 6 }}>{result.reason}</div>
            </div>
          ))}
        </div>
      </div>
    </div></section>
  );
}

function DashboardMock() {
  return (
    <div className="pf6-mock" aria-label="Preview of a PanelForge demo panel">
      <div className="pf6-mock-bar">
        <span className="pf6-dot pf6-dot-r" aria-hidden /><span className="pf6-dot pf6-dot-y" aria-hidden /><span className="pf6-dot pf6-dot-g" aria-hidden />
        <span className="pf6-mock-url">yourpanel · PanelForge demo</span>
        <span className="pf6-live"><i aria-hidden /> Live demo</span>
      </div>
      <div className="pf6-mock-body">
        <aside className="pf6-mock-side" aria-hidden>
          <strong className="pf6-mock-brand"><span className="pf6-mock-mark">P</span> YourPanel</strong>
          {[["Dashboard", false], ["New order", true], ["Drip-feed", false], ["Orders", false], ["Services", false], ["Add funds", false], ["Support", false]].map(([l, on]) => (
            <span key={String(l)} className={`pf6-mock-link${on ? " pf6-on" : ""}`}>{String(l)}</span>
          ))}
          <span className="pf6-mock-balance"><small>Balance</small><strong>$24.50</strong></span>
        </aside>
        <div className="pf6-mock-main">
          <div className="pf6-mock-head">
            <div style={{ minWidth: 0 }}><strong>New order</strong><span>Pick a service, paste a link, done.</span></div>
            <span className="pf6-chip pf6-chip-ok">API connected</span>
          </div>
          <div className="pf6-social-row" aria-label="Sell services for">
            {PF6_SOCIALS.slice(0, 8).map((x) => <span key={x} className="pf6-social" title={x}><SocialBadge name={x} size={34} /></span>)}
          </div>
          <div className="pf6-mock-stats">
            {[["Balance", "$24.50"], ["Spent", "$131.20"], ["Orders", "48"]].map(([k, v]) => (
              <div key={k} className="pf6-mock-stat"><span>{k}</span><strong>{v}</strong></div>
            ))}
          </div>
          <div className="pf6-mock-form" aria-hidden>
            <span className="pf6-mock-field pf6-grow">Instagram Followers — Real-looking</span>
            <span className="pf6-mock-field">Qty 1,000</span>
            <span className="pf6-mock-charge">$2.80</span>
          </div>
          {([["Instagram", "Instagram Followers", "1,000 · $2.80", "Completed", "pf6-chip-ok"],
            ["TikTok", "TikTok Views · drip-feed 10 runs", "10,000 · $3.50", "In progress", "pf6-chip-warn"],
            ["YouTube", "YouTube Views — Retention", "2,000 · $8.40", "Pending", "pf6-chip-warn"]] as const).map(([soc, name, detail, st, cls]) => (
            <div key={name} className="pf6-mock-order">
              <SocialBadge name={soc} size={34} />
              <span className="pf6-grow" style={{ minWidth: 0 }}><strong>{name}</strong><small>{detail}</small></span>
              <span className={`pf6-chip ${cls}`}>{st}</span>
            </div>
          ))}
          <Link className="pf6-btn pf6-btn-primary pf6-mock-cta" href="/panel/demo">Open the live demo panel <ArrowRight size={16} aria-hidden /></Link>
        </div>
      </div>
    </div>
  );
}

export function Home() {
  return (<>
    <Header />
    <main className="pf6-home">
      {/* ---------- Dark premium hero ---------- */}
      <section className="pf6-hero">
        <div className="wrap-wide pf6-hero-center">
          <h1>Launch your own <span className="pf6-grad">SMM panel</span> and start selling today.</h1>
          <p className="pf6-lead">Pick a name, choose a layout theme, connect a provider and open for business on your own panel link. Customers, wallet, drip-feed, promocodes, payments and support are built in — you set the prices and collect the money.</p>
          <div className="pf6-cta-row">
            <Link className="pf6-btn pf6-btn-gradient pf6-btn-lg" href="/signup">Start now — it&apos;s free <ArrowRight size={18} aria-hidden /></Link>
            <Link className="pf6-btn pf6-btn-ghost pf6-btn-lg" href="/panel/demo"><Play size={17} aria-hidden /> View demo</Link>
          </div>
          <ul className="pf6-ticks">
            <li><Check size={16} aria-hidden /> Free forever, no commission</li>
            <li><Check size={16} aria-hidden /> 5 panels per email, custom domain included</li>
            <li><Check size={16} aria-hidden /> Up to 1,000 services free</li>
            <li><Check size={16} aria-hidden /> Premium $0.99/30 days: unlimited panels</li>
          </ul>
          <div className="pf6-hero-bigstats">
            {[[String(THEMES.length), "Layout themes, light + dark"],
              [String(CURRENCY_OPTIONS.length), "Display currencies at live rates"],
              [String(LANGUAGES.length), "Panel languages, RTL included"],
              [String(LANDING_LAYOUTS.length), "Landing layouts for your storefront"]].map(([v, k]) => (
              <div key={k} className="pf6-hero-bigstat"><strong>{v}</strong><span>{k}</span></div>
            ))}
          </div>
        </div>
        <div className="wrap-wide pf6-hero-mockwrap" style={{ maxWidth: 1080 }}>
          <DashboardMock />
        </div>
        <div className="wrap-wide pf6-hero-socials">
          <p>Sell services for every platform your customers already use</p>
          <div className="pf6-social-row pf6-social-row-wrap">
            {PF6_SOCIALS.map((x) => (
              <span key={x} className="pf6-social-pill"><SocialBadge name={x} size={30} />{x}</span>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- Ecosystem / direct providers / price comparison ---------- */}
      <section className="section"><div className="wrap-wide">
        <span className="eyebrow">Ecosystem</span>
        <h2 style={{ marginTop: 14 }}>Buy direct from providers. Sell at your price.</h2>
        <p className="sub">PanelForge is your storefront, not a middleman. Connect any standard SMM API v2 provider with your own key, import its catalogue with your markup, and orders submit automatically. Then expose your own API so other panels buy from you — your provider and cost stay hidden.</p>
        <div className="pf6-price-grid">
          {([["Instagram", "Instagram Followers", "$0.90", "$1.80", "+100%"],
            ["TikTok", "TikTok Views", "$0.12", "$0.35", "+192%"],
            ["YouTube", "YouTube Views", "$2.10", "$4.20", "+100%"],
            ["Telegram", "Telegram Members", "$3.40", "$6.50", "+91%"]] as const).map(([soc, name, cost, price, margin]) => (
            <article key={name} className="pf6-price-card">
              <div className="pf6-price-top"><SocialBadge name={soc} size={38} /><strong>{name}</strong><span className="pf6-chip pf6-chip-ok">{margin}</span></div>
              <div className="pf6-price-row"><span>Provider cost <small>/ 1,000</small></span><strong>{cost}</strong></div>
              <div className="pf6-price-row pf6-price-you"><span>Your selling price <small>/ 1,000</small></span><strong>{price}</strong></div>
              <div className="pf6-margin-bar" aria-hidden><i /></div>
            </article>
          ))}
        </div>
        <p className="small muted" style={{ marginTop: 12 }}>Illustrative example only — your real cost depends on the provider you connect, and your markup is always yours to set, per service or in bulk.</p>
        <div className="grid grid-3" style={{ marginTop: 26 }}>
          {([[Plug, "Any provider, one paste", "Paste a provider API URL and key, test the connection, and import thousands of services with your markup already applied. Priority, low-balance alerts and an API error log included."],
            [TrendingUp, "Profit you can see", "A built-in profit calculator on every service, price-rise warnings when a provider changes rates, and statistics that show exactly what each order earned you."],
            [Repeat, "Resellers buy from you", "Your panel exposes SMM API v2 — services, balance, add, drip-feed, multi-status, cancel and refill — so other panels become your customers."]] as const).map(([Icon, t, b]) => (
            <article key={t} className="card pf6-card">
              <span className="feature-ic"><Icon size={20} aria-hidden /></span>
              <h3>{t}</h3><p className="muted">{b}</p>
            </article>
          ))}
        </div>
      </div></section>

      {/* ---------- Powerful admin ---------- */}
      <section className="section pf6-dark-band"><div className="wrap-wide">
        <span className="pf6-eyebrow">Powerful admin</span>
        <h2 style={{ marginTop: 14 }}>One admin that runs the whole business</h2>
        <p className="pf6-band-sub">Everything is grouped and phone-friendly — add and edit in popups, clear lists, nothing cut off on mobile or desktop.</p>
        <div className="pf6-admin-grid">
          {([[ListOrdered, "Orders", "Resend, change provider, partial or cancel with refund and reason, order log timeline, mass order and drip-feed runs."],
            [Users, "Users", "Balances, per-user discounts, login-as-user with audit banner, 2FA for customers, affiliate referrals and child panels."],
            [Store, "Services & providers", "Categories, bulk edit, refill/cancel toggles per service, provider sync, priority routing and low-balance alerts."],
            [Code2, "API", "SMM API v2 for resellers plus a separate Tenant Admin API key for stats, wallet, orders and users. Keys hashed, shown once."],
            [LifeBuoy, "Support", "Tickets with statuses, FAQ manager, announcements and scheduled pop-ups targeted at guests or customers, with view stats."],
            [MousePointerClick, "Interactions & growth", "Promocodes, deposit bonuses, drip-feed subscriptions, favourites, WhatsApp/Telegram links, GA, Meta Pixel and webhook alerts."]] as const).map(([Icon, t, b]) => (
            <article key={t} className="pf6-admin-card">
              <span className="pf6-admin-ic"><Icon size={21} aria-hidden /></span>
              <h3>{t}</h3><p>{b}</p>
            </article>
          ))}
        </div>
        <p style={{ marginTop: 24 }}><Link className="pf6-btn pf6-btn-ghost" href="/features">See every feature <ArrowRight size={16} aria-hidden /></Link></p>
      </div></section>

      {/* ---------- Payments ---------- */}
      <section className="section"><div className="wrap-wide pf6-pay-grid">
        <div>
          <span className="eyebrow">Payments</span>
          <h2 style={{ marginTop: 14 }}>20+ payment methods your customers already use</h2>
          <p className="sub">Money goes to you directly — never through us. Enable the methods your market trusts, set fee, bonus and min/max per method, and balance credits exactly once.</p>
          <div className="pf6-pay-notes">
            <span className="tick"><Check size={17} aria-hidden /> Instant gateways with your own keys: Stripe, PayPal and NOWPayments, credited by verified webhook.</span>
            <span className="tick"><Check size={17} aria-hidden /> Your own local or global methods run on proof submission with your one-tap approval.</span>
            <span className="tick"><Check size={17} aria-hidden /> Promocodes and deposit bonuses apply automatically at checkout.</span>
          </div>
          <div className="pf6-cta-row" style={{ marginTop: 22 }}>
            <Link className="pf6-btn pf6-btn-primary" href="/signup">Start now <ArrowRight size={16} aria-hidden /></Link>
            <Link className="btn" href="/pricing">See pricing</Link>
          </div>
        </div>
        <div className="pf6-pay-card" aria-label="Payment methods you can enable">
          <div className="pf6-pay-head"><CreditCard size={20} aria-hidden /><strong>Enable what your customers use</strong><span className="pf6-chip pf6-chip-ok">20+</span></div>
          <div className="pf6-pay-chips">
            {PF6_PAYMENTS.map((x) => <span key={x} className="pf6-pay-chip">{x}</span>)}
          </div>
          <p className="small muted" style={{ margin: 0 }}>Availability depends on your own merchant accounts and country. Manual methods need your approval of payment proof; gateway methods credit automatically.</p>
        </div>
      </div></section>

      {/* ---------- No-code easy start + themes ---------- */}
      <section className="section" style={{ background: "var(--surface)", borderBlock: "1px solid var(--line)" }}><div className="wrap-wide">
        <span className="eyebrow">No code · Easy start</span>
        <h2 style={{ marginTop: 14 }}>Live the same evening, in three steps</h2>
        <div className="grid grid-3" style={{ marginTop: 26 }}>
          {([["1", "Name your panel", "Choose your panel name, layout theme and landing style in the wizard. Your landing page, customer panel and admin publish instantly."],
            ["2", "Add services & payments", "Connect a provider and import services with your markup, or add custom services you deliver yourself. Add your own payment methods — none are pre-added."],
            ["3", "Share your link & earn", "Customers register on your panel link, add funds and order. You approve payments, watch profit and answer tickets from one admin."]] as const).map(([n, t, b]) => (
            <article key={n} className="card pf6-card">
              <span className="step-num">{n}</span>
              <h3>{t}</h3><p className="muted">{b}</p>
            </article>
          ))}
        </div>
        <div className="spread" style={{ marginTop: 40 }}>
          <div>
            <h3 className="pf6-h3">Themes that change the layout, not just the colour</h3>
            <p className="muted" style={{ margin: "6px 0 0", maxWidth: "62ch" }}>Sidebar, icon rail, top-bar, compact or wide dashboards and six landing layouts — light and dark in every theme.</p>
          </div>
          <Link className="btn btn-primary" href="/themes">Browse themes</Link>
        </div>
        <div className="grid grid-3" style={{ marginTop: 22 }}>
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

      <DomainCheck />

      {/* ---------- Pricing ---------- */}
      <section className="section"><div className="wrap-wide">
        <span className="eyebrow">Honest pricing</span>
        <h2 style={{ marginTop: 14 }}>Free forever. Premium $0.99/30 days. No commission.</h2>
        <p className="sub" style={{ maxWidth: "66ch" }}>Create free and sell from day one — 5 panels per email, custom domain, up to 1,000 services, fast support with live chat and all payment gateways included. Upgrade to Premium for unlimited panels and services, no watermark, IP/country blacklist and priority support.</p>
        <div style={{ marginTop: 26 }}><PlanCards /></div>
        <PlanComparison />
        <p style={{ marginTop: 20 }}><Link className="btn" href="/pricing">Full pricing</Link></p>
      </div></section>

      {/* ---------- FAQ + CTA ---------- */}
      <section className="section" style={{ paddingTop: 0 }}><div className="wrap" style={{ maxWidth: 860 }}>
        <h2 style={{ textAlign: "center" }}>Questions, answered plainly</h2>
        <div style={{ display: "grid", gap: 12, marginTop: 24 }}>
          {FAQS.slice(0, 5).map(([q, a]) => (
            <details key={q} className="faq"><summary>{q}<span aria-hidden>+</span></summary><p className="muted" style={{ margin: 0 }}>{a}</p></details>
          ))}
        </div>
        <p style={{ textAlign: "center", marginTop: 20 }}><Link className="btn" href="/faq">All questions</Link></p>
      </div></section>

      <section className="pf6-final-cta"><div className="wrap pf6-final-in">
        <span className="pf6-eyebrow"><Gauge size={14} aria-hidden /> Free to start · Live in minutes</span>
        <h2>Your panel could be live before dinner.</h2>
        <p>Free forever with no commission — Premium is only $0.99/30 days. Create your account, publish your panel, and share your link.</p>
        <div className="pf6-cta-row pf6-cta-center">
          <Link className="pf6-btn pf6-btn-primary pf6-btn-lg" href="/signup">Start now <ArrowRight size={18} aria-hidden /></Link>
          <Link className="pf6-btn pf6-btn-ghost pf6-btn-lg" href="/panel/demo">View demo</Link>
        </div>
      </div></section>
    </main>
    <Footer />
  </>);
}

export function Features() {
  const groups: [string, string[]][] = [
    ["Selling", ["New order with live server-priced total and per-user discounts", "Mass order (service|link|quantity per line)", "Drip-feed & subscriptions with runs and intervals", "Fast/guest order on the landing page when enabled", "Favourites, affiliate referrals and child-panel purchase", "Refill/cancel toggles per service, order log timeline"]],
    ["Money", ["Free forever — no commission, no activation fee", "Premium $0.99/30 days: unlimited panels + services, no watermark", "Custom domain included on Free and Premium (5 free panels per email)", "All payment gateways: bank, card, PayPal, crypto + Stripe/NOWPayments", "Per-method fee, bonus, min/max and countries", "Promocodes: balance or deposit bonus with full rules", "Wallet ledger, statistics and CSV exports"]],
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
            <p className="muted" style={{ margin: "6px 0 0", maxWidth: "62ch" }}>Language switcher with RTL for Urdu/Arabic, USD by default, with display in EUR, GBP, AED, SAR, INR and more at live rates, and a full mobile admin with bottom navigation and drawer. Full translation of every string is still being expanded.</p></div>
          <span className="row"><span className="chip"><Languages size={14} aria-hidden /> EN / اردو / العربية + more</span><span className="chip">{CURRENCY_OPTIONS.length} currencies · {LANGUAGES.length} languages</span><span className="chip">Light + dark</span></span>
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


export function ProvidersDirectory() {
  const { data, error } = useLoad("/api/platform-stats");
  const list: R[] = data?.topProviders ?? [];
  return (<><Header /><main>
      <section className="section"><div className="wrap-wide">
        <p className="eyebrow">Direct providers</p>
        <h1 style={{ fontSize: "2.3rem", marginTop: 14 }}>Providers you can connect</h1>
        <p className="sub" style={{ maxWidth: "66ch" }}>A panel is only as good as its suppliers. These are direct SMM providers our owners connect by API — pick one, paste its API key in your admin, import services and set your markup. You can also connect any other provider with a standard SMM API.</p>
        {!data && !error && <Loading />}
        {error && <div className="toast toast-err">{error}</div>}
        {data && list.length === 0 && (
          <div className="card" style={{ marginTop: 24 }}>
            <h2 style={{ fontSize: "1.3rem" }}>Directory opening soon</h2>
            <p className="muted">We are verifying direct providers before listing them here. Meanwhile you can connect any provider with a standard SMM API from Admin → Providers, or start with the demo catalogue.</p>
            <div className="row" style={{ marginTop: 14 }}>
              <Link className="btn btn-primary" href="/signup">Create free panel</Link>
              <Link className="btn" href="/panel/demo">View demo panel</Link>
            </div>
          </div>
        )}
        {list.length > 0 && (
          <div className="provider-dir" style={{ marginTop: 24 }}>
            {list.map((pr, i) => (
              <article key={pr.id} className="card provider-row">
                <span className="provider-rank">{i + 1}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <strong>{pr.name}</strong>
                  {pr.category && <span className="chip" style={{ marginInlineStart: 8 }}>{pr.category}</span>}
                  {pr.description && <p className="muted small" style={{ margin: "4px 0 0" }}>{pr.description}</p>}
                </div>
                <a className="btn btn-sm" href={pr.url} target="_blank" rel="noreferrer">Visit provider</a>
              </article>
            ))}
          </div>
        )}
        <div className="card" style={{ marginTop: 26 }}>
          <h2 style={{ fontSize: "1.3rem" }}>How connecting works</h2>
          <ol className="steps-list">
            <li>Create your free panel and open Admin → Providers.</li>
            <li>Paste the provider API URL and key — keys are stored encrypted.</li>
            <li>Import services, set your markup, and switch providers any time without downtime.</li>
          </ol>
        </div>
      </div></section>
    </main><Footer /></>);
}

export function Pakistan() {
  return (<><Header /><main>
    <section className="section"><div className="wrap-wide">
      <p className="eyebrow">SMM panel in Pakistan</p>
      <h1 style={{ fontSize: "2.4rem", marginTop: 14, maxWidth: "22ch" }}>Start your own SMM panel in Pakistan — Secure payments ready</h1>
      <p className="sub" style={{ maxWidth: "66ch" }}>Create your panel free, connect a provider, and sell Instagram, TikTok and YouTube services to customers worldwide. Free forever with no commission: 5 panels per email, custom domain, up to 1,000 services, fast support with live chat and all payment gateways. Premium is only $0.99/30 days for unlimited panels and services, no watermark.</p>
      <div className="row" style={{ marginTop: 20 }}>
        <Link className="btn btn-primary btn-lg" href="/signup">Create free panel</Link>
        <Link className="btn btn-lg" href="/panel/demo">View demo panel</Link>
      </div>
      <div className="grid grid-3" style={{ marginTop: 34 }}>
        {([["1 · Create your panel", "Pick a name and theme. Your panel link, landing page and customer login/signup pages are ready in minutes — no coding, no hosting to buy."],
          ["2 · Add services", "Connect a direct provider by API or start from the demo catalogue. Import services and set your own markup per service or per user."],
          ["3 · Take payments", "Add your own payment methods — bank, card, PayPal, crypto or a gateway. None are pre-added. Customers pay you directly; add promo codes and pop-ups to grow."]] as const).map(([t, b]) => (
          <article key={t} className="card"><h2 style={{ fontSize: "1.2rem" }}>{t}</h2><p className="muted" style={{ margin: 0 }}>{b}</p></article>
        ))}
      </div>
      <div className="card" style={{ marginTop: 26 }}>
        <h2 style={{ fontSize: "1.35rem" }}>How the profit works</h2>
        <p className="muted">You buy at provider cost and sell at your price. Example only — real prices depend on your provider:</p>
        <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Service (1,000)</th><th>Provider cost</th><th>Your price</th><th>Your profit</th></tr></thead>
          <tbody>
            <tr><td>Instagram followers</td><td className="tnum">$0.60</td><td className="tnum">$1.50</td><td className="tnum"><strong>$0.90</strong></td></tr>
            <tr><td>TikTok views</td><td className="tnum">$0.20</td><td className="tnum">$0.70</td><td className="tnum"><strong>$0.50</strong></td></tr>
            <tr><td>YouTube subscribers</td><td className="tnum">$3.00</td><td className="tnum">$7.50</td><td className="tnum"><strong>$4.50</strong></td></tr>
          </tbody></table></div>
        <p className="small muted" style={{ marginTop: 10 }}>We take no commission — the profit above is yours. Prices are in USD by default; you can show customers another currency at live rates.</p>
      </div>
      <div style={{ marginTop: 26 }}><PlanCards /><PlanComparison /></div>
      <div className="grid grid-2" style={{ marginTop: 26, alignItems: "start" }}>
        <div className="card"><h2 style={{ fontSize: "1.25rem" }}>Built for phone owners</h2>
          <p className="muted" style={{ margin: 0 }}>Run everything from your phone: approve customer deposits, check orders, answer tickets and edit prices. Your customers get their own login and signup pages, drip-feed, mass orders and an API for resellers.</p></div>
        <div className="card"><h2 style={{ fontSize: "1.25rem" }}>Questions</h2>
          <p className="muted"><strong>Do I need a domain?</strong> No — start on your panel link, or attach your own custom domain any time, free on both plans.</p>
          <p className="muted"><strong>Is there an activation fee?</strong> No. The Free plan is free forever with no commission. Premium ($0.99/30 days) removes the watermark and unlocks unlimited panels and services, IP/country blacklist and priority support. Custom domain is already included free.</p>
          <p className="muted" style={{ margin: 0 }}><strong>Can I sell child panels?</strong> Yes — sell ready sub-panels with your catalogue copied at your markup.</p></div>
      </div>
    </div></section>
  </main><Footer /></>);
}

export function Pricing() {
  return (<><Header /><main className="section"><div className="wrap-wide">
    <span className="eyebrow">Pricing</span>
    <h1 style={{ fontSize: "2.5rem", marginTop: 12 }}>Free forever. Premium $0.99/30 days.</h1>
    <p className="muted" style={{ maxWidth: "66ch", fontSize: "1.05rem" }}>
      Create and set up your panel free and sell from day one — <strong>no commission on either plan</strong>, no activation fee.
      Free includes 5 panels per email, a custom domain, up to 1,000 services, fast support with live chat and all payment gateways.
      Premium adds unlimited panels and services, no watermark, IP/country blacklist and priority support.</p>
    <div style={{ marginTop: 26 }}><PlanCards /></div>
    <PlanComparison />
    <div className="grid grid-3" style={{ marginTop: 22 }}>
      {[[Wallet, "Free means free", "Your panel is live the moment you create it. No trial, no activation top-up and no commission — connect a provider, add payment methods and start selling."],
        [BadgePercent, "No commission, ever", "Your customers pay you directly and you keep it all on both plans. Premium is a flat $0.99/30 days, not a cut of your orders."],
        [ShieldCheck, "No lock-in", "Export transaction history as CSV any time. Upgrade to Premium or stay on Free forever — your customers, orders and data stay yours."]].map(([Icon, t, b]) => (
        <article key={String(t)} className="card"><span className="feature-ic"><Icon size={20} aria-hidden /></span>
          <h3 style={{ margin: "12px 0 6px", fontSize: "1.12rem" }}>{String(t)}</h3>
          <p className="muted" style={{ margin: 0 }}>{String(b)}</p></article>
      ))}
    </div>
    <div className="card" style={{ marginTop: 22 }}>
      <h3 style={{ fontSize: "1.25rem", marginBottom: 10 }}>Optional add-ons</h3>
      <div className="grid grid-2">
        <p className="muted" style={{ margin: 0 }}><strong>Banner — $0.49.</strong> Add a banner to promote offers on your panel.</p>
        <p className="muted" style={{ margin: 0 }}><strong>Notification — $0.19.</strong> Send a notification to your customers.</p>
      </div>
    </div>
  </div></main><Footer /></>);
}

const FAQS: [string, string][] = [
  ["Do I need coding or hosting?", "No. You create the panel here, it opens on your panel link with its own landing page, and we run the servers, database and updates."],
  ["Where do services come from?", "You connect your own SMM provider with its API URL and key, then import its services with your markup. You can also sell custom services you deliver yourself, like logo design or editing."],
  ["How do my customers pay me?", "Money goes to you directly. Add your own methods in Admin → Payment Methods (none are pre-added) and approve proof, or paste your own Stripe, PayPal or NOWPayments keys for gateway checkout with verified-webhook credit. Balance credits exactly once, with fee/bonus/promo rules you set."],
  ["What does the free plan cost?", "Nothing — Free is free forever with no commission. One email gets 5 panels, each with a custom domain, up to 1,000 services, fast support with live chat, all payment gateways + manual methods, announcements, drip-feed, promocodes and the reseller API. Free panels include your own logo and favicon and show a small “Built on SmmBuild” watermark."],
  ["What does Premium add?", "Premium is $0.99/30 days: unlimited panels, unlimited services, custom domain, no watermark, IP/country blacklist and priority support + live chat. Still no commission. Optional add-ons: Banner $0.49 and Notification $0.19."],
  ["Is my panel on a subdomain or a link?", "Today your panel opens on a link: smm-panel-builder.vercel.app/panel/yourname. When the platform owner attaches a domain, the same panel also opens on yourname subdomain with no change from you. You can also connect your own custom domain on Free or Premium."],
  ["Can I use my own domain?", "Yes — custom domain is included on the Free plan and on Premium. Check it on the home page, add it in Admin → Domain, paste the exact DNS records we show, and press Verify. We check the real DNS records before marking it verified."],
  ["What is drip-feed?", "An order split into runs over time — for example 10,000 views in 10 runs of 1,000 every hour. Each run is charged when it starts; you can pause or cancel any time, and it pauses itself if balance runs out."],
  ["Can the same customer join two panels?", "Yes. Each panel has separate accounts, balances and orders, even for the same email address."],
  ["Do you offer APIs?", "Every panel has SMM API v2 (services, balance, add, drip-feed, multi-status/cancel/refill up to 100) plus a separate Tenant Admin API key for stats, wallet, orders and users. Your provider and cost are never exposed to resellers."],
  ["Can I sell child panels or invite managers?", "Yes. Enable Child Panels with your price and markup and customers buy a working sub-panel from their account. Invite managers by email with per-area permissions enforced on the server and audit-logged."],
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
      <div className="spread"><div><strong>Still stuck?</strong><p className="muted" style={{ margin: "4px 0 0" }}>Support replies after registration — include your panel name/link.</p></div>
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
        <li>Admin → Payment Methods: add your own bank/card/PayPal/crypto methods or Stripe/NOWPayments keys, fee/bonus/min/max.</li>
        <li>Admin → Providers: add provider API URL + key, press Test, then Import services with your markup.</li>
        <li>Admin → Pop-ups + Promocodes + Announcements: welcome offer with targeting, schedule and stats.</li>
        <li>Share your panel link (smm-panel-builder.vercel.app/panel/yourname) and approve payments in Payment Methods → Transactions.</li>
      </ol></section>
    <section style={{ marginTop: 34 }}><h2>Subdomains & custom domains</h2>
      <p className="muted">Today every panel opens on its link: <code>smm-panel-builder.vercel.app/panel/yourname</code> (admin at <code>/panel/yourname/admin</code>). Real subdomains switch on automatically when the platform owner attaches a domain — panel owners do not need to do anything. Custom domain is included on Free and Premium: check it on the home page, then open Admin → Domain and follow the guided DNS steps there.</p></section>
    <section style={{ marginTop: 34 }}><h2>Panel API (SMM API v2)</h2>
      <p className="muted">Each panel exposes <code>POST /api/v2</code> on its own domain. On the main site address, add <code>?panel=your-slug</code>. Customers generate their key under Account → API. Send form fields or JSON:</p>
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
        <li>Neither plan takes commission: Free is free forever (5 panels per email, custom domain, up to 1,000 services, watermark shown) and Premium is $0.99/30 days (unlimited panels and services, custom domain, no watermark, IP/country blacklist, priority support). Drip-feed runs charge when each run starts. Child-panel catalogue copies parent prices + markup; child fulfilment is manual unless the child connects a provider.</li>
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
      <p className="muted" style={{ fontSize: "1.05rem" }}>Panel owners: include your panel name/link so we can find your account quickly. Domain help, provider issues, payment questions — send the details and we reply by email.</p>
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
        <BusyBtn busy={busy} busyLabel="Processing Request">Send message</BusyBtn>
      </form>
    </div>
  </div></main><Footer /></>);
}

const LEGAL: Record<string, { title: string; body: string[] }> = {
  terms: { title: "Terms of service", body: [
    "PanelForge provides software to create and run an SMM panel. You are responsible for the services you sell, the providers you connect, and complying with the terms of the social platforms your services relate to.",
    "The Free plan is free forever and neither plan takes commission on your orders. Premium is $0.99/30 days and renews until cancelled; panels may be suspended for non-payment after a grace period, fraud, or abuse. Free panels display a “Built on SmmBuild” watermark.",
    "The platform owner may access tenant panels for support, abuse investigation and legal compliance. Such access is logged in an audit trail. Passwords are hashed and can never be viewed, only reset.",
    "Do not sell illegal services, impersonate brands, or use the platform for spam that breaks the law in your country. Panels that do may be suspended with an appeal ticket."] },
  privacy: { title: "Privacy policy", body: [
    "We store account details, panel settings, orders, wallet ledger entries, tickets and login/session records needed to run your panel and prevent fraud.",
    "Provider API keys are encrypted at rest. Customer API keys and passwords are hashed. Payment proofs you submit are visible to your panel admin for verification.",
    "We do not sell personal data. Live currency rates are fetched without sending your personal data. Panel owners may add their own analytics (Google Analytics / Meta Pixel) to their landing page.",
    "You may request export or deletion of your account data through support. Financial ledger records may be retained where the law requires."] },
  refund: { title: "Refund policy", body: [
    "Customer balances: if an order is canceled or partially delivered, the undelivered amount returns to the customer wallet automatically, exactly once. Drip-feed runs that have not started are never charged.",
    "Deposits that were approved in error can be reversed by the panel admin with a ledger reason. Unused balance withdrawal is arranged with your panel admin, since payments go directly to them.",
    "Platform plans: the Premium monthly fee ($0.99) is refundable within 7 days if the panel made no completed sales in that period."] },
};
export function Legal({ doc }: { doc: string }) {
  const page = LEGAL[doc] ?? LEGAL.terms;
  return (<><Header /><main className="section"><div className="wrap" style={{ maxWidth: 840 }}>
    <h1 style={{ fontSize: "2.5rem", marginBottom: 18 }}>{page.title}</h1>
    {page.body.map((p) => <p key={p.slice(0, 24)} className="muted" style={{ marginBottom: 14 }}>{p}</p>)}
    <p className="small muted">Last updated 26 December 2026. Questions: <Link href="/contact">contact us</Link>.</p>
  </div></main><Footer /></>);
}
