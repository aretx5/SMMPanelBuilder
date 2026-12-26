"use client";
import Link from "next/link";
import { useState } from "react";
import { LayoutDashboard, Users, Plug, Layers, ListOrdered, Wallet, TicketPercent, LifeBuoy, Settings2, ExternalLink } from "lucide-react";
import { Shell, action, useLoad, useMsg, Field, Loading, Empty, StatusChip, money, dateStr, type R } from "./ui";
import { THEMES, CURRENCIES } from "@/lib/themes";

export function Admin({ slug }: { slug: string }) {
  const { data, error, reload } = useLoad(`/api/admin/${slug}`);
  const { ok, err, node } = useMsg();
  const [tab, setTab] = useState("dashboard");
  if (error) return <main className="wrap section"><div className="toast toast-err">{error}</div>
    <p className="row"><Link className="btn" href="/login">Log in as panel owner</Link><Link className="btn" href={`/panel/${slug}`}>View panel</Link></p></main>;
  if (!data) return <main className="wrap section"><Loading label="Loading admin…" /></main>;
  const tenant = data.tenant;
  const run = async (body: R, message?: string) => {
    const r = await action({ slug, ...body });
    if (message) ok(message);
    await reload();
    return r;
  };
  const nav = [
    { key: "dashboard", label: "Dashboard", icon: <LayoutDashboard size={18} aria-hidden /> },
    { key: "orders", label: "Orders", icon: <ListOrdered size={18} aria-hidden /> },
    { key: "customers", label: "Customers", icon: <Users size={18} aria-hidden /> },
    { key: "payments", label: "Payments", icon: <Wallet size={18} aria-hidden /> },
    { key: "settings", label: "Settings", icon: <Settings2 size={18} aria-hidden /> },
    { key: "providers", label: "Providers", icon: <Plug size={18} aria-hidden /> },
    { key: "services", label: "Services", icon: <Layers size={18} aria-hidden /> },
    { key: "coupons", label: "Coupons", icon: <TicketPercent size={18} aria-hidden /> },
    { key: "tickets", label: "Tickets", icon: <LifeBuoy size={18} aria-hidden /> },
  ];
  return (
    <div style={{ "--accent": tenant.accent } as React.CSSProperties}>
      <Shell title={`${tenant.name} admin`} subtitle={`Plan ${tenant.plan_id} · Platform balance ${money(tenant.platform_balance)} · /panel/${slug}`}
        nav={nav} tab={tab} setTab={setTab}
        headerRight={<Link className="btn btn-sm" href={`/panel/${slug}`}><ExternalLink size={15} aria-hidden /> View panel</Link>}>
        {node}
        {tab === "dashboard" && <Dashboard data={data} go={setTab} />}
        {tab === "orders" && <Orders data={data} run={run} err={err} />}
        {tab === "customers" && <Customers data={data} run={run} err={err} />}
        {tab === "payments" && <Payments data={data} run={run} err={err} />}
        {tab === "providers" && <Providers data={data} run={run} err={err} ok={ok} />}
        {tab === "services" && <Services data={data} run={run} err={err} />}
        {tab === "coupons" && <Coupons data={data} run={run} err={err} />}
        {tab === "tickets" && <Tickets data={data} run={run} err={err} />}
        {tab === "settings" && <Settings data={data} run={run} err={err} ok={ok} />}
      </Shell>
    </div>
  );
}
type Run = (b: R, m?: string) => Promise<R>;

