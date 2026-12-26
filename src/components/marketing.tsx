"use client";
import Link from "next/link";
import { useState } from "react";
import { Store, Wallet, Plug, Palette, Globe, ShieldCheck, Ticket, Code2, ArrowRight, Check } from "lucide-react";
import { Header, Footer, api, useLoad, useMsg, Field, Loading, money, type R } from "./ui";
import { THEMES } from "@/lib/themes";

const FEATURES = [
  [Store, "Your own storefront", "Customers register on your panel, add funds and order. You set the name, colours, theme and prices."],
  [Plug, "Connect any provider", "Paste a provider API URL and key, import thousands of services, and set your markup once. Orders submit automatically."],
  [Wallet, "Wallet that adds up", "Every deposit, order and refund is written to an append-only ledger. Balances can never go below zero, even with parallel orders."],
  [Palette, "Six original themes", "Each theme has light and dark mode and works on phone and desktop. Preview them live before you publish."],
  [Globe, "Subdomain + custom domain", "Start on yourname subdomain in minutes. Connect your own domain later with guided DNS records."],
  [Ticket, "Payments your customers use", "Easypaisa, JazzCash, bank transfer and manual crypto with proof review — plus coupons and referrals."],
  [Code2, "Reseller API", "Every panel exposes a standard SMM API v2 endpoint so other panels can buy from you. Provider and cost stay hidden."],
  [ShieldCheck, "Isolated by design", "Each panel's customers, orders and money are scoped to that panel on the server. The same email can join different panels separately."],
] as const;

