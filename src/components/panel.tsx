"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { LayoutDashboard, ShoppingCart, Layers, ListOrdered, Wallet, History, LifeBuoy, UserRound, Bell, Copy } from "lucide-react";
import { Shell, Logo, ThemeToggle, api, action, useLoad, useMsg, Field, Loading, Empty, StatusChip, money, dateStr, type R } from "./ui";
import { CURRENCIES } from "@/lib/themes";

export function Panel({ slug, initialName }: { slug: string; initialName?: string }) {
  const pub = useLoad(`/api/panel/${slug}`);
  const cust = useLoad(`/api/customer/${slug}`);
  if (pub.error) return <main className="wrap section"><div className="toast toast-err">{pub.error}</div><Link className="btn" href="/">Back to PanelForge</Link></main>;
  if (!pub.data) return <main className="wrap section">{initialName && <h1 style={{ fontSize: "2rem", marginBottom: 12 }}>{initialName}</h1>}<Loading label="Loading panel…" /></main>;
  const tenant = pub.data.tenant;
  const style = { "--accent": tenant.accent } as React.CSSProperties;
  if (!cust.data) return <div style={style}><PublicPanel slug={slug} tenant={tenant} services={pub.data.services ?? []} /></div>;
  return <div style={style} dir={tenant.language === "ur" ? "rtl" : "ltr"}>
    <CustomerPanel slug={slug} data={cust.data} reload={cust.reload} />
  </div>;
}

