"use client";
import Link from "next/link";
import { useState } from "react";
import { LayoutDashboard, Users, Plug, Layers, ListOrdered, Wallet, TicketPercent, LifeBuoy, Settings2, ExternalLink, Palette, Blocks, Megaphone, Globe, Repeat, Code2, BarChart3, Trophy, UserCog, Languages, BellRing, FileText, Store, MessageSquare } from "lucide-react";
import { Shell, action, useLoad, useMsg, Field, Loading, Empty, StatusChip, money, dateStr, ThemePreview, CopyBtn, BusyBtn, downloadCsv, ImpersonationBanner, Pager, ImageUpload, SocialBadge, type R } from "./ui";
import { THEMES, CURRENCIES, LANDING_LAYOUTS, themeBySlug } from "@/lib/themes";

export function Admin({ slug }: { slug: string }) {
  const { data, error, reload } = useLoad(`/api/admin/${slug}`);
  const { ok, err, node } = useMsg();
  const [tab, setTab] = useState(() => {
    try { return new URLSearchParams(location.search).get("tab") || "dashboard"; } catch { return "dashboard"; }
  });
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
    { key: "dashboard", label: "Dashboard", icon: <LayoutDashboard size={20} aria-hidden />, group: "Main" },
    { key: "customers", label: "Users", icon: <Users size={20} aria-hidden /> },
    { key: "orders", label: "Orders", icon: <ListOrdered size={20} aria-hidden /> },
    { key: "services", label: "Services", icon: <Layers size={20} aria-hidden /> },
    { key: "tickets", label: "Support", icon: <LifeBuoy size={20} aria-hidden /> },
    { key: "statistics", label: "Statistics", icon: <BarChart3 size={20} aria-hidden /> },
    { key: "top-providers", label: "Top Providers", icon: <Trophy size={20} aria-hidden /> },
    { key: "settings", label: "General", icon: <Settings2 size={20} aria-hidden />, group: "Setup" },
    { key: "providers", label: "Providers", icon: <Plug size={20} aria-hidden /> },
    { key: "payments", label: "Payment Methods", icon: <Wallet size={20} aria-hidden /> },
    { key: "appearance", label: "Design", icon: <Palette size={20} aria-hidden /> },
    { key: "managers", label: "Managers", icon: <UserCog size={20} aria-hidden /> },
    { key: "language", label: "Language", icon: <Languages size={20} aria-hidden /> },
    { key: "support-faq", label: "Support & FAQ", icon: <MessageSquare size={20} aria-hidden /> },
    { key: "integrations", label: "Integrations", icon: <Blocks size={20} aria-hidden /> },
    { key: "notifications", label: "Notifications", icon: <BellRing size={20} aria-hidden /> },
    { key: "coupons", label: "Promocodes", icon: <TicketPercent size={20} aria-hidden />, group: "Grow" },
    { key: "popups", label: "Pop-ups", icon: <Megaphone size={20} aria-hidden /> },
    { key: "announce", label: "Announcements", icon: <Megaphone size={20} aria-hidden /> },
    { key: "child-panels", label: "Child Panels", icon: <Store size={20} aria-hidden /> },
    { key: "pages", label: "Pages", icon: <FileText size={20} aria-hidden /> },
    { key: "domain", label: "Domain", icon: <Globe size={20} aria-hidden /> },
    { key: "wallet", label: "My Wallet / Commission", icon: <Wallet size={20} aria-hidden />, group: "Money & API" },
    { key: "drip", label: "Drip-feed", icon: <Repeat size={20} aria-hidden /> },
    { key: "api", label: "API Settings", icon: <Code2 size={20} aria-hidden /> },
  ];
  return (
    <div>
      <Shell title={`${tenant.name} admin`} tenant={tenant}
        subtitle={`${tenant.address} · Plan ${tenant.plan_id} · Free to sell · Platform balance ${money(tenant.platform_balance)}`}
        nav={nav} tab={tab} setTab={setTab}
        headerRight={<Link className="btn btn-sm" href={`/panel/${slug}`}><ExternalLink size={15} aria-hidden /> View panel</Link>}>
        <ImpersonationBanner info={data.impersonation} />
        {node}
        {tab === "dashboard" && <Dashboard data={data} go={setTab} />}
        {tab === "orders" && <Orders data={data} run={run} err={err} />}
        {tab === "customers" && <Customers data={data} run={run} err={err} />}
        {tab === "payments" && <Payments data={data} run={run} err={err} />}
        {tab === "providers" && <Providers data={data} run={run} err={err} ok={ok} />}
        {tab === "services" && <Services data={data} run={run} err={err} />}
        {tab === "coupons" && <Coupons data={data} run={run} err={err} />}
        {tab === "tickets" && <Tickets data={data} run={run} err={err} />}
        {tab === "drip" && <DripAdmin data={data} run={run} err={err} />}
        {tab === "announce" && <Announcements data={data} run={run} err={err} ok={ok} />}
        {tab === "appearance" && <Appearance data={data} run={run} err={err} slug={slug} />}
        {tab === "integrations" && <Integrations data={data} run={run} err={err} />}
        {tab === "domain" && <Domain data={data} run={run} err={err} ok={ok} />}
        {tab === "statistics" && <Statistics data={data} />}
        {tab === "top-providers" && <TopProviders data={data} go={setTab} />}
        {tab === "managers" && <Managers data={data} run={run} err={err} />}
        {tab === "language" && <LanguageSettings data={data} run={run} err={err} />}
        {tab === "support-faq" && <SupportFaq data={data} run={run} err={err} go={setTab} />}
        {tab === "notifications" && <NotificationSettings data={data} run={run} err={err} />}
        {tab === "popups" && <Popups data={data} run={run} err={err} />}
        {tab === "child-panels" && <ChildPanelsAdmin data={data} run={run} err={err} />}
        {tab === "pages" && <PagesAdmin data={data} run={run} err={err} slug={slug} />}
        {tab === "wallet" && <WalletCommission data={data} run={run} err={err} slug={slug} />}
        {tab === "api" && <ApiDocs data={data} slug={slug} run={run} err={err} ok={ok} />}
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
    <div className="card">
      <div className="spread">
        <div><div className="small muted">Your panel address (share this)</div>
          <strong style={{ fontSize: "1.15rem" }}>{data.tenant.address}</strong>
          {!data.tenant.base_domain && !data.tenant.custom_domain && (
            <div className="small muted">Preview link works now: <Link href={`/panel/${data.tenant.slug}`}>/panel/{data.tenant.slug}</Link>.
            True subdomains switch on when the platform domain is attached — see Domain tab.</div>)}
        </div>
        <CopyBtn text={data.tenant.base_domain || data.tenant.custom_domain ? `https://${data.tenant.address}` : `${typeof location !== "undefined" ? location.origin : ""}/panel/${data.tenant.slug}`} label="Copy panel link" />
      </div>
    </div>
    <div className="card">
      <h2 style={{ fontSize: "1.2rem", marginBottom: 10 }}>Setup checklist</h2>
      <div className="grid grid-3">
        {[
          [true, "Panel is live — free to sell", "wallet"],
          [(data.providers ?? []).some((x: R) => x.status === "active"), "Connect provider", "providers"],
          [(data.services ?? []).some((x: R) => x.status === "active"), "Add/import services", "services"],
          [(data.paymentMethods ?? []).some((x: R) => x.status === "active" && (x.details || x.gateway !== "manual")), "Payment method details", "payments"],
          [Boolean(data.tenant.whatsapp || data.tenant.telegram), "WhatsApp/Telegram", "integrations"],
          [Boolean(data.tenant.custom_domain), "Custom domain (optional)", "domain"],
        ].map(([done, label, tab]) => (
          <button key={String(label)} className="card card-flat" style={{ padding: 14, textAlign: "start", cursor: "pointer" }}
            onClick={() => go(String(tab))}>
            <strong>{done ? "✓" : "○"} {String(label)}</strong>
            <span className="small muted" style={{ display: "block" }}>{done ? "Done" : "Tap to finish"}</span>
          </button>
        ))}
      </div>
      <p className="small muted" style={{ marginTop: 12 }}>
        Platform wallet {money(data.tenant.platform_balance)} · commission {data.wallet?.commissionPct ?? 5}% on completed orders
        {data.wallet?.lowBalance ? " · LOW — top up before orders pause" : ""}
      </p>
    </div>
    <div className="row">
      <button className="btn btn-primary" onClick={() => go("payments")}>Review payments ({st.pending_payments ?? 0})</button>
      <button className="btn" onClick={() => go("providers")}>Connect a provider</button>
      <button className="btn" onClick={() => go("services")}>Manage services</button>
      <button className="btn" onClick={() => go("appearance")}>Change theme</button>
      <button className="btn" onClick={() => go("announce")}>Send announcement</button>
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
  const [sort, setSort] = useState("new"); const [page, setPage] = useState(0);
  const [remains, setRemains] = useState<Record<string, string>>({});
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [counts, setCounts] = useState<Record<string, { start: string; remains: string }>>({});
  const [targets, setTargets] = useState<Record<string, string>>({});
  const [openLog, setOpenLog] = useState("");
  const statuses = ["all", "pending", "processing", "in_progress", "completed", "partial", "canceled", "needs_review"];
  const all: R[] = data.orders ?? [];
  const filtered = all.filter((o: R) =>
    (filter === "all" || o.status === filter) && `${o.service_name} ${o.link} ${o.customer_email} ${o.id}`.toLowerCase().includes(search.toLowerCase()));
  const orders = [...filtered].sort((a, b) =>
    sort === "charge" ? Number(b.charge) - Number(a.charge)
    : sort === "profit" ? (Number(b.charge) - Number(b.cost)) - (Number(a.charge) - Number(a.cost))
    : String(b.created_at).localeCompare(String(a.created_at)));
  const pageRows = orders.slice(page * 25, page * 25 + 25);
  const act = async (b: R, m: string) => { try { await run(b, m); } catch (e) { err(e); } };
  const providerServices: R[] = (data.services ?? []).filter((s: R) => s.provider_id && s.provider_service_id);
  return (<div className="card">
    <div className="row" role="tablist" aria-label="Order status" style={{ marginBottom: 14 }}>
      {statuses.map((st) => (
        <button key={st} role="tab" aria-selected={filter === st}
          className={`btn btn-sm${filter === st ? " btn-primary" : ""}`}
          onClick={() => { setFilter(st); setPage(0); }}>
          {st.replace(/_/g, " ")} ({st === "all" ? all.length : all.filter((o) => o.status === st).length})
        </button>
      ))}
    </div>
    <div className="grid grid-3">
      <Field label="Search orders"><input className="input" name="search" value={search} onChange={(e) => { setSearch(e.target.value); setPage(0); }} placeholder="Customer, service, link…" /></Field>
      <Field label="Sort"><select className="input" name="sort" value={sort} onChange={(e) => setSort(e.target.value)}>
        <option value="new">Newest first</option><option value="charge">Highest charge</option><option value="profit">Highest profit</option>
      </select></Field>
      <div style={{ alignSelf: "end", marginBottom: 14 }}>
        <button className="btn" onClick={() => downloadCsv("orders.csv",
          [["id", "date", "customer", "service", "link", "qty", "charge", "cost", "profit", "commission", "status", "provider_order"],
           ...orders.map((o) => [o.id, o.created_at, o.customer_email, o.service_name, o.link, o.quantity, o.charge, o.cost,
             (Number(o.charge) - Number(o.cost)).toFixed(6), o.commission_amount ?? 0, o.status, o.provider_order_id ?? ""])])}>Export CSV</button>
      </div>
    </div>
    {orders.length === 0 ? <Empty title="No orders here." /> : (
      <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Order</th><th>Customer / service</th><th>Charge / cost / profit</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>{pageRows.map((o) => {
          const events: R[] = (data.orderEvents ?? []).filter((e: R) => e.order_id === o.id);
          const c = counts[o.id] ?? { start: o.start_count ?? "", remains: o.remains ?? "" };
          return <tr key={o.id}>
          <td className="small">{dateStr(o.created_at)}<div className="muted"><code>{String(o.id).slice(0, 8)}</code>{o.provider_order_id ? ` · provider #${o.provider_order_id}` : ""}</div>
            {o.drip_id && <span className="chip">drip-feed</span>}</td>
          <td><strong>{o.service_name}</strong><div className="small muted">{o.customer_email} · qty {o.quantity}</div>
            <div className="small muted" style={{ overflowWrap: "anywhere" }}>{o.link}</div>
            <div className="small muted tnum">Start {o.start_count ?? "—"} · Remains {o.remains ?? "—"}</div>
            {o.note && <div className="small" style={{ color: "var(--amber)" }}>{o.note}</div>}
            {o.refund_reason && <div className="small muted">Refund reason: {o.refund_reason}</div>}
            <button className="btn btn-sm" style={{ marginTop: 6 }} onClick={() => setOpenLog(openLog === o.id ? "" : o.id)}>
              {openLog === o.id ? "Hide log" : `Order log (${events.length})`}</button>
            {openLog === o.id && <div style={{ marginTop: 8, display: "grid", gap: 5 }}>
              {events.length === 0 ? <span className="small muted">No events recorded yet.</span> :
                [...events].reverse().map((e) => <div key={e.id} className="small">
                  <strong>{String(e.event).replace(/_/g, " ")}</strong> · {dateStr(e.created_at)}
                  {e.detail && <div className="muted">{e.detail}</div>}</div>)}
            </div>}</td>
          <td className="tnum">{money(o.charge)}<div className="small muted">cost {money(o.cost)}</div>
            <div className="small" style={{ color: "var(--green)", fontWeight: 700 }}>profit {money(Number(o.charge) - Number(o.cost))}</div>
            {Number(o.commission_amount) > 0 && <div className="small muted">commission {money(o.commission_amount)}</div>}</td>
          <td><StatusChip status={o.status} /></td>
          <td><div className="row">
            {!["completed", "canceled", "partial"].includes(o.status) && <>
              <button className="btn btn-sm btn-primary" onClick={() => act({ action: "a.order-complete", orderId: o.id }, "Order completed. Commission applied if your plan has one.")}>Mark completed</button>
              <button className="btn btn-sm" onClick={() => act({ action: "a.order-status", orderId: o.id, status: "in_progress" }, "Marked in progress.")}>In progress</button>
              {o.provider_order_id && <button className="btn btn-sm" onClick={() => act({ action: "a.order-sync", orderId: o.id }, "Status synced from provider.")}>Sync</button>}
              <button className="btn btn-sm" onClick={() => confirm("Resend this order to its provider? Only do this after checking it did not already start there.") &&
                act({ action: "a.order-resend", orderId: o.id }, "Order resent.")}>Resend</button>
              <span className="row">
                <select className="input" style={{ width: 220, minHeight: 36 }} aria-label="Change provider target service"
                  value={targets[o.id] ?? ""} onChange={(e) => setTargets({ ...targets, [o.id]: e.target.value })}>
                  <option value="">Change provider: pick service…</option>
                  {providerServices.map((s) => <option key={s.id} value={s.id}>{s.name} (cost {money(s.cost_per_1000)})</option>)}
                </select>
                <button className="btn btn-sm" disabled={!targets[o.id]}
                  onClick={() => confirm("Change provider and resend? Check the old provider first to avoid double delivery.") &&
                    act({ action: "a.order-resend", orderId: o.id, targetServiceId: targets[o.id] }, "Order resent to the new provider.")}>Change + resend</button>
              </span>
              <span className="row">
                <input className="input" style={{ width: 90, minHeight: 36 }} name="startCount" aria-label="Start count" inputMode="numeric"
                  value={c.start} onChange={(e) => setCounts({ ...counts, [o.id]: { ...c, start: e.target.value } })} placeholder="Start…" />
                <input className="input" style={{ width: 90, minHeight: 36 }} name="remainsCount" aria-label="Remains count" inputMode="numeric"
                  value={c.remains} onChange={(e) => setCounts({ ...counts, [o.id]: { ...c, remains: e.target.value } })} placeholder="Remains…" />
                <button className="btn btn-sm" onClick={() => act({ action: "a.order-counts", orderId: o.id, startCount: c.start, remains: c.remains }, "Start/remains saved.")}>Set counts</button>
              </span>
              <span className="row">
                <input className="input" style={{ width: 90, minHeight: 36 }} name="remains" aria-label="Remains quantity" inputMode="numeric"
                  value={remains[o.id] ?? ""} onChange={(e) => setRemains({ ...remains, [o.id]: e.target.value })} placeholder="Remains…" />
                <input className="input" style={{ width: 150, minHeight: 36 }} name="reason" aria-label="Refund reason"
                  value={reasons[o.id] ?? ""} onChange={(e) => setReasons({ ...reasons, [o.id]: e.target.value })} placeholder="Refund reason…" />
                <button className="btn btn-sm" onClick={() => act({ action: "a.order-partial", orderId: o.id, remains: Number(remains[o.id] || 0), reason: reasons[o.id] || "" }, "Partial refund sent for the remains.")}>Mark partial + refund</button>
              </span>
              <button className="btn btn-sm btn-danger" onClick={() => confirm("Cancel and refund the full charge to the customer?") &&
                act({ action: "a.order-cancel", orderId: o.id, reason: reasons[o.id] || "" }, "Order canceled and refunded.")}>Cancel + refund</button>
            </>}
            {o.provider_order_id && <button className="btn btn-sm" onClick={async () => {
              try { const r = await run({ action: "a.order-refill", orderId: o.id }); alert(`Refill: ${JSON.stringify(r.provider)}`); }
              catch (e) { err(e); }
            }}>Refill</button>}
          </div></td>
        </tr>; })}</tbody></table></div>)}
    <Pager page={page} setPage={setPage} total={orders.length} />
  </div>);
}