export function Home() {
  return (<>
    <Header />
    <main>
      <section className="hero"><div className="wrap grid grid-2" style={{ alignItems: "center" }}>
        <div>
          <span className="chip chip-accent">No coding needed</span>
          <h1 style={{ marginTop: 14 }}>Open your own SMM panel this evening.</h1>
          <p className="lead">Pick a name, choose a theme, connect a provider and start selling followers, likes and views under your own brand. Customers, wallet, orders and support are built in.</p>
          <div className="row" style={{ marginTop: 22 }}>
            <Link className="btn btn-primary" href="/signup">Create your panel <ArrowRight size={17} aria-hidden /></Link>
            <Link className="btn" href="/panel/demo">See a live demo panel</Link>
          </div>
          <p className="small muted" style={{ marginTop: 14 }}>Free plan: 5% commission only on completed orders. No sale, no fee.</p>
        </div>
        <div className="preview" aria-label="Preview of a customer panel">
          <div className="preview-bar"><span className="dot" /><span className="dot" /><span className="dot" /><span style={{ marginInlineStart: 8 }}>yourpanel — customer dashboard</span></div>
          <div style={{ padding: 20, display: "grid", gap: 14 }}>
            <div className="grid grid-3">
              {[["Balance", "$24.50"], ["Spent", "$131.20"], ["Orders", "48"]].map(([k, v]) => (
                <div key={k} className="card" style={{ padding: 14 }}><div className="small muted">{k}</div><div className="stat-num" style={{ fontSize: "1.3rem" }}>{v}</div></div>
              ))}
            </div>
            {[["Instagram Followers — Real-looking", "1,000 × $2.80 / 1000", "completed"], ["TikTok Views", "10,000 × $0.35 / 1000", "in progress"], ["YouTube Views — Retention", "2,000 × $4.20 / 1000", "pending"]].map(([name, detail, st]) => (
              <div key={name} className="spread" style={{ borderBottom: "1px solid var(--line)", paddingBottom: 10 }}>
                <div><strong>{name}</strong><div className="small muted tnum">{detail}</div></div>
                <span className={`chip ${st === "completed" ? "chip-ok" : "chip-warn"}`}>{st}</span>
              </div>
            ))}
            <Link className="btn btn-primary" href="/signup">This could be your panel</Link>
          </div>
        </div>
      </div></section>

      <section className="section" style={{ background: "var(--surface)", borderBlock: "1px solid var(--line)" }}>
        <div className="wrap">
          <h2>Everything a panel needs, nothing to install</h2>
          <p className="muted" style={{ maxWidth: "62ch" }}>One account gives you the shop, the admin panel and the API. You bring a provider and a way to get paid; we handle the rest.</p>
          <div className="grid grid-3" style={{ marginTop: 26 }}>
            {FEATURES.map(([Icon, title, body]) => (
              <article key={title} className="card">
                <span className="logo-mark" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}><Icon size={19} aria-hidden /></span>
                <h3 style={{ margin: "12px 0 6px", fontSize: "1.15rem" }}>{title}</h3>
                <p className="muted" style={{ margin: 0 }}>{body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section"><div className="wrap">
        <h2>From signup to first sale</h2>
        <div className="grid grid-3" style={{ marginTop: 22 }}>
          {[["1. Name your panel", "Choose a subdomain, theme and colours in the creation wizard. Your panel is live the moment you publish."],
            ["2. Add services & payments", "Import services from your provider with your markup, and add your Easypaisa, JazzCash or bank details."],
            ["3. Share your link", "Customers register, add funds and order. You approve payments, watch profit, and answer tickets from one admin panel."]].map(([t, b]) => (
            <article key={t} className="card"><h3 style={{ fontSize: "1.15rem", marginBottom: 6 }}>{t}</h3><p className="muted" style={{ margin: 0 }}>{b}</p></article>
          ))}
        </div>
        <div className="card" style={{ marginTop: 22 }}>
          <div className="spread">
            <div><h3 style={{ fontSize: "1.3rem" }}>Start free. Pay only when you earn.</h3>
            <p className="muted" style={{ margin: "6px 0 0" }}>Free plan takes 5% of completed orders. Upgrade any time for 0% commission and a custom domain.</p></div>
            <Link className="btn btn-primary" href="/pricing">See pricing</Link>
          </div>
        </div>
      </div></section>
    </main>
    <Footer />
  </>);
}

export function Features() {
  return (<><Header /><main className="section"><div className="wrap">
    <h1 style={{ fontSize: "2.4rem" }}>Features</h1>
    <p className="muted" style={{ maxWidth: "64ch" }}>Built for panel owners in Pakistan and everywhere else: local payment methods, PKR display, Urdu-friendly support flow, and a wallet you can audit line by line.</p>
    <div className="grid grid-2" style={{ marginTop: 26 }}>
      {FEATURES.map(([Icon, title, body]) => (
        <article key={title} className="card"><span className="logo-mark" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}><Icon size={19} aria-hidden /></span>
          <h2 style={{ fontSize: "1.3rem", margin: "12px 0 6px" }}>{title}</h2><p className="muted" style={{ margin: 0 }}>{body}</p></article>
      ))}
      <article className="card"><h2 style={{ fontSize: "1.3rem", marginBottom: 6 }}>Also included</h2>
        <ul className="muted" style={{ margin: 0, paddingInlineStart: 18, display: "grid", gap: 6 }}>
          <li>Mass orders, refill and cancel where the provider supports them</li>
          <li>Custom services you fulfil yourself — design, editing, digital products</li>
          <li>Coupons, referrals, announcements and support tickets</li>
          <li>Multi-currency display with live exchange rates (PKR, INR, AED and more)</li>
          <li>Light and dark mode, mobile bottom navigation, desktop sidebar</li>
          <li>In-app notifications for orders, payments and tickets</li>
        </ul></article>
    </div>
  </div></main><Footer /></>);
}

export function Themes() {
  const [dark, setDark] = useState(false);
  return (<><Header /><main className="section"><div className="wrap">
    <div className="spread"><div><h1 style={{ fontSize: "2.4rem" }}>Themes</h1>
      <p className="muted">Six original themes. Every panel can switch theme and accent colour any time from admin settings.</p></div>
      <button className="btn" onClick={() => setDark(!dark)}>{dark ? "Preview light" : "Preview dark"}</button></div>
    <div className="grid grid-3" style={{ marginTop: 24 }}>
      {THEMES.map((t) => (
        <article key={t.slug} className="theme-card">
          <div className="theme-swatch" style={{ background: dark ? "#171d18" : t.paper, color: dark ? "#e8ede7" : t.ink, fontFamily: t.font }}>
            <strong style={{ fontSize: "1.2rem" }}>{t.name} Panel</strong>
            <span className="small" style={{ opacity: .75 }}>Balance $24.50 · 48 orders</span>
            <span className="chip" style={{ background: t.accent, color: "#fff", borderColor: "transparent", alignSelf: "flex-start", borderRadius: t.radius }}>New order</span>
          </div>
          <div style={{ padding: 18 }}>
            <h2 style={{ fontSize: "1.25rem" }}>{t.name}</h2>
            <p className="muted" style={{ margin: "6px 0 14px" }}>{t.blurb}</p>
            <Link className="btn btn-sm" href={`/signup?theme=${t.slug}`}>Use {t.name}</Link>
          </div>
        </article>
      ))}
    </div>
  </div></main><Footer /></>);
}

export function Pricing() {
  const { data, error } = useLoad("/api/plans");
  return (<><Header /><main className="section"><div className="wrap">
    <h1 style={{ fontSize: "2.4rem" }}>Pricing</h1>
    <p className="muted" style={{ maxWidth: "62ch" }}>Start free and pay commission only on completed orders. Upgrade when the commission costs more than the plan.</p>
    {error && <div className="toast toast-err">{error}</div>}
    {!data && !error && <Loading label="Loading plans…" />}
    <div className="grid grid-3" style={{ marginTop: 24 }}>
      {(data?.plans ?? []).map((p: R) => (
        <article key={p.id} className="card" style={p.id === "growth" ? { borderColor: "var(--accent)", borderWidth: 2 } : undefined}>
          <h2 style={{ fontSize: "1.4rem" }}>{p.name}</h2>
          <p style={{ margin: "10px 0" }}><span className="stat-num">{Number(p.price_usd) === 0 ? "Free" : `${money(p.price_usd)}`}</span>
            {Number(p.price_usd) > 0 && <span className="muted"> / month</span>}</p>
          <p className="muted">{Number(p.commission_pct) > 0 ? `${Number(p.commission_pct)}% commission on completed orders` : "0% commission"}</p>
          <ul style={{ paddingInlineStart: 0, listStyle: "none", display: "grid", gap: 8, margin: "14px 0 20px" }}>
            {String(p.features).split(", ").map((f: string) => <li key={f} className="row" style={{ alignItems: "flex-start" }}><Check size={17} aria-hidden style={{ color: "var(--accent)", marginTop: 3 }} />{f}</li>)}
          </ul>
          <Link className={`btn ${p.id === "growth" ? "btn-primary" : ""}`} href="/signup">Start with {p.name}</Link>
        </article>
      ))}
    </div>
    <p className="small muted" style={{ marginTop: 18 }}>Plan changes are applied by the platform owner after payment confirmation. Your panel keeps working on the free plan until then — nothing is locked behind a surprise paywall.</p>
  </div></main><Footer /></>);
}

const FAQS: [string, string][] = [
  ["Do I need coding or hosting?", "No. You create the panel here, it opens on a subdomain instantly, and we run the servers, database and updates."],
  ["Where do services come from?", "You connect your own SMM provider with its API URL and key, then import its services with your markup. You can also sell custom services you deliver yourself, like logo design."],
  ["How do my customers pay me?", "Money goes to you directly. Add your Easypaisa, JazzCash, bank or crypto details; customers submit proof and you approve it in admin. The balance credits exactly once."],
  ["What does the free plan cost?", "5% commission on completed orders, recorded in your platform balance. If an order is canceled or refunded, no commission is taken."],
  ["Can I use my own domain?", "Yes. Add the domain in admin, paste the DNS records we show you, and press Verify. We check the real DNS records before marking it verified."],
  ["Can the same customer join two panels?", "Yes. Each panel has separate accounts, balances and orders, even for the same email address."],
  ["Do you offer a reseller API?", "Every panel has a standard SMM API v2 endpoint. Customers generate a key in their account and can order programmatically. Your provider and cost are never exposed."],
  ["What if a provider order times out?", "The order is marked needs review and is never resent automatically, so you cannot be charged twice by accident. You check the provider, then complete, cancel or refund from admin."],
];
export function Faq() {
  return (<><Header /><main className="section"><div className="wrap" style={{ maxWidth: 820 }}>
    <h1 style={{ fontSize: "2.4rem", marginBottom: 20 }}>Questions, answered plainly</h1>
    <div style={{ display: "grid", gap: 12 }}>
      {FAQS.map(([q, a]) => <details key={q} className="faq"><summary>{q}</summary><p className="muted" style={{ margin: "10px 0 0" }}>{a}</p></details>)}
    </div>
  </div></main><Footer /></>);
}

export function Docs() {
  return (<><Header /><main className="section"><div className="wrap" style={{ maxWidth: 880 }}>
    <h1 style={{ fontSize: "2.4rem" }}>Docs &amp; API</h1>
    <section style={{ marginTop: 26 }}><h2>Launch checklist</h2>
      <ol className="muted" style={{ display: "grid", gap: 8, paddingInlineStart: 20 }}>
        <li>Create your account and publish your panel from the wizard.</li>
        <li>Open your panel admin → Settings: add payment details (Easypaisa / JazzCash / bank), announcement and WhatsApp number.</li>
        <li>Admin → Providers: add your provider API URL + key, press Test, then Import services with your markup.</li>
        <li>Share your panel link. Approve customer payments in Admin → Payments.</li>
        <li>Optional: connect a custom domain in Admin → Settings → Domain.</li>
      </ol></section>
    <section style={{ marginTop: 30 }}><h2>Panel API (SMM API v2)</h2>
      <p className="muted">Each panel exposes <code>POST /api/v2</code> on its own domain. On a shared domain, add <code>?panel=your-slug</code>. Customers generate their key under Account → API key. Send form fields or JSON:</p>
      <pre>{`POST /api/v2?panel=your-slug
key=YOUR_KEY&action=services
key=YOUR_KEY&action=balance
key=YOUR_KEY&action=add&service=SERVICE_ID&link=https://…&quantity=1000
key=YOUR_KEY&action=status&order=ORDER_ID
key=YOUR_KEY&action=refill&order=ORDER_ID
key=YOUR_KEY&action=cancel&order=ORDER_ID`}</pre>
      <p className="muted">Prices are server-calculated in USD. Add an <code>idempotency_key</code> to <code>add</code> so a retried request never creates a second order or charge.</p></section>
    <section style={{ marginTop: 30 }}><h2>Money rules</h2>
      <ul className="muted" style={{ display: "grid", gap: 8, paddingInlineStart: 18 }}>
        <li>Balances are stored in USD; other currencies are display conversions at live rates.</li>
        <li>Every balance change writes a ledger entry with before/after amounts.</li>
        <li>Refunds happen exactly once, even if cancel is pressed twice.</li>
        <li>Commission is taken only when an order completes.</li>
      </ul></section>
  </div></main><Footer /></>);
}

export function Contact() {
  const { ok, err, node } = useMsg();
  const [form, setForm] = useState({ name: "", email: "", subject: "", message: "" });
  const [busy, setBusy] = useState(false);
  return (<><Header /><main className="section"><div className="wrap" style={{ maxWidth: 640 }}>
    <h1 style={{ fontSize: "2.4rem", marginBottom: 8 }}>Contact us</h1>
    <p className="muted">Panel owners: include your panel subdomain so we can find your account quickly.</p>
    {node}
    <form className="card" style={{ marginTop: 18 }} onSubmit={async (e) => {
      e.preventDefault(); setBusy(true);
      try { const r = await api("/api/contact", form); ok(r.message); setForm({ name: "", email: "", subject: "", message: "" }); }
      catch (ex) { err(ex); } finally { setBusy(false); }
    }}>
      <Field label="Your name"><input className="input" name="name" autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></Field>
      <Field label="Email"><input className="input" name="email" type="email" autoComplete="email" spellCheck={false} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></Field>
      <Field label="Subject"><input className="input" name="subject" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} placeholder="Example: custom domain help…" /></Field>
      <Field label="Message"><textarea className="input" name="message" value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} required /></Field>
      <button className="btn btn-primary" disabled={busy}>{busy ? "Sending…" : "Send message"}</button>
    </form>
  </div></main><Footer /></>);
}

