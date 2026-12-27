"use client";
import Link from "next/link";
import Script from "next/script";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  LayoutDashboard, ShoppingCart, Layers, ListOrdered, Wallet, History, LifeBuoy, UserRound,
  Bell, Copy, Repeat, Code2, Search, ShieldCheck, Zap, BadgePercent, MessageCircle, Send,
  Camera, Music2, Play, ThumbsUp, ArrowRight, Check, Star, Heart, Users, AtSign, MessagesSquare, ChevronDown, FileText, Newspaper, HandCoins, ListChecks,
} from "lucide-react";
import { Shell, Logo, ThemeToggle, api, action, useLoad, useMsg, Field, Loading, Empty, StatusChip, money, shortId, dateStr, themeStyle, PopupModal, BusyBtn, Processing, CopyBtn, downloadCsv, ImpersonationBanner, Pager, askConfirm, notify, newIdem, SocialBadge, PaymentLogo, DisplayCurrencyProvider, useDisplayCurrency, PasswordField, CopyField, SearchField, FundsSheet, MoneyInput, type R } from "./ui";
import { CURRENCIES, themeBySlug } from "@/lib/themes";

export function Panel({ slug, initialName }: { slug: string; initialName?: string }) {
  const pub = useLoad(`/api/panel/${slug}`);
  const cust = useLoad(`/api/customer/${slug}`);
  if (pub.error) return <main className="wrap section"><div className="toast toast-err">{pub.error}</div><Link className="btn" href="/">Back to PanelForge</Link></main>;
  if (!pub.data) return (
    <main className="wrap section"><Loading /></main>
  );
  const tenant = pub.data.tenant;
  if (!cust.data) return (
    <div className={`pf-tenant-theme pf-theme-${themeBySlug(tenant.theme).slug}`} data-anim={themeBySlug(tenant.theme).anim} style={themeStyle(tenant)} dir={["ur", "ar"].includes(tenant.language) ? "rtl" : "ltr"}>
      <DisplayCurrencyProvider currency={tenant.currency || "USD"}>
        <PublicPanel slug={slug} tenant={tenant} services={pub.data.services ?? []} stats={pub.data.stats ?? {}}
          categories={pub.data.categories ?? []} paymentMethods={pub.data.paymentMethods ?? []} popup={pub.data.popup} pages={pub.data.pages ?? []} />
      </DisplayCurrencyProvider>
    </div>
  );
  return (
    <div dir={["ur", "ar"].includes(tenant.language) ? "rtl" : "ltr"}>
      <DisplayCurrencyProvider currency={cust.data.user?.currency || tenant.currency || "USD"}>
        <CustomerPanel slug={slug} data={cust.data} reload={cust.reload} />
      </DisplayCurrencyProvider>
    </div>
  );
}


/** Separate customer login / signup page for a panel (SocPanel-style placement:
    panel header on top, centered auth card, switch link below the form). */
export function PanelAuthPage({ slug, mode }: { slug: string; mode: "login" | "signup" }) {
  const pub = useLoad(`/api/panel/${slug}`);
  if (pub.error) return <main className="wrap section"><div className="toast toast-err">{pub.error}</div><Link className="btn" href="/">Back to PanelForge</Link></main>;
  if (!pub.data) return (
    <main className="wrap section"><Loading /></main>
  );
  const tenant = pub.data.tenant;
  return (
    <div className={`pf-tenant-theme pf-theme-${themeBySlug(tenant.theme).slug}`} data-anim={themeBySlug(tenant.theme).anim} style={themeStyle(tenant)} dir={["ur", "ar"].includes(tenant.language) ? "rtl" : "ltr"}>
      <header className="header"><div className="wrap-wide header-in">
        <Logo name={tenant.logo_text || tenant.name} href={`/panel/${slug}`} mark={tenant.name} logoUrl={panelLogoUrl(tenant)} />
        <div className="header-actions">
          <ThemeToggle />
          {mode === "login"
            ? <Link className="btn btn-sm btn-primary" href={`/panel/${slug}/signup`}>Register</Link>
            : <Link className="btn btn-sm" href={`/panel/${slug}/login`}>Log in</Link>}
        </div>
      </div></header>
      {announcementInfo(tenant).active && <div className="wrap" style={{ maxWidth: 560, paddingTop: 18 }}><AnnouncementUI tenant={tenant} slug={slug} /></div>}
      <main className="auth-page">
        <div className="auth-page-card">
          <div className="auth-tabs" role="tablist" aria-label="Account">
            <Link role="tab" aria-selected={mode === "login"} className={mode === "login" ? "on" : ""} href={`/panel/${slug}/login`}>Log in</Link>
            <Link role="tab" aria-selected={mode === "signup"} className={mode === "signup" ? "on" : ""} href={`/panel/${slug}/signup`}>Sign up</Link>
          </div>
          <AuthForm slug={slug} tenant={tenant} initialMode={mode} redirectTo={`/panel/${slug}`} />
          <p className="small muted" style={{ textAlign: "center", marginTop: 16 }}>
            <Link href={`/panel/${slug}`}>← Back to {tenant.name}</Link>
            {" · "}{tenant.address}
          </p>
        </div>
      </main>
      <Watermark tenant={tenant} />
    </div>
  );
}

// Tenant-supplied IDs are validated before they reach a script URL/snippet,
// so a malformed value can never break out of its string context.
const cleanId = (v: unknown, re: RegExp) => { const s = String(v ?? "").trim(); return re.test(s) ? s : ""; };
const firstField = (tenant: R, keys: string[]) => keys.map((k) => tenant[k]).find((v) => String(v ?? "").trim()) ?? "";

// ---- Service settings + registration fields (tenant.service_settings /
// tenant.registration_fields, parsed objects from the API; raw JSON tolerated)
type SvcSettings = {
  dripFeedEnabled: boolean; multipleOrderEnabled: boolean; apiEnabled: boolean;
  packagesEnabled: boolean; packageQuantities: number[]; defaultQuantity: number;
  priceDisplay: string; showPopularBadge: boolean; popularServiceIds: string[];
  avgTimeEnabled: boolean; fastOrderEnabled: boolean; affiliateEnabled: boolean;
  top10Enabled: boolean; displayCurrencies: string[]; darkLogoUrl: string;
  top10Sort: string; top10PrizesEnabled: boolean; top10Prizes: number[];
  affiliateWithdrawEnabled: boolean; affiliateMinWithdrawal: number;
  affiliatePayoutSystems: string[]; affiliatePromoMaterials: { title: string; body: string }[];
};
function svcSettings(tenant: R): SvcSettings {
  let raw: R = tenant?.service_settings ?? tenant?.serviceSettings ?? {};
  if (typeof raw === "string") { try { raw = JSON.parse(raw); } catch { raw = {}; } }
  const bool = (keys: string[], dflt: boolean) => {
    for (const k of keys) if (raw[k] !== undefined) return raw[k] === true || raw[k] === "true";
    return dflt;
  };
  const list = (keys: string[]): unknown[] => {
    for (const k of keys) {
      if (Array.isArray(raw[k])) return raw[k];
      if (typeof raw[k] === "string" && raw[k].trim()) return raw[k].split(/[,\n]/);
    }
    return [];
  };
  const quantities = list(["packageQuantities", "package_quantities", "packages", "quantities"])
    .map((x) => Math.floor(Number(x))).filter((x) => x > 0);
  const priceDisplay = String(raw.priceDisplay ?? raw.price_display ?? (raw.showPricePer1000 === false ? "per100" : "per1000"))
    .toLowerCase().replace(/[\s_-]/g, "");
  return {
    dripFeedEnabled: bool(["dripFeedEnabled", "drip_feed_enabled", "dripEnabled", "showDripFeed"], true),
    multipleOrderEnabled: bool(["multipleOrderPage", "multipleOrderEnabled", "multiple_order_enabled", "massOrderEnabled", "mass_order_enabled", "multipleOrder"], true),
    apiEnabled: bool(["showApiPage", "apiEnabled", "api_enabled", "show_api_page", "apiPageEnabled"], true),
    packagesEnabled: bool(["formPackagesAuto", "packagesEnabled", "packages_enabled", "showPackages"], true),
    packageQuantities: quantities.length ? [...new Set(quantities)].slice(0, 20) : [100, 500, 1000, 2500, 5000],
    defaultQuantity: Math.max(1, Math.floor(Number(raw.defaultQuantity ?? raw.default_quantity ?? raw.defaultPackageQuantity ?? raw.defaultQty) || 100)),
    avgTimeEnabled: bool(["avgTimeEnabled", "showAvgCompletion", "show_avg_completion", "avgCompletion"], true),
    fastOrderEnabled: bool(["fastOrderEnabled", "fast_order_enabled"], false),
    affiliateEnabled: bool(["affiliateEnabled", "affiliate_enabled"], true),
    affiliateWithdrawEnabled: bool(["affiliateWithdrawEnabled", "affiliate_withdraw_enabled"], true),
    affiliateMinWithdrawal: Math.max(0, Number(raw.affiliateMinWithdrawal ?? raw.affiliate_min_withdrawal ?? 5) || 0),
    affiliatePayoutSystems: list(["affiliatePayoutSystems", "affiliate_payout_systems"]).map(String).filter(Boolean).length
      ? list(["affiliatePayoutSystems", "affiliate_payout_systems"]).map(String).filter(Boolean)
      : ["Panel balance", "Bank transfer", "PayPal", "Crypto (USDT)"],
    affiliatePromoMaterials: (Array.isArray(raw.affiliatePromoMaterials) ? raw.affiliatePromoMaterials : [])
      .map((m: R) => ({ title: String(m?.title ?? ""), body: String(m?.body ?? "") }))
      .filter((m: { title: string; body: string }) => m.title || m.body),
    top10Enabled: bool(["top10Enabled", "top10_enabled", "topTenEnabled"], false),
    top10Sort: ["payments", "spent", "orders"].includes(String(raw.top10Sort)) ? String(raw.top10Sort) : "payments",
    top10PrizesEnabled: bool(["top10PrizesEnabled", "top10_prizes_enabled"], false),
    top10Prizes: [0, 1, 2, 3, 4].map((i) =>
      Math.max(0, Number((Array.isArray(raw.top10Prizes) ? raw.top10Prizes : [])[i]) || 0)),
    displayCurrencies: [...new Set(["USD", ...list(["displayCurrencies", "display_currencies"]).map(String)])],
    darkLogoUrl: String(raw.darkLogoUrl ?? raw.dark_logo_url ?? ""),
    priceDisplay: ["per100", "per10000"].includes(priceDisplay) ? priceDisplay : "per1000",
    showPopularBadge: bool(["showPopularMark", "showPopularBadge", "show_popular_badge", "markPopular", "showPopular"], true),
    popularServiceIds: list(["popularServiceIds", "popular_service_ids", "popularServices"]).map(String),
  };
}
const isPopular = (svc: R, cfg: SvcSettings) =>
  cfg.showPopularBadge && (cfg.popularServiceIds.includes(String(svc.id)) || svc.popular === true || svc.is_popular === true);
// Price display honours the tenant setting: per 1000 (default), per 100 or per 10000.
/** Per-user custom price (panel data myCustomPrices: array or map). */
function customRate(data: R | undefined, serviceId: unknown): number | null {
  const list = data?.myCustomPrices;
  if (Array.isArray(list)) {
    const hit = list.find((x: R) => String(x.service_id ?? x.serviceId) === String(serviceId));
    return hit ? Number(hit.rate_per_1000 ?? hit.rate) : null;
  }
  if (list && typeof list === "object" && list[String(serviceId)] != null) return Number(list[String(serviceId)]);
  return null;
}
const effectiveRate = (svc: R, data?: R) => customRate(data, svc.id) ?? (Number(svc.rate_per_1000) || 0);
/** Auto-delivery availability: null = unlimited/webhook or count hidden. */
const stockOf = (svc: R): number | null =>
  svc?.kind === "auto" && (svc.delivery_mode || "inventory") === "inventory" && svc.stock_count != null
    ? Number(svc.stock_count) : null;
const myDiscount = (data: R) => Math.min(90, Math.max(0, Number(data?.myDiscountPct ?? data?.user?.discount_pct ?? 0)));
function priceParts(svc: R, cfg: SvcSettings, data?: R): { amount: number; suffix: string } {
  const rate = effectiveRate(svc, data);
  if (svc.kind === "custom") return { amount: rate, suffix: " flat" };
  if (svc.kind === "auto") return { amount: rate, suffix: " /item" };
  if (cfg.priceDisplay === "per100") return { amount: rate / 10, suffix: " /100" };
  if (cfg.priceDisplay === "per10000") return { amount: rate * 10, suffix: " /10000" };
  return { amount: rate, suffix: " /1000" };
}
type RegField = { key: string; label: string; type: string; required: boolean; options: string[]; placeholder?: string; helpText?: string };
function regFields(tenant: R): RegField[] {
  let raw: unknown = tenant?.registration_fields ?? tenant?.registrationFields ?? [];
  if (typeof raw === "string") { try { raw = JSON.parse(raw); } catch { raw = []; } }
  if (!Array.isArray(raw)) return [];
  return raw.filter((f) => f && typeof f === "object" && String(f.label ?? "").trim()).slice(0, 20)
    .map((f: R, i: number) => ({
      key: String(f.key ?? f.id ?? `field_${i + 1}`), label: String(f.label),
      type: String(f.type ?? "text"), required: f.required === true,
      options: Array.isArray(f.options) ? f.options.map(String) : [],
      placeholder: f.placeholder ? String(f.placeholder) : undefined,
      helpText: f.helpText || f.help_text ? String(f.helpText ?? f.help_text) : undefined,
    }));
}


// Owner's own custom head/footer snippet for their panel only. Nodes are
// appended to <head>/<body> and removed on unmount; <script> nodes are
// re-created so pasted snippets actually run (innerHTML scripts do not).
function CustomCode({ code, slot }: { code: unknown; slot: "head" | "footer" }) {
  useEffect(() => {
    const html = String(code ?? "").trim();
    if (!html) return;
    const tpl = document.createElement("template");
    tpl.innerHTML = html;
    const nodes = [...tpl.content.childNodes].map((n) => {
      if (n.nodeName !== "SCRIPT") return n;
      const old = n as HTMLScriptElement;
      const script = document.createElement("script");
      [...old.attributes].forEach((a) => script.setAttribute(a.name, a.value));
      script.textContent = old.textContent;
      return script;
    });
    const target = slot === "head" ? document.head : document.body;
    nodes.forEach((n) => target.appendChild(n));
    return () => nodes.forEach((n) => n.parentNode?.removeChild(n));
  }, [code, slot]);
  return null;
}

