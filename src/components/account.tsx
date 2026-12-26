"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { LayoutDashboard, Plus, Store, ShieldCheck, Users, CreditCard, ScrollText, ExternalLink, Settings2 } from "lucide-react";
import { Header, Footer, Shell, api, action, useLoad, useMsg, Field, Loading, Empty, StatusChip, money, dateStr, type R } from "./ui";
import { THEMES, CURRENCIES } from "@/lib/themes";

export function Login() {
  const { err, node } = useMsg();
  const [form, setForm] = useState({ email: "", password: "" });
  const [busy, setBusy] = useState(false);
  const { data } = useLoad("/api/me");
  return (<><Header /><main className="section"><div className="wrap" style={{ maxWidth: 460 }}>
    <h1 style={{ fontSize: "2.2rem", marginBottom: 8 }}>Log in</h1>
    <p className="muted">Panel owners and the platform owner log in here. Customers log in on their panel&apos;s own page.</p>
    {node}
    {data?.demo && <div className="toast"><strong>Demo mode.</strong> Try <code>tenant@demo.local</code> / <code>Tenant123!</code> or owner <code>owner@panelforge.local</code> / <code>Owner123!</code>. Demo data resets when the server restarts.</div>}
    <form className="card" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true);
      try { const r = await api("/api/auth/login", form); location.href = r.user.role === "owner" ? "/owner" : "/dashboard"; }
      catch (ex) { err(ex); setBusy(false); }
    }}>
      <Field label="Email"><input className="input" type="email" name="email" autoComplete="email" spellCheck={false} required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
      <Field label="Password"><input className="input" type="password" name="password" autoComplete="current-password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>
      <button className="btn btn-primary" style={{ width: "100%" }} disabled={busy}>{busy ? "Logging in…" : "Log in"}</button>
      <p className="small muted" style={{ marginTop: 14 }}>No account yet? <Link href="/signup">Create your panel</Link>. Forgot your password? <Link href="/contact">Contact support</Link> and we will reset it after verifying your email.</p>
    </form>
  </div></main><Footer /></>);
}

export function Signup() {
  const { err, node } = useMsg();
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [busy, setBusy] = useState(false);
  return (<><Header /><main className="section"><div className="wrap" style={{ maxWidth: 460 }}>
    <h1 style={{ fontSize: "2.2rem", marginBottom: 8 }}>Create your account</h1>
    <p className="muted">One account, then the wizard builds your panel in about a minute.</p>
    {node}
    <form className="card" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true);
      try {
        await api("/api/auth/signup", form);
        const theme = new URLSearchParams(location.search).get("theme");
        location.href = theme ? `/create-panel?theme=${theme}` : "/create-panel";
      } catch (ex) { err(ex); setBusy(false); }
    }}>
      <Field label="Your name"><input className="input" name="name" autoComplete="name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Example: Ahmed Raza…" /></Field>
      <Field label="Email"><input className="input" type="email" name="email" autoComplete="email" spellCheck={false} required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
      <Field label="Password" hint="At least 8 characters."><input className="input" type="password" name="password" autoComplete="new-password" required minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>
      <button className="btn btn-primary" style={{ width: "100%" }} disabled={busy}>{busy ? "Creating account…" : "Create account & build panel"}</button>
      <p className="small muted" style={{ marginTop: 14 }}>Already have an account? <Link href="/login">Log in</Link>. By signing up you accept the <Link href="/legal/terms">Terms</Link>.</p>
    </form>
  </div></main><Footer /></>);
}

