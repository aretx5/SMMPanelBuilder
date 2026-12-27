"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { LayoutDashboard, Plus, Store, ShieldCheck, Users, CreditCard, ScrollText, ExternalLink, Settings2, Wallet, Trophy, Megaphone, Ban, Eye, EyeOff } from "lucide-react";
import { Header, Footer, Shell, api, action, useLoad, useMsg, Field, Loading, Empty, StatusChip, money, dateStr, ThemePreview, BusyBtn, CopyBtn, Logo, ThemeToggle, Spinner, Collapsible, PageHead, downloadCsv, ImpersonationBanner, Pager, askConfirm, notify, type R } from "./ui";
import { THEMES, CURRENCIES, CURRENCY_OPTIONS, LANGUAGES, LANDING_LAYOUTS, themeBySlug } from "@/lib/themes";


const isPremiumPanel = (t: R) => (t?.is_premium === true || t?.is_premium === 1 || t?.is_premium === "true")
  && !(t?.premium_until && new Date(String(t.premium_until)).getTime() <= Date.now());
const FREE_FEATURES = ["5 panels per email", "Up to 1,000 services per panel", "Custom domain included",
  "Your own logo, favicon & share image", "All payment gateways + manual methods",
  "Fast support + live chat", "“Built on SmmBuild” watermark"];
const PREMIUM_FEATURES = ["Unlimited panels", "Unlimited services", "Custom domain included",
  "Your own logo, favicon & share image", "No watermark — “Built on SmmBuild” removed",
  "IP / country blacklist", "Priority support + live chat"];

function PasswordField({ label, value, onChange, autoComplete, hint }: {
  label: string; value: string; onChange: (v: string) => void; autoComplete: string; hint?: string;
}) {
  const [show, setShow] = useState(false);
  return <Field label={label} hint={hint}><span className="pill-field">
    <input className="input pf6-input" type={show ? "text" : "password"} name="password" autoComplete={autoComplete}
      required minLength={autoComplete === "new-password" ? 8 : undefined} value={value} onChange={(e) => onChange(e.target.value)} />
    <button type="button" className="pill-field-icon" aria-label={show ? "Hide password" : "Show password"} onClick={() => setShow(!show)}>
      {show ? <EyeOff size={19} aria-hidden /> : <Eye size={19} aria-hidden />}
    </button></span></Field>;
}

export function Login({ ownerOnly = false }: { ownerOnly?: boolean } = {}) {
  const { err, node } = useMsg();
  const [form, setForm] = useState({ email: "", password: "", totpCode: "" });
  const [challenge, setChallenge] = useState("");
  const [busy, setBusy] = useState(false);
  const { data } = useLoad("/api/me");
  return (<main className="pf6-auth"><div className="auth-wrap pf6-auth-wrap"><div className="auth-card pf6-auth-card">
    <div className="auth-form pf6-auth-form">
    <div className="pf6-auth-top"><Logo /><ThemeToggle /></div>
    <h1 style={{ fontSize: "2rem", marginBottom: 8 }}>{ownerOnly ? "Owner log in" : "Log in"}</h1>
    <p className="muted">{ownerOnly
      ? "Platform owner only. Panel owners use the normal log in page."
      : "Panel owners log in here. Customers log in on their panel's own page."}</p>
    {node}
    {data?.demo && (ownerOnly
      ? <div className="toast"><strong>Demo mode.</strong> Owner demo: <code>owner@panelforge.local</code> / <code>Owner123!</code>. Demo data resets when the server restarts.</div>
      : <div className="toast"><strong>Demo mode.</strong> Try <code>tenant@demo.local</code> / <code>Tenant123!</code>. Demo data resets when the server restarts.</div>)}
    {challenge ? <form onSubmit={async (e) => {
      e.preventDefault(); setBusy(true);
      try { const r = await api("/api/auth/login", { challenge, totpCode: form.totpCode });
        if (ownerOnly && r.user.role !== "owner") {
          await api("/api/auth/logout", {}).catch(() => null);
          throw new Error("This log in is for the platform owner only. Panel owners log in at /login.");
        }
        location.href = r.user.role === "owner" ? "/owner" : "/dashboard"; }
      catch (ex) { err(ex); setBusy(false); }
    }}>
      <h2 style={{ fontSize: "1.35rem", marginBottom: 6 }}>Two-factor authentication</h2>
      <p className="muted">Enter the 6-digit code from your authenticator app to finish logging in.</p>
      <Field label="Authenticator code"><input className="input pf6-input" name="totpCode" inputMode="numeric" autoComplete="one-time-code" required autoFocus value={form.totpCode} onChange={(e) => setForm({ ...form, totpCode: e.target.value })} placeholder="123456…" /></Field>
      <button className="pf6-btn pf6-btn-primary pf6-auth-btn" disabled={busy}>{busy ? <><Spinner /> Processing Request</> : "Verify & log in"}</button>
      <p className="small muted" style={{ marginTop: 14 }}><button type="button" className="btn btn-sm"
        onClick={() => { setChallenge(""); setForm({ ...form, totpCode: "" }); }}>Back to email & password</button></p>
    </form> : <form onSubmit={async (e) => {
      e.preventDefault(); setBusy(true);
      try { const r = await api("/api/auth/login", { email: form.email, password: form.password });
        if (r.requires2fa) { setChallenge(r.challenge); setBusy(false); }
        else if (ownerOnly && r.user.role !== "owner") {
          await api("/api/auth/logout", {}).catch(() => null);
          throw new Error("This log in is for the platform owner only. Panel owners log in at /login.");
        }
        else location.href = ownerOnly ? "/owner" : r.user.role === "owner" ? "/owner" : "/dashboard"; }
      catch (ex) { err(ex); setBusy(false); }
    }}>
      <Field label="Email"><input className="input pf6-input" type="email" name="email" autoComplete="email" spellCheck={false} required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
      <PasswordField label="Password" autoComplete="current-password" value={form.password} onChange={(v) => setForm({ ...form, password: v })} />
      <button className="pf6-btn pf6-btn-primary pf6-auth-btn" disabled={busy}>{busy ? <><Spinner /> Processing Request</> : ownerOnly ? "Log in as owner" : "Log in"}</button>
      {ownerOnly
        ? <p className="small muted" style={{ marginTop: 14 }}>Panel owner? <Link href="/login"><strong>Use the normal log in</strong></Link>.</p>
        : <><p className="small muted" style={{ marginTop: 14 }}>Forgot your password? <Link href="/forgot-password"><strong>Reset it here</strong></Link>.</p>
          <p className="small muted">No account yet? <Link href="/signup"><strong>Create your panel free</strong></Link></p></>}
    </form>}
    </div></div></div></main>);
}