function Integrations({ tenant }: { tenant: R }) {
  const gaId = cleanId(tenant.ga_id, /^(G-[A-Z0-9]+|UA-\d+-\d+)$/i);
  const metaId = cleanId(tenant.meta_pixel_id, /^\d+$/);
  const gtmId = cleanId(firstField(tenant, ["gtm_id", "google_tag_manager_id", "gtm"]), /^GTM-[A-Z0-9]+$/i);
  const tiktokId = cleanId(firstField(tenant, ["tiktok_pixel_id", "tiktok_id"]), /^[A-Za-z0-9]+$/);
  const crispId = cleanId(firstField(tenant, ["crisp_website_id", "crisp_id"]), /^[A-Za-z0-9-]+$/);
  const tawkRaw = String(firstField(tenant, ["tawk_property_id", "tawk_id", "tawkto_id"])).trim();
  const [tawkProp, tawkWidgetRaw] = tawkRaw.split("/");
  const tawkId = cleanId(tawkProp, /^[A-Za-z0-9]+$/);
  const tawkWidget = cleanId(tenant.tawk_widget_id || tawkWidgetRaw, /^[A-Za-z0-9]+$/) || "default";
  return (<>
    {gaId && <>
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`} strategy="afterInteractive" />
      <Script id="pf-ga" strategy="afterInteractive">{`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config',${JSON.stringify(gaId)});`}</Script>
    </>}
    {gtmId && <>
      <Script id="pf-gtm" strategy="afterInteractive">{`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer',${JSON.stringify(gtmId)});`}</Script>
      <noscript><iframe src={`https://www.googletagmanager.com/ns.html?id=${encodeURIComponent(gtmId)}`} height="0" width="0" style={{ display: "none", visibility: "hidden" }} title="Google Tag Manager" /></noscript>
    </>}
    {metaId && (
      <Script id="pf-pixel" strategy="afterInteractive">{`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init',${JSON.stringify(metaId)});fbq('track','PageView');`}</Script>
    )}
    {tiktokId && (
      <Script id="pf-tiktok-pixel" strategy="afterInteractive">{`!function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie"];ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.instance=function(t){for(var e=ttq._i[t]||[],n=0;n<ttq.methods.length;n++)ttq.setAndDefer(e,ttq.methods[n]);return e};ttq.load=function(e,n){var i="https://analytics.tiktok.com/i18n/pixel/events.js";ttq._i=ttq._i||{};ttq._i[e]=[];ttq._i[e]._u=i;ttq._t=ttq._t||{};ttq._t[e]=+new Date;ttq._o=ttq._o||{};ttq._o[e]=n||{};var o=d.createElement("script");o.type="text/javascript";o.async=!0;o.src=i+"?sdkid="+e+"&lib="+t;var a=d.getElementsByTagName("script")[0];a.parentNode.insertBefore(o,a)};ttq.load(${JSON.stringify(tiktokId)});ttq.page();}(window,document,'ttq');`}</Script>
    )}
    {crispId && (
      <Script id="pf-crisp" strategy="afterInteractive">{`window.$crisp=[];window.CRISP_WEBSITE_ID=${JSON.stringify(crispId)};(function(){var d=document,s=d.createElement("script");s.src="https://client.crisp.chat/l.js";s.async=1;d.getElementsByTagName("head")[0].appendChild(s);})();`}</Script>
    )}
    {tawkId && (
      <Script id="pf-tawk" strategy="afterInteractive">{`var Tawk_API=Tawk_API||{},Tawk_LoadStart=new Date();(function(){var s1=document.createElement("script"),s0=document.getElementsByTagName("script")[0];s1.async=true;s1.src=${JSON.stringify(`https://embed.tawk.to/${tawkId}/${tawkWidget}`)};s1.charset="UTF-8";s1.setAttribute("crossorigin","*");s0.parentNode.insertBefore(s1,s0);})();`}</Script>
    )}
    <CustomCode slot="head" code={firstField(tenant, ["custom_head_code", "head_code", "custom_head", "header_code"])} />
    <CustomCode slot="footer" code={firstField(tenant, ["custom_footer_code", "footer_code", "custom_footer"])} />
  </>);
}

function SocialLogin({ slug, tenant }: { slug: string; tenant: R }) {
  const providers: R[] = tenant.oauth_providers ?? [];
  const telegram = providers.find((x) => x.provider === "telegram");
  const tgRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!telegram?.botUsername || !tgRef.current) return;
    const script = document.createElement("script");
    script.src = "https://telegram.org/js/telegram-widget.js?22";
    script.async = true;
    script.setAttribute("data-telegram-login", String(telegram.botUsername));
    script.setAttribute("data-size", "large");
    script.setAttribute("data-radius", "10");
    script.setAttribute("data-auth-url", `/api/oauth/telegram/callback/${slug}`);
    script.setAttribute("data-request-access", "write");
    tgRef.current.replaceChildren(script);
  }, [slug, telegram?.botUsername]);
  if (!providers.length) return null;
  return (<div style={{ display: "grid", gap: 10, marginTop: 16 }}>
    <div className="row small muted" style={{ gap: 10, alignItems: "center" }}>
      <span style={{ flex: 1, borderTop: "1px solid var(--line)" }} />or continue with
      <span style={{ flex: 1, borderTop: "1px solid var(--line)" }} /></div>
    {providers.filter((x) => x.provider !== "telegram").map((x) => (
      <a key={x.provider} className="btn" style={{ width: "100%", minHeight: 48, gap: 10 }}
        href={`/api/oauth/${x.provider}/start/${slug}`}>
        <SocialBadge name={x.label} size={26} /> Continue with {x.label}</a>
    ))}
    {telegram && <div ref={tgRef} style={{ display: "flex", justifyContent: "center", minHeight: 40 }} />}
  </div>);
}
function AuthForm({ slug, tenant, compact = false, initialMode = "signup", redirectTo, formId = "join" }: { slug: string; tenant: R; compact?: boolean; initialMode?: "login" | "signup"; redirectTo?: string; formId?: string }) {
  const { err, node } = useMsg();
  const [mode, setMode] = useState<"login" | "signup">(initialMode);
  const [form, setForm] = useState({ name: "", email: "", password: "", ref: "", totpCode: "" });
  const [challenge, setChallenge] = useState("");
  const [customFields, setCustomFields] = useState<Record<string, string | boolean>>({});
  const fields = regFields(tenant);
  const [busy, setBusy] = useState(false);
  return (
    <form className="card" id={formId} onSubmit={async (e) => {
      e.preventDefault(); setBusy(true);
      try {
        if (challenge) { await api("/api/auth/login", { slug, challenge, totpCode: form.totpCode }); if (redirectTo) location.href = redirectTo; else location.reload(); return; }
        if (mode === "signup") await api("/api/auth/signup-customer", { slug, ...form, customFields });
        else {
          const r = await api("/api/auth/login", { slug, email: form.email, password: form.password });
          if (r.requires2fa) { setChallenge(r.challenge); setBusy(false); return; }
        }
        if (redirectTo) location.href = redirectTo; else location.reload();
      } catch (ex) { err(ex); setBusy(false); }
    }}>
      <h2 style={{ fontSize: "1.4rem", marginBottom: 4 }}>{challenge ? "Two-factor authentication" : mode === "signup" ? `Join ${tenant.name}` : "Welcome back"}</h2>
      <p className="muted small" style={{ marginTop: 0 }}>{challenge ? "Enter the 6-digit code from your authenticator app to finish logging in." : mode === "signup" ? "Free account. Add funds and order in minutes." : "Log in to your balance and orders."}</p>
      {node}
      {typeof location !== "undefined" && new URLSearchParams(location.search).get("oauth_error") &&
        <div className="toast toast-err" role="alert">{new URLSearchParams(location.search).get("oauth_error")}</div>}
      {challenge && <>
        <Field label="Authenticator code"><input className="input" name="totpCode" inputMode="numeric" autoComplete="one-time-code" required autoFocus value={form.totpCode} onChange={(e) => setForm({ ...form, totpCode: e.target.value })} placeholder="123456…" /></Field>
        <BusyBtn busy={busy} busyLabel="Processing Request" className="btn btn-primary btn-lg">Verify & log in</BusyBtn>
        <p className="small muted" style={{ marginTop: 12, textAlign: "center" }}><button type="button" className="btn btn-sm"
          onClick={() => { setChallenge(""); setForm({ ...form, totpCode: "" }); }}>Back to email & password</button></p>
      </>}
      {!challenge && <>
      {mode === "signup" && <Field label="Your name"><input className="input" name="name" autoComplete="name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Your name…" /></Field>}
      <Field label="Email"><input className="input" type="email" name="email" autoComplete="email" spellCheck={false} required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com…" /></Field>
      <PasswordField label="Password" name="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} required minLength={8} value={form.password} onChange={(v) => setForm({ ...form, password: v })} />
      {mode === "signup" && fields.map((f) => {
        const value = customFields[f.key];
        const set = (v: string | boolean) => setCustomFields({ ...customFields, [f.key]: v });
        const label = `${f.label}${f.required ? " *" : ""}`;
        if (f.type === "checkbox") return (
          <label key={f.key} className="row" style={{ marginBottom: 14, alignItems: "flex-start" }}>
            <input type="checkbox" name={`custom_${f.key}`} required={f.required} checked={value === true}
              onChange={(e) => set(e.target.checked)} style={{ marginTop: 3 }} />
            <span>{label}{f.helpText && <span className="small muted" style={{ display: "block" }}>{f.helpText}</span>}</span>
          </label>);
        if (f.type === "select") return (
          <Field key={f.key} label={label}>
            <select className="input" name={`custom_${f.key}`} required={f.required} value={String(value ?? "")}
              onChange={(e) => set(e.target.value)}>
              <option value="">Select…</option>
              {f.options.map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
            {f.helpText && <span className="small muted">{f.helpText}</span>}
          </Field>);
        if (f.type === "radio") return (
          <Field key={f.key} label={label}>
            <div style={{ display: "grid", gap: 6 }}>
              {f.options.map((o) => (
                <label key={o} className="row">
                  <input type="radio" name={`custom_${f.key}`} required={f.required} checked={value === o}
                    onChange={() => set(o)} /> {o}
                </label>))}
            </div>
            {f.helpText && <span className="small muted">{f.helpText}</span>}
          </Field>);
        if (f.type === "textarea") return (
          <Field key={f.key} label={label}>
            <textarea className="input" name={`custom_${f.key}`} required={f.required} rows={3}
              value={String(value ?? "")} placeholder={f.placeholder} onChange={(e) => set(e.target.value)} />
            {f.helpText && <span className="small muted">{f.helpText}</span>}
          </Field>);
        return (
          <Field key={f.key} label={label}>
            <input className="input" name={`custom_${f.key}`} required={f.required}
              type={["number", "tel", "email", "url", "date"].includes(f.type) ? f.type : "text"}
              inputMode={f.type === "number" ? "numeric" : f.type === "tel" ? "tel" : undefined}
              value={String(value ?? "")} placeholder={f.placeholder} onChange={(e) => set(e.target.value)} />
            {f.helpText && <span className="small muted">{f.helpText}</span>}
          </Field>);
      })}
      {mode === "signup" && !compact && <Field label="Referral / coupon friend code (optional)"><input className="input" name="ref" spellCheck={false} value={form.ref} onChange={(e) => setForm({ ...form, ref: e.target.value })} /></Field>}
      <BusyBtn busy={busy} busyLabel="Processing Request" className="btn btn-primary btn-lg">
        {mode === "signup" ? <>Create my account <ArrowRight size={17} aria-hidden /></> : "Log in"}
      </BusyBtn>
      <p className="small muted" style={{ marginTop: 14, textAlign: "center" }}>
        {mode === "signup" ? <>Already registered? <button type="button" className="btn btn-sm" onClick={() => setMode("login")}>Log in</button></>
          : <>New here? <button type="button" className="btn btn-sm" onClick={() => setMode("signup")}>Register free</button></>}
      </p>
      {slug === "demo" && <p className="small muted" style={{ textAlign: "center" }}>Demo customer: <code>customer@demo.local</code> / <code>Customer123!</code></p>}
      <SocialLogin slug={slug} tenant={tenant} />
      </>}
    </form>
  );
}

// ---- Premium / watermark / announcement (backend contract:
// tenant.is_premium, tenant.announcement + announcement_expires_at +
// announcement_id; c.poll returns balance/unread/latest ticket/announcement)
const truthy = (v: unknown) => v === true || v === 1 || v === "1" || v === "true";
export const isPremiumTenant = (tenant: R) => truthy(tenant?.is_premium ?? tenant?.isPremium);
/** Own logo is free for every panel (v12); only the watermark is Premium.
    Logo renders mark's first letter when logoUrl is empty. */
const panelLogoUrl = (tenant: R) => tenant.logo_url || undefined;

export function announcementInfo(tenant: R): { text: string; id: string; expiresAt: string; active: boolean } {
  const raw = tenant?.announcement;
  const obj: R = raw && typeof raw === "object" ? raw : {};
  const text = String(typeof raw === "string" ? raw : obj.text ?? obj.body ?? obj.message ?? "").trim();
  const expiresAt = String(tenant?.announcement_expires_at ?? tenant?.announcementExpiresAt ?? obj.expires_at ?? obj.expiresAt ?? "");
  const id = String(tenant?.announcement_id ?? tenant?.announcementId ?? obj.id ?? "");
  const exp = expiresAt ? Date.parse(expiresAt) : NaN;
  return { text, id, expiresAt, active: Boolean(text) && (Number.isNaN(exp) || exp > Date.now()) };
}
const annKey = (slug: string, a: { id: string; text: string }) => {
  let h = 0; for (let i = 0; i < a.text.length; i++) h = (h * 31 + a.text.charCodeAt(i)) >>> 0;
  return `pf-announcement-${slug}-${a.id || h.toString(36)}`;
};

/** Small clickable watermark on free panels; Premium shows nothing. */
function Watermark({ tenant }: { tenant: R }) {
  if (isPremiumTenant(tenant)) return null;
  return (
    <Link href="/" aria-label="Built on SmmBuild — create your own SMM panel"
      style={{ position: "fixed", insetInlineEnd: 12, bottom: 76, zIndex: 60, fontSize: 11, fontWeight: 700,
        lineHeight: 1, padding: "7px 10px", borderRadius: 999, textDecoration: "none",
        background: "var(--surface, #fff)", color: "var(--muted, #555)",
        border: "1px solid var(--line, #ddd)", boxShadow: "0 4px 14px rgba(0,0,0,.12)", opacity: .92 }}>
      Built on <span style={{ color: "var(--accent, #4f46e5)" }}>SmmBuild</span>
    </Link>
  );
}

/** Announcement: banner stays until expiry; modal popup shows once until
    dismissed (localStorage, keyed by announcement_id, falling back to text). */
function AnnouncementUI({ tenant, slug, bannerClassName }: { tenant: R; slug: string; bannerClassName?: string }) {
  const ann = announcementInfo(tenant);
  const key = ann.active ? annKey(slug, ann) : "";
  const [dismissedKey, setDismissedKey] = useState("");
  const [storedKey] = useState(() => {
    try { return key && localStorage.getItem(key) ? key : ""; } catch { return ""; }
  });
  if (!ann.active) return null;
  const showPopup = dismissedKey !== key && storedKey !== key;
  const close = () => {
    try { localStorage.setItem(key, "1"); } catch { /* ignore */ }
    setDismissedKey(key);
  };
  return (<>
    <div className={bannerClassName ?? "toast"} role="status" style={bannerClassName ? undefined : { marginBottom: 14 }}>
      <strong>Announcement:</strong> {ann.text}
      {ann.expiresAt && <span className="small muted"> · until {dateStr(ann.expiresAt)}</span>}
    </div>
    {showPopup && (
      <div className="modal-back" role="dialog" aria-modal="true" aria-label="Announcement" onClick={close}>
        <div className="modal" onClick={(e) => e.stopPropagation()}>
          <span className="eyebrow">Announcement</span>
          <p style={{ whiteSpace: "pre-wrap", fontSize: "1.05rem", margin: "14px 0 6px" }}>{ann.text}</p>
          {ann.expiresAt && <p className="small muted" style={{ margin: 0 }}>Valid until {dateStr(ann.expiresAt)}.</p>}
          <button className="btn btn-primary" style={{ width: "100%", marginTop: 16 }} onClick={close} autoFocus>Close</button>
        </div>
      </div>
    )}
  </>);
}

/** Only owner-enabled methods are shown (backend already filters; this is a
    defensive second filter for is_active/active/enabled/status flags). */
const activeMethods = (list: R[] | undefined): R[] => (list ?? []).filter((m) =>
  m.is_active !== false && m.active !== false && m.enabled !== false &&
  !["inactive", "disabled", "off"].includes(String(m.status ?? "").toLowerCase()));
const methodFlag = (m: R | undefined, key: string) => truthy(m?.[key]);


function ServiceCards({ services, limit = 9, cfg }: { services: R[]; limit?: number; cfg?: SvcSettings }) {
  const settings = cfg ?? svcSettings({});
  const ordered = [...services].sort((a, b) => Number(isPopular(b, settings)) - Number(isPopular(a, settings)));
  if (!services.length) return <Empty title="Services coming soon." body="The owner is setting up the catalogue. Register free and check back shortly." />;
  return (
    <div className="grid grid-3">
      {ordered.slice(0, limit).map((s) => { const price = priceParts(s, settings); return (
        <article key={s.id} className="card svc-card">
          <span className="row" style={{ gap: 10 }}><SocialBadge name={`${s.category || ""} ${s.name}`} iconUrl={s.icon_url} />
            <span className="chip chip-accent">{s.category || "Service"}</span>
            {isPopular(s, settings) && <span className="chip chip-ok"><Star size={13} aria-hidden /> Popular</span>}</span>
          <strong>{s.name}</strong>
          <span className="muted small">{s.description || "Fast start, tracked delivery, refund if it does not complete."}</span>
          <span className="svc-price">{money(price.amount)}<span className="muted small" style={{ fontWeight: 600 }}>{price.suffix}</span></span>
          <span className="small muted tnum">Min {s.min_qty} · Max {s.max_qty}{s.avg_time ? ` · starts ${s.avg_time}` : ""}</span>
          <a className="btn btn-primary btn-sm" href="#join">Order now</a>
        </article>
      ); })}
    </div>
  );
}

function PriceTable({ services, cfg }: { services: R[]; cfg?: SvcSettings }) {
  const settings = cfg ?? svcSettings({});
  const [search, setSearch] = useState(""); const [page, setPage] = useState(0);
  const filtered = services.filter((s) => `${s.name} ${s.category}`.toLowerCase().includes(search.toLowerCase()));
  return (
    <div className="card" id="services">
      <div className="spread"><h2 style={{ fontSize: "1.45rem" }}>Services &amp; prices</h2><span className="chip">{services.length} services</span></div>
      <div style={{ marginTop: 14 }}>
        <SearchField label="Search services" value={search} onChange={(v) => { setSearch(v); setPage(0); }} placeholder="Followers, views, likes…" />
      </div>
      {filtered.length === 0 ? <Empty title="No services match." body="Try another search." /> : (
        <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Service</th><th>Price</th><th>Min–Max</th><th>Start</th><th></th></tr></thead>
          <tbody>{filtered.slice(page * 10, page * 10 + 10).map((s) => { const price = priceParts(s, settings); return <tr key={s.id}>
            <td><span className="row" style={{ gap: 10, flexWrap: "nowrap" }}><SocialBadge name={`${s.category || ""} ${s.name}`} iconUrl={s.icon_url} size={38} /><span><strong>{s.name}</strong>{isPopular(s, settings) && <span className="chip chip-ok" style={{ marginInlineStart: 8 }}><Star size={13} aria-hidden /> Popular</span>}<div className="small muted">{s.category}</div></span></span></td>
            <td className="tnum"><strong>{money(price.amount)}</strong>{price.suffix}</td>
            <td className="tnum">{s.min_qty}–{s.max_qty}</td><td>{s.avg_time || "—"}</td>
            <td><a className="btn btn-sm btn-primary" href="#join">Order</a></td></tr>; })}</tbody></table></div>)}
      <Pager page={page} setPage={setPage} total={filtered.length} />
    </div>
  );
}

function PublicPanel({ slug, tenant, services, stats, categories, paymentMethods, popup, pages }: {
  slug: string; tenant: R; services: R[]; stats: R; categories: R[]; paymentMethods: R[]; popup: R | null; pages: R[];
}) {
  const theme = themeBySlug(tenant.theme);
  const cfg = svcSettings(tenant);
  const blogPosts = pages.filter((pg) => pg.kind === "blog");
  const footerPages = pages.filter((pg) => (pg.visibility || (pg.show_in_footer !== false ? "footer" : "hidden")) === "footer");
  const layout = tenant.landing_layout || theme.landing;
  const lt: R = tenant.landing_text ?? {};
  const ltText = (k: string, dflt: string) => String(lt[k] ?? "").trim() || dflt;
  const title = tenant.hero_title || `Grow your accounts with ${tenant.name}`;
  const subtitle = tenant.hero_subtitle || "Followers, likes and views at honest prices. Register, add funds, and order in minutes.";
  let faq: { q: string; a: string }[] = [];
  try { faq = JSON.parse(tenant.faq_json || "[]"); } catch { faq = []; }
  if (!faq.length) faq = [
    { q: "How do I add funds?", a: "Register, open Add funds, pick a payment method and follow its instructions. Balance is credited after verification." },
    { q: "How fast do orders start?", a: "Most services start within minutes to a few hours. Each service shows its average start time." },
    { q: "What if my order does not complete?", a: "Canceled or partially delivered orders are refunded to your wallet for the undelivered part." },
  ];
  const socials = [
    tenant.social_instagram && [Camera, "Instagram", `https://instagram.com/${String(tenant.social_instagram).replace("@", "")}`],
    tenant.social_tiktok && [Music2, "TikTok", `https://tiktok.com/@${String(tenant.social_tiktok).replace("@", "")}`],
    tenant.social_youtube && [Play, "YouTube", String(tenant.social_youtube).startsWith("http") ? tenant.social_youtube : `https://youtube.com/@${String(tenant.social_youtube).replace("@", "")}`],
    tenant.social_facebook && [ThumbsUp, "Facebook", String(tenant.social_facebook).startsWith("http") ? tenant.social_facebook : `https://facebook.com/${tenant.social_facebook}`],
    tenant.telegram && [Send, "Telegram", `https://t.me/${String(tenant.telegram).replace("@", "")}`],
    (tenant.social_x || tenant.social_twitter || tenant.twitter) && [AtSign, "X",
      String(tenant.social_x || tenant.social_twitter || tenant.twitter).startsWith("http")
        ? String(tenant.social_x || tenant.social_twitter || tenant.twitter)
        : `https://x.com/${String(tenant.social_x || tenant.social_twitter || tenant.twitter).replace("@", "")}`],
    (tenant.social_discord || tenant.discord) && [MessagesSquare, "Discord",
      String(tenant.social_discord || tenant.discord).startsWith("http")
        ? String(tenant.social_discord || tenant.discord)
        : `https://discord.gg/${String(tenant.social_discord || tenant.discord).replace(/^discord\.gg\//, "")}`],
  ].filter(Boolean) as [typeof Camera, string, string][];
  const statRow = (
    <div className="grid grid-4" style={{ gap: 12 }}>
      {[[stats.orders ?? 0, "Orders placed"], [stats.completed ?? 0, "Completed"], [stats.customers ?? 0, "Customers"], [services.length, "Services live"]].map(([v, k]) => (
        <div key={String(k)} className="card card-flat" style={{ padding: 16 }}><div className="stat-num">{String(v)}</div><div className="small muted">{k}</div></div>
      ))}
    </div>
  );
  const why = (
    <div className="grid grid-3">
      {[[Zap, ltText("feature1Title", "Fast automatic start"), ltText("feature1Body", "Orders submit instantly and statuses update in your dashboard. Drip-feed available for natural growth.")],
        [ShieldCheck, ltText("feature2Title", "Refund protection"), ltText("feature2Body", "Canceled or partial orders refund to your wallet automatically — exactly once, with a full ledger.")],
        [BadgePercent, ltText("feature3Title", "Honest prices"), ltText("feature3Body", "Real per-1000 prices shown before you register. Coupons and deposit bonuses when available.")]].map(([Icon, t, b]) => (
        <article key={String(t)} className="card"><span className="feature-ic"><Icon size={20} aria-hidden /></span>
          <h3 style={{ margin: "12px 0 6px", fontSize: "1.12rem" }}>{String(t)}</h3>
          <p className="muted" style={{ margin: 0 }}>{String(b)}</p></article>
      ))}
    </div>
  );
  const heroCopy = (centered = false) => (
    <div style={centered ? { textAlign: "center" } : undefined}>
      {String(lt.topText ?? "").trim() && <p className="small muted" style={{ margin: 0, fontWeight: 700 }}>{String(lt.topText).trim()}</p>}
      <h1 style={{ marginTop: 16 }}>{title}</h1>
      <p className="lead" style={{ fontSize: "1.13rem", color: "var(--muted)", maxWidth: "54ch", marginInline: centered ? "auto" : undefined }}>{subtitle}</p>
      <div className="row" style={{ marginTop: 20, justifyContent: centered ? "center" : undefined }}>
        <a className="btn btn-primary btn-lg" href="#join">{ltText("ctaText", "Register free")} <ArrowRight size={17} aria-hidden /></a>
        <a className="btn btn-lg" href="#services">{ltText("secondaryCtaText", "See prices")}</a>
      </div>
      <div className="row small muted" style={{ marginTop: 16, gap: 16, justifyContent: centered ? "center" : undefined }}>
        <span className="tick"><Check size={15} aria-hidden /> Secure payments</span>
        {cfg.dripFeedEnabled && <span className="tick"><Check size={15} aria-hidden /> Drip-feed available</span>}
        <span className="tick"><Check size={15} aria-hidden /> Support tickets</span>
      </div>
      {categories.length > 0 && <div className="logo-strip" style={{ marginTop: 20, justifyContent: centered ? "center" : undefined }}>
        {categories.map((c) => <span key={c.id} className="row" style={{ gap: 8 }}><SocialBadge name={c.name} iconUrl={c.icon_url} size={30} />{c.name}</span>)}
      </div>}
    </div>
  );
  return (<>
    <Integrations tenant={tenant} />
    <PopupModal popup={popup} slug={slug} storageKey={`pf-popup-${slug}-${popup?.title ?? ""}`} />
    <header className="header"><div className="wrap-wide header-in">
      <Logo name={tenant.logo_text || tenant.name} href={`/panel/${slug}`} mark={tenant.name} logoUrl={panelLogoUrl(tenant)} />
      <nav className="nav-links" aria-label="Panel">
        <a href="#services">Services</a><a href="#why">Why us</a>{blogPosts.length > 0 && <a href="#blog">Blog</a>}<a href="#faq">FAQ</a><a href="#join">Join</a>
        {tenant.whatsapp && <a href={`https://wa.me/${String(tenant.whatsapp).replace(/[^0-9]/g, "")}`} target="_blank" rel="noreferrer">WhatsApp</a>}
      </nav>
      <div style={{ marginInlineStart: "auto" }} className="row">
        <ThemeToggle />
        <Link className="btn btn-sm" href={`/panel/${slug}/login`}>Log in</Link>
        <Link className="btn btn-sm btn-primary" href={`/panel/${slug}/signup`}>Register</Link>
      </div>
    </div></header>
    <main>
      {tenant.status !== "active" && <div className="wrap-wide" style={{ paddingTop: 18 }}><div className="toast toast-err">This panel is currently suspended by the platform. Ordering is paused.</div></div>}
      {announcementInfo(tenant).active && <div className="wrap-wide" style={{ paddingTop: 18 }}><AnnouncementUI tenant={tenant} slug={slug} bannerClassName="toast" /></div>}

      {layout === "centered" && <>
        <section className="land-hero land-centered"><div className="wrap" style={{ maxWidth: 900 }}>
          {heroCopy(true)}
          <div style={{ maxWidth: 460, margin: "34px auto 0", textAlign: "start" }}><AuthForm slug={slug} tenant={tenant} formId="join-hero" /></div>
        </div></section>
        <section className="section" style={{ paddingTop: 6 }}><div className="wrap-wide">{statRow}
          <h2 style={{ margin: "36px 0 18px" }}>{ltText("servicesHeading", "Popular services")}</h2><ServiceCards services={services} cfg={cfg} /></div></section>
      </>}
      {layout === "shop" && <>
        <section className="land-hero" style={{ paddingBottom: 26 }}><div className="wrap-wide">{heroCopy()}</div></section>
        <section className="section" style={{ paddingTop: 0 }}><div className="wrap-wide">
          <div className="spread" style={{ marginBottom: 18 }}><h2>Shop services</h2><span className="chip">{services.length} live</span></div>
          <ServiceCards services={services} limit={12} cfg={cfg} />
          <div className="grid grid-2" style={{ marginTop: 26, alignItems: "start" }}>
            <div>{statRow}<div style={{ height: 16 }} />{why}</div>
            <AuthForm slug={slug} tenant={tenant} formId="join-hero" />
          </div>
        </div></section>
      </>}
      {layout === "bold" && <>
        <section className="land-hero land-bold"><div className="wrap-wide grid grid-2" style={{ alignItems: "center", gap: 34 }}>
          <div>
            {String(lt.topText ?? "").trim() && <p className="small muted" style={{ margin: 0, fontWeight: 700 }}>{String(lt.topText).trim()}</p>}
            <h1 style={{ marginTop: 16 }}>{title}</h1>
            <p className="lead" style={{ fontSize: "1.15rem" }}>{subtitle}</p>
            
            <div className="row" style={{ marginTop: 22 }}>
              <a className="btn btn-primary btn-lg" href="#join">{ltText("ctaText", "Register free")}</a>
              <a className="btn btn-lg" href="#services">{ltText("secondaryCtaText", "See prices")}</a>
            </div>
          </div>
          <AuthForm slug={slug} tenant={tenant} formId="join-hero" />
        </div></section>
        <section className="section"><div className="wrap-wide">{statRow}
          <h2 style={{ margin: "36px 0 18px" }}>Best sellers</h2><ServiceCards services={services} limit={6} cfg={cfg} /></div></section>
      </>}
      {layout === "minimal" && <>
        <section className="land-hero"><div className="wrap" style={{ maxWidth: 860 }}>
          {heroCopy()}
          <div style={{ marginTop: 30 }}><PriceTable services={services} cfg={cfg} /></div>
          <div style={{ maxWidth: 480, marginTop: 26 }}><AuthForm slug={slug} tenant={tenant} formId="join-hero" /></div>
        </div></section>
      </>}
      {layout === "split" && <>
        <section className="land-hero"><div className="wrap-wide grid grid-2" style={{ alignItems: "start", gap: 30 }}>
          <div>{heroCopy()}<div style={{ height: 22 }} /><PriceTable services={services} cfg={cfg} /></div>
          <div style={{ display: "grid", gap: 16 }}><AuthForm slug={slug} tenant={tenant} formId="join-hero" />{statRow}</div>
        </div></section>
      </>}
      {(layout === "classic" || !["centered", "shop", "bold", "minimal", "split"].includes(layout)) && <>
        <section className="land-hero"><div className="wrap-wide grid grid-2" style={{ alignItems: "start", gap: 34 }}>
          <div>{heroCopy()}<div style={{ height: 24 }} />{statRow}</div>
          <AuthForm slug={slug} tenant={tenant} formId="join-hero" />
        </div></section>
        <section className="section" style={{ paddingTop: 6 }}><div className="wrap-wide">
          <h2 style={{ marginBottom: 18 }}>{ltText("servicesHeading", "Popular services")}</h2><ServiceCards services={services} limit={6} cfg={cfg} />
        </div></section>
      </>}

      {layout !== "minimal" && layout !== "split" && (
        <section className="section" style={{ paddingTop: 6 }}><div className="wrap-wide"><PriceTable services={services} cfg={cfg} /></div></section>
      )}
      <section className="section" id="why" style={{ paddingTop: 6 }}><div className="wrap-wide">
        <h2 style={{ marginBottom: 18 }}>{ltText("whyHeading", `Why order from ${tenant.name}?`)}</h2>{why}
        {paymentMethods.length > 0 && (
          <div className="card" style={{ marginTop: 20 }}>
            <div className="spread"><div><h3 style={{ fontSize: "1.25rem" }}>Pay the way you already pay</h3>
              <p className="muted" style={{ margin: "5px 0 0" }}>Minimum deposit {money(tenant.min_deposit)}. Bonuses apply automatically on approval.</p></div>
              <div className="row">{paymentMethods.map((m) => <span key={m.id} className="chip"><PaymentLogo name={m.name} gateway={m.gateway} logoUrl={m.logo_url || ""} size={20} />{m.name}{Number(m.bonus_pct) > 0 ? ` +${Number(m.bonus_pct)}% bonus` : ""}</span>)}</div>
            </div>
          </div>
        )}
      </div></section>
      {tenant.guest_order_enabled && (
        <section className="section" id="fast-order" style={{ paddingTop: 6 }}><div className="wrap-wide">
          <GuestOrder slug={slug} tenant={tenant} services={services} paymentMethods={paymentMethods} />
        </div></section>
      )}
      {blogPosts.length > 0 && (
        <section className="section" id="blog" style={{ paddingTop: 6 }}><div className="wrap-wide">
          <h2 style={{ marginBottom: 18 }}>Blog</h2>
          <div className="grid grid-3">
            {blogPosts.slice(0, 9).map((pg) => (
              <article key={pg.id} className="card" style={{ display: "grid", gap: 10, alignContent: "start" }}>
                {pg.cover_url && <img src={pg.cover_url} alt="" style={{ width: "100%", aspectRatio: "16/9", objectFit: "cover", borderRadius: 10 }} />}
                <strong>{pg.title}</strong>
                <span className="muted small">{pg.excerpt || pg.meta_description || String(pg.body ?? "").slice(0, 160)}</span>
                {pg.created_at && <span className="small muted">{dateStr(pg.created_at)}</span>}
                <Link className="btn btn-sm" href={`/panel/${slug}/page/${pg.slug}`}>Read more</Link>
              </article>
            ))}
          </div>
        </div></section>
      )}
      <section className="section" id="join" style={{ paddingTop: 6 }}><div className="wrap" style={{ maxWidth: 860 }}>
        <div className="grid grid-2" style={{ alignItems: "center", gap: 30 }}>
          <div>
            <h2 style={{ margin: "0 0 10px" }}>Create your account</h2>
            <p className="muted" style={{ margin: 0 }}>Register free, add funds and place your first order in minutes.
              Already registered? Log in to your balance and orders.</p>
            <div className="row" style={{ marginTop: 18 }}>
              <Link className="btn btn-primary" href={`/panel/${slug}/signup`}>Register page</Link>
              <Link className="btn" href={`/panel/${slug}/login`}>Log in page</Link>
            </div>
          </div>
          <AuthForm slug={slug} tenant={tenant} formId="join-form" />
        </div>
      </div></section>
      <section className="section" id="faq" style={{ paddingTop: 6 }}><div className="wrap" style={{ maxWidth: 860 }}>
        <h2 style={{ marginBottom: 18 }}>{ltText("faqHeading", "Frequently asked questions")}</h2>
        <div style={{ display: "grid", gap: 12 }}>
          {faq.map((f) => <details key={f.q} className="faq"><summary>{f.q}<span aria-hidden>+</span></summary><p className="muted" style={{ margin: 0 }}>{f.a}</p></details>)}
        </div>
      </div></section>
    </main>
    <footer className="footer"><div className="wrap-wide spread">
      <div><Logo name={tenant.logo_text || tenant.name} href={`/panel/${slug}`} mark={tenant.name} logoUrl={panelLogoUrl(tenant)} />
        <p className="small muted" style={{ margin: "8px 0 0" }}>{tenant.address}{!isPremiumTenant(tenant) && <> · <Link href="/">Built on SmmBuild</Link></>}</p></div>
      <div className="row">
        {socials.map(([Icon, label, href]) => (
          <a key={label} className="btn btn-sm" href={href} target="_blank" rel="noreferrer" aria-label={label}><Icon size={16} aria-hidden /> {label}</a>
        ))}
        {footerPages.map((pg) => pg.page_type === "link"
          ? <a key={pg.id} className="btn btn-sm" href={pg.link_url} target="_blank" rel="noreferrer">{pg.title}</a>
          : <Link key={pg.id} className="btn btn-sm" href={`/panel/${slug}/page/${pg.slug}`}>{pg.title}</Link>)}
        {!footerPages.some((pg) => pg.slug === "terms") && <Link className="btn btn-sm" href="/legal/terms">Terms</Link>}
        <Link className="btn btn-sm" href={`/panel/${slug}/admin`}>Panel admin</Link>
      </div>
    </div></footer>
    <Watermark tenant={tenant} />
    {tenant.whatsapp && (
      <a className="float-wa" href={`https://wa.me/${String(tenant.whatsapp).replace(/[^0-9]/g, "")}`} target="_blank" rel="noreferrer" aria-label="Chat on WhatsApp">
        <MessageCircle size={26} aria-hidden />
      </a>
    )}
  </>);
}

function CustomerPanel({ slug, data, reload }: { slug: string; data: R; reload: () => Promise<void> }) {
  const [tab, setTab] = useState(() => {
    try { return new URLSearchParams(location.search).get("tab") || "dashboard"; } catch { return "dashboard"; }
  });
  const { ok, err, node } = useMsg();
  const [fundsSheet, setFundsSheet] = useState(false);
  const [poll, setPoll] = useState<R | null>(null);
  const pollSig = useRef("");
  const tabRef = useRef(tab);
  useEffect(() => { tabRef.current = tab; }, [tab]);
  // Live updates every 5s: c.poll (balance/unread/latest ticket/announcement);
  // reload customer data (incl. ticket threads) when anything changed, and on
  // every poll while the Support chat is open so replies appear instantly.
  useEffect(() => {
    let stop = false;
    const tick = async () => {
      try {
        const r = await action({ slug, action: "c.poll" });
        if (stop) return;
        setPoll(r);
        const latest = r.latestTicket ?? r.latest_ticket ?? r.ticket ?? {};
        const ann = r.announcement && typeof r.announcement === "object" ? r.announcement : {};
        const sig = [r.balance, r.unread ?? r.unreadCount, latest.id, latest.updated_at ?? latest.updatedAt,
          latest.status, typeof r.announcement === "string" ? r.announcement : ann.id ?? ann.text ?? ann.body].join("|");
        if (sig !== pollSig.current || tabRef.current === "tickets") {
          pollSig.current = sig;
          await reload();
        }
      } catch { /* transient: next poll retries; never break the panel */ }
    };
    const id = setInterval(() => { void tick(); }, 5000);
    return () => { stop = true; clearInterval(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);
  const pollAnn = poll?.announcement;
  const tenant = pollAnn === undefined ? data.tenant : {
    ...data.tenant,
    announcement: typeof pollAnn === "string" || pollAnn === null ? pollAnn : (pollAnn.text ?? pollAnn.body ?? pollAnn.message ?? ""),
    announcement_id: (pollAnn && typeof pollAnn === "object" ? pollAnn.id : undefined) ?? poll?.announcement_id ?? data.tenant.announcement_id,
    announcement_expires_at: (pollAnn && typeof pollAnn === "object" ? pollAnn.expires_at ?? pollAnn.expiresAt : undefined)
      ?? poll?.announcement_expires_at ?? data.tenant.announcement_expires_at,
    ...(poll?.is_premium !== undefined ? { is_premium: poll.is_premium } : {}),
  };
  const user = data.user;
  const liveBalance = poll?.balance !== undefined && poll?.balance !== null ? poll.balance : data.balance;
  const run = async (body: R, message?: string) => {
    const r = await action({ slug, ...body });
    if (message) ok(message);
    await reload();
    return r;
  };
  const cfg = svcSettings(tenant);
  const openTickets = (data.tickets ?? []).filter((x: R) => x.status === "open").length;
  const nav = [
    { key: "dashboard", label: "Dashboard", icon: <LayoutDashboard size={18} aria-hidden />, group: "Panel", bottom: true },
    { key: "order", label: "New order", icon: <ShoppingCart size={18} aria-hidden />, bottom: true },
    { key: "orders", label: "Orders", icon: <ListChecks size={18} aria-hidden />, bottom: true },
    { key: "services", label: "Services", icon: <Layers size={18} aria-hidden /> },
    { key: "funds", label: "Add funds", icon: <Wallet size={18} aria-hidden />, group: "Money" },
    ...(cfg.dripFeedEnabled ? [{ key: "drip", label: "Drip-feed", icon: <Repeat size={18} aria-hidden /> }] : []),
    { key: "history", label: "History", icon: <History size={18} aria-hidden /> },
    ...(cfg.apiEnabled ? [{ key: "api", label: "API", icon: <Code2 size={18} aria-hidden /> }] : []),
    ...(cfg.affiliateEnabled ? [{ key: "affiliate", label: "Affiliate", icon: <HandCoins size={18} aria-hidden />, group: "Grow" }] : []),
    ...((data.pages ?? []).some((pg: R) => pg.kind === "blog")
      ? [{ key: "blog", label: "Blog", icon: <Newspaper size={18} aria-hidden /> }] : []),
    ...(data.pages ?? []).filter((pg: R) => pg.visibility === "sidebar" && pg.kind !== "blog")
      .map((pg: R) => ({ key: `page:${pg.slug}`, label: pg.title, icon: <FileText size={18} aria-hidden />, group: "Pages" })),
    { key: "tickets", label: "Support", icon: <LifeBuoy size={18} aria-hidden />, group: "Account", bottom: true, badge: openTickets },
    { key: "account", label: "Settings", icon: <UserRound size={18} aria-hidden />, bottom: true },
  ];
  const unread = Number(poll?.unread ?? poll?.unreadCount ?? (data.notifications ?? []).filter((n: R) => !n.is_read).length);
  const activeTab = nav.some((n) => n.key === tab) || (tab === "fast" && cfg.fastOrderEnabled) ? tab : "dashboard";
  const sidebarPage = activeTab.startsWith("page:")
    ? (data.pages ?? []).find((pg: R) => pg.slug === activeTab.slice(5)) : null;
  return (
    <div className="pf-customer">
    <Shell title={tenant.name} subtitle={`Welcome, ${user.name} · ${tenant.address}`} logoutSlug={slug}
      tenant={{ ...tenant, logo_url: cfg.darkLogoUrl && typeof document !== "undefined" && document.documentElement.dataset.theme === "dark" ? cfg.darkLogoUrl : tenant.logo_url }}
      balance={money(liveBalance)} onBalancePlus={() => setFundsSheet(true)}
      nav={nav} tab={activeTab} setTab={setTab}
      headerRight={<button className="btn btn-sm" onClick={async () => { setTab("dashboard"); await run({ action: "c.notif-read" }); }}>
        <Bell size={16} aria-hidden /><span className="hdr-label">{unread > 0 ? `${unread} new` : "Alerts"}</span>{unread > 0 && <span className="hdr-badge">{unread}</span>}</button>}>
      <Integrations tenant={tenant} />
      <ImpersonationBanner info={data.impersonation} />
      <PopupModal popup={data.popup} slug={slug} storageKey={`pf-popup-${slug}-${data.popup?.title ?? ""}`} />
      <AnnouncementUI tenant={tenant} slug={slug} />
      {node}
      {activeTab === "dashboard" && <Dashboard data={{ ...data, tenant, balance: liveBalance }} go={setTab} run={run} err={err} ok={ok} />}
      {activeTab === "order" && <NewOrder data={data} run={run} err={err} go={setTab} />}
      {activeTab === "fast" && <FastOrder data={data} run={run} err={err} go={setTab} />}
      {activeTab === "drip" && <DripFeed data={data} run={run} err={err} ok={ok} />}
      {activeTab === "api" && <ApiTab data={data} run={run} err={err} ok={ok} slug={slug} />}
      {activeTab === "orders" && <Orders data={data} run={run} err={err} ok={ok} />}
      {activeTab === "services" && <Services data={data} go={setTab} run={run} err={err} />}
      {activeTab === "affiliate" && cfg.affiliateEnabled && <Affiliate data={data} slug={slug} run={run} err={err} ok={ok} />}
      {activeTab === "funds" && <Funds data={{ ...data, tenant, balance: liveBalance }} run={run} err={err} />}
      {activeTab === "history" && <HistoryView data={data} />}
      {activeTab === "tickets" && <Tickets data={data} run={run} err={err} />}
      {activeTab === "blog" && <BlogList data={data} slug={slug} />}
      {sidebarPage && (sidebarPage.page_type === "link"
        ? <div className="card"><h2 style={{ fontSize: "1.3rem" }}>{sidebarPage.title}</h2>
            <p className="muted">This opens an external page.</p>
            <a className="btn btn-primary" href={sidebarPage.link_url} target="_blank" rel="noreferrer">Open {sidebarPage.title}</a></div>
        : <div className="card"><h2 style={{ fontSize: "1.3rem", marginBottom: 12 }}>{sidebarPage.title}</h2>
            {String(sidebarPage.body || "").split(/\n{2,}/).filter(Boolean).map((para: string, i: number) => (
              <p key={i} style={{ whiteSpace: "pre-wrap" }}>{para}</p>))}</div>)}
      {activeTab === "account" && <Account data={data} run={run} err={err} ok={ok} slug={slug} />}
      {(data.pages ?? []).some((pg: R) => ["footer", "customers"].includes(pg.visibility || "footer")) && (
        <footer className="row" style={{ marginTop: 22 }}>
          {(data.pages ?? []).filter((pg: R) => ["footer", "customers"].includes(pg.visibility || "footer")).map((pg: R) => (
            pg.page_type === "link"
              ? <a key={pg.id} className="btn btn-sm" href={pg.link_url} target="_blank" rel="noreferrer">{pg.title}</a>
              : <Link key={pg.id} className="btn btn-sm" href={`/panel/${slug}/page/${pg.slug}`}>{pg.title}</Link>
          ))}
        </footer>
      )}
      <FundsSheet open={fundsSheet} onClose={() => setFundsSheet(false)} balance={money(liveBalance)}
        onAddFunds={() => setTab("funds")}
        onRedeem={async (code) => {
          const r = await run({ action: "c.coupon", code });
          return r.message || "Code redeemed — balance credited.";
        }} />
      <Watermark tenant={tenant} />
    </Shell>
    </div>
  );
}

function BlogList({ data, slug }: { data: R; slug: string }) {
  const posts: R[] = (data.pages ?? []).filter((pg: R) => pg.kind === "blog");
  const [page, setPage] = useState(0);
  if (!posts.length) return <div className="card"><Empty title="No blog posts yet." /></div>;
  return (<div style={{ display: "grid", gap: 16 }}>
    <h2 style={{ fontSize: "1.35rem" }}>Blog</h2>
    <div className="grid grid-3">
      {posts.slice(page * 10, page * 10 + 10).map((pg) => (
        <article key={pg.id} className="card" style={{ display: "grid", gap: 10, alignContent: "start" }}>
          {pg.cover_url && <img src={pg.cover_url} alt="" style={{ width: "100%", aspectRatio: "16/9", objectFit: "cover", borderRadius: 10 }} />}
          <strong>{pg.title}</strong>
          <span className="muted small">{pg.excerpt || pg.meta_description || String(pg.body ?? "").slice(0, 160)}</span>
          {pg.created_at && <span className="small muted">{dateStr(pg.created_at)}</span>}
          <Link className="btn btn-sm" href={`/panel/${slug}/page/${pg.slug}`}>Read more</Link>
        </article>
      ))}
    </div>
    <Pager page={page} setPage={setPage} total={posts.length} />
  </div>);
}

function Dashboard({ data, go, run, err, ok }: { data: R; go: (t: string) => void; run: (b: R, m?: string) => Promise<R>; err: (e: unknown) => void; ok: (t: string) => void }) {
  const dc = useDisplayCurrency();
  const cfg = svcSettings(data.tenant);
  const orders: R[] = data.orders ?? [];
  const byStatus = (st: string) => orders.filter((o) => o.status === st).length;
  return (<div style={{ display: "grid", gap: 16 }}>
    <div className="row" style={{ gap: 8 }}>
      {data.myStatus && <span className="chip chip-accent">
        {data.myStatus.icon_url && <img src={data.myStatus.icon_url} alt="" style={{ width: 18, height: 18, objectFit: "contain" }} />}
        {data.myStatus.name} status{Number(data.myStatus.discount_pct) > 0 ? ` · ${Number(data.myStatus.discount_pct)}% discount` : ""}</span>}
      {myDiscount(data) > 0 && <span className="chip chip-ok">
        <BadgePercent size={14} aria-hidden /> {myDiscount(data)}% discount on your orders</span>}
    </div>
    <div className="grid grid-4">
      <div className="card"><div className="small muted">Balance</div><div className="stat-num">{money(data.balance)}</div>{dc.convertedNote && <div className="small muted">≈ {dc.currency} · converted at live rate</div>}</div>
      <div className="card"><div className="small muted">Total spent</div><div className="stat-num">{money(data.spent)}</div></div>
      <div className="card"><div className="small muted">Orders</div><div className="stat-num">{orders.length}</div>
        <div className="small muted">{byStatus("completed")} completed · {byStatus("pending") + byStatus("processing") + byStatus("in_progress")} active</div></div>
      {cfg.affiliateEnabled
        ? <div className="card"><div className="small muted">Referrals</div><div className="stat-num">{data.referrals}</div>
            <div className="small muted">Your code: <code>{data.user.referral_code}</code></div></div>
        : <div className="card"><div className="small muted">Active orders</div>
            <div className="stat-num">{byStatus("pending") + byStatus("processing") + byStatus("in_progress")}</div>
            <div className="small muted">{byStatus("completed")} completed</div></div>}
    </div>
    {(data.guestOrders ?? []).filter((g: R) => g.status === "ready").map((g: R) => (
      <div key={g.id} className="toast toast-ok spread">
        <div><strong>Fast order paid and ready:</strong> {g.service_name} × {g.quantity} for {g.link}. Confirm to start delivery.</div>
        <button className="btn btn-primary" onClick={async () => {
          try { const r = await run({ action: "c.guest-order-confirm", guestOrderId: g.id }); ok(r.message || "Order started."); }
          catch (e) { err(e); }
        }}>Confirm order</button>
      </div>
    ))}
    <div className="row">
      <button className="btn btn-primary" onClick={() => go("order")}>Place a new order</button>
      {cfg.fastOrderEnabled && <button className="btn" onClick={() => go("fast")}><Zap size={16} aria-hidden /> Fast order</button>}
      {cfg.dripFeedEnabled && <button className="btn" onClick={() => go("drip")}>Drip-feed order</button>}
      <button className="btn" onClick={() => go("funds")}>Add funds</button>
      <button className="btn" onClick={() => go("tickets")}>Open a ticket</button>
      {cfg.affiliateEnabled && <button className="btn" onClick={() => go("affiliate")}>Affiliate earnings</button>}
    </div>
    {cfg.top10Enabled && Array.isArray(data.topUsers) && data.topUsers.length > 0 && (
      <div className="card"><h2 style={{ fontSize: "1.25rem", marginBottom: 6 }}>Top-10 users</h2>
        <p className="small muted" style={{ marginTop: 0 }}>
          Ranked by {cfg.top10Sort === "orders" ? "number of orders" : cfg.top10Sort === "spent" ? "total spent" : "total payments"}.
          {cfg.top10PrizesEnabled && " Prizes for 1st–5th place shown below."}</p>
        {data.topUsers.slice(0, 10).map((u: R, i: number) => (
          <div key={u.id ?? i} className="spread" style={{ borderBottom: "1px solid var(--line)", padding: "10px 0" }}>
            <span className="row"><span className={`soc-rank${i < 3 ? " top" : ""}`}>{i + 1}</span>
              <strong>{u.name}{String(u.id) === String(data.user.id) ? " (you)" : ""}</strong>
              {cfg.top10PrizesEnabled && i < 5 && cfg.top10Prizes[i] > 0 &&
                <span className="chip chip-accent">Prize {money(cfg.top10Prizes[i])}</span>}</span>
            <span className="small muted tnum">Payments {money(u.payments ?? 0)} · Spent {money(u.spent ?? 0)} · {u.orders ?? 0} orders</span>
          </div>))}
      </div>
    )}
    {(data.customerStatuses ?? []).length > 0 && (
      <div className="card"><h2 style={{ fontSize: "1.25rem", marginBottom: 6 }}>Customer statuses</h2>
        <p className="small muted" style={{ marginTop: 0 }}>Your status is automatic from total spent
          ({money(data.mySpent ?? data.spent ?? 0)} so far) and its discount applies on new orders.</p>
        {(data.customerStatuses as R[]).map((st: R) => (
          <div key={st.id} className="spread" style={{ borderBottom: "1px solid var(--line)", padding: "10px 0" }}>
            <span className="row" style={{ gap: 10 }}>
              {st.icon_url ? <img src={st.icon_url} alt="" style={{ width: 32, height: 32, objectFit: "contain", borderRadius: 8 }} />
                : <span className="soc-rank top">{String(st.name || "?").slice(0, 1)}</span>}
              <strong>{st.name}</strong>
              {data.myStatus?.id === st.id && <span className="chip chip-ok">Your status</span>}</span>
            <span className="small muted tnum">Expenses {money(st.expenses_from)} – {st.expenses_to === null || st.expenses_to === undefined ? "∞" : money(st.expenses_to)}
              {Number(st.discount_pct) > 0 ? ` · ${Number(st.discount_pct)}% discount` : ""}</span>
          </div>))}
      </div>
    )}
    {(data.favorites ?? []).length > 0 && (
      <div className="card"><h2 style={{ fontSize: "1.25rem", marginBottom: 10 }}>Favourite services</h2>
        <div className="row">{(data.services ?? []).filter((s: R) => data.favorites.includes(s.id)).map((s: R) => (
          <button key={s.id} className="btn btn-sm" onClick={() => go("order")}>
            <Heart size={14} aria-hidden /> {s.name} · {money(priceParts(s, cfg, data).amount)}{priceParts(s, cfg, data).suffix}
          </button>
        ))}</div>
      </div>
    )}
    <div className="grid grid-2">
      <div className="card"><h2 style={{ fontSize: "1.25rem", marginBottom: 10 }}>Recent orders</h2>
        {orders.length === 0 ? <Empty title="No orders yet." body="Your first order will appear here." /> :
          orders.slice(0, 6).map((o) => <div key={o.id} className="spread" style={{ borderBottom: "1px solid var(--line)", padding: "8px 0" }}>
            <div style={{ minWidth: 0 }}><strong>{o.service_name}</strong><div className="small muted tnum">{o.quantity} × · {money(o.charge)} · {dateStr(o.created_at)}</div></div>
            <StatusChip status={o.status} /></div>)}
      </div>
      <div className="card"><h2 style={{ fontSize: "1.25rem", marginBottom: 10 }}>Notifications</h2>
        {(() => {
          const ann = announcementInfo(data.tenant);
          const list: R[] = [...(data.notifications ?? [])];
          if (ann.active && !list.some((n) => String(n.body ?? "").includes(ann.text) || String(n.title ?? "").toLowerCase().includes("announcement")))
            list.unshift({ id: `announcement-${ann.id || "current"}`, title: "Announcement", body: ann.text, is_read: false, created_at: ann.expiresAt || undefined });
          return list.length === 0 ? <Empty title="Nothing new." /> :
            list.slice(0, 8).map((n: R) => <div key={n.id} style={{ borderBottom: "1px solid var(--line)", padding: "8px 0" }}>
              <strong>{n.title}</strong>{!n.is_read && <span className="chip chip-accent" style={{ marginInlineStart: 8 }}>new</span>}
              <div className="small muted">{n.body}{n.created_at ? ` · ${dateStr(n.created_at)}` : ""}</div></div>);
        })()}
      </div>
    </div>
  </div>);
}

function NewOrder({ data, run, err, go }: { data: R; run: (b: R, m?: string) => Promise<R>; err: (e: unknown) => void; go: (t: string) => void }) {
  const cfg = svcSettings(data.tenant);
  const services: R[] = useMemo(() => data.services ?? [], [data.services]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [link, setLink] = useState(""); const [qty, setQty] = useState(String(cfg.defaultQuantity)); const [note, setNote] = useState("");
  const [mass, setMass] = useState(""); const [massResults, setMassResults] = useState<R[]>([]);
  const [busy, setBusy] = useState(false);
  const [idem, setIdem] = useState(() => newIdem());
  const categories = useMemo(() => [...new Set(services.map((s) => String(s.category || "General")))], [services]);
  const filtered = useMemo(() => services.filter((s) =>
    (!category || String(s.category || "General") === category) &&
    `${s.name} ${s.category} ${s.provider_service_id ?? ""}`.toLowerCase().includes(search.toLowerCase())), [services, search, category]);
  const svc = services.find((s) => s.id === serviceId) ?? filtered[0];
  const rawTotal = svc ? (svc.kind === "custom" ? effectiveRate(svc, data)
    : svc.kind === "auto" ? effectiveRate(svc, data) * (Number(qty) || 0)
    : effectiveRate(svc, data) * (Number(qty) || 0) / 1000) : 0;
  const stock = svc ? stockOf(svc) : null;
  const outOfStock = stock !== null && stock <= 0;
  const svcPackages = String(svc?.packages ?? "").match(/\d[\d,]*/g)?.map((x) => Number(x.replace(/,/g, ""))).filter((x) => x > 0) ?? [];
  const packageQuantities = cfg.packagesEnabled
    ? [...new Set([...svcPackages, ...cfg.packageQuantities])].sort((a, b) => a - b).slice(0, 20) : [];
  const discountPct = myDiscount(data);
  const total = rawTotal * (1 - Math.min(90, Math.max(0, discountPct)) / 100);
  if (services.length === 0) return <div className="card"><Empty title="No services on this panel yet." body="The owner needs to import provider services or add custom services in admin." /></div>;
  return (<div className={cfg.multipleOrderEnabled ? "grid grid-2" : ""} style={{ alignItems: "start", maxWidth: cfg.multipleOrderEnabled ? undefined : 720 }}>
    <form className="card" onSubmit={async (e) => {
      e.preventDefault(); if (!svc) return; setBusy(true);
      try {
        const r = await run({ action: "c.order", serviceId: svc.id, link, quantity: Number(qty), note, idempotencyKey: idem });
        notify(Array.isArray(r.order?.delivery_items) && r.order.delivery_items.length
          ? `Delivered instantly. Charge ${money(r.order?.charge)}. Your item(s) are in Orders.`
          : `Order placed. Charge ${money(r.order?.charge)}. Status: ${r.order?.status}.`);
        setIdem(newIdem()); setLink("");
        go("orders");
      } catch (ex) { err(ex); } finally { setBusy(false); }
    }}>
      <h2 style={{ fontSize: "1.35rem", marginBottom: 14 }}>New order</h2>
      <Field label="Category">
        <select className="input" name="category" value={category} onChange={(e) => { setCategory(e.target.value); setServiceId(""); }}>
          <option value="">All categories</option>
          {categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </Field>
      <SearchField label="Search services" value={search} onChange={setSearch} placeholder="Followers, views…" />
      <Field label="Service">
        <select className="input" name="service" value={svc?.id ?? ""} onChange={(e) => setServiceId(e.target.value)}>
          {filtered.map((s) => { const price = priceParts(s, cfg, data); return <option key={s.id} value={s.id}>{isPopular(s, cfg) ? "Popular · " : ""}{s.category} — {s.name} ({money(price.amount)}{price.suffix})</option>; })}
        </select>
      </Field>
      {svc && <div className="svc-info">
        <div className="svc-info-head">
          <strong className="svc-info-name">{svc.name}</strong>
          {isPopular(svc, cfg) && <span className="chip chip-ok"><Star size={13} aria-hidden /> Popular</span>}
        </div>
        <div className="svc-rate"><strong>{money(priceParts(svc, cfg, data).amount)}</strong><span>{priceParts(svc, cfg, data).suffix}</span>
          {customRate(data, svc.id) != null && <span className="chip chip-ok" style={{ marginInlineStart: 8 }}>Your custom price</span>}
          {discountPct > 0 && <span className="chip chip-accent" style={{ marginInlineStart: 8 }}>{discountPct}% discount</span>}</div>
        {svc.description && <p className="small muted svc-desc">{svc.description}</p>}
        <div className="svc-meta">
          <span>Min <strong>{Number(svc.min_qty).toLocaleString()}</strong></span>
          <span>Max <strong>{Number(svc.max_qty).toLocaleString()}</strong></span>
          {cfg.avgTimeEnabled && svc.avg_time && <span>Average start <strong>{svc.avg_time}</strong></span>}
          <span>ID <code title={svc.id}>{shortId(svc.id, svc.provider_service_id)}</code></span>
        </div>
        <div className="svc-chips">
          {svc.kind === "auto" && <span className="chip chip-ok">Instant delivery</span>}
          {stock !== null && (stock > 0
            ? <span className="chip chip-ok">{stock.toLocaleString()} in stock</span>
            : <span className="chip chip-bad">Out of stock</span>)}
          {svc.refill_enabled && <span className="chip chip-ok">Refill</span>}
          {svc.cancel_enabled && <span className="chip">Cancel</span>}
          {cfg.dripFeedEnabled && svc.drip_enabled && <span className="chip">Drip-feed</span>}
          {svc.packages && <span className="chip">Packages: {svc.packages}</span>}
        </div>
        <button type="button" className="btn btn-sm" onClick={async () => {
          try { await run({ action: "c.favorite", serviceId: svc.id, favorite: !(data.favorites ?? []).includes(svc.id) },
            (data.favorites ?? []).includes(svc.id) ? "Removed from favourites." : "Added to favourites."); }
          catch (e) { err(e); }
        }}><Heart size={14} aria-hidden /> {(data.favorites ?? []).includes(svc.id) ? "Remove favourite" : "Add to favourites"}</button>
      </div>}
      {svc?.kind !== "auto" && <Field label={svc?.kind === "custom" ? "Your details (brand, style, requirements)" : "Link / username"}>
        <input className="input" name="link" required value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://instagram.com/yourpage…" /></Field>}
      {svc?.kind === "auto" && <p className="small muted" style={{ margin: "0 0 12px" }}>
        Delivered instantly after payment — your item(s) appear in Orders right away.</p>}
      {svc?.kind !== "custom" && <Field label={svc?.kind === "auto" ? "Quantity (items)" : "Quantity"}><input className="input" name="quantity" inputMode="numeric" required value={qty} onChange={(e) => setQty(e.target.value.replace(/[^0-9]/g, ""))} /></Field>}
      {svc?.kind !== "custom" && svc?.kind !== "auto" && packageQuantities.length > 0 && (
        <div className="row" style={{ marginBottom: 14 }} aria-label="Package quantities">
          {packageQuantities.map((q) => (
            <button key={q} type="button" className={`btn btn-sm${Number(qty) === q ? " btn-primary" : ""}`}
              aria-pressed={Number(qty) === q} onClick={() => setQty(String(q))}>{q.toLocaleString()}{cfg.showPopularBadge && q === cfg.defaultQuantity ? " ★ Popular" : ""}</button>
          ))}
        </div>
      )}
      <Field label="Note for admin (optional)"><input className="input" name="note" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      <div className="order-foot">
        <div className="spread">
          <span className="muted">Total charge{discountPct > 0 ? ` · ${discountPct}% discount applied` : ""}</span>
          <strong className="tnum order-total">{money(total)}</strong>
        </div>
        <p className="small muted" style={{ margin: "4px 0 10px" }}>Your balance: {money(data.balance)}
          {total > Number(data.balance) && <> — not enough. <button type="button" className="btn btn-sm" onClick={() => go("funds")}>Add funds first</button></>}</p>
        <button className="btn btn-primary" style={{ width: "100%", minHeight: 50 }} disabled={busy || outOfStock} aria-busy={busy}>
          {busy ? "Placing order…" : outOfStock ? "Out of stock" : svc?.kind === "auto" ? "Buy now — instant delivery" : "Place order"}</button>
      </div>
    </form>
    {cfg.multipleOrderEnabled && <form className="card" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true);
      try {
        const r = await run({ action: "c.mass-order", lines: mass, idempotencyKey: idem });
        setMassResults(r.results ?? []); setIdem(newIdem());
      } catch (ex) { err(ex); } finally { setBusy(false); }
    }}>
      <h2 style={{ fontSize: "1.35rem", marginBottom: 8 }}>Mass order</h2>
      <p className="muted small">One order per line: <code>service_id|link|quantity</code>. Copy service IDs from the Services tab. Each line is checked and charged separately; failed lines are reported, not charged.</p>
      <Field label="Orders"><textarea className="input" name="mass" rows={7} value={mass} onChange={(e) => setMass(e.target.value)} placeholder={"SERVICE_ID|https://instagram.com/page|1000\nSERVICE_ID|https://tiktok.com/@page|5000…"} /></Field>
      <button className="btn" disabled={busy}>{busy ? "Submitting…" : "Submit mass order"}</button>
      {massResults.length > 0 && <div style={{ marginTop: 14, display: "grid", gap: 6 }}>
        {massResults.map((r) => <div key={r.line} className="small">Line {r.line}: {r.ok ? <span className="chip chip-ok">placed · {money(r.charge)} · {r.status}</span> : <span className="chip chip-bad">{r.error}</span>}</div>)}
      </div>}
    </form>}
  </div>);
}


/** Fast order: minimal-fields quick order (service, link, quantity). */
function FastOrder({ data, run, err, go }: { data: R; run: (b: R, m?: string) => Promise<R>; err: (e: unknown) => void; go: (t: string) => void }) {
  const cfg = svcSettings(data.tenant);
  const services: R[] = data.services ?? [];
  const [serviceId, setServiceId] = useState("");
  const [link, setLink] = useState("");
  const [qty, setQty] = useState(String(cfg.defaultQuantity));
  const [busy, setBusy] = useState(false);
  const [idem, setIdem] = useState(() => newIdem());
  const svc = services.find((s) => s.id === serviceId) ?? services[0];
  const discountPct = myDiscount(data);
  const raw = svc ? (svc.kind === "custom" ? effectiveRate(svc, data)
    : svc.kind === "auto" ? effectiveRate(svc, data) * (Number(qty) || 0)
    : effectiveRate(svc, data) * (Number(qty) || 0) / 1000) : 0;
  const fastStock = svc ? stockOf(svc) : null;
  const total = raw * (1 - discountPct / 100);
  if (!services.length) return <div className="card"><Empty title="No services on this panel yet." /></div>;
  return (<form className="card" style={{ maxWidth: 640, margin: "0 auto" }} onSubmit={async (e) => {
    e.preventDefault(); if (!svc) return; setBusy(true);
    try {
      const r = await run({ action: "c.order", serviceId: svc.id, link, quantity: Number(qty), idempotencyKey: idem });
      notify(`Order placed. Charge ${money(r.order?.charge)}. Status: ${r.order?.status}.`);
      setIdem(newIdem()); setLink(""); go("orders");
    } catch (ex) { err(ex); } finally { setBusy(false); }
  }}>
    <h2 style={{ fontSize: "1.35rem", marginBottom: 6 }}><Zap size={20} aria-hidden /> Fast order</h2>
    <p className="muted small" style={{ marginTop: 0 }}>Pick a service, paste your link, confirm. That is it.</p>
    <Field label="Service">
      <select className="input" name="service" value={svc?.id ?? ""} onChange={(e) => setServiceId(e.target.value)}>
        {services.map((s) => { const price = priceParts(s, cfg, data); return (
          <option key={s.id} value={s.id}>{s.category} — {s.name} ({money(price.amount)}{price.suffix})</option>); })}
      </select>
    </Field>
    {svc?.kind !== "auto" && <Field label="Link / username">
      <input className="input" name="link" required value={link} onChange={(e) => setLink(e.target.value)}
        placeholder="https://instagram.com/yourpage…" /></Field>}
    {svc?.kind === "auto" && <p className="small muted">
      Instant delivery after payment.{fastStock !== null ? (fastStock > 0 ? ` ${fastStock.toLocaleString()} in stock.` : " Out of stock.") : ""}</p>}
    {svc?.kind !== "custom" && <>
      <Field label={svc?.kind === "auto" ? "Quantity (items)" : "Quantity"}><input className="input" name="quantity" inputMode="numeric" required value={qty}
        onChange={(e) => setQty(e.target.value.replace(/[^0-9]/g, ""))} /></Field>
      {cfg.packagesEnabled && svc?.kind !== "auto" && <div className="row" style={{ marginBottom: 14 }} aria-label="Package quantities">
        {cfg.packageQuantities.map((q) => (
          <button key={q} type="button" className={`btn btn-sm${Number(qty) === q ? " btn-primary" : ""}`}
            aria-pressed={Number(qty) === q} onClick={() => setQty(String(q))}>{q.toLocaleString()}{cfg.showPopularBadge && q === cfg.defaultQuantity ? " ★ Popular" : ""}</button>
        ))}
      </div>}
    </>}
    <div className="spread" style={{ marginBottom: 12 }}>
      <span className="muted">Total{discountPct > 0 ? ` · ${discountPct}% discount applied` : ""}</span>
      <strong className="tnum order-total">{money(total)}</strong>
    </div>
    <button className="btn btn-primary" style={{ width: "100%", minHeight: 54 }} disabled={busy || fastStock === 0} aria-busy={busy}>
      {busy ? "Placing order…" : fastStock === 0 ? "Out of stock" : "Place fast order"}</button>
    <button type="button" className="btn" style={{ width: "100%", marginTop: 10 }} onClick={() => go("order")}>
      Full order form instead</button>
  </form>);
}

function Orders({ data, run, err, ok }: { data: R; run: (b: R, m?: string) => Promise<R>; err: (e: unknown) => void; ok: (t: string) => void }) {
  const [filter, setFilter] = useState("all"); const [search, setSearch] = useState(""); const [page, setPage] = useState(0);
  const all: R[] = data.orders ?? [];
  const orders = all.filter((o: R) =>
    (filter === "all" || o.status === filter) && `${o.service_name} ${o.link} ${o.id}`.toLowerCase().includes(search.toLowerCase()));
  const svcById = new Map<string, R>((data.services ?? []).map((s: R) => [String(s.id), s]));
  const act = async (body: R, message: string) => { try { await run(body, message); } catch (e) { err(e); } };
  return (<div className="card">
    <div className="row" role="tablist" aria-label="Order status" style={{ marginBottom: 14 }}>
      {["all", "pending", "processing", "in_progress", "completed", "partial", "canceled", "needs_review"].map((st) => (
        <button key={st} role="tab" aria-selected={filter === st} className={`btn btn-sm${filter === st ? " btn-primary" : ""}`}
          onClick={() => { setFilter(st); setPage(0); }}>
          {st.replace(/_/g, " ")} ({st === "all" ? all.length : all.filter((o) => o.status === st).length})
        </button>
      ))}
    </div>
    <div className="grid grid-2">
      <Field label="Search orders"><input className="input" name="search" value={search} onChange={(e) => { setSearch(e.target.value); setPage(0); }} placeholder="Service, link or order ID…" /></Field>
      <div style={{ alignSelf: "end", marginBottom: 14 }}>
        <button className="btn" onClick={() => downloadCsv("my-orders.csv",
          [["date", "id", "service", "link", "qty", "charge", "start", "remains", "status"],
           ...orders.map((o) => [o.created_at, o.id, o.service_name, o.link, o.quantity, o.charge, o.start_count, o.remains, o.status])])}>Export CSV</button>
      </div>
    </div>
    {orders.length === 0 ? <Empty title="No orders here." /> : (
      <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Order</th><th>Service / link</th><th>Qty</th><th>Charge</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>{orders.slice(page * 10, page * 10 + 10).map((o) => {
          const svc = svcById.get(String(o.service_id));
          return <tr key={o.id}>
          <td className="small">{dateStr(o.created_at)}<div className="muted"><code title={o.id}>{shortId(o.id)}</code></div>
            {o.drip_id && <span className="chip">drip-feed</span>}</td>
          <td><strong>{o.service_name}</strong><div className="small muted" style={{ overflowWrap: "anywhere" }}>{o.link}</div>
            {o.start_count != null && <div className="small muted tnum">Start {o.start_count} · Remains {o.remains ?? "—"}</div>}
            {o.refund_reason && <div className="small muted">Refund: {o.refund_reason}</div>}
            {Array.isArray(o.delivery_items) && o.delivery_items.length > 0 && <div style={{ marginTop: 6 }}>
              <span className="chip chip-ok">Delivered × {o.delivery_items.length}</span>
              <div style={{ display: "grid", gap: 4, marginTop: 6 }}>{o.delivery_items.map((item: string, i: number) => (
                <span key={i} className="row" style={{ gap: 6 }}>
                  <code className="small" style={{ overflowWrap: "anywhere" }}>{item}</code>
                  <CopyBtn text={item} /></span>))}</div>
            </div>}</td>
          <td className="tnum">{o.quantity}</td><td className="tnum">{money(o.charge)}</td>
          <td><StatusChip status={o.status} /></td>
          <td><div className="row">
            {["pending", "needs_review"].includes(o.status) && svc?.cancel_enabled !== false &&
              <button className="btn btn-sm" onClick={() => void askConfirm("Cancel this order and refund to balance?").then((ok) => { if (ok) void act({ action: "c.order-cancel", orderId: o.id }, "Order canceled and refunded."); })}>Cancel</button>}
            {o.status === "completed" && svc?.kind !== "auto" && svc?.refill_enabled !== false &&
              <button className="btn btn-sm" onClick={async () => {
                try { const r = await run({ action: "c.order-refill", orderId: o.id }); ok(`Refill requested: ${JSON.stringify(r.provider)}`); } catch (e) { err(e); }
              }}>Refill</button>}
          </div></td>
        </tr>; })}</tbody></table></div>)}
    <Pager page={page} setPage={setPage} total={orders.length} />
  </div>);
}

function Services({ data, go, run, err }: { data: R; go: (t: string) => void; run: (b: R, m?: string) => Promise<R>; err: (e: unknown) => void }) {
  const cfg = svcSettings(data.tenant);
  const [search, setSearch] = useState(""); const [favOnly, setFavOnly] = useState(false); const [page, setPage] = useState(0);
  const favorites: string[] = data.favorites ?? [];
  const services: R[] = (data.services ?? []).filter((s: R) =>
    (!favOnly || favorites.includes(s.id)) && `${s.name} ${s.category}`.toLowerCase().includes(search.toLowerCase()));
  return (<div className="card">
    <div className="grid grid-2">
      <SearchField label="Search services" value={search} onChange={(v) => { setSearch(v); setPage(0); }} placeholder="Followers, views…" />
      <div className="row" style={{ alignSelf: "end", marginBottom: 14 }}>
        <button className={`btn btn-sm${favOnly ? " btn-primary" : ""}`} onClick={() => { setFavOnly(!favOnly); setPage(0); }}>
          <Heart size={14} aria-hidden /> Favourites ({favorites.length})
        </button>
        <button className="btn btn-sm" onClick={() => downloadCsv("services.csv",
          [["id", "name", "category", "price", "min", "max", "type"],
           ...services.map((s) => [s.id, s.name, s.category, s.rate_per_1000, s.min_qty, s.max_qty, s.service_type || s.kind])])}>Export CSV</button>
      </div>
    </div>
    {services.length === 0 ? <Empty title="No services here." body={favOnly ? "Tap the heart on a service to favourite it." : "Try another search."} /> : (
      <div className="tbl-wrap"><table className="tbl"><thead><tr><th></th><th>ID</th><th>Service</th><th>Price</th><th>Min–Max</th><th></th></tr></thead>
        <tbody>{services.slice(page * 10, page * 10 + 10).map((s) => <tr key={s.id}>
          <td><button className="btn btn-sm" aria-label={favorites.includes(s.id) ? "Remove favourite" : "Add favourite"}
            onClick={async () => {
              try { await run({ action: "c.favorite", serviceId: s.id, favorite: !favorites.includes(s.id) },
                favorites.includes(s.id) ? "Removed from favourites." : "Added to favourites."); }
              catch (e) { err(e); }
            }}><Heart size={15} aria-hidden fill={favorites.includes(s.id) ? "currentColor" : "none"} /></button></td>
          <td><code title={s.id}>{shortId(s.id, s.provider_service_id)}</code></td>
          <td><strong>{s.name}</strong>{isPopular(s, cfg) && <span className="chip chip-ok" style={{ marginInlineStart: 8 }}><Star size={13} aria-hidden /> Popular</span>}<div className="small muted">{s.category}{cfg.avgTimeEnabled && s.avg_time ? ` · ${s.avg_time}` : ""}
            {s.refill_enabled ? " · refill" : ""}{s.cancel_enabled ? " · cancel" : ""}{cfg.dripFeedEnabled && s.drip_enabled ? " · drip" : ""}</div>
            {s.description && <div className="small muted">{s.description}</div>}
            {s.kind === "auto" && <div style={{ marginTop: 4 }}><span className="chip chip-ok">Instant delivery</span>
              {stockOf(s) !== null && (stockOf(s)! > 0
                ? <span className="chip chip-ok" style={{ marginInlineStart: 6 }}>{stockOf(s)!.toLocaleString()} in stock</span>
                : <span className="chip chip-bad" style={{ marginInlineStart: 6 }}>Out of stock</span>)}</div>}</td>
          <td className="tnum">{money(priceParts(s, cfg, data).amount)}{priceParts(s, cfg, data).suffix}
            {customRate(data, s.id) != null && <div><span className="chip chip-ok">Your custom price</span></div>}</td>
          <td className="tnum">{s.min_qty}–{s.max_qty}</td>
          <td><button className="btn btn-sm btn-primary" onClick={() => go("order")}>Order</button></td></tr>)}</tbody></table></div>)}
    <Pager page={page} setPage={setPage} total={services.length} />
  </div>);
}

function Funds({ data, run, err }: { data: R; run: (b: R, m?: string) => Promise<R>; err: (e: unknown) => void }) {
  const dc = useDisplayCurrency();
  // Only the owner's enabled methods (backend filters; activeMethods re-checks).
  const methods: R[] = activeMethods(data.paymentMethods);
  const [form, setForm] = useState({ method: methods[0]?.name ?? "", amount: "", txnId: "", proof: "", proofName: "", promoCode: "" });
  const method = methods.find((m) => m.name === form.method) ?? methods[0];
  const isGateway = Boolean(method?.gateway && !["manual", "custom"].includes(String(method.gateway)));
  // Manual/custom: transaction ID + proof are always offered; they are
  // required only when the owner enabled them.
  const requireTxnId = !isGateway && methodFlag(method, "require_txn_id");
  const requireProof = !isGateway && methodFlag(method, "require_proof");
  // SocPanel options quote: extra fee is added to what the customer pays,
  // bonus credits on top. Server enforces the same numbers.
  const entered = Number(form.amount) || 0;
  const feeAmount = entered * Number(method?.fee_pct ?? 0) / 100 + Number(method?.fee_fixed ?? 0);
  const payableAmount = entered + feeAmount;
  const bonusAmount = entered * Number(method?.bonus_pct ?? 0) / 100;
  const [coupon, setCoupon] = useState("");
  const [busy, setBusy] = useState(false); const [redeemBusy, setRedeemBusy] = useState(false);
  const [page, setPage] = useState(0);
  const payments: R[] = data.payments ?? [];
  const pickProof = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { err(new Error("Proof file must be under 2 MB.")); return; }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = reject; r.readAsDataURL(file);
    }).catch(() => "");
    if (dataUrl) setForm((f) => ({ ...f, proof: dataUrl, proofName: file.name }));
  };
  return (<div className="grid grid-2" style={{ alignItems: "start" }}>
    <form className="card" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true);
      try {
        // Contract: c.add-funds { method, amount, txnId?, proof? } ->
        // payment + redirectUrl for gateways. txnId/proof sent only when required.
        const r = await run({ action: "c.add-funds", idempotencyKey: crypto.randomUUID(), method: method?.name ?? form.method,
          amount: Number(form.amount), promoCode: form.promoCode || undefined,
          ...(!isGateway && form.txnId.trim() ? { txnId: form.txnId.trim() } : {}),
          ...(!isGateway && form.proof ? { proof: form.proof } : {}) });
        if (r.form?.action) { // signed form gateways (JazzCash / Easypaisa / PayFast)
          const f = document.createElement("form");
          f.method = "POST"; f.action = String(r.form.action);
          for (const [k, v] of Object.entries(r.form.fields ?? {})) {
            const input = document.createElement("input");
            input.type = "hidden"; input.name = k; input.value = String(v); f.appendChild(input);
          }
          document.body.appendChild(f); f.submit(); return; // keep Processing while leaving
        }
        if (r.sdk?.type === "cashfree" && r.sdk.sessionId) { // Cashfree hosted checkout via official JS SDK
          await new Promise<void>((resolve, reject) => {
            const existing = document.querySelector('script[src*="sdk.cashfree.com"]');
            if (existing) return resolve();
            const sc = document.createElement("script");
            sc.src = "https://sdk.cashfree.com/js/v3/cashfree.js";
            sc.onload = () => resolve(); sc.onerror = () => reject(new Error("Cashfree checkout could not load. Check your connection and try again."));
            document.head.appendChild(sc);
          });
          const cashfree = (window as any).Cashfree({ mode: r.sdk.mode || "production" });
          await cashfree.checkout({ paymentSessionId: r.sdk.sessionId, redirectTarget: "_self" });
          return; // keep Processing while leaving
        }
        const redirect = r.redirectUrl || r.checkoutUrl || r.payment?.redirectUrl || r.payment?.checkoutUrl;
        if (redirect) { location.assign(String(redirect)); return; } // keep Processing while leaving
        notify(r.message || "Payment submitted. Your balance updates after approval.");
        setForm({ ...form, amount: "", txnId: "", proof: "", proofName: "", promoCode: "" });
        setBusy(false);
      } catch (ex) { err(ex); setBusy(false); }
    }}>
      <h2 style={{ fontSize: "1.35rem", marginBottom: 10 }}>Add funds</h2>
      {methods.length === 0 ? (
        <Empty title="No payment methods available yet."
          body="The panel owner has not enabled any payment method yet, so deposits are paused. Please check back soon or contact support from the Support tab." />
      ) : (<>
      <Field label="Method">
        <span style={{ display: "grid", gap: 8 }}>
          {methods.map((m) => (
            <button key={m.id} type="button" className="btn" aria-pressed={form.method === m.name}
              style={{ justifyContent: "flex-start", gap: 10, ...(form.method === m.name ? { outline: "2px solid var(--accent)" } : {}) }}
              onClick={() => setForm({ ...form, method: m.name, txnId: "", proof: "", proofName: "" })}>
              <PaymentLogo name={m.name} gateway={m.gateway} logoUrl={m.logo_url || ""} size={34} />
              <span>{m.name}{Number(m.bonus_pct) > 0 ? ` (+${Number(m.bonus_pct)}% bonus)` : ""}{!m.gateway || ["manual", "custom"].includes(String(m.gateway)) ? " · manual approval" : m.gateway_instant ? " · instant" : " · secure checkout"}</span>
            </button>))}
        </span>
      </Field>
      <div className="toast">
        {isGateway ? <><strong>Secure gateway checkout</strong>
          <div className="small muted">Enter the amount and press Pay securely — you will be redirected to {method.gateway === "crypto_gateway" ? "NOWPayments" : method.gateway} to complete payment, and your balance credits automatically after verified payment.</div>
          {method.instructions && <div className="small muted" style={{ marginTop: 6, whiteSpace: "pre-wrap" }}>{method.instructions}</div>}</>
        : <><strong>Step 1 — pay here first{method ? ` (${method.name})` : ""}:</strong>
          <div className="small" style={{ whiteSpace: "pre-wrap" }}>{method?.details || data.tenant.payment_details || "Ask the panel owner for payment details."}</div>
          {method?.instructions && <div className="small" style={{ marginTop: 6, whiteSpace: "pre-wrap" }}>{method.instructions}</div>}
          <div className="small muted" style={{ marginTop: 6 }}>Step 2 — enter the amount below. Step 3 — add your transaction ID
            {requireTxnId ? " (required)" : " (optional, helps faster approval)"} and payment proof
            {requireProof ? " (required)" : " (optional)"}, then submit. The owner checks and approves; your balance credits exactly once after approval.</div></>}
        {method?.description && <div className="small" style={{ marginTop: 6, whiteSpace: "pre-wrap" }}>{method.description}</div>}
        <div className="small muted" style={{ marginTop: 6 }}>
          Minimum {money(Math.max(Number(data.tenant.min_deposit ?? 0), Number(method?.min_amount ?? 0)))}
          {Number(method?.max_amount ?? 0) > 0 && <> · Maximum {money(method.max_amount)}</>}
          {Number(method?.min_total_amount ?? 0) > 0 && <> · Minimum total payment {money(method.min_total_amount)}</>}
          {Number(method?.daily_limit ?? 0) > 0 && <> · Daily limit {money(method.daily_limit)}</>}
          {(Number(method?.fee_pct ?? 0) > 0 || Number(method?.fee_fixed ?? 0) > 0) &&
            <> · Extra fee {Number(method.fee_pct) > 0 ? `${Number(method.fee_pct)}%` : ""}{Number(method.fee_pct) > 0 && Number(method.fee_fixed) > 0 ? " + " : ""}{Number(method.fee_fixed) > 0 ? money(method.fee_fixed) : ""} added to payment</>}
          {Number(method?.bonus_pct ?? 0) > 0 && <> · <strong>{Number(method.bonus_pct)}% bonus</strong> on approval</>}
          {method?.countries && <> · Countries: {method.countries}</>}
        </div>
        {entered > 0 && (feeAmount > 0 || bonusAmount > 0) && (
          <div className="small" style={{ marginTop: 6 }}>
            You pay <strong>{money(payableAmount)}</strong>
            {feeAmount > 0 && <> (includes {money(feeAmount)} extra fee)</>}
            {" "}· Wallet credits <strong>{money(entered + bonusAmount)}</strong>
            {bonusAmount > 0 && <> (includes {money(bonusAmount)} bonus)</>}
          </div>)}
      </div>
      <Field label={`Amount (${dc.currency})`}
        hint={dc.currency === "USD" ? "This amount credits your wallet."
          : `Type the ${dc.currency} amount you will pay. It converts at the live rate${Number(form.amount) > 0 ? ` — you pay ≈ ${dc.fmt(Number(form.amount))}, wallet credit ≈ USD ${Number(form.amount).toFixed(2)}` : ""}.`}>
        <MoneyInput name="amount" required value={form.amount} placeholder="0.00"
          onChange={(v) => setForm({ ...form, amount: v })} /></Field>
      <Field label="Deposit promocode (optional)"><input className="input" name="promoCode" spellCheck={false} value={form.promoCode} onChange={(e) => setForm({ ...form, promoCode: e.target.value.toUpperCase() })} placeholder="BONUS20…" /></Field>
      {!isGateway && (
        <Field label={requireTxnId ? "Transaction ID (required)" : "Transaction ID (optional)"}
          hint="Enter the transaction / reference ID from your payment app so the owner can verify it faster.">
          <input className="input" name="txnId" required={requireTxnId} spellCheck={false} value={form.txnId}
            onChange={(e) => setForm({ ...form, txnId: e.target.value })} placeholder="Example: 123456789…" /></Field>
      )}
      {!isGateway && (
        <Field label={requireProof ? "Payment proof (required)" : "Payment proof (optional)"}
          hint="Upload a screenshot or receipt of your payment (under 2 MB).">
          <span style={{ display: "grid", gap: 8 }}>
            <input className="input" type="file" name="proof" accept="image/*,.pdf" required={requireProof && !form.proof}
              onChange={(e) => void pickProof(e.target.files?.[0])} />
            {form.proofName && <span className="small muted">Selected: {form.proofName}</span>}
            {form.proof.startsWith("data:image") && <img src={form.proof} alt="Payment proof preview"
              style={{ maxWidth: 220, borderRadius: 10, border: "1px solid var(--line)" }} />}
          </span>
        </Field>
      )}
      <button className="btn btn-primary" disabled={busy}>{busy ? <Processing /> : isGateway ? "Pay securely" : "Submit payment"}</button>
      <p className="small muted">{isGateway
        ? "You will be redirected to the gateway to finish paying. If you close it midway, use Verify payment in your payment history to recover the credit."
        : "After submitting, the owner verifies and approves your payment. Credit happens exactly once — submitting twice does not double your balance."}</p>
      </>)}
    </form>
    <div style={{ display: "grid", gap: 16 }}>
      <form className="card" onSubmit={async (e) => {
        e.preventDefault();
        setRedeemBusy(true); try { const r = await run({ action: "c.coupon", code: coupon }); notify(r.message); setCoupon(""); } catch (ex) { err(ex); } finally { setRedeemBusy(false); }
      }}>
        <h3 style={{ fontSize: "1.2rem", marginBottom: 10 }}>Have a balance coupon?</h3>
        <Field label="Coupon code"><input className="input" name="coupon" spellCheck={false} value={coupon} onChange={(e) => setCoupon(e.target.value)} placeholder="WELCOME1…" /></Field>
        <button className="btn btn-primary" disabled={redeemBusy}>{redeemBusy ? <Processing /> : "Redeem coupon"}</button>
        <p className="small muted">Deposit-bonus codes go in the payment form on the left instead.</p>
      </form>
      <div className="card"><h3 style={{ fontSize: "1.2rem", marginBottom: 10 }}>Payment history</h3>
        {payments.length === 0 ? <Empty title="No payments yet." body="Your deposits and their approval status will appear here." /> : payments.slice(page * 10, page * 10 + 10).map((p: R) => {
          const st = String(p.status ?? "").toLowerCase();
          const recovery = st === "pending" && p.gateway && !["manual", "custom"].includes(String(p.gateway))
            ? "Waiting for gateway confirmation. Already paid? Press Verify payment to recover your credit."
            : st === "pending" ? "Waiting for the owner to verify and approve."
            : ["rejected", "failed", "expired", "canceled", "cancelled"].includes(st)
              ? (p.note || p.reason || p.rejection_reason || "This payment was not credited. Check the details and submit again, or contact support.")
            : ["approved", "completed", "credited", "paid"].includes(st) ? "Credited to your balance."
            : "";
          return (
          <div key={p.id} className="spread" style={{ borderBottom: "1px solid var(--line)", padding: "8px 0", alignItems: "flex-start" }}>
            <div style={{ minWidth: 0 }}><strong className="tnum">{money(p.amount)}</strong> <span className="muted small">via {p.method} · {dateStr(p.created_at)}</span>
              {(p.txn_id || p.txnId) && <div className="small muted">Transaction ID: {p.txn_id || p.txnId}</div>}
              {p.promo_code && <div className="small muted">Promo {p.promo_code}</div>}
              {recovery && <div className="small muted">{recovery}</div>}</div>
            <span className="row" style={{ flexShrink: 0 }}><StatusChip status={p.status} />
              {st === "pending" && p.gateway && !["manual", "custom"].includes(String(p.gateway)) &&
                <button className="btn btn-sm" onClick={async () => {
                  try { const r = await run({ action: "c.gateway-verify", paymentId: p.id }); notify(r.message); }
                  catch (e) { err(e); }
                }}>Verify payment</button>}
            </span></div>); })}
        <Pager page={page} setPage={setPage} total={payments.length} />
      </div>
    </div>
  </div>);
}
function HistoryView({ data }: { data: R }) {
  const [page, setPage] = useState(0);
  const ledger: R[] = data.ledger ?? [];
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
    {ledger.length === 0 ? <Empty title="No transactions yet." /> : (
      <div className="tbl-wrap"><table className="tbl"><thead><tr><th>When</th><th>Type</th><th>Amount</th><th>Balance</th><th>Reason</th></tr></thead>
        <tbody>{ledger.slice(page * 10, page * 10 + 10).map((l: R) => <tr key={l.id}><td>{dateStr(l.created_at)}</td><td>{l.type}</td>
          <td className="tnum" style={{ color: Number(l.amount) < 0 ? "var(--red)" : "var(--green)", fontWeight: 700 }}>{Number(l.amount) > 0 ? "+" : ""}{money(l.amount)}</td>
          <td className="tnum">{money(l.balance_before)} → {money(l.balance_after)}</td><td>{l.reason}</td></tr>)}</tbody></table></div>)}
    <Pager page={page} setPage={setPage} total={ledger.length} />
  </div>);
}