function PublicPanel({ slug, tenant, services }: { slug: string; tenant: R; services: R[] }) {
  const { err, node } = useMsg();
  const [mode, setMode] = useState<"login" | "signup">("signup");
  const [form, setForm] = useState({ name: "", email: "", password: "", ref: "" });
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const filtered = services.filter((s) => `${s.name} ${s.category}`.toLowerCase().includes(search.toLowerCase()));
  return (<>
    <header className="header"><div className="wrap header-in">
      <Logo name={tenant.name} href={`/panel/${slug}`} />
      <div style={{ marginInlineStart: "auto" }} className="row">
        <ThemeToggle />
        <button className="btn btn-sm" onClick={() => setMode("login")}>Log in</button>
        <button className="btn btn-sm btn-primary" onClick={() => setMode("signup")}>Register</button>
      </div>
    </div></header>
    <main className="wrap section">
      {tenant.status !== "active" && <div className="toast toast-err">This panel is currently suspended by the platform. Ordering is paused.</div>}
      {tenant.announcement && <div className="toast">{tenant.announcement}</div>}
      <div className="grid grid-2" style={{ alignItems: "start" }}>
        <div>
          <h1 style={{ fontSize: "clamp(2rem,4.5vw,3rem)" }}>Grow your accounts with {tenant.name}.</h1>
          <p className="muted" style={{ fontSize: "1.1rem" }}>Register, add funds with Easypaisa, JazzCash or bank transfer, and order in minutes. Prices below are per 1000 unless marked custom.</p>
          <div className="row" style={{ marginTop: 14 }}>
            {tenant.whatsapp && <a className="btn" href={`https://wa.me/${String(tenant.whatsapp).replace(/[^0-9]/g, "")}`} target="_blank" rel="noreferrer">WhatsApp us</a>}
            {tenant.telegram && <a className="btn" href={`https://t.me/${String(tenant.telegram).replace("@", "")}`} target="_blank" rel="noreferrer">Telegram</a>}
          </div>
          {node}
          <form className="card" style={{ marginTop: 20 }} onSubmit={async (e) => {
            e.preventDefault(); setBusy(true);
            try {
              if (mode === "signup") await api("/api/auth/signup-customer", { slug, ...form });
              else await api("/api/auth/login", { slug, email: form.email, password: form.password });
              location.reload();
            } catch (ex) { err(ex); setBusy(false); }
          }}>
            <h2 style={{ fontSize: "1.35rem", marginBottom: 14 }}>{mode === "signup" ? `Join ${tenant.name}` : "Welcome back"}</h2>
            {mode === "signup" && <Field label="Your name"><input className="input" name="name" autoComplete="name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>}
            <Field label="Email"><input className="input" type="email" name="email" autoComplete="email" spellCheck={false} required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
            <Field label="Password"><input className="input" type="password" name="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} required minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>
            {mode === "signup" && <Field label="Referral code (optional)"><input className="input" name="ref" spellCheck={false} value={form.ref} onChange={(e) => setForm({ ...form, ref: e.target.value })} /></Field>}
            <button className="btn btn-primary" style={{ width: "100%" }} disabled={busy}>{busy ? "Please wait…" : mode === "signup" ? "Create my account" : "Log in"}</button>
            <p className="small muted" style={{ marginTop: 12 }}>
              {mode === "signup" ? <>Already registered? <button type="button" className="btn btn-sm" onClick={() => setMode("login")}>Log in</button></>
                : <>New here? <button type="button" className="btn btn-sm" onClick={() => setMode("signup")}>Register</button></>}
              {" "}· Panel owner? <Link href={`/panel/${slug}/admin`}>Open admin</Link>
            </p>
            {slug === "demo" && <p className="small muted">Demo customer: <code>customer@demo.local</code> / <code>Customer123!</code> (balance $25 in demo mode).</p>}
          </form>
        </div>
        <div className="card">
          <div className="spread"><h2 style={{ fontSize: "1.35rem" }}>Services &amp; prices</h2><span className="chip">{services.length} services</span></div>
          <Field label="Search services"><input className="input" name="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Followers, views, likes…" /></Field>
          {filtered.length === 0 ? <Empty title="No services match." body="Try another search, or ask the panel owner to add services." /> : (
            <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Service</th><th>Price / 1000</th><th>Min–Max</th></tr></thead>
              <tbody>{filtered.slice(0, 60).map((s) => <tr key={s.id}><td><strong>{s.name}</strong><div className="small muted">{s.category}{s.avg_time ? ` · starts ${s.avg_time}` : ""}</div></td>
                <td className="tnum">{money(s.rate_per_1000)}{s.kind === "custom" ? " flat" : ""}</td><td className="tnum">{s.min_qty}–{s.max_qty}</td></tr>)}</tbody></table></div>)}
        </div>
      </div>
      <p className="small muted" style={{ marginTop: 28 }}>Powered by <Link href="/">PanelForge</Link> · <Link href="/legal/terms">Terms</Link> · <Link href="/legal/refund">Refunds</Link></p>
    </main>
  </>);
}

function CustomerPanel({ slug, data, reload }: { slug: string; data: R; reload: () => Promise<void> }) {
  const [tab, setTab] = useState("dashboard");
  const { ok, err, node } = useMsg();
  const rates = useLoad("/api/rates");
  const tenant = data.tenant; const user = data.user;
  const currency = user.currency || tenant.currency || "USD";
  const rate = rates.data?.rates?.[currency] ?? 1;
  const converted = currency !== "USD" && rates.data?.rates?.[currency]
    ? `≈ ${new Intl.NumberFormat("en", { style: "currency", currency }).format(Number(data.balance) * rate)}` : "";
  const run = async (body: R, message?: string) => {
    const r = await action({ slug, ...body });
    if (message) ok(message);
    await reload();
    return r;
  };
  const nav = [
    { key: "dashboard", label: "Dashboard", icon: <LayoutDashboard size={18} aria-hidden /> },
    { key: "order", label: "New order", icon: <ShoppingCart size={18} aria-hidden /> },
    { key: "orders", label: "Orders", icon: <ListOrdered size={18} aria-hidden /> },
    { key: "funds", label: "Add funds", icon: <Wallet size={18} aria-hidden /> },
    { key: "account", label: "Account", icon: <UserRound size={18} aria-hidden /> },
    { key: "services", label: "Services", icon: <Layers size={18} aria-hidden /> },
    { key: "history", label: "History", icon: <History size={18} aria-hidden /> },
    { key: "tickets", label: "Support", icon: <LifeBuoy size={18} aria-hidden /> },
  ];
  const unread = (data.notifications ?? []).filter((n: R) => !n.is_read).length;
  return (
    <Shell title={tenant.name} subtitle={`Welcome, ${user.name}. Balance ${money(data.balance)} ${converted}`}
      nav={nav} tab={tab} setTab={setTab}
      headerRight={<button className="btn btn-sm" onClick={async () => { setTab("dashboard"); await run({ action: "c.notif-read" }); }}>
        <Bell size={16} aria-hidden /> {unread > 0 ? `${unread} new` : "Alerts"}</button>}>
      {tenant.announcement && <div className="toast">{tenant.announcement}</div>}
      {node}
      {tab === "dashboard" && <Dashboard data={data} converted={converted} go={setTab} />}
      {tab === "order" && <NewOrder data={data} run={run} err={err} go={setTab} />}
      {tab === "orders" && <Orders data={data} run={run} err={err} ok={ok} />}
      {tab === "services" && <Services data={data} go={setTab} />}
      {tab === "funds" && <Funds data={data} run={run} err={err} />}
      {tab === "history" && <HistoryView data={data} />}
      {tab === "tickets" && <Tickets data={data} run={run} err={err} />}
      {tab === "account" && <Account data={data} run={run} err={err} ok={ok} slug={slug} />}
    </Shell>
  );
}

function Dashboard({ data, converted, go }: { data: R; converted: string; go: (t: string) => void }) {
  const orders: R[] = data.orders ?? [];
  const byStatus = (st: string) => orders.filter((o) => o.status === st).length;
  return (<div style={{ display: "grid", gap: 16 }}>
    <div className="grid grid-4">
      <div className="card"><div className="small muted">Balance</div><div className="stat-num">{money(data.balance)}</div>{converted && <div className="small muted">{converted}</div>}</div>
      <div className="card"><div className="small muted">Total spent</div><div className="stat-num">{money(data.spent)}</div></div>
      <div className="card"><div className="small muted">Orders</div><div className="stat-num">{orders.length}</div>
        <div className="small muted">{byStatus("completed")} completed · {byStatus("pending") + byStatus("processing") + byStatus("in_progress")} active</div></div>
      <div className="card"><div className="small muted">Referrals</div><div className="stat-num">{data.referrals}</div>
        <div className="small muted">Your code: <code>{data.user.referral_code}</code></div></div>
    </div>
    <div className="row">
      <button className="btn btn-primary" onClick={() => go("order")}>Place a new order</button>
      <button className="btn" onClick={() => go("funds")}>Add funds</button>
      <button className="btn" onClick={() => go("tickets")}>Open a ticket</button>
    </div>
    <div className="grid grid-2">
      <div className="card"><h2 style={{ fontSize: "1.25rem", marginBottom: 10 }}>Recent orders</h2>
        {orders.length === 0 ? <Empty title="No orders yet." body="Your first order will appear here." /> :
          orders.slice(0, 6).map((o) => <div key={o.id} className="spread" style={{ borderBottom: "1px solid var(--line)", padding: "8px 0" }}>
            <div style={{ minWidth: 0 }}><strong>{o.service_name}</strong><div className="small muted tnum">{o.quantity} × · {money(o.charge)} · {dateStr(o.created_at)}</div></div>
            <StatusChip status={o.status} /></div>)}
      </div>
      <div className="card"><h2 style={{ fontSize: "1.25rem", marginBottom: 10 }}>Notifications</h2>
        {(data.notifications ?? []).length === 0 ? <Empty title="Nothing new." /> :
          data.notifications.slice(0, 8).map((n: R) => <div key={n.id} style={{ borderBottom: "1px solid var(--line)", padding: "8px 0" }}>
            <strong>{n.title}</strong>{!n.is_read && <span className="chip chip-accent" style={{ marginInlineStart: 8 }}>new</span>}
            <div className="small muted">{n.body} · {dateStr(n.created_at)}</div></div>)}
      </div>
    </div>
  </div>);
}

function NewOrder({ data, run, err, go }: { data: R; run: (b: R, m?: string) => Promise<R>; err: (e: unknown) => void; go: (t: string) => void }) {
  const services: R[] = useMemo(() => data.services ?? [], [data.services]);
  const [search, setSearch] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [link, setLink] = useState(""); const [qty, setQty] = useState("1000"); const [note, setNote] = useState("");
  const [mass, setMass] = useState(""); const [massResults, setMassResults] = useState<R[]>([]);
  const [busy, setBusy] = useState(false);
  const [idem, setIdem] = useState(() => Math.random().toString(36).slice(2) + Date.now());
  const filtered = useMemo(() => services.filter((s) => `${s.name} ${s.category}`.toLowerCase().includes(search.toLowerCase())), [services, search]);
  const svc = services.find((s) => s.id === serviceId) ?? filtered[0];
  const total = svc ? (svc.kind === "custom" ? Number(svc.rate_per_1000) : Number(svc.rate_per_1000) * (Number(qty) || 0) / 1000) : 0;
  if (services.length === 0) return <div className="card"><Empty title="No services on this panel yet." body="The owner needs to import provider services or add custom services in admin." /></div>;
  return (<div className="grid grid-2" style={{ alignItems: "start" }}>
    <form className="card" onSubmit={async (e) => {
      e.preventDefault(); if (!svc) return; setBusy(true);
      try {
        const r = await run({ action: "c.order", serviceId: svc.id, link, quantity: Number(qty), note, idempotencyKey: idem });
        alert(`Order placed. Charge ${money(r.order?.charge)}. Status: ${r.order?.status}.`);
        setIdem(Math.random().toString(36).slice(2) + Date.now()); setLink("");
        go("orders");
      } catch (ex) { err(ex); } finally { setBusy(false); }
    }}>
      <h2 style={{ fontSize: "1.35rem", marginBottom: 14 }}>New order</h2>
      <Field label="Search services"><input className="input" name="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Followers, views…" /></Field>
      <Field label="Service">
        <select className="input" name="service" value={svc?.id ?? ""} onChange={(e) => setServiceId(e.target.value)}>
          {filtered.map((s) => <option key={s.id} value={s.id}>{s.category} — {s.name} ({money(s.rate_per_1000)}/{s.kind === "custom" ? "flat" : "1000"})</option>)}
        </select>
      </Field>
      {svc && <div className="toast" style={{ marginBottom: 14 }}>
        <strong>{svc.name}</strong>
        <div className="small muted">{svc.description || "No description."}{svc.packages ? ` Packages: ${svc.packages}` : ""}</div>
        <div className="small tnum" style={{ marginTop: 6 }}>Min {svc.min_qty} · Max {svc.max_qty}{svc.avg_time ? ` · Average start ${svc.avg_time}` : ""} · Service ID <code>{svc.id}</code></div>
      </div>}
      <Field label={svc?.kind === "custom" ? "Your details (brand, style, requirements)" : "Link / username"}>
        <input className="input" name="link" required value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://instagram.com/yourpage…" /></Field>
      {svc?.kind !== "custom" && <Field label="Quantity"><input className="input" name="quantity" inputMode="numeric" required value={qty} onChange={(e) => setQty(e.target.value.replace(/[^0-9]/g, ""))} /></Field>}
      <Field label="Note for admin (optional)"><input className="input" name="note" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      <div className="spread" style={{ marginBottom: 14 }}>
        <span className="muted">Total (server confirms)</span>
        <strong className="tnum" style={{ fontSize: "1.25rem" }}>{money(total)}</strong>
      </div>
      <p className="small muted">Balance: {money(data.balance)}. {total > Number(data.balance) && <button type="button" className="btn btn-sm" onClick={() => go("funds")}>Add funds first</button>}</p>
      <button className="btn btn-primary" style={{ width: "100%" }} disabled={busy}>{busy ? "Placing order…" : "Place order"}</button>
    </form>
    <form className="card" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true);
      try {
        const r = await run({ action: "c.mass-order", lines: mass, idempotencyKey: idem });
        setMassResults(r.results ?? []); setIdem(Math.random().toString(36).slice(2) + Date.now());
      } catch (ex) { err(ex); } finally { setBusy(false); }
    }}>
      <h2 style={{ fontSize: "1.35rem", marginBottom: 8 }}>Mass order</h2>
      <p className="muted small">One order per line: <code>service_id|link|quantity</code>. Copy service IDs from the Services tab. Each line is checked and charged separately; failed lines are reported, not charged.</p>
      <Field label="Orders"><textarea className="input" name="mass" rows={7} value={mass} onChange={(e) => setMass(e.target.value)} placeholder={"SERVICE_ID|https://instagram.com/page|1000\nSERVICE_ID|https://tiktok.com/@page|5000…"} /></Field>
      <button className="btn" disabled={busy}>{busy ? "Submitting…" : "Submit mass order"}</button>
      {massResults.length > 0 && <div style={{ marginTop: 14, display: "grid", gap: 6 }}>
        {massResults.map((r) => <div key={r.line} className="small">Line {r.line}: {r.ok ? <span className="chip chip-ok">placed · {money(r.charge)} · {r.status}</span> : <span className="chip chip-bad">{r.error}</span>}</div>)}
      </div>}
    </form>
  </div>);
}