function Customers({ data, run, err }: { data: R; run: Run; err: (e: unknown) => void }) {
  const [search, setSearch] = useState(""); const [tab, setTab] = useState("all");
  const [page, setPage] = useState(0); const [selected, setSelected] = useState<string[]>([]);
  const [forms, setForms] = useState<Record<string, { amount: string; reason: string; discount: string }>>({});
  const [add, setAdd] = useState({ name: "", email: "", password: "", balance: "0", discountPct: "0" });
  const [bulkMsg, setBulkMsg] = useState({ title: "", body: "" });
  const all: R[] = data.customers ?? [];
  const customers = all.filter((c: R) =>
    (tab === "all" || c.status === tab) && `${c.name} ${c.email}`.toLowerCase().includes(search.toLowerCase()));
  const pageRows = customers.slice(page * 25, page * 25 + 25);
  const act = async (b: R, m: string) => { try { const r = await run(b, m); return r; } catch (e) { err(e); } };
  const toggle = (id: string) => setSelected(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  return (<div style={{ display: "grid", gap: 16 }}>
    <form className="card" onSubmit={async (e) => {
      e.preventDefault();
      const r = await act({ action: "a.customer-add", ...add, balance: Number(add.balance), discountPct: Number(add.discountPct) }, "Customer added.");
      if (r) { if (r.message) alert(r.message); setAdd({ name: "", email: "", password: "", balance: "0", discountPct: "0" }); }
    }}>
      <h2 style={{ fontSize: "1.3rem", marginBottom: 10 }}>Add user</h2>
      <div className="grid grid-3">
        <Field label="Name"><input className="input" name="name" required value={add.name} onChange={(e) => setAdd({ ...add, name: e.target.value })} /></Field>
        <Field label="Email"><input className="input" type="email" name="email" required value={add.email} onChange={(e) => setAdd({ ...add, email: e.target.value })} /></Field>
        <Field label="Password (blank = temporary)"><input className="input" name="password" value={add.password} onChange={(e) => setAdd({ ...add, password: e.target.value })} /></Field>
        <Field label="Starting balance USD"><input className="input" name="balance" inputMode="decimal" value={add.balance} onChange={(e) => setAdd({ ...add, balance: e.target.value })} /></Field>
        <Field label="Discount %"><input className="input" name="discountPct" inputMode="decimal" value={add.discountPct} onChange={(e) => setAdd({ ...add, discountPct: e.target.value })} /></Field>
        <div style={{ alignSelf: "end", marginBottom: 14 }}><button className="btn btn-primary">Add user</button></div>
      </div>
    </form>
    <div className="card">
      <div className="row" role="tablist" aria-label="User status" style={{ marginBottom: 12 }}>
        {[["all", "All users"], ["active", "Active"], ["suspended", "Banned"]].map(([v, label]) => (
          <button key={v} role="tab" aria-selected={tab === v} className={`btn btn-sm${tab === v ? " btn-primary" : ""}`}
            onClick={() => { setTab(v); setPage(0); }}>{label} ({v === "all" ? all.length : all.filter((c) => c.status === v).length})</button>
        ))}
        <button className="btn btn-sm" onClick={() => downloadCsv("users.csv",
          [["name", "email", "balance", "discount_pct", "orders", "spent", "status", "joined"],
           ...customers.map((c) => [c.name, c.email, c.balance, c.discount_pct, c.orders_count, c.spent, c.status, c.created_at])])}>Export CSV</button>
      </div>
      <Field label="Search users"><input className="input" name="search" value={search} onChange={(e) => { setSearch(e.target.value); setPage(0); }} placeholder="Name or email…" /></Field>
      {selected.length > 0 && <div className="toast">
        <strong>{selected.length} selected.</strong>
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn btn-sm btn-danger" onClick={() => confirm(`Ban ${selected.length} users?`) &&
            act({ action: "a.customers-bulk", customerIds: selected, bulkAction: "ban" }, "Users banned.")}>Bulk ban</button>
          <button className="btn btn-sm" onClick={() => act({ action: "a.customers-bulk", customerIds: selected, bulkAction: "unban" }, "Users unbanned.")}>Bulk unban</button>
          <input className="input" style={{ width: 180, minHeight: 36 }} name="bulkTitle" aria-label="Bulk message title"
            value={bulkMsg.title} onChange={(e) => setBulkMsg({ ...bulkMsg, title: e.target.value })} placeholder="Message title…" />
          <input className="input" style={{ width: 240, minHeight: 36 }} name="bulkBody" aria-label="Bulk message body"
            value={bulkMsg.body} onChange={(e) => setBulkMsg({ ...bulkMsg, body: e.target.value })} placeholder="Message…" />
          <button className="btn btn-sm btn-primary" onClick={async () => {
            const r = await act({ action: "a.customers-bulk", customerIds: selected, bulkAction: "message", ...bulkMsg }, "Message sent.");
            if (r?.message) alert(r.message);
          }}>Bulk message / email</button>
        </div>
        <div className="small muted" style={{ marginTop: 6 }}>Email sends only when SMTP is saved in Integrations; in-app always sends.</div>
      </div>}
      {customers.length === 0 ? <Empty title="No users here." body="Share your panel link — registrations appear here." /> : (
        <div className="tbl-wrap"><table className="tbl"><thead><tr><th></th><th>User</th><th>Balance / spent</th><th>Status</th><th>Add / deduct funds</th><th>Discount</th><th>Access</th><th></th></tr></thead>
          <tbody>{pageRows.map((c) => {
            const f = forms[c.id] ?? { amount: "", reason: "", discount: String(c.discount_pct ?? 0) };
            return <tr key={c.id}>
              <td><input type="checkbox" aria-label={`Select ${c.email}`} checked={selected.includes(c.id)} onChange={() => toggle(c.id)} /></td>
              <td><strong>{c.name}</strong><div className="small muted">{c.email} · joined {dateStr(c.created_at)}</div>
                <div className="small muted tnum">{c.orders_count ?? 0} orders · referral {c.referral_code || "—"}{c.totp_enabled ? " · 2FA on" : ""}</div></td>
              <td className="tnum">{money(c.balance ?? 0)}<div className="small muted">spent {money(c.spent ?? 0)}</div></td>
              <td><StatusChip status={c.status} /></td>
              <td><div className="row">
                <input className="input" style={{ width: 90, minHeight: 36 }} name="amount" aria-label="Amount" inputMode="decimal" value={f.amount}
                  onChange={(e) => setForms({ ...forms, [c.id]: { ...f, amount: e.target.value } })} placeholder="+5 / -2…" />
                <input className="input" style={{ width: 150, minHeight: 36 }} name="reason" aria-label="Reason" value={f.reason}
                  onChange={(e) => setForms({ ...forms, [c.id]: { ...f, reason: e.target.value } })} placeholder="Reason (ledger)…" />
                <button className="btn btn-sm" onClick={() => act({ action: "a.customer-adjust", customerId: c.id, amount: f.amount, reason: f.reason }, "Balance adjusted with ledger entry.")}>Apply</button>
              </div></td>
              <td><div className="row">
                <input className="input" style={{ width: 70, minHeight: 36 }} name="discount" aria-label="Discount percent" inputMode="decimal" value={f.discount}
                  onChange={(e) => setForms({ ...forms, [c.id]: { ...f, discount: e.target.value } })} />
                <button className="btn btn-sm" onClick={() => act({ action: "a.customer-discount", customerId: c.id, discountPct: Number(f.discount) }, "Discount saved. Applies to new orders.")}>Save %</button>
              </div></td>
              <td><div className="row">
                <button className="btn btn-sm" onClick={async () => {
                  if (!confirm(`Login as ${c.email}? Audit-logged; use Stop banner to return.`)) return;
                  const r = await act({ action: "a.customer-login-as", customerId: c.id }, "Opening customer view…");
                  if (r?.redirect) location.href = r.redirect;
                }}>Login as user</button>
                <button className="btn btn-sm" onClick={async () => {
                  if (!confirm(`Reset password for ${c.email}? A temporary password will be shown once.`)) return;
                  const r = await act({ action: "a.customer-reset-password", customerId: c.id }, "Password reset.");
                  if (r?.message) alert(r.message);
                }}>Reset password</button>
                <button className="btn btn-sm" onClick={() => confirm(`Disable API key for ${c.email}?`) && act({ action: "a.customer-api-reset", customerId: c.id }, "API key disabled.")}>Reset API key</button>
              </div></td>
              <td>{c.status === "active"
                ? <button className="btn btn-sm btn-danger" onClick={() => confirm(`Ban ${c.email}? Sessions and API key are disabled.`) && act({ action: "a.customer-status", customerId: c.id, status: "suspended" }, "User banned.")}>Ban</button>
                : <button className="btn btn-sm" onClick={() => act({ action: "a.customer-status", customerId: c.id, status: "active" }, "User unbanned.")}>Unban</button>}</td>
            </tr>;
          })}</tbody></table></div>)}
      <Pager page={page} setPage={setPage} total={customers.length} />
    </div>
  </div>);
}