export function CreatePanel() {
  const { ok, err, node } = useMsg();
  const [form, setForm] = useState(() => {
    const t = typeof location !== "undefined" ? new URLSearchParams(location.search).get("theme") : null;
    const theme = THEMES.find((x) => x.slug === t);
    return { name: "", slug: "", theme: theme?.slug ?? "harbour", accent: theme?.accent ?? "#0f766e", language: "en", currency: "PKR" };
  });
  const [slugState, setSlugState] = useState<{ available: boolean; reason?: string } | null>(null);
  const [busy, setBusy] = useState(false);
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
    <div className="grid grid-2" style={{ marginTop: 20, alignItems: "start" }}>
      <form className="card" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true);
        try {
          const r = await api("/api/panels", form);
          ok(`Panel published at /panel/${r.panel.slug}`);
          setTimeout(() => { location.href = `/panel/${r.panel.slug}/admin`; }, 700);
        } catch (ex) { err(ex); setBusy(false); }
      }}>
        <Field label="Panel name"><input className="input" name="panel-name" required value={form.name} onChange={(e) => {
          const name = e.target.value;
          setForm((f) => ({ ...f, name, slug: f.slug || name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) }));
        }} placeholder="Example: BoostBazaar…" /></Field>
        <Field label="Subdomain" hint={form.slug && slugState ? (slugState.available ? `✓ ${form.slug} is available` : slugState.reason) : "3–30 lowercase letters, numbers or hyphens."}>
          <input className="input" name="slug" spellCheck={false} autoComplete="off" required value={form.slug}
            onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") })} placeholder="yourpanel…" />
        </Field>
        <Field label="Theme">
          <div className="grid grid-3" style={{ gap: 10 }}>
            {THEMES.map((t) => (
              <button type="button" key={t.slug} aria-pressed={form.theme === t.slug}
                className="card" style={{ padding: 12, textAlign: "start", borderColor: form.theme === t.slug ? "var(--accent)" : undefined, borderWidth: form.theme === t.slug ? 2 : 1 }}
                onClick={() => setForm({ ...form, theme: t.slug, accent: t.accent })}>
                <span className="chip" style={{ background: t.accent, color: "#fff", borderColor: "transparent" }}>{t.name}</span>
                <span className="small muted" style={{ display: "block", marginTop: 8 }}>{t.blurb}</span>
              </button>
            ))}
          </div>
        </Field>
        <div className="grid grid-3">
          <Field label="Accent colour"><input className="input" type="color" name="accent" value={form.accent} onChange={(e) => setForm({ ...form, accent: e.target.value })} style={{ padding: 4, height: 44 }} /></Field>
          <Field label="Language"><select className="input" name="language" value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })}>
            <option value="en">English</option><option value="ur">Urdu (RTL)</option></select></Field>
          <Field label="Display currency"><select className="input" name="currency" value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })}>
            {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}</select></Field>
        </div>
        <button className="btn btn-primary" style={{ width: "100%" }} disabled={busy || slugState?.available === false}>{busy ? "Publishing…" : "Publish my panel"}</button>
      </form>
      <div className="preview" aria-label="Live preview">
        <div className="preview-bar"><span className="dot" /><span className="dot" /><span className="dot" /><span style={{ marginInlineStart: 8 }}>{form.slug || "yourpanel"} — preview</span></div>
        <div style={{ padding: 22, background: theme.paper, color: theme.ink, fontFamily: theme.font, minHeight: 320 }}>
          <div className="spread"><strong style={{ fontSize: "1.25rem" }}>{form.name || "Your Panel"}</strong>
            <span className="chip" style={{ background: form.accent, color: "#fff", borderColor: "transparent", borderRadius: theme.radius }}>Balance $0.00</span></div>
          <h2 style={{ margin: "26px 0 8px", fontSize: "1.7rem" }}>Grow your accounts, order in minutes.</h2>
          <p style={{ opacity: .75, margin: 0 }}>Register, add funds with Easypaisa or JazzCash, and place your first order.</p>
          <div className="row" style={{ marginTop: 20 }}>
            <span className="btn" style={{ background: form.accent, color: "#fff", borderColor: "transparent", borderRadius: theme.radius }}>New order</span>
            <span className="btn" style={{ borderRadius: theme.radius, background: "transparent", color: theme.ink }}>View services</span>
          </div>
          <div className="grid grid-3" style={{ marginTop: 24 }}>
            {["Instagram", "TikTok", "YouTube"].map((c) => <div key={c} className="card" style={{ borderRadius: theme.radius, color: theme.ink }}><strong>{c}</strong><div className="small muted">Services ready</div></div>)}
          </div>
        </div>
      </div>
    </div>
  </div></main><Footer /></>);
}