export function Signup() {
  const { err, node } = useMsg();
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [busy, setBusy] = useState(false);
  return (<main className="pf6-auth"><div className="auth-wrap pf6-auth-wrap"><div className="auth-card pf6-auth-card">
    <div className="auth-form pf6-auth-form">
    <div className="pf6-auth-top"><Logo /><ThemeToggle /></div>
    <h1 style={{ fontSize: "2rem", marginBottom: 8 }}>Create your account</h1>
    <p className="muted">One account, then the wizard builds your panel in about a minute.</p>
    {node}
    <form onSubmit={async (e) => {
      e.preventDefault(); setBusy(true);
      try {
        await api("/api/auth/signup", form);
        const theme = new URLSearchParams(location.search).get("theme");
        location.href = theme ? `/create-panel?theme=${theme}` : "/create-panel";
      } catch (ex) { err(ex); setBusy(false); }
    }}>
      <Field label="Your name"><input className="input pf6-input" name="name" autoComplete="name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Example: Ahmed Raza…" /></Field>
      <Field label="Email"><input className="input pf6-input" type="email" name="email" autoComplete="email" spellCheck={false} required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
      <PasswordField label="Password" hint="At least 8 characters." autoComplete="new-password" value={form.password} onChange={(v) => setForm({ ...form, password: v })} />
      <button className="pf6-btn pf6-btn-primary pf6-auth-btn" disabled={busy}>{busy ? <><Spinner /> Processing Request</> : "Create account & build panel"}</button>
      <p className="small muted" style={{ marginTop: 14 }}>Already have an account? <Link href="/login"><strong>Log in</strong></Link>. By signing up you accept the <Link href="/legal/terms">Terms</Link> and <Link href="/legal/privacy">Privacy policy</Link>.</p>
    </form>
    </div></div></div></main>);
}

export function ForgotPassword() {
  return (<main className="pf6-auth"><div className="auth-wrap pf6-auth-wrap"><div className="auth-card pf6-auth-card">
    <div className="auth-form pf6-auth-form">
    <div className="pf6-auth-top"><Logo /><ThemeToggle /></div>
    <h1 style={{ fontSize: "2rem", marginBottom: 8 }}>Forgot password</h1>
    <p className="muted">Contact support with your account email and we will reset your password after verifying it.</p>
    <Link className="pf6-btn pf6-btn-primary pf6-auth-btn" href="/contact" style={{ display: "grid", placeItems: "center", textDecoration: "none" }}>Contact support</Link>
    <p className="small muted" style={{ marginTop: 14 }}>Remembered it? <Link href="/login"><strong>Log in</strong></Link></p>
    </div></div></div></main>);
}