function Payments({ data, run, err }: { data: R; run: Run; err: (e: unknown) => void }) {
  const [filter, setFilter] = useState("all"); const [search, setSearch] = useState(""); const [page, setPage] = useState(0);
  const act = async (b: R, m: string) => { try { await run(b, m); } catch (e) { err(e); } };
  const all: R[] = data.payments ?? [];
  const payments = all.filter((p: R) =>
    (filter === "all" || p.status === filter) && `${p.customer_email} ${p.method} ${p.proof}`.toLowerCase().includes(search.toLowerCase()));
  return (<div style={{ display: "grid", gap: 16 }}>
    <PaymentMethods data={data} run={run} err={err} />
    <div className="card">
      <h2 style={{ fontSize: "1.3rem", marginBottom: 6 }}>Transactions</h2>
      <p className="muted small">Manual: check proof against your Easypaisa/JazzCash/bank app, then approve. Gateway payments credit automatically by verified webhook. Approval credits exactly once.</p>
      <div className="grid grid-3">
        <Field label="Search transactions"><input className="input" name="search" value={search} onChange={(e) => { setSearch(e.target.value); setPage(0); }} placeholder="Customer, method, proof…" /></Field>
        <Field label="Status"><select className="input" name="filter" value={filter} onChange={(e) => { setFilter(e.target.value); setPage(0); }}>
          <option value="all">All</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option>
        </select></Field>
        <div style={{ alignSelf: "end", marginBottom: 14 }}>
          <button className="btn" onClick={() => downloadCsv("payments.csv",
            [["date", "customer", "method", "gateway", "amount", "fee", "promo", "status", "proof"],
             ...payments.map((p) => [p.created_at, p.customer_email, p.method, p.gateway, p.amount, p.fee_amount, p.promo_code, p.status, p.proof])])}>Export CSV</button>
        </div>
      </div>
      {payments.length === 0 ? <Empty title="No payments here." /> : (
        <div className="tbl-wrap"><table className="tbl"><thead><tr><th>When</th><th>Customer</th><th>Method / proof</th><th>Amount</th><th>Status</th><th></th></tr></thead>
          <tbody>{payments.slice(page * 25, page * 25 + 25).map((p: R) => <tr key={p.id}>
            <td>{dateStr(p.created_at)}</td><td>{p.customer_email}</td>
            <td><strong>{p.method}</strong>{p.gateway && p.gateway !== "manual" ? <span className="chip" style={{ marginLeft: 6 }}>{p.gateway}</span> : null}
              <div className="small muted" style={{ overflowWrap: "anywhere" }}>{p.proof}</div>
              {p.promo_code && <div className="small muted">Promo: {p.promo_code}</div>}</td>
            <td className="tnum">{money(p.amount)}{Number(p.fee_amount) > 0 && <div className="small muted">fee {money(p.fee_amount)}</div>}</td>
            <td><StatusChip status={p.status} /></td>
            <td>{p.status === "pending" && <div className="row">
              <button className="btn btn-sm btn-primary" onClick={() => confirm(`Approve ${money(p.amount)} for ${p.customer_email}?`) && act({ action: "a.payment-approve", paymentId: p.id }, "Payment approved and credited.")}>Approve</button>
              <button className="btn btn-sm btn-danger" onClick={() => act({ action: "a.payment-reject", paymentId: p.id }, "Payment rejected.")}>Reject</button>
            </div>}</td>
          </tr>)}</tbody></table></div>)}
      <Pager page={page} setPage={setPage} total={payments.length} />
    </div>
  </div>);
}
function Providers({ data, run, err, ok }: { data: R; run: Run; err: (e: unknown) => void; ok: (t: string) => void }) {
  const [form, setForm] = useState(() => {
    try {
      const pre = JSON.parse(sessionStorage.getItem("pf-provider-prefill") || "null");
      if (pre) { sessionStorage.removeItem("pf-provider-prefill"); return { name: pre.name || "", url: pre.url || "", key: "", priority: "100", lowBalanceThreshold: "5" }; }
    } catch { /* ignore */ }
    return { name: "", url: "", key: "", priority: "100", lowBalanceThreshold: "5" };
  });
  const [settings, setSettings] = useState<Record<string, { priority: string; low: string }>>({});
  const [markup, setMarkup] = useState(String(data.tenant.markup_pct ?? 30));
  const act = async (b: R, m?: string) => { try { return await run(b, m); } catch (e) { err(e); } };
  return (<div style={{ display: "grid", gap: 16 }}>
    <form className="card" onSubmit={async (e) => {
      e.preventDefault();
      const r = await act({ action: "a.provider-add", ...form, priority: Number(form.priority), lowBalanceThreshold: Number(form.lowBalanceThreshold) }, "Provider saved. Key is encrypted. Now press Test, then Import.");
      if (r) setForm({ name: "", url: "", key: "", priority: "100", lowBalanceThreshold: "5" });
    }}>
      <h2 style={{ fontSize: "1.3rem", marginBottom: 6 }}>Add a provider</h2>
      <p className="muted small">Standard SMM API v2: your provider&apos;s API URL (usually ends in <code>/api/v2</code>) and API key from their panel. The key is encrypted with AES-256-GCM and never shown again.</p>
      <div className="grid grid-3">
        <Field label="Provider name"><input className="input" name="name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Example: MyProvider…" /></Field>
        <Field label="API URL"><input className="input" name="url" type="url" required spellCheck={false} value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://provider.com/api/v2…" /></Field>
        <Field label="API key"><input className="input" name="key" type="password" autoComplete="off" required value={form.key} onChange={(e) => setForm({ ...form, key: e.target.value })} /></Field>
        <Field label="Priority (lower = preferred)"><input className="input" name="priority" inputMode="numeric" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} /></Field>
        <Field label="Low-balance alert below (USD)"><input className="input" name="lowBalanceThreshold" inputMode="decimal" value={form.lowBalanceThreshold} onChange={(e) => setForm({ ...form, lowBalanceThreshold: e.target.value })} /></Field>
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
            <div className="small muted tnum">Balance: {p.balance != null ? `${money(p.balance)} ${p.currency}` : "not checked"}{p.last_checked_at ? ` · checked ${dateStr(p.last_checked_at)}` : ""}
              {p.balance != null && Number(p.balance) < Number(p.low_balance_threshold ?? 5) && <strong style={{ color: "var(--red)" }}> · LOW BALANCE</strong>}</div>
            <div className="small muted">Priority {p.priority ?? 100} · alert below {money(p.low_balance_threshold ?? 5)}{p.last_error ? ` · last error: ${p.last_error}` : ""}</div>
            <div className="row" style={{ marginTop: 8 }}>
              <input className="input" style={{ width: 90, minHeight: 36 }} aria-label="Priority" inputMode="numeric"
                value={settings[p.id]?.priority ?? String(p.priority ?? 100)}
                onChange={(e) => setSettings({ ...settings, [p.id]: { priority: e.target.value, low: settings[p.id]?.low ?? String(p.low_balance_threshold ?? 5) } })} />
              <input className="input" style={{ width: 90, minHeight: 36 }} aria-label="Low balance threshold" inputMode="decimal"
                value={settings[p.id]?.low ?? String(p.low_balance_threshold ?? 5)}
                onChange={(e) => setSettings({ ...settings, [p.id]: { priority: settings[p.id]?.priority ?? String(p.priority ?? 100), low: e.target.value } })} />
              <button className="btn btn-sm" onClick={() => act({ action: "a.provider-settings", providerId: p.id,
                priority: Number(settings[p.id]?.priority ?? p.priority ?? 100),
                lowBalanceThreshold: Number(settings[p.id]?.low ?? p.low_balance_threshold ?? 5) }, "Provider priority/alert saved.")}>Save priority</button>
            </div></div>
          <div className="row">
            <button className="btn btn-sm" onClick={async () => { const r = await act({ action: "a.provider-test", providerId: p.id }); if (r) ok(`Provider balance: ${JSON.stringify(r.provider)}`); }}>Test / balance</button>
            <button className="btn btn-sm btn-primary" onClick={async () => { const r = await act({ action: "a.provider-import", providerId: p.id, markup: Number(markup) }); if (r) ok(r.message || `Imported ${r.imported} services.`); }}>Import / sync services</button>
            {p.status === "active"
              ? <button className="btn btn-sm" onClick={() => act({ action: "a.provider-toggle", providerId: p.id, status: "disabled" }, "Provider disabled. New orders will stay pending for manual handling.")}>Disable</button>
              : <button className="btn btn-sm" onClick={() => act({ action: "a.provider-toggle", providerId: p.id, status: "active" }, "Provider enabled.")}>Enable</button>}
            <button className="btn btn-sm btn-danger" onClick={() => confirm(`Delete provider ${p.name}? Imported services stay, but stop auto-submitting.`) && act({ action: "a.provider-delete", providerId: p.id }, "Provider deleted.")}>Delete</button>
          </div>
        </div>))}
    </div>
    <div className="card">
      <h3 style={{ fontSize: "1.2rem", marginBottom: 10 }}>Provider API log</h3>
      {(data.providerLogs ?? []).length === 0 ? <Empty title="No provider calls logged yet." /> : (
        <div className="tbl-wrap"><table className="tbl"><thead><tr><th>When</th><th>Action</th><th>Status</th><th>Detail</th></tr></thead>
          <tbody>{data.providerLogs.slice(0, 50).map((l: R) => <tr key={l.id}>
            <td>{dateStr(l.created_at)}</td><td>{l.action}</td><td><StatusChip status={l.status === "ok" ? "active" : "failed"} /></td>
            <td className="small muted">{l.detail}</td></tr>)}</tbody></table></div>)}
    </div>
  </div>);
}

function Services({ data, run, err }: { data: R; run: Run; err: (e: unknown) => void }) {
  const empty = { serviceId: "", name: "", categoryId: "", description: "", rate: "", cost: "", min: "100", max: "100000", avgTime: "", kind: "standard", packages: "", status: "active", serviceType: "default", refillEnabled: true, cancelEnabled: true, dripEnabled: true };
  const [form, setForm] = useState<R>(empty);
  const [catName, setCatName] = useState("");
  const [markup, setMarkup] = useState(String(data.tenant.markup_pct ?? 30));
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0); const [selected, setSelected] = useState<string[]>([]);
  const [bulkMarkup, setBulkMarkup] = useState("30"); const [bulkCategory, setBulkCategory] = useState("");
  const [calcMarkup, setCalcMarkup] = useState("30");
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
        <div className="card card-flat" style={{ padding: 14, marginBottom: 14 }}>
          <strong className="small">Live profit calculator (per 1000)</strong>
          <div className="row" style={{ marginTop: 8 }}>
            <span className="small muted">Cost {money(form.cost || 0)} · Sell {money(form.rate || 0)} ·
              Profit <strong style={{ color: "var(--green)" }}>{money(Number(form.rate || 0) - Number(form.cost || 0))}</strong>
              {Number(form.cost) > 0 && ` · margin ${(((Number(form.rate || 0) - Number(form.cost || 0)) / Number(form.cost)) * 100).toFixed(1)}%`}</span>
          </div>
          <div className="row" style={{ marginTop: 8 }}>
            <input className="input" style={{ width: 100, minHeight: 36 }} name="calcMarkup" aria-label="Markup percent" inputMode="decimal"
              value={calcMarkup} onChange={(e) => setCalcMarkup(e.target.value)} />
            <button type="button" className="btn btn-sm" onClick={() => {
              const cost = Number(form.cost || 0);
              if (cost > 0) setForm({ ...form, rate: (cost * (1 + Number(calcMarkup || 0) / 100)).toFixed(4) });
            }}>Set price = cost + {calcMarkup}%</button>
          </div>
        </div>
        <div className="grid grid-2">
          <Field label="Service type"><select className="input" name="serviceType" value={form.serviceType} onChange={(e) => setForm({ ...form, serviceType: e.target.value })}>
            <option value="default">Default</option><option value="package">Package</option>
            <option value="subscription">Subscription</option><option value="custom">Custom</option></select></Field>
          <Field label="Status"><select className="input" name="status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
            <option value="active">Active</option><option value="disabled">Disabled</option></select></Field>
        </div>
        <div className="row" style={{ marginBottom: 14 }}>
          {(["refillEnabled", "cancelEnabled", "dripEnabled"] as const).map((key) => (
            <label key={key} className="row small">
              <input type="checkbox" checked={Boolean(form[key])} onChange={(e) => setForm({ ...form, [key]: e.target.checked })} />
              {key.replace("Enabled", "")} allowed
            </label>
          ))}
        </div>
        <div className="row"><button className="btn btn-primary">{form.serviceId ? "Save service" : "Add service"}</button>
          {form.serviceId && <button type="button" className="btn" onClick={() => setForm(empty)}>Cancel edit</button>}</div>
      </form>
      <div style={{ display: "grid", gap: 16 }}>
        <form className="card" onSubmit={async (e) => { e.preventDefault(); if (await act({ action: "a.category-add", name: catName }, "Category added.")) setCatName(""); }}>
          <h3 style={{ fontSize: "1.2rem", marginBottom: 10 }}>Categories</h3>
          <div style={{ display: "grid", gap: 8, marginBottom: 12 }}>
            {(data.categories ?? []).map((c: R, i: number) => (
              <div key={c.id} className="spread">
                <span className="chip">{c.name}</span>
                <span className="row">
                  <button type="button" className="btn btn-sm" disabled={i === 0} aria-label={`Move ${c.name} up`}
                    onClick={() => { const ids = data.categories.map((x: R) => x.id); [ids[i - 1], ids[i]] = [ids[i], ids[i - 1]];
                      void act({ action: "a.category-reorder", categoryIds: ids }, "Category order saved."); }}>↑</button>
                  <button type="button" className="btn btn-sm" disabled={i === data.categories.length - 1} aria-label={`Move ${c.name} down`}
                    onClick={() => { const ids = data.categories.map((x: R) => x.id); [ids[i + 1], ids[i]] = [ids[i], ids[i + 1]];
                      void act({ action: "a.category-reorder", categoryIds: ids }, "Category order saved."); }}>↓</button>
                  <button type="button" className="btn btn-sm btn-danger"
                    onClick={() => confirm(`Delete category ${c.name}? Services keep working without a category.`) && act({ action: "a.category-delete", categoryId: c.id }, "Category deleted.")}>Delete</button>
                </span>
              </div>
            ))}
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
      <div className="grid grid-2">
        <Field label="Search services"><input className="input" name="search" value={search} onChange={(e) => { setSearch(e.target.value); setPage(0); }} placeholder="Service or category…" /></Field>
        <div style={{ alignSelf: "end", marginBottom: 14 }}>
          <button className="btn" onClick={() => downloadCsv("services.csv",
            [["name", "category", "type", "price_per_1000", "cost_per_1000", "profit_per_1000", "min", "max", "status"],
             ...services.map((s) => [s.name, s.category, s.service_type || s.kind, s.rate_per_1000, s.cost_per_1000,
               (Number(s.rate_per_1000) - Number(s.cost_per_1000)).toFixed(6), s.min_qty, s.max_qty, s.status])])}>Export CSV</button>
        </div>
      </div>
      {selected.length > 0 && <div className="toast">
        <strong>{selected.length} services selected.</strong>
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn btn-sm" onClick={() => act({ action: "a.services-bulk", serviceIds: selected, bulkAction: "enable" }, "Services enabled.")}>Enable</button>
          <button className="btn btn-sm" onClick={() => act({ action: "a.services-bulk", serviceIds: selected, bulkAction: "disable" }, "Services disabled.")}>Disable</button>
          <input className="input" style={{ width: 90, minHeight: 36 }} name="bulkMarkup" aria-label="Bulk markup percent" inputMode="decimal" value={bulkMarkup} onChange={(e) => setBulkMarkup(e.target.value)} />
          <button className="btn btn-sm" onClick={() => act({ action: "a.services-bulk", serviceIds: selected, bulkAction: "markup", markup: Number(bulkMarkup) }, "Selected prices updated.")}>Apply markup %</button>
          <select className="input" style={{ width: 190, minHeight: 36 }} aria-label="Move to category" value={bulkCategory} onChange={(e) => setBulkCategory(e.target.value)}>
            <option value="">Move to category…</option>
            {(data.categories ?? []).map((c: R) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <button className="btn btn-sm" disabled={!bulkCategory} onClick={() => act({ action: "a.services-bulk", serviceIds: selected, bulkAction: "category", categoryId: bulkCategory }, "Services moved.")}>Move</button>
        </div>
      </div>}
      {services.length === 0 ? <Empty title="No services yet." body="Import from a provider or add one above." /> : (
        <div className="tbl-wrap"><table className="tbl"><thead><tr><th></th><th>Service</th><th>Price / cost / profit</th><th>Min–Max</th><th>Status</th><th></th></tr></thead>
          <tbody>{services.slice(page * 25, page * 25 + 25).map((s) => <tr key={s.id}>
            <td><input type="checkbox" aria-label={`Select ${s.name}`} checked={selected.includes(s.id)}
              onChange={() => setSelected(selected.includes(s.id) ? selected.filter((x) => x !== s.id) : [...selected, s.id])} /></td>
            <td><strong>{s.name}</strong><div className="small muted">{s.category || "—"} · {s.service_type || s.kind}{s.provider_service_id ? ` · provider #${s.provider_service_id}` : ""}
              {s.refill_enabled ? " · refill" : ""}{s.cancel_enabled ? " · cancel" : ""}{s.drip_enabled ? " · drip" : ""}</div></td>
            <td className="tnum">{money(s.rate_per_1000)}<div className="small muted">cost {money(s.cost_per_1000)}</div>
              <div className="small" style={{ color: "var(--green)", fontWeight: 700 }}>profit {money(Number(s.rate_per_1000) - Number(s.cost_per_1000))}</div></td>
            <td className="tnum">{s.min_qty}–{s.max_qty}</td><td><StatusChip status={s.status} /></td>
            <td><div className="row">
              <button className="btn btn-sm" onClick={() => setForm({ serviceId: s.id, name: s.name, categoryId: s.category_id || "", description: s.description || "", rate: String(s.rate_per_1000), cost: String(s.cost_per_1000), min: String(s.min_qty), max: String(s.max_qty), avgTime: s.avg_time || "", kind: s.kind, packages: s.packages || "", status: s.status, serviceType: s.service_type || "default", refillEnabled: s.refill_enabled !== false, cancelEnabled: s.cancel_enabled !== false, dripEnabled: s.drip_enabled !== false })}>Edit</button>
              {s.status === "active"
                ? <button className="btn btn-sm" onClick={() => act({ action: "a.service-toggle", serviceId: s.id, status: "disabled" }, "Service hidden from customers.")}>Disable</button>
                : <button className="btn btn-sm" onClick={() => act({ action: "a.service-toggle", serviceId: s.id, status: "active" }, "Service is live again.")}>Enable</button>}
              <button className="btn btn-sm btn-danger" onClick={() => confirm(`Delete service ${s.name}?`) && act({ action: "a.service-delete", serviceId: s.id }, "Service deleted.")}>Delete</button>
            </div></td></tr>)}</tbody></table></div>)}
      <Pager page={page} setPage={setPage} total={services.length} />
    </div>
  </div>);
}


