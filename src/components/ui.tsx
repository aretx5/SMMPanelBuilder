"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Layers, Moon, Sun, LogOut, Menu, X, Copy, Check, Wallet } from "lucide-react";
import type { Theme } from "@/lib/themes";
import { themeBySlug } from "@/lib/themes";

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
export const Spinner = () => <span className="spinner" aria-hidden />;
export function BusyBtn({ busy, busyLabel, children, className = "btn btn-primary", type, onClick }: {
  busy: boolean; busyLabel: string; children: React.ReactNode; className?: string; type?: "submit" | "button";
  onClick?: () => void | Promise<void>;
}) {
  return <button type={type ?? (onClick ? "button" : undefined)} className={className} disabled={busy} aria-busy={busy} onClick={onClick}>{busy ? <><Spinner /> {busyLabel}</> : children}</button>;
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
export function Logo({ name = "PanelForge", href = "/", mark }: { name?: string; href?: string; mark?: string }) {
  return <Link className="logo" href={href}><span className="logo-mark" aria-hidden>{mark ? mark.slice(0, 1).toUpperCase() : <Layers size={19} />}</span><span className="logo-text">{name}</span></Link>;
}
export function Header() {
  const { data } = useLoad("/api/me");
  const [open, setOpen] = useState(false);
  const user = data?.user;
  const links = [["Features", "/features"], ["Themes", "/themes"], ["Pricing", "/pricing"], ["Demo panel", "/panel/demo"], ["Docs", "/docs"], ["FAQ", "/faq"]];
  return (
    <header className="header">
      <div className="wrap-wide header-in">
        <Logo />
        <nav className="nav-links" aria-label="Main">{links.map(([label, href]) => <Link key={href} href={href}>{label}</Link>)}</nav>
        <div style={{ marginInlineStart: "auto" }} className="row">
          <ThemeToggle />
          {user ? <>
            <Link className="btn btn-sm" href={user.role === "owner" ? "/owner" : "/dashboard"}>Dashboard</Link>
            <button className="btn btn-sm" onClick={async () => { await api("/api/auth/logout", {}); location.href = "/"; }}><LogOut size={16} aria-hidden /> Log out</button>
          </> : <>
            <Link className="btn btn-sm" href="/login">Log in</Link>
            <Link className="btn btn-sm btn-primary" href="/signup">Create your panel</Link>
          </>}
          <button className="btn btn-sm" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <X size={17} /> : <Menu size={17} />}</button>
        </div>
      </div>
      {open && <nav className="wrap mobile-menu" aria-label="Mobile">
        {links.map(([label, href]) => <Link key={href} href={href} onClick={() => setOpen(false)}>{label}</Link>)}
        <Link href="/contact" onClick={() => setOpen(false)}>Contact</Link>
      </nav>}
    </header>
  );
}
export function Footer() {
  return (
    <footer className="footer">
      <div className="wrap-wide grid grid-4">
        <div><Logo /><p className="muted small" style={{ maxWidth: "34ch" }}>Create your own branded SMM panel without coding. Your panel, your prices, your customers — we run the software.</p></div>
        <div><strong>Product</strong><p className="small" style={{ display: "grid", gap: 7 }}>
          <Link href="/features">Features</Link><Link href="/themes">Themes</Link><Link href="/pricing">Pricing</Link><Link href="/panel/demo">Live demo panel</Link><Link href="/signup">Create your panel</Link></p></div>
        <div><strong>Panel owners</strong><p className="small" style={{ display: "grid", gap: 7 }}>
          <Link href="/dashboard">My panels</Link><Link href="/create-panel">New panel</Link><Link href="/docs">API docs</Link><Link href="/login">Owner login</Link></p></div>
        <div><strong>Help</strong><p className="small" style={{ display: "grid", gap: 7 }}>
          <Link href="/faq">FAQ</Link><Link href="/contact">Contact</Link>
          <Link href="/legal/terms">Terms</Link><Link href="/legal/privacy">Privacy</Link><Link href="/legal/refund">Refunds</Link></p></div>
      </div>
      <div className="wrap-wide spread small muted" style={{ marginTop: 28, borderTop: "1px solid var(--line)", paddingTop: 18 }}>
        <span>© 2026 PanelForge. Original software, built for panel owners everywhere.</span>
        <span>Exchange rates by ExchangeRate-API (open.er-api.com).</span>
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
    : ["pending", "processing", "in_progress", "needs_review", "open", "partial", "paused"].includes(status) ? "chip-warn" : "";
  return <span className={`chip ${kind}`}>{String(status).replace(/_/g, " ")}</span>;
}
export function Empty({ title, body }: { title: string; body?: string }) {
  return <div className="empty"><strong style={{ color: "var(--ink)" }}>{title}</strong>{body && <p style={{ margin: "6px 0 0" }}>{body}</p>}</div>;
}
export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <div aria-live="polite" aria-label={label}>
      <div className="row" style={{ marginBottom: 16 }}><Spinner /><span className="muted" style={{ fontWeight: 600 }}>{label}</span></div>
      <div className="grid grid-4" style={{ marginBottom: 16 }}>{[1, 2, 3, 4].map((i) => <div key={i} className="skeleton" style={{ height: 92 }} />)}</div>
      <div className="skeleton" style={{ height: 180, marginBottom: 12 }} />
      <div className="skeleton" style={{ height: 120 }} />
    </div>
  );
}
export const money = (v: unknown) => {
  const n = Number(v ?? 0);
  const sign = n < 0 ? "-" : "";
  return `${sign}$${Math.abs(n).toFixed(4).replace(/0+$/, "").replace(/\.$/, ".00")}`;
};
export const dateStr = (v: unknown) => v ? new Date(String(v)).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "—";
export function CopyBtn({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return <button type="button" className="btn btn-sm" onClick={async () => {
    try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1600); } catch { /* clipboard unavailable */ }
  }}>{done ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />} {done ? "Copied" : label}</button>;
}
/** CSS variables for a tenant theme (layout + colour + type). Accent can be overridden by owner. */
export function themeStyle(tenant: R): React.CSSProperties {
  const t = themeBySlug(tenant?.theme);
  return {
    "--accent": tenant?.accent || t.accent,
    "--accent-soft": t.accentSoft,
    "--radius": t.radius,
    "--sidebar-bg": t.sidebarBg,
    "--sidebar-ink": t.sidebarInk,
    "--heading-font": t.headingFont,
    "--body-font": t.font,
  } as React.CSSProperties;
}
export function ThemePreview({ theme, name = "Your Panel", dark = false, compact = false, accent }: { theme: Theme; name?: string; dark?: boolean; compact?: boolean; accent?: string }) {
  const acc = accent || theme.accent;
  const paper = dark ? "#141b16" : theme.paper;
  const ink = dark ? "#e9efe9" : theme.ink;
  const surface = dark ? "#1b251e" : theme.surface;
  const links = theme.layout === "rail" ? ["◈", "▦", "☰", "◎"] : ["Dashboard", "New order", "Orders", "Add funds"];
  return (
    <div className="theme-preview" data-layout={theme.layout} style={{ background: paper, color: ink, fontFamily: theme.font, minHeight: compact ? 140 : 170 }} aria-hidden>
      <div className="tp-side" style={{ background: theme.sidebarBg, color: theme.sidebarInk }}>
        <strong style={{ fontSize: ".72rem", padding: "2px 7px", whiteSpace: "nowrap", overflow: "hidden" }}>{theme.layout === "rail" ? name.slice(0, 1) : name}</strong>
        {links.map((l, i) => (
          <span key={l} className="tp-link" style={i === 1
            ? { background: acc, color: "#fff", borderRadius: theme.radius }
            : { color: theme.sidebarInk, opacity: .8 }}>{l}</span>
        ))}
      </div>
      <div className="tp-main">
        <div className="spread">
          <strong style={{ fontFamily: theme.headingFont, fontSize: "1rem" }}>{name}</strong>
          <span className="chip" style={{ background: theme.accentSoft, color: acc, borderColor: "transparent", fontSize: ".7rem" }}>$24.50</span>
        </div>
        <div className="grid grid-3" style={{ gap: 8 }}>
          {[["Balance", "$24.50"], ["Orders", "48"], ["Spent", "$131"]].map(([k, v]) => (
            <div key={k} className="mini-card" style={{ background: surface, borderRadius: theme.radius, color: ink }}>
              <div style={{ fontSize: ".65rem", opacity: .65 }}>{k}</div><strong style={{ fontSize: ".92rem" }}>{v}</strong>
            </div>
          ))}
        </div>
        <span className="btn btn-sm" style={{ background: acc, color: "#fff", borderColor: "transparent", borderRadius: theme.radius, justifySelf: "start", minHeight: 34 }}>New order</span>
        <div style={{ fontSize: ".72rem", opacity: .7 }}>Landing: {theme.landing} · Layout: {theme.layout} · {theme.density}</div>
      </div>
    </div>
  );
}
export type NavItem = { key: string; label: string; icon: React.ReactNode; group?: string };
export function Shell({ title, subtitle, nav, tab, setTab, children, headerRight, tenant, balance }: {
  title: string; subtitle?: string; nav: NavItem[]; tab: string; setTab: (k: string) => void;
  children: React.ReactNode; headerRight?: React.ReactNode; tenant?: R; balance?: string;
}) {
  const [drawer, setDrawer] = useState(false);
  const theme = themeBySlug(tenant?.theme);
  const bottom = nav.slice(0, 5);
  const go = (k: string) => { setTab(k); setDrawer(false); window.scrollTo({ top: 0 }); };
  const navList = (
    <>
      {nav.map((n, i) => {
        const prevGroup = [...nav.slice(0, i)].reverse().find((x) => x.group)?.group;
        const head = n.group && n.group !== prevGroup ? n.group : null;
        return (
          <span key={n.key} style={{ display: "contents" }}>
            {head && <span className="side-head">{head}</span>}
            <button className={`side-link ${tab === n.key ? "active" : ""}`} onClick={() => go(n.key)} aria-current={tab === n.key ? "page" : undefined}>
              {n.icon}<span className="side-label">{n.label}</span>
            </button>
          </span>
        );
      })}
    </>
  );
  const foot = (
    <div style={{ marginTop: "auto", paddingTop: 18 }} className="row">
      <ThemeToggle />
      <button className="btn btn-sm" onClick={async () => { await api("/api/auth/logout", {}); location.href = "/"; }}>
        <LogOut size={16} aria-hidden /> <span className="side-foot-text">Log out</span>
      </button>
    </div>
  );
  return (
    <div className={`shell density-${theme.density}`} data-layout={theme.layout} style={tenant ? themeStyle(tenant) : undefined}>
      <aside className="sidebar">
        <Logo name={tenant?.logo_text || tenant?.name || "PanelForge"} href={tenant ? `/panel/${tenant.slug}` : "/"} mark={tenant?.name} />
        <div style={{ height: 16 }} />
        {navList}
        {foot}
      </aside>
      <main className="main">
        <div className="topbar"><div className="topbar-in">
          <button className="btn btn-sm" aria-label="Open menu" onClick={() => setDrawer(true)}><Menu size={17} aria-hidden /></button>
          <div style={{ minWidth: 0 }}>
            <h1 style={{ fontSize: "1.45rem" }}>{title}</h1>
            {subtitle && <p className="muted small" style={{ margin: "2px 0 0" }}>{subtitle}</p>}
          </div>
          <div style={{ marginInlineStart: "auto" }} className="row">
            {balance !== undefined && <span className="balance-pill"><Wallet size={16} aria-hidden /> {balance}</span>}
            {headerRight}<ThemeToggle />
          </div>
        </div></div>
        <div className="main-inner">
          <div className="tabrow" role="tablist" aria-label="Sections">
            {nav.map((n) => <button key={n.key} role="tab" aria-selected={tab === n.key} className={`btn btn-sm ${tab === n.key ? "btn-primary" : ""}`} onClick={() => go(n.key)}>{n.label}</button>)}
          </div>
          {children}
        </div>
      </main>
      {drawer && <>
        <div className="drawer-back" onClick={() => setDrawer(false)} aria-hidden />
        <aside className="drawer" aria-label="Menu">
          <div className="spread">
            <Logo name={tenant?.logo_text || tenant?.name || "PanelForge"} href={tenant ? `/panel/${tenant.slug}` : "/"} mark={tenant?.name} />
            <button className="btn btn-sm" aria-label="Close menu" onClick={() => setDrawer(false)}><X size={16} aria-hidden /></button>
          </div>
          <div style={{ height: 14 }} />
          {navList}
          {foot}
        </aside>
      </>}
      <nav className="bottomnav" aria-label="Main">
        {bottom.map((n) => <button key={n.key} className={tab === n.key ? "active" : ""} onClick={() => go(n.key)}>{n.icon}<span>{n.label}</span></button>)}
      </nav>
    </div>
  );
}
export function PopupModal({ popup, storageKey, slug }: { popup: R | null; storageKey: string; slug?: string }) {
  const [dismissedKey, setDismissedKey] = useState("");
  const [seenKey] = useState(() => {
    try { return sessionStorage.getItem(storageKey) ? storageKey : ""; } catch { return ""; }
  });
  const open = Boolean(popup?.title) && dismissedKey !== storageKey && seenKey !== storageKey;
  useEffect(() => {
    if (!open || !popup?.id || !slug) return;
    void api("/api/popup-event", { slug, popupId: popup.id, event: "view" }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, storageKey]);
  if (!open || !popup) return null;
  const close = () => {
    try { sessionStorage.setItem(storageKey, "1"); } catch { /* ignore */ }
    if (slug && popup.id) void api("/api/popup-event", { slug, popupId: popup.id, event: "dismiss" }).catch(() => {});
    setDismissedKey(storageKey);
  };
  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-label={String(popup.title)} onClick={close}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="spread"><span className="eyebrow">Announcement</span>
          <button className="btn btn-sm" aria-label="Close announcement" onClick={close}><X size={16} aria-hidden /></button></div>
        <h2 style={{ fontSize: "1.6rem", margin: "14px 0 8px" }}>{popup.title}</h2>
        <p className="muted" style={{ whiteSpace: "pre-wrap" }}>{popup.body}</p>
        <button className="btn btn-primary" style={{ width: "100%", marginTop: 14 }} onClick={close}>Got it</button>
      </div>
    </div>
  );
}