export function CreatePanel() {
  const { ok, err, node } = useMsg();
  const [form, setForm] = useState(() => {
    const t = typeof location !== "undefined" ? new URLSearchParams(location.search).get("theme") : null;
    const theme = THEMES.find((x) => x.slug === t);
    return { name: "", slug: "", theme: theme?.slug ?? "harbour", accent: theme?.accent ?? "#0f766e", landingLayout: theme?.landing ?? "classic", language: "en", currency: "USD" };
  });
  const [slugState, setSlugState] = useState<{ available: boolean; reason?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [darkPrev, setDarkPrev] = useState(false);
  const stats = useLoad("/api/platform-stats");
  const wantedDomain = typeof location !== "undefined"
    ? new URLSearchParams(location.search).get("domain") || "" : "";
  useEffect(() => {
    if (!form.slug) return;
    const timer = setTimeout(async () => {
      try { setSlugState(await api(`/api/slug-check?slug=${encodeURIComponent(form.slug)}`) as { available: boolean; reason?: string }); } catch { setSlugState(null); }
    }, 350);
    return () => clearTimeout(timer);
  }, [form.slug]);
  const theme = THEMES.find((t) => t.slug === form.theme) ?? THEMES[1];
  return (<><Header /><main className="section"><div className="wrap">
    <h1 style={{ fontSize: "2.2rem", marginBottom: 8 }}>Build your panel</h1>
    <p className="muted" style={{ maxWidth: "60ch" }}>Name it, pick the address customers will visit, choose a look. You can change everything later in admin settings.</p>
        {node}
    {wantedDomain && <div className="toast" style={{ marginTop: 16 }}>
          <strong>Custom domain: {wantedDomain}</strong> — included free. Publish your panel, then
          attach this domain in Admin → Domain with the guided DNS records.</div>}
    <div className="grid grid-2" style={{ marginTop: 20, alignItems: "start" }}>
      <form className="card" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true);
        try {
          const r = await api("/api/panels", form);
          ok(`Panel published — your address is ${r.panel.address}. Opening admin…`);
          setTimeout(() => { location.href = wantedDomain
            ? `/panel/${r.panel.slug}/admin?tab=domain&domain=${encodeURIComponent(wantedDomain)}`
            : `/panel/${r.panel.slug}/admin`; }, 700);
        } catch (ex) { err(ex); setBusy(false); }
      }}>
        <Field label="Panel name"><input className="input" name="panel-name" required value={form.name} onChange={(e) => {
          const name = e.target.value;
          setForm((f) => ({ ...f, name, slug: f.slug || name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) }));
        }} placeholder="Example: BoostBazaar…" /></Field>
        <Field label="Subdomain" hint={form.slug && slugState ? (slugState.available ? `✓ ${form.slug}.${stats.data?.baseDomain || "smm-panel-builder.vercel.app/panel"} is available` : slugState.reason) : "3–30 lowercase letters, numbers or hyphens. This becomes your panel address."}>
          <div className="row" style={{ flexWrap: "nowrap" }}>
            <input className="input" name="slug" spellCheck={false} autoComplete="off" required value={form.slug}
              onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") })} placeholder="yourpanel…" />
            <span className="chip" style={{ whiteSpace: "nowrap" }}>.{stats.data?.baseDomain || "smm-panel-builder.vercel.app/panel"}</span>
          </div>
        </Field>
        {!stats.data?.baseDomain && <div className="toast">Your panel address: <strong>smm-panel-builder.vercel.app/panel/{form.slug || "yourpanel"}</strong> — live instantly. Attach your own domain later for a true subdomain, same panel, same data.</div>}
        <Field label="Theme — changes layout, not just colour">
          <div className="grid grid-2" style={{ gap: 12 }}>
            {THEMES.map((t) => (
              <button type="button" key={t.slug} aria-pressed={form.theme === t.slug}
                className="card" style={{ padding: 12, textAlign: "start", cursor: "pointer", outline: form.theme === t.slug ? `3px solid ${t.accent}` : "none" }}
                onClick={() => setForm({ ...form, theme: t.slug, accent: t.accent, landingLayout: t.landing })}>
                <ThemePreview theme={t} name={form.name || "Your Panel"} compact dark={darkPrev} />
                <strong style={{ display: "block", marginTop: 9 }}>{t.name}</strong>
                <span className="small muted">{t.layout} · {t.landing} landing · {t.density}</span>
              </button>
            ))}
          </div>
        </Field>
        <Field label="Landing page layout">
          <div className="grid grid-2" style={{ gap: 10 }}>
            {LANDING_LAYOUTS.map((l) => (
              <label key={l.slug} className="card card-flat" style={{ padding: 12, display: "flex", gap: 10, cursor: "pointer",
                outline: form.landingLayout === l.slug ? "3px solid var(--accent)" : "none" }}>
                <input type="radio" name="landingLayout" checked={form.landingLayout === l.slug}
                  onChange={() => setForm({ ...form, landingLayout: l.slug })} />
                <span><strong className="small">{l.name}</strong><span className="small muted" style={{ display: "block" }}>{l.blurb}</span></span>
              </label>
            ))}
          </div>
        </Field>
        <div className="grid grid-3">
          <Field label="Accent colour"><input className="input" type="color" name="accent" value={form.accent} onChange={(e) => setForm({ ...form, accent: e.target.value })} style={{ padding: 4, height: 44 }} /></Field>
          <Field label="Language"><select className="input" name="language" value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })}>
{LANGUAGES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select></Field>
          <Field label="Display currency"><select className="input" name="currency" value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })}>
            {CURRENCY_OPTIONS.map(([c, name]) => <option key={c} value={c}>{c} — {name}</option>)}</select></Field>
        </div>
        <button className="btn btn-primary" style={{ width: "100%" }} disabled={busy || slugState?.available === false}>{busy ? "Publishing…" : "Publish my panel"}</button>
      </form>
      <div>
        <div className="spread" style={{ marginBottom: 12 }}>
          <strong>Live preview</strong>
          <div className="row">
            {(["desktop", "mobile"] as const).map((d) => (
              <button key={d} type="button" className={`btn btn-sm${device === d ? " btn-dark" : ""}`} onClick={() => setDevice(d)}>{d === "desktop" ? "Desktop" : "Mobile"}</button>
            ))}
            <button type="button" className={`btn btn-sm${darkPrev ? " btn-dark" : ""}`} onClick={() => setDarkPrev(!darkPrev)}>{darkPrev ? "Dark" : "Light"}</button>
          </div>
        </div>
        <div className="preview" aria-label="Live preview" style={{ maxWidth: device === "mobile" ? 390 : undefined, marginInline: device === "mobile" ? "auto" : undefined }}>
          <div className="preview-bar"><span className="dot" /><span className="dot" /><span className="dot" />
            <span style={{ marginInlineStart: 8 }}>{form.slug || "yourpanel"}.{stats.data?.baseDomain || "smm-panel-builder.vercel.app/panel"}</span></div>
          <div style={{ padding: 14, background: darkPrev ? "#10160f" : theme.paper }}>
            <ThemePreview theme={theme} accent={form.accent} name={form.name || "Your Panel"} dark={darkPrev} />
            <div style={{ padding: "16px 4px 4px", color: darkPrev ? "#e9efe9" : theme.ink, fontFamily: theme.font }}>
              <strong style={{ fontFamily: theme.headingFont, fontSize: "1.3rem" }}>Grow your accounts with {form.name || "your panel"}</strong>
              <p className="small" style={{ opacity: .75, margin: "6px 0 0" }}>
                {LANDING_LAYOUTS.find((l) => l.slug === form.landingLayout)?.name} landing · real services &amp; prices · customer deposits · drip-feed · support tickets.
              </p>
            </div>
          </div>
        </div>
        <div className="card" style={{ marginTop: 16 }}>
          <h3 style={{ fontSize: "1.1rem", marginBottom: 8 }}>What you get</h3>
          <ul className="muted small" style={{ paddingInlineStart: 18, display: "grid", gap: 5, margin: 0 }}>
            <li>5 free panels per email, custom domain included on Free &amp; Premium</li>
            <li>Your own subdomain + landing page customers register on</li>
            <li>Provider import with markup, or custom services</li>
            <li>your own payment methods with bonuses</li>
            <li>Drip-feed, promocodes, pop-ups, announcements, reseller API</li>
          </ul>
        </div>
      </div>
    </div>
  </div></main><Footer /></>);
}