function Coupons({ data, run, err }: { data: R; run: Run; err: (e: unknown) => void }) {
  const empty = { code: "", kind: "balance", amount: "1", percent: "0", minAmount: "0", expiresAt: "", maxUses: "100", maxPerUser: "1", firstDepositOnly: false };
  const [form, setForm] = useState<R>(empty);
  const act = async (b: R, m: string) => { try { await run(b, m); return true; } catch (e) { err(e); return false; } };
  return (<div className="grid grid-2" style={{ alignItems: "start" }}>
    <form className="card" onSubmit={async (e) => {
      e.preventDefault();
      if (await act({ action: "a.coupon-add", ...form, amount: Number(form.amount), percent: Number(form.percent),
        minAmount: Number(form.minAmount), maxUses: Number(form.maxUses), maxPerUser: Number(form.maxPerUser),
        expiresAt: form.expiresAt ? new Date(form.expiresAt).toISOString() : "" }, "Promocode created.")) setForm(empty);
    }}>
      <h2 style={{ fontSize: "1.3rem", marginBottom: 12 }}>Create promocode</h2>
      <p className="muted small"><strong>Balance coupon</strong> credits wallet when redeemed in Add funds.
        <strong> Deposit bonus</strong> is entered during Add funds and credits on approval (percent or fixed).</p>
      <Field label="Code"><input className="input" name="code" spellCheck={false} required value={form.code}
        onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} placeholder="EID2026…" /></Field>
      <div className="grid grid-2">
        <Field label="Kind"><select className="input" name="kind" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
          <option value="balance">Balance coupon</option><option value="deposit_bonus">Deposit bonus %</option></select></Field>
        <Field label={form.kind === "deposit_bonus" ? "Fixed bonus USD (0 = use %)" : "Amount (USD)"}>
          <input className="input" name="amount" inputMode="decimal" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Field>
        {form.kind === "deposit_bonus" && <Field label="Bonus % of deposit">
          <input className="input" name="percent" inputMode="decimal" value={form.percent} onChange={(e) => setForm({ ...form, percent: e.target.value })} /></Field>}
        <Field label="Minimum deposit (USD)"><input className="input" name="minAmount" inputMode="decimal" value={form.minAmount} onChange={(e) => setForm({ ...form, minAmount: e.target.value })} /></Field>
        <Field label="Expires"><input className="input" type="datetime-local" name="expiresAt" value={form.expiresAt} onChange={(e) => setForm({ ...form, expiresAt: e.target.value })} /></Field>
        <Field label="Max total uses"><input className="input" name="maxUses" inputMode="numeric" value={form.maxUses} onChange={(e) => setForm({ ...form, maxUses: e.target.value })} /></Field>
        <Field label="Max per user"><input className="input" name="maxPerUser" inputMode="numeric" value={form.maxPerUser} onChange={(e) => setForm({ ...form, maxPerUser: e.target.value })} /></Field>
      </div>
      <label className="row" style={{ marginBottom: 16 }}>
        <input type="checkbox" checked={form.firstDepositOnly} onChange={(e) => setForm({ ...form, firstDepositOnly: e.target.checked })} />
        First deposit only
      </label>
      <button className="btn btn-primary">Create promocode</button>
    </form>
    <div className="card"><h3 style={{ fontSize: "1.2rem", marginBottom: 10 }}>Promocodes</h3>
      {(data.coupons ?? []).length === 0 ? <Empty title="No promocodes yet." /> : data.coupons.map((c: R) => (
        <div key={c.id} className="spread" style={{ borderBottom: "1px solid var(--line)", padding: "10px 0" }}>
          <div><strong><code>{c.code}</code></strong>
            <div className="small muted tnum">{c.kind === "deposit_bonus"
              ? `${Number(c.percent) > 0 ? `${Number(c.percent)}%` : money(c.amount)} deposit bonus`
              : `${money(c.amount)} balance`} · used {c.used_count}/{c.max_uses}
              {Number(c.min_amount) > 0 ? ` · min ${money(c.min_amount)}` : ""}
              {c.first_deposit_only ? " · first deposit" : ""}
              {c.expires_at ? ` · expires ${dateStr(c.expires_at)}` : ""}</div></div>
          <span className="row"><StatusChip status={c.status} />
          {c.status === "active"
            ? <button className="btn btn-sm" onClick={() => act({ action: "a.coupon-toggle", couponId: c.id, status: "disabled" }, "Promocode disabled.")}>Disable</button>
            : <button className="btn btn-sm" onClick={() => act({ action: "a.coupon-toggle", couponId: c.id, status: "active" }, "Promocode enabled.")}>Enable</button>}
          <button className="btn btn-sm btn-danger" onClick={() => act({ action: "a.coupon-delete", couponId: c.id }, "Promocode deleted.")}>Delete</button></span>
        </div>))}
    </div>
  </div>);
}

function Tickets({ data, run, err }: { data: R; run: Run; err: (e: unknown) => void }) {
  const [replies, setReplies] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState("all"); const [search, setSearch] = useState("");
  const msgs: R[] = data.ticketMessages ?? [];
  const act = async (b: R, m: string) => { try { await run(b, m); } catch (e) { err(e); } };
  const tickets: R[] = (data.tickets ?? []).filter((t: R) =>
    (filter === "all" || t.status === filter || t.priority === filter || t.category === filter) &&
    `${t.subject} ${t.customer_email}`.toLowerCase().includes(search.toLowerCase()));
  return (<div style={{ display: "grid", gap: 14 }}>
    <div className="card"><div className="grid grid-2">
      <Field label="Search tickets"><input className="input" name="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Subject or customer…" /></Field>
      <Field label="Filter"><select className="input" name="filter" value={filter} onChange={(e) => setFilter(e.target.value)}>
        <option value="all">All tickets</option><option value="open">Open</option><option value="answered">Answered</option>
        <option value="closed">Closed</option><option value="urgent">Urgent</option><option value="high">High priority</option>
        <option value="order">Order</option><option value="payment">Payment</option><option value="account">Account</option>
      </select></Field>
    </div></div>
    {tickets.length === 0 ? <div className="card"><Empty title="No tickets here." body="Customer support requests appear here." /></div> :
    tickets.map((t: R) => (
      <article key={t.id} className="card">
        <div className="spread"><div><strong>{t.subject}</strong>
          <div className="small muted">{t.customer_email} · {dateStr(t.created_at)}</div></div>
          <span className="row"><span className="chip">{t.category || "general"}</span>
            <span className="chip">{t.priority || "normal"}</span><StatusChip status={t.status} /></span></div>
        <div style={{ display: "grid", gap: 8, margin: "12px 0" }}>
          {msgs.filter((m) => m.ticket_id === t.id).map((m) => (
            <div key={m.id} className="toast" style={{ margin: 0, background: m.author_role === "admin" ? "var(--accent-soft)" : "var(--surface2)" }}>
              <strong className="small">{m.author_role === "admin" ? "You" : "Customer"} · {dateStr(m.created_at)}</strong><div>{m.body}</div></div>))}
        </div>
        {t.status !== "closed" && <>
          {(data.cannedReplies ?? []).length > 0 && <div className="row" style={{ marginBottom: 10 }}>
            <span className="small muted">Canned:</span>
            {data.cannedReplies.map((r: string, i: number) => (
              <button key={i} className="btn btn-sm" onClick={() => setReplies({ ...replies, [t.id]: r })}>{r.slice(0, 34)}…</button>
            ))}
          </div>}
          <form className="row" onSubmit={async (e) => {
            e.preventDefault();
            await act({ action: "a.ticket-reply", ticketId: t.id, message: replies[t.id] || "" }, "Reply sent. Customer notified in-app.");
            setReplies({ ...replies, [t.id]: "" });
          }}>
            <input className="input" style={{ flex: 1, minWidth: 200 }} name="reply" aria-label="Reply" required value={replies[t.id] || ""}
              onChange={(e) => setReplies({ ...replies, [t.id]: e.target.value })} placeholder="Reply to customer…" />
            <button className="btn btn-primary">Reply</button>
            <button type="button" className="btn" onClick={() => act({ action: "a.ticket-close", ticketId: t.id }, "Ticket closed.")}>Close</button>
          </form>
        </>}
      </article>
    ))}
  </div>);
}
function Settings({ data, run, err, ok }: { data: R; run: Run; err: (e: unknown) => void; ok: (t: string) => void }) {
  const t = data.tenant;
  const [form, setForm] = useState({ name: t.name, theme: t.theme, accent: t.accent, announcement: t.announcement || "",
    paymentDetails: t.payment_details || "", whatsapp: t.whatsapp || "", telegram: t.telegram || "", language: t.language, currency: t.currency, minDeposit: String(t.min_deposit ?? "1"),
    guestOrderEnabled: Boolean(t.guest_order_enabled), referralBonusPct: String(t.referral_bonus_pct ?? "0"), lowBalanceThreshold: String(t.low_balance_threshold ?? "2") });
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
          <option value="en">English</option><option value="ur">Urdu (RTL)</option><option value="ar">Arabic (RTL)</option>
          <option value="hi">Hindi</option><option value="es">Spanish</option><option value="fr">French</option>
          <option value="de">German</option><option value="pt">Portuguese</option><option value="tr">Turkish</option><option value="id">Indonesian</option></select></Field>
        <Field label="Default display currency"><select className="input" name="currency" value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })}>
          {CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="WhatsApp number"><input className="input" name="whatsapp" value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} placeholder="923001234567…" /></Field>
        <Field label="Telegram username"><input className="input" name="telegram" value={form.telegram} onChange={(e) => setForm({ ...form, telegram: e.target.value })} placeholder="@yourpanel…" /></Field>
        <Field label="Minimum deposit (USD)"><input className="input" name="minDeposit" inputMode="decimal" value={form.minDeposit} onChange={(e) => setForm({ ...form, minDeposit: e.target.value })} /></Field>
        <Field label="Panel address"><input className="input" value={t.address} disabled /></Field>
        <Field label="Referral bonus % of deposits"><input className="input" name="referralBonusPct" inputMode="decimal" value={form.referralBonusPct} onChange={(e) => setForm({ ...form, referralBonusPct: e.target.value })} /></Field>
        <Field label="Low platform-wallet warning below (USD)"><input className="input" name="lowBalanceThreshold" inputMode="decimal" value={form.lowBalanceThreshold} onChange={(e) => setForm({ ...form, lowBalanceThreshold: e.target.value })} /></Field>
      </div>
      <label className="row" style={{ marginBottom: 14 }}>
        <input type="checkbox" checked={form.guestOrderEnabled} onChange={(e) => setForm({ ...form, guestOrderEnabled: e.target.checked })} />
        Fast / guest order on landing page (pay first, account created automatically)
      </label>
      <Field label="Announcement (shown to customers)"><textarea className="input" name="announcement" value={form.announcement} onChange={(e) => setForm({ ...form, announcement: e.target.value })} /></Field>
      <Field label="Payment details (shown on Add funds)" hint="Your Easypaisa / JazzCash / bank details. Customers pay you directly, then submit proof.">
        <textarea className="input" name="paymentDetails" value={form.paymentDetails} onChange={(e) => setForm({ ...form, paymentDetails: e.target.value })} /></Field>
      <button className="btn btn-primary">Save settings</button>
    </form>
    <div className="card"><p className="muted" style={{ margin: 0 }}>Subdomain, custom domain and DNS records live in the <strong>Domain</strong> tab. Theme, landing layout and hero text live in <strong>Design</strong>. WhatsApp, Telegram and analytics live in <strong>Integrations</strong>.</p></div>
  </div>);
}