const LEGAL: Record<string, { title: string; body: string[] }> = {
  terms: { title: "Terms of service", body: [
    "PanelForge provides software to create and run an SMM panel. You are responsible for the services you sell, the providers you connect, and complying with the terms of the social platforms your services relate to.",
    "On commission plans, the stated percentage is deducted from your platform balance when an order completes. Monthly plans renew until cancelled; panels may be suspended for non-payment after a grace period, fraud, or abuse.",
    "The platform owner may access tenant panels for support, abuse investigation and legal compliance. Such access is logged in an audit trail. Passwords are hashed and can never be viewed, only reset.",
    "Do not sell illegal services, impersonate brands, or use the platform for spam that breaks the law in your country. Panels that do may be suspended with an appeal ticket."] },
  privacy: { title: "Privacy policy", body: [
    "We store account details, panel settings, orders, wallet ledger entries, tickets and login/session records needed to run your panel and prevent fraud.",
    "Provider API keys are encrypted at rest. Customer API keys and passwords are hashed. Payment proofs you submit are visible to your panel admin for verification.",
    "We do not sell personal data. Currency rates are fetched from open.er-api.com (ExchangeRate-API) without sending your data.",
    "You may request export or deletion of your account data through support. Financial ledger records may be retained where the law requires."] },
  refund: { title: "Refund policy", body: [
    "Customer balances: if an order is canceled or partially delivered, the undelivered amount returns to the customer wallet automatically, exactly once.",
    "Deposits that were approved in error can be reversed by the panel admin with a ledger reason. Unused balance withdrawal is arranged with your panel admin, since payments go directly to them.",
    "Platform plans: monthly fees are refundable within 7 days if the panel made no completed sales in that period. Commission on completed orders is not refundable."] },
};
export function Legal({ doc }: { doc: string }) {
  const page = LEGAL[doc] ?? LEGAL.terms;
  return (<><Header /><main className="section"><div className="wrap" style={{ maxWidth: 820 }}>
    <h1 style={{ fontSize: "2.4rem", marginBottom: 18 }}>{page.title}</h1>
    {page.body.map((p) => <p key={p.slice(0, 24)} className="muted" style={{ marginBottom: 14 }}>{p}</p>)}
    <p className="small muted">Last updated 26 December 2026. Questions: <Link href="/contact">contact us</Link>.</p>
  </div></main><Footer /></>);
}