export function Dashboard() {
  const { data, error } = useLoad("/api/me");
  const [tab, setTab] = useState("panels");
  const [page, setPage] = useState(0);
  if (error) return <main className="wrap section"><div className="toast toast-err">{error}</div><Link className="btn" href="/login">Log in</Link></main>;
  if (!data) return <main className="wrap section"><Loading /></main>;
  if (!data.user) return <main className="wrap section"><Empty title="You are not logged in." /><p style={{ textAlign: "center" }}><Link className="btn btn-primary" href="/login">Log in</Link></p></main>;
  const panels: R[] = data.panels ?? [];
  return (
    <Shell title={`Assalam-o-Alaikum, ${data.user.name}`} subtitle="Your panels"
      nav={[{ key: "panels", label: "My panels", icon: <LayoutDashboard size={18} aria-hidden /> },
            { key: "billing", label: "Plan & billing", icon: <CreditCard size={18} aria-hidden /> }]}
      tab={tab} setTab={setTab}
      headerRight={<Link className="btn btn-primary btn-sm hdr-btn" href="/create-panel" aria-label="New panel"><Plus size={16} aria-hidden /><span className="hdr-label">New panel</span></Link>}>
      <ImpersonationBanner info={data.impersonation} />
      {tab === "panels" && (<>
        {panels.length === 0 && <div className="card"><Empty title="No panel yet." body="Create your first panel — it takes about a minute." />
          <p style={{ textAlign: "center" }}><Link className="btn btn-primary" href="/create-panel">Build my panel</Link></p></div>}
        <div className="grid grid-2">
          {panels.slice(page * 10, page * 10 + 10).map((p) => (
            <article key={p.id} className="card">
              <div className="spread"><h2 style={{ fontSize: "1.35rem" }}>{p.name}</h2>
                <span className={`chip ${isPremiumPanel(p) ? "chip-ok" : ""}`}>{isPremiumPanel(p)
                  ? `Premium${p.premium_until ? ` until ${dateStr(p.premium_until)}` : ""}` : "Free plan"}</span></div>
              <p className="muted small" style={{ margin: "6px 0" }}>
                Address: <strong>{p.address}</strong>
                {!p.base_domain && !p.custom_domain && <> · <Link href={`/panel/${p.slug}`}>preview link</Link> until domain attaches</>}
                {p.custom_domain && <> · Domain: {p.custom_domain} ({p.domain_status})</>}
                <br />Platform wallet: <span className="tnum">{money(p.platform_balance)}</span>
                {p.wallet?.lowBalance && <strong style={{ color: "var(--red)" }}> · LOW WALLET</strong>}
                <br />Today: {p.today_orders ?? 0} orders · {money(p.today_revenue ?? 0)} revenue
              </p>
              <div className="grid grid-2" style={{ gap: 8, marginTop: 12 }}>
                {[
                  [Number(p.platform_balance ?? 0) > 0, "Top up platform wallet", "wallet"],
                  [Number(p.checklist?.providers ?? 0) > 0, "Connect provider", "providers"],
                  [Number(p.checklist?.services ?? 0) > 0, "Services live", "services"],
                  [Number(p.checklist?.payment_methods ?? 0) > 0, "Payment details", "payments"],
                  [Boolean(p.custom_domain || p.base_domain), "Domain / subdomain", "domain"],
                  [Number(p.checklist?.customers ?? 0) > 0, "First customer", "customers"],
                ].map(([done, label, adminTab]) => (
                  <Link key={String(label)} className="card card-flat" style={{ padding: 10, textDecoration: "none" }}
                    href={`/panel/${p.slug}/admin?tab=${adminTab}`}>
                    <strong className="small">{done ? "✓" : "○"} {String(label)}</strong>
                  </Link>
                ))}
              </div>
              <div className="row" style={{ marginTop: 12 }}>
                <Link className="btn btn-primary btn-sm" href={`/panel/${p.slug}/admin`}><Settings2 size={15} aria-hidden /> Open admin</Link>
                <Link className="btn btn-sm" href={`/panel/${p.slug}`}><ExternalLink size={15} aria-hidden /> View panel</Link>
              </div>
            </article>
          ))}
        </div>
        <Pager page={page} setPage={setPage} total={panels.length} />
        <p className="small muted" style={{ marginTop: 16 }}>
          {data.panelLimit?.unlimited
            ? <>Panels: <strong>{panels.length}</strong> · <strong>Unlimited panels</strong> (Premium active). Custom domain is included on every panel.</>
            : <>Panels: <strong>{panels.length} of {data.panelLimit?.limit ?? 5}</strong> on the Free plan
              (5 panels per email, custom domain included). Upgrade any panel to Premium for unlimited panels.</>}
        </p>
      </>)}
      {tab === "billing" && <Billing panels={panels} data={data} />}
    </Shell>
  );
}
function Billing({ panels, data: me }: { panels: R[]; data: R }) {
  const [topupPage, setTopupPage] = useState(0);
  const topups: R[] = me.topups ?? [];
  return (<div className="grid" style={{ gap: 16 }}>
    <div className="card">
      <h2 style={{ fontSize: "1.3rem", marginBottom: 10 }}>How billing works</h2>
      <ul className="muted" style={{ margin: 0, paddingInlineStart: 18, display: "grid", gap: 6 }}>
        <li>Free create, live instantly. No trial, no activation fee, no commission on orders.</li>
        <li>Free: 5 panels per email, custom domain included. Premium is $0.99 / 30 days for unlimited panels, charged from your platform wallet.</li>
        <li>Announcements charge the wallet too: notification $0.19 · banner $0.49 · both $0.68.</li>
        <li>Top up in panel admin → Profile / Wallet with payment proof; owner approval credits exactly once.</li>
      </ul>
      {panels.map((p) => <p key={p.id} className="tnum" style={{ margin: "12px 0 0" }}><strong>{p.name}</strong> — {isPremiumPanel(p) ? "Premium" : "Free"} · wallet {money(p.platform_balance)}
        {" "}<Link className="btn btn-sm" href={`/panel/${p.slug}/admin?tab=wallet`}>{isPremiumPanel(p) ? "Wallet / renew Premium" : "Top up / Buy Premium"}</Link></p>)}
      {topups.length > 0 && <div style={{ marginTop: 16 }}>
        <strong className="small">Your top-ups</strong>
        {topups.slice(topupPage * 10, topupPage * 10 + 10).map((tp: R) => <div key={tp.id} className="spread small" style={{ padding: "7px 0", borderBottom: "1px solid var(--line)" }}>
          <span>{money(tp.amount)} via {tp.method} · {dateStr(tp.created_at)}</span><StatusChip status={tp.status} /></div>)}
        <Pager page={topupPage} setPage={setTopupPage} total={topups.length} />
      </div>}
    </div>
    <div className="grid grid-2">
      {([["Free", "$0", FREE_FEATURES], ["Premium", "$0.99 / 30 days", PREMIUM_FEATURES]] as [string, string, string[]][]).map(([name, price, features]) => (
        <article key={name} className="card"><h3 style={{ fontSize: "1.2rem" }}>{name}</h3>
          <p className="stat-num" style={{ margin: "8px 0" }}>{price}</p>
          <ul className="muted small" style={{ margin: 0, paddingInlineStart: 18, display: "grid", gap: 6 }}>
            {features.map((f) => <li key={f}>{f}</li>)}
          </ul>
          {name === "Premium" && panels[0] &&
            <Link className="btn btn-primary btn-sm" style={{ marginTop: 12 }} href={`/panel/${panels[0].slug}/admin?tab=wallet`}>Buy Premium</Link>}
        </article>
      ))}
    </div>
  </div>);
}