function PaymentMethods({ data, run, err }: { data: R; run: Run; err: (e: unknown) => void }) {
  const empty = { methodId: "", name: "", details: "", instructions: "", minAmount: "1", maxAmount: "0",
    bonusPct: "0", feePct: "0", countries: "", status: "active", gateway: "manual",
    secretKey: "", webhookSecret: "", clientId: "", clientSecret: "", webhookId: "", mode: "sandbox", logoUrl: "", accountId: "", publicKey: "",
    apiKey: "", ipnSecret: "" };
  const [form, setForm] = useState<R>(empty);
  const [webhookUrl, setWebhookUrl] = useState("");
  const act = async (b: R, m: string) => { try { const r = await run(b, m); return r; } catch (e) { err(e); } };
  const gateway = form.gateway;
  return (<div className="grid grid-2" style={{ alignItems: "start" }}>
    <form className="card" onSubmit={async (e) => {
      e.preventDefault();
      const r = await act({ action: "a.payment-method-save", ...form,
        minAmount: Number(form.minAmount), maxAmount: Number(form.maxAmount),
        bonusPct: Number(form.bonusPct), feePct: Number(form.feePct) },
        form.methodId ? "Payment method updated." : "Payment method added. Customers see it in Add funds.");
      if (r) { if (r.webhookUrl) setWebhookUrl(r.webhookUrl); setForm(empty); }
    }}>
      <h2 style={{ fontSize: "1.3rem", marginBottom: 6 }}>{form.methodId ? "Edit payment method" : "Add payment method"}</h2>
      <p className="muted small">Manual: Easypaisa/JazzCash/bank/crypto proof + your approval.
        Gateway: customer pays on Stripe/PayPal/NOWPayments, verified webhook credits exactly once. Paste your own keys here — encrypted, never shown again.</p>
      <div className="grid grid-2">
        <Field label="Gateway"><select className="input" name="gateway" value={gateway} onChange={(e) => setForm({ ...form, gateway: e.target.value })}>
          <option value="manual">Manual (Easypaisa/JazzCash/bank/Raast/UPI/bKash/crypto)</option>
          <option value="stripe">Stripe (instant)</option><option value="paypal">PayPal (instant)</option>
          <option value="crypto_gateway">Crypto gateway (NOWPayments, instant)</option>
          <option value="razorpay">Razorpay</option><option value="paystack">Paystack</option>
          <option value="flutterwave">Flutterwave</option><option value="mercadopago">Mercado Pago</option>
          <option value="coinbase">Coinbase Commerce</option><option value="binance_pay">Binance Pay</option>
          <option value="perfectmoney">Perfect Money</option><option value="payeer">Payeer</option>
          <option value="skrill">Skrill</option><option value="neteller">Neteller</option>
          <option value="cashapp">Cash App</option><option value="venmo">Venmo</option>
          <option value="zelle">Zelle</option><option value="wise">Wise</option>
          <option value="upi">UPI</option><option value="bkash">bKash</option><option value="nagad">Nagad</option>
          </select></Field>
        <Field label="Method name"><input className="input" name="name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Easypaisa…" /></Field>
      </div>
      <Field label="Payment logo (optional)"><ImageUpload slug={data.tenant.slug} value={form.logoUrl} onChange={(url) => setForm({ ...form, logoUrl: url })} label="Upload logo" /></Field>
      {!["manual","stripe","paypal","crypto_gateway"].includes(gateway) && <div className="grid grid-2">
        <Field label="Account / merchant ID (your credential)"><input className="input" name="accountId" autoComplete="off" value={form.accountId} onChange={(e) => setForm({ ...form, accountId: e.target.value })} placeholder="Your account ID / email / number…" /></Field>
        <Field label="API key / secret (paste here, encrypted)" hint="Blank keeps the saved key. Customers pay to your account; submit proof, you approve."><input className="input" name="apiKey" type="password" autoComplete="off" value={form.apiKey} onChange={(e) => setForm({ ...form, apiKey: e.target.value })} /></Field>
        <Field label="Account details shown to customer"><textarea className="input" name="details" value={form.details} onChange={(e) => setForm({ ...form, details: e.target.value })} placeholder="Pay to this account, then submit transaction ID…" /></Field>
        <Field label="Instructions"><input className="input" name="instructions" value={form.instructions} onChange={(e) => setForm({ ...form, instructions: e.target.value })} /></Field>
      </div>}
      {gateway === "manual" && <>
        <Field label="Account details shown to customer"><textarea className="input" name="details" value={form.details} onChange={(e) => setForm({ ...form, details: e.target.value })} placeholder="0300-1234567 — Account title: Your Name…" /></Field>
        <Field label="Instructions"><input className="input" name="instructions" value={form.instructions} onChange={(e) => setForm({ ...form, instructions: e.target.value })} placeholder="Send, then submit transaction ID…" /></Field>
      </>}
      {gateway === "stripe" && <div className="grid grid-2">
        <Field label="Stripe secret key (paste here)" hint="Blank keeps the saved key."><input className="input" name="secretKey" type="password" autoComplete="off" value={form.secretKey} onChange={(e) => setForm({ ...form, secretKey: e.target.value })} placeholder="sk_live_…" /></Field>
        <Field label="Stripe webhook secret (paste here)"><input className="input" name="webhookSecret" type="password" autoComplete="off" value={form.webhookSecret} onChange={(e) => setForm({ ...form, webhookSecret: e.target.value })} placeholder="whsec_…" /></Field>
      </div>}
      {gateway === "paypal" && <div className="grid grid-2">
        <Field label="PayPal client ID (paste here)"><input className="input" name="clientId" autoComplete="off" value={form.clientId} onChange={(e) => setForm({ ...form, clientId: e.target.value })} /></Field>
        <Field label="PayPal client secret (paste here)"><input className="input" name="clientSecret" type="password" autoComplete="off" value={form.clientSecret} onChange={(e) => setForm({ ...form, clientSecret: e.target.value })} /></Field>
        <Field label="PayPal webhook ID (paste here)"><input className="input" name="webhookId" autoComplete="off" value={form.webhookId} onChange={(e) => setForm({ ...form, webhookId: e.target.value })} /></Field>
        <Field label="Mode"><select className="input" name="mode" value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value })}>
          <option value="sandbox">Sandbox</option><option value="live">Live</option></select></Field>
      </div>}
      {gateway === "crypto_gateway" && <div className="grid grid-2">
        <Field label="NOWPayments API key (paste here)"><input className="input" name="apiKey" type="password" autoComplete="off" value={form.apiKey} onChange={(e) => setForm({ ...form, apiKey: e.target.value })} /></Field>
        <Field label="NOWPayments IPN secret (paste here)"><input className="input" name="ipnSecret" type="password" autoComplete="off" value={form.ipnSecret} onChange={(e) => setForm({ ...form, ipnSecret: e.target.value })} /></Field>
      </div>}
      <div className="grid grid-3">
        <Field label="Minimum (USD)"><input className="input" name="minAmount" inputMode="decimal" value={form.minAmount} onChange={(e) => setForm({ ...form, minAmount: e.target.value })} /></Field>
        <Field label="Maximum USD (0 = none)"><input className="input" name="maxAmount" inputMode="decimal" value={form.maxAmount} onChange={(e) => setForm({ ...form, maxAmount: e.target.value })} /></Field>
        <Field label="Bonus %"><input className="input" name="bonusPct" inputMode="decimal" value={form.bonusPct} onChange={(e) => setForm({ ...form, bonusPct: e.target.value })} /></Field>
        <Field label="Fee % deducted"><input className="input" name="feePct" inputMode="decimal" value={form.feePct} onChange={(e) => setForm({ ...form, feePct: e.target.value })} /></Field>
        <Field label="Countries (blank = all)"><input className="input" name="countries" value={form.countries} onChange={(e) => setForm({ ...form, countries: e.target.value })} placeholder="PK,IN,BD…" /></Field>
        <Field label="Status"><select className="input" name="status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
          <option value="active">Active</option><option value="disabled">Disabled</option></select></Field>
      </div>
      {webhookUrl && <div className="toast"><strong>Webhook URL</strong> — paste this in your gateway dashboard:
        <div className="row" style={{ marginTop: 6 }}><code style={{ overflowWrap: "anywhere" }}>{webhookUrl}</code><CopyBtn text={webhookUrl} /></div></div>}
      <div className="row"><button className="btn btn-primary">{form.methodId ? "Save method" : "Add method"}</button>
        {form.methodId && <button type="button" className="btn" onClick={() => setForm(empty)}>Cancel edit</button>}</div>
    </form>
    <div className="card">
      <h3 style={{ fontSize: "1.2rem", marginBottom: 10 }}>Your payment methods</h3>
      {(data.paymentMethods ?? []).length === 0 ? <Empty title="No methods yet." /> : data.paymentMethods.map((m: R) => (
        <div key={m.id} className="spread" style={{ borderBottom: "1px solid var(--line)", padding: "11px 0" }}>
          <div style={{ minWidth: 0 }}><span className="row" style={{ gap: 10 }}>{m.logo_url ? <img src={m.logo_url} alt="" className="pay-logo" /> : <SocialBadge name={m.name} size={40} />}<strong>{m.name}</strong></span> <StatusChip status={m.status} />
            <span className="chip" style={{ marginLeft: 6 }}>{m.gateway || "manual"}{m.gateway && m.gateway !== "manual" ? (m.gateway_configured ? " · keys saved" : " · keys missing") : ""}</span>
            <div className="small muted" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{m.details || (m.gateway === "manual" ? "No account details yet — customers cannot pay." : "Gateway checkout.")}</div>
            <div className="small muted tnum">Min {money(m.min_amount)}{Number(m.max_amount) > 0 ? ` · Max ${money(m.max_amount)}` : ""}
              {Number(m.bonus_pct) > 0 ? ` · +${Number(m.bonus_pct)}% bonus` : ""}{Number(m.fee_pct) > 0 ? ` · ${Number(m.fee_pct)}% fee` : ""}
              {m.countries ? ` · ${m.countries}` : ""}</div></div>
          <div className="row">
            <button className="btn btn-sm" onClick={() => setForm({ ...empty, methodId: m.id, name: m.name, details: m.details || "",
              instructions: m.instructions || "", minAmount: String(m.min_amount), maxAmount: String(m.max_amount ?? 0),
              bonusPct: String(m.bonus_pct), feePct: String(m.fee_pct ?? 0), countries: m.countries || "",
              status: m.status, gateway: m.gateway || "manual", mode: m.gateway_mode || "sandbox", logoUrl: m.logo_url || "" })}>Edit</button>
            <button className="btn btn-sm btn-danger" onClick={() => confirm(`Delete ${m.name}?`) && act({ action: "a.payment-method-delete", methodId: m.id }, "Method deleted.")}>Delete</button>
          </div>
        </div>))}
    </div>
  </div>);
}
function DripAdmin({ data, run, err }: { data: R; run: Run; err: (e: unknown) => void }) {
  const act = async (b: R, m: string) => { try { await run(b, m); } catch (e) { err(e); } };
  return (<div className="card">
    <h2 style={{ fontSize: "1.3rem", marginBottom: 6 }}>Drip-feed &amp; subscriptions</h2>
    <p className="muted small">Each run becomes a normal order and is charged when it starts. Runs process from the platform scheduler; pause or cancel any drip-feed here.</p>
    {(data.dripOrders ?? []).length === 0 ? <Empty title="No drip-feed orders yet." body="Customers create them from the Drip-feed tab or API runs parameter." /> : (
      <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Customer</th><th>Service</th><th>Progress</th><th>Next run</th><th>Status</th><th></th></tr></thead>
        <tbody>{data.dripOrders.map((d: R) => <tr key={d.id}>
          <td>{d.customer_email}<div className="small muted" style={{ overflowWrap: "anywhere" }}>{d.link}</div></td>
          <td>{d.service_name}</td>
          <td className="tnum">{d.delivered_quantity}/{d.total_quantity} · run {d.completed_runs}/{d.runs} · every {d.interval_minutes} min</td>
          <td>{d.status === "active" ? dateStr(d.next_run_at) : "—"}</td>
          <td><StatusChip status={d.status} /></td>
          <td>{d.status !== "completed" && d.status !== "canceled" && <div className="row">
            {d.status === "active"
              ? <button className="btn btn-sm" onClick={() => act({ action: "a.drip-status", dripId: d.id, status: "paused" }, "Drip-feed paused.")}>Pause</button>
              : <button className="btn btn-sm btn-primary" onClick={() => act({ action: "a.drip-status", dripId: d.id, status: "active" }, "Drip-feed resumed.")}>Resume</button>}
            <button className="btn btn-sm btn-danger" onClick={() => confirm("Cancel remaining runs?") && act({ action: "a.drip-status", dripId: d.id, status: "canceled" }, "Drip-feed canceled.")}>Cancel</button>
          </div>}</td>
        </tr>)}</tbody></table></div>)}
  </div>);
}

function Announcements({ data, run, err, ok }: { data: R; run: Run; err: (e: unknown) => void; ok: (t: string) => void }) {
  const t = data.tenant;
  const [form, setForm] = useState({ title: "", body: "", setBanner: true });
  const [popup, setPopup] = useState({
    title: t.popup_title || "", body: t.popup_body || "", enabled: !!t.popup_enabled,
    startsAt: t.popup_starts_at ? String(t.popup_starts_at).slice(0, 16) : "",
    endsAt: t.popup_ends_at ? String(t.popup_ends_at).slice(0, 16) : "",
  });
  const [busy, setBusy] = useState("");
  return (<div className="grid grid-2" style={{ alignItems: "start" }}>
    <form className="card" onSubmit={async (e) => {
      e.preventDefault(); setBusy("announce");
      try { const r = await run({ action: "a.announce", ...form }); ok(r.message); setForm({ title: "", body: "", setBanner: true }); }
      catch (ex) { err(ex); } finally { setBusy(""); }
    }}>
      <h2 style={{ fontSize: "1.3rem", marginBottom: 6 }}>Announcement</h2>
      <p className="muted small">Sends an in-app notification to every active customer. Optionally also sets the banner on your landing page and dashboard.</p>
      <Field label="Title"><input className="input" name="title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Eid sale — 20% bonus…" /></Field>
      <Field label="Message"><textarea className="input" name="body" value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} placeholder="Details customers should know…" /></Field>
      <label className="row" style={{ marginBottom: 16 }}>
        <input type="checkbox" checked={form.setBanner} onChange={(e) => setForm({ ...form, setBanner: e.target.checked })} />
        Also show as banner on landing page
      </label>
      <BusyBtn busy={busy === "announce"} busyLabel="Sending…">Send to all customers</BusyBtn>
      {t.announcement && <div className="toast" style={{ marginTop: 16 }}><strong>Current banner:</strong> {t.announcement}</div>}
    </form>
    <form className="card" onSubmit={async (e) => {
      e.preventDefault(); setBusy("popup");
      try {
        await run({ action: "a.popup-save", title: popup.title, body: popup.body, enabled: popup.enabled,
          startsAt: popup.startsAt ? new Date(popup.startsAt).toISOString() : "", endsAt: popup.endsAt ? new Date(popup.endsAt).toISOString() : "" }, "Pop-up saved.");
      } catch (ex) { err(ex); } finally { setBusy(""); }
    }}>
      <h2 style={{ fontSize: "1.3rem", marginBottom: 6 }}>Pop-up message</h2>
      <p className="muted small">Shown once per visit on your landing page and customer dashboard. Dismissible. Schedule it for sales and announcements.</p>
      <label className="row" style={{ marginBottom: 14 }}>
        <input type="checkbox" checked={popup.enabled} onChange={(e) => setPopup({ ...popup, enabled: e.target.checked })} />
        Pop-up enabled
      </label>
      <Field label="Pop-up title"><input className="input" name="title" value={popup.title} onChange={(e) => setPopup({ ...popup, title: e.target.value })} placeholder="20% deposit bonus this week…" /></Field>
      <Field label="Pop-up message"><textarea className="input" name="body" value={popup.body} onChange={(e) => setPopup({ ...popup, body: e.target.value })} placeholder="Add funds with Easypaisa and get…" /></Field>
      <div className="grid grid-2">
        <Field label="Starts (optional)"><input className="input" type="datetime-local" name="startsAt" value={popup.startsAt} onChange={(e) => setPopup({ ...popup, startsAt: e.target.value })} /></Field>
        <Field label="Ends (optional)"><input className="input" type="datetime-local" name="endsAt" value={popup.endsAt} onChange={(e) => setPopup({ ...popup, endsAt: e.target.value })} /></Field>
      </div>
      {popup.title && <div className="card card-flat" style={{ padding: 16, marginBottom: 16 }}>
        <div className="small muted">Preview</div><strong>{popup.title}</strong>
        <p className="muted small" style={{ margin: "5px 0 0" }}>{popup.body}</p></div>}
      <BusyBtn busy={busy === "popup"} busyLabel="Saving…">Save pop-up</BusyBtn>
    </form>
  </div>);
}

