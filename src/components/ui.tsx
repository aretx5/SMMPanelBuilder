"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Layers, Moon, Sun, LogOut, Menu, X } from "lucide-react";

export type R = Record<string, any>;
export async function api(path: string, body?: R): Promise<R> {
  const res = await fetch(path, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : undefined);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}
export const action = (body: R) => api("/api/action", body);
export function useLoad<T = R>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const reload = useCallback(async () => {
    if (!path) return;
    try { setData(await api(path) as T); setError(""); }
    catch (e) { setError(e instanceof Error ? e.message : "Failed to load."); }
  }, [path]);
  useEffect(() => { void reload(); }, [reload]); // eslint-disable-line react-hooks/set-state-in-effect -- data fetch on mount
  return { data, error, reload, setData };
}
export function useMsg() {
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const ok = (text: string) => setMsg({ kind: "ok", text });
  const err = (e: unknown) => setMsg({ kind: "err", text: e instanceof Error ? e.message : String(e) });
  const node = msg ? <div className={`toast toast-${msg.kind}`} role="status" aria-live="polite">{msg.text}</div> : null;
  return { msg, ok, err, node, clear: () => setMsg(null) };
}
export function ThemeToggle() {
  const [dark, setDark] = useState(() => typeof document !== "undefined" && document.documentElement.dataset.theme === "dark");
  return (
    <button className="btn btn-sm" aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      onClick={() => { const next = dark ? "light" : "dark"; document.documentElement.dataset.theme = next; localStorage.setItem("pf-theme", next); setDark(!dark); }}>
      {dark ? <Sun size={17} aria-hidden /> : <Moon size={17} aria-hidden />}
    </button>
  );
}
export function Logo({ name = "PanelForge", href = "/" }: { name?: string; href?: string }) {
  return <Link className="logo" href={href}><span className="logo-mark"><Layers size={19} aria-hidden /></span>{name}</Link>;
}
export function Header() {
  const { data } = useLoad("/api/me");
  const [open, setOpen] = useState(false);
  const user = data?.user;
  const links = [["Features", "/features"], ["Themes", "/themes"], ["Pricing", "/pricing"], ["Docs", "/docs"], ["FAQ", "/faq"], ["Contact", "/contact"]];
  return (
    <header className="header">
      <div className="wrap header-in">
        <Logo />
        <nav className="nav-links" aria-label="Main">{links.map(([label, href]) => <Link key={href} href={href}>{label}</Link>)}</nav>
        <div style={{ marginInlineStart: "auto" }} className="row">
          <ThemeToggle />
          {user ? <>
            <Link className="btn btn-sm" href={user.role === "owner" ? "/owner" : user.role === "customer" ? "/dashboard" : "/dashboard"}>Dashboard</Link>
            <button className="btn btn-sm" onClick={async () => { await api("/api/auth/logout", {}); location.href = "/"; }}><LogOut size={16} aria-hidden /> Log out</button>
          </> : <>
            <Link className="btn btn-sm" href="/login">Log in</Link>
            <Link className="btn btn-sm btn-primary" href="/signup">Create your panel</Link>
          </>}
          <button className="btn btn-sm" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <X size={17} /> : <Menu size={17} />}</button>
        </div>
      </div>
      {open && <nav className="wrap" style={{ paddingBottom: 16, display: "grid", gap: 8 }} aria-label="Mobile">
        {links.map(([label, href]) => <Link key={href} href={href} onClick={() => setOpen(false)}>{label}</Link>)}
      </nav>}
    </header>
  );
}
export function Footer() {
  return (
    <footer className="footer">
      <div className="wrap grid grid-3">
        <div><Logo /><p className="muted small">Build your own branded SMM panel without coding. Your panel, your prices, your customers.</p></div>
        <div><strong>Product</strong><p className="small" style={{ display: "grid", gap: 6 }}>
          <Link href="/features">Features</Link><Link href="/themes">Themes</Link><Link href="/pricing">Pricing</Link><Link href="/panel/demo">Live demo panel</Link></p></div>
        <div><strong>Help</strong><p className="small" style={{ display: "grid", gap: 6 }}>
          <Link href="/docs">Docs &amp; API</Link><Link href="/faq">FAQ</Link><Link href="/contact">Contact</Link>
          <Link href="/legal/terms">Terms</Link><Link href="/legal/privacy">Privacy</Link><Link href="/legal/refund">Refunds</Link></p></div>
      </div>
    </footer>
  );
}
export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}
export function StatusChip({ status }: { status: string }) {
  const kind = ["completed", "approved", "active", "verified", "answered"].includes(status) ? "chip-ok"
    : ["canceled", "cancelled", "rejected", "suspended", "failed"].includes(status) ? "chip-bad"
    : ["pending", "processing", "in_progress", "needs_review", "open", "partial"].includes(status) ? "chip-warn" : "";
  return <span className={`chip ${kind}`}>{status.replace(/_/g, " ")}</span>;
}
export function Empty({ title, body }: { title: string; body?: string }) {
  return <div className="empty"><strong style={{ color: "var(--ink)" }}>{title}</strong>{body && <p style={{ margin: "6px 0 0" }}>{body}</p>}</div>;
}
export function Loading({ label = "Loading…" }: { label?: string }) {
  return <div aria-live="polite"><p className="muted">{label}</p><div className="skeleton" style={{ height: 90, marginBottom: 12 }} /><div className="skeleton" style={{ height: 90 }} /></div>;
}
export const money = (v: unknown) => `$${Number(v ?? 0).toFixed(4).replace(/0+$/, "").replace(/\.$/, ".00")}`;
export const dateStr = (v: unknown) => v ? new Date(String(v)).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "—";
export type NavItem = { key: string; label: string; icon: React.ReactNode };
export function Shell({ title, subtitle, nav, tab, setTab, children, headerRight }: {
  title: string; subtitle?: string; nav: NavItem[]; tab: string; setTab: (k: string) => void; children: React.ReactNode; headerRight?: React.ReactNode;
}) {
  const bottom = nav.slice(0, 5);
  return (
    <div className="shell">
      <aside className="sidebar">
        <Logo />
        <div style={{ height: 14 }} />
        {nav.map((n) => <button key={n.key} className={`side-link ${tab === n.key ? "active" : ""}`} onClick={() => setTab(n.key)}>{n.icon}{n.label}</button>)}
        <div style={{ marginTop: "auto" }} className="row">
          <ThemeToggle />
          <button className="btn btn-sm" onClick={async () => { await api("/api/auth/logout", {}); location.href = "/"; }}><LogOut size={16} aria-hidden /> Log out</button>
        </div>
      </aside>
      <main className="main">
        <div className="topbar">
          <div style={{ minWidth: 0 }}>
            <h1 style={{ fontSize: "1.7rem" }}>{title}</h1>
            {subtitle && <p className="muted" style={{ margin: "4px 0 0" }}>{subtitle}</p>}
          </div>
          <div style={{ marginInlineStart: "auto" }} className="row">{headerRight}<ThemeToggle /></div>
        </div>
        <div className="row" style={{ marginBottom: 16 }} role="tablist" aria-label="Sections">
          {nav.map((n) => <button key={n.key} role="tab" aria-selected={tab === n.key} className={`btn btn-sm ${tab === n.key ? "btn-primary" : ""}`} onClick={() => setTab(n.key)}>{n.label}</button>)}
        </div>
        {children}
      </main>
      <nav className="bottomnav" aria-label="Main">
        {bottom.map((n) => <button key={n.key} className={tab === n.key ? "active" : ""} onClick={() => setTab(n.key)}>{n.icon}<span>{n.label}</span></button>)}
      </nav>
    </div>
  );
}