function Dashboard({ data, go }: { data: R; go: (t: string) => void }) {
  const st = data.stats ?? {};
  const profit = Number(st.revenue ?? 0) - Number(st.cost ?? 0);
  const daily: R[] = data.daily ?? [];
  const maxRev = Math.max(1, ...daily.map((d) => Number(d.revenue)));
  return (<div style={{ display: "grid", gap: 16 }}>
    <div className="grid grid-4">
      {[["Deposits approved", money(st.deposits)], ["Revenue", money(st.revenue)], ["Provider cost", money(st.cost)], ["Gross profit", money(profit)],
        ["Orders", st.orders ?? 0], ["Customers", st.customers ?? 0], ["Pending payments", st.pending_payments ?? 0], ["Open tickets", st.open_tickets ?? 0]].map(([k, v]) => (
        <div key={String(k)} className="card"><div className="small muted">{k}</div><div className="stat-num">{String(v)}</div></div>
      ))}
    </div>
    <div className="row">
      <button className="btn btn-primary" onClick={() => go("payments")}>Review payments ({st.pending_payments ?? 0})</button>
      <button className="btn" onClick={() => go("providers")}>Connect a provider</button>
      <button className="btn" onClick={() => go("services")}>Manage services</button>
      <button className="btn" onClick={() => go("settings")}>Panel settings</button>
    </div>
    <div className="card">
      <h2 style={{ fontSize: "1.25rem", marginBottom: 12 }}>Revenue, last 14 days</h2>
      {daily.length === 0 ? <Empty title="No orders in the last 14 days." body="Share your panel link to get the first sale." /> : <>
        <div className="bar-row" role="img" aria-label={`Daily revenue chart, peak ${money(maxRev)}`}>
          {daily.map((d) => <div key={String(d.day)} className="bar" style={{ height: `${Math.max(4, Number(d.revenue) / maxRev * 100)}%` }} title={`${String(d.day).slice(0, 10)}: ${money(d.revenue)} (${d.orders} orders)`} />)}
        </div>
        <div className="spread small muted" style={{ marginTop: 8 }}><span>{String(daily[0].day).slice(0, 10)}</span><span>Peak {money(maxRev)}</span><span>{String(daily[daily.length - 1].day).slice(0, 10)}</span></div>
      </>}
    </div>
    <div className="card"><h2 style={{ fontSize: "1.25rem", marginBottom: 10 }}>Provider balances</h2>
      {(data.providers ?? []).length === 0 ? <Empty title="No provider connected." body="Add one in Providers to import live services." /> :
        data.providers.map((p: R) => <div key={p.id} className="spread" style={{ borderBottom: "1px solid var(--line)", padding: "8px 0" }}>
          <strong>{p.name}</strong><span className="tnum">{p.balance != null ? `${money(p.balance)} ${p.currency}` : "not checked"} · <StatusChip status={p.status} /></span></div>)}
    </div>
  </div>);
}