function Appearance({ data, run, err, slug }: { data: R; run: Run; err: (e: unknown) => void; slug: string }) {
  const t = data.tenant;
  let faq0: { q: string; a: string }[] = [];
  try { faq0 = JSON.parse(t.faq_json || "[]"); } catch { faq0 = []; }
  const [form, setForm] = useState({
    theme: t.theme, accent: t.accent, landingLayout: t.landing_layout || themeBySlug(t.theme).landing,
    logoText: t.logo_text || "", heroTitle: t.hero_title || "", heroSubtitle: t.hero_subtitle || "", logoUrl: t.logo_url || "",
    seoTitle: t.seo_title || "", seoDescription: t.seo_description || "", seoKeywords: t.seo_keywords || "", ogImageUrl: t.og_image_url || "",
  });
  const [faq, setFaq] = useState(faq0);
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [dark, setDark] = useState(false);
  const [busy, setBusy] = useState(false);
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    try {
      await run({ action: "a.appearance", ...form, faq }, "Appearance saved. Reloading so the new layout applies…");
      setTimeout(() => location.reload(), 700);
    } catch (ex) { err(ex); setBusy(false); }
  };
  return (<form onSubmit={save} style={{ display: "grid", gap: 16 }}>
    <div className="card">
      <div className="spread">
        <div><h2 style={{ fontSize: "1.35rem" }}>Theme — layout, not just colour</h2>
          <p className="muted small" style={{ margin: "4px 0 0" }}>Each theme changes sidebar/topbar, dashboard density, landing hero and typography. Applies to landing page, customer panel and this admin.</p></div>
        <div className="row">
          <div className="row" role="tablist" aria-label="Preview device">
            {(["desktop", "mobile"] as const).map((d) => (
              <button key={d} type="button" role="tab" aria-selected={device === d}
                className={`btn btn-sm${device === d ? " btn-dark" : ""}`} onClick={() => setDevice(d)}>{d === "desktop" ? "Desktop" : "Mobile"}</button>
            ))}
          </div>
          <button type="button" className={`btn btn-sm${dark ? " btn-dark" : ""}`} onClick={() => setDark(!dark)}>{dark ? "Dark preview" : "Light preview"}</button>
        </div>
      </div>
      <div style={{ maxWidth: device === "mobile" ? 380 : 720, margin: "20px auto 4px" }}>
        <ThemePreview theme={themeBySlug(form.theme)} accent={form.accent} name={t.name} dark={dark} />
      </div>
      <div className="grid grid-3" style={{ marginTop: 20 }}>
        {THEMES.map((th) => (
          <button key={th.slug} type="button" className="card" aria-pressed={form.theme === th.slug}
            style={{ textAlign: "start", cursor: "pointer", outline: form.theme === th.slug ? `3px solid ${th.accent}` : "none" }}
            onClick={() => setForm({ ...form, theme: th.slug, accent: th.accent })}>
            <ThemePreview theme={th} name={t.name} dark={dark} />
            <strong style={{ display: "block", marginTop: 10 }}>{th.name}</strong>
            <span className="small muted">{th.layout} · {th.landing} landing · {th.density}</span>
          </button>
        ))}
      </div>
    </div>
    <div className="grid grid-2" style={{ alignItems: "start" }}>
      <div className="card">
        <h3 style={{ fontSize: "1.25rem", marginBottom: 12 }}>Landing page layout</h3>
        <div style={{ display: "grid", gap: 10 }}>
          {LANDING_LAYOUTS.map((l) => (
            <label key={l.slug} className="card card-flat" style={{ padding: 14, display: "flex", gap: 12, cursor: "pointer",
              outline: form.landingLayout === l.slug ? "3px solid var(--accent)" : "none" }}>
              <input type="radio" name="landingLayout" checked={form.landingLayout === l.slug}
                onChange={() => setForm({ ...form, landingLayout: l.slug })} />
              <span><strong>{l.name}</strong><span className="small muted" style={{ display: "block" }}>{l.blurb}</span></span>
            </label>
          ))}
        </div>
        <p className="small muted" style={{ marginTop: 12 }}>
          Preview live: <Link href={`/panel/${slug}`} target="_blank">open landing page</Link> after saving.
        </p>
      </div>
      <div className="card">
        <h3 style={{ fontSize: "1.25rem", marginBottom: 12 }}>Brand &amp; hero</h3>
        <Field label="Accent colour"><div className="row">
          <input type="color" aria-label="Accent colour" value={form.accent} onChange={(e) => setForm({ ...form, accent: e.target.value })}
            style={{ width: 52, height: 44, border: "1px solid var(--line)", borderRadius: 10, background: "var(--surface)" }} />
          <input className="input" style={{ width: 130 }} name="accent" value={form.accent} onChange={(e) => setForm({ ...form, accent: e.target.value })} />
        </div></Field>
        <Field label="Website logo image"><ImageUpload slug={slug} value={form.logoUrl} onChange={(url) => setForm({ ...form, logoUrl: url })} label="Upload logo" /></Field>
        <Field label="Logo text"><input className="input" name="logoText" value={form.logoText} onChange={(e) => setForm({ ...form, logoText: e.target.value })} placeholder={t.name} /></Field>
        <Field label="Hero title"><input className="input" name="heroTitle" value={form.heroTitle} onChange={(e) => setForm({ ...form, heroTitle: e.target.value })} placeholder={`Grow your accounts with ${t.name}…`} /></Field>
        <Field label="Hero subtitle"><textarea className="input" name="heroSubtitle" value={form.heroSubtitle} onChange={(e) => setForm({ ...form, heroSubtitle: e.target.value })} placeholder="Followers, likes and views at honest prices…" /></Field>
      </div>
    </div>
    <div className="card">
      <h3 style={{ fontSize: "1.25rem", marginBottom: 6 }}>SEO — Google &amp; social sharing</h3>
      <p className="muted small">Custom title/description for your panel on Google, WhatsApp and Facebook. Blank = smart defaults from your panel name.</p>
      <Field label="SEO title"><input className="input" name="seoTitle" value={form.seoTitle} onChange={(e) => setForm({ ...form, seoTitle: e.target.value })} placeholder={`${t.name} — Cheap SMM Panel | Followers, Likes, Views`} /></Field>
      <Field label="SEO description"><textarea className="input" name="seoDescription" value={form.seoDescription} onChange={(e) => setForm({ ...form, seoDescription: e.target.value })} placeholder="Buy Instagram followers, TikTok views, YouTube subscribers at honest prices. Fast delivery, Easypaisa/JazzCash accepted." /></Field>
      <div className="grid grid-2">
        <Field label="SEO keywords"><input className="input" name="seoKeywords" value={form.seoKeywords} onChange={(e) => setForm({ ...form, seoKeywords: e.target.value })} placeholder="smm panel, instagram followers, tiktok views" /></Field>
        <Field label="Share image (OG image)"><ImageUpload slug={slug} value={form.ogImageUrl} onChange={(url) => setForm({ ...form, ogImageUrl: url })} label="Upload share image" /></Field>
      </div>
    </div>
    <div className="card">
      <div className="spread"><h3 style={{ fontSize: "1.25rem" }}>Landing FAQ</h3>
        <button type="button" className="btn btn-sm" onClick={() => setFaq([...faq, { q: "", a: "" }])}>Add question</button></div>
      <div style={{ display: "grid", gap: 12, marginTop: 14 }}>
        {faq.map((f, i) => (
          <div key={i} className="grid grid-2" style={{ alignItems: "start" }}>
            <Field label={`Question ${i + 1}`}><input className="input" value={f.q}
              onChange={(e) => setFaq(faq.map((x, j) => j === i ? { ...x, q: e.target.value } : x))} /></Field>
            <div>
              <Field label="Answer"><textarea className="input" value={f.a}
                onChange={(e) => setFaq(faq.map((x, j) => j === i ? { ...x, a: e.target.value } : x))} /></Field>
              <button type="button" className="btn btn-sm btn-danger" onClick={() => setFaq(faq.filter((_, j) => j !== i))}>Remove</button>
            </div>
          </div>
        ))}
        {faq.length === 0 && <p className="muted small">No custom FAQ — sensible defaults show on the landing page.</p>}
      </div>
    </div>
    <div><BusyBtn busy={busy} busyLabel="Applying theme…">Save appearance</BusyBtn></div>
  </form>);
}


function Integrations({ data, run, err }: { data: R; run: Run; err: (e: unknown) => void }) {
  const t = data.tenant;
  const configured = data.integrationsConfigured ?? {};
  const [form, setForm] = useState({
    whatsapp: t.whatsapp || "", telegram: t.telegram || "", gaId: t.ga_id || "", metaPixelId: t.meta_pixel_id || "",
    socialInstagram: t.social_instagram || "", socialTiktok: t.social_tiktok || "",
    socialYoutube: t.social_youtube || "", socialFacebook: t.social_facebook || "", supportEmail: t.support_email || "",
    smtpHost: "", smtpPort: "587", smtpUser: "", smtpPass: "", smtpFrom: "", smtpSecure: false,
    webhookUrl: "", webhookSecret: "", telegramBotToken: "", telegramChatId: "",
  });
  const [busy, setBusy] = useState("");
  const test = async (kind: string) => {
    setBusy(kind);
    try { const r = await run({ action: "a.integration-test", kind }); alert(r.message); }
    catch (e) { err(e); } finally { setBusy(""); }
  };
  return (<form className="card" onSubmit={async (e) => {
    e.preventDefault(); setBusy("save");
    try { await run({ action: "a.integrations", ...form }, "Integrations saved. They now render/work on your panel."); }
    catch (ex) { err(ex); } finally { setBusy(""); }
  }}>
    <h2 style={{ fontSize: "1.35rem", marginBottom: 6 }}>Integrations</h2>
    <p className="muted small">WhatsApp becomes a floating chat button, socials appear in the footer, analytics load only with your IDs.
      Secret fields blank = keep saved value. Keys are encrypted.</p>
    <div className="grid grid-2">
      <Field label="WhatsApp number (with country code)"><input className="input" name="whatsapp" value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} placeholder="923001234567…" /></Field>
      <Field label="Telegram username"><input className="input" name="telegram" value={form.telegram} onChange={(e) => setForm({ ...form, telegram: e.target.value })} placeholder="@yourpanel…" /></Field>
      <Field label="Google Analytics ID"><input className="input" name="gaId" spellCheck={false} value={form.gaId} onChange={(e) => setForm({ ...form, gaId: e.target.value })} placeholder="G-XXXXXXXXXX…" /></Field>
      <Field label="Meta Pixel ID"><input className="input" name="metaPixelId" spellCheck={false} value={form.metaPixelId} onChange={(e) => setForm({ ...form, metaPixelId: e.target.value })} placeholder="123456789012345…" /></Field>
      <Field label="Instagram username"><input className="input" name="socialInstagram" value={form.socialInstagram} onChange={(e) => setForm({ ...form, socialInstagram: e.target.value })} placeholder="@yourpanel…" /></Field>
      <Field label="TikTok username"><input className="input" name="socialTiktok" value={form.socialTiktok} onChange={(e) => setForm({ ...form, socialTiktok: e.target.value })} placeholder="@yourpanel…" /></Field>
      <Field label="YouTube channel"><input className="input" name="socialYoutube" value={form.socialYoutube} onChange={(e) => setForm({ ...form, socialYoutube: e.target.value })} placeholder="@yourchannel or full URL…" /></Field>
      <Field label="Facebook page"><input className="input" name="socialFacebook" value={form.socialFacebook} onChange={(e) => setForm({ ...form, socialFacebook: e.target.value })} placeholder="yourpage or full URL…" /></Field>
      <Field label="Support email"><input className="input" type="email" name="supportEmail" value={form.supportEmail} onChange={(e) => setForm({ ...form, supportEmail: e.target.value })} placeholder="support@yourpanel.com…" /></Field>
    </div>
    <h3 style={{ fontSize: "1.15rem", margin: "18px 0 8px" }}>SMTP email {configured.smtp ? <span className="chip">saved</span> : <span className="chip">not set</span>}</h3>
    <p className="muted small">Used for bulk user email. Paste your mail server details here.</p>
    <div className="grid grid-3">
      <Field label="SMTP host"><input className="input" name="smtpHost" spellCheck={false} value={form.smtpHost} onChange={(e) => setForm({ ...form, smtpHost: e.target.value })} placeholder="smtp.gmail.com…" /></Field>
      <Field label="SMTP port"><input className="input" name="smtpPort" inputMode="numeric" value={form.smtpPort} onChange={(e) => setForm({ ...form, smtpPort: e.target.value })} /></Field>
      <Field label="SMTP user"><input className="input" name="smtpUser" autoComplete="off" value={form.smtpUser} onChange={(e) => setForm({ ...form, smtpUser: e.target.value })} /></Field>
      <Field label="SMTP password"><input className="input" name="smtpPass" type="password" autoComplete="off" value={form.smtpPass} onChange={(e) => setForm({ ...form, smtpPass: e.target.value })} /></Field>
      <Field label="From address"><input className="input" name="smtpFrom" value={form.smtpFrom} onChange={(e) => setForm({ ...form, smtpFrom: e.target.value })} placeholder="support@yourpanel.com…" /></Field>
      <label className="row" style={{ alignSelf: "end", marginBottom: 18 }}>
        <input type="checkbox" checked={form.smtpSecure} onChange={(e) => setForm({ ...form, smtpSecure: e.target.checked })} /> Implicit TLS (port 465)
      </label>
    </div>
    <h3 style={{ fontSize: "1.15rem", margin: "18px 0 8px" }}>Webhook {configured.webhook ? <span className="chip">saved</span> : <span className="chip">not set</span>}</h3>
    <div className="grid grid-2">
      <Field label="Webhook URL"><input className="input" name="webhookUrl" spellCheck={false} value={form.webhookUrl} onChange={(e) => setForm({ ...form, webhookUrl: e.target.value })} placeholder="https://your-server.example/hook…" /></Field>
      <Field label="Signing secret"><input className="input" name="webhookSecret" type="password" autoComplete="off" value={form.webhookSecret} onChange={(e) => setForm({ ...form, webhookSecret: e.target.value })} /></Field>
    </div>
    <h3 style={{ fontSize: "1.15rem", margin: "18px 0 8px" }}>Telegram bot alerts {configured.telegramBot ? <span className="chip">saved</span> : <span className="chip">not set</span>}</h3>
    <div className="grid grid-2">
      <Field label="Bot token (from @BotFather)"><input className="input" name="telegramBotToken" type="password" autoComplete="off" value={form.telegramBotToken} onChange={(e) => setForm({ ...form, telegramBotToken: e.target.value })} /></Field>
      <Field label="Chat ID"><input className="input" name="telegramChatId" spellCheck={false} value={form.telegramChatId} onChange={(e) => setForm({ ...form, telegramChatId: e.target.value })} placeholder="-1001234567890…" /></Field>
    </div>
    <div className="row">
      <BusyBtn busy={busy === "save"} busyLabel="Saving…">Save integrations</BusyBtn>
      <BusyBtn busy={busy === "smtp"} busyLabel="Sending…" onClick={() => test("smtp")}>Test SMTP</BusyBtn>
      <BusyBtn busy={busy === "webhook"} busyLabel="Sending…" onClick={() => test("webhook")}>Test webhook</BusyBtn>
      <BusyBtn busy={busy === "telegram"} busyLabel="Sending…" onClick={() => test("telegram")}>Test Telegram</BusyBtn>
    </div>
    <p className="small muted">Save first, then test. Tests use saved values.</p>
  </form>);
}
function Domain({ data, run, err, ok }: { data: R; run: Run; err: (e: unknown) => void; ok: (t: string) => void }) {
  const t = data.tenant;
  const [domain, setDomain] = useState(t.custom_domain || "");
  const [dns, setDns] = useState<R | null>(null);
  const [busy, setBusy] = useState("");
  const act = async (b: R, m: string) => { try { await run(b, m); } catch (e) { err(e); } };
  return (<div style={{ display: "grid", gap: 16 }}>
    <div className="card">
      <h2 style={{ fontSize: "1.35rem", marginBottom: 6 }}>Your subdomain</h2>
      <div className="spread">
        <strong style={{ fontSize: "1.3rem" }}>{t.address}</strong>
        <CopyBtn text={t.base_domain ? `https://${t.address}` : `${typeof location !== "undefined" ? location.origin : ""}/panel/${t.slug}`} label="Copy panel link" />
      </div>
      {t.base_domain ? (
        <p className="muted">This is your live panel address. Customers register, order and open <code>{t.address}/admin</code> for admin (owner only). No /panel/ link needed.</p>
      ) : (<>
        <p className="muted">Wildcard subdomains cannot exist on a <code>*.vercel.app</code> address. Your panel works right now at the preview link
          <code> /panel/{t.slug}</code>. The moment the platform owner attaches a real domain, <strong>{t.slug}.your-domain.com</strong> becomes your address automatically — no code change, no data move.</p>
        <h3 style={{ fontSize: "1.05rem", margin: "14px 0 8px" }}>Platform owner steps (one time)</h3>
        <ol className="muted" style={{ paddingInlineStart: 20, display: "grid", gap: 6, margin: 0 }}>
          <li>Buy/own a domain (for example <code>panelforge.com</code>) and add it to the Vercel project.</li>
          <li>Add the wildcard domain <code>*.panelforge.com</code> in Vercel → Project → Settings → Domains.</li>
          <li>At your DNS provider add: <code>A @ 76.76.21.21</code> and <code>CNAME * cname.vercel-dns.com</code> (or the exact records Vercel shows).</li>
          <li>Set env <code>NEXT_PUBLIC_BASE_DOMAIN=panelforge.com</code> in Vercel and redeploy.</li>
          <li>Commercial wildcard/custom-domain hosting may need a paid Vercel plan.</li>
        </ol>
      </>)}
    </div>
    <div className="card">
      <h3 style={{ fontSize: "1.25rem", marginBottom: 8 }}>Custom domain</h3>
      <p className="muted small">Use your own domain instead of the subdomain. Add it, create the DNS records shown, then verify. Status is checked live — never faked.
        {t.custom_domain && <> Current: <strong>{t.custom_domain}</strong> <StatusChip status={t.domain_status} /></>}</p>
      <div className="row">
        <input className="input" style={{ maxWidth: 340 }} name="domain" spellCheck={false} value={domain}
          onChange={(e) => setDomain(e.target.value)} placeholder="yourpanel.com…" aria-label="Custom domain" />
        <BusyBtn busy={busy === "add"} busyLabel="Checking…" onClick={async () => {
          setBusy("add");
          try { const r = await run({ action: "a.domain-add", domain }); setDns(r.dns); ok(r.message); }
          catch (e) { err(e); } finally { setBusy(""); }
        }}>Add domain</BusyBtn>
        {t.custom_domain && <BusyBtn busy={busy === "verify"} busyLabel="Verifying DNS…" onClick={async () => {
          setBusy("verify");
          try { const r = await run({ action: "a.domain-verify" }); setDns(r.dns); ok(r.message); }
          catch (e) { err(e); } finally { setBusy(""); }
        }}>Verify DNS</BusyBtn>}
        {t.custom_domain && <button className="btn btn-danger" onClick={() => confirm("Remove custom domain?") && act({ action: "a.domain-remove" }, "Custom domain removed.")}>Remove</button>}
      </div>
      {dns && <div style={{ marginTop: 16 }}>
        <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Type</th><th>Name</th><th>Value</th><th></th></tr></thead>
          <tbody>{(dns.records ?? []).map((r: R, i: number) => <tr key={i}>
            <td><strong>{r.type}</strong></td><td><code>{r.name}</code></td><td><code style={{ overflowWrap: "anywhere" }}>{r.value}</code></td>
            <td><CopyBtn text={r.value} /></td></tr>)}</tbody></table></div>
        <p className="small muted" style={{ marginTop: 10 }}>
          {dns.verified ? "Verified — your panel answers on this domain." : "Not verified yet. DNS can take minutes to hours. Add both records exactly, then verify again."}
          {dns.vercel && <> Vercel: {dns.vercel}</>}
        </p>
      </div>}
    </div>
  </div>);
}