export function Owner() {
  const { data, error, reload } = useLoad("/api/owner/data");
  const { ok, err, node } = useMsg();
  const [tab, setTab] = useState("overview");
  const [search, setSearch] = useState("");
  const [txPage, setTxPage] = useState(0);
  const [tenantPage, setTenantPage] = useState(0);
  if (error) return <main className="wrap section"><div className="toast toast-err">{error}</div><Link className="btn" href="/owner-login">Log in as owner</Link></main>;
  if (!data) return <main className="wrap section"><Loading /></main>;
  const stats = data.stats ?? {};
  const tenants: R[] = (data.tenants ?? []).filter((t: R) => `${t.name} ${t.slug} ${t.owner_email}`.toLowerCase().includes(search.toLowerCase()));
  const run = async (body: R, message: string) => {
    try { const r = await action(body); ok(message); await reload(); return r; } catch (e) { err(e); }
  };
  return (
    <Shell title="Owner panel" subtitle="Every tenant, panel, wallet and Premium plan — with an audit trail."
      nav={[{ key: "overview", label: "Overview", icon: <LayoutDashboard size={18} aria-hidden /> },
            { key: "tenants", label: "Tenants", icon: <Users size={18} aria-hidden /> },
            { key: "topups", label: "Top-ups", icon: <Wallet size={18} aria-hidden /> },
            { key: "top-providers", label: "Top Providers", icon: <Trophy size={18} aria-hidden /> },
            { key: "plans", label: "Plans", icon: <CreditCard size={18} aria-hidden /> },
            { key: "broadcast", label: "Broadcast", icon: <Megaphone size={18} aria-hidden /> },
            { key: "abuse", label: "Abuse", icon: <Ban size={18} aria-hidden /> },
            { key: "audit", label: "Audit log", icon: <ScrollText size={18} aria-hidden /> }]}
      tab={tab} setTab={setTab}>
      <ImpersonationBanner info={data.impersonation} />
      {node}
      {tab === "overview" && <>
        <div className="grid grid-4">
          {[["Panels", stats.panels], ["Tenants", stats.tenants], ["Customers", stats.customers], ["Orders", stats.orders],
            ["Completed volume", money(stats.volume)],
            ["Premium panels", (data.tenants ?? []).filter((t: R) => isPremiumPanel(t)).length]].map(([k, v]) => (
            <div key={String(k)} className="card"><div className="small muted">{k}</div><div className="stat-num">{String(v ?? 0)}</div></div>
          ))}
        </div>
        {(() => {
          const pending = (data.topups ?? []).filter((x: R) => x.status === "pending").length;
          const low = (data.tenants ?? []).filter((x: R) => x.wallet?.lowBalance).length;
          const suspended = (data.tenants ?? []).filter((x: R) => x.status !== "active").length;
          const items: [string, string][] = [];
          if (pending) items.push([`${pending} top-up(s) waiting for approval`, "topups"]);
          if (low) items.push([`${low} panel wallet(s) low`, "tenants"]);
          if (suspended) items.push([`${suspended} suspended panel(s)`, "tenants"]);
          return <div className="card" style={{ marginTop: 16 }}>
            <h2 style={{ fontSize: "1.2rem", marginBottom: 8 }}>Needs attention</h2>
            {items.length === 0 ? <p className="muted small" style={{ margin: 0 }}>All clear — no pending top-ups, low wallets or suspended panels.</p>
              : <div style={{ display: "grid", gap: 8 }}>{items.map(([label, tabKey]) => (
                <button key={label} className="btn" style={{ justifyContent: "space-between" }} onClick={() => setTab(tabKey)}>
                  <span>{label}</span><span aria-hidden>→</span></button>))}</div>}
            <div className="row" style={{ marginTop: 14 }}>
              <button className="btn btn-sm btn-primary" onClick={() => setTab("tenants")}>Manage tenants</button>
              <button className="btn btn-sm" onClick={() => setTab("topups")}>Review top-ups</button>
              <button className="btn btn-sm" onClick={() => setTab("broadcast")}>Send broadcast</button>
              <button className="btn btn-sm" onClick={() => setTab("audit")}>Audit log</button>
            </div>
          </div>;
        })()}
        <div className="card" style={{ marginTop: 16 }}>
          <div className="spread"><h2 style={{ fontSize: "1.25rem" }}>GMV (90 days)</h2>
            <span className="row">
              <span className="chip">{(data.topups ?? []).filter((x: R) => x.status === "pending").length} pending top-ups</span>
              <button className="btn btn-sm" onClick={() => downloadCsv("platform-daily.csv",
                [["day", "orders", "gmv"], ...(data.daily ?? []).map((d: R) => [String(d.day).slice(0, 10), d.orders, d.gmv])])}>Export CSV</button>
            </span></div>
          {(data.daily ?? []).length === 0 ? <Empty title="No completed orders yet." /> : <>
            <div className="bar-row" role="img" aria-label="Daily GMV chart">
              {data.daily.map((d: R) => {
                const max = Math.max(1, ...data.daily.map((x: R) => Number(x.gmv)));
                return <div key={String(d.day)} className="bar" style={{ height: `${Math.max(4, Number(d.gmv) / max * 100)}%` }}
                  title={`${String(d.day).slice(0, 10)}: GMV ${money(d.gmv)}, ${d.orders} orders`} />;
              })}
            </div>
            <p className="small muted tnum" style={{ marginTop: 10 }}>
              GMV {money((data.daily ?? []).reduce((a: number, d: R) => a + Number(d.gmv), 0))} ·
              Orders {(data.daily ?? []).reduce((a: number, d: R) => a + Number(d.orders), 0)}
            </p>
          </>}
        </div>
        <PlatformSettings data={data} run={run} />
        <div className="card" style={{ marginTop: 16 }}>
          <h2 style={{ fontSize: "1.25rem", marginBottom: 10 }}>Recent platform transactions</h2>
          {(data.platformTx ?? []).length === 0 ? <Empty title="No wallet charges or adjustments yet." /> : (
            <div className="tbl-wrap"><table className="tbl"><thead><tr><th>When</th><th>Type</th><th>Amount</th><th>Balance after</th><th>Reason</th></tr></thead>
              <tbody>{data.platformTx.slice(txPage * 10, txPage * 10 + 10).map((t: R) => <tr key={t.id}><td>{dateStr(t.created_at)}</td><td>{t.type}</td><td className="tnum">{money(t.amount)}</td><td className="tnum">{money(t.balance_after)}</td><td>{t.reason}</td></tr>)}</tbody></table></div>)}
          <Pager page={txPage} setPage={setTxPage} total={(data.platformTx ?? []).length} />
        </div>
      </>}
      {tab === "tenants" && <>
        <Field label="Search tenants"><input className="input" name="search" value={search} onChange={(e) => { setSearch(e.target.value); setTenantPage(0); }} placeholder="Panel name, slug or owner email…" /></Field>
        <div style={{ display: "grid", gap: 14 }}>
          {tenants.slice(tenantPage * 10, tenantPage * 10 + 10).map((t) => <TenantCard key={t.id} t={t} plans={data.plans ?? []} run={run} />)}
          {tenants.length === 0 && <div className="card"><Empty title="No tenants match." /></div>}
        </div>
        <Pager page={tenantPage} setPage={setTenantPage} total={tenants.length} />
      </>}
      {tab === "topups" && <OwnerTopups data={data} run={run} />}
      {tab === "top-providers" && <OwnerTopProviders data={data} run={run} />}
      {tab === "plans" && <><PlatformSettings data={data} run={run} /><div style={{ height: 16 }} /><PlanEditor plans={data.plans ?? []} run={run} /></>}
      {tab === "broadcast" && <OwnerBroadcast run={run} />}
      {tab === "abuse" && <OwnerAbuse data={data} run={run} />}
      {tab === "audit" && <OwnerAudit data={data} />}
    </Shell>
  );
}
function TenantCard({ t, plans, run }: { t: R; plans: R[]; run: (b: R, m: string) => Promise<R | undefined> }) {
  const [amount, setAmount] = useState(""); const [reason, setReason] = useState(""); const [limit, setLimit] = useState(String(Math.max(5, Number(t.panel_limit ?? 5) || 5)));
  return (
    <article className="card">
      <div className="spread">
        <div><h3 style={{ fontSize: "1.2rem" }}>{t.name} <span className="muted small">{t.address}</span></h3>
          <p className="small muted" style={{ margin: "4px 0 0" }}>Owner {t.owner_email} · Wallet <span className="tnum">{money(t.platform_balance)}</span>
          {t.wallet?.lowBalance && <strong style={{ color: "var(--red)" }}> · LOW</strong>}
          {t.custom_domain && <> · {t.custom_domain} ({t.domain_status})</>}
          {" "}<span className={`chip ${isPremiumPanel(t) ? "chip-ok" : ""}`}>{isPremiumPanel(t)
            ? `Premium${t.premium_until ? ` until ${dateStr(t.premium_until)}` : ""}` : "Free plan"}</span></p></div>
      </div>
      <div className="row" style={{ marginTop: 14 }}>
        <button className="btn btn-sm" onClick={async () => {
          if (!(await askConfirm(`Login as tenant owner ${t.owner_email}? Audit-logged; Stop banner returns you.`))) return;
          const r = await run({ action: "o.login-as-tenant", tenantId: t.id }, "Opening tenant admin…");
          if (r?.redirect) location.href = r.redirect;
        }}><ShieldCheck size={15} aria-hidden /> Login as tenant</button>
        <Link className="btn btn-sm" href={`/panel/${t.slug}/admin`}>Open admin</Link>
        <Link className="btn btn-sm" href={`/panel/${t.slug}`}><Store size={15} aria-hidden /> View panel</Link>
        {t.activated_at
          ? <button className="btn btn-sm" onClick={() => void askConfirm(`Deactivate ${t.name}?`).then((ok) => { if (ok) void run({ action: "o.tenant-activate", tenantId: t.id, active: false }, "Panel deactivated."); })}>Deactivate</button>
          : <button className="btn btn-sm btn-primary" onClick={() => run({ action: "o.tenant-activate", tenantId: t.id, active: true }, "Panel activated.")}>Activate</button>}
        {t.status === "active"
          ? <button className="btn btn-sm btn-danger" onClick={() => void askConfirm(`Suspend ${t.name}? Customers will be blocked from ordering.`).then((ok) => { if (ok) void run({ action: "o.tenant-status", tenantId: t.id, status: "suspended" }, "Panel suspended."); })}>Suspend</button>
          : <button className="btn btn-sm" onClick={() => run({ action: "o.tenant-status", tenantId: t.id, status: "active" }, "Panel reactivated.")}>Reactivate</button>}
        <label className="small">Plan{" "}
          <select className="input" style={{ width: "auto", minHeight: 36, display: "inline-block" }} value={t.plan_id} aria-label="Plan"
            onChange={(e) => run({ action: "o.tenant-plan", tenantId: t.id, planId: e.target.value }, "Plan updated.")}>
            {plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select></label>
      </div>
      <div style={{ marginTop: 14 }}><Collapsible title="Manage money & limits" summary={`Wallet ${money(t.platform_balance)}`}>
      <div className="grid grid-3">
        <Field label="Adjust platform balance (USD)"><input className="input" name="amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Example: 10 or -5…" /></Field>
        <Field label="Reason (required)"><input className="input" name="reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Example: bank top-up verified…" /></Field>
        <div style={{ alignSelf: "end", marginBottom: 14 }}><button className="btn" onClick={() => run({ action: "o.tenant-balance", tenantId: t.id, amount, reason }, "Platform balance adjusted.")}>Apply adjustment</button></div>
      </div>
      <div className="row">
        <label className="small">Free panel limit for owner (min 5; Premium = unlimited){" "}
          <input className="input" style={{ width: 90, minHeight: 36, display: "inline-block" }} name="limit" inputMode="numeric" value={limit} onChange={(e) => setLimit(e.target.value)} /></label>
        <button className="btn btn-sm" onClick={() => run({ action: "o.panel-limit", tenantId: t.id, limit: Number(limit) }, "Panel limit updated.")}>Save limit</button>
      </div>
      </Collapsible></div>
    </article>
  );
}
function PlanEditor({ plans, run }: { plans: R[]; run: (b: R, m: string) => Promise<R | undefined> }) {
  const [form, setForm] = useState({ id: "", name: "", kind: "monthly", price: "", panelLimit: "1", features: "" });
  const [page, setPage] = useState(0);
  return (<div style={{ display: "grid", gap: 16 }}>
    <div className="grid grid-3">{plans.slice(page * 10, page * 10 + 10).map((p) => (
      <article key={p.id} className="card"><h3 style={{ fontSize: "1.15rem" }}>{p.name} <span className="muted small">({p.id})</span></h3>
        <p className="muted small">{money(p.price_usd)}/30 days · {Number(p.panel_limit) >= 9999 ? "Unlimited panels" : `${p.panel_limit} panels`}<br />{p.features}</p>
        <button className="btn btn-sm" onClick={() => setForm({ id: p.id, name: p.name, kind: p.kind, price: String(p.price_usd), panelLimit: String(p.panel_limit), features: p.features })}>Edit</button>
      </article>))}</div>
    <Pager page={page} setPage={setPage} total={plans.length} />
    <form className="card" onSubmit={(e) => { e.preventDefault(); run({ action: "o.plan-save", ...form, price: Number(form.price), commission: 0, panelLimit: Number(form.panelLimit) }, "Plan saved."); }}>
      <h3 style={{ fontSize: "1.2rem", marginBottom: 14 }}>{form.id ? `Edit plan ${form.id}` : "Add a plan"}</h3>
      <div className="grid grid-3">
        <Field label="Plan ID"><input className="input" name="id" value={form.id} onChange={(e) => setForm({ ...form, id: e.target.value })} placeholder="growth…" required /></Field>
        <Field label="Name"><input className="input" name="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></Field>
        <Field label="Kind"><select className="input" name="kind" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
          <option value="free">Free</option><option value="monthly">Monthly / Premium</option></select></Field>
        <Field label="Price USD / month"><input className="input" name="price" inputMode="decimal" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} /></Field>
        <Field label="Panel limit (9999 = Unlimited)"><input className="input" name="panelLimit" inputMode="numeric" value={form.panelLimit} onChange={(e) => setForm({ ...form, panelLimit: e.target.value })} /></Field>
      </div>
      <Field label="Features (comma separated)"><input className="input" name="features" value={form.features} onChange={(e) => setForm({ ...form, features: e.target.value })} /></Field>
      <button className="btn btn-primary">Save plan</button>
    </form>
  </div>);
}