export function Dashboard() {
  const { data, error } = useLoad("/api/me");
  const [tab, setTab] = useState("panels");
  if (error) return <main className="wrap section"><div className="toast toast-err">{error}</div><Link className="btn" href="/login">Log in</Link></main>;
  if (!data) return <main className="wrap section"><Loading /></main>;
  if (!data.user) return <main className="wrap section"><Empty title="You are not logged in." /><p style={{ textAlign: "center" }}><Link className="btn btn-primary" href="/login">Log in</Link></p></main>;
  const panels: R[] = data.panels ?? [];
  return (
    <Shell title={`Assalam-o-Alaikum, ${data.user.name}`} subtitle="Your panels, plan and platform balance."
      nav={[{ key: "panels", label: "My panels", icon: <LayoutDashboard size={18} aria-hidden /> },
            { key: "billing", label: "Plan & billing", icon: <CreditCard size={18} aria-hidden /> }]}
      tab={tab} setTab={setTab}
      headerRight={<Link className="btn btn-primary btn-sm" href="/create-panel"><Plus size={16} aria-hidden /> New panel</Link>}>
      {tab === "panels" && (<>
        {panels.length === 0 && <div className="card"><Empty title="No panel yet." body="Create your first panel — it takes about a minute." />
          <p style={{ textAlign: "center" }}><Link className="btn btn-primary" href="/create-panel">Build my panel</Link></p></div>}
        <div className="grid grid-2">
          {panels.map((p) => (
            <article key={p.id} className="card">
              <div className="spread"><h2 style={{ fontSize: "1.35rem" }}>{p.name}</h2><StatusChip status={p.status} /></div>
              <p className="muted small" style={{ margin: "6px 0" }}>
                Address: <Link href={`/panel/${p.slug}`}>/panel/{p.slug}</Link>
                {p.custom_domain && <> · Domain: {p.custom_domain} ({p.domain_status})</>}
                <br />Plan: <strong>{p.plan_id}</strong> · Theme: {p.theme} · Platform balance: <span className="tnum">{money(p.platform_balance)}</span>
              </p>
              <div className="row" style={{ marginTop: 12 }}>
                <Link className="btn btn-primary btn-sm" href={`/panel/${p.slug}/admin`}><Settings2 size={15} aria-hidden /> Open admin</Link>
                <Link className="btn btn-sm" href={`/panel/${p.slug}`}><ExternalLink size={15} aria-hidden /> View panel</Link>
              </div>
            </article>
          ))}
        </div>
        <p className="small muted" style={{ marginTop: 16 }}>Panel limit on your account: {data.user.panel_limit}. Need more? <Link href="/contact">Ask us</Link> or upgrade your plan.</p>
      </>)}
      {tab === "billing" && <Billing panels={panels} />}
    </Shell>
  );
}
function Billing({ panels }: { panels: R[] }) {
  const { data } = useLoad("/api/plans");
  return (<div className="grid" style={{ gap: 16 }}>
    <div className="card">
      <h2 style={{ fontSize: "1.3rem", marginBottom: 10 }}>How billing works</h2>
      <ul className="muted" style={{ margin: 0, paddingInlineStart: 18, display: "grid", gap: 6 }}>
        <li>Free plan: 5% commission is deducted from your platform balance only when an order completes.</li>
        <li>A negative platform balance means commission owed. Top it up by contacting support with payment proof; the owner credits it with a ledger entry.</li>
        <li>Monthly plans (0% commission) are applied by the owner after payment confirmation — your panel never stops working meanwhile.</li>
      </ul>
      {panels.map((p) => <p key={p.id} className="tnum" style={{ margin: "12px 0 0" }}><strong>{p.name}</strong> — plan {p.plan_id}, platform balance {money(p.platform_balance)}</p>)}
    </div>
    <div className="grid grid-3">
      {(data?.plans ?? []).map((p: R) => (
        <article key={p.id} className="card"><h3 style={{ fontSize: "1.2rem" }}>{p.name}</h3>
          <p className="stat-num" style={{ margin: "8px 0" }}>{Number(p.price_usd) === 0 ? "Free" : `${money(p.price_usd)}/mo`}</p>
          <p className="muted small">{p.features}</p>
          <Link className="btn btn-sm" href={`/contact`}>Request {p.name}</Link></article>
      ))}
    </div>
  </div>);
}