function ApiDocs({ data, slug, run, err, ok }: { data: R; slug: string; run: Run; err: (e: unknown) => void; ok: (t: string) => void }) {
  const endpoint = `https://${data.tenant.address}/api/v2`;
  const adminEndpoint = `/api/admin-api?panel=${slug}`;
  const [adminKey, setAdminKey] = useState("");
  return (<div className="grid grid-2" style={{ alignItems: "start" }}>
    <div className="card">
      <h2 style={{ fontSize: "1.35rem", marginBottom: 8 }}>Panel API for resellers</h2>
      <p className="muted">Your customers generate keys in their API tab. Standard SMM API v2, server-priced, idempotent with <code>idempotency_key</code>.</p>
      <Field label="Endpoint"><div className="row"><code style={{ overflowWrap: "anywhere" }}>POST {endpoint}</code><CopyBtn text={endpoint} /></div></Field>
      <p className="small muted">Preview domain fallback: <code>POST /api/v2?panel={slug}</code>.</p>
      <h3 style={{ fontSize: "1.05rem", margin: "16px 0 8px" }}>Money rules</h3>
      <ul className="muted" style={{ paddingInlineStart: 18, display: "grid", gap: 5, margin: 0 }}>
        <li>USD wallet, append-only ledger, balance never negative.</li>
        <li>Drip-feed charges per run when the run starts.</li>
        <li>Partial/canceled orders refund exactly once.</li>
        <li>Provider timeouts become needs-review — never auto-resent.</li>
      </ul>
      <h3 style={{ fontSize: "1.05rem", margin: "18px 0 8px" }}>Tenant Admin API</h3>
      <p className="muted small">Separate key for your own scripts: stats, wallet/commission, orders, users, services, complete/cancel order.
        Header <code>x-admin-api-key</code>. Key shown once, stored hashed.</p>
      <Field label="Admin API endpoint"><div className="row"><code style={{ overflowWrap: "anywhere" }}>POST {adminEndpoint}</code><CopyBtn text={adminEndpoint} /></div></Field>
      <div className="row">
        <button className="btn btn-primary" onClick={async () => {
          if (!confirm("Generate a new Admin API key? The old key stops working.")) return;
          try { const r = await run({ action: "a.api-key-admin" }); setAdminKey(r.apiKey); ok("Admin API key generated — copy it now."); }
          catch (e) { err(e); }
        }}>Generate Admin API key</button>
        {data.integrationsConfigured?.adminApiKey && <span className="chip">key active</span>}
      </div>
      {adminKey && <div className="toast" style={{ marginTop: 12 }}>
        <strong>Copy now — shown once:</strong>
        <div className="row" style={{ marginTop: 6 }}><code style={{ overflowWrap: "anywhere" }}>{adminKey}</code><CopyBtn text={adminKey} /></div>
      </div>}
    </div>
    <div className="card">
      <h3 style={{ fontSize: "1.2rem", marginBottom: 10 }}>Reseller actions</h3>
      <pre>{`key=KEY&action=services
key=KEY&action=balance
key=KEY&action=add&service=ID&link=URL&quantity=1000
key=KEY&action=add&service=ID&link=URL&quantity=10000&runs=10&interval=60
key=KEY&action=status&order=ORDER_ID
key=KEY&action=status&orders=ID1,ID2,... (max 100)
key=KEY&action=refill&order=ORDER_ID (or orders=...)
key=KEY&action=cancel&order=ORDER_ID (or orders=...)`}</pre>
      <h3 style={{ fontSize: "1.2rem", margin: "18px 0 10px" }}>Admin API actions</h3>
      <pre>{`POST ${adminEndpoint}
x-admin-api-key: YOUR_KEY
{"action":"stats"}
{"action":"wallet"}
{"action":"orders"} / {"action":"users"} / {"action":"services"}
{"action":"order-complete","orderId":"..."}
{"action":"order-cancel","orderId":"...","reason":"..."}`}</pre>
      <h3 style={{ fontSize: "1.2rem", margin: "18px 0 10px" }}>Provider error log</h3>
      <p className="muted small">Latest provider calls are in Providers → Provider API log. Keys are never logged.</p>
    </div>
  </div>);
}
function Statistics({ data }: { data: R }) {
  const [range, setRange] = useState(30);
  const [now] = useState(() => Date.now());
  const daily: R[] = (data.daily ?? []).filter((d: R) =>
    range === 0 || new Date(String(d.day)).getTime() > now - range * 86400000);
  const sum = (key: string) => daily.reduce((a, d) => a + Number(d[key] ?? 0), 0);
  const revenue = sum("revenue"), cost = sum("cost"), commission = sum("commission");
  const maxRev = Math.max(1, ...daily.map((d) => Number(d.revenue)));
  return (<div style={{ display: "grid", gap: 16 }}>
    <div className="card">
      <div className="spread">
        <div><h2 style={{ fontSize: "1.35rem" }}>Statistics</h2>
          <p className="muted small" style={{ margin: "4px 0 0" }}>Revenue/cost from orders, commission from completed-order ledger amounts.</p></div>
        <div className="row">
          {[[7, "7 days"], [30, "30 days"], [90, "90 days"], [0, "All loaded"]].map(([v, label]) => (
            <button key={String(v)} className={`btn btn-sm${range === v ? " btn-dark" : ""}`} onClick={() => setRange(Number(v))}>{label}</button>
          ))}
          <button className="btn btn-sm" onClick={() => downloadCsv("statistics.csv",
            [["day", "orders", "revenue", "cost", "profit", "commission"],
             ...daily.map((d) => [String(d.day).slice(0, 10), d.orders, d.revenue, d.cost,
               (Number(d.revenue) - Number(d.cost)).toFixed(6), d.commission])])}>Export CSV</button>
        </div>
      </div>
      <div className="grid grid-4" style={{ marginTop: 18 }}>
        {[["Orders", sum("orders")], ["Revenue", money(revenue)], ["Provider cost", money(cost)],
          ["Gross profit", money(revenue - cost)], ["Commission paid", money(commission)],
          ["Net after commission", money(revenue - cost - commission)],
          ["Deposits approved", money(data.stats?.deposits)], ["Customers", data.stats?.customers ?? 0]].map(([k, v]) => (
          <div key={String(k)} className="card card-flat" style={{ padding: 16 }}>
            <div className="small muted">{k}</div><div className="stat-num">{String(v)}</div></div>
        ))}
      </div>
    </div>
    <div className="card">
      <h3 style={{ fontSize: "1.2rem", marginBottom: 12 }}>Daily revenue</h3>
      {daily.length === 0 ? <Empty title="No orders in this range." /> : <>
        <div className="bar-row" role="img" aria-label={`Daily revenue, peak ${money(maxRev)}`}>
          {daily.map((d) => <div key={String(d.day)} className="bar"
            style={{ height: `${Math.max(4, Number(d.revenue) / maxRev * 100)}%` }}
            title={`${String(d.day).slice(0, 10)}: ${money(d.revenue)} revenue, ${money(d.commission)} commission`} />)}
        </div>
        <div className="tbl-wrap" style={{ marginTop: 16 }}><table className="tbl">
          <thead><tr><th>Day</th><th>Orders</th><th>Revenue</th><th>Cost</th><th>Profit</th><th>Commission</th></tr></thead>
          <tbody>{[...daily].reverse().map((d) => <tr key={String(d.day)}>
            <td>{String(d.day).slice(0, 10)}</td><td className="tnum">{d.orders}</td>
            <td className="tnum">{money(d.revenue)}</td><td className="tnum">{money(d.cost)}</td>
            <td className="tnum">{money(Number(d.revenue) - Number(d.cost))}</td>
            <td className="tnum">{money(d.commission)}</td></tr>)}</tbody></table></div>
      </>}
    </div>
  </div>);
}

function TopProviders({ data, go }: { data: R; go: (t: string) => void }) {
  const [search, setSearch] = useState("");
  const rows: R[] = (data.topProviders ?? []).filter((p: R) =>
    `${p.name} ${p.category} ${p.description}`.toLowerCase().includes(search.toLowerCase()));
  return (<div className="card">
    <h2 style={{ fontSize: "1.35rem", marginBottom: 6 }}>Top Providers</h2>
    <p className="muted small">Platform-curated directory. Connect pre-fills name + API URL in Providers; you paste your own API key there. Keys are encrypted and never shared.</p>
    <Field label="Search providers"><input className="input" name="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Provider or category…" /></Field>
    {rows.length === 0 ? <Empty title="No curated providers yet." body="The platform owner adds providers here. You can still connect any SMM API v2 provider manually in Providers." /> :
      <div className="grid grid-2">{rows.map((p) => (
        <article key={p.id} className="card card-flat">
          <div className="spread"><strong>{p.name}</strong>{p.category && <span className="chip">{p.category}</span>}</div>
          <p className="muted small">{p.description || "SMM API v2 provider."}</p>
          <p className="small muted" style={{ overflowWrap: "anywhere" }}>{p.url}</p>
          <button className="btn btn-primary btn-sm" onClick={() => {
            try { sessionStorage.setItem("pf-provider-prefill", JSON.stringify({ name: p.name, url: p.url })); } catch { /* ignore */ }
            go("providers");
          }}>Connect this provider</button>
        </article>))}</div>}
  </div>);
}

function Managers({ data, run, err }: { data: R; run: Run; err: (e: unknown) => void }) {
  const [form, setForm] = useState({ email: "", role: "manager", permissions: ["orders", "tickets"] as string[] });
  const act = async (b: R, m: string) => { try { const r = await run(b); if (r.message) alert(r.message); else alert(m); return true; } catch (e) { err(e); return false; } };
  return (<div className="grid grid-2" style={{ alignItems: "start" }}>
    <form className="card" onSubmit={async (e) => {
      e.preventDefault();
      if (await act({ action: "a.manager-save", ...form }, "Manager saved.")) setForm({ email: "", role: "manager", permissions: ["orders", "tickets"] });
    }}>
      <h2 style={{ fontSize: "1.3rem", marginBottom: 6 }}>Invite a manager</h2>
      <p className="muted small">They log in with a platform account using this exact email, then open this panel admin. Permissions are enforced on the server for every action and audit-logged.</p>
      <Field label="Manager email"><input className="input" type="email" name="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="manager@example.com…" /></Field>
      <Field label="Role name"><input className="input" name="role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} placeholder="support / orders / admin…" /></Field>
      <Field label="Permissions">
        <div className="grid grid-2" style={{ gap: 8 }}>
          {(data.managerPermissions ?? []).map((perm: string) => (
            <label key={perm} className="row small">
              <input type="checkbox" checked={form.permissions.includes(perm)}
                onChange={(e) => setForm({ ...form, permissions: e.target.checked
                  ? [...form.permissions, perm] : form.permissions.filter((x) => x !== perm) })} />
              {perm.replace(/_/g, " ")}
            </label>
          ))}
        </div>
      </Field>
      <button className="btn btn-primary">Save manager</button>
    </form>
    <div className="card">
      <h3 style={{ fontSize: "1.2rem", marginBottom: 10 }}>Managers</h3>
      {(data.managers ?? []).length === 0 ? <Empty title="No managers yet." /> : data.managers.map((m: R) => {
        let perms: string[] = [];
        try { perms = JSON.parse(m.permissions || "[]"); } catch { perms = []; }
        return (<div key={m.id} className="spread" style={{ borderBottom: "1px solid var(--line)", padding: "11px 0" }}>
          <div><strong>{m.email}</strong> <StatusChip status={m.status} />
            <div className="small muted">{m.role} · {perms.join(", ") || "no permissions"}</div></div>
          <div className="row">
            <button className="btn btn-sm" onClick={() => setForm({ email: m.email, role: m.role, permissions: perms })}>Edit</button>
            <button className="btn btn-sm btn-danger" onClick={() => confirm(`Remove manager ${m.email}?`) && act({ action: "a.manager-delete", managerId: m.id }, "Manager removed.")}>Remove</button>
          </div>
        </div>);
      })}
    </div>
  </div>);
}

function LanguageSettings({ data, run, err }: { data: R; run: Run; err: (e: unknown) => void }) {
  const t = data.tenant;
  const [form, setForm] = useState({ language: t.language || "en", currency: t.currency || "USD" });
  const languages = [["en", "English"], ["ur", "Urdu (RTL)"], ["ar", "Arabic (RTL)"], ["hi", "Hindi"],
    ["es", "Spanish"], ["fr", "French"], ["de", "German"], ["pt", "Portuguese"], ["tr", "Turkish"], ["id", "Indonesian"]];
  return (<form className="card" onSubmit={async (e) => {
    e.preventDefault();
    try {
      await run({ action: "a.settings", name: t.name, theme: t.theme, accent: t.accent,
        announcement: t.announcement, paymentDetails: t.payment_details, whatsapp: t.whatsapp, telegram: t.telegram,
        language: form.language, currency: form.currency, minDeposit: t.min_deposit,
        guestOrderEnabled: t.guest_order_enabled, referralBonusPct: t.referral_bonus_pct,
        lowBalanceThreshold: t.low_balance_threshold }, "Language and currency saved.");
    } catch (ex) { err(ex); }
  }}>
    <h2 style={{ fontSize: "1.35rem", marginBottom: 6 }}>Language &amp; currency</h2>
    <p className="muted small">Panel direction switches to RTL for Urdu/Arabic. Wallet stays in USD; display currency converts with live rates. Customers can pick their own display currency in Account.</p>
    <div className="grid grid-2">
      <Field label="Panel language"><select className="input" name="language" value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })}>
        {languages.map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select></Field>
      <Field label="Default display currency"><select className="input" name="currency" value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })}>
        {CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
    </div>
    <button className="btn btn-primary">Save language</button>
  </form>);
}

function SupportFaq({ data, run, err, go }: { data: R; run: Run; err: (e: unknown) => void; go: (t: string) => void }) {
  const [replies, setReplies] = useState<string[]>(data.cannedReplies ?? []);
  const [draft, setDraft] = useState("");
  const act = async (next: string[]) => {
    try { await run({ action: "a.canned-save", replies: next }, "Canned replies saved."); setReplies(next); }
    catch (e) { err(e); }
  };
  return (<div className="grid grid-2" style={{ alignItems: "start" }}>
    <div className="card">
      <h2 style={{ fontSize: "1.3rem", marginBottom: 6 }}>Canned replies</h2>
      <p className="muted small">One-click replies inside Support tickets.</p>
      <div className="row">
        <input className="input" style={{ flex: 1, minWidth: 200 }} name="canned" value={draft}
          onChange={(e) => setDraft(e.target.value)} placeholder="Example: Order is in progress, please wait 1–6 hours…" />
        <button className="btn btn-primary" onClick={() => { if (draft.trim()) { void act([...replies, draft.trim()]); setDraft(""); } }}>Add</button>
      </div>
      <div style={{ display: "grid", gap: 10, marginTop: 16 }}>
        {replies.length === 0 && <Empty title="No canned replies yet." />}
        {replies.map((r, i) => (
          <div key={i} className="spread card card-flat" style={{ padding: 12 }}>
            <span>{r}</span>
            <button className="btn btn-sm btn-danger" onClick={() => act(replies.filter((_, j) => j !== i))}>Delete</button>
          </div>
        ))}
      </div>
    </div>
    <div className="card">
      <h3 style={{ fontSize: "1.2rem", marginBottom: 8 }}>Support &amp; FAQ</h3>
      <p className="muted small">Landing FAQ questions are edited in Design → Landing FAQ. Ticket categories: general, order, payment, account, technical. Priorities: low, normal, high, urgent.</p>
      <div className="row">
        <button className="btn" onClick={() => go("tickets")}>Open Support tickets</button>
        <button className="btn" onClick={() => go("appearance")}>Edit landing FAQ</button>
        <button className="btn" onClick={() => go("integrations")}>Support email / WhatsApp</button>
      </div>
    </div>
  </div>);
}