function Orders({ data, run, err, ok }: { data: R; run: (b: R, m?: string) => Promise<R>; err: (e: unknown) => void; ok: (t: string) => void }) {
  const [filter, setFilter] = useState("all"); const [search, setSearch] = useState("");
  const orders: R[] = (data.orders ?? []).filter((o: R) =>
    (filter === "all" || o.status === filter) && `${o.service_name} ${o.link} ${o.id}`.toLowerCase().includes(search.toLowerCase()));
  const act = async (body: R, message: string) => { try { await run(body, message); } catch (e) { err(e); } };
  return (<div className="card">
    <div className="grid grid-2">
      <Field label="Filter by status"><select className="input" name="filter" value={filter} onChange={(e) => setFilter(e.target.value)}>
        {["all", "pending", "processing", "in_progress", "completed", "partial", "canceled", "needs_review"].map((s) => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}
      </select></Field>
      <Field label="Search orders"><input className="input" name="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Service, link or order ID…" /></Field>
    </div>
    {orders.length === 0 ? <Empty title="No orders here." /> : (
      <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Order</th><th>Service / link</th><th>Qty</th><th>Charge</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>{orders.map((o) => <tr key={o.id}>
          <td className="small">{dateStr(o.created_at)}<div className="muted"><code>{String(o.id).slice(0, 8)}</code></div></td>
          <td><strong>{o.service_name}</strong><div className="small muted" style={{ overflowWrap: "anywhere" }}>{o.link}</div>
            {o.start_count != null && <div className="small muted tnum">Start {o.start_count} · Remains {o.remains ?? "—"}</div>}</td>
          <td className="tnum">{o.quantity}</td><td className="tnum">{money(o.charge)}</td>
          <td><StatusChip status={o.status} /></td>
          <td><div className="row">
            {["pending", "needs_review"].includes(o.status) && <button className="btn btn-sm" onClick={() => confirm("Cancel this order and refund to balance?") && act({ action: "c.order-cancel", orderId: o.id }, "Order canceled and refunded.")}>Cancel</button>}
            {o.status === "completed" && <button className="btn btn-sm" onClick={async () => {
              try { const r = await run({ action: "c.order-refill", orderId: o.id }); ok(`Refill requested: ${JSON.stringify(r.provider)}`); } catch (e) { err(e); }
            }}>Refill</button>}
          </div></td>
        </tr>)}</tbody></table></div>)}
  </div>);
}

function Services({ data, go }: { data: R; go: (t: string) => void }) {
  const [search, setSearch] = useState("");
  const services: R[] = (data.services ?? []).filter((s: R) => `${s.name} ${s.category}`.toLowerCase().includes(search.toLowerCase()));
  return (<div className="card">
    <Field label="Search services"><input className="input" name="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Followers, views…" /></Field>
    {services.length === 0 ? <Empty title="No services match." /> : (
      <div className="tbl-wrap"><table className="tbl"><thead><tr><th>ID</th><th>Service</th><th>Price</th><th>Min–Max</th><th></th></tr></thead>
        <tbody>{services.map((s) => <tr key={s.id}><td><code>{s.id}</code></td>
          <td><strong>{s.name}</strong><div className="small muted">{s.category}{s.avg_time ? ` · ${s.avg_time}` : ""}</div>
            {s.description && <div className="small muted">{s.description}</div>}</td>
          <td className="tnum">{money(s.rate_per_1000)}{s.kind === "custom" ? " flat" : " /1000"}</td>
          <td className="tnum">{s.min_qty}–{s.max_qty}</td>
          <td><button className="btn btn-sm btn-primary" onClick={() => go("order")}>Order</button></td></tr>)}</tbody></table></div>)}
  </div>);
}

function Funds({ data, run, err }: { data: R; run: (b: R, m?: string) => Promise<R>; err: (e: unknown) => void }) {
  const [form, setForm] = useState({ method: "Easypaisa", amount: "10", proof: "" });
  const [coupon, setCoupon] = useState("");
  const [busy, setBusy] = useState(false);
  return (<div className="grid grid-2" style={{ alignItems: "start" }}>
    <form className="card" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true);
      try { const r = await run({ action: "c.add-funds", ...form, amount: Number(form.amount) }); alert(r.message); setForm({ ...form, proof: "" }); }
      catch (ex) { err(ex); } finally { setBusy(false); }
    }}>
      <h2 style={{ fontSize: "1.35rem", marginBottom: 10 }}>Add funds</h2>
      <div className="toast"><strong>Pay here first:</strong><div className="small" style={{ whiteSpace: "pre-wrap" }}>{data.tenant.payment_details || "Ask the panel owner for payment details."}</div></div>
      <Field label="Method"><select className="input" name="method" value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })}>
        {["Easypaisa", "JazzCash", "Bank transfer", "Crypto (manual)"].map((m) => <option key={m}>{m}</option>)}</select></Field>
      <Field label="Amount (USD)" hint="Balance is kept in USD. Pay the PKR equivalent at today's rate and write it in the proof.">
        <input className="input" name="amount" inputMode="decimal" required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Field>
      <Field label="Transaction ID / proof"><input className="input" name="proof" required value={form.proof} onChange={(e) => setForm({ ...form, proof: e.target.value })} placeholder="Example: TID 123456789, sent Rs 2,800 from 0300…" /></Field>
      <button className="btn btn-primary" disabled={busy}>{busy ? "Submitting…" : "Submit payment proof"}</button>
      <p className="small muted">Admin verifies and approves. Credit happens exactly once — submitting twice does not double your balance.</p>
    </form>
    <div style={{ display: "grid", gap: 16 }}>
      <form className="card" onSubmit={async (e) => {
        e.preventDefault();
        try { const r = await run({ action: "c.coupon", code: coupon }); alert(r.message); setCoupon(""); } catch (ex) { err(ex); }
      }}>
        <h3 style={{ fontSize: "1.2rem", marginBottom: 10 }}>Have a coupon?</h3>
        <Field label="Coupon code"><input className="input" name="coupon" spellCheck={false} value={coupon} onChange={(e) => setCoupon(e.target.value)} placeholder="WELCOME1…" /></Field>
        <button className="btn">Redeem coupon</button>
      </form>
      <div className="card"><h3 style={{ fontSize: "1.2rem", marginBottom: 10 }}>Your payments</h3>
        {(data.payments ?? []).length === 0 ? <Empty title="No payments yet." /> : data.payments.map((p: R) => (
          <div key={p.id} className="spread" style={{ borderBottom: "1px solid var(--line)", padding: "8px 0" }}>
            <div><strong className="tnum">{money(p.amount)}</strong> <span className="muted small">via {p.method} · {dateStr(p.created_at)}</span>
              <div className="small muted">{p.proof}</div></div><StatusChip status={p.status} /></div>))}
      </div>
    </div>
  </div>);
}