function PlatformSettings({ data, run }: { data: R; run: (b: R, m: string) => Promise<R | undefined> }) {
  const [low, setLow] = useState(String(data.lowWalletThreshold ?? "2"));
  return (
    <div className="grid grid-2" style={{ marginTop: 16, alignItems: "start" }}>
      <form className="card" onSubmit={(e) => { e.preventDefault(); run({ action: "o.platform-settings", activationFee: 0, trialOrderLimit: 0, lowWalletThreshold: Number(low) }, "Settings saved."); }}>
        <h2 style={{ fontSize: "1.2rem", marginBottom: 8 }}>Free selling, Premium &amp; announcements</h2>
        <p className="muted small">Panels are free and live instantly — no trial, no activation fee, no commission, orders never blocked. Premium is $0.99 / 30 days and announcements are $0.19 / $0.49 / $0.68, charged from the tenant platform wallet.</p>
        <div className="grid grid-2">
          <Field label="Low wallet below (USD)"><input className="input" name="low" inputMode="decimal" value={low} onChange={(e) => setLow(e.target.value)} /></Field>
        </div>
        <button className="btn btn-primary">Save settings</button>
      </form>
      <div className="card">
        <h2 style={{ fontSize: "1.2rem", marginBottom: 8 }}>Subdomain hosting</h2>
        {data.baseDomain ? (
          <p className="muted small">Base domain <strong>{data.baseDomain}</strong> is configured. Every panel answers at <code>slug.{data.baseDomain}</code> and admin at <code>slug.{data.baseDomain}/admin</code>.</p>
        ) : (<>
          <p className="muted small">No base domain yet — panels use preview links. To switch on true subdomains:</p>
          <ol className="muted small" style={{ paddingInlineStart: 18, display: "grid", gap: 5, margin: 0 }}>
            <li>Add your domain + <code>*.your-domain.com</code> in Vercel → Settings → Domains.</li>
            <li>DNS: <code>A @ 76.76.21.21</code>, <code>CNAME * cname.vercel-dns.com</code> (or records Vercel shows).</li>
            <li>Set <code>NEXT_PUBLIC_BASE_DOMAIN=your-domain.com</code> in Vercel env and redeploy.</li>
            <li>Wildcard/commercial hosting may need a paid Vercel plan.</li>
          </ol>
        </>)}
      </div>
    </div>
  );
}