function Orders({ data, run, err }: { data: R; run: Run; err: (e: unknown) => void }) {
  const [filter, setFilter] = useState("all"); const [search, setSearch] = useState("");
  const [remains, setRemains] = useState<Record<string, string>>({});
  const orders: R[] = (data.orders ?? []).filter((o: R) =>
    (filter === "all" || o.status === filter) && `${o.service_name} ${o.link} ${o.customer_email} ${o.id}`.toLowerCase().includes(search.toLowerCase()));
  const act = async (b: R, m: string) => { try { await run(b, m); } catch (e) { err(e); } };
  return (<div className="card">
    <div className="grid grid-2">
      <Field label="Filter by status"><select className="input" name="filter" value={filter} onChange={(e) => setFilter(e.target.value)}>
        {["all", "pending", "processing", "in_progress", "completed", "partial", "canceled", "needs_review"].map((s) => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}
      </select></Field>
      <Field label="Search orders"><input className="input" name="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Customer, service, link…" /></Field>
    </div>
    {orders.length === 0 ? <Empty title="No orders here." /> : (
      <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Order</th><th>Customer / service</th><th>Charge / cost</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>{orders.map((o) => <tr key={o.id}>
          <td className="small">{dateStr(o.created_at)}<div className="muted"><code>{String(o.id).slice(0, 8)}</code>{o.provider_order_id ? ` · provider #${o.provider_order_id}` : ""}</div></td>
          <td><strong>{o.service_name}</strong><div className="small muted">{o.customer_email} · qty {o.quantity}</div>
            <div className="small muted" style={{ overflowWrap: "anywhere" }}>{o.link}</div>
            {o.note && <div className="small" style={{ color: "var(--amber)" }}>{o.note}</div>}</td>
          <td className="tnum">{money(o.charge)}<div className="small muted">cost {money(o.cost)}</div></td>
          <td><StatusChip status={o.status} /></td>
          <td><div className="row">
            {!["completed", "canceled", "partial"].includes(o.status) && <>
              <button className="btn btn-sm btn-primary" onClick={() => act({ action: "a.order-complete", orderId: o.id }, "Order completed. Commission applied if your plan has one.")}>Complete</button>
              <button className="btn btn-sm" onClick={() => act({ action: "a.order-status", orderId: o.id, status: "in_progress" }, "Marked in progress.")}>In progress</button>
              {o.provider_order_id && <button className="btn btn-sm" onClick={() => act({ action: "a.order-sync", orderId: o.id }, "Status synced from provider.")}>Sync</button>}
              <span className="row">
                <input className="input" style={{ width: 90, minHeight: 36 }} name="remains" aria-label="Remains quantity" inputMode="numeric"
                  value={remains[o.id] ?? ""} onChange={(e) => setRemains({ ...remains, [o.id]: e.target.value })} placeholder="Remains…" />
                <button className="btn btn-sm" onClick={() => act({ action: "a.order-partial", orderId: o.id, remains: Number(remains[o.id] || 0) }, "Partial refund sent for the remains.")}>Partial</button>
              </span>
              <button className="btn btn-sm btn-danger" onClick={() => confirm("Cancel and refund the full charge to the customer?") && act({ action: "a.order-cancel", orderId: o.id }, "Order canceled and refunded.")}>Cancel + refund</button>
            </>}
          </div></td>
        </tr>)}</tbody></table></div>)}
  </div>);
}

function Customers({ data, run, err }: { data: R; run: Run; err: (e: unknown) => void }) {
  const [search, setSearch] = useState("");
  const [forms, setForms] = useState<Record<string, { amount: string; reason: string }>>({});
  const customers: R[] = (data.customers ?? []).filter((c: R) => `${c.name} ${c.email}`.toLowerCase().includes(search.toLowerCase()));
  const act = async (b: R, m: string) => { try { await run(b, m); } catch (e) { err(e); } };
  return (<div className="card">
    <Field label="Search customers"><input className="input" name="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name or email…" /></Field>
    {customers.length === 0 ? <Empty title="No customers yet." body="Share your panel link — registrations appear here." /> : (
      <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Customer</th><th>Balance</th><th>Status</th><th>Adjust balance</th><th></th></tr></thead>
        <tbody>{customers.map((c) => {
          const f = forms[c.id] ?? { amount: "", reason: "" };
          return <tr key={c.id}>
            <td><strong>{c.name}</strong><div className="small muted">{c.email} · joined {dateStr(c.created_at)}</div></td>
            <td className="tnum">{money(c.balance ?? 0)}</td>
            <td><StatusChip status={c.status} /></td>
            <td><div className="row">
              <input className="input" style={{ width: 100, minHeight: 36 }} name="amount" aria-label="Amount" inputMode="decimal" value={f.amount}
                onChange={(e) => setForms({ ...forms, [c.id]: { ...f, amount: e.target.value } })} placeholder="+5 / -2…" />
              <input className="input" style={{ width: 170, minHeight: 36 }} name="reason" aria-label="Reason" value={f.reason}
                onChange={(e) => setForms({ ...forms, [c.id]: { ...f, reason: e.target.value } })} placeholder="Reason (ledger)…" />
              <button className="btn btn-sm" onClick={() => act({ action: "a.customer-adjust", customerId: c.id, amount: f.amount, reason: f.reason }, "Balance adjusted with ledger entry.")}>Apply</button>
            </div></td>
            <td>{c.status === "active"
              ? <button className="btn btn-sm btn-danger" onClick={() => confirm(`Suspend ${c.email}? Sessions and API key are disabled.`) && act({ action: "a.customer-status", customerId: c.id, status: "suspended" }, "Customer suspended.")}>Suspend</button>
              : <button className="btn btn-sm" onClick={() => act({ action: "a.customer-status", customerId: c.id, status: "active" }, "Customer reactivated.")}>Reactivate</button>}</td>
          </tr>;
        })}</tbody></table></div>)}
  </div>);
}

function Payments({ data, run, err }: { data: R; run: Run; err: (e: unknown) => void }) {
  const act = async (b: R, m: string) => { try { await run(b, m); } catch (e) { err(e); } };
  return (<div className="card">
    <h2 style={{ fontSize: "1.3rem", marginBottom: 6 }}>Payments to review</h2>
    <p className="muted small">Check the proof against your Easypaisa / JazzCash / bank app, then approve. Approval credits the wallet exactly once.</p>
    {(data.payments ?? []).length === 0 ? <Empty title="No payments yet." /> : (
      <div className="tbl-wrap"><table className="tbl"><thead><tr><th>When</th><th>Customer</th><th>Method / proof</th><th>Amount</th><th>Status</th><th></th></tr></thead>
        <tbody>{data.payments.map((p: R) => <tr key={p.id}>
          <td>{dateStr(p.created_at)}</td><td>{p.customer_email}</td>
          <td><strong>{p.method}</strong><div className="small muted" style={{ overflowWrap: "anywhere" }}>{p.proof}</div></td>
          <td className="tnum">{money(p.amount)}</td><td><StatusChip status={p.status} /></td>
          <td>{p.status === "pending" && <div className="row">
            <button className="btn btn-sm btn-primary" onClick={() => confirm(`Approve ${money(p.amount)} for ${p.customer_email}?`) && act({ action: "a.payment-approve", paymentId: p.id }, "Payment approved and credited.")}>Approve</button>
            <button className="btn btn-sm btn-danger" onClick={() => act({ action: "a.payment-reject", paymentId: p.id }, "Payment rejected.")}>Reject</button>
          </div>}</td>
        </tr>)}</tbody></table></div>)}
  </div>);
}

function Providers({ data, run, err, ok }: { data: R; run: Run; err: (e: unknown) => void; ok: (t: string) => void }) {
  const [form, setForm] = useState({ name: "", url: "", key: "" });
  const [markup, setMarkup] = useState(String(data.tenant.markup_pct ?? 30));
  const act = async (b: R, m?: string) => { try { return await run(b, m); } catch (e) { err(e); } };
  return (<div style={{ display: "grid", gap: 16 }}>
    <form className="card" onSubmit={async (e) => {
      e.preventDefault();
      const r = await act({ action: "a.provider-add", ...form }, "Provider saved. Key is encrypted. Now press Test, then Import.");
      if (r) setForm({ name: "", url: "", key: "" });
    }}>
      <h2 style={{ fontSize: "1.3rem", marginBottom: 6 }}>Add a provider</h2>
      <p className="muted small">Standard SMM API v2: your provider&apos;s API URL (usually ends in <code>/api/v2</code>) and API key from their panel. The key is encrypted with AES-256-GCM and never shown again.</p>
      <div className="grid grid-3">
        <Field label="Provider name"><input className="input" name="name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Example: MyProvider…" /></Field>
        <Field label="API URL"><input className="input" name="url" type="url" required spellCheck={false} value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://provider.com/api/v2…" /></Field>
        <Field label="API key"><input className="input" name="key" type="password" autoComplete="off" required value={form.key} onChange={(e) => setForm({ ...form, key: e.target.value })} /></Field>
      </div>
      <button className="btn btn-primary">Save provider</button>
    </form>
    <div className="card">
      <div className="spread"><h3 style={{ fontSize: "1.2rem" }}>Connected providers</h3>
        <label className="small">Import markup %{" "}
          <input className="input" style={{ width: 90, minHeight: 36, display: "inline-block" }} name="markup" inputMode="decimal" value={markup} onChange={(e) => setMarkup(e.target.value)} /></label></div>
      {(data.providers ?? []).length === 0 ? <Empty title="No provider yet." /> : data.providers.map((p: R) => (
        <div key={p.id} className="spread" style={{ borderBottom: "1px solid var(--line)", padding: "12px 0" }}>
          <div><strong>{p.name}</strong> <StatusChip status={p.status} />
            <div className="small muted" style={{ overflowWrap: "anywhere" }}>{p.url}</div>
            <div className="small muted tnum">Balance: {p.balance != null ? `${money(p.balance)} ${p.currency}` : "not checked"}{p.last_checked_at ? ` · checked ${dateStr(p.last_checked_at)}` : ""}</div></div>
          <div className="row">
            <button className="btn btn-sm" onClick={async () => { const r = await act({ action: "a.provider-test", providerId: p.id }); if (r) ok(`Provider balance: ${JSON.stringify(r.provider)}`); }}>Test / balance</button>
            <button className="btn btn-sm btn-primary" onClick={async () => { const r = await act({ action: "a.provider-import", providerId: p.id, markup: Number(markup) }); if (r) ok(`Imported ${r.imported} services at ${markup}% markup.`); }}>Import services</button>
            {p.status === "active"
              ? <button className="btn btn-sm" onClick={() => act({ action: "a.provider-toggle", providerId: p.id, status: "disabled" }, "Provider disabled. New orders will stay pending for manual handling.")}>Disable</button>
              : <button className="btn btn-sm" onClick={() => act({ action: "a.provider-toggle", providerId: p.id, status: "active" }, "Provider enabled.")}>Enable</button>}
            <button className="btn btn-sm btn-danger" onClick={() => confirm(`Delete provider ${p.name}? Imported services stay, but stop auto-submitting.`) && act({ action: "a.provider-delete", providerId: p.id }, "Provider deleted.")}>Delete</button>
          </div>
        </div>))}
    </div>
  </div>);
}

function Services({ data, run, err }: { data: R; run: Run; err: (e: unknown) => void }) {
  const empty = { serviceId: "", name: "", categoryId: "", description: "", rate: "", cost: "", min: "100", max: "100000", avgTime: "", kind: "standard", packages: "", status: "active" };
  const [form, setForm] = useState<R>(empty);
  const [catName, setCatName] = useState("");
  const [markup, setMarkup] = useState(String(data.tenant.markup_pct ?? 30));
  const [search, setSearch] = useState("");
  const act = async (b: R, m: string) => { try { await run(b, m); return true; } catch (e) { err(e); return false; } };
  const services: R[] = (data.services ?? []).filter((s: R) => `${s.name} ${s.category}`.toLowerCase().includes(search.toLowerCase()));
  return (<div style={{ display: "grid", gap: 16 }}>
    <div className="grid grid-2" style={{ alignItems: "start" }}>
      <form className="card" onSubmit={async (e) => {
        e.preventDefault();
        if (await act({ action: "a.service-save", ...form }, form.serviceId ? "Service updated." : "Service added.")) setForm(empty);
      }}>
        <h2 style={{ fontSize: "1.3rem", marginBottom: 12 }}>{form.serviceId ? "Edit service" : "Add a service"}</h2>
        <Field label="Name"><input className="input" name="name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Instagram Followers — Real-looking…" /></Field>
        <div className="grid grid-2">
          <Field label="Category"><select className="input" name="categoryId" value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })}>
            <option value="">No category</option>
            {(data.categories ?? []).map((c: R) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
          <Field label="Type"><select className="input" name="kind" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
            <option value="standard">Standard (per 1000)</option><option value="custom">Custom / manual (flat price)</option></select></Field>
          <Field label={form.kind === "custom" ? "Flat price (USD)" : "Selling price per 1000 (USD)"}>
            <input className="input" name="rate" inputMode="decimal" required value={form.rate} onChange={(e) => setForm({ ...form, rate: e.target.value })} /></Field>
          <Field label="Your cost per 1000 (USD)"><input className="input" name="cost" inputMode="decimal" value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value })} /></Field>
          <Field label="Min quantity"><input className="input" name="min" inputMode="numeric" value={form.min} onChange={(e) => setForm({ ...form, min: e.target.value })} /></Field>
          <Field label="Max quantity"><input className="input" name="max" inputMode="numeric" value={form.max} onChange={(e) => setForm({ ...form, max: e.target.value })} /></Field>
        </div>
        <Field label="Average start time"><input className="input" name="avgTime" value={form.avgTime} onChange={(e) => setForm({ ...form, avgTime: e.target.value })} placeholder="0–1 hour…" /></Field>
        <Field label="Description"><textarea className="input" name="description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
        {form.kind === "custom" && <Field label="Packages (shown to customer)"><input className="input" name="packages" value={form.packages} onChange={(e) => setForm({ ...form, packages: e.target.value })} placeholder="Basic: … | Standard: … | Premium: …" /></Field>}
        <Field label="Status"><select className="input" name="status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
          <option value="active">Active</option><option value="disabled">Disabled</option></select></Field>
        <div className="row"><button className="btn btn-primary">{form.serviceId ? "Save service" : "Add service"}</button>
          {form.serviceId && <button type="button" className="btn" onClick={() => setForm(empty)}>Cancel edit</button>}</div>
      </form>
      <div style={{ display: "grid", gap: 16 }}>
        <form className="card" onSubmit={async (e) => { e.preventDefault(); if (await act({ action: "a.category-add", name: catName }, "Category added.")) setCatName(""); }}>
          <h3 style={{ fontSize: "1.2rem", marginBottom: 10 }}>Categories</h3>
          <div className="row" style={{ marginBottom: 12 }}>
            {(data.categories ?? []).map((c: R) => <span key={c.id} className="chip">{c.name}
              <button type="button" aria-label={`Delete ${c.name}`} style={{ border: 0, background: "none", color: "var(--red)", fontWeight: 800 }}
                onClick={() => confirm(`Delete category ${c.name}? Services keep working without a category.`) && act({ action: "a.category-delete", categoryId: c.id }, "Category deleted.")}>×</button></span>)}
          </div>
          <div className="row"><input className="input" style={{ flex: 1, minWidth: 160 }} name="category" value={catName} onChange={(e) => setCatName(e.target.value)} placeholder="New category…" required />
            <button className="btn">Add</button></div>
        </form>
        <div className="card">
          <h3 style={{ fontSize: "1.2rem", marginBottom: 8 }}>Bulk markup</h3>
          <p className="muted small">Re-price every service that has a cost: selling price = cost × (1 + markup%).</p>
          <div className="row">
            <input className="input" style={{ width: 110 }} name="markup" aria-label="Markup percent" inputMode="decimal" value={markup} onChange={(e) => setMarkup(e.target.value)} />
            <button className="btn" onClick={() => confirm(`Apply ${markup}% markup to all services with a cost?`) && act({ action: "a.bulk-markup", markup: Number(markup) }, "Prices updated.")}>Apply to all</button>
          </div>
        </div>
      </div>
    </div>
    <div className="card">
      <Field label="Search services"><input className="input" name="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Service or category…" /></Field>
      {services.length === 0 ? <Empty title="No services yet." body="Import from a provider or add one above." /> : (
        <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Service</th><th>Price / cost</th><th>Min–Max</th><th>Status</th><th></th></tr></thead>
          <tbody>{services.slice(0, 200).map((s) => <tr key={s.id}>
            <td><strong>{s.name}</strong><div className="small muted">{s.category || "—"} · {s.kind}{s.provider_service_id ? ` · provider #${s.provider_service_id}` : ""}</div></td>
            <td className="tnum">{money(s.rate_per_1000)}<div className="small muted">cost {money(s.cost_per_1000)}</div></td>
            <td className="tnum">{s.min_qty}–{s.max_qty}</td><td><StatusChip status={s.status} /></td>
            <td><div className="row">
              <button className="btn btn-sm" onClick={() => setForm({ serviceId: s.id, name: s.name, categoryId: s.category_id || "", description: s.description || "", rate: String(s.rate_per_1000), cost: String(s.cost_per_1000), min: String(s.min_qty), max: String(s.max_qty), avgTime: s.avg_time || "", kind: s.kind, packages: s.packages || "", status: s.status })}>Edit</button>
              <button className="btn btn-sm btn-danger" onClick={() => confirm(`Delete service ${s.name}?`) && act({ action: "a.service-delete", serviceId: s.id }, "Service deleted.")}>Delete</button>
            </div></td></tr>)}</tbody></table></div>)}
    </div>
  </div>);
}