/** Live-chat thread: bubbles (support left, you right), auto-scrolls to the
    newest message. Parent polls c.poll every 5s and reloads tickets, so new
    replies appear here without a page refresh. */
function ChatThread({ messages }: { messages: R[] }) {
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = boxRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, messages[messages.length - 1]?.id]);
  if (!messages.length) return <p className="small muted" style={{ margin: "10px 0" }}>No messages yet.</p>;
  return (
    <div ref={boxRef} aria-live="polite" style={{ display: "grid", gap: 8, margin: "12px 0",
      maxHeight: 380, overflowY: "auto", paddingInlineEnd: 2 }}>
      {messages.map((m) => {
        const mine = m.author_role !== "admin";
        return (
          <div key={m.id} style={{ display: "flex", justifyContent: mine ? "flex-end" : "flex-start" }}>
            <div style={{ maxWidth: "82%", padding: "9px 12px", whiteSpace: "pre-wrap", overflowWrap: "anywhere",
              borderRadius: mine ? "16px 16px 4px 16px" : "16px 16px 16px 4px",
              background: mine ? "var(--accent, #4f46e5)" : "var(--surface2, #f1f5f9)",
              color: mine ? "#fff" : "inherit", border: mine ? "none" : "1px solid var(--line, #e5e7eb)" }}>
              <div className="small" style={{ fontWeight: 700, opacity: .85 }}>
                {mine ? "You" : "Support"} · {dateStr(m.created_at)}
              </div>
              <div>{m.body}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Tickets({ data, run, err }: { data: R; run: (b: R, m?: string) => Promise<R>; err: (e: unknown) => void }) {
  const [form, setForm] = useState({ subject: "", message: "", orderId: "", category: "general", priority: "normal" });
  const [replies, setReplies] = useState<Record<string, string>>({});
  const [sending, setSending] = useState("");
  const [page, setPage] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null); // conversations collapsed by default
  const tickets: R[] = data.tickets ?? [];
  const msgs: R[] = data.ticketMessages ?? [];
  return (<div className="grid grid-2" style={{ alignItems: "start" }}>
    <form className="card" onSubmit={async (e) => {
      e.preventDefault(); setSending("new");
      try { await run({ action: "c.ticket", ...form }, "Ticket opened. Support replies right here in live chat."); setForm({ subject: "", message: "", orderId: "", category: "general", priority: "normal" }); }
      catch (ex) { err(ex); } finally { setSending(""); }
    }}>
      <h2 style={{ fontSize: "1.3rem", marginBottom: 4 }}>Live chat support</h2>
      <p className="small muted" style={{ marginTop: 0 }}>
        <span aria-hidden style={{ display: "inline-block", width: 8, height: 8, borderRadius: 999,
          background: "var(--green, #16a34a)", marginInlineEnd: 6 }} />
        Live — new replies appear automatically, no refresh needed.</p>
      <Field label="Subject"><input className="input" name="subject" required value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} placeholder="Example: Order not started…" /></Field>
      <div className="grid grid-2">
        <Field label="Category"><select className="input" name="category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
          <option value="general">General</option><option value="order">Order</option><option value="payment">Payment</option>
          <option value="account">Account</option><option value="technical">Technical</option></select></Field>
        <Field label="Priority"><select className="input" name="priority" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
          <option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option></select></Field>
      </div>
      <Field label="Order (optional)"><select className="input" name="orderId" value={form.orderId} onChange={(e) => setForm({ ...form, orderId: e.target.value })}>
        <option value="">No specific order</option>
        {(data.orders ?? []).map((o: R) => <option key={o.id} value={o.id}>{o.service_name} · {shortId(o.id)} · {o.status}</option>)}
      </select></Field>
      <Field label="Message"><textarea className="input" name="message" required value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} /></Field>
      <button className="btn btn-primary" disabled={sending === "new"}>{sending === "new" ? <Processing /> : "Start chat"}</button>
    </form>
    <div style={{ display: "grid", gap: 14 }}>
      {tickets.length === 0 && <div className="card"><Empty title="No conversations yet." body="Start a live chat and support will reply here." /></div>}
      {tickets.slice(page * 10, page * 10 + 10).map((t: R) => {
        const st = String(t.status ?? "").toLowerCase();
        const solved = ["solved", "closed", "resolved"].includes(st);
        const open = openId === String(t.id);
        const thread = msgs.filter((m) => m.ticket_id === t.id);
        const last = thread[thread.length - 1];
        return (
        <article key={t.id} className="card">
          <button type="button" aria-expanded={open}
            aria-label={`${open ? "Close" : "Open"} conversation: ${t.subject}`}
            onClick={() => setOpenId(open ? null : String(t.id))}
            style={{ width: "100%", background: "none", border: "none", color: "inherit",
              textAlign: "start", cursor: "pointer", padding: 0, font: "inherit" }}>
            <span className="spread"><strong>{t.subject}</strong>
              <span className="row"><span className="chip">{t.category || "general"}</span><span className="chip">{t.priority || "normal"}</span>
                {solved
                  ? <span className="chip chip-ok"><Check size={13} aria-hidden /> Solved</span>
                  : <StatusChip status={t.status} />}
                <ChevronDown size={18} aria-hidden
                  style={{ transform: open ? "rotate(180deg)" : undefined, transition: "transform .15s" }} /></span></span>
            {!open && last && (
              <span className="small muted" style={{ display: "block", marginTop: 6,
                whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {last.author_role === "admin" ? "Support: " : "You: "}{last.body}
                {thread.length > 1 ? ` · ${thread.length} messages` : ""}
              </span>
            )}
          </button>
          {open && <>
          <ChatThread messages={thread} />
          {solved && <p className="small muted" style={{ margin: "0 0 10px" }}>
            This conversation is marked solved. Reply below and it will reopen automatically.</p>}
          <form className="row" onSubmit={async (e) => {
            e.preventDefault(); setSending(String(t.id));
            try { await run({ action: "c.ticket-reply", ticketId: t.id, message: replies[t.id] || "" }, solved ? "Reply sent — conversation reopened." : "Reply sent."); setReplies({ ...replies, [t.id]: "" }); }
            catch (ex) { err(ex); } finally { setSending(""); }
          }}>
            <input className="input" style={{ flex: 1, minWidth: 180 }} name="reply" aria-label="Reply" value={replies[t.id] || ""}
              onChange={(e) => setReplies({ ...replies, [t.id]: e.target.value })}
              placeholder={solved ? "Reply to reopen this conversation…" : "Type a message…"} required />
            <button className="btn btn-primary" disabled={sending === String(t.id)}>
              {sending === String(t.id) ? <Processing /> : <><Send size={15} aria-hidden /> Send</>}</button>
          </form>
          </>}
        </article>
        ); })}
      <Pager page={page} setPage={setPage} total={tickets.length} />
    </div>
  </div>);
}
function Account({ data, run, err, ok, slug }: { data: R; run: (b: R, m?: string) => Promise<R>; err: (e: unknown) => void; ok: (t: string) => void; slug: string }) {
  const dc = useDisplayCurrency();
  const [tab, setTab] = useState<"settings" | "history">("settings");
  const [profile, setProfile] = useState({ name: data.user.name, currency: data.user.currency || "USD", language: data.user.language || "en" });
  const [profileBusy, setProfileBusy] = useState(false);
  const [pw, setPw] = useState({ current: "", next: "", revoke: false });
  const [email, setEmail] = useState(String(data.user.email || ""));
  const [emailPw, setEmailPw] = useState("");
  const [emailNote, setEmailNote] = useState("");
  const [apiKey, setApiKey] = useState(""); const [apiBusy, setApiBusy] = useState(false);
  const [totp, setTotp] = useState({ password: "", code: "", secret: "", otpauth: "" });
  const [prefs, setPrefs] = useState<R>(() => {
    try { return JSON.parse(data.user.notification_prefs || "{}"); } catch { return {}; }
  });
  const emailChanged = email.trim().toLowerCase() !== String(data.user.email || "").toLowerCase();
  return (<div style={{ display: "grid", gap: 16 }}>
    <div className="soc-tabs settings-tabs" role="tablist" aria-label="Account sections">
      <button role="tab" aria-selected={tab === "settings"} className={tab === "settings" ? "on" : ""}
        onClick={() => setTab("settings")}>Settings</button>
      <button role="tab" aria-selected={tab === "history"} className={tab === "history" ? "on" : ""}
        onClick={() => setTab("history")}>Balance history</button>
    </div>
    {tab === "history" && <>
      <div className="card" style={{ textAlign: "center" }}>
        <div className="small muted">Current balance</div>
        <div className="soc-big-balance">{money(data.balance)}</div>
        {dc.convertedNote && <div className="small muted">{dc.convertedNote}</div>}
      </div>
      <HistoryView data={data} />
    </>}
    {tab === "settings" && <div className="grid grid-2" style={{ alignItems: "start" }}>
    <div style={{ display: "grid", gap: 16 }}>
    <form className="card" onSubmit={async (e) => {
        e.preventDefault();
        if (!profile.name.trim()) { err(new Error("Name cannot be empty.")); return; }
        setProfileBusy(true);
        try { await run({ action: "c.profile", name: profile.name.trim(), currency: profile.currency, language: profile.language }, "Profile saved."); }
        catch (ex) { err(ex); } finally { setProfileBusy(false); }
      }}>
      <h2 style={{ fontSize: "1.3rem", marginBottom: 14 }}>Profile settings</h2>
      <Field label="Name"><input className="input" name="name" autoComplete="name" required value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} placeholder="Your name…" /></Field>
      <CopyField label="Login" value={String(data.user.email || "")} hint="Tap the copy icon to copy your login email." />
      <div className="grid grid-2">
        <Field label="Display currency"><select className="input" name="currency" value={profile.currency} onChange={(e) => setProfile({ ...profile, currency: e.target.value })}>
          {(svcSettings(data.tenant).displayCurrencies.length > 1 ? svcSettings(data.tenant).displayCurrencies : CURRENCIES).map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Language"><select className="input" name="language" value={profile.language} onChange={(e) => setProfile({ ...profile, language: e.target.value })}>
          <option value="en">English</option><option value="ur">Urdu (RTL)</option><option value="ar">Arabic (RTL)</option>
          <option value="hi">Hindi</option><option value="es">Spanish</option><option value="fr">French</option>
          <option value="de">German</option><option value="pt">Portuguese</option><option value="tr">Turkish</option><option value="id">Indonesian</option></select></Field>
      </div>
      {dc.convertedNote && <p className="small muted" style={{ marginTop: 0 }}>{dc.convertedNote}</p>}
      <button className="btn btn-outline btn-block" disabled={profileBusy}>{profileBusy ? <Processing /> : "Save profile"}</button>
      {svcSettings(data.tenant).affiliateEnabled &&
        <p className="small muted" style={{ marginTop: 14 }}>Referral code <code>{data.user.referral_code}</code> — share it; friends enter it when registering on this panel. Referrals so far: {data.referrals}.</p>}
    </form>
    <form className="card" onSubmit={async (e) => {
        e.preventDefault();
        try {
          const r = await run({ action: "c.change-password", current: pw.current, next: pw.next, revokeSessions: pw.revoke });
          ok(r.message || "Password changed.");
          setPw({ current: "", next: "", revoke: false });
        } catch (ex) { err(ex); }
      }}>
        <h3 style={{ fontSize: "1.2rem", marginBottom: 12 }}>Password settings</h3>
        <PasswordField label="Old password" name="current" autoComplete="current-password" required
          value={pw.current} onChange={(v) => setPw({ ...pw, current: v })} />
        <PasswordField label="Change password" name="next" autoComplete="new-password" required minLength={8}
          hint="At least 8 characters." value={pw.next} onChange={(v) => setPw({ ...pw, next: v })} />
        <label className="row" style={{ margin: "4px 0 14px", alignItems: "flex-start" }}>
          <input type="checkbox" name="revokeSessions" checked={pw.revoke}
            onChange={(e) => setPw({ ...pw, revoke: e.target.checked })} style={{ marginTop: 3, width: 18, height: 18 }} />
          <span>Revoke old sessions
            <span className="small muted" style={{ display: "block" }}>Sign out every other device when the password changes. This device stays logged in.</span></span>
        </label>
        <button className="btn btn-outline btn-block">Change password</button>
      </form>
    <form className="card" onSubmit={async (e) => {
        e.preventDefault(); setEmailNote("");
        try {
          const r = await run({ action: "c.profile", ...profile, email: email.trim(), currentPassword: emailPw });
          ok(r.message || "Email saved."); setEmailPw("");
          if (r.email) setEmail(String(r.email));
        } catch (ex) { err(ex); }
      }}>
        <h3 style={{ fontSize: "1.2rem", marginBottom: 12 }}>Email settings</h3>
        <Field label="Email">
          <span className="pill-field">
            <input className="input" type="email" name="email" autoComplete="email" spellCheck={false} required
              value={email} onChange={(e) => { setEmail(e.target.value); setEmailNote(""); }} />
            <button type="button" className="pill-field-icon" aria-label="Copy email"
              onClick={async () => { try { await navigator.clipboard.writeText(email); ok("Email copied."); } catch { /* ignore */ } }}>
              <Copy size={19} aria-hidden />
            </button>
          </span>
        </Field>
        {emailChanged && <PasswordField label="Current password (to change email)" name="emailPassword"
          autoComplete="current-password" required value={emailPw} onChange={setEmailPw} />}
        <div style={{ display: "grid", gap: 10 }}>
          <button className="btn btn-outline btn-block">Save</button>
          <button type="button" className="btn btn-primary btn-block" onClick={() => {
            setEmailNote(emailChanged
              ? "Save the new email first — it becomes your login right away. Email confirmation links are not enabled on this panel yet."
              : "This email is already saved as your login. Email confirmation links are not enabled on this panel yet, so there is nothing to confirm.");
          }}>Confirm email</button>
        </div>
        {emailNote && <p className="small muted" role="status" style={{ marginBottom: 0 }}>{emailNote}</p>}
      </form>
    </div>
    <div style={{ display: "grid", gap: 16 }}>
      {svcSettings(data.tenant).apiEnabled && <div className="card">
        <h3 style={{ fontSize: "1.2rem", marginBottom: 8 }}>Reseller API key</h3>
        <p className="muted small">Endpoint: <code>POST https://{data.tenant.address}/api/v2</code> with <code>key</code> + <code>action</code> (services, balance, add, status, refill, cancel; add <code>runs</code> + <code>interval</code> for drip-feed). Full docs are in the API tab. Generating a new key disables the old one.</p>
        {apiKey && <div className="toast toast-ok"><code style={{ overflowWrap: "anywhere" }}>{apiKey}</code>
          <button className="btn btn-sm" style={{ marginInlineStart: 10 }} onClick={() => { navigator.clipboard.writeText(apiKey); ok("API key copied."); }}><Copy size={14} aria-hidden /> Copy</button></div>}
        <button className="btn btn-primary btn-block" disabled={apiBusy} onClick={async () => {
          if (!(await askConfirm("Generate a new API key? The old key stops working immediately."))) return;
          setApiBusy(true); try { const r = await run({ action: "c.api-key" }); setApiKey(r.apiKey); ok(r.message); } catch (ex) { err(ex); } finally { setApiBusy(false); }
        }}>{apiBusy ? <Processing /> : "Generate API key"}</button>
      </div>}
      <div className="card">
        <h3 style={{ fontSize: "1.2rem", marginBottom: 8 }}>Two-factor authentication {data.user.totp_enabled ? <span className="chip">on</span> : <span className="chip">off</span>}</h3>
        <p className="muted small">Protect login with an authenticator app (Google Authenticator, Authy). Setup shows the secret once.</p>
        <PasswordField label="Account password" name="totpPassword" autoComplete="current-password"
          value={totp.password} onChange={(v) => setTotp({ ...totp, password: v })} />
        {!data.user.totp_enabled && <button className="btn btn-outline btn-block" onClick={async () => {
          try { const r = await run({ action: "c.totp-setup", password: totp.password }); setTotp({ ...totp, secret: r.secret, otpauth: r.otpauth }); ok(r.message); }
          catch (e) { err(e); }
        }}>Start 2FA setup</button>}
        {totp.secret && <div className="toast" style={{ marginTop: 12 }}>
          <strong>Add this secret to your authenticator app:</strong>
          <div className="row" style={{ marginTop: 6 }}><code style={{ overflowWrap: "anywhere" }}>{totp.secret}</code><CopyBtn text={totp.secret} /></div>
          <div className="small muted" style={{ overflowWrap: "anywhere", marginTop: 6 }}>{totp.otpauth}</div>
        </div>}
        <Field label="6-digit code"><input className="input" name="totpCode" inputMode="numeric" autoComplete="one-time-code" value={totp.code} onChange={(e) => setTotp({ ...totp, code: e.target.value })} placeholder="123456…" /></Field>
        <div style={{ display: "grid", gap: 10 }}>
          {!data.user.totp_enabled && <button className="btn btn-primary btn-block" onClick={async () => {
            try { await run({ action: "c.totp-confirm", code: totp.code }, "2FA enabled. Future logins need the code."); setTotp({ password: "", code: "", secret: "", otpauth: "" }); }
            catch (e) { err(e); }
          }}>Confirm and enable</button>}
          {data.user.totp_enabled && <button className="btn btn-danger btn-block" onClick={async () => {
            if (!(await askConfirm("Disable 2FA?"))) return;
            try { await run({ action: "c.totp-disable", password: totp.password, code: totp.code }, "2FA disabled."); }
            catch (e) { err(e); }
          }}>Disable 2FA</button>}
        </div>
      </div>
      <form className="card" onSubmit={async (e) => {
        e.preventDefault();
        try { await run({ action: "c.notification-prefs", prefs }, "Notification preferences saved."); } catch (ex) { err(ex); }
      }}>
        <h3 style={{ fontSize: "1.2rem", marginBottom: 10 }}>Notification preferences</h3>
        {([["order_updates", "Order updates"], ["payment_updates", "Payment updates"], ["ticket_replies", "Ticket replies"], ["promotions", "Promotions & announcements"]] as [string, string][]).map(([key, label]) => (
          <label key={key} className="row" style={{ marginBottom: 10 }}>
            <input type="checkbox" checked={prefs[key] !== false} onChange={(e) => setPrefs({ ...prefs, [key]: e.target.checked })} /> {label}
          </label>
        ))}
        <button className="btn btn-outline btn-block">Save preferences</button>
      </form>
    </div>
    </div>}
  </div>);
}


function DripFeed({ data, run, err, ok }: { data: R; run: (b: R, m?: string) => Promise<R>; err: (e: unknown) => void; ok: (t: string) => void }) {
  const services: R[] = (data.services ?? []).filter((s: R) => s.kind !== "custom");
  const [form, setForm] = useState({ serviceId: "", link: "", totalQuantity: "10000", runs: "10", intervalMinutes: "60" });
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(0);
  const dripOrders: R[] = data.dripOrders ?? [];
  const [idem, setIdem] = useState(() => newIdem());
  const svc = services.find((s) => s.id === form.serviceId) ?? services[0];
  const perRun = Math.floor((Number(form.totalQuantity) || 0) / Math.max(1, Number(form.runs) || 1));
  const perRunCost = svc ? Number(svc.rate_per_1000) * perRun / 1000 : 0;
  const totalCost = svc ? Number(svc.rate_per_1000) * (Number(form.totalQuantity) || 0) / 1000 : 0;
  const act = async (b: R, m: string) => { try { await run(b, m); } catch (e) { err(e); } };
  return (<div className="grid grid-2" style={{ alignItems: "start" }}>
    <form className="card" onSubmit={async (e) => {
      e.preventDefault(); if (!svc) return; setBusy(true);
      try {
        const r = await run({ action: "c.drip-order", serviceId: svc.id, link: form.link,
          totalQuantity: Number(form.totalQuantity), runs: Number(form.runs),
          intervalMinutes: Number(form.intervalMinutes), idempotencyKey: idem });
        ok(r.message); setIdem(newIdem()); setForm({ ...form, link: "" });
      } catch (ex) { err(ex); } finally { setBusy(false); }
    }}>
      <h2 style={{ fontSize: "1.35rem", marginBottom: 6 }}>Drip-feed order</h2>
      <p className="muted small">Split one order into runs over time for natural growth. The first run starts now; each later run is charged only when it starts. Pause or cancel any time — unstarted runs are never charged. For a subscription, use a long interval (1440 = daily, 10080 = weekly).</p>
      {services.length === 0 ? <Empty title="No standard services yet." /> : <>
        <Field label="Service"><select className="input" name="service" value={svc?.id ?? ""} onChange={(e) => setForm({ ...form, serviceId: e.target.value })}>
          {services.map((s) => { const price = priceParts(s, svcSettings(data.tenant)); return <option key={s.id} value={s.id}>{s.category} — {s.name} ({money(price.amount)}{price.suffix})</option>; })}
        </select></Field>
        <Field label="Link / username"><input className="input" name="link" required value={form.link} onChange={(e) => setForm({ ...form, link: e.target.value })} placeholder="https://instagram.com/yourpage…" /></Field>
        <div className="grid grid-3">
          <Field label="Total quantity"><input className="input" name="total" inputMode="numeric" required value={form.totalQuantity} onChange={(e) => setForm({ ...form, totalQuantity: e.target.value.replace(/[^0-9]/g, "") })} /></Field>
          <Field label="Runs"><input className="input" name="runs" inputMode="numeric" required value={form.runs} onChange={(e) => setForm({ ...form, runs: e.target.value.replace(/[^0-9]/g, "") })} /></Field>
          <Field label="Interval (minutes)"><input className="input" name="interval" inputMode="numeric" required value={form.intervalMinutes} onChange={(e) => setForm({ ...form, intervalMinutes: e.target.value.replace(/[^0-9]/g, "") })} /></Field>
        </div>
        <div className="toast">
          <strong>{perRun.toLocaleString()} per run</strong> × {form.runs || 0} runs · about <strong>{money(perRunCost)}</strong> per run · <strong>{money(totalCost)}</strong> total if all runs complete.
          {svc && perRun < Number(svc.min_qty) && <div className="small" style={{ color: "var(--red)", marginTop: 6 }}>Each run must be at least {svc.min_qty}. Increase total or reduce runs.</div>}
          <div className="small muted" style={{ marginTop: 6 }}>Balance {money(data.balance)}. If a run cannot be paid, the drip-feed pauses and notifies you.</div>
        </div>
        <BusyBtn busy={busy} busyLabel="Processing Request">Start drip-feed</BusyBtn>
      </>}
    </form>
    <div className="card">
      <h3 style={{ fontSize: "1.25rem", marginBottom: 10 }}>Your drip-feed orders</h3>
      {dripOrders.length === 0 ? <Empty title="No drip-feed orders yet." body="Create one and watch runs land here." /> :
        dripOrders.slice(page * 10, page * 10 + 10).map((d: R) => (
          <div key={d.id} style={{ borderBottom: "1px solid var(--line)", padding: "12px 0" }}>
            <div className="spread"><strong>{d.service_name}</strong><StatusChip status={d.status} /></div>
            <div className="small muted tnum" style={{ margin: "5px 0" }}>
              {d.delivered_quantity}/{d.total_quantity} delivered · run {d.completed_runs}/{d.runs} · every {d.interval_minutes} min
              {d.status === "active" && <> · next {dateStr(d.next_run_at)}</>}
            </div>
            <div className="small muted" style={{ overflowWrap: "anywhere" }}>{d.link}</div>
            <div className="skeleton" style={{ height: 8, margin: "10px 0", background: "var(--surface2)", animation: "none", overflow: "hidden" }}>
              <div style={{ height: "100%", width: `${Math.min(100, Number(d.completed_runs) / Math.max(1, Number(d.runs)) * 100)}%`, background: "var(--accent)" }} />
            </div>
            {d.status !== "completed" && d.status !== "canceled" && <div className="row">
              {d.status === "active"
                ? <button className="btn btn-sm" onClick={() => act({ action: "c.drip-status", dripId: d.id, status: "paused" }, "Drip-feed paused.")}>Pause</button>
                : <button className="btn btn-sm btn-primary" onClick={() => act({ action: "c.drip-status", dripId: d.id, status: "active" }, "Drip-feed resumed. Next run is due now.")}>Resume</button>}
              <button className="btn btn-sm btn-danger" onClick={() => void askConfirm("Cancel remaining runs? Unstarted runs are not charged.").then((ok) => { if (ok) void act({ action: "c.drip-status", dripId: d.id, status: "canceled" }, "Drip-feed canceled."); })}>Cancel remaining</button>
            </div>}
          </div>
        ))}
      <Pager page={page} setPage={setPage} total={dripOrders.length} />
    </div>
  </div>);
}

function ApiTab({ data, run, err, ok, slug }: { data: R; run: (b: R, m?: string) => Promise<R>; err: (e: unknown) => void; ok: (t: string) => void; slug: string }) {
  const [apiKey, setApiKey] = useState(""); const [apiBusy, setApiBusy] = useState(false);
  const endpoint = `https://${data.tenant.address}/api/v2`;
  return (<div className="grid grid-2" style={{ alignItems: "start" }}>
    <div className="card">
      <h2 style={{ fontSize: "1.35rem", marginBottom: 8 }}>Reseller API</h2>
      <p className="muted">Order programmatically from your own panel or website. Standard SMM API v2 format. Prices follow your display currency; the wallet itself is kept in USD.</p>
      <Field label="Endpoint"><span className="endpoint-box"><code>POST {endpoint}</code><CopyBtn text={endpoint} label="Copy endpoint" /></span></Field>
      <p className="small muted">On the main site address use <code>POST /api/v2?panel={slug}</code> instead — same key, same actions.</p>
      {apiKey && <div className="toast toast-ok key-box"><span>Copy it now — it is shown once only.</span>
        <code>{apiKey}</code><CopyBtn text={apiKey} label="Copy key" /></div>}
      <button className="btn btn-primary" disabled={apiBusy} onClick={async () => {
        if (!(await askConfirm("Generate a new API key? The old key stops working immediately."))) return;
        setApiBusy(true); try { const r = await run({ action: "c.api-key" }); setApiKey(r.apiKey); ok(r.message); } catch (e) { err(e); } finally { setApiBusy(false); }
      }}>{apiBusy ? <Processing /> : "Generate API key"}</button>
      <p className="small muted" style={{ marginTop: 12 }}>Your key is shown once only. Wallet balance: <strong>{money(data.balance)}</strong>.</p>
    </div>
    <div className="card">
      <h3 style={{ fontSize: "1.2rem", marginBottom: 10 }}>Actions</h3>
      <pre>{`key=YOUR_KEY&action=services
key=YOUR_KEY&action=balance
key=YOUR_KEY&action=add&service=ID&link=URL&quantity=1000
key=YOUR_KEY&action=add&service=ID&link=URL&quantity=10000&runs=10&interval=60
key=YOUR_KEY&action=status&order=ORDER_ID
key=YOUR_KEY&action=status&orders=ID1,ID2,... (max 100)
key=YOUR_KEY&action=refill&order=ORDER_ID (or orders=...)
key=YOUR_KEY&action=cancel&order=ORDER_ID (or orders=...)`}</pre>
      <p className="muted small">Add <code>idempotency_key</code> to <code>add</code> so retries never double-charge. Service IDs are in the Services tab.</p>
    </div>
  </div>);
}

function GuestOrder({ slug, tenant, services, paymentMethods }: { slug: string; tenant: R; services: R[]; paymentMethods: R[] }) {
  const { err, node } = useMsg();
  const manualMethods = activeMethods(paymentMethods).filter((m) => !m.gateway || ["manual", "custom"].includes(String(m.gateway)));
  const [form, setForm] = useState({ name: "", email: "", serviceId: "", link: "", quantity: "1000",
    method: manualMethods[0]?.name ?? "", txnId: "", proof: "", proofName: "" });
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<R | null>(null);
  const svc = services.find((s) => s.id === form.serviceId) ?? services[0];
  const method = manualMethods.find((m) => m.name === form.method) ?? manualMethods[0];
  const charge = svc ? (svc.kind === "custom" ? Number(svc.rate_per_1000)
    : svc.kind === "auto" ? Number(svc.rate_per_1000) * (Number(form.quantity) || 0)
    : Number(svc.rate_per_1000) * (Number(form.quantity) || 0) / 1000) : 0;
  const guestStock = svc ? stockOf(svc) : null;
  if (services.length === 0 || manualMethods.length === 0) return null;
  return (<form className="card" onSubmit={async (e) => {
    e.preventDefault(); if (!svc) return; setBusy(true);
    try {
      const { txnId, proof, ...rest } = form; delete (rest as R).proofName;
      const r = await api("/api/guest-order", { slug, ...rest, serviceId: svc.id,
        quantity: Number(form.quantity), method: method?.name ?? form.method,
        ...(methodFlag(method, "require_txn_id") ? { txnId: txnId.trim() } : {}),
        ...(methodFlag(method, "require_proof") ? { proof } : {}) });
      setResult(r);
    } catch (ex) { err(ex); } finally { setBusy(false); }
  }}>
    <h2 style={{ fontSize: "1.5rem", marginBottom: 6 }}>Fast order — no registration first</h2>
    <p className="muted">Pick a service, pay with {manualMethods.map((m) => m.name).join(" / ")}, then submit this form.
      We create your account automatically; after payment approval you confirm the order from your dashboard.
      Minimum deposit {money(tenant.min_deposit)} still applies to the panel wallet.</p>
    {node}
    {result ? <div className="toast toast-ok">
      <strong>Account created.</strong> {result.message}
      <div style={{ marginTop: 8 }}>Temporary password: <code>{result.tempPassword}</code> <CopyBtn text={result.tempPassword} /></div>
      <div className="small muted" style={{ marginTop: 6 }}>Charge {money(result.charge)}. Keep this password safe and change it in Settings after login.</div>
      <button type="button" className="btn btn-primary" style={{ marginTop: 12 }} onClick={() => location.reload()}>Open my dashboard</button>
    </div> : <>
      <div className="grid grid-2">
        <Field label="Your name"><input className="input" name="name" autoComplete="name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        <Field label="Email"><input className="input" type="email" name="email" autoComplete="email" spellCheck={false} required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com…" /></Field>
        <Field label="Service"><select className="input" name="service" value={svc?.id ?? ""} onChange={(e) => setForm({ ...form, serviceId: e.target.value })}>
          {services.map((s) => <option key={s.id} value={s.id}>{s.category} — {s.name} ({money(s.rate_per_1000)}/{s.kind === "custom" ? "flat" : s.kind === "auto" ? "item" : "1000"}){stockOf(s) !== null ? (stockOf(s)! > 0 ? ` · ${stockOf(s)} in stock` : " · out of stock") : ""}</option>)}
        </select></Field>
        {svc?.kind !== "auto" && <Field label="Link / username"><input className="input" name="link" required value={form.link} onChange={(e) => setForm({ ...form, link: e.target.value })} placeholder="https://instagram.com/yourpage…" /></Field>}
        {svc?.kind !== "custom" && <Field label={svc?.kind === "auto" ? "Quantity (items)" : "Quantity"}><input className="input" name="quantity" inputMode="numeric" required value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value.replace(/[^0-9]/g, "") })} /></Field>}
        {svc?.kind === "auto" && <p className="small muted" style={{ alignSelf: "end" }}>
          Instant delivery after payment approval.{guestStock !== null ? (guestStock > 0 ? ` ${guestStock.toLocaleString()} in stock.` : " Out of stock.") : ""}</p>}
        <Field label="Payment method"><select className="input" name="method" value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })}>
          {manualMethods.map((m) => <option key={m.id} value={m.name}>{m.name}</option>)}</select></Field>
      </div>
      <div className="toast"><strong>Pay {money(charge)} here first{method ? ` — ${method.name}` : ""}:</strong>
        <div className="small" style={{ whiteSpace: "pre-wrap" }}>{method?.details || "Ask the panel owner for payment details."}</div>
        {method?.instructions && <div className="small muted" style={{ marginTop: 6 }}>{method.instructions}</div>}
      </div>
      {methodFlag(method, "require_txn_id") && (
        <Field label="Transaction ID"><input className="input" name="txnId" required spellCheck={false} value={form.txnId} onChange={(e) => setForm({ ...form, txnId: e.target.value })} placeholder="Transaction ID from your payment app…" /></Field>)}
      {methodFlag(method, "require_proof") && (
        <Field label="Payment proof (screenshot / receipt)">
          <span style={{ display: "grid", gap: 8 }}>
            <input className="input" type="file" name="proof" accept="image/*,.pdf" required={!form.proof}
              onChange={async (e) => {
                const file = e.target.files?.[0]; if (!file) return;
                if (file.size > 2 * 1024 * 1024) { err(new Error("Proof file must be under 2 MB.")); return; }
                const dataUrl = await new Promise<string>((resolve, reject) => {
                  const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = reject; r.readAsDataURL(file);
                }).catch(() => "");
                if (dataUrl) setForm((f) => ({ ...f, proof: dataUrl, proofName: file.name }));
              }} />
            {form.proofName && <span className="small muted">Selected: {form.proofName}</span>}
          </span>
        </Field>)}
      <BusyBtn busy={busy} busyLabel="Processing Request">Submit fast order · {money(charge)}</BusyBtn>
    </>}
  </form>);
}