type OwnerRun = (b: R, m: string) => Promise<R | undefined>;

function OwnerTopups({ data, run }: { data: R; run: OwnerRun }) {
  const [filter, setFilter] = useState("pending");
  const [page, setPage] = useState(0);
  const topups: R[] = (data.topups ?? []).filter((x: R) => filter === "all" || x.status === filter);
  return (<div className="card">
    <div className="spread"><h2 style={{ fontSize: "1.3rem" }}>Platform wallet top-ups</h2>
      <span className="row">{["pending", "approved", "rejected", "all"].map((f) => (
        <button key={f} className={`btn btn-sm${filter === f ? " btn-primary" : ""}`} onClick={() => { setFilter(f); setPage(0); }}>{f}</button>
      ))}</span></div>
    <p className="muted small">Verify the proof against your account, then approve. Approval credits the tenant wallet exactly once, ready for Premium and announcement charges.</p>
    {topups.length === 0 ? <Empty title="No top-ups here." /> : (
      <div className="tbl-wrap"><table className="tbl"><thead><tr><th>When</th><th>Panel</th><th>Method / proof</th><th>Amount</th><th>Status</th><th></th></tr></thead>
        <tbody>{topups.slice(page * 10, page * 10 + 10).map((x) => <tr key={x.id}>
          <td>{dateStr(x.created_at)}</td>
          <td><strong>{x.panel_name}</strong><div className="small muted">{x.owner_email}</div></td>
          <td><strong>{x.method}</strong><div className="small muted" style={{ overflowWrap: "anywhere" }}>{x.proof}</div></td>
          <td className="tnum">{money(x.amount)}</td><td><StatusChip status={x.status} /></td>
          <td>{x.status === "pending" && <div className="row">
            <button className="btn btn-sm btn-primary" onClick={() => void askConfirm(`Approve ${money(x.amount)} for ${x.panel_name}?`).then((ok) => { if (ok) void run({ action: "o.topup-approve", topupId: x.id }, "Top-up approved and credited."); })}>Approve</button>
            <button className="btn btn-sm btn-danger" onClick={() => run({ action: "o.topup-reject", topupId: x.id }, "Top-up rejected.")}>Reject</button>
          </div>}</td>
        </tr>)}</tbody></table></div>)}
    <Pager page={page} setPage={setPage} total={topups.length} />
  </div>);
}