export function Owner() {
  const { data, error, reload } = useLoad("/api/owner/data");
  const { ok, err, node } = useMsg();
  const [tab, setTab] = useState("overview");
  const [search, setSearch] = useState("");
  if (error) return <main className="wrap section"><div className="toast toast-err">{error}</div><Link className="btn" href="/login">Owner login</Link></main>;
  if (!data) return <main className="wrap section"><Loading label="Loading owner panel…" /></main>;
  const stats = data.stats ?? {};
  const tenants: R[] = (data.tenants ?? []).filter((t: R) => `${t.name} ${t.slug} ${t.owner_email}`.toLowerCase().includes(search.toLowerCase()));
  const run = async (body: R, message: string) => { try { await action(body); ok(message); reload(); } catch (e) { err(e); } };
  return (
    <Shell title="Owner panel" subtitle="Every tenant, panel and rupee of commission — with an audit trail."
      nav={[{ key: "overview", label: "Overview", icon: <LayoutDashboard size={18} aria-hidden /> },
            { key: "tenants", label: "Tenants", icon: <Users size={18} aria-hidden /> },
            { key: "plans", label: "Plans", icon: <CreditCard size={18} aria-hidden /> },
            { key: "audit", label: "Audit log", icon: <ScrollText size={18} aria-hidden /> }]}
      tab={tab} setTab={setTab}>
      {node}
      {tab === "overview" && <>
        <div className="grid grid-4">
          {[["Panels", stats.panels], ["Tenants", stats.tenants], ["Customers", stats.customers], ["Orders", stats.orders],
            ["Completed volume", money(stats.volume)], ["Commission earned", money(stats.commission)]].map(([k, v]) => (
            <div key={String(k)} className="card"><div className="small muted">{k}</div><div className="stat-num">{String(v ?? 0)}</div></div>
          ))}
        </div>
        <div className="card" style={{ marginTop: 16 }}>
          <h2 style={{ fontSize: "1.25rem", marginBottom: 10 }}>Recent platform transactions</h2>
          {(data.platformTx ?? []).length === 0 ? <Empty title="No commission or adjustments yet." /> : (
            <div className="tbl-wrap"><table className="tbl"><thead><tr><th>When</th><th>Type</th><th>Amount</th><th>Balance after</th><th>Reason</th></tr></thead>
              <tbody>{data.platformTx.map((t: R) => <tr key={t.id}><td>{dateStr(t.created_at)}</td><td>{t.type}</td><td className="tnum">{money(t.amount)}</td><td className="tnum">{money(t.balance_after)}</td><td>{t.reason}</td></tr>)}</tbody></table></div>)}
        </div>
      </>}
      {tab === "tenants" && <>
        <Field label="Search tenants"><input className="input" name="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Panel name, slug or owner email…" /></Field>
        <div style={{ display: "grid", gap: 14 }}>
          {tenants.map((t) => <TenantCard key={t.id} t={t} plans={data.plans ?? []} run={run} />)}
          {tenants.length === 0 && <div className="card"><Empty title="No tenants match." /></div>}
        </div>
      </>}
      {tab === "plans" && <PlanEditor plans={data.plans ?? []} run={run} />}
      {tab === "audit" && <div className="card">
        {(data.audit ?? []).length === 0 ? <Empty title="Nothing logged yet." /> : (
          <div className="tbl-wrap"><table className="tbl"><thead><tr><th>When</th><th>Action</th><th>Detail</th></tr></thead>
            <tbody>{data.audit.map((a: R) => <tr key={a.id}><td>{dateStr(a.created_at)}</td><td><code>{a.action}</code></td><td>{a.detail}</td></tr>)}</tbody></table></div>)}
      </div>}
    </Shell>
  );
}
function TenantCard({ t, plans, run }: { t: R; plans: R[]; run: (b: R, m: string) => Promise<void> }) {
  const [amount, setAmount] = useState(""); const [reason, setReason] = useState(""); const [limit, setLimit] = useState(String(t.panel_limit ?? 1));
  return (
    <article className="card">
      <div className="spread">
        <div><h3 style={{ fontSize: "1.2rem" }}>{t.name} <span className="muted small">/panel/{t.slug}</span></h3>
          <p className="small muted" style={{ margin: "4px 0 0" }}>Owner {t.owner_email} · Plan {t.plan_id} · Platform balance <span className="tnum">{money(t.platform_balance)}</span>
          {t.custom_domain && <> · {t.custom_domain} ({t.domain_status})</>}</p></div>
        <StatusChip status={t.status} />
      </div>
      <div className="row" style={{ marginTop: 14 }}>
        <Link className="btn btn-sm" href={`/panel/${t.slug}/admin`}><ShieldCheck size={15} aria-hidden /> Open admin (audited)</Link>
        <Link className="btn btn-sm" href={`/panel/${t.slug}`}><Store size={15} aria-hidden /> View panel</Link>
        {t.status === "active"
          ? <button className="btn btn-sm btn-danger" onClick={() => confirm(`Suspend ${t.name}? Customers will be blocked from ordering.`) && run({ action: "o.tenant-status", tenantId: t.id, status: "suspended" }, "Panel suspended.")}>Suspend</button>
          : <button className="btn btn-sm" onClick={() => run({ action: "o.tenant-status", tenantId: t.id, status: "active" }, "Panel reactivated.")}>Reactivate</button>}
        <label className="small">Plan{" "}
          <select className="input" style={{ width: "auto", minHeight: 36, display: "inline-block" }} value={t.plan_id} aria-label="Plan"
            onChange={(e) => run({ action: "o.tenant-plan", tenantId: t.id, planId: e.target.value }, "Plan updated.")}>
            {plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select></label>
      </div>
      <div className="grid grid-3" style={{ marginTop: 14 }}>
        <Field label="Adjust platform balance (USD)"><input className="input" name="amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Example: 10 or -5…" /></Field>
        <Field label="Reason (required)"><input className="input" name="reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Example: Easypaisa top-up verified…" /></Field>
        <div style={{ alignSelf: "end", marginBottom: 14 }}><button className="btn" onClick={() => run({ action: "o.tenant-balance", tenantId: t.id, amount, reason }, "Platform balance adjusted.")}>Apply adjustment</button></div>
      </div>
      <div className="row">
        <label className="small">Panel limit for owner{" "}
          <input className="input" style={{ width: 90, minHeight: 36, display: "inline-block" }} name="limit" inputMode="numeric" value={limit} onChange={(e) => setLimit(e.target.value)} /></label>
        <button className="btn btn-sm" onClick={() => run({ action: "o.panel-limit", tenantId: t.id, limit: Number(limit) }, "Panel limit updated.")}>Save limit</button>
      </div>
    </article>
  );
}
function PlanEditor({ plans, run }: { plans: R[]; run: (b: R, m: string) => Promise<void> }) {
  const [form, setForm] = useState({ id: "", name: "", kind: "monthly", price: "", commission: "", panelLimit: "1", features: "" });
  return (<div style={{ display: "grid", gap: 16 }}>
    <div className="grid grid-3">{plans.map((p) => (
      <article key={p.id} className="card"><h3 style={{ fontSize: "1.15rem" }}>{p.name} <span className="muted small">({p.id})</span></h3>
        <p className="muted small">{money(p.price_usd)}/mo · {Number(p.commission_pct)}% commission · {p.panel_limit} panel(s)<br />{p.features}</p>
        <button className="btn btn-sm" onClick={() => setForm({ id: p.id, name: p.name, kind: p.kind, price: String(p.price_usd), commission: String(p.commission_pct), panelLimit: String(p.panel_limit), features: p.features })}>Edit</button>
      </article>))}</div>
    <form className="card" onSubmit={(e) => { e.preventDefault(); run({ action: "o.plan-save", ...form, price: Number(form.price), commission: Number(form.commission), panelLimit: Number(form.panelLimit) }, "Plan saved."); }}>
      <h3 style={{ fontSize: "1.2rem", marginBottom: 14 }}>{form.id ? `Edit plan ${form.id}` : "Add a plan"}</h3>
      <div className="grid grid-3">
        <Field label="Plan ID"><input className="input" name="id" value={form.id} onChange={(e) => setForm({ ...form, id: e.target.value })} placeholder="growth…" required /></Field>
        <Field label="Name"><input className="input" name="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></Field>
        <Field label="Kind"><select className="input" name="kind" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
          <option value="free">Free</option><option value="monthly">Monthly</option><option value="commission">Commission</option></select></Field>
        <Field label="Price USD / month"><input className="input" name="price" inputMode="decimal" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} /></Field>
        <Field label="Commission %"><input className="input" name="commission" inputMode="decimal" value={form.commission} onChange={(e) => setForm({ ...form, commission: e.target.value })} /></Field>
        <Field label="Panel limit"><input className="input" name="panelLimit" inputMode="numeric" value={form.panelLimit} onChange={(e) => setForm({ ...form, panelLimit: e.target.value })} /></Field>
      </div>
      <Field label="Features (comma separated)"><input className="input" name="features" value={form.features} onChange={(e) => setForm({ ...form, features: e.target.value })} /></Field>
      <button className="btn btn-primary">Save plan</button>
    </form>
  </div>);
}