function Coupons({ data, run, err }: { data: R; run: Run; err: (e: unknown) => void }) {
  const [form, setForm] = useState({ code: "", amount: "1", maxUses: "100" });
  const act = async (b: R, m: string) => { try { await run(b, m); return true; } catch (e) { err(e); return false; } };
  return (<div className="grid grid-2" style={{ alignItems: "start" }}>
    <form className="card" onSubmit={async (e) => {
      e.preventDefault();
      if (await act({ action: "a.coupon-add", code: form.code, amount: Number(form.amount), maxUses: Number(form.maxUses) }, "Coupon created.")) setForm({ code: "", amount: "1", maxUses: "100" });
    }}>
      <h2 style={{ fontSize: "1.3rem", marginBottom: 12 }}>Create coupon</h2>
      <p className="muted small">Customers redeem it in Add funds. Each customer can use a coupon once; the amount credits their wallet.</p>
      <Field label="Code"><input className="input" name="code" spellCheck={false} required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} placeholder="EID2026…" /></Field>
      <div className="grid grid-2">
        <Field label="Amount (USD)"><input className="input" name="amount" inputMode="decimal" required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Field>
        <Field label="Max uses"><input className="input" name="maxUses" inputMode="numeric" required value={form.maxUses} onChange={(e) => setForm({ ...form, maxUses: e.target.value })} /></Field>
      </div>
      <button className="btn btn-primary">Create coupon</button>
    </form>
    <div className="card"><h3 style={{ fontSize: "1.2rem", marginBottom: 10 }}>Coupons</h3>
      {(data.coupons ?? []).length === 0 ? <Empty title="No coupons yet." /> : data.coupons.map((c: R) => (
        <div key={c.id} className="spread" style={{ borderBottom: "1px solid var(--line)", padding: "10px 0" }}>
          <div><strong><code>{c.code}</code></strong><div className="small muted tnum">{money(c.amount)} · used {c.used_count}/{c.max_uses}</div></div>
          <button className="btn btn-sm btn-danger" onClick={() => act({ action: "a.coupon-delete", couponId: c.id }, "Coupon deleted.")}>Delete</button>
        </div>))}
    </div>
  </div>);
}