function OwnerTopProviders({ data, run }: { data: R; run: OwnerRun }) {
  const empty = { providerId: "", name: "", url: "", description: "", category: "", status: "active", sort: "0" };
  const [form, setForm] = useState<R>(empty);
  const [page, setPage] = useState(0);
  const providers: R[] = data.topProviders ?? [];
  return (<div className="grid grid-2" style={{ alignItems: "start" }}>
    <form className="card" onSubmit={async (e) => {
      e.preventDefault();
      const r = await run({ action: "o.top-provider-save", ...form, sort: Number(form.sort) }, "Top provider saved. Tenants see it in admin → Top Providers.");
      if (r) setForm(empty);
    }}>
      <h2 style={{ fontSize: "1.3rem", marginBottom: 6 }}>{form.providerId ? "Edit top provider" : "Add top provider"}</h2>
      <p className="muted small">Curated directory only — tenants connect with their own provider API key.</p>
      <Field label="Name"><input className="input" name="name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
      <Field label="API URL"><input className="input" name="url" spellCheck={false} required value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://provider.example/api/v2…" /></Field>
      <Field label="Description"><textarea className="input" name="description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
      <div className="grid grid-3">
        <Field label="Category"><input className="input" name="category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="Instagram, TikTok…" /></Field>
        <Field label="Sort"><input className="input" name="sort" inputMode="numeric" value={form.sort} onChange={(e) => setForm({ ...form, sort: e.target.value })} /></Field>
        <Field label="Status"><select className="input" name="status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
          <option value="active">Active</option><option value="disabled">Disabled</option></select></Field>
      </div>
      <div className="row"><button className="btn btn-primary">Save provider</button>
        {form.providerId && <button type="button" className="btn" onClick={() => setForm(empty)}>Cancel edit</button>}</div>
    </form>
    <div className="card"><h3 style={{ fontSize: "1.2rem", marginBottom: 10 }}>Directory</h3>
      {providers.length === 0 ? <Empty title="No top providers yet." /> : providers.slice(page * 10, page * 10 + 10).map((p: R) => (
        <div key={p.id} className="spread" style={{ borderBottom: "1px solid var(--line)", padding: "10px 0" }}>
          <div style={{ minWidth: 0 }}><strong>{p.name}</strong> <StatusChip status={p.status} />
            <div className="small muted" style={{ overflowWrap: "anywhere" }}>{p.url} · {p.category}</div>
            <div className="small muted">{p.description}</div></div>
          <div className="row">
            <button className="btn btn-sm" onClick={() => setForm({ providerId: p.id, name: p.name, url: p.url, description: p.description || "", category: p.category || "", status: p.status, sort: String(p.sort) })}>Edit</button>
            <button className="btn btn-sm btn-danger" onClick={() => void askConfirm(`Delete ${p.name} from directory?`).then((ok) => { if (ok) void run({ action: "o.top-provider-delete", providerId: p.id }, "Provider removed."); })}>Delete</button>
          </div>
        </div>))}
      <Pager page={page} setPage={setPage} total={providers.length} />
    </div>
  </div>);
}

function OwnerBroadcast({ run }: { run: OwnerRun }) {
  const [form, setForm] = useState({ audience: "tenants", title: "", body: "" });
  const [busy, setBusy] = useState(false);
  return (<form className="card" onSubmit={async (e) => {
    e.preventDefault(); setBusy(true);
    const r = await run({ action: "o.broadcast", ...form }, "Broadcast sent.");
    setBusy(false);
    if (r) { notify(r.message); setForm({ ...form, title: "", body: "" }); }
  }}>
    <h2 style={{ fontSize: "1.3rem", marginBottom: 6 }}>Broadcast announcement</h2>
    <p className="muted small">In-app notification to active tenant owners or all panel customers. Audit-logged.</p>
    <Field label="Audience"><select className="input" name="audience" value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value })}>
      <option value="tenants">Tenant owners</option><option value="customers">All customers</option></select></Field>
    <Field label="Title"><input className="input" name="title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
    <Field label="Message"><textarea className="input" name="body" value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} /></Field>
    <BusyBtn busy={busy} busyLabel="Processing Request">Send broadcast</BusyBtn>
  </form>);
}

function OwnerAbuse({ data, run }: { data: R; run: OwnerRun }) {
  const [form, setForm] = useState({ value: "", reason: "" });
  const [page, setPage] = useState(0);
  const blocked: R[] = data.blocked ?? [];
  return (<div className="grid grid-2" style={{ alignItems: "start" }}>
    <form className="card" onSubmit={async (e) => {
      e.preventDefault();
      const r = await run({ action: "o.blocked-add", ...form }, "Identity blocked from new signups.");
      if (r) setForm({ value: "", reason: "" });
    }}>
      <h2 style={{ fontSize: "1.3rem", marginBottom: 6 }}>Abuse controls</h2>
      <p className="muted small">Block an email or whole domain from new platform/panel signups. Suspend abusive panels from Tenants.</p>
      <Field label="Email or domain"><input className="input" name="value" spellCheck={false} required value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} placeholder="spam@example.com or example.com…" /></Field>
      <Field label="Reason"><input className="input" name="reason" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></Field>
      <button className="btn btn-danger">Block signup</button>
    </form>
    <div className="card"><h3 style={{ fontSize: "1.2rem", marginBottom: 10 }}>Blocked identities</h3>
      {blocked.length === 0 ? <Empty title="Nothing blocked." /> : blocked.slice(page * 10, page * 10 + 10).map((b: R) => (
        <div key={b.id} className="spread" style={{ borderBottom: "1px solid var(--line)", padding: "9px 0" }}>
          <div><strong>{b.value}</strong> <span className="chip">{b.kind}</span>
            <div className="small muted">{b.reason} · {dateStr(b.created_at)}</div></div>
          <button className="btn btn-sm" onClick={() => run({ action: "o.blocked-delete", blockedId: b.id }, "Block removed.")}>Unblock</button>
        </div>))}
      <Pager page={page} setPage={setPage} total={blocked.length} />
    </div>
  </div>);
}

function OwnerAudit({ data }: { data: R }) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const rows: R[] = (data.audit ?? []).filter((a: R) => `${a.action} ${a.detail}`.toLowerCase().includes(search.toLowerCase()));
  return (<div className="card">
    <div className="grid grid-2">
      <Field label="Search audit log"><input className="input" name="search" value={search} onChange={(e) => { setSearch(e.target.value); setPage(0); }} placeholder="Action or detail…" /></Field>
      <div className="row" style={{ alignSelf: "end", marginBottom: 14 }}>
        <button className="btn" onClick={() => downloadCsv("audit.csv",
          [["date", "actor", "action", "tenant", "detail"], ...rows.map((a) => [a.created_at, a.actor_id, a.action, a.tenant_id, a.detail])])}>Export audit CSV</button>
        <button className="btn" onClick={() => downloadCsv("platform-transactions.csv",
          [["date", "tenant", "type", "amount", "balance_after", "reason"],
           ...(data.platformTx ?? []).map((x: R) => [x.created_at, x.tenant_id, x.type, x.amount, x.balance_after, x.reason])])}>Export wallet CSV</button>
      </div>
    </div>
    {rows.length === 0 ? <Empty title="Nothing logged here." /> : (
      <div className="tbl-wrap"><table className="tbl"><thead><tr><th>When</th><th>Action</th><th>Detail</th></tr></thead>
        <tbody>{rows.slice(page * 10, page * 10 + 10).map((a) => <tr key={a.id}><td>{dateStr(a.created_at)}</td><td><code>{a.action}</code></td><td>{a.detail}</td></tr>)}</tbody></table></div>)}
    <Pager page={page} setPage={setPage} total={rows.length} />
  </div>);
}