function NotificationSettings({ data, run, err }: { data: R; run: Run; err: (e: unknown) => void }) {
  const events = ["order_placed", "order_completed", "payment_submitted", "payment_approved", "ticket_reply", "low_wallet", "provider_low_balance"];
  const channels = ["in_app", "email", "telegram", "webhook"];
  const [matrix, setMatrix] = useState<R>(data.notificationMatrix ?? {});
  const get = (ev: string, ch: string) => matrix?.[ev]?.[ch] ?? (ch === "in_app");
  return (<form className="card" onSubmit={async (e) => {
    e.preventDefault();
    try { await run({ action: "a.notification-matrix", matrix }, "Notification matrix saved."); } catch (ex) { err(ex); }
  }}>
    <h2 style={{ fontSize: "1.35rem", marginBottom: 6 }}>Notifications</h2>
    <p className="muted small">In-app notifications always work. Email needs SMTP, Telegram needs bot token + chat ID, webhook needs a URL — all in Integrations. This matrix records which channels you want per event.</p>
    <div className="tbl-wrap"><table className="tbl">
      <thead><tr><th>Event</th>{channels.map((c) => <th key={c}>{c.replace(/_/g, " ")}</th>)}</tr></thead>
      <tbody>{events.map((ev) => <tr key={ev}>
        <td><strong>{ev.replace(/_/g, " ")}</strong></td>
        {channels.map((ch) => <td key={ch}>
          <input type="checkbox" aria-label={`${ev} ${ch}`} checked={Boolean(get(ev, ch))}
            onChange={(e) => setMatrix({ ...matrix, [ev]: { ...(matrix[ev] ?? {}), [ch]: e.target.checked } })} />
        </td>)}
      </tr>)}</tbody></table></div>
    <button className="btn btn-primary" style={{ marginTop: 16 }}>Save notifications</button>
  </form>);
}

function Popups({ data, run, err }: { data: R; run: Run; err: (e: unknown) => void }) {
  const empty = { popupId: "", title: "", body: "", target: "all", enabled: true, startsAt: "", endsAt: "" };
  const [form, setForm] = useState<R>(empty);
  const act = async (b: R, m: string) => { try { await run(b, m); return true; } catch (e) { err(e); return false; } };
  return (<div className="grid grid-2" style={{ alignItems: "start" }}>
    <form className="card" onSubmit={async (e) => {
      e.preventDefault();
      const payload = { title: form.title, body: form.body, target: form.target, enabled: form.enabled,
        startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : "",
        endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : "" };
      const done = form.popupId
        ? await act({ action: "a.popup-update", popupId: form.popupId, ...payload }, "Pop-up updated.")
        : await act({ action: "a.popup-add", ...payload }, "Pop-up created.");
      if (done) setForm(empty);
    }}>
      <h2 style={{ fontSize: "1.3rem", marginBottom: 6 }}>{form.popupId ? "Edit pop-up" : "Create pop-up"}</h2>
      <p className="muted small">Target guests, logged-in customers, or everyone. Schedule sales; views and dismissals are counted.</p>
      <Field label="Title"><input className="input" name="title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
      <Field label="Message"><textarea className="input" name="body" value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} /></Field>
      <div className="grid grid-2">
        <Field label="Target"><select className="input" name="target" value={form.target} onChange={(e) => setForm({ ...form, target: e.target.value })}>
          <option value="all">Everyone</option><option value="guest">Guests (landing)</option><option value="customer">Customers</option></select></Field>
        <Field label="Enabled"><select className="input" name="enabled" value={form.enabled ? "yes" : "no"} onChange={(e) => setForm({ ...form, enabled: e.target.value === "yes" })}>
          <option value="yes">Enabled</option><option value="no">Disabled</option></select></Field>
        <Field label="Starts"><input className="input" type="datetime-local" name="startsAt" value={form.startsAt} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} /></Field>
        <Field label="Ends"><input className="input" type="datetime-local" name="endsAt" value={form.endsAt} onChange={(e) => setForm({ ...form, endsAt: e.target.value })} /></Field>
      </div>
      <div className="row"><button className="btn btn-primary">{form.popupId ? "Save pop-up" : "Create pop-up"}</button>
        {form.popupId && <button type="button" className="btn" onClick={() => setForm(empty)}>Cancel edit</button>}</div>
    </form>
    <div className="card">
      <h3 style={{ fontSize: "1.2rem", marginBottom: 10 }}>Pop-ups</h3>
      {(data.popups ?? []).length === 0 ? <Empty title="No manager pop-ups yet." body="The legacy single pop-up in Announcements still works until you create one here." /> :
        data.popups.map((p: R) => (
          <div key={p.id} className="spread" style={{ borderBottom: "1px solid var(--line)", padding: "11px 0" }}>
            <div><strong>{p.title}</strong> <StatusChip status={p.enabled ? "active" : "disabled"} />
              <div className="small muted">{p.target} · views {p.views} · dismissals {p.dismissals} · clicks {p.clicks}</div>
              <div className="small muted">{p.body}</div></div>
            <div className="row">
              <button className="btn btn-sm" onClick={() => setForm({ popupId: p.id, title: p.title, body: p.body, target: p.target,
                enabled: Boolean(p.enabled), startsAt: p.starts_at ? String(p.starts_at).slice(0, 16) : "",
                endsAt: p.ends_at ? String(p.ends_at).slice(0, 16) : "" })}>Edit</button>
              <button className="btn btn-sm btn-danger" onClick={() => confirm("Delete this pop-up?") && act({ action: "a.popup-delete", popupId: p.id }, "Pop-up deleted.")}>Delete</button>
            </div>
          </div>))}
    </div>
  </div>);
}

function ChildPanelsAdmin({ data, run, err }: { data: R; run: Run; err: (e: unknown) => void }) {
  const t = data.tenant;
  const [form, setForm] = useState({ enabled: Boolean(t.child_panel_enabled), price: String(t.child_panel_price ?? 25),
    commissionPct: String(t.child_panel_commission_pct ?? 5), markupPct: String(t.child_panel_markup_pct ?? 20) });
  return (<div style={{ display: "grid", gap: 16 }}>
    <form className="card" onSubmit={async (e) => {
      e.preventDefault();
      try { await run({ action: "a.child-settings", ...form, price: Number(form.price),
        commissionPct: Number(form.commissionPct), markupPct: Number(form.markupPct) }, "Child panel settings saved."); }
      catch (ex) { err(ex); }
    }}>
      <h2 style={{ fontSize: "1.35rem", marginBottom: 6 }}>Sell child panels</h2>
      <p className="muted small">Customers buy a working sub-panel from their Child Panel tab. Price is deducted from their wallet and credited to you.
        The child catalogue copies your services at your prices + markup; child orders are fulfilled manually by the child owner unless they connect their own provider.
        Child commission is charged on the child panel&apos;s completed orders.</p>
      <label className="row" style={{ marginBottom: 14 }}>
        <input type="checkbox" checked={form.enabled} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} />
        Child panels enabled
      </label>
      <div className="grid grid-3">
        <Field label="Price (USD)"><input className="input" name="price" inputMode="decimal" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} /></Field>
        <Field label="Child commission %"><input className="input" name="commissionPct" inputMode="decimal" value={form.commissionPct} onChange={(e) => setForm({ ...form, commissionPct: e.target.value })} /></Field>
        <Field label="Catalogue markup %"><input className="input" name="markupPct" inputMode="decimal" value={form.markupPct} onChange={(e) => setForm({ ...form, markupPct: e.target.value })} /></Field>
      </div>
      <button className="btn btn-primary">Save child panel settings</button>
    </form>
    <div className="card">
      <h3 style={{ fontSize: "1.2rem", marginBottom: 10 }}>Sold child panels</h3>
      {(data.childPanels ?? []).length === 0 ? <Empty title="No child panels sold yet." /> :
        data.childPanels.map((c: R) => (
          <div key={c.id} className="spread" style={{ borderBottom: "1px solid var(--line)", padding: "10px 0" }}>
            <div><strong>{c.name}</strong><div className="small muted">{c.address} · buyer {c.buyer_email || "—"}</div></div>
            <div className="row"><StatusChip status={c.status} />
              <Link className="btn btn-sm" href={`/panel/${c.slug}`}>View</Link></div>
          </div>))}
    </div>
  </div>);
}

function PagesAdmin({ data, run, err, slug }: { data: R; run: Run; err: (e: unknown) => void; slug: string }) {
  const empty = { pageId: "", pageSlug: "", title: "", body: "", status: "published", sort: "0" };
  const [form, setForm] = useState<R>(empty);
  const act = async (b: R, m: string) => { try { await run(b, m); return true; } catch (e) { err(e); return false; } };
  return (<div className="grid grid-2" style={{ alignItems: "start" }}>
    <form className="card" onSubmit={async (e) => {
      e.preventDefault();
      if (await act({ action: "a.page-save", ...form, sort: Number(form.sort) }, "Page saved.")) setForm(empty);
    }}>
      <h2 style={{ fontSize: "1.3rem", marginBottom: 6 }}>{form.pageId ? "Edit page" : "Create page"}</h2>
      <p className="muted small">Published pages appear in your landing footer and open at <code>/panel/{slug}/page/your-slug</code> (subdomain: <code>/page/your-slug</code> via preview path).</p>
      <Field label="Title"><input className="input" name="title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Refund policy…" /></Field>
      <Field label="Slug"><input className="input" name="pageSlug" spellCheck={false} required value={form.pageSlug} onChange={(e) => setForm({ ...form, pageSlug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-") })} placeholder="refund-policy…" /></Field>
      <Field label="Body (plain text, blank line = new paragraph)"><textarea className="input" name="body" rows={9} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} /></Field>
      <div className="grid grid-2">
        <Field label="Status"><select className="input" name="status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
          <option value="published">Published</option><option value="draft">Draft</option></select></Field>
        <Field label="Sort order"><input className="input" name="sort" inputMode="numeric" value={form.sort} onChange={(e) => setForm({ ...form, sort: e.target.value })} /></Field>
      </div>
      <div className="row"><button className="btn btn-primary">Save page</button>
        {form.pageId && <button type="button" className="btn" onClick={() => setForm(empty)}>Cancel edit</button>}</div>
    </form>
    <div className="card">
      <h3 style={{ fontSize: "1.2rem", marginBottom: 10 }}>Pages</h3>
      {(data.pages ?? []).length === 0 ? <Empty title="No custom pages yet." /> : data.pages.map((p: R) => (
        <div key={p.id} className="spread" style={{ borderBottom: "1px solid var(--line)", padding: "10px 0" }}>
          <div><strong>{p.title}</strong> <StatusChip status={p.status} />
            <div className="small muted">/page/{p.slug}</div></div>
          <div className="row">
            <Link className="btn btn-sm" href={`/panel/${slug}/page/${p.slug}`}>Open</Link>
            <button className="btn btn-sm" onClick={() => setForm({ pageId: p.id, pageSlug: p.slug, title: p.title, body: p.body, status: p.status, sort: String(p.sort) })}>Edit</button>
            <button className="btn btn-sm btn-danger" onClick={() => confirm("Delete this page?") && act({ action: "a.page-delete", pageId: p.id }, "Page deleted.")}>Delete</button>
          </div>
        </div>))}
    </div>
  </div>);
}

function WalletCommission({ data, run, err, slug }: { data: R; run: Run; err: (e: unknown) => void; slug: string }) {
  const w = data.wallet ?? {};
  const [form, setForm] = useState({ amount: String(data.activationFee ?? "10"), method: "Easypaisa", proof: "" });
  const [busy, setBusy] = useState(false);
  return (<div style={{ display: "grid", gap: 16 }}>
    <div className="grid grid-4">
      {[["Platform wallet", money(data.tenant.platform_balance)],
        ["Panel price", "Free — no activation fee"],
        ["Status", "Live — free to sell"],
        ["Commission", `${w.commissionPct ?? 5}% on completed`]].map(([k, v]) => (
        <div key={String(k)} className="card"><div className="small muted">{k}</div><div className="stat-num">{String(v)}</div></div>
      ))}
    </div>
    <div className="grid grid-2" style={{ alignItems: "start" }}>
      <form className="card" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true);
        try {
          const r = await run({ action: "t.topup-submit", slug, amount: Number(form.amount), method: form.method, proof: form.proof });
          alert(r.message); setForm({ ...form, proof: "" });
        } catch (ex) { err(ex); } finally { setBusy(false); }
      }}>
        <h2 style={{ fontSize: "1.3rem", marginBottom: 6 }}>Top up platform wallet</h2>
        <p className="muted small">Pay the platform owner by Easypaisa/JazzCash/bank (ask support for details if not shown on the main site), then submit proof.
          Owner approval credits this wallet exactly once and auto-activates at ${data.activationFee}. Commission only deducts on completed orders.</p>
        <div className="grid grid-2">
          <Field label="Amount (USD)"><input className="input" name="amount" inputMode="decimal" required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Field>
          <Field label="Method"><select className="input" name="method" value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })}>
            {["Easypaisa", "JazzCash", "Bank transfer", "Crypto (manual)"].map((m) => <option key={m}>{m}</option>)}</select></Field>
        </div>
        <Field label="Transaction ID / proof"><input className="input" name="proof" required value={form.proof} onChange={(e) => setForm({ ...form, proof: e.target.value })} placeholder="TID, sender number, PKR amount…" /></Field>
        <BusyBtn busy={busy} busyLabel="Submitting…">Submit top-up proof</BusyBtn>
        {(data.topups ?? []).length > 0 && <div style={{ marginTop: 16 }}>
          <strong className="small">Your top-ups</strong>
          {data.topups.map((tp: R) => <div key={tp.id} className="spread small" style={{ padding: "7px 0", borderBottom: "1px solid var(--line)" }}>
            <span>{money(tp.amount)} via {tp.method} · {dateStr(tp.created_at)}</span><StatusChip status={tp.status} /></div>)}
        </div>}
      </form>
      <div className="card">
        <div className="spread"><h3 style={{ fontSize: "1.2rem" }}>Commission ledger</h3>
          <button className="btn btn-sm" onClick={() => downloadCsv("platform-wallet.csv",
            [["date", "type", "amount", "balance_before", "balance_after", "reason"],
             ...(data.platformTx ?? []).map((x: R) => [x.created_at, x.type, x.amount, x.balance_before, x.balance_after, x.reason])])}>Export CSV</button></div>
        {(data.platformTx ?? []).length === 0 ? <Empty title="No commission or top-ups yet." /> : (
          <div className="tbl-wrap"><table className="tbl"><thead><tr><th>When</th><th>Type</th><th>Amount</th><th>Balance</th><th>Reason</th></tr></thead>
            <tbody>{data.platformTx.map((x: R) => <tr key={x.id}>
              <td>{dateStr(x.created_at)}</td><td>{x.type}</td>
              <td className="tnum" style={{ color: Number(x.amount) < 0 ? "var(--red)" : "var(--green)", fontWeight: 700 }}>{money(x.amount)}</td>
              <td className="tnum">{money(x.balance_before)} → {money(x.balance_after)}</td><td>{x.reason}</td></tr>)}</tbody></table></div>)}
      </div>
    </div>
  </div>);
}