function Tickets({ data, run, err }: { data: R; run: Run; err: (e: unknown) => void }) {
  const [replies, setReplies] = useState<Record<string, string>>({});
  const msgs: R[] = data.ticketMessages ?? [];
  const act = async (b: R, m: string) => { try { await run(b, m); } catch (e) { err(e); } };
  if ((data.tickets ?? []).length === 0) return <div className="card"><Empty title="No tickets." body="Customer support requests appear here." /></div>;
  return (<div style={{ display: "grid", gap: 14 }}>
    {data.tickets.map((t: R) => (
      <article key={t.id} className="card">
        <div className="spread"><div><strong>{t.subject}</strong><div className="small muted">{t.customer_email} · {dateStr(t.created_at)}</div></div>
          <StatusChip status={t.status} /></div>
        <div style={{ display: "grid", gap: 8, margin: "12px 0" }}>
          {msgs.filter((m) => m.ticket_id === t.id).map((m) => (
            <div key={m.id} className="toast" style={{ margin: 0, background: m.author_role === "admin" ? "var(--accent-soft)" : "var(--surface2)" }}>
              <strong className="small">{m.author_role === "admin" ? "You" : "Customer"} · {dateStr(m.created_at)}</strong><div>{m.body}</div></div>))}
        </div>
        {t.status !== "closed" && <form className="row" onSubmit={async (e) => {
          e.preventDefault();
          await act({ action: "a.ticket-reply", ticketId: t.id, message: replies[t.id] || "" }, "Reply sent. Customer notified in-app.");
          setReplies({ ...replies, [t.id]: "" });
        }}>
          <input className="input" style={{ flex: 1, minWidth: 200 }} name="reply" aria-label="Reply" required value={replies[t.id] || ""}
            onChange={(e) => setReplies({ ...replies, [t.id]: e.target.value })} placeholder="Reply to customer…" />
          <button className="btn btn-primary">Reply</button>
          <button type="button" className="btn" onClick={() => act({ action: "a.ticket-close", ticketId: t.id }, "Ticket closed.")}>Close</button>
        </form>}
      </article>
    ))}
  </div>);
}