export function newIdem(): string {
  try { return crypto.randomUUID(); } catch { return `idem-${Math.random().toString(36).slice(2)}`; }
}
export function downloadCsv(filename: string, rows: (string | number | null | undefined)[][]) {
  const csv = rows.map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = filename; a.click();
  URL.revokeObjectURL(a.href);
}
export function ImpersonationBanner({ info }: { info?: R | null }) {
  if (!info?.impersonator_id) return null;
  return (
    <div className="toast" role="status" style={{ borderColor: "var(--amber)" }}>
      <strong>Login-as session.</strong> You are viewing as another user
      {info.impersonator_email ? <> (signed in by {info.impersonator_email})</> : null}. This access is audit-logged.
      <button className="btn btn-sm btn-dark" style={{ marginInlineStart: 12 }} onClick={async () => {
        const r = await action({ action: "auth.stop-impersonation" });
        location.href = r.redirect || "/dashboard";
      }}>Stop and return</button>
    </div>
  );
}
export function Pager({ page, setPage, total, perPage = 25 }: {
  page: number; setPage: (p: number) => void; total: number; perPage?: number;
}) {
  const pages = Math.max(1, Math.ceil(total / perPage));
  if (pages <= 1) return null;
  return (
    <div className="row" style={{ marginTop: 14 }}>
      <button className="btn btn-sm" disabled={page <= 0} onClick={() => setPage(page - 1)}>Previous</button>
      <span className="small muted">Page {page + 1} of {pages} · {total} rows</span>
      <button className="btn btn-sm" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>Next</button>
    </div>
  );
}