function HistoryView({ data }: { data: R }) {
  const downloadCsv = () => {
    const rows = [["date", "type", "amount", "balance_before", "balance_after", "reason"],
      ...(data.ledger ?? []).map((l: R) => [l.created_at, l.type, l.amount, l.balance_before, l.balance_after, `"${String(l.reason).replace(/"/g, '""')}"`])];
    const blob = new Blob([rows.map((r) => r.join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "transactions.csv"; a.click();
    URL.revokeObjectURL(a.href);
  };
  return (<div className="card">
    <div className="spread"><h2 style={{ fontSize: "1.3rem" }}>Transaction history</h2>
      <button className="btn btn-sm" onClick={downloadCsv}>Download CSV</button></div>
    {(data.ledger ?? []).length === 0 ? <Empty title="No transactions yet." /> : (
      <div className="tbl-wrap"><table className="tbl"><thead><tr><th>When</th><th>Type</th><th>Amount</th><th>Balance</th><th>Reason</th></tr></thead>
        <tbody>{data.ledger.map((l: R) => <tr key={l.id}><td>{dateStr(l.created_at)}</td><td>{l.type}</td>
          <td className="tnum" style={{ color: Number(l.amount) < 0 ? "var(--red)" : "var(--green)", fontWeight: 700 }}>{Number(l.amount) > 0 ? "+" : ""}{money(l.amount)}</td>
          <td className="tnum">{money(l.balance_before)} → {money(l.balance_after)}</td><td>{l.reason}</td></tr>)}</tbody></table></div>)}
  </div>);
}

function Tickets({ data, run, err }: { data: R; run: (b: R, m?: string) => Promise<R>; err: (e: unknown) => void }) {
  const [form, setForm] = useState({ subject: "", message: "", orderId: "" });
  const [replies, setReplies] = useState<Record<string, string>>({});
  const msgs: R[] = data.ticketMessages ?? [];
  return (<div className="grid grid-2" style={{ alignItems: "start" }}>
    <form className="card" onSubmit={async (e) => {
      e.preventDefault();
      try { await run({ action: "c.ticket", ...form }, "Ticket opened. Admin usually replies here."); setForm({ subject: "", message: "", orderId: "" }); }
      catch (ex) { err(ex); }
    }}>
      <h2 style={{ fontSize: "1.3rem", marginBottom: 14 }}>Open a ticket</h2>
      <Field label="Subject"><input className="input" name="subject" required value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} placeholder="Example: Order not started…" /></Field>
      <Field label="Order (optional)"><select className="input" name="orderId" value={form.orderId} onChange={(e) => setForm({ ...form, orderId: e.target.value })}>
        <option value="">No specific order</option>
        {(data.orders ?? []).map((o: R) => <option key={o.id} value={o.id}>{o.service_name} · {String(o.id).slice(0, 8)} · {o.status}</option>)}
      </select></Field>
      <Field label="Message"><textarea className="input" name="message" required value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} /></Field>
      <button className="btn btn-primary">Send ticket</button>
    </form>
    <div style={{ display: "grid", gap: 14 }}>
      {(data.tickets ?? []).length === 0 && <div className="card"><Empty title="No tickets yet." /></div>}
      {(data.tickets ?? []).map((t: R) => (
        <article key={t.id} className="card">
          <div className="spread"><strong>{t.subject}</strong><StatusChip status={t.status} /></div>
          <div style={{ display: "grid", gap: 8, margin: "12px 0" }}>
            {msgs.filter((m) => m.ticket_id === t.id).map((m) => (
              <div key={m.id} className="toast" style={{ margin: 0, background: m.author_role === "admin" ? "var(--accent-soft)" : "var(--surface2)" }}>
                <strong className="small">{m.author_role === "admin" ? "Support" : "You"} · {dateStr(m.created_at)}</strong>
                <div>{m.body}</div></div>))}
          </div>
          {t.status !== "closed" && <form className="row" onSubmit={async (e) => {
            e.preventDefault();
            try { await run({ action: "c.ticket-reply", ticketId: t.id, message: replies[t.id] || "" }, "Reply sent."); setReplies({ ...replies, [t.id]: "" }); }
            catch (ex) { err(ex); }
          }}>
            <input className="input" style={{ flex: 1, minWidth: 180 }} name="reply" aria-label="Reply" value={replies[t.id] || ""}
              onChange={(e) => setReplies({ ...replies, [t.id]: e.target.value })} placeholder="Write a reply…" required />
            <button className="btn">Reply</button>
          </form>}
        </article>
      ))}
    </div>
  </div>);
}

function Account({ data, run, err, ok, slug }: { data: R; run: (b: R, m?: string) => Promise<R>; err: (e: unknown) => void; ok: (t: string) => void; slug: string }) {
  const [profile, setProfile] = useState({ name: data.user.name, currency: data.user.currency || "USD", language: data.user.language || "en" });
  const [pw, setPw] = useState({ current: "", next: "" });
  const [apiKey, setApiKey] = useState("");
  return (<div className="grid grid-2" style={{ alignItems: "start" }}>
    <form className="card" onSubmit={async (e) => { e.preventDefault(); try { await run({ action: "c.profile", ...profile }, "Profile saved."); } catch (ex) { err(ex); } }}>
      <h2 style={{ fontSize: "1.3rem", marginBottom: 14 }}>Profile</h2>
      <Field label="Name"><input className="input" name="name" value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} /></Field>
      <Field label="Email"><input className="input" value={data.user.email} disabled /></Field>
      <div className="grid grid-2">
        <Field label="Display currency"><select className="input" name="currency" value={profile.currency} onChange={(e) => setProfile({ ...profile, currency: e.target.value })}>
          {CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Language"><select className="input" name="language" value={profile.language} onChange={(e) => setProfile({ ...profile, language: e.target.value })}>
          <option value="en">English</option><option value="ur">Urdu</option></select></Field>
      </div>
      <button className="btn btn-primary">Save profile</button>
      <p className="small muted" style={{ marginTop: 14 }}>Referral code <code>{data.user.referral_code}</code> — share it; friends enter it when registering on this panel. Referrals so far: {data.referrals}.</p>
    </form>
    <div style={{ display: "grid", gap: 16 }}>
      <div className="card">
        <h3 style={{ fontSize: "1.2rem", marginBottom: 8 }}>Reseller API key</h3>
        <p className="muted small">Endpoint: <code>POST /api/v2?panel={slug}</code> with <code>key</code> + <code>action</code> (services, balance, add, status, refill, cancel). Generating a new key disables the old one.</p>
        {apiKey && <div className="toast toast-ok"><code style={{ overflowWrap: "anywhere" }}>{apiKey}</code>
          <button className="btn btn-sm" style={{ marginInlineStart: 10 }} onClick={() => { navigator.clipboard.writeText(apiKey); ok("API key copied."); }}><Copy size={14} aria-hidden /> Copy</button></div>}
        <button className="btn" onClick={async () => {
          if (!confirm("Generate a new API key? The old key stops working immediately.")) return;
          try { const r = await run({ action: "c.api-key" }); setApiKey(r.apiKey); ok(r.message); } catch (ex) { err(ex); }
        }}>Generate API key</button>
      </div>
      <form className="card" onSubmit={async (e) => {
        e.preventDefault();
        try { await run({ action: "c.change-password", ...pw }, "Password changed."); setPw({ current: "", next: "" }); } catch (ex) { err(ex); }
      }}>
        <h3 style={{ fontSize: "1.2rem", marginBottom: 12 }}>Change password</h3>
        <Field label="Current password"><input className="input" type="password" name="current" autoComplete="current-password" required value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></Field>
        <Field label="New password"><input className="input" type="password" name="next" autoComplete="new-password" required minLength={8} value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></Field>
        <button className="btn">Change password</button>
      </form>
    </div>
  </div>);
}