function Settings({ data, run, err, ok }: { data: R; run: Run; err: (e: unknown) => void; ok: (t: string) => void }) {
  const t = data.tenant;
  const [form, setForm] = useState({ name: t.name, theme: t.theme, accent: t.accent, announcement: t.announcement || "",
    paymentDetails: t.payment_details || "", whatsapp: t.whatsapp || "", telegram: t.telegram || "", language: t.language, currency: t.currency });
  const [domain, setDomain] = useState(t.custom_domain || "");
  const [dns, setDns] = useState<R | null>(null);
  const act = async (b: R, m?: string) => { try { return await run(b, m); } catch (e) { err(e); } };
  return (<div style={{ display: "grid", gap: 16 }}>
    <form className="card" onSubmit={async (e) => { e.preventDefault(); await act({ action: "a.settings", ...form }, "Settings saved. Refresh the panel to see the new look."); }}>
      <h2 style={{ fontSize: "1.3rem", marginBottom: 14 }}>Panel settings</h2>
      <div className="grid grid-2">
        <Field label="Panel name"><input className="input" name="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        <Field label="Theme"><select className="input" name="theme" value={form.theme} onChange={(e) => {
          const theme = THEMES.find((x) => x.slug === e.target.value);
          setForm({ ...form, theme: e.target.value, accent: theme?.accent ?? form.accent });
        }}>{THEMES.map((x) => <option key={x.slug} value={x.slug}>{x.name}</option>)}</select></Field>
        <Field label="Accent colour"><input className="input" type="color" name="accent" value={form.accent} onChange={(e) => setForm({ ...form, accent: e.target.value })} style={{ padding: 4 }} /></Field>
        <Field label="Language"><select className="input" name="language" value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })}>
          <option value="en">English</option><option value="ur">Urdu (RTL)</option></select></Field>
        <Field label="Default display currency"><select className="input" name="currency" value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })}>
          {CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="WhatsApp number"><input className="input" name="whatsapp" value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} placeholder="923001234567…" /></Field>
        <Field label="Telegram username"><input className="input" name="telegram" value={form.telegram} onChange={(e) => setForm({ ...form, telegram: e.target.value })} placeholder="@yourpanel…" /></Field>
      </div>
      <Field label="Announcement (shown to customers)"><textarea className="input" name="announcement" value={form.announcement} onChange={(e) => setForm({ ...form, announcement: e.target.value })} /></Field>
      <Field label="Payment details (shown on Add funds)" hint="Your Easypaisa / JazzCash / bank details. Customers pay you directly, then submit proof.">
        <textarea className="input" name="paymentDetails" value={form.paymentDetails} onChange={(e) => setForm({ ...form, paymentDetails: e.target.value })} /></Field>
      <button className="btn btn-primary">Save settings</button>
    </form>
    <div className="card">
      <h3 style={{ fontSize: "1.25rem", marginBottom: 8 }}>Custom domain</h3>
      <p className="muted small">Current: {t.custom_domain ? <><strong>{t.custom_domain}</strong> — <StatusChip status={t.domain_status} /></> : "none. Your panel works at its /panel/ address and subdomain."}
        {" "}Wildcard subdomains and custom domains on Vercel need a paid Vercel plan for commercial use.</p>
      <form className="row" onSubmit={async (e) => {
        e.preventDefault();
        const r = await act({ action: "a.domain-add", domain });
        if (r) { setDns(r); ok("Domain saved as pending. Add these DNS records, then verify."); }
      }}>
        <input className="input" style={{ flex: 1, minWidth: 220 }} name="domain" spellCheck={false} required value={domain}
          onChange={(e) => setDomain(e.target.value)} placeholder="panel.yourshop.com…" aria-label="Custom domain" />
        <button className="btn btn-primary">Add domain</button>
        {t.custom_domain && <>
          <button type="button" className="btn" onClick={async () => {
            const r = await act({ action: "a.domain-verify" });
            if (r) ok(r.verified ? `Verified. ${r.detail}` : `Not verified yet. ${r.detail}`);
          }}>Verify DNS</button>
          <button type="button" className="btn btn-danger" onClick={() => confirm("Remove the custom domain?") && act({ action: "a.domain-remove" }, "Domain removed.")}>Remove</button>
        </>}
      </form>
      {dns && <div style={{ marginTop: 14 }}>
        <p className="small muted">{dns.vercelNote}</p>
        <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Type</th><th>Name</th><th>Value</th></tr></thead>
          <tbody>{(dns.dns ?? []).map((d: R) => <tr key={d.type}><td>{d.type}</td><td><code>{d.name}</code></td><td><code>{d.value}</code></td></tr>)}</tbody></table></div>
        <p className="small muted">DNS can take minutes to hours. Press Verify DNS after adding both records; we check the real records and only then mark it verified.</p>
      </div>}
    </div>
  </div>);
}