function Affiliate({ data, slug, run, err, ok }: { data: R; slug: string;
  run: (b: R, m?: string) => Promise<R>; err: (e: unknown) => void; ok: (t: string) => void }) {
  const cfg = svcSettings(data.tenant);
  const stats = data.referralStats ?? {};
  const link = typeof location !== "undefined"
    ? `${location.origin}/panel/${slug}?ref=${data.user.referral_code}` : data.user.referral_code;
  const [form, setForm] = useState({ amount: "", payoutSystem: cfg.affiliatePayoutSystems[0] ?? "Panel balance", details: "" });
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(0);
  const withdrawals: R[] = data.affiliateWithdrawals ?? [];
  const promo = cfg.affiliatePromoMaterials.length ? cfg.affiliatePromoMaterials : [
    { title: "Short post", body: `Grow your social accounts fast and cheap. Join here: {link}` },
    { title: "WhatsApp / Telegram message", body: `Assalam o alaikum! Main ${data.tenant.name} use karta hoon followers, likes aur views ke liye — prices bohat kam hain aur orders fast start hote hain. Mere link se join karo: {link}` },
    { title: "Story / status text", body: `Cheap SMM services, instant start. Register free: {link}` },
  ];
  return (<div style={{ display: "grid", gap: 16 }}>
    <div className="grid grid-4">
      {[[ "Referrals", stats.referrals ?? data.referrals ?? 0],
        ["Total earnings", money(stats.earnings ?? 0)],
        ["Affiliate balance", money(data.user.affiliate_balance ?? 0)],
        ["Bonus rate", `${Number(data.tenant.referral_bonus_pct ?? 0)}% of deposits`]].map(([k, v]) => (
        <div key={String(k)} className="card"><div className="small muted">{k}</div><div className="stat-num">{String(v)}</div></div>
      ))}
    </div>
    <div className="card">
      <h2 style={{ fontSize: "1.35rem", marginBottom: 8 }}>Affiliate / referral</h2>
      <p className="muted">Share your link. Friends register with it on {data.tenant.name}.
        {Number(data.tenant.referral_bonus_pct ?? 0) > 0
          ? ` You earn ${Number(data.tenant.referral_bonus_pct)}% of every approved deposit they make, added to your affiliate balance exactly once.`
          : " The panel owner has not enabled a deposit bonus yet; referrals are still tracked here."}</p>
      <CopyField label="Your referral link" value={link} />
      <CopyField label="Referral code" value={String(data.user.referral_code ?? "")} />
    </div>
    {cfg.affiliateWithdrawEnabled && (
      <form className="card" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true);
        try {
          const r = await run({ action: "c.affiliate-withdraw", amount: Number(form.amount),
            payoutSystem: form.payoutSystem, details: form.details });
          ok(r.message || "Withdrawal request sent.");
          setForm({ ...form, amount: "", details: "" });
        } catch (ex) { err(ex); } finally { setBusy(false); }
      }} style={{ display: "grid", gap: 12 }}>
        <div><h3 style={{ fontSize: "1.2rem", margin: 0 }}>Withdraw affiliate balance</h3>
          <p className="small muted" style={{ margin: "4px 0 0" }}>
            Available {money(data.user.affiliate_balance ?? 0)} · minimum {money(cfg.affiliateMinWithdrawal)}.
            Admin approves each request; Panel balance credits your wallet on approval.</p></div>
        <div className="grid grid-2">
          <Field label="Amount ($)"><input className="input" name="amount" inputMode="decimal" required
            value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Field>
          <Field label="Payout system"><select className="input" name="payoutSystem" value={form.payoutSystem}
            onChange={(e) => setForm({ ...form, payoutSystem: e.target.value })}>
            {cfg.affiliatePayoutSystems.map((sys) => <option key={sys}>{sys}</option>)}
          </select></Field>
        </div>
        {form.payoutSystem !== "Panel balance" && (
          <Field label="Payout details" hint="Account number / wallet address the admin should pay to.">
            <input className="input" name="details" required value={form.details}
              onChange={(e) => setForm({ ...form, details: e.target.value })} placeholder="Account / wallet details…" /></Field>
        )}
        <BusyBtn busy={busy} busyLabel="Processing Request" className="btn btn-primary">Request withdrawal</BusyBtn>
      </form>
    )}
    {withdrawals.length > 0 && (
      <div className="card"><h3 style={{ fontSize: "1.2rem", marginBottom: 8 }}>Withdrawal history</h3>
        {withdrawals.slice(page * 10, page * 10 + 10).map((w: R) => (
          <div key={w.id} className="spread" style={{ borderBottom: "1px solid var(--line)", padding: "10px 0" }}>
            <span><strong>{money(w.amount)}</strong> <span className="small muted">via {w.payout_system} · {dateStr(w.created_at)}</span></span>
            <StatusChip status={w.status} />
          </div>))}
        <Pager page={page} setPage={setPage} total={withdrawals.length} />
      </div>
    )}
    <div className="card" style={{ display: "grid", gap: 12 }}>
      <h3 style={{ fontSize: "1.2rem", margin: 0 }}>Promo materials</h3>
      <p className="small muted" style={{ margin: 0 }}>Copy a ready text — your referral link is already inside.</p>
      {promo.map((m, i) => (
        <div key={i} style={{ border: "1px solid var(--line)", borderRadius: 12, padding: 14 }}>
          <div className="spread"><strong>{m.title || `Template ${i + 1}`}</strong>
            <CopyBtn text={m.body.replaceAll("{link}", link)} /></div>
          <p className="small muted" style={{ margin: "8px 0 0", whiteSpace: "pre-wrap" }}>
            {m.body.replaceAll("{link}", link)}</p>
        </div>
      ))}
    </div>
  </div>);
}
