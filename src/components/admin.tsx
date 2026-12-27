"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Paperclip, LayoutDashboard, Users, Plug, Layers, ListOrdered, Wallet, TicketPercent, LifeBuoy, Settings2, ExternalLink, Palette, Blocks, Megaphone, Globe, Repeat, Code2, BarChart3, Trophy, UserCog, Languages, BellRing, FileText, Store, MessageSquare, Newspaper, SlidersHorizontal, Plus, Images, Upload, ChevronRight, Ban, LogIn, KeyRound, BadgePercent, Zap, CircleDollarSign, Camera, Music2, Play, ThumbsUp, Heart, Star, Eye, MessageCircle, Inbox, Trash2, Lock, Crown, Gift, Flame, Percent, Check } from "lucide-react";
import { Shell, action, useLoad, useMsg, Field, Loading, Empty, StatusChip, money, shortId, dateStr, ThemePreview, ThemeCarousel, CopyBtn, BusyBtn, Processing, downloadCsv, ImpersonationBanner, Pager, ImageUpload, SocialBadge, PaymentLogo, PAYMENT_LOGO_PRESETS, Modal, Collapsible, PageHead, askConfirm, notify, SubHead, SettingRow, SwitchRow, DisplayCurrencyProvider, useDisplayCurrency, FundsSheet, MoneyInput, SearchField, CopyField, ActionMenu, type R } from "./ui";
import { formatDisplayMoney } from "@/lib/money";
/** Provider balances are in the provider's own currency — never convert them. */
const providerMoney = (balance: unknown, currency: unknown) =>
  formatDisplayMoney(balance as number, String(currency || "USD"), 1);
import { CURRENCY_OPTIONS, LANGUAGES, TIMEZONES, LANDING_LAYOUTS, themeBySlug } from "@/lib/themes";

export function Admin({ slug }: { slug: string }) {
  const { data, error, reload } = useLoad(`/api/admin/${slug}`);
  const { ok, err, node } = useMsg();
  const [fundsSheet, setFundsSheet] = useState(false);
  const [tab, setTabRaw] = useState(() => {
    try {
      const t = new URLSearchParams(location.search).get("tab") || "dashboard";
      return ({ users: "customers", support: "tickets", general: "settings", design: "appearance",
        "payment-methods": "payments", language: "language", pages: "extra-pages",
        "notify-users": "announce", "promo-codes": "coupons", ads: "popups", profile: "wallet",
        blog: "seo-blog", "meta-seo-blog": "seo-blog" } as Record<string, string>)[t] || t;
    } catch { return "dashboard"; }
  });
  const setTab = (t: string) => {
    setTabRaw(t);
    try { const u = new URL(location.href); u.searchParams.set("tab", t); history.replaceState(null, "", u); } catch { /* ignore */ }
  };
  if (error) return <main className="wrap section"><div className="toast toast-err">{error}</div>
    <p className="row"><Link className="btn" href="/login">Log in as panel owner</Link><Link className="btn" href={`/panel/${slug}`}>View panel</Link></p></main>;
  if (!data) return <main className="wrap section"><Loading /></main>;
  const tenant = data.tenant;
  const run = async (body: R, message?: string) => {
    const r = await action({ slug, ...body });
    if (message) ok(message);
    await reload();
    // Add/Edit popups listen for this and close themselves after a create/save.
    try { window.dispatchEvent(new CustomEvent("pf:action-ok")); } catch { /* ignore */ }
    return r;
  };
  const pendingTx = (data.payments ?? []).filter((x: R) => x.status === "pending").length;
  const openTickets = Number(data.stats?.open_tickets ?? 0);
  const nav = [
    { key: "dashboard", label: "Dashboard", icon: <LayoutDashboard size={20} aria-hidden />, group: "Overview", bottom: true },
    { key: "statistics", label: "Statistics", icon: <BarChart3 size={20} aria-hidden /> },
    { key: "orders", label: "Orders", icon: <ListOrdered size={20} aria-hidden />, group: "Sales", bottom: true },
    { key: "customers", label: "Users", icon: <Users key="Users" size={20} aria-hidden />, bottom: true },
    { key: "drip", label: "Drip-feed", icon: <Repeat size={20} aria-hidden /> },
    { key: "services", label: "Services", icon: <Layers size={20} aria-hidden />, group: "Catalogue" },
    { key: "services-settings", label: "Service options", icon: <SlidersHorizontal size={20} aria-hidden /> },
    { key: "providers", label: "Providers", icon: <Plug key="Plug" size={20} aria-hidden /> },
    { key: "top-providers", label: "Top Providers", icon: <Trophy size={20} aria-hidden /> },
    { key: "transactions", label: "Transactions", icon: <ListOrdered size={20} aria-hidden />, group: "Money", badge: pendingTx },
    { key: "payments", label: "Payment methods", icon: <Wallet key="Wallet" size={20} aria-hidden /> },
    { key: "coupons", label: "Promo codes", icon: <TicketPercent key="TicketPercent" size={20} aria-hidden /> },
    { key: "wallet", label: "Profile / Wallet", icon: <Wallet key="Wallet" size={20} aria-hidden /> },
    { key: "plans", label: "Plans", icon: <Crown key="Crown" size={20} aria-hidden />, group: "Money" },
    { key: "tickets", label: "Support", icon: <LifeBuoy key="LifeBuoy" size={20} aria-hidden />, group: "Support", badge: openTickets, bottom: true },
    { key: "announce", label: "Send announcement", icon: <Megaphone key="Megaphone" size={20} aria-hidden /> },
    { key: "popups", label: "Ads / Pop-ups", icon: <Megaphone key="Megaphone" size={20} aria-hidden /> },
    { key: "control", label: "Control Panel", icon: <SlidersHorizontal size={20} aria-hidden />, group: "Settings", bottom: true },
    { key: "settings", label: "General settings", icon: <Settings2 key="Settings2" size={20} aria-hidden /> },
    { key: "appearance", label: "Design", icon: <Palette key="Palette" size={20} aria-hidden /> },
    { key: "library", label: "Library", icon: <Images key="Images" size={20} aria-hidden /> },
    { key: "integrations", label: "Integrations", icon: <Blocks key="Blocks" size={20} aria-hidden /> },
    { key: "notifications", label: "Notification settings", icon: <BellRing key="BellRing" size={20} aria-hidden /> },
    { key: "support-faq", label: "Support & FAQ", icon: <MessageSquare size={20} aria-hidden /> },
    { key: "extra-pages", label: "Extra pages", icon: <FileText key="FileText" size={20} aria-hidden /> },
    { key: "seo-blog", label: "Meta SEO Blog", icon: <Newspaper key="Newspaper" size={20} aria-hidden /> },
    { key: "managers", label: "Managers", icon: <UserCog key="UserCog" size={20} aria-hidden /> },
    { key: "language", label: "Languages", icon: <Languages key="Languages" size={20} aria-hidden /> },
    { key: "domain", label: "Domain", icon: <Globe key="Globe" size={20} aria-hidden /> },
    { key: "api", label: "API", icon: <Code2 key="Code2" size={20} aria-hidden /> },
  ];  return (
    <DisplayCurrencyProvider currency={tenant.currency || "USD"}>
      <Shell title={`${tenant.name} admin`} tenant={tenant}
        subtitle={tenant.address}
        balance={money(tenant.platform_balance)} onBalancePlus={() => setFundsSheet(true)}
        nav={nav} tab={tab} setTab={setTab}
        subHeader={["control","settings","appearance","integrations","notifications","language","domain","managers","support-faq","services-settings"].includes(tab) ? <AdminSearch go={setTab} /> : undefined}
        headerRight={<Link className="btn btn-sm hdr-btn" href={`/panel/${slug}`} aria-label="View live panel"><ExternalLink size={15} aria-hidden /><span className="hdr-label">View panel</span></Link>}>
        <ImpersonationBanner info={data.impersonation} />
        {node}
        {tab === "control" && <ControlPanel data={data} go={setTab} onPlus={() => setFundsSheet(true)} />}
        {CONTROL_TITLES[tab] && <SubHead title={CONTROL_TITLES[tab]} onBack={() => setTab("control")} />}
        {tab === "dashboard" && <Dashboard data={data} go={setTab} />}
        {tab === "orders" && <Orders data={data} run={run} err={err} />}
        {tab === "customers" && <Customers data={data} run={run} err={err} onPlus={() => setFundsSheet(true)} />}
        {tab === "payments" && <PaymentMethods data={data} run={run} err={err} />}
        {tab === "transactions" && <Transactions data={data} run={run} err={err} />}
        {tab === "providers" && <Providers data={data} run={run} err={err} ok={ok} />}
        {tab === "services" && <Services data={data} run={run} err={err} />}
        {tab === "coupons" && <Coupons data={data} run={run} err={err} />}
        {tab === "tickets" && <Tickets data={data} run={run} err={err} slug={slug} reload={reload} />}
        {tab === "drip" && <DripAdmin data={data} run={run} err={err} />}
        {tab === "announce" && <Announcements data={data} run={run} err={err} ok={ok} />}
        {tab === "appearance" && <Appearance data={data} run={run} err={err} slug={slug} go={setTab} />}
        {tab === "library" && <Library data={data} run={run} err={err} slug={slug} />}
        {tab === "integrations" && <Integrations data={data} run={run} err={err} />}
        {tab === "domain" && <Domain data={data} run={run} err={err} ok={ok} />}
        {tab === "statistics" && <Statistics data={data} />}
        {tab === "top-providers" && <TopProviders data={data} go={setTab} />}
        {tab === "managers" && <Managers data={data} run={run} err={err} />}
        {tab === "language" && <LanguageSettings data={data} run={run} err={err} />}
        {tab === "support-faq" && <SupportFaq data={data} run={run} err={err} go={setTab} />}
        {tab === "notifications" && <NotificationSettings data={data} run={run} err={err} />}
        {tab === "popups" && <Popups data={data} run={run} err={err} />}
        {(tab === "extra-pages" || tab === "pages") && <PagesAdmin data={data} run={run} err={err} slug={slug} mode="pages" go={setTab} />}
        {tab === "seo-blog" && <PagesAdmin data={data} run={run} err={err} slug={slug} mode="blog" go={setTab} />}
        {tab === "services-settings" && <ServicesSettings data={data} run={run} err={err} />}
        {tab === "wallet" && <WalletPlans data={data} run={run} err={err} slug={slug} go={setTab} />}
        {tab === "plans" && <PlansPage data={data} run={run} err={err} go={setTab} />}
        {tab === "api" && <ApiDocs data={data} slug={slug} run={run} err={err} ok={ok} />}
        {tab === "settings" && <Settings data={data} run={run} err={err} ok={ok} go={setTab} />}
        <FundsSheet open={fundsSheet} onClose={() => setFundsSheet(false)}
          balance={money(tenant.platform_balance)}
          addLabel="Add funds" addSub="Top up your platform wallet (owner approval credits it)"
          redeemSub="Create & manage promo codes your customers redeem"
          onAddFunds={() => setTab("wallet")} onRedeemNav={() => setTab("coupons")} />
      </Shell>
    </DisplayCurrencyProvider>
  );
}
type Run = (b: R, m?: string) => Promise<R>;

/** Tenant JSON columns may arrive as a JSON string or already-parsed value. */
function parseJsonish<T>(v: unknown, fallback: T): T {
  if (v == null || v === "") return fallback;
  if (typeof v === "string") { try { return JSON.parse(v) as T; } catch { return fallback; } }
  return v as T;
}
const slugify = (v: string) => v.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

/** Premium is lifetime — no expiry, no renewal. */
function isPremiumTenant(t: R): boolean {
  return t?.is_premium === true || t?.is_premium === 1 || t?.is_premium === "true"
    || t?.premium_lifetime === true || t?.premium_lifetime === "true";
}
const PREMIUM_PRICE = 0.99;
function PremiumUpgradeBtn({ data, run, err, label }: { data: R; run: Run; err: (e: unknown) => void; label?: string }) {
  const [busy, setBusy] = useState(false);
  const balance = Number(data.tenant.platform_balance ?? 0);
  const premium = isPremiumTenant(data.tenant);
  if (premium) return (<span className="chip chip-ok" style={{ padding: "8px 14px", fontWeight: 800 }}>
    <Crown size={15} aria-hidden /> Premium Lifetime active — never expires</span>);
  return (<span style={{ display: "grid", gap: 6, justifyItems: "start" }}>
    <BusyBtn busy={busy} busyLabel="Processing Request" onClick={async () => {
      if (!(await askConfirm(`Buy Premium Lifetime for a one-time $0.99? It never expires and never renews. It is charged from your platform wallet (balance ${money(balance)}).`))) return;
      setBusy(true);
      try { await run({ action: "a.premium-buy" }, "Premium Lifetime is active forever."); }
      catch (ex) { err(ex); } finally { setBusy(false); }
    }}><Crown size={16} aria-hidden /> {label ?? (premium ? "Premium Lifetime active" : "Upgrade to Premium — $0.99 lifetime")}</BusyBtn>
    {balance < PREMIUM_PRICE && <span className="small" style={{ color: "var(--red)", fontWeight: 700 }}>
      Platform wallet balance {money(balance)} is below $0.99 — top up in Profile / Wallet first.</span>}
  </span>);
}
/** Premium-gated branding/security block: disabled + lock + Upgrade when free. */
function PremiumLock({ data, run, err, title, children }: {
  data: R; run: Run; err: (e: unknown) => void; title: string; children: React.ReactNode;
}) {
  if (isPremiumTenant(data.tenant)) return <>{children}</>;
  return (<div style={{ display: "grid", gap: 12 }}>
    <div className="toast" style={{ margin: 0, display: "grid", gap: 8 }}>
      <strong className="row" style={{ gap: 8 }}><Lock size={16} aria-hidden /> {title} is a Premium feature</strong>
      <span className="small muted">Upgrade to use this — one-time $0.99 lifetime from your platform wallet, never renews.</span>
      <PremiumUpgradeBtn data={data} run={run} err={err} />
    </div>
    <fieldset disabled aria-disabled style={{ border: 0, margin: 0, padding: 0, opacity: 0.55 }}>{children}</fieldset>
  </div>);
}
const FREE_FEATURES = ["5 panels per email", "Up to 1,000 services per panel", "Custom domain included",
  "Your own logo, favicon & share image", "All payment gateways + manual methods",
  "Fast support + live chat", "“Built on SmmBuild” watermark"];
const PREMIUM_FEATURES = ["Unlimited panels", "Unlimited services", "Custom domain included",
  "Your own logo, favicon & share image", "No watermark — “Built on SmmBuild” removed",
  "IP / country blacklist", "Priority support + live chat"];
function PlanComparison({ data, run, err }: { data: R; run: Run; err: (e: unknown) => void }) {
  const premium = isPremiumTenant(data.tenant);
  const card = (name: string, price: string, features: string[], current: boolean) => (
    <article className="card" style={current ? { outline: "2px solid var(--accent)" } : undefined}>
      <div className="spread"><h3 style={{ fontSize: "1.2rem" }}>{name}</h3>
        {current && <span className="chip chip-ok">Current plan</span>}</div>
      <p className="stat-num" style={{ margin: "8px 0" }}>{price}</p>
      <div style={{ display: "grid", gap: 8, marginTop: 6 }}>
        {features.map((f) => <span key={f} className="tick small"><Check size={16} aria-hidden />{f}</span>)}
      </div>
    </article>);
  return (<section style={{ display: "grid", gap: 12 }}>
    <div className="spread"><h3 style={{ fontSize: "1.2rem" }}>Free vs Premium</h3>
      <span className="chip">{premium
        ? "Premium Lifetime" : "Free plan"}</span></div>
    <div className="grid grid-2">
      {card("Free", "$0", FREE_FEATURES, !premium)}
      {card("Premium", "$0.99 lifetime", PREMIUM_FEATURES, premium)}
    </div>
    <PremiumUpgradeBtn data={data} run={run} err={err} label={premium ? undefined : "Buy Premium Lifetime — $0.99 one-time"} />
    <p className="small muted" style={{ margin: 0 }}>Charged from your platform wallet. The wallet only pays for Premium and announcements — there is no commission on orders.</p>
  </section>);
}


/** Watermark is the only branding item behind Premium — logo/favicon/OG are free.
    No buy button here; buying lives on the separate Plans page. */
function WatermarkRow({ data, go }: { data: R; go: (t: string) => void }) {
  const premium = isPremiumTenant(data.tenant);
  return (<div className="spread" style={{ gap: 12, flexWrap: "wrap", padding: "12px 14px", borderRadius: 14,
      border: "1px solid #f59e0b", background: "linear-gradient(135deg, rgba(245,158,11,.14), rgba(234,179,8,.06))" }}>
    <div style={{ display: "grid", gap: 4 }}>
      <strong className="row" style={{ gap: 8 }}>Watermark
        <span className="chip" style={{ background: "linear-gradient(135deg,#f59e0b,#eab308)", color: "#422006",
          border: "none", fontWeight: 800 }}><Crown size={13} aria-hidden /> Premium</span></strong>
      <span className="small muted">{premium
        ? "Premium is active — the “Built on SmmBuild” watermark is removed from your panel."
        : "Free panels show a “Built on SmmBuild” watermark. Removing the watermark is a Premium feature — your own logo, favicon and share image stay free. See the separate Plans page for Premium."}</span>
    </div>
    <button type="button" className="btn btn-sm" onClick={() => go("plans")}>See Plans page</button>
  </div>);
}
function PlansPage({ data, run, err, go }: { data: R; run: Run; err: (e: unknown) => void; go: (t: string) => void }) {
  return (<div style={{ display: "grid", gap: 16 }}>
    <PageHead title="Plans" desc="Free: 5 panels per email, custom domain, up to 1,000 services. Premium ($0.99 lifetime): unlimited panels and services, no watermark, IP / country blacklist, priority support. Your logo and favicon are free on every plan." />
    <div className="card"><PlanComparison data={data} run={run} err={err} /></div>
    <div className="card spread" style={{ flexWrap: "wrap", gap: 12 }}>
      <div><div className="small muted">Platform wallet balance</div>
        <div className="stat-num">{money(data.tenant.platform_balance)}</div>
        <div className="small muted">Premium is charged from this wallet.</div></div>
      <button type="button" className="btn btn-primary" onClick={() => go("wallet")}>Top up wallet</button>
    </div>
  </div>);
}

/** Control Panel destinations -> sub-page title (back arrow returns to the list). */
const CONTROL_TITLES: Record<string, string> = {
  providers: "Providers", payments: "Payment methods",
  appearance: "Design", library: "Library", managers: "Managers", language: "Languages",
  "support-faq": "Support and FAQ", integrations: "Integrations",
  notifications: "Notifications", announce: "Notify users", coupons: "Promo codes", plans: "Plans",
  "extra-pages": "Extra pages", "seo-blog": "Meta / SEO / Blog", api: "API",
};
const TILE = ["#2563eb", "#0891b2", "#db2777", "#ea580c", "#16a34a", "#7c3aed", "#ca8a04", "#dc2626", "#0d9488", "#4f46e5", "#c026d3", "#65a30d", "#0284c7", "#9333ea"];
function ControlPanel({ data, go, onPlus }: { data: R; go: (t: string) => void; onPlus: () => void }) {
  const rows: [string, string, string, React.ReactNode][] = [
    ["settings", "General settings", "Panel, currency, services, discount, affiliate", <Settings2 key="Settings2" size={20} aria-hidden />],
    ["providers", "Providers", `${(data.providers ?? []).length} connected`, <Plug key="Plug" size={20} aria-hidden />],
    ["payments", "Payment methods", `${(data.paymentMethods ?? []).length} methods`, <Wallet key="Wallet" size={20} aria-hidden />],
    ["appearance", "Design", "Logo, favicon, theme and colours", <Palette key="Palette" size={20} aria-hidden />],
    ["library", "Library", `${(data.media ?? []).length} uploaded images`, <Images key="Images" size={20} aria-hidden />],
    ["managers", "Managers", "Team access and permissions", <UserCog key="UserCog" size={20} aria-hidden />],
    ["language", "Languages", "Panel language and currency", <Languages key="Languages" size={20} aria-hidden />],
    ["support-faq", "Support and FAQ", "Help centre answers", <LifeBuoy key="LifeBuoy" size={20} aria-hidden />],
    ["integrations", "Integrations", "Analytics, chat, email, webhooks", <Blocks key="Blocks" size={20} aria-hidden />],
    ["notifications", "Notifications", "When you and customers get alerts", <BellRing key="BellRing" size={20} aria-hidden />],
    ["announce", "Notify users", "Send an announcement to customers", <Megaphone key="Megaphone" size={20} aria-hidden />],
    ["coupons", "Promo codes", `${(data.coupons ?? []).length} codes`, <TicketPercent key="TicketPercent" size={20} aria-hidden />],
    ["extra-pages", "Extra pages", "Terms, privacy and custom pages", <FileText key="FileText" size={20} aria-hidden />],
    ["seo-blog", "Meta / SEO / Blog", "Search listing and blog posts", <Newspaper key="Newspaper" size={20} aria-hidden />],
    ["plans", "Plans", isPremiumTenant(data.tenant) ? "Premium active — compare plans" : "Free plan — see Premium & watermark removal", <Crown key="Crown" size={20} aria-hidden />],
    ["api", "API", "Reseller API and admin key", <Code2 key="Code2" size={20} aria-hidden />],
  ];
  return (<div>
    <div className="soc-head-pills">
      <span className="soc-head-pill plain">{data.tenant.name}</span>
      <span className="soc-head-pill">{money(data.tenant.platform_balance)}
        <button type="button" className="soc-plus" aria-label="Redeem code or add funds" onClick={onPlus}><Plus size={16} aria-hidden /></button>
      </span>
    </div>
    <div className="soc-list">
      {rows.map(([key, title, sub, icon], i) => (
        <SettingRow key={key} icon={icon} color={TILE[i % TILE.length]} title={title} sub={sub} onClick={() => go(key)} />
      ))}
    </div>
  </div>);
}

/** Normalised tenant.service_settings (backend contract + legacy aliases).
    Always merge saves over `raw` so unknown/newer keys are never dropped. */
function readSvcSettings(tenant: R) {
  const raw = parseJsonish<R>(tenant?.service_settings, {});
  const bool = (dflt: boolean, ...keys: string[]) => {
    for (const k of keys) if (raw[k] !== undefined) return raw[k] === true || raw[k] === "true" || raw[k] === 1;
    return dflt;
  };
  const rawPackages = parseJsonish<unknown[]>(raw.packageQuantities ?? raw.packages ?? raw.package_quantities, []);
  const defaults = [100, 500, 1000, 2500, 5000];
  const packageQuantities = [0, 1, 2, 3, 4].map((i) => Math.max(1, Math.round(Number(rawPackages[i]) || defaults[i])));
  const tiersRaw = parseJsonish<R[]>(raw.discountTiers ?? raw.discount_tiers, []);
  const currenciesRaw = parseJsonish<string[]>(raw.displayCurrencies ?? raw.display_currencies, []);
  const displayCurrencies = [...new Set(["USD", ...(Array.isArray(currenciesRaw) ? currenciesRaw.map(String) : [])])];
  const cfg = {
    cancelFailedAuto: bool(false, "cancelFailedAuto", "cancel_failed_auto"),
    dripFeedEnabled: bool(true, "dripFeedEnabled", "drip_feed_enabled", "dripFeed"),
    avgTimeEnabled: bool(true, "avgTimeEnabled", "showAvgCompletion", "show_avg_completion", "avgCompletion"),
    showApiPage: bool(true, "showApiPage", "show_api_page", "apiEnabled"),
    multipleOrderPage: bool(true, "multipleOrderPage", "multiple_order_page", "multipleOrderEnabled", "massOrderEnabled"),
    formPackagesAuto: bool(true, "formPackagesAuto", "form_packages_auto", "packagesEnabled"),
    packageQuantities,
    defaultQuantity: Math.max(1, Math.round(Number(raw.defaultQuantity ?? raw.defaultPackageQuantity
      ?? packageQuantities[Math.min(5, Math.max(1, Number(raw.defaultPackage) || 1)) - 1]) || 100)),
    fastOrderEnabled: bool(false, "fastOrderEnabled", "fast_order_enabled"),
    discountEnabled: bool(false, "discountEnabled", "discount_enabled"),
    discountTiers: (Array.isArray(tiersRaw) ? tiersRaw : []).map((t) => ({
      spent: String(t?.spent ?? ""), pct: String(t?.pct ?? ""),
    })),
    affiliateEnabled: bool(true, "affiliateEnabled", "affiliate_enabled"),
    affiliateWithdrawEnabled: bool(true, "affiliateWithdrawEnabled", "affiliate_withdraw_enabled"),
    affiliateMinWithdrawal: String(Math.max(0, Number(raw.affiliateMinWithdrawal ?? raw.affiliate_min_withdrawal ?? 5) || 0)),
    affiliatePayoutSystems: (Array.isArray(raw.affiliatePayoutSystems) ? raw.affiliatePayoutSystems.map(String)
      : ["Panel balance", "Bank transfer", "PayPal", "Crypto (USDT)"]),
    affiliatePromoMaterials: (Array.isArray(raw.affiliatePromoMaterials) ? raw.affiliatePromoMaterials : [])
      .map((m: R) => ({ title: String(m?.title ?? ""), body: String(m?.body ?? "") })),
    top10Enabled: bool(false, "top10Enabled", "top10_enabled", "topTenEnabled"),
    top10Sort: ["payments", "spent", "orders"].includes(String(raw.top10Sort)) ? String(raw.top10Sort) : "payments",
    top10PrizesEnabled: bool(false, "top10PrizesEnabled", "top10_prizes_enabled"),
    top10Prizes: [0, 1, 2, 3, 4].map((i) => String(
      Math.max(0, Number((Array.isArray(raw.top10Prizes) ? raw.top10Prizes : [])[i]) || 0))),
    displayCurrencies,
    darkLogoUrl: String(raw.darkLogoUrl ?? raw.dark_logo_url ?? ""),
    priceDisplay: ["per100", "per10000"].includes(String(raw.priceDisplay ?? raw.price_display))
      ? String(raw.priceDisplay ?? raw.price_display) : "per1000",
    showPopularMark: bool(true, "showPopularMark", "show_popular_mark", "popularMark", "showPopularBadge"),
  };
  return { raw, cfg };
}
type SvcCfg = ReturnType<typeof readSvcSettings>["cfg"];
/** Full service-settings payload: contract fields + legacy mirrors, merged over raw. */
function svcPayload(raw: R, cfg: SvcCfg): R {
  const tiers = cfg.discountTiers
    .map((t) => ({ spent: Math.max(0, Number(t.spent) || 0), pct: Math.min(90, Math.max(0, Number(t.pct) || 0)) }))
    .filter((t) => t.spent > 0 && t.pct > 0)
    .sort((a, b) => a.spent - b.spent);
  const quantities = cfg.packageQuantities.map((q) => Math.max(1, Math.round(Number(q) || 0)));
  const defaultQuantity = quantities.includes(cfg.defaultQuantity) ? cfg.defaultQuantity : quantities[0];
  return {
    ...raw,
    cancelFailedAuto: cfg.cancelFailedAuto,
    dripFeedEnabled: cfg.dripFeedEnabled,
    avgTimeEnabled: cfg.avgTimeEnabled, showAvgCompletion: cfg.avgTimeEnabled,
    showApiPage: cfg.showApiPage,
    multipleOrderPage: cfg.multipleOrderPage, multipleOrderEnabled: cfg.multipleOrderPage,
    formPackagesAuto: cfg.formPackagesAuto, packagesEnabled: cfg.formPackagesAuto,
    packageQuantities: quantities, packages: quantities,
    defaultQuantity, defaultPackageQuantity: defaultQuantity,
    defaultPackage: quantities.indexOf(defaultQuantity) + 1,
    fastOrderEnabled: cfg.fastOrderEnabled,
    discountEnabled: cfg.discountEnabled, discountTiers: tiers,
    affiliateEnabled: cfg.affiliateEnabled,
    affiliateWithdrawEnabled: cfg.affiliateWithdrawEnabled,
    affiliateMinWithdrawal: Math.max(0, Number(cfg.affiliateMinWithdrawal) || 0),
    affiliatePayoutSystems: cfg.affiliatePayoutSystems,
    affiliatePromoMaterials: cfg.affiliatePromoMaterials
      .filter((m) => m.title.trim() || m.body.trim()),
    top10Enabled: cfg.top10Enabled, top10Sort: cfg.top10Sort,
    top10PrizesEnabled: cfg.top10PrizesEnabled,
    top10Prizes: cfg.top10Prizes.map((x) => Math.max(0, Number(x) || 0)),
    displayCurrencies: [...new Set(["USD", ...cfg.displayCurrencies])],
    darkLogoUrl: cfg.darkLogoUrl,
    priceDisplay: cfg.priceDisplay, showPricePer1000: cfg.priceDisplay === "per1000",
    showPopularMark: cfg.showPopularMark, showPopularBadge: cfg.showPopularMark,
  };
}


/** Add/Edit gate: nothing open by default; button opens popup form. */
function AddGate({ label, title, forceOpen, openSignal, children }: {
  label: string; title: string; forceOpen?: boolean; openSignal?: number; children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => { if (forceOpen) setOpen(true); }, [forceOpen]);
  useEffect(() => { if (openSignal) setOpen(true); }, [openSignal]);
  // Create/save succeeded anywhere in this popup -> close it automatically.
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    window.addEventListener("pf:action-ok", close);
    return () => window.removeEventListener("pf:action-ok", close);
  }, [open]);
  return (<>
    <button type="button" className="btn btn-primary" onClick={() => setOpen(true)}>{label}</button>
    {open && <Modal title={title} onClose={() => setOpen(false)}
      footer={<button type="button" className="btn" onClick={() => setOpen(false)}>Close</button>}>
      {children}
    </Modal>}
  </>);
}
const SEARCH_INDEX: [string, string, string][] = [
  ["telegram bot alerts", "integrations", "Telegram Bot"], ["discord webhook", "integrations", "Discord Webhook"],
  ["slack webhook", "integrations", "Slack Webhook"], ["google analytics ga4", "integrations", "Google Analytics"],
  ["meta pixel facebook", "integrations", "Meta Pixel"], ["tiktok pixel", "integrations", "TikTok Pixel"],
  ["smtp email", "integrations", "SMTP email"], ["whatsapp number", "integrations", "WhatsApp"],
  ["payment method gateway logo", "payments", "Payment Methods"], ["transactions approve payment", "transactions", "Transactions"],
  ["logo branding theme design", "appearance", "Design & logo"], ["seo google title", "appearance", "SEO"],
  ["add user customer balance", "customers", "Users"], ["add service price", "services", "Services"],
  ["provider api key import", "providers", "Providers"], ["promocode coupon", "coupons", "Promocodes"],
  ["domain subdomain dns", "domain", "Domain"], ["manager permissions", "managers", "Managers"],
  ["wallet top up announcement charges balance", "wallet", "Profile / Wallet"],
  ["announcement banner", "announce", "Announcements"], ["popup pop-up", "popups", "Pop-ups"],
  ["faq canned replies support", "support-faq", "Support & FAQ"], ["language currency", "language", "Language & Currency"],
  ["api key reseller", "api", "API Settings"], ["notifications matrix", "notifications", "Notifications"],
  ["pages refund policy terms privacy contact extra pages", "extra-pages", "Extra pages"],
  ["blog seo meta article post", "seo-blog", "Meta SEO Blog"],
  ["services settings packages drip feed average completion price per 1000", "services-settings", "Services settings"],
  ["registration fields signup custom fields", "settings", "Custom registration fields"],
  ["statistics revenue profit", "statistics", "Statistics"],
  ["plans premium free watermark upgrade buy premium", "plans", "Plans"],
];
function AdminSearch({ go }: { go: (t: string) => void }) {
  const [q, setQ] = useState("");
  const hits = q.trim() ? SEARCH_INDEX.filter(([k]) => k.includes(q.trim().toLowerCase())).slice(0, 8) : [];
  return (<div className="admin-search">
    <input className="input" style={{ minHeight: 38 }} aria-label="Search admin settings" placeholder="Search settings…"
      value={q} onChange={(e) => setQ(e.target.value)} />
    {hits.length > 0 && <div className="search-results" role="listbox">
      {hits.map(([k, tab, label]) => <button key={k} role="option" aria-selected={false}
        onClick={() => { go(tab); setQ(""); }}>{label}</button>)}
    </div>}
  </div>);
}

function Dashboard({ data, go }: { data: R; go: (t: string) => void }) {
  const st = data.stats ?? {};
  const profit = Number(st.revenue ?? 0) - Number(st.cost ?? 0);
  const daily: R[] = data.daily ?? [];
  const maxRev = Math.max(1, ...daily.map((d) => Number(d.revenue)));
  return (<div style={{ display: "grid", gap: 16 }}>
    <div className="grid grid-4">
      {([["Revenue", money(st.revenue), "statistics"], ["Gross profit", money(profit), "statistics"],
        ["Orders", st.orders ?? 0, "orders"], ["Customers", st.customers ?? 0, "customers"],
        ["Pending payments", st.pending_payments ?? 0, "transactions"], ["Open tickets", st.open_tickets ?? 0, "tickets"],
        ["Deposits approved", money(st.deposits), "transactions"], ["Provider cost", money(st.cost), "providers"]] as [string, unknown, string][]).map(([k, v, tab]) => (
        <button key={k} className="card" style={{ textAlign: "start", cursor: "pointer" }} onClick={() => go(tab)}>
          <div className="small muted">{k}</div><div className="stat-num">{String(v)}</div></button>
      ))}
    </div>
    {(() => {
      const alerts: [string, string][] = [];
      if (Number(st.pending_payments ?? 0) > 0) alerts.push([`${st.pending_payments} payment(s) waiting for approval`, "transactions"]);
      if (Number(st.open_tickets ?? 0) > 0) alerts.push([`${st.open_tickets} open support ticket(s)`, "tickets"]);
      (data.providers ?? []).forEach((pr: R) => {
        if (pr.balance != null && Number(pr.balance) < Number(pr.low_balance_threshold ?? 5))
          alerts.push([`Provider ${pr.name} balance is low (${money(pr.balance)})`, "providers"]);
      });
      if (data.wallet?.lowBalance) alerts.push(["Platform wallet is low — top up for Premium and announcements", "wallet"]);
      return alerts.length ? <div className="card"><h2 style={{ fontSize: "1.15rem", marginBottom: 8 }}>Needs attention</h2>
        <div style={{ display: "grid", gap: 8 }}>{alerts.map(([label, tab]) => (
          <button key={label} className="btn" style={{ justifyContent: "space-between" }} onClick={() => go(tab)}>
            <span>{label}</span><span aria-hidden>→</span></button>))}</div></div> : null;
    })()}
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
          <strong>{p.name}</strong><span className="tnum">{p.balance != null ? `${providerMoney(p.balance, p.currency)}` : "not checked"} · <StatusChip status={p.status} /></span></div>)}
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
  const pageRows = orders.slice(page * 10, page * 10 + 10);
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
          [["id", "date", "customer", "service", "link", "qty", "charge", "cost", "profit", "status", "provider_order"],
           ...orders.map((o) => [o.id, o.created_at, o.customer_email, o.service_name, o.link, o.quantity, o.charge, o.cost,
             (Number(o.charge) - Number(o.cost)).toFixed(6), o.status, o.provider_order_id ?? ""])])}>Export CSV</button>
      </div>
    </div>
    {orders.length === 0 ? <Empty title="No orders here." /> : (
      <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Order</th><th>Customer / service</th><th>Charge / cost / profit</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>{pageRows.map((o) => {
          const events: R[] = (data.orderEvents ?? []).filter((e: R) => e.order_id === o.id);
          const c = counts[o.id] ?? { start: o.start_count ?? "", remains: o.remains ?? "" };
          return <tr key={o.id}>
          <td className="small">{dateStr(o.created_at)}<div className="muted"><code title={o.id}>{shortId(o.id)}</code>{o.provider_order_id ? ` · provider #${o.provider_order_id}` : ""}</div>
            {o.drip_id && <span className="chip">drip-feed</span>}</td>
          <td><strong>{o.service_name}</strong><div className="small muted">{o.customer_email} · qty {o.quantity}</div>
            <div className="small muted" style={{ overflowWrap: "anywhere" }}>{o.link}</div>
            <div className="small muted tnum">Start {o.start_count ?? "—"} · Remains {o.remains ?? "—"}</div>
            {o.note && <div className="small" style={{ color: "var(--amber)" }}>{o.note}</div>}
            {o.refund_reason && <div className="small muted">Refund reason: {o.refund_reason}</div>}
            {Array.isArray(o.delivery_items) && o.delivery_items.length > 0 && <div style={{ marginTop: 6 }}>
              <span className="chip chip-ok">Auto delivered × {o.delivery_items.length}</span>
              <div style={{ display: "grid", gap: 4, marginTop: 6 }}>{o.delivery_items.map((item: string, i: number) => (
                <span key={i} className="row" style={{ gap: 6 }}>
                  <code className="small" style={{ overflowWrap: "anywhere" }}>{item}</code>
                  <CopyBtn text={item} /></span>))}</div>
            </div>}
            <button className="btn btn-sm" style={{ marginTop: 6 }} onClick={() => setOpenLog(openLog === o.id ? "" : o.id)}>
              {openLog === o.id ? "Hide log" : `Order log (${events.length})`}</button>
            {openLog === o.id && <div style={{ marginTop: 8, display: "grid", gap: 5 }}>
              {events.length === 0 ? <span className="small muted">No events recorded yet.</span> :
                [...events].reverse().map((e) => <div key={e.id} className="small">
                  <strong>{String(e.event).replace(/_/g, " ")}</strong> · {dateStr(e.created_at)}
                  {e.detail && <div className="muted">{e.detail}</div>}</div>)}
            </div>}</td>
          <td className="tnum">{money(o.charge)}<div className="small muted">cost {money(o.cost)}</div>
            <div className="small" style={{ color: "var(--green)", fontWeight: 700 }}>profit {money(Number(o.charge) - Number(o.cost))}</div></td>
          <td><StatusChip status={o.status} /></td>
          <td><div className="row">
            {!["completed", "canceled", "partial"].includes(o.status) && <>
              <button className="btn btn-sm btn-primary" onClick={() => act({ action: "a.order-complete", orderId: o.id }, "Order completed.")}>Mark completed</button>
              <button className="btn btn-sm" onClick={() => act({ action: "a.order-status", orderId: o.id, status: "in_progress" }, "Marked in progress.")}>In progress</button>
              {o.provider_order_id && <button className="btn btn-sm" onClick={() => act({ action: "a.order-sync", orderId: o.id }, "Status synced from provider.")}>Sync</button>}
              <button className="btn btn-sm" onClick={() => void askConfirm("Resend this order to its provider? Only do this after checking it did not already start there.").then(ok => { if (ok) void act({ action: "a.order-resend", orderId: o.id }, "Order resent."); })}>Resend</button>
              <span className="row">
                <select className="input" style={{ width: 220, minHeight: 36 }} aria-label="Change provider target service"
                  value={targets[o.id] ?? ""} onChange={(e) => setTargets({ ...targets, [o.id]: e.target.value })}>
                  <option value="">Change provider: pick service…</option>
                  {providerServices.map((s) => <option key={s.id} value={s.id}>{s.name} (cost {money(s.cost_per_1000)})</option>)}
                </select>
                <button className="btn btn-sm" disabled={!targets[o.id]}
                  onClick={() => void askConfirm("Change provider and resend? Check the old provider first to avoid double delivery.").then(ok => { if (ok) void act({ action: "a.order-resend", orderId: o.id, targetServiceId: targets[o.id] }, "Order resent to the new provider."); })}>Change + resend</button>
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
              <button className="btn btn-sm btn-danger" onClick={() => void askConfirm("Cancel and refund the full charge to the customer?").then(ok => { if (ok) void act({ action: "a.order-cancel", orderId: o.id, reason: reasons[o.id] || "" }, "Order canceled and refunded."); })}>Cancel + refund</button>
            </>}
            {o.provider_order_id && <button className="btn btn-sm" onClick={async () => {
              try { const r = await run({ action: "a.order-refill", orderId: o.id }); notify(`Refill: ${JSON.stringify(r.provider)}`); }
              catch (e) { err(e); }
            }}>Refill</button>}
          </div></td>
        </tr>; })}</tbody></table></div>)}
    <Pager page={page} setPage={setPage} total={orders.length} />
  </div>);
}

function Customers({ data, run, err, onPlus }: { data: R; run: Run; err: (e: unknown) => void; onPlus: () => void }) {
  const dc = useDisplayCurrency();
  const [search, setSearch] = useState(""); const [tab, setTab] = useState("all");
  const [sort, setSort] = useState("new");
  const [page, setPage] = useState(0); const [selected, setSelected] = useState<string[]>([]);
  const [forms, setForms] = useState<Record<string, { amount: string; reason: string; discount: string }>>({});
  const [add, setAdd] = useState({ name: "", email: "", password: "", balance: "0", discountPct: "0" });
  const [bulkMsg, setBulkMsg] = useState({ title: "", body: "" });
  const [manage, setManage] = useState<R | null>(null);
  const [profileId, setProfileId] = useState("");
  const all: R[] = data.customers ?? [];
  const isOnline = (c: R) => Boolean(c.is_online ?? c.online) ||
    Boolean(c.last_seen_at && Date.now() - new Date(c.last_seen_at).getTime() < 5 * 60 * 1000);
  const inTab = (c: R) => tab === "all" ? true : tab === "online" ? isOnline(c)
    : ["suspended", "banned"].includes(c.status);
  const customers = all
    .filter((c: R) => inTab(c) &&
      `${c.id} ${c.name} ${c.email}`.toLowerCase().includes(search.toLowerCase()))
    .sort((a: R, b: R) => sort === "balance" ? Number(b.balance ?? 0) - Number(a.balance ?? 0)
      : sort === "spent" ? Number(b.spent ?? 0) - Number(a.spent ?? 0)
      : sort === "name" ? String(a.name || a.email).localeCompare(String(b.name || b.email))
      : String(b.created_at ?? "").localeCompare(String(a.created_at ?? "")));
  const pageRows = customers.slice(page * 10, page * 10 + 10);
  const act = async (b: R, m: string) => { try { const r = await run(b, m); return r; } catch (e) { err(e); } };
  const toggle = (id: string) => setSelected(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  const profile = all.find((c) => c.id === profileId);
  const manageModal = manage && (() => {
    const c = manage;
    const f = forms[c.id] ?? { amount: "", reason: "", discount: String(c.discount_pct ?? 0) };
    const setF = (patch: Partial<typeof f>) => setForms({ ...forms, [c.id]: { ...f, ...patch } });
    return <Modal title={`Manage balance — ${c.name || c.email}`} onClose={() => setManage(null)}>
      <p className="small muted" style={{ margin: 0 }}>{c.email} · Balance <strong>{money(c.balance ?? 0)}</strong> ·
        Spent <strong>{money(c.spent ?? 0)}</strong> · {c.orders_count ?? 0} orders ·
        referral {c.referral_code || "—"}{c.totp_enabled ? " · 2FA on" : ""}</p>
      <Field label={`Add / deduct funds (${dc.currency})`} hint={dc.convertedNote || undefined}>
        <MoneyInput name="amount" value={f.amount} placeholder="0.00"
          onChange={(v) => setF({ amount: v })} /></Field>
      <Field label="Reason (shown in ledger)">
        <input className="input" name="reason" value={f.reason}
          onChange={(e) => setF({ reason: e.target.value })} placeholder="Reason…" /></Field>
      <button className="btn btn-primary" style={{ width: "100%", minHeight: 52 }} onClick={async () => {
        const r = await act({ action: "a.customer-adjust", customerId: c.id, amount: f.amount, reason: f.reason }, "Balance adjusted with ledger entry.");
        if (r) setManage(null);
      }}>Apply balance change</button>
      <Field label="Discount % on new orders">
        <input className="input" name="discount" inputMode="decimal" value={f.discount}
          onChange={(e) => setF({ discount: e.target.value })} /></Field>
      <button className="btn" style={{ width: "100%" }} onClick={async () => {
        const r = await act({ action: "a.customer-discount", customerId: c.id, discountPct: Number(f.discount) }, "Discount saved. Applies to new orders.");
        if (r) setManage(null);
      }}>Save discount</button>
    </Modal>;
  })();
  if (profile) return (<>
    <UserProfile data={data} c={profile} act={act} isOnline={isOnline(profile)}
      onBack={() => setProfileId("")} onManage={() => setManage(profile)} />
    {manageModal}
  </>);
  return (<div style={{ display: "grid", gap: 14 }}>
    <div className="soc-head-pills">
      <span className="soc-head-pill plain">{data.tenant.name}</span>
      <span className="soc-head-pill">{money(data.tenant.platform_balance)}
        <button type="button" className="soc-plus" aria-label="Redeem code or add funds" onClick={onPlus}><Plus size={16} aria-hidden /></button>
      </span>
      <span style={{ marginInlineStart: "auto" }}>
        <AddGate label="+ Add user" title="Add user">
          <form onSubmit={async (e) => {
            e.preventDefault();
            const r = await act({ action: "a.customer-add", ...add, balance: Number(add.balance), discountPct: Number(add.discountPct) }, "Customer added.");
            if (r) { if (r.message) notify(r.message); setAdd({ name: "", email: "", password: "", balance: "0", discountPct: "0" }); }
          }}>
            <Field label="Name"><input className="input" name="name" required value={add.name} onChange={(e) => setAdd({ ...add, name: e.target.value })} /></Field>
            <Field label="Email"><input className="input" type="email" name="email" required value={add.email} onChange={(e) => setAdd({ ...add, email: e.target.value })} /></Field>
            <Field label="Password (blank = temporary)"><input className="input" name="password" value={add.password} onChange={(e) => setAdd({ ...add, password: e.target.value })} /></Field>
            <div className="grid grid-2">
              <Field label={`Starting balance (${dc.currency})`}><MoneyInput name="balance" value={add.balance} onChange={(v) => setAdd({ ...add, balance: v })} /></Field>
              <Field label="Discount %"><input className="input" name="discountPct" inputMode="decimal" value={add.discountPct} onChange={(e) => setAdd({ ...add, discountPct: e.target.value })} /></Field>
            </div>
            <button className="btn btn-primary" style={{ width: "100%", minHeight: 52 }}>Add user</button>
          </form>
        </AddGate>
      </span>
    </div>
    <SearchField label="Search users by ID or login" value={search}
      onChange={(v) => { setSearch(v); setPage(0); }} placeholder="ID or login" />
    <div className="spread">
      <div className="soc-pills" role="tablist" aria-label="User status">
        {[["all", `All (${all.length})`], ["online", `Online (${all.filter(isOnline).length})`],
          ["banned", `Banned (${all.filter((c) => ["suspended", "banned"].includes(c.status)).length})`]].map(([v, label]) => (
          <button key={v} role="tab" aria-selected={tab === v} className={`soc-pill${tab === v ? " on" : ""}`}
            onClick={() => { setTab(v); setPage(0); }}>{label}</button>
        ))}
        <button className="soc-pill" onClick={() => downloadCsv("users.csv",
          [["name", "email", "balance", "discount_pct", "orders", "spent", "status", "joined"],
           ...customers.map((c) => [c.name, c.email, c.balance, c.discount_pct, c.orders_count, c.spent, c.status, c.created_at])])}>Export CSV</button>
      </div>
      <select className="input" style={{ width: "auto", minHeight: 42 }} aria-label="Sort users" value={sort}
        onChange={(e) => { setSort(e.target.value); setPage(0); }}>
        <option value="new">Sort: newest</option><option value="balance">Sort: balance</option>
        <option value="spent">Sort: spent</option><option value="name">Sort: name</option>
      </select>
    </div>
    {selected.length > 0 && <div className="toast">
      <strong>{selected.length} selected.</strong>
      <div className="row" style={{ marginTop: 10 }}>
        <button className="btn btn-sm btn-danger" onClick={() => void askConfirm(`Ban ${selected.length} users?`).then(ok => { if (ok) void act({ action: "a.customers-bulk", customerIds: selected, bulkAction: "ban" }, "Users banned."); })}>Bulk ban</button>
        <button className="btn btn-sm" onClick={() => act({ action: "a.customers-bulk", customerIds: selected, bulkAction: "unban" }, "Users unbanned.")}>Bulk unban</button>
        <input className="input" style={{ width: 180, minHeight: 42 }} name="bulkTitle" aria-label="Bulk message title"
          value={bulkMsg.title} onChange={(e) => setBulkMsg({ ...bulkMsg, title: e.target.value })} placeholder="Message title…" />
        <input className="input" style={{ width: 240, minHeight: 42 }} name="bulkBody" aria-label="Bulk message body"
          value={bulkMsg.body} onChange={(e) => setBulkMsg({ ...bulkMsg, body: e.target.value })} placeholder="Message…" />
        <button className="btn btn-sm btn-primary" onClick={async () => {
          const r = await act({ action: "a.customers-bulk", customerIds: selected, bulkAction: "message", ...bulkMsg }, "Message sent.");
          if (r?.message) notify(r.message);
        }}>Bulk message / email</button>
      </div>
      <div className="small muted" style={{ marginTop: 6 }}>Email sends only when SMTP is saved in Integrations; in-app always sends.</div>
    </div>}
    <div className="card" style={{ padding: "4px 14px" }}>
      {customers.length === 0 ? <Empty title="No users here." body="Share your panel link — registrations appear here." /> : (
        <div className="user-list">{pageRows.map((c) => (
          <div className="user-row" key={c.id}>
            <input type="checkbox" aria-label={`Select ${c.email}`} checked={selected.includes(c.id)} onChange={() => toggle(c.id)} />
            <button type="button" className="soc-user-tap" onClick={() => setProfileId(c.id)} aria-label={`Open profile of ${c.name || c.email}`}>
              <span className="user-avatar" aria-hidden>{String(c.name || c.email || "?").trim().split(/\s+/).slice(0, 2).map((w: string) => w[0]?.toUpperCase()).join("")}</span>
              <span className="user-main">
                <span className="user-name">{c.name || c.email}
                  {isOnline(c) && <span className="chip chip-ok">online</span>}
                  {["suspended", "banned"].includes(c.status) && <span className="chip chip-bad">banned</span>}</span>
                <span className="user-sub tnum">{money(c.balance ?? 0)} · Spent {money(c.spent ?? 0)}</span>
              </span>
              <ChevronRight size={19} className="soc-chev" aria-hidden />
            </button>
          </div>))}
        </div>)}
      <Pager page={page} setPage={setPage} total={customers.length} />
    </div>
    {manageModal}
  </div>);
}

/** SocPanel user profile: Orders / Balance / Custom Prices / Statistics. */
function UserProfile({ data, c, act, isOnline, onBack, onManage }: {
  data: R; c: R; act: (b: R, m: string) => Promise<R | undefined>;
  isOnline: boolean; onBack: () => void; onManage: () => void;
}) {
  const [tab, setTab] = useState("orders");
  const [balTab, setBalTab] = useState("history");
  const [balSearch, setBalSearch] = useState("");
  const [chat, setChat] = useState("");
  const [loginForm, setLoginForm] = useState({ name: c.name || "", email: c.email || "" });
  const [pw, setPw] = useState("");
  const [priceForms, setPriceForms] = useState<Record<string, string>>({});
  const [priceSearch, setPriceSearch] = useState("");
  const dc = useDisplayCurrency();
  const orders: R[] = (data.orders ?? []).filter((o: R) =>
    o.customer_id === c.id || o.user_id === c.id || o.customer_email === c.email);
  const payments: R[] = (data.payments ?? []).filter((x: R) =>
    x.customer_id === c.id || x.user_id === c.id || x.customer_email === c.email);
  const ledger: R[] = (data.ledger ?? data.customerLedger ?? []).filter((x: R) =>
    !x.customer_id && !x.user_id ? false : x.customer_id === c.id || x.user_id === c.id);
  const customPrices: R[] = (data.customPrices ?? []).filter((x: R) => x.user_id === c.id || x.customer_id === c.id);
  const priceOf = (serviceId: string) => customPrices.find((x) => x.service_id === serviceId)?.rate_per_1000;
  const balRows = (balTab === "history" ? ledger : payments).filter((x: R) =>
    JSON.stringify(x).toLowerCase().includes(balSearch.toLowerCase()));
  const services: R[] = (data.services ?? []).filter((s: R) =>
    `${s.name} ${s.category}`.toLowerCase().includes(priceSearch.toLowerCase()));
  return (<div style={{ display: "grid", gap: 14 }}>
    <SubHead title="User profile" onBack={onBack} />
    <div className="card" style={{ paddingTop: 6 }}>
      <div className="soc-profile-head">
        <span className="user-avatar" aria-hidden>{String(c.name || c.email || "?").trim().split(/\s+/).slice(0, 2).map((w: string) => w[0]?.toUpperCase()).join("")}</span>
        <strong style={{ fontSize: "1.25rem" }}>{c.name || c.email}</strong>
        <span className="chip chip-accent tnum">Spent {money(c.spent ?? 0)}</span>
        <span className="small muted">{isOnline ? "Online now"
          : c.last_seen_at ? `Last seen ${dateStr(c.last_seen_at)}` : c.email}</span>
      </div>
      <div className="soc-tabs" role="tablist" aria-label="User profile sections" style={{ marginTop: 16 }}>
        {[["orders", "Orders"], ["balance", "Balance"], ["prices", "Custom Prices"], ["stats", "Statistics"]].map(([v, label]) => (
          <button key={v} role="tab" aria-selected={tab === v} className={tab === v ? "on" : ""} onClick={() => setTab(v)}>{label}</button>
        ))}
      </div>
      {tab === "orders" && <div style={{ paddingTop: 8 }}>
        {orders.length === 0 ? <Empty title="No orders yet." body="Orders this user places will appear here." />
          : orders.slice(0, 10).map((o) => (
            <div key={o.id} className="spread" style={{ borderBottom: "1px solid var(--line)", padding: "11px 0" }}>
              <div style={{ minWidth: 0 }}><strong>{o.service_name}</strong>
                <div className="small muted tnum">{o.quantity} × · {money(o.charge)} · {dateStr(o.created_at)}</div></div>
              <StatusChip status={o.status} />
            </div>))}
      </div>}
      {tab === "balance" && <div style={{ display: "grid", gap: 14, paddingTop: 18 }}>
        <div style={{ textAlign: "center" }}>
          <div className="small muted">Current balance</div>
          <div className="soc-big-balance">{money(c.balance ?? 0)}</div>
        </div>
        <button className="btn btn-primary" style={{ width: "100%", minHeight: 54 }} onClick={onManage}>Manage balance</button>
        <div className="soc-tabs" role="tablist" aria-label="Balance records">
          {[["history", "History"], ["payments", "Payments"]].map(([v, label]) => (
            <button key={v} role="tab" aria-selected={balTab === v} className={balTab === v ? "on" : ""} onClick={() => setBalTab(v)}>{label}</button>
          ))}
        </div>
        <SearchField label="Search balance records" value={balSearch} onChange={setBalSearch} placeholder="Search…" />
        {balRows.length === 0 ? <div className="empty">
            <span className="soc-empty-ic"><Inbox size={28} aria-hidden /></span>
            <strong style={{ color: "var(--ink)" }}>Nothing here yet</strong>
            <p style={{ margin: "6px 0 0" }}>{balTab === "history" ? "Balance changes for this user will appear here." : "Deposits from this user will appear here."}</p>
          </div>
          : balRows.slice(0, 10).map((x: R) => (
            <div key={x.id} className="spread" style={{ borderBottom: "1px solid var(--line)", padding: "11px 0" }}>
              <div style={{ minWidth: 0 }}>
                <strong className="tnum">{money(x.amount)}</strong>
                <div className="small muted">{x.method || x.type || x.reason || ""} · {dateStr(x.created_at)}</div>
              </div>
              {x.status && <StatusChip status={x.status} />}
            </div>))}
      </div>}
      {tab === "prices" && <div style={{ display: "grid", gap: 10, paddingTop: 16 }}>
        <p className="muted small" style={{ margin: 0 }}>Special price per 1000 for this user only, in {dc.currency}. Leave empty and save to remove a custom price.{dc.convertedNote ? ` ${dc.convertedNote}` : ""}</p>
        <SearchField label="Search services" value={priceSearch} onChange={setPriceSearch} placeholder="Search services…" />
        {services.length === 0 ? <Empty title="No services." /> : services.slice(0, 10).map((s) => {
          const current = priceOf(s.id);
          const value = priceForms[s.id] ?? (current != null ? String(current) : "");
          return <div key={s.id} className="spread" style={{ borderBottom: "1px solid var(--line)", padding: "11px 0" }}>
            <div style={{ minWidth: 0, flex: 1 }}>
              <strong>{s.name}</strong>
              <div className="small muted tnum">Normal {money(s.rate_per_1000)} /1000{current != null ? ` · custom ${money(current)} /1000` : ""}</div>
            </div>
            <span className="row">
              <MoneyInput ariaLabel={`Custom price for ${s.name} (${dc.currency} per 1000)`}
                value={value} placeholder="0.00" style={{ width: 150 }}
                onChange={(v) => setPriceForms({ ...priceForms, [s.id]: v })} />
              <button className="btn btn-sm btn-primary" onClick={() =>
                act({ action: "a.customer-custom-price", customerId: c.id, serviceId: s.id, rate: value.trim() },
                  value.trim() ? "Custom price saved for this user." : "Custom price removed.")}>Save</button>
              {current != null && <button className="btn btn-sm btn-danger" aria-label={`Delete custom price for ${s.name}`}
                onClick={() => act({ action: "a.customer-custom-price", customerId: c.id, serviceId: s.id, rate: "" },
                  "Custom price removed.")}><Trash2 size={15} aria-hidden /></button>}
            </span>
          </div>;
        })}
      </div>}
      {tab === "stats" && <div className="grid grid-3" style={{ paddingTop: 18 }}>
        <div className="card card-flat"><div className="small muted">Orders</div><div className="stat-num">{c.orders_count ?? orders.length}</div></div>
        <div className="card card-flat"><div className="small muted">Spent</div><div className="stat-num">{money(c.spent ?? 0)}</div></div>
        <div className="card card-flat"><div className="small muted">Joined</div><div style={{ fontWeight: 750, marginTop: 6 }}>{dateStr(c.created_at)}</div></div>
      </div>}
    </div>

    <div className="soc-list">
      <SettingRow icon={<LogIn size={20} aria-hidden />} color="#2563eb" title="Login as user"
        sub="Audit-logged; use the Stop banner to return" onClick={async () => {
          if (!(await askConfirm(`Login as ${c.email}? Audit-logged; use Stop banner to return.`))) return;
          const r = await act({ action: "a.customer-login-as", customerId: c.id }, "Opening customer view…");
          if (r?.redirect) location.href = r.redirect;
        }} />
      <SettingRow icon={<KeyRound size={20} aria-hidden />} color="#7c3aed" title="Reset API key"
        sub="Disable the customer's current API key" onClick={() =>
          void askConfirm(`Disable API key for ${c.email}?`).then(ok => { if (ok) void act({ action: "a.customer-api-reset", customerId: c.id }, "API key disabled."); })} />
    </div>

    <form className="card" onSubmit={async (e) => {
      e.preventDefault();
      await act({ action: "a.customer-chat", customerId: c.id, message: chat }, "Message sent to user.");
      setChat("");
    }}>
      <h3 style={{ fontSize: "1.05rem", marginBottom: 12 }}>Chat with user</h3>
      <Field label="Message"><textarea className="input" name="chat" required value={chat}
        onChange={(e) => setChat(e.target.value)} placeholder="Write a message to this user…" /></Field>
      <button className="btn btn-primary" style={{ width: "100%", minHeight: 50 }}>
        <MessageSquare size={17} aria-hidden /> Send message</button>
    </form>

    <form className="card" onSubmit={async (e) => {
      e.preventDefault();
      await act({ action: "a.customer-profile-update", customerId: c.id, name: loginForm.name, email: loginForm.email },
        "Login details saved.");
    }}>
      <h3 style={{ fontSize: "1.05rem", marginBottom: 12 }}>Login &amp; Email</h3>
      <Field label="Login (name)"><input className="input" name="name" required value={loginForm.name}
        onChange={(e) => setLoginForm({ ...loginForm, name: e.target.value })} /></Field>
      <Field label="Email"><input className="input" type="email" name="email" required value={loginForm.email}
        onChange={(e) => setLoginForm({ ...loginForm, email: e.target.value })} /></Field>
      <button className="btn btn-primary" style={{ width: "100%", minHeight: 50 }}>Save</button>
    </form>

    <div className="card">
      <h3 style={{ fontSize: "1.05rem", marginBottom: 12 }}>Change password</h3>
      <Field label="New password (optional note for reset)"><input className="input" name="password" value={pw}
        onChange={(e) => setPw(e.target.value)} placeholder="Leave blank for a temporary password…" /></Field>
      <button className="btn" style={{ width: "100%", minHeight: 50 }} onClick={async () => {
        if (!(await askConfirm(`Reset password for ${c.email}? A temporary password will be shown once.`))) return;
        const r = await act({ action: "a.customer-reset-password", customerId: c.id, ...(pw ? { password: pw } : {}) }, "Password reset.");
        if (r?.message) notify(r.message);
        setPw("");
      }}>Reset password</button>
    </div>

    {c.status === "active"
      ? <button className="btn btn-danger" style={{ width: "100%", minHeight: 54 }}
          onClick={() => void askConfirm(`Ban ${c.email}? Sessions and API key are disabled.`).then(ok => {
            if (ok) void act({ action: "a.customer-status", customerId: c.id, status: "suspended" }, "User banned.");
          })}><Ban size={17} aria-hidden /> Ban account</button>
      : <button className="btn btn-primary" style={{ width: "100%", minHeight: 54 }}
          onClick={() => act({ action: "a.customer-status", customerId: c.id, status: "active" }, "User unbanned.")}>Unban account</button>}
  </div>);
}

function Transactions({ data, run, err }: { data: R; run: Run; err: (e: unknown) => void }) {
  const [filter, setFilter] = useState("all"); const [search, setSearch] = useState(""); const [page, setPage] = useState(0);
  const [view, setView] = useState<"all" | "recovery">("all"); const [recPage, setRecPage] = useState(0);
  const act = async (b: R, m: string) => { try { await run(b, m); } catch (e) { err(e); } };
  const all: R[] = data.payments ?? [];
  const proofOf = (p: R) => String(p.proof_url || p.proof || "");
  const txnOf = (p: R) => String(p.txn_id || p.transaction_id || p.txnId || "");
  const recovery = all.filter((p: R) => p.status === "pending" && (proofOf(p) || txnOf(p)));
  const payments = all.filter((p: R) =>
    (filter === "all" || p.status === filter) && `${p.customer_email} ${p.method} ${p.proof} ${txnOf(p)}`.toLowerCase().includes(search.toLowerCase()));
  const proofNode = (p: R) => {
    const proof = proofOf(p);
    if (/^(https?:\/\/|data:image\/)/.test(proof)) return (<span style={{ display: "grid", gap: 6, justifyItems: "start" }}>
      <img src={proof} alt="Payment proof" style={{ maxWidth: 220, maxHeight: 220, borderRadius: 12, border: "1px solid var(--line)" }} />
      <a className="btn btn-sm" href={proof} target="_blank" rel="noreferrer">Open proof</a></span>);
    return proof ? <span style={{ overflowWrap: "anywhere" }}>{proof}</span> : <span className="muted">No proof attached</span>;
  };
  return (<div className="card">
      <PageHead title="Transactions" desc="Customer payments. Manual: check the proof, then approve. Gateway payments credit automatically." />
      <div className="row" role="tablist" aria-label="Transactions view" style={{ marginBottom: 14 }}>
        <button type="button" role="tab" aria-selected={view === "all"} className={`btn btn-sm${view === "all" ? " btn-primary" : ""}`}
          onClick={() => setView("all")}>All transactions</button>
        <button type="button" role="tab" aria-selected={view === "recovery"} className={`btn btn-sm${view === "recovery" ? " btn-primary" : ""}`}
          onClick={() => setView("recovery")}>Recovery / proof payments ({recovery.length})</button>
      </div>
      {view === "recovery" && (<section aria-label="Recovery / proof payments" style={{ display: "grid", gap: 12, marginBottom: 16 }}>
        <div><h3 style={{ fontSize: "1.15rem", margin: 0 }}>Recovery / proof payments</h3>
          <p className="muted small" style={{ margin: "4px 0 0" }}>Step 1: open your bank / wallet app and match the amount + transaction ID below. Step 2: if the money arrived, Approve — the customer balance credits exactly once. If it did not arrive, Reject — no credit is given and the customer can submit again.</p></div>
        {recovery.length === 0 ? <Empty title="No pending proof payments." body="When a customer submits proof, it appears here for approval." />
        : recovery.slice(recPage * 10, recPage * 10 + 10).map((p: R) => (
          <article key={p.id} className="card card-flat" style={{ padding: 16, display: "grid", gap: 10 }}>
            <div className="spread"><div><strong>{money(p.amount)}</strong> · {p.method}
              <div className="small muted">{p.customer_email} · {dateStr(p.created_at)}</div></div>
              <StatusChip status={p.status} /></div>
            {txnOf(p) && <div className="small">Transaction ID: <code style={{ overflowWrap: "anywhere" }}>{txnOf(p)}</code> <CopyBtn text={txnOf(p)} /></div>}
            <div className="small">{proofNode(p)}</div>
            <div className="row">
              <button className="btn btn-sm btn-primary" onClick={() => void askConfirm(`Approve ${money(p.amount)} for ${p.customer_email}? First check the transaction ID / proof in your own account. Approval credits the customer exactly once.`).then(ok => { if (ok) void act({ action: "a.payment-approve", paymentId: p.id }, "Payment approved and credited."); })}>Approve</button>
              <button className="btn btn-sm btn-danger" onClick={() => void askConfirm(`Reject ${money(p.amount)} from ${p.customer_email}? No balance will be credited. The customer can submit again with correct proof.`).then(ok => { if (ok) void act({ action: "a.payment-reject", paymentId: p.id }, "Payment rejected."); })}>Reject</button>
            </div>
          </article>))}
        <Pager page={recPage} setPage={setRecPage} total={recovery.length} />
      </section>)}
      <p className="muted small">Manual: check the proof, then approve. Gateway payments credit automatically by verified webhook. Approval credits exactly once.</p>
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
          <tbody>{payments.slice(page * 10, page * 10 + 10).map((p: R) => <tr key={p.id}>
            <td>{dateStr(p.created_at)}</td><td>{p.customer_email}</td>
            <td><strong>{p.method}</strong>{p.gateway && p.gateway !== "manual" ? <span className="chip" style={{ marginLeft: 6 }}>{p.gateway}</span> : null}
              <div className="small muted" style={{ overflowWrap: "anywhere" }}>{p.proof}</div>
              {p.promo_code && <div className="small muted">Promo: {p.promo_code}</div>}</td>
            <td className="tnum">{money(p.amount)}{Number(p.fee_amount) > 0 && <div className="small muted">fee {money(p.fee_amount)}</div>}</td>
            <td><StatusChip status={p.status} /></td>
            <td>{p.status === "pending" && <div className="row">
              <button className="btn btn-sm btn-primary" onClick={() => void askConfirm(`Approve ${money(p.amount)} for ${p.customer_email}? First check the transaction ID / proof in your own account. Approval credits the customer exactly once.`).then(ok => { if (ok) void act({ action: "a.payment-approve", paymentId: p.id }, "Payment approved and credited."); })}>Approve</button>
              <button className="btn btn-sm btn-danger" onClick={() => act({ action: "a.payment-reject", paymentId: p.id }, "Payment rejected.")}>Reject</button>
            </div>}</td>
          </tr>)}</tbody></table></div>)}
      <Pager page={page} setPage={setPage} total={payments.length} />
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
  const [markup, setMarkup] = useState(String(Number(data.tenant.markup_pct ?? 30)));
  const act = async (b: R, m?: string) => { try { return await run(b, m); } catch (e) { err(e); } };
  const [page, setPage] = useState(0); const [logPage, setLogPage] = useState(0);
  const [busy, setBusy] = useState("");
  const busyAct = async (label: string, b: R, m?: string) => {
    if (busy) return undefined;
    setBusy(label);
    try { return await act(b, m); } finally { setBusy(""); }
  };
  const providers: R[] = data.providers ?? [];
  return (<div style={{ display: "grid", gap: 16 }}>
    <PageHead title="Providers" desc="Connect SMM API v2 providers, import their services, watch balances."
      action={<AddGate label="+ Add provider" title="Add a provider">
    <form onSubmit={async (e) => {
      e.preventDefault();
      const r = await busyAct("Saving provider…", { action: "a.provider-add", ...form, priority: Number(form.priority), lowBalanceThreshold: Number(form.lowBalanceThreshold) }, "Provider saved. Now press Test / balance, then Import / sync services.");
      if (r) setForm({ name: "", url: "", key: "", priority: "100", lowBalanceThreshold: "5" });
    }}>
      <p className="muted small">Standard SMM API v2: your provider&apos;s API URL (usually ends in <code>/api/v2</code>) and API key from their panel. The key is encrypted with AES-256-GCM and never shown again.</p>
      <div className="grid grid-3">
        <Field label="Provider name"><input className="input" name="name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Example: MyProvider…" /></Field>
        <Field label="API URL"><input className="input" name="url" type="url" required spellCheck={false} value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://provider.com/api/v2…" /></Field>
        <Field label="API key"><input className="input" name="key" type="password" autoComplete="off" required value={form.key} onChange={(e) => setForm({ ...form, key: e.target.value })} /></Field>
        <Field label="Priority (lower = preferred)"><input className="input" name="priority" inputMode="numeric" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} /></Field>
        <Field label="Low-balance alert below"><MoneyInput name="lowBalanceThreshold" value={String(form.lowBalanceThreshold ?? "")} onChange={(v) => setForm({ ...form, lowBalanceThreshold: v })} /></Field>
      </div>
      <BusyBtn busy={busy === "Saving provider…"} busyLabel="Processing Request" type="submit">Save provider</BusyBtn>
    </form></AddGate>} />
    <div className="card">
      <div className="spread"><h3 style={{ fontSize: "1.2rem" }}>Connected providers</h3>
        <label className="small">Import markup %{" "}
          <input className="input" style={{ width: 90, minHeight: 36, display: "inline-block" }} name="markup" inputMode="decimal" value={markup} onChange={(e) => setMarkup(e.target.value)} /></label></div>
      {providers.length === 0 ? <Empty title="No provider yet." body="Tap + Add provider, paste the API URL and key, then Test and Import." /> : providers.slice(page * 10, page * 10 + 10).map((p: R) => (
        <div key={p.id} className="spread" style={{ borderBottom: "1px solid var(--line)", padding: "12px 0" }}>
          <div><strong>{p.name}</strong> <StatusChip status={p.status} />
            <div className="small muted" style={{ overflowWrap: "anywhere" }}>{p.url}</div>
            <div className="small muted tnum">Balance: {p.balance != null ? `${providerMoney(p.balance, p.currency)}` : "not checked"}{p.last_checked_at ? ` · checked ${dateStr(p.last_checked_at)}` : ""}
              {p.balance != null && Number(p.balance) < Number(p.low_balance_threshold ?? 5) && <strong style={{ color: "var(--red)" }}> · LOW BALANCE</strong>}</div>
            <div className="small muted">Priority {p.priority ?? 100} · alert below {money(p.low_balance_threshold ?? 5)}{p.last_error ? ` · last error: ${p.last_error}` : ""}</div>
            <div className="row" style={{ marginTop: 8 }}>
              <input className="input" style={{ width: 90, minHeight: 36 }} aria-label="Priority" inputMode="numeric"
                value={settings[p.id]?.priority ?? String(p.priority ?? 100)}
                onChange={(e) => setSettings({ ...settings, [p.id]: { priority: e.target.value, low: settings[p.id]?.low ?? String(p.low_balance_threshold ?? 5) } })} />
              <input className="input" style={{ width: 90, minHeight: 36 }} aria-label="Low balance threshold" inputMode="decimal"
                value={settings[p.id]?.low ?? String(p.low_balance_threshold ?? 5)}
                onChange={(e) => setSettings({ ...settings, [p.id]: { priority: settings[p.id]?.priority ?? String(p.priority ?? 100), low: e.target.value } })} />
              <button className="btn btn-sm" disabled={Boolean(busy)} onClick={() => act({ action: "a.provider-settings", providerId: p.id,
                priority: Number(settings[p.id]?.priority ?? p.priority ?? 100),
                lowBalanceThreshold: Number(settings[p.id]?.low ?? p.low_balance_threshold ?? 5) }, "Provider priority/alert saved.")}>Save priority</button>
            </div></div>
          <div className="row">
            <BusyBtn className="btn btn-sm" busy={busy === `test:${p.id}`} busyLabel="Processing Request"
              onClick={async () => { const r = await busyAct(`test:${p.id}`, { action: "a.provider-test", providerId: p.id });
                if (r) ok(r.provider?.balance != null ? `Connected. Provider balance: ${r.provider.balance} ${r.provider.currency || "USD"}` : "Connected."); }}>Test / balance</BusyBtn>
            <BusyBtn className="btn btn-sm btn-primary" busy={busy === `import:${p.id}`} busyLabel="Processing Request"
              onClick={async () => { const r = await busyAct(`import:${p.id}`, { action: "a.provider-import", providerId: p.id, markup: Number(markup) });
                if (r) ok(r.message || `Imported ${r.imported} services.`); }}>Import / sync services</BusyBtn>
            {p.status === "active"
              ? <button className="btn btn-sm" disabled={Boolean(busy)} onClick={() => act({ action: "a.provider-toggle", providerId: p.id, status: "disabled" }, "Provider disabled. New orders will stay pending for manual handling.")}>Disable</button>
              : <button className="btn btn-sm" disabled={Boolean(busy)} onClick={() => act({ action: "a.provider-toggle", providerId: p.id, status: "active" }, "Provider enabled.")}>Enable</button>}
            <button className="btn btn-sm btn-danger" disabled={Boolean(busy)} onClick={() => void askConfirm(`Delete provider ${p.name}? Imported services stay, but stop auto-submitting.`).then(ok => { if (ok) void act({ action: "a.provider-delete", providerId: p.id }, "Provider deleted."); })}>Delete</button>
          </div>
        </div>))}
      {busy.startsWith("import:") && <p className="small muted" role="status">Fetching the provider service list and importing… large providers can take up to a minute. Keep this page open.</p>}
      {busy.startsWith("test:") && <p className="small muted" role="status">Contacting provider… slow providers can take up to 30 seconds.</p>}
      <Pager page={page} setPage={setPage} total={providers.length} />
    </div>
    <Collapsible title="Provider API log" summary={`${(data.providerLogs ?? []).length} recent calls`}>
      {(data.providerLogs ?? []).length === 0 ? <Empty title="No provider calls logged yet." /> : (
        <div className="tbl-wrap"><table className="tbl"><thead><tr><th>When</th><th>Action</th><th>Status</th><th>Detail</th></tr></thead>
          <tbody>{data.providerLogs.slice(logPage * 10, logPage * 10 + 10).map((l: R) => <tr key={l.id}>
            <td>{dateStr(l.created_at)}</td><td>{l.action}</td><td><StatusChip status={l.status === "ok" ? "active" : "failed"} /></td>
            <td className="small muted">{l.detail}</td></tr>)}</tbody></table></div>)}
      <Pager page={logPage} setPage={setLogPage} total={(data.providerLogs ?? []).length} />
    </Collapsible>
  </div>);
}

function Services({ data, run, err }: { data: R; run: Run; err: (e: unknown) => void }) {
  const empty = { serviceId: "", name: "", categoryId: "", description: "", rate: "", cost: "", min: "100", max: "100000", avgTime: "", kind: "standard", packages: "", status: "active", serviceType: "default", refillEnabled: true, cancelEnabled: true, dripEnabled: true, fulfillment: "manual", providerId: "", providerServiceId: "", icon: "star", iconUrl: "", userFriendly: false,
    deliveryMode: "inventory", deliveryItem: "", deliveryWebhookUrl: "", deliveryWebhookSecret: "", deliveryWebhookNotify: false, showStock: true, inventoryItems: "" };
  const [stockSvc, setStockSvc] = useState<R | null>(null);
  const [form, setForm] = useState<R>(empty);
  const [catName, setCatName] = useState("");
  const [markup, setMarkup] = useState(String(Number(data.tenant.markup_pct ?? 30)));
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0); const [selected, setSelected] = useState<string[]>([]);
  const [bulkMarkup, setBulkMarkup] = useState("30"); const [bulkCategory, setBulkCategory] = useState("");
  const [selectedCats, setSelectedCats] = useState<string[]>([]);
  const [calcMarkup, setCalcMarkup] = useState("30");
  const act = async (b: R, m: string) => { try { await run(b, m); return true; } catch (e) { err(e); return false; } };
  const services: R[] = (data.services ?? []).filter((s: R) => `${s.name} ${s.category}`.toLowerCase().includes(search.toLowerCase()));
  return (<div style={{ display: "grid", gap: 16 }}>
    <PageHead title="Services" desc="What customers can buy. Import from a provider or add your own."
      action={<AddGate label="+ Add service" title={form.serviceId ? "Edit service" : "Add a service"} forceOpen={Boolean(form.serviceId)}>
      <form onSubmit={async (e) => {
        e.preventDefault();
        if (await act({ action: "a.service-save", ...form }, form.serviceId ? "Service updated." : "Service added.")) setForm(empty);
      }}>
        <div className="soc-tabs" role="tablist" aria-label="Service kind" style={{ marginBottom: 16 }}>
          <button type="button" role="tab" aria-selected={form.kind !== "custom"}
            className={form.kind !== "custom" ? "on" : ""}
            onClick={() => setForm({ ...form, kind: "standard" })}>SMM service</button>
          <button type="button" role="tab" aria-selected={form.kind === "custom"}
            className={form.kind === "custom" ? "on" : ""}
            onClick={() => setForm({ ...form, kind: "custom", fulfillment: "manual" })}>Digital goods</button>
          <button type="button" role="tab" aria-selected={form.kind === "auto"}
            className={form.kind === "auto" ? "on" : ""}
            onClick={() => setForm({ ...form, kind: "auto", fulfillment: "manual", min: "1", max: "10" })}>Auto delivery</button>
        </div>
        {form.kind === "auto" && <div style={{ marginBottom: 14 }}>
          <p className="small muted" style={{ marginTop: 0 }}>Accounts, codes, keys, links — delivered to the buyer instantly after payment, shown in their order. Price is per item.</p>
          <div className="soc-radio-grid" role="radiogroup" aria-label="Delivery mode" style={{ marginBottom: 14 }}>
            {([["inventory", "Stock items", "Paste items, one per line. Each buyer gets the next unused item."],
               ["unlimited", "Unlimited", "The same item text goes to every buyer. Never runs out."],
               ["webhook", "Webhook", "We POST each order to your URL and deliver its response."]] as [string, string, string][]).map(([mode, label, hint]) => (
              <button key={mode} type="button" role="radio" aria-checked={form.deliveryMode === mode}
                className={`soc-radio${form.deliveryMode === mode ? " on" : ""}`}
                onClick={() => setForm({ ...form, deliveryMode: mode })}>
                <span className="soc-radio-dot" aria-hidden />
                <span><strong>{label}</strong><small>{hint}</small></span>
              </button>))}
          </div>
          {form.deliveryMode === "inventory" && <Field label={form.serviceId ? "Add stock items (one per line)" : "Stock items (one per line)"}
            hint="Example: email:password or a licence code per line. Sold items are never sent twice. Manage remaining stock anytime with the Stock button.">
            <textarea className="input" name="inventoryItems" rows={6} value={form.inventoryItems}
              onChange={(e) => setForm({ ...form, inventoryItems: e.target.value })}
              placeholder={"account1@mail.com:pass123\naccount2@mail.com:pass456…"} /></Field>}
          {form.deliveryMode === "unlimited" && <Field label="Item delivered to every buyer"
            hint="Same text for everyone — a download link, invite link, shared code…">
            <textarea className="input" name="deliveryItem" rows={3} required value={form.deliveryItem}
              onChange={(e) => setForm({ ...form, deliveryItem: e.target.value })}
              placeholder="https://… or the code / instructions…" /></Field>}
          {(form.deliveryMode === "webhook" || form.deliveryWebhookNotify) && <>
            <Field label="Delivery webhook URL"
              hint={form.deliveryMode === "webhook"
                ? "We POST {order_id, quantity, customer_email, …} as JSON. Reply with {\"items\":[\"...\"]} or plain text, one item per line. If it fails, the buyer is refunded automatically."
                : "We POST each delivered order here as JSON (with delivered_items) so your system knows."}>
              <input className="input" name="deliveryWebhookUrl" type="url" required={form.deliveryMode === "webhook"}
                value={form.deliveryWebhookUrl} placeholder="https://your-server.com/deliver…"
                onChange={(e) => setForm({ ...form, deliveryWebhookUrl: e.target.value })} /></Field>
            <Field label="Webhook secret (optional)"
              hint="Sent as X-Delivery-Secret + HMAC signature header. Stored encrypted, never shown again. Blank keeps the saved secret.">
              <input className="input" name="deliveryWebhookSecret" type="password" autoComplete="new-password"
                value={form.deliveryWebhookSecret} placeholder="••••••••"
                onChange={(e) => setForm({ ...form, deliveryWebhookSecret: e.target.value })} /></Field>
          </>}
          {form.deliveryMode !== "webhook" && <SwitchRow label="Also notify my webhook on each delivery"
            hint="POST the order + delivered items to your URL after delivery."
            checked={Boolean(form.deliveryWebhookNotify)}
            onChange={(v) => setForm({ ...form, deliveryWebhookNotify: v })} />}
          {form.deliveryMode === "inventory" && <SwitchRow label="Show stock count to customers"
            hint="Buyers see “X in stock” / “Out of stock”. Off hides the number."
            checked={form.showStock !== false}
            onChange={(v) => setForm({ ...form, showStock: v })} />}
        </div>}
        {form.kind !== "custom" && form.kind !== "auto" && <>
          <div className="soc-radio-grid" role="radiogroup" aria-label="Fulfilment" style={{ marginBottom: 14 }}>
            <button type="button" role="radio" aria-checked={form.fulfillment === "provider"}
              className={`soc-radio${form.fulfillment === "provider" ? " on" : ""}`}
              onClick={() => setForm({ ...form, fulfillment: "provider" })}>
              <span className="soc-radio-dot" aria-hidden />
              <span><strong>Provider</strong><small>Orders are sent automatically to a connected provider API.</small></span>
            </button>
            <button type="button" role="radio" aria-checked={form.fulfillment === "manual"}
              className={`soc-radio${form.fulfillment === "manual" ? " on" : ""}`}
              onClick={() => setForm({ ...form, fulfillment: "manual" })}>
              <span className="soc-radio-dot" aria-hidden />
              <span><strong>Manual</strong><small>You deliver orders yourself and mark them completed.</small></span>
            </button>
          </div>
          {form.fulfillment === "provider" && <div className="grid grid-2">
            <Field label="Provider"><select className="input" name="providerId" value={form.providerId}
              onChange={(e) => setForm({ ...form, providerId: e.target.value })}>
              <option value="">Select provider…</option>
              {(data.providers ?? []).map((pr: R) => <option key={pr.id} value={pr.id}>{pr.name}</option>)}
            </select></Field>
            <Field label="Service Id"><input className="input" name="providerServiceId" inputMode="numeric"
              value={form.providerServiceId} placeholder="Provider's service ID…"
              onChange={(e) => setForm({ ...form, providerServiceId: e.target.value })} /></Field>
          </div>}
        </>}
        <Field label="Icon" hint="Pick an icon, or upload your own — uploads go to your Library.">
          <div className="soc-icon-pick" role="radiogroup" aria-label="Service icon">
            {([["camera", <Camera key="Camera" size={20} aria-hidden />], ["music", <Music2 key="Music2" size={20} aria-hidden />],
              ["play", <Play key="Play" size={20} aria-hidden />], ["like", <ThumbsUp key="ThumbsUp" size={20} aria-hidden />],
              ["heart", <Heart key="Heart" size={20} aria-hidden />], ["star", <Star key="Star" size={20} aria-hidden />],
              ["users", <Users key="Users" size={20} aria-hidden />], ["eye", <Eye key="Eye" size={20} aria-hidden />],
              ["chat", <MessageCircle key="MessageCircle" size={20} aria-hidden />], ["globe", <Globe key="Globe" size={20} aria-hidden />]] as [string, React.ReactNode][]).map(([key, icon]) => (
              <button key={key} type="button" role="radio" aria-checked={!form.iconUrl && form.icon === key} aria-label={`${key} icon`}
                className={!form.iconUrl && form.icon === key ? "on" : ""} onClick={() => setForm({ ...form, icon: key, iconUrl: "" })}>{icon}</button>
            ))}
            {form.iconUrl
              ? <button type="button" role="radio" aria-checked aria-label="Custom uploaded icon" className="on"
                  title="Custom icon — tap to remove" onClick={() => setForm({ ...form, iconUrl: "" })}>
                  <img src={form.iconUrl} alt="" /></button>
              : <label className="soc-icon-upload" style={{ display: "grid", placeItems: "center", gap: 2, aspectRatio: "1", minHeight: 46, borderRadius: 14, border: "1.5px dashed var(--line)", cursor: "pointer", padding: 4 }}>
                  <Upload size={18} aria-hidden /> Custom
                  <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif" hidden aria-label="Upload custom icon"
                    onChange={async (e) => {
                      const file = e.target.files?.[0]; if (!file) return;
                      if (file.size > 512 * 1024) { err(new Error("Icon must be under 512 KB.")); return; }
                      try {
                        const dataUrl = await new Promise<string>((resolve, reject) => {
                          const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = reject; r.readAsDataURL(file);
                        });
                        const res = await action({ action: "a.media-upload", slug: data.tenant.slug, dataUrl, kind: "icon", name: file.name });
                        setForm({ ...form, iconUrl: res.url });
                      } catch (ex) { err(ex); }
                    }} />
                </label>}
          </div>
        </Field>
        <Field label="Service name"><input className="input" name="name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Instagram Followers — Real-looking…" /></Field>
        <div className="grid grid-2">
          <Field label="Service type"><select className="input" name="serviceType" value={form.serviceType} onChange={(e) => setForm({ ...form, serviceType: e.target.value })}>
            <option value="default">Default</option><option value="package">Package</option>
            <option value="subscription">Subscription</option><option value="custom">Custom</option></select></Field>
          <Field label="Category"><select className="input" name="categoryId" value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })}>
            <option value="">No category</option>
            {(data.categories ?? []).map((c: R) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        </div>
        <Field label="Description"><textarea className="input" name="description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="What the customer gets, speed, refill terms…" /></Field>
        <SwitchRow label="User-friendly name" hint="Show a short, simple name to customers instead of the provider's technical title."
          checked={Boolean(form.userFriendly)} onChange={(v) => setForm({ ...form, userFriendly: v })} />
        {form.kind === "custom"
          ? <Field label="Packages (shown to customer)"><input className="input" name="packages" value={form.packages} onChange={(e) => setForm({ ...form, packages: e.target.value })} placeholder="Basic: … | Standard: … | Premium: …" /></Field>
          : <div className="grid grid-2">
              <Field label={form.kind === "auto" ? "Min items per order" : "Min quantity"}><input className="input" name="min" inputMode="numeric" value={form.min} onChange={(e) => setForm({ ...form, min: e.target.value })} /></Field>
              <Field label={form.kind === "auto" ? "Max items per order" : "Max quantity"}><input className="input" name="max" inputMode="numeric" value={form.max} onChange={(e) => setForm({ ...form, max: e.target.value })} /></Field>
            </div>}
        <div className="grid grid-2">
          <Field label={form.kind === "custom" ? "Fixed price" : form.kind === "auto" ? "Price per item" : "Price per 1000"}>
            <MoneyInput name="rate" required value={String(form.rate ?? "")} placeholder="0.00"
              onChange={(v) => setForm({ ...form, rate: v })} />
          </Field>
          <Field label={form.kind === "auto" ? "Your cost per item" : "Your cost per 1000"}>
            <MoneyInput name="cost" value={String(form.cost ?? "")} placeholder="0.00"
              onChange={(v) => setForm({ ...form, cost: v })} />
          </Field>
        </div>
        <Field label="Average start time"><input className="input" name="avgTime" value={form.avgTime} onChange={(e) => setForm({ ...form, avgTime: e.target.value })} placeholder="0–1 hour…" /></Field>
        <div className="card card-flat" style={{ padding: 14, marginBottom: 14 }}>
          <strong className="small">Live profit calculator ({form.kind === "auto" ? "per item" : "per 1000"})</strong>
          <div className="row" style={{ marginTop: 8 }}>
            <span className="small muted">Cost {money(form.cost || 0)} · Sell {money(form.rate || 0)} ·
              Profit <strong style={{ color: "var(--green)" }}>{money(Number(form.rate || 0) - Number(form.cost || 0))}</strong>
              {Number(form.cost) > 0 && ` · margin ${(((Number(form.rate || 0) - Number(form.cost || 0)) / Number(form.cost)) * 100).toFixed(1)}%`}</span>
          </div>
          <div className="row" style={{ marginTop: 8 }}>
            <input className="input" style={{ width: 110, minHeight: 42 }} name="calcMarkup" aria-label="Markup percent" inputMode="decimal"
              value={calcMarkup} onChange={(e) => setCalcMarkup(e.target.value)} />
            <button type="button" className="btn btn-sm" onClick={() => {
              const cost = Number(form.cost || 0);
              if (cost > 0) setForm({ ...form, rate: (cost * (1 + Number(calcMarkup || 0) / 100)).toFixed(4) });
            }}>Set price = cost + {calcMarkup}%</button>
          </div>
        </div>
        <Field label="Status"><select className="input" name="status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
          <option value="active">Active</option><option value="disabled">Disabled</option></select></Field>
        {form.kind !== "auto" && <div style={{ display: "grid", gap: 2, marginBottom: 14 }}>
          <SwitchRow label="Refill allowed" checked={Boolean(form.refillEnabled)}
            onChange={(v) => setForm({ ...form, refillEnabled: v })} />
          <SwitchRow label="Cancel allowed" checked={Boolean(form.cancelEnabled)}
            onChange={(v) => setForm({ ...form, cancelEnabled: v })} />
          <SwitchRow label="Drip-feed allowed" checked={Boolean(form.dripEnabled)}
            onChange={(v) => setForm({ ...form, dripEnabled: v })} />
        </div>}
        <button className="btn btn-primary" style={{ width: "100%", minHeight: 56, fontSize: "1.02rem" }}>
          {form.serviceId ? "Save service" : "Create service"}</button>
        {form.serviceId && <button type="button" className="btn" style={{ width: "100%", marginTop: 10 }} onClick={() => setForm(empty)}>Cancel edit</button>}
      </form></AddGate>} />
      <Collapsible title="Categories" summary={`${(data.categories ?? []).length} categories`}>
        <form onSubmit={async (e) => { e.preventDefault(); if (await act({ action: "a.category-add", name: catName }, "Category added.")) setCatName(""); }}>
          <div className="cat-list">
            {(data.categories ?? []).map((c: R, i: number) => {
              const count = (data.services ?? []).filter((x: R) => x.category_id === c.id).length;
              const move = (dir: number) => { const ids = data.categories.map((x: R) => x.id);
                [ids[i + dir], ids[i]] = [ids[i], ids[i + dir]];
                void act({ action: "a.category-reorder", categoryIds: ids }, "Category order saved."); };
              return (
              <div key={c.id} className="cat-row">
                <input type="checkbox" aria-label={`Select category ${c.name}`} checked={selectedCats.includes(c.id)}
                  onChange={() => setSelectedCats(selectedCats.includes(c.id) ? selectedCats.filter((x) => x !== c.id) : [...selectedCats, c.id])} />
                <span className="cat-ic" aria-hidden>
                  {c.icon_url ? <img src={c.icon_url} alt="" /> : <Layers size={18} aria-hidden />}
                </span>
                <span className="cat-main">
                  <strong>{c.name}</strong>
                  <small>{count} service{count === 1 ? "" : "s"}</small>
                </span>
                <ActionMenu label={`Actions for category ${c.name}`}>
                  <button type="button" className="btn btn-sm" disabled={i === 0} onClick={() => move(-1)}>Move up</button>
                  <button type="button" className="btn btn-sm" disabled={i === data.categories.length - 1} onClick={() => move(1)}>Move down</button>
                  <span onClick={(e) => e.stopPropagation()}>
                    <ImageUpload slug={data.tenant.slug} kind="icon" label="Change icon" value=""
                      onChange={(url) => { if (url) void act({ action: "a.category-icon", categoryId: c.id, iconUrl: url }, "Category icon saved."); }} />
                  </span>
                  <button type="button" className="btn btn-sm btn-danger"
                    onClick={() => void askConfirm(`Delete category "${c.name}"? Its services keep working without a category.`).then(ok => { if (ok) void act({ action: "a.category-delete", categoryId: c.id }, "Category deleted."); })}>Delete category</button>
                  <button type="button" className="btn btn-sm btn-danger"
                    onClick={() => void askConfirm(`Delete category "${c.name}" AND all its services? This cannot be undone.`).then(ok => { if (ok) void act({ action: "a.category-delete", categoryId: c.id, deleteServices: true }, "Category and its services deleted."); })}>Delete + its services</button>
                </ActionMenu>
              </div>);
            })}
            {(data.categories ?? []).length === 0 && <p className="muted small" style={{ margin: 0 }}>No categories yet — add your first one below.</p>}
          </div>
          {selectedCats.length > 0 && <div className="toast" style={{ marginBottom: 12 }}>
            <strong>{selectedCats.length} categories selected.</strong>
            <div className="row" style={{ marginTop: 8 }}>
              <button type="button" className="btn btn-sm btn-danger" onClick={() => void askConfirm(`Delete ${selectedCats.length} categories? Their services keep working without a category.`).then(async ok => { if (ok && await act({ action: "a.categories-bulk-delete", categoryIds: selectedCats }, "Categories deleted.")) setSelectedCats([]); })}>Delete categories</button>
              <button type="button" className="btn btn-sm btn-danger" onClick={() => void askConfirm(`Delete ${selectedCats.length} categories AND all their services? This cannot be undone.`).then(async ok => { if (ok && await act({ action: "a.categories-bulk-delete", categoryIds: selectedCats, deleteServices: true }, "Categories and services deleted.")) setSelectedCats([]); })}>Delete + services</button>
              <button type="button" className="btn btn-sm" onClick={() => setSelectedCats([])}>Clear</button>
            </div></div>}
          <div className="row"><input className="input" style={{ flex: 1, minWidth: 160 }} name="category" value={catName} onChange={(e) => setCatName(e.target.value)} placeholder="New category…" required />
            <button className="btn">Add</button></div>
        </form>
      </Collapsible>
      <Collapsible title="Bulk markup" summary="Re-price every service with a cost">
        <div>
          <p className="muted small">Re-price every service that has a cost: selling price = cost × (1 + markup%).</p>
          <div className="row">
            <input className="input" style={{ width: 110 }} name="markup" aria-label="Markup percent" inputMode="decimal" value={markup} onChange={(e) => setMarkup(e.target.value)} />
            <button className="btn" onClick={() => void askConfirm(`Apply ${markup}% markup to all services with a cost?`).then(ok => { if (ok) void act({ action: "a.bulk-markup", markup: Number(markup) }, "Prices updated."); })}>Apply to all</button>
          </div>
        </div>
      </Collapsible>
    <div className="card">
      <div className="grid grid-2">
        <SearchField label="Search services" value={search} onChange={(v) => { setSearch(v); setPage(0); }} placeholder="Service or category…" />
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
          <button className="btn btn-sm btn-danger" onClick={() => void askConfirm(`Delete ${selected.length} selected services? This cannot be undone.`).then(async ok => { if (ok && await act({ action: "a.services-bulk", serviceIds: selected, bulkAction: "delete" }, "Selected services deleted.")) setSelected([]); })}>Delete selected</button>
          <button className="btn btn-sm" onClick={() => setSelected([])}>Clear</button>
        </div>
      </div>}
      {services.length === 0 ? <Empty title="No services yet." body="Import from a provider or add one above." /> : (<>
        <label className="row small" style={{ gap: 8, marginBottom: 10, cursor: "pointer" }}>
          <input type="checkbox" aria-label="Select all services on this page"
            checked={services.slice(page * 10, page * 10 + 10).every((s) => selected.includes(s.id))}
            onChange={(e) => { const pageIds = services.slice(page * 10, page * 10 + 10).map((s) => s.id);
              setSelected(e.target.checked ? [...new Set([...selected, ...pageIds])] : selected.filter((x) => !pageIds.includes(x))); }} />
          Select all on this page ({services.length} services)
        </label>
        <div className="svc-cards">{services.slice(page * 10, page * 10 + 10).map((s) => (
          <article key={s.id} className="svc-card">
            <div className="svc-card-head">
              <input type="checkbox" aria-label={`Select ${s.name}`} checked={selected.includes(s.id)}
                onChange={() => setSelected(selected.includes(s.id) ? selected.filter((x) => x !== s.id) : [...selected, s.id])} />
              <strong className="svc-card-name">{s.name}</strong>
              <StatusChip status={s.status} />
            </div>
            <div className="small muted svc-card-meta">{s.category || "No category"} · {s.kind === "auto" ? `auto delivery · ${s.delivery_mode || "inventory"}` : (s.service_type || s.kind)}
              {s.provider_service_id ? ` · provider #${s.provider_service_id}` : ""}
              {s.kind === "auto" && (s.delivery_mode || "inventory") === "inventory"
                ? ` · ${Number(s.stock_count ?? 0)} in stock · ${Number(s.delivered_count ?? 0)} delivered` : ""}
              {s.kind === "auto" && s.delivery_mode === "unlimited" ? " · unlimited" : ""}
              {s.refill_enabled ? " · refill" : ""}{s.cancel_enabled ? " · cancel" : ""}{s.drip_enabled ? " · drip" : ""}</div>
            <div className="svc-card-stats tnum">
              <span><span className="muted small">{s.kind === "auto" ? "Price / item" : s.kind === "custom" ? "Fixed price" : "Price / 1000"}</span><strong>{money(s.rate_per_1000)}</strong></span>
              <span><span className="muted small">Cost</span><strong>{money(s.cost_per_1000)}</strong></span>
              <span><span className="muted small">Profit</span><strong style={{ color: "var(--green)" }}>{money(Number(s.rate_per_1000) - Number(s.cost_per_1000))}</strong></span>
              <span><span className="muted small">Min–Max</span><strong>{s.min_qty}–{s.max_qty}</strong></span>
            </div>
            <div className="row svc-card-actions">
              <button className="btn btn-sm" onClick={() => setForm({ serviceId: s.id, name: s.name, categoryId: s.category_id || "", description: s.description || "", rate: String(s.rate_per_1000), cost: String(s.cost_per_1000), min: String(s.min_qty), max: String(s.max_qty), avgTime: s.avg_time || "", kind: s.kind, packages: s.packages || "", status: s.status, serviceType: s.service_type || "default", refillEnabled: s.refill_enabled !== false, cancelEnabled: s.cancel_enabled !== false, dripEnabled: s.drip_enabled !== false, fulfillment: s.provider_id ? "provider" : "manual", providerId: s.provider_id || "", providerServiceId: s.provider_service_id ? String(s.provider_service_id) : "", icon: s.icon || "star", iconUrl: s.icon_url || "", userFriendly: Boolean(s.user_friendly),
                deliveryMode: s.delivery_mode || "inventory", deliveryItem: s.delivery_item || "", deliveryWebhookUrl: s.delivery_webhook_url || "", deliveryWebhookSecret: "", deliveryWebhookNotify: Boolean(s.delivery_webhook_notify), showStock: s.show_stock !== false, inventoryItems: "" })}>Edit</button>
              {s.kind === "auto" && (s.delivery_mode || "inventory") === "inventory" &&
                <button className="btn btn-sm" onClick={() => setStockSvc(s)}>Stock ({Number(s.stock_count ?? 0)})</button>}
              {s.status === "active"
                ? <button className="btn btn-sm" onClick={() => act({ action: "a.service-toggle", serviceId: s.id, status: "disabled" }, "Service hidden from customers.")}>Disable</button>
                : <button className="btn btn-sm" onClick={() => act({ action: "a.service-toggle", serviceId: s.id, status: "active" }, "Service is live again.")}>Enable</button>}
              <button className="btn btn-sm btn-danger" onClick={() => void askConfirm(`Delete service "${s.name}"? This cannot be undone.`).then(ok => { if (ok) void act({ action: "a.service-delete", serviceId: s.id }, "Service deleted."); })}>Delete</button>
            </div>
          </article>))}
        </div>
      </>)}
      <Pager page={page} setPage={setPage} total={services.length} />
    </div>
    {stockSvc && <StockPopup svc={stockSvc} run={run} err={err} onClose={() => setStockSvc(null)} />}
  </div>);
}

/** Inventory manager popup: remaining stock (10/page), add items one per
 *  line, remove unsold items, delivered history. Nothing open by default —
 *  it only opens from the Stock button on an auto-delivery service. */
function StockPopup({ svc, run, err, onClose }: { svc: R; run: Run; err: (e: unknown) => void; onClose: () => void }) {
  const [tab, setTab] = useState<"available" | "delivered">("available");
  const [page, setPage] = useState(0);
  const [items, setItems] = useState<R[]>([]);
  const [counts, setCounts] = useState<R>({ available: Number(svc.stock_count ?? 0), delivered: Number(svc.delivered_count ?? 0) });
  const [total, setTotal] = useState(Number(svc.stock_count ?? 0));
  const [paste, setPaste] = useState("");
  const [busy, setBusy] = useState(false);
  const load = async (nextTab = tab, nextPage = page) => {
    try {
      const r = await run({ action: "a.inventory-list", serviceId: svc.id, status: nextTab, page: nextPage });
      setItems(r.items ?? []); setCounts(r.counts ?? counts); setTotal(Number(r.total ?? 0));
    } catch (e) { err(e); }
  };
  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const r = await run({ action: "a.inventory-list", serviceId: svc.id, status: tab, page });
        if (!live) return;
        setItems(r.items ?? []); setCounts(r.counts ?? {}); setTotal(Number(r.total ?? 0));
      } catch (e) { if (live) err(e); }
    })();
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, page]);
  return <Modal title={`Stock — ${svc.name}`} onClose={onClose}>
    <p className="small muted" style={{ marginTop: 0 }}>
      <strong>{Number(counts.available ?? 0)} in stock</strong> · {Number(counts.delivered ?? 0)} delivered.
      Buyers get the next unused item instantly after payment; sold items are never sent twice.</p>
    <form onSubmit={async (e) => {
      e.preventDefault(); setBusy(true);
      try {
        const r = await run({ action: "a.inventory-add", serviceId: svc.id, items: paste },
          "Stock added.");
        setPaste(""); setCounts(r.counts ?? counts); setTab("available"); setPage(0); await load("available", 0);
      } catch (ex) { err(ex); } finally { setBusy(false); }
    }}>
      <Field label="Add items (one per line)">
        <textarea className="input" name="stockItems" rows={5} value={paste} required
          onChange={(e) => setPaste(e.target.value)}
          placeholder={"account1@mail.com:pass123\nCODE-XXXX-YYYY…"} /></Field>
      <button className="btn btn-primary" disabled={busy} style={{ width: "100%", marginBottom: 16 }}>
        {busy ? "Adding…" : "Add to stock"}</button>
    </form>
    <div className="row" role="tablist" aria-label="Stock status" style={{ marginBottom: 10 }}>
      {(["available", "delivered"] as const).map((st) => (
        <button key={st} type="button" role="tab" aria-selected={tab === st}
          className={`btn btn-sm${tab === st ? " btn-primary" : ""}`}
          onClick={() => { setTab(st); setPage(0); }}>
          {st === "available" ? `Remaining (${Number(counts.available ?? 0)})` : `Delivered (${Number(counts.delivered ?? 0)})`}
        </button>))}
      {tab === "available" && Number(counts.available ?? 0) > 0 &&
        <button type="button" className="btn btn-sm btn-danger" onClick={() => void askConfirm(
          `Remove ALL ${counts.available} remaining items from stock? Delivered history stays.`).then(async (ok) => {
          if (!ok) return;
          try { const r = await run({ action: "a.inventory-clear", serviceId: svc.id }, "Stock cleared.");
            setCounts(r.counts ?? counts); setPage(0); await load("available", 0); } catch (e) { err(e); }
        })}>Remove all remaining</button>}
    </div>
    {items.length === 0
      ? <Empty title={tab === "available" ? "Out of stock." : "Nothing delivered yet."}
          body={tab === "available" ? "Add items above — customers see Out of stock until then." : undefined} />
      : <div style={{ display: "grid", gap: 6 }}>{items.map((it) => (
          <div key={it.id} className="spread" style={{ borderBottom: "1px solid var(--line)", padding: "6px 0", gap: 8 }}>
            <code className="small" style={{ overflowWrap: "anywhere" }}>{it.item}</code>
            <span className="row" style={{ flexShrink: 0 }}>
              <CopyBtn text={String(it.item)} />
              {tab === "available" && <button type="button" className="btn btn-sm btn-danger" aria-label="Remove item"
                onClick={async () => {
                  try { const r = await run({ action: "a.inventory-remove", itemId: it.id }, "Item removed.");
                    setCounts(r.counts ?? counts); await load(tab, page); } catch (e) { err(e); }
                }}>Remove</button>}
            </span>
          </div>))}</div>}
    <Pager page={page} setPage={setPage} total={total} />
  </Modal>;
}


function Library({ data, run, err, slug }: { data: R; run: Run; err: (e: unknown) => void; slug: string }) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const media: R[] = (data.media ?? []).filter((m: R) =>
    `${m.name} ${m.kind}`.toLowerCase().includes(search.toLowerCase()));
  const del = async (m: R) => {
    if (!await askConfirm(`Delete "${m.name}" from your Library?`)) return;
    try {
      const r = await run({ action: "a.media-delete", mediaId: m.id });
      if (r && r.ok === false && Array.isArray(r.inUse) && r.inUse.length) {
        if (await askConfirm(`This image is in use (${r.inUse.join(", ")}). Delete anyway? Those places will show a broken image until you pick another.`))
          await run({ action: "a.media-delete", mediaId: m.id, force: true }, "Image deleted from Library.");
      }
    } catch (e) { err(e); }
  };
  return (<div style={{ display: "grid", gap: 16 }}>
    <PageHead title="Library" desc="Every image you upload — logos, favicon, custom icons, payment logos and covers — is saved here."
      action={<ImageUpload slug={slug} kind="image" label="Upload image" value=""
        onChange={(url) => { if (url) void run({ action: "a.media-list-refresh" }, "Image added to Library."); }} />} />
    <SearchField label="Search library" value={search} onChange={(v) => { setSearch(v); setPage(0); }} placeholder="Image name…" />
    {media.length === 0
      ? <Empty title="No uploaded images yet." body="Upload a logo, icon or any image and it will appear here." />
      : <div className="lib-grid">
          {media.slice(page * 24, page * 24 + 24).map((m: R) => (
            <article key={m.id} className="lib-card">
              <div className="lib-thumb"><img src={m.url} alt={m.name} loading="lazy" /></div>
              <div className="lib-name" title={m.name}>{m.name}</div>
              <div className="small muted">{String(m.kind || "image")} · {dateStr(m.created_at)}</div>
              <div className="row" style={{ gap: 6 }}>
                <CopyBtn text={`${typeof location !== "undefined" ? location.origin : ""}${m.url}`} label="Copy URL" />
                <button type="button" className="btn btn-sm btn-danger" onClick={() => void del(m)}>
                  <Trash2 size={14} aria-hidden /> Delete</button>
              </div>
            </article>))}
        </div>}
    <Pager page={page} setPage={setPage} total={media.length} />
  </div>);
}

function Coupons({ data, run, err }: { data: R; run: Run; err: (e: unknown) => void }) {
  const empty = { code: "", kind: "balance", amount: "1", percent: "0", minAmount: "0", expiresAt: "", maxUses: "100", maxPerUser: "1", firstDepositOnly: false };
  const [form, setForm] = useState<R>(empty);
  const act = async (b: R, m: string) => { try { await run(b, m); return true; } catch (e) { err(e); return false; } };
  const [page, setPage] = useState(0);
  return (<div style={{ display: "grid", gap: 16 }}>
    <PageHead title="Promocodes" desc="Balance coupons and deposit bonuses for your customers."
      action={<AddGate label="+ Create promocode" title="Create promocode">
    <form onSubmit={async (e) => {
      e.preventDefault();
      if (await act({ action: "a.coupon-add", ...form, amount: Number(form.amount), percent: Number(form.percent),
        minAmount: Number(form.minAmount), maxUses: Number(form.maxUses), maxPerUser: Number(form.maxPerUser),
        expiresAt: form.expiresAt ? new Date(form.expiresAt).toISOString() : "" }, "Promocode created.")) setForm(empty);
    }} style={{ display: "grid", gap: 14 }}>
      <Field label="Promo code">
        <div className="row" style={{ gap: 8 }}>
          <input className="input" name="code" spellCheck={false} required value={form.code} style={{ flex: 1, textTransform: "uppercase", letterSpacing: 1 }}
            onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "") })} placeholder="EID2026…" />
          <button type="button" className="btn" onClick={() => setForm({ ...form,
            code: Array.from({ length: 8 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 32)]).join("") })}>Generate</button>
        </div></Field>
      <Field label="Type">
        <div className="grid grid-2" style={{ gap: 10 }} role="radiogroup" aria-label="Promocode type">
          {([["balance", "Balance coupon", "Credits wallet when redeemed in Add funds"],
             ["deposit_bonus", "Deposit bonus", "Entered during Add funds, credits on approval"]] as const).map(([kind, label, hint]) => (
            <button key={kind} type="button" role="radio" aria-checked={form.kind === kind}
              className="int-card" style={form.kind === kind ? { outline: "2px solid var(--accent, #2563eb)" } : undefined}
              onClick={() => setForm({ ...form, kind })}>
              <strong>{label}</strong><span className="small muted">{hint}</span>
            </button>
          ))}
        </div></Field>
      <div className="grid grid-2">
        <Field label={form.kind === "deposit_bonus" ? "Fixed bonus ($, 0 = use %)" : "Amount ($)"}>
          <MoneyInput name="amount" value={String(form.amount ?? "")} onChange={(v) => setForm({ ...form, amount: v })} /></Field>
        {form.kind === "deposit_bonus" && <Field label="Bonus % of deposit">
          <input className="input" name="percent" inputMode="decimal" value={form.percent} onChange={(e) => setForm({ ...form, percent: e.target.value })} /></Field>}
        <Field label="Minimum deposit ($)" hint="0 = no minimum">
          <MoneyInput name="minAmount" value={String(form.minAmount ?? "")} onChange={(v) => setForm({ ...form, minAmount: v })} /></Field>
        <Field label="Expiry date" hint="Blank = never expires">
          <input className="input" type="datetime-local" name="expiresAt" value={form.expiresAt} onChange={(e) => setForm({ ...form, expiresAt: e.target.value })} /></Field>
        <Field label="Max total uses"><input className="input" name="maxUses" inputMode="numeric" value={form.maxUses} onChange={(e) => setForm({ ...form, maxUses: e.target.value })} /></Field>
        <Field label="Max uses per user"><input className="input" name="maxPerUser" inputMode="numeric" value={form.maxPerUser} onChange={(e) => setForm({ ...form, maxPerUser: e.target.value })} /></Field>
      </div>
      <SwitchRow label="First deposit only" hint="Only customers who have never deposited can use this code."
        checked={Boolean(form.firstDepositOnly)} onChange={(v) => setForm({ ...form, firstDepositOnly: v })} />
      <p className="small muted" style={{ margin: 0 }}>
        {form.code ? <><code>{form.code}</code> gives </> : "This code gives "}
        {form.kind === "deposit_bonus"
          ? (Number(form.percent) > 0 ? `${form.percent}% bonus on deposits` : `${money(form.amount || 0)} bonus on deposits`)
          : `${money(form.amount || 0)} balance`}
        {Number(form.minAmount) > 0 ? ` on deposits of ${money(form.minAmount)}+` : ""}, up to {form.maxUses || "∞"} uses
        ({form.maxPerUser || 1} per user){form.expiresAt ? `, expires ${form.expiresAt.replace("T", " ")}` : ""}.
      </p>
      <button className="btn btn-primary" style={{ width: "100%", minHeight: 50 }}>Create promocode</button>
    </form></AddGate>} />
    <div className="card">
      {(data.coupons ?? []).length === 0 ? <Empty title="No promocodes yet." body="Tap + Create promocode to make your first coupon." /> : (data.coupons as R[]).slice(page * 10, page * 10 + 10).map((c: R) => (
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
      <Pager page={page} setPage={setPage} total={(data.coupons ?? []).length} />
    </div>
  </div>);
}

function Tickets({ data, run, err, slug, reload }: {
  data: R; run: Run; err: (e: unknown) => void; slug: string; reload: () => Promise<void>;
}) {
  const [replies, setReplies] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState("all"); const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const [lastSync, setLastSync] = useState("");
  const [newIds, setNewIds] = useState<Set<string>>(new Set());
  const seenRef = useRef<Set<string> | null>(null);
  const msgs: R[] = data.ticketMessages ?? [];
  const act = async (b: R, m: string) => { try { await run(b, m); } catch (e) { err(e); } };
  // Live updates: poll a.poll every 5s, then refresh admin data in place (no page reload).
  useEffect(() => {
    let alive = true;
    const tick = async () => {
      try { await action({ action: "a.poll", slug }); } catch { /* reload below still refreshes */ }
      if (!alive) return;
      try { await reload(); if (alive) setLastSync(new Date().toLocaleTimeString("en-GB")); } catch { /* keep last data */ }
    };
    const id = setInterval(() => { void tick(); }, 5000);
    return () => { alive = false; clearInterval(id); };
  }, [slug, reload]);
  // Highlight customer messages that arrive after first render.
  useEffect(() => {
    const ids = msgs.map((m) => String(m.id));
    if (seenRef.current === null) { seenRef.current = new Set(ids); return; }
    const fresh = msgs.filter((m) => !seenRef.current!.has(String(m.id)) && m.author_role !== "admin");
    ids.forEach((id) => seenRef.current!.add(id));
    if (fresh.length) setNewIds((prev) => new Set([...prev, ...fresh.map((m) => String(m.id))]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [msgs.map((m) => String(m.id)).join(",")]);
  const allTickets: R[] = data.tickets ?? [];
  const solved = (t: R) => t.status === "solved" || t.status === "closed" || t.status === "recovered";
  const stats = data.ticketStats ?? {};
  const statCards: [string, number][] = [
    ["Total tickets", Number(stats.total ?? allTickets.length)],
    ["Pending", Number(stats.pending ?? allTickets.filter((t) => !solved(t)).length)],
    ["Recovered (Solved)", Number(stats.recovered ?? allTickets.filter(solved).length)],
  ];
  const tickets: R[] = allTickets.filter((t: R) =>
    (filter === "all" || t.status === filter || t.priority === filter || t.category === filter
      || (filter === "pending" && !solved(t)) || (filter === "solved" && solved(t))) &&
    `${t.subject} ${t.customer_email}`.toLowerCase().includes(search.toLowerCase()));
  return (<div style={{ display: "grid", gap: 14 }}>
    <div className="grid grid-3">
      {statCards.map(([k, v]) => (
        <div key={k} className="card"><div className="small muted">{k}</div><div className="stat-num">{v}</div></div>
      ))}
    </div>
    <div className="card"><div className="grid grid-2">
      <Field label="Search tickets"><input className="input" name="search" value={search} onChange={(e) => { setSearch(e.target.value); setPage(0); }} placeholder="Subject or customer…" /></Field>
      <Field label="Filter"><select className="input" name="filter" value={filter} onChange={(e) => { setFilter(e.target.value); setPage(0); }}>
        <option value="all">All tickets</option><option value="pending">Pending</option><option value="open">Open</option>
        <option value="answered">Answered</option><option value="solved">Recovered (Solved)</option>
        <option value="urgent">Urgent</option><option value="high">High priority</option>
        <option value="order">Order</option><option value="payment">Payment</option><option value="account">Account</option>
      </select></Field>
    </div>
    <p className="small muted" style={{ margin: "10px 0 0" }} role="status">
      <span aria-hidden>●</span> Live — new messages appear automatically every 5 seconds{lastSync ? ` · last checked ${lastSync}` : ""}.</p></div>
    {tickets.length === 0 ? <div className="card"><Empty title="No tickets here." body="Customer support requests appear here." /></div> :
    tickets.slice(page * 10, page * 10 + 10).map((t: R) => {
      const thread = msgs.filter((m) => m.ticket_id === t.id);
      const hasNew = thread.some((m) => newIds.has(String(m.id)));
      const open = openId === String(t.id);
      const toggle = () => setOpenId(open ? null : String(t.id));
      return (
      <article key={t.id} className="card" style={hasNew ? { outline: "2px solid var(--accent)" } : undefined}>
        <div className="spread" role="button" tabIndex={0} aria-expanded={open} onClick={toggle}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } }}
          style={{ cursor: "pointer" }}>
          <div><strong>{t.subject}</strong>{hasNew && <span className="chip chip-accent" style={{ marginLeft: 8 }}>New message</span>}
          <div className="small muted">{t.customer_email} · {dateStr(t.created_at)} · {thread.length} message{thread.length === 1 ? "" : "s"}</div></div>
          <span className="row"><span className="chip">{t.category || "general"}</span>
            <span className="chip">{t.priority || "normal"}</span><StatusChip status={solved(t) ? "solved" : t.status} />
            <button type="button" className="btn btn-sm" aria-expanded={open}
              onClick={(e) => { e.stopPropagation(); toggle(); }}>{open ? "Close chat" : "Open chat"}</button></span></div>
        {open && <>
        <div aria-live="polite" ref={(el) => { if (el && hasNew) el.scrollTop = el.scrollHeight; }}
          style={{ display: "grid", gap: 10, margin: "12px 0", padding: 14, borderRadius: 18,
            background: "var(--paper)", border: "1px solid var(--line)", maxHeight: 440, overflowY: "auto" }}>
          {thread.map((m) => {
            const mine = m.author_role === "admin"; // support = right, customer = left
            const isNew = newIds.has(String(m.id));
            return (
            <div key={m.id} style={{ display: "flex", gap: 8, alignItems: "flex-end",
              flexDirection: mine ? "row-reverse" : "row" }}>
              <span aria-hidden style={{ flex: "0 0 auto", width: 30, height: 30, borderRadius: "50%",
                display: "grid", placeItems: "center", fontSize: 12, fontWeight: 800,
                background: mine ? "var(--accent)" : "var(--surface2)", color: mine ? "var(--accent-ink)" : "var(--ink)",
                border: "1px solid var(--line)" }}>{mine ? "S" : String(t.customer_email || "C").slice(0, 1).toUpperCase()}</span>
              <div style={{ maxWidth: "78%", padding: "9px 13px",
                borderRadius: mine ? "18px 18px 4px 18px" : "18px 18px 18px 4px",
                background: mine ? "var(--accent)" : "var(--surface)",
                color: mine ? "var(--accent-ink)" : "var(--ink)",
                border: mine ? "none" : "1px solid var(--line)",
                boxShadow: "0 1px 2px rgba(0,0,0,.08)",
                outline: isNew ? "2px solid var(--accent)" : "none", textAlign: "start" }}>
                <div className="small" style={{ opacity: 0.85, fontWeight: 700 }}>
                  {mine ? "Support (you)" : "Customer"} · {dateStr(m.created_at)}
                  {isNew && <span className="chip chip-accent" style={{ marginLeft: 6 }}>New</span>}</div>
                <div style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", marginTop: 2 }}>{m.body}</div>
              </div>
            </div>);
          })}
          {thread.length === 0 && <p className="small muted" style={{ margin: 0 }}>No messages yet.</p>}
        </div>
        {!solved(t) ? <>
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
            <input className="input" style={{ flex: 1, minWidth: 200, borderRadius: 999 }} name="reply" aria-label="Reply" required value={replies[t.id] || ""}
              onChange={(e) => setReplies({ ...replies, [t.id]: e.target.value })} placeholder="Type a message…" />
            <button className="btn btn-primary">Send</button>
            <button type="button" className="btn" onClick={() => act({ action: "a.ticket-solved", ticketId: t.id }, "Ticket marked solved (recovered).")}>Mark solved</button>
          </form>
        </> : <div className="row">
          <span className="chip chip-ok">Recovered (Solved)</span>
          <button type="button" className="btn" onClick={() => act({ action: "a.ticket-reopen", ticketId: t.id }, "Ticket reopened.")}>Reopen</button>
        </div>}
        </>}
      </article>);
    })}
    <Pager page={page} setPage={setPage} total={tickets.length} />
  </div>);
}
/** Status discount system (SocPanel-style): name, icon upload, expenses
 *  from-to, discount %. Customer status is automatic by total spent. */
function StatusManager({ data, run, err }: { data: R; run: Run; err: (e: unknown) => void }) {
  const [statuses, setStatuses] = useState<R[]>(data.customerStatuses ?? []);
  const [form, setForm] = useState({ id: "", name: "", iconUrl: "", expensesFrom: "0", expensesTo: "", discountPct: "0" });
  const [editTick, setEditTick] = useState(0);
  const [page, setPage] = useState(0);
  const act = async (b: R, m: string) => {
    try { const r = await run(b); if (r.statuses) setStatuses(r.statuses); notify(m); return true; }
    catch (e) { err(e); return false; }
  };
  return (<section className="card" style={{ display: "grid", gap: 12 }}>
    <div className="spread"><div>
      <strong>Customer statuses</strong>
      <p className="small muted" style={{ margin: "4px 0 0" }}>Like Bronze / Silver / Gold. A customer's status is automatic from their total spent (expenses), and its discount applies on new orders.</p>
    </div>
    <AddGate label="+ Add status" title={form.id ? "Edit status" : "Add status"} openSignal={editTick}>
      <form onSubmit={async (e) => {
        e.preventDefault();
        if (await act({ action: "a.status-save", ...form,
          expensesFrom: Number(form.expensesFrom), expensesTo: form.expensesTo === "" ? null : Number(form.expensesTo),
          discountPct: Number(form.discountPct) }, "Status saved."))
          setForm({ id: "", name: "", iconUrl: "", expensesFrom: "0", expensesTo: "", discountPct: "0" });
      }} style={{ display: "grid", gap: 10 }}>
        <Field label="Status name"><input className="input" name="name" required value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Gold…" /></Field>
        <Field label="Status icon (upload from device)">
          <ImageUpload slug={data.tenant.slug} kind="status icon" value={form.iconUrl}
            onChange={(url) => setForm({ ...form, iconUrl: url })} label="Upload icon" /></Field>
        <div className="grid grid-3">
          <Field label="Expenses from ($)"><input className="input" name="expensesFrom" inputMode="decimal" required
            value={form.expensesFrom} onChange={(e) => setForm({ ...form, expensesFrom: e.target.value })} /></Field>
          <Field label="Expenses to ($)" hint="Blank = no upper limit">
            <input className="input" name="expensesTo" inputMode="decimal"
              value={form.expensesTo} onChange={(e) => setForm({ ...form, expensesTo: e.target.value })} /></Field>
          <Field label="Discount %"><input className="input" name="discountPct" inputMode="decimal" required
            value={form.discountPct} onChange={(e) => setForm({ ...form, discountPct: e.target.value })} /></Field>
        </div>
        <button className="btn btn-primary">Save status</button>
      </form>
    </AddGate></div>
    {statuses.length === 0 ? <Empty title="No statuses yet." body="Add your first status, e.g. Bronze from $0 with 0%, Silver from $100 with 5%." />
      : statuses.slice(page * 10, page * 10 + 10).map((st: R) => (
        <div key={st.id} className="spread" style={{ borderBottom: "1px solid var(--line)", padding: "10px 0" }}>
          <span className="row" style={{ gap: 10 }}>
            {st.icon_url ? <img src={st.icon_url} alt="" style={{ width: 34, height: 34, objectFit: "contain", borderRadius: 8 }} />
              : <span className="soc-rank top">{String(st.name || "?").slice(0, 1)}</span>}
            <span><strong>{st.name}</strong>
              <span className="small muted" style={{ display: "block" }}>
                Expenses {money(st.expenses_from)} – {st.expenses_to === null || st.expenses_to === undefined ? "∞" : money(st.expenses_to)} · {Number(st.discount_pct)}% discount</span></span>
          </span>
          <span className="row">
            <button type="button" className="btn btn-sm" onClick={() => {
              setForm({ id: st.id, name: st.name, iconUrl: st.icon_url || "",
                expensesFrom: String(st.expenses_from ?? 0),
                expensesTo: st.expenses_to === null || st.expenses_to === undefined ? "" : String(st.expenses_to),
                discountPct: String(st.discount_pct ?? 0) });
              setEditTick((x) => x + 1);
            }}>Edit</button>
            <button type="button" className="btn btn-sm btn-danger"
              onClick={() => void askConfirm(`Delete status ${st.name}?`).then((ok) => {
                if (ok) void act({ action: "a.status-delete", id: st.id }, "Status deleted."); })}>Delete</button>
          </span>
        </div>))}
    <Pager page={page} setPage={setPage} total={statuses.length} />
  </section>);
}

/** Affiliate withdrawal requests waiting for admin approval. */
function AffiliateWithdrawalsAdmin({ data, run, err }: { data: R; run: Run; err: (e: unknown) => void }) {
  const [rows, setRows] = useState<R[]>(data.affiliateWithdrawals ?? []);
  const [page, setPage] = useState(0);
  const decide = async (w: R, approve: boolean) => {
    try {
      const r = await run({ action: "a.affiliate-withdrawal-decide", id: w.id, approve });
      setRows((x) => x.map((y) => y.id === w.id ? { ...y, status: r.withdrawal?.status ?? (approve ? "approved" : "rejected") } : y));
      notify(approve ? "Withdrawal approved." : "Withdrawal rejected and refunded to affiliate balance.");
    } catch (e) { err(e); }
  };
  if (!rows.length) return null;
  return (<section className="card" style={{ display: "grid", gap: 8 }}>
    <strong>Withdrawal requests</strong>
    {rows.slice(page * 10, page * 10 + 10).map((w: R) => (
      <div key={w.id} className="spread" style={{ borderBottom: "1px solid var(--line)", padding: "10px 0" }}>
        <div><strong>{money(w.amount)}</strong> <StatusChip status={w.status} />
          <div className="small muted">{w.customer_name || w.customer_email} · {w.payout_system}
            {w.details ? ` · ${w.details}` : ""} · {dateStr(w.created_at)}</div></div>
        {w.status === "pending" && <div className="row">
          <button type="button" className="btn btn-sm btn-primary" onClick={() => void decide(w, true)}>Approve</button>
          <button type="button" className="btn btn-sm btn-danger" onClick={() => void decide(w, false)}>Reject</button>
        </div>}
      </div>))}
    <Pager page={page} setPage={setPage} total={rows.length} />
  </section>);
}

function Settings({ data, run, err, ok, go }: { data: R; run: Run; err: (e: unknown) => void; ok: (t: string) => void; go: (t: string) => void }) {
  const t = data.tenant;
  const { raw, cfg: cfg0 } = readSvcSettings(t);
  const [form, setForm] = useState({
    name: t.name, logoText: t.logo_text || "", logoUrl: t.logo_url || "", faviconUrl: t.favicon_url || "",
    seoTitle: t.seo_title || "", seoDescription: t.seo_description || "", seoKeywords: t.seo_keywords || "",
    ogImageUrl: t.og_image_url || "", supportEmail: t.support_email || "",
    announcement: t.announcement || "", paymentDetails: t.payment_details || "",
    language: t.language || "en", currency: t.currency || "USD", timezone: t.timezone || "Asia/Karachi",
    minDeposit: String(Number(t.min_deposit ?? 1)), markupPct: String(Number(t.markup_pct ?? 30)),
    guestOrderEnabled: Boolean(t.guest_order_enabled),
    registrationEnabled: t.registration_enabled !== false,
    maintenanceMode: Boolean(t.maintenance_mode), maintenanceMessage: t.maintenance_message || "",
    referralBonusPct: String(Number(t.referral_bonus_pct ?? 0)),
    lowBalanceThreshold: String(Number(t.low_balance_threshold ?? 2)),
  });
  const [cfg, setCfg] = useState<SvcCfg>(cfg0);
  const [busy, setBusy] = useState(false);
  const [section, setSection] = useState<string | null>(null);
  const set = (k: string, v: string | boolean) => setForm((f) => ({ ...f, [k]: v }));
  const setC = (patch: Partial<SvcCfg>) => setCfg((c) => ({ ...c, ...patch }));
  const saveGeneral = async (message = "General settings saved.") => {
    // Logo, logo text, favicon and OG image are free on every plan — always send form values.
    await run({ action: "a.settings", theme: themeBySlug(t.theme).slug, accent: t.accent, whatsapp: t.whatsapp, telegram: t.telegram, ...form }, message);
  };
  const saveSvc = async (message: string) => {
    await run({ action: "a.service-settings", settings: svcPayload(raw, cfg) }, message);
  };
  const save = async (fn: () => Promise<void>) => {
    setBusy(true);
    try { await fn(); } catch (ex) { err(ex); } finally { setBusy(false); }
  };
  const saveBtn = (label: string, fn: () => Promise<void>) => (
    <div className="save-bar"><BusyBtn busy={busy} busyLabel="Processing Request" onClick={() => save(fn)}>{label}</BusyBtn></div>
  );
  const topUsers: R[] = (data.topUsers ?? [...(data.customers ?? [])]
    .sort((a: R, b: R) => Number(b.spent ?? 0) - Number(a.spent ?? 0)).slice(0, 10));
  const titles: Record<string, string> = {
    identity: "Panel identity", selling: "Selling rules", registration: "Registration & maintenance",
    language: "Language & timezone", fields: "Custom Registration Fields", currency: "Currency",
    services: "Services settings", fast: "Fast order", discount: "Discount system",
    affiliate: "Affiliate system", top10: "Top-10 users", meta: "Meta data", security: "Security — IP / country blacklist",
  };
  if (!section) return (<div>
    <SubHead title="General settings" onBack={() => go("control")} />
    <h3 className="soc-section">Registration</h3>
    <div className="soc-list">
      <SettingRow icon={<FileText key="FileText" size={20} aria-hidden />} color="#2563eb" title="Custom Registration Fields"
        sub="Extra fields customers fill when signing up" onClick={() => setSection("fields")} />
      <SettingRow icon={<Users key="Users" size={20} aria-hidden />} color="#0891b2" title="Registration & maintenance"
        sub={form.maintenanceMode ? "Maintenance ON" : form.registrationEnabled ? "Registration open" : "Registration closed"}
        onClick={() => setSection("registration")} />
    </div>
    <h3 className="soc-section">Extra features</h3>
    <div className="soc-list">
      <SettingRow icon={<CircleDollarSign size={20} aria-hidden />} color="#16a34a" title="Currency"
        sub={`Display: ${cfg.displayCurrencies.join(", ")}`}
        right={<span className="chip chip-accent">{form.currency}</span>} onClick={() => setSection("currency")} />
      <SettingRow icon={<SlidersHorizontal size={20} aria-hidden />} color="#7c3aed" title="Services settings"
        sub="Packages, drip-feed, API page, auto-cancel" onClick={() => setSection("services")} />
      <SettingRow icon={<Zap size={20} aria-hidden />} color="#ea580c" title="Fast order"
        sub={cfg.fastOrderEnabled ? "On — quick order shortcut for customers" : "Off"}
        right={<span className={`chip ${cfg.fastOrderEnabled ? "chip-ok" : ""}`}>{cfg.fastOrderEnabled ? "On" : "Off"}</span>}
        onClick={() => setSection("fast")} />
      <SettingRow icon={<BadgePercent size={20} aria-hidden />} color="#db2777" title="Discount system"
        sub={cfg.discountEnabled ? `${cfg.discountTiers.length} tier${cfg.discountTiers.length === 1 ? "" : "s"} by total spent` : "Off"}
        right={<span className={`chip ${cfg.discountEnabled ? "chip-ok" : ""}`}>{cfg.discountEnabled ? "On" : "Off"}</span>}
        onClick={() => setSection("discount")} />
      <SettingRow icon={<Users key="Users" size={20} aria-hidden />} color="#0d9488" title="Affiliate system"
        sub={cfg.affiliateEnabled ? `On — ${form.referralBonusPct}% of referred deposits` : "Off"}
        right={<span className={`chip ${cfg.affiliateEnabled ? "chip-ok" : ""}`}>{cfg.affiliateEnabled ? "On" : "Off"}</span>}
        onClick={() => setSection("affiliate")} />
      <SettingRow icon={<Trophy size={20} aria-hidden />} color="#ca8a04" title="Top-10 users"
        sub={cfg.top10Enabled ? "Leaderboard shown to customers" : "Off"}
        right={<span className={`chip ${cfg.top10Enabled ? "chip-ok" : ""}`}>{cfg.top10Enabled ? "On" : "Off"}</span>}
        onClick={() => setSection("top10")} />
      <SettingRow icon={<Globe key="Globe" size={20} aria-hidden />} color="#4f46e5" title="Meta data"
        sub={form.seoTitle || "SEO title, description, keywords"} onClick={() => setSection("meta")} />
      <SettingRow icon={<Ban size={20} aria-hidden />} color="#dc2626" title="Security — IP / country blacklist"
        sub={isPremiumTenant(t) ? "Block countries and IP addresses" : "Premium feature"}
        right={isPremiumTenant(t) ? undefined : <span className="chip"><Lock size={12} aria-hidden /> Premium</span>}
        onClick={() => setSection("security")} />
    </div>
    <h3 className="soc-section">Panel</h3>
    <div className="soc-list">
      <SettingRow icon={<Store size={20} aria-hidden />} color="#0284c7" title="Panel identity"
        sub={`${form.name} · ${t.address}`} onClick={() => setSection("identity")} />
      <SettingRow icon={<Wallet key="Wallet" size={20} aria-hidden />} color="#65a30d" title="Selling rules"
        sub={`Min deposit $${form.minDeposit} · markup ${form.markupPct}%`} onClick={() => setSection("selling")} />
      <SettingRow icon={<Languages key="Languages" size={20} aria-hidden />} color="#c026d3" title="Language & timezone"
        sub={`${form.language.toUpperCase()} · ${form.timezone}`} onClick={() => setSection("language")} />
    </div>
  </div>);
  return (<div style={{ display: "grid", gap: 14 }}>
    <SubHead title={titles[section] ?? "General settings"} onBack={() => setSection(null)} />
    {section === "fields" && <RegistrationFields data={data} run={run} err={err} />}
    {section === "identity" && <><section className="card" style={{ display: "grid", gap: 6 }}>
      <div className="grid grid-2">
        <Field label="Panel name"><input className="input" name="name" required value={form.name} onChange={(e) => set("name", e.target.value)} /></Field>
        <Field label="Panel address"><input className="input" value={t.address} disabled /></Field>
        <Field label="Support email"><input className="input" type="email" name="supportEmail" value={form.supportEmail} onChange={(e) => set("supportEmail", e.target.value)} placeholder="support@yourpanel.com" /></Field>
      </div>
      <div className="grid grid-2">
          <Field label="Logo text (shown next to logo)"><input className="input" name="logoText" value={form.logoText} onChange={(e) => set("logoText", e.target.value)} placeholder={t.name} /></Field>
          <Field label="Website logo"><ImageUpload slug={t.slug} value={form.logoUrl} onChange={(url) => set("logoUrl", url)} kind="logo" label="Upload logo" /></Field>
          <Field label="Favicon (browser tab icon)"><ImageUpload slug={t.slug} value={form.faviconUrl} onChange={(url) => set("faviconUrl", url)} kind="favicon" label="Upload favicon" /></Field>
        </div>
      <WatermarkRow data={data} go={go} />
    </section>{saveBtn("Save", () => saveGeneral())}</>}
    {section === "selling" && <><section className="card" style={{ display: "grid", gap: 6 }}>
      <div className="grid grid-2">
        <Field label="Minimum deposit"><MoneyInput name="minDeposit" value={String(form.minDeposit ?? "")} onChange={(v) => set("minDeposit", v)} /></Field>
        <Field label="Default service markup % (provider import)"><input className="input" name="markupPct" inputMode="decimal" value={form.markupPct} onChange={(e) => set("markupPct", e.target.value)} /></Field>
        <Field label="Low platform-wallet warning below"><MoneyInput name="lowBalanceThreshold" value={String(form.lowBalanceThreshold ?? "")} onChange={(v) => set("lowBalanceThreshold", v)} /></Field>
      </div>
      <SwitchRow label="Fast / guest order" hint="Customers can pay first on the landing page; their account is created automatically."
        checked={form.guestOrderEnabled} onChange={(v) => set("guestOrderEnabled", v)} />
      <Field label="Announcement banner (shown to customers)"><textarea className="input" name="announcement" value={form.announcement} onChange={(e) => set("announcement", e.target.value)} /></Field>
      <Field label="Payment details (shown on Add funds)" hint="Your payment details. Customers pay you directly, then submit proof.">
        <textarea className="input" name="paymentDetails" value={form.paymentDetails} onChange={(e) => set("paymentDetails", e.target.value)} /></Field>
    </section>{saveBtn("Save", () => saveGeneral())}</>}
    {section === "registration" && <><section className="card" style={{ display: "grid", gap: 6 }}>
      <SwitchRow label="Registration open" hint="New customers can create an account on your panel. Turn off to stop new signups (existing customers keep working)."
        checked={form.registrationEnabled} onChange={(v) => set("registrationEnabled", v)} />
      <SwitchRow label="Maintenance mode" hint="New signups are blocked with your message below. Use it while you change prices or providers."
        checked={form.maintenanceMode} onChange={(v) => set("maintenanceMode", v)} />
      <Field label="Maintenance message"><input className="input" name="maintenanceMessage" value={form.maintenanceMessage}
        onChange={(e) => set("maintenanceMessage", e.target.value)} placeholder="We are updating prices — back in 1 hour." /></Field>
    </section>{saveBtn("Save", () => saveGeneral())}</>}
    {section === "language" && <><section className="card" style={{ display: "grid", gap: 6 }}>
      <div className="grid grid-2">
        <Field label="Panel language"><select className="input" name="language" value={form.language} onChange={(e) => set("language", e.target.value)}>
          {LANGUAGES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select></Field>
        <Field label="Timezone"><select className="input" name="timezone" value={form.timezone} onChange={(e) => set("timezone", e.target.value)}>
          {TIMEZONES.map((z) => <option key={z} value={z}>{z}</option>)}</select></Field>
      </div>
      <p className="small muted" style={{ margin: 0 }}>Panel direction switches to RTL for Urdu/Arabic. Currency lives in the Currency section.</p>
    </section>{saveBtn("Save", () => saveGeneral())}</>}
    {section === "currency" && <><section className="card" style={{ display: "grid", gap: 14 }}>
      <Field label="Default currency" hint="The currency customers see first. Wallet accounting always stays in USD; prices convert at live rates.">
        <select className="input" name="currency" value={form.currency} onChange={(e) => {
          set("currency", e.target.value);
          if (!cfg.displayCurrencies.includes(e.target.value))
            setC({ displayCurrencies: [...cfg.displayCurrencies, e.target.value] });
        }}>
          {CURRENCY_OPTIONS.map(([c, name]) => <option key={c} value={c}>{c} — {name}</option>)}
        </select></Field>
      <div>
        <strong className="small">Display currencies customers can pick</strong>
        <p className="small muted" style={{ margin: "4px 0 10px" }}>USD is always available. Tap to add or remove.</p>
        <div className="row">
          {CURRENCY_OPTIONS.map(([c]) => {
            const on = cfg.displayCurrencies.includes(c);
            return <button key={c} type="button" aria-pressed={on} disabled={c === "USD"}
              className={`soc-chip-toggle${on ? " on" : ""}`}
              onClick={() => setC({ displayCurrencies: on
                ? cfg.displayCurrencies.filter((x) => x !== c)
                : [...cfg.displayCurrencies, c] })}>{c}</button>;
          })}
        </div>
      </div>
    </section>{saveBtn("Save currency", async () => { await saveGeneral("Currency saved."); await saveSvc("Display currencies saved."); })}</>}
    {section === "services" && <><section className="card" style={{ display: "grid", gap: 4 }}>
      <SwitchRow label="Cancel failed orders automatically" hint="When a provider rejects/fails an order, cancel it and refund the customer without waiting for you."
        checked={cfg.cancelFailedAuto} onChange={(v) => setC({ cancelFailedAuto: v })} />
      <SwitchRow label="Drip-feed orders" hint="Customers can split an order into runs over time (e.g. 100 per day)."
        checked={cfg.dripFeedEnabled} onChange={(v) => setC({ dripFeedEnabled: v })} />
      <SwitchRow label="Average completion time" hint="Show each service's average completion/start time on the order form and service list."
        checked={cfg.avgTimeEnabled} onChange={(v) => setC({ avgTimeEnabled: v })} />
      <SwitchRow label="Show API page" hint="Customers see the API page with their key and docs. Turn off to hide reseller API access."
        checked={cfg.showApiPage} onChange={(v) => setC({ showApiPage: v })} />
      <SwitchRow label="Multiple order page" hint="Customers can place several orders at once, one per line (mass order)."
        checked={cfg.multipleOrderPage} onChange={(v) => setC({ multipleOrderPage: v })} />
      <SwitchRow label="Form packages automatically" hint="Show the five quantity packages below as quick-pick buttons on the order form."
        checked={cfg.formPackagesAuto} onChange={(v) => setC({ formPackagesAuto: v })} />
      <div className="grid grid-3" style={{ marginTop: 14 }}>
        {cfg.packageQuantities.map((q, i) => (
          <Field key={i} label={`Package ${i + 1}`}>
            <input className="input" name={`package${i + 1}`} inputMode="numeric" value={String(q)}
              onChange={(e) => setC({ packageQuantities: cfg.packageQuantities.map((x, j) =>
                j === i ? Math.max(0, Math.round(Number(e.target.value.replace(/[^0-9]/g, "")) || 0)) : x) })} />
          </Field>
        ))}
        <Field label="Default package">
          <select className="input" name="defaultQuantity" value={String(cfg.defaultQuantity)}
            onChange={(e) => setC({ defaultQuantity: Number(e.target.value) })}>
            {cfg.packageQuantities.map((q, i) => <option key={i} value={q}>Package {i + 1} — {q.toLocaleString()}</option>)}
          </select>
        </Field>
      </div>
    </section>{saveBtn("Save services settings", () => saveSvc("Services settings saved."))}</>}
    {section === "fast" && <><section className="card" style={{ display: "grid", gap: 4 }}>
      <SwitchRow label="Fast order" hint="Adds a Fast order shortcut in the customer panel: pick a service, paste the link, confirm — minimal fields, quantity pre-filled with your default package."
        checked={cfg.fastOrderEnabled} onChange={(v) => setC({ fastOrderEnabled: v })} />
      <p className="muted small" style={{ margin: "10px 0 0" }}>
        Fast order is for logged-in customers who order often. The separate
        “Fast / guest order” in Selling rules lets visitors pay on the landing page before registering.
      </p>
    </section>{saveBtn("Save", () => saveSvc("Fast order setting saved."))}</>}
    {section === "discount" && <><section className="card" style={{ display: "grid", gap: 12 }}>
      <SwitchRow label="Discount system" hint="Customers automatically get a discount on new orders once their total spent reaches a tier."
        checked={cfg.discountEnabled} onChange={(v) => setC({ discountEnabled: v })} />
      {cfg.discountTiers.map((tier, i) => (
        <div key={i} className="row" style={{ alignItems: "end" }}>
          <Field label="Spent at least">
            <MoneyInput value={String(tier.spent ?? "")} style={{ width: 170 }} ariaLabel="Spent at least"
              onChange={(v) => setC({ discountTiers: cfg.discountTiers.map((x, j) => j === i ? { ...x, spent: v } : x) })} />
          </Field>
          <Field label="Discount %">
            <input className="input" style={{ width: 120 }} inputMode="decimal" value={tier.pct}
              onChange={(e) => setC({ discountTiers: cfg.discountTiers.map((x, j) => j === i ? { ...x, pct: e.target.value } : x) })} />
          </Field>
          <span className="small muted" style={{ marginBottom: 26 }}>spent ≥ {money(tier.spent || 0)} → {tier.pct || "0"}% off</span>
          <button type="button" className="btn btn-sm btn-danger" style={{ marginBottom: 14 }}
            onClick={() => setC({ discountTiers: cfg.discountTiers.filter((_, j) => j !== i) })}>Remove</button>
        </div>
      ))}
      <button type="button" className="btn" onClick={() =>
        setC({ discountTiers: [...cfg.discountTiers, { spent: "", pct: "" }] })}>+ Add tier</button>
      <p className="small muted" style={{ margin: 0 }}>Example: spent ≥ {money(100)} → 5% off, spent ≥ {money(500)} → 10% off. The highest tier a customer reaches applies.</p>
    </section>{saveBtn("Save discount system", () => saveSvc("Discount system saved."))}
    <StatusManager data={data} run={run} err={err} /></>}
    {section === "affiliate" && <><section className="card" style={{ display: "grid", gap: 12 }}>
      <SwitchRow label="Affiliate system" hint="On by default. Customers get a referral link and earn a bonus when people they invite deposit. Turn off to hide Affiliate in the user panel."
        checked={cfg.affiliateEnabled} onChange={(v) => setC({ affiliateEnabled: v })} />
      <Field label="Referral bonus % of deposits" hint="Added to the referrer's affiliate balance exactly once per approved deposit.">
        <input className="input" name="referralBonusPct" inputMode="decimal" value={form.referralBonusPct}
          onChange={(e) => set("referralBonusPct", e.target.value)} /></Field>
      <SwitchRow label="Balance withdrawing" hint="Customers can request withdrawal of their affiliate balance. You approve each request below."
        checked={cfg.affiliateWithdrawEnabled} onChange={(v) => setC({ affiliateWithdrawEnabled: v })} />
      <Field label="Minimum withdrawal amount ($)">
        <input className="input" name="affiliateMinWithdrawal" inputMode="decimal" value={cfg.affiliateMinWithdrawal}
          onChange={(e) => setC({ affiliateMinWithdrawal: e.target.value })} /></Field>
      <Field label="Payout systems" hint="Systems customers can choose when withdrawing. Panel balance credits their wallet on approval; others you pay outside and then approve.">
        <div className="grid grid-2" style={{ gap: 8 }}>
          {["Panel balance", "Bank transfer", "PayPal", "Crypto (USDT)", "JazzCash", "Easypaisa"].map((sys) => (
            <label key={sys} className="row small">
              <input type="checkbox" checked={cfg.affiliatePayoutSystems.includes(sys)}
                onChange={(e) => setC({ affiliatePayoutSystems: e.target.checked
                  ? [...cfg.affiliatePayoutSystems, sys]
                  : cfg.affiliatePayoutSystems.filter((x) => x !== sys) })} /> {sys}
            </label>
          ))}
        </div></Field>
      <div style={{ display: "grid", gap: 10 }}>
        <strong className="small">Promo materials for users</strong>
        <p className="small muted" style={{ margin: 0 }}>Ready-to-copy texts shown in the user Affiliate page. Use {"{link}"} — it is replaced with each customer's referral link. Leave empty for the built-in templates.</p>
        {cfg.affiliatePromoMaterials.map((m, i) => (
          <div key={i} style={{ display: "grid", gap: 8 }}>
            <input className="input" name={`promoTitle${i}`} value={m.title} placeholder="Template title…"
              onChange={(e) => setC({ affiliatePromoMaterials: cfg.affiliatePromoMaterials.map((x, j) => j === i ? { ...x, title: e.target.value } : x) })} />
            <textarea className="input" name={`promoBody${i}`} value={m.body} placeholder="Join with my link {link} …"
              onChange={(e) => setC({ affiliatePromoMaterials: cfg.affiliatePromoMaterials.map((x, j) => j === i ? { ...x, body: e.target.value } : x) })} />
            <button type="button" className="btn btn-sm btn-danger" style={{ justifySelf: "start" }}
              onClick={() => setC({ affiliatePromoMaterials: cfg.affiliatePromoMaterials.filter((_, j) => j !== i) })}>Remove template</button>
          </div>
        ))}
        <button type="button" className="btn" style={{ justifySelf: "start" }}
          onClick={() => setC({ affiliatePromoMaterials: [...cfg.affiliatePromoMaterials, { title: "", body: "" }] })}>+ Add promo template</button>
      </div>
    </section>{saveBtn("Save affiliate system", async () => { await saveGeneral("Referral bonus saved."); await saveSvc("Affiliate system saved."); })}
    <AffiliateWithdrawalsAdmin data={data} run={run} err={err} /></>}
    {section === "top10" && <><section className="card" style={{ display: "grid", gap: 12 }}>
      <SwitchRow label="Top-10 users" hint="Show a leaderboard of your top 10 customers in the user panel."
        checked={cfg.top10Enabled} onChange={(v) => setC({ top10Enabled: v })} />
      <Field label="Sort top users by">
        <select className="input" name="top10Sort" value={cfg.top10Sort}
          onChange={(e) => setC({ top10Sort: e.target.value })}>
          <option value="payments">Total payments (deposits)</option>
          <option value="spent">Total spent on orders</option>
          <option value="orders">Number of orders</option>
        </select></Field>
      <SwitchRow label="Prizes" hint="Show prize money for 1st–5th place on the leaderboard. Prizes are display only — pay winners yourself (e.g. wallet adjustment)."
        checked={cfg.top10PrizesEnabled} onChange={(v) => setC({ top10PrizesEnabled: v })} />
      {cfg.top10PrizesEnabled && <div className="grid grid-3">
        {cfg.top10Prizes.map((prize, i) => (
          <Field key={i} label={`${["1st", "2nd", "3rd", "4th", "5th"][i]} place prize ($)`}>
            <input className="input" name={`top10Prize${i + 1}`} inputMode="decimal" value={prize}
              onChange={(e) => setC({ top10Prizes: cfg.top10Prizes.map((x, j) => j === i ? e.target.value : x) })} />
          </Field>
        ))}
      </div>}
      <div>
        <strong className="small">Preview</strong>
        {topUsers.length === 0 ? <Empty title="No customers yet." />
          : topUsers.slice(0, 10).map((u: R, i: number) => (
            <div key={u.id ?? i} className="spread" style={{ borderBottom: "1px solid var(--line)", padding: "10px 0" }}>
              <span className="row"><span className={`soc-rank${i < 3 ? " top" : ""}`}>{i + 1}</span>
                <strong>{u.name || u.email}</strong>
                {cfg.top10PrizesEnabled && i < 5 && Number(cfg.top10Prizes[i]) > 0 &&
                  <span className="chip chip-accent">Prize {money(cfg.top10Prizes[i])}</span>}</span>
              <span className="small muted tnum">Payments {money(u.payments ?? 0)} · Spent {money(u.spent ?? 0)} · {u.orders ?? u.orders_count ?? 0} orders</span>
            </div>))}
      </div>
    </section>{saveBtn("Save", () => saveSvc("Top-10 setting saved."))}</>}
    {section === "meta" && <><section className="card" style={{ display: "grid", gap: 6 }}>
      <p className="muted small" style={{ margin: 0 }}>How your panel appears on Google, WhatsApp and Facebook when shared. Blank = smart defaults.</p>
      <Field label="Meta title"><input className="input" name="seoTitle" value={form.seoTitle} onChange={(e) => set("seoTitle", e.target.value)} placeholder={`${t.name} — Cheap SMM Panel | Followers, Likes, Views`} /></Field>
      <Field label="Meta description"><textarea className="input" name="seoDescription" value={form.seoDescription} onChange={(e) => set("seoDescription", e.target.value)} placeholder="Buy Instagram followers, TikTok views and YouTube subscribers at honest prices…" /></Field>
      <div className="grid grid-2">
        <Field label="Meta keywords"><input className="input" name="seoKeywords" value={form.seoKeywords} onChange={(e) => set("seoKeywords", e.target.value)} placeholder="smm panel, instagram followers, tiktok views" /></Field>
        <Field label="Share image (OG image)"><ImageUpload slug={t.slug} value={form.ogImageUrl} onChange={(url) => set("ogImageUrl", url)} kind="share image" label="Upload share image" /></Field>
      </div>
    </section>{saveBtn("Save meta data", () => saveGeneral("Meta data saved."))}</>}
    {section === "security" && <IpBlacklist data={data} run={run} err={err} />}
  </div>);
}

function IpBlacklist({ data, run, err }: { data: R; run: Run; err: (e: unknown) => void }) {
  const t = data.tenant;
  const saved = parseJsonish<R>(t.ip_blacklist ?? data.ipBlacklist, {});
  const list = (v: unknown): string => Array.isArray(v) ? v.join(", ")
    : String(v ?? "");
  const [countries, setCountries] = useState(list(saved.countries ?? t.blacklisted_countries ?? t.blocked_countries));
  const [ips, setIps] = useState(list(saved.ips ?? t.blacklisted_ips ?? t.blocked_ips));
  const [busy, setBusy] = useState(false);
  const split = (v: string) => [...new Set(v.split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean))];
  return (<section className="card" style={{ display: "grid", gap: 12 }}>
    <div><h3 style={{ fontSize: "1.15rem", margin: 0 }}>IP / country blacklist</h3>
      <p className="muted small" style={{ margin: "4px 0 0" }}>Blocked countries and IP addresses cannot register or order on your panel. Leave blank to block nobody.</p></div>
    <PremiumLock data={data} run={run} err={err} title="IP / country blacklist">
      <div style={{ display: "grid", gap: 6 }}>
        <Field label="Blocked countries (2-letter codes)" hint="Comma separated, for example: PK, IN, BD">
          <input className="input" name="countries" value={countries} spellCheck={false}
            onChange={(e) => setCountries(e.target.value.toUpperCase())} placeholder="PK, IN, BD…" /></Field>
        <Field label="Blocked IP addresses" hint="Comma or newline separated.">
          <textarea className="input" name="ips" value={ips} spellCheck={false}
            onChange={(e) => setIps(e.target.value)} placeholder="203.0.113.10, 198.51.100.4…" /></Field>
        <div><BusyBtn busy={busy} busyLabel="Processing Request" onClick={async () => {
          setBusy(true);
          try {
            await run({ action: "a.ip-blacklist", countries: split(countries).map((c) => c.toUpperCase()), ips: split(ips) },
              "Blacklist saved.");
          } catch (ex) { err(ex); } finally { setBusy(false); }
        }}>Save blacklist</BusyBtn></div>
      </div>
    </PremiumLock>
  </section>);
}

const GATEWAYS: { value: string; label: string; presetName: string; instructions: string; callbackRequired?: boolean }[] = [
  { value: "razorpay", label: "Razorpay", presetName: "Razorpay",
    instructions: "Razorpay Dashboard → Settings → API Keys: paste your Key ID (account/merchant ID) and Key Secret. Then add the callback URL below as a webhook (Settings → Webhooks) for payment.captured." },
  { value: "easypaisa", label: "Easypaisa", presetName: "Easypaisa", callbackRequired: true,
    instructions: "Enter your Easypaisa account number/title in the account details customers see. Customers send money, then submit transaction ID / proof for your approval — or paste merchant API credentials if you have an Easypaisa merchant account and set the callback URL in the merchant portal." },
  { value: "jazzcash", label: "JazzCash", presetName: "JazzCash", callbackRequired: true,
    instructions: "Enter your JazzCash account number/title in the account details customers see. Customers send money, then submit transaction ID / proof for your approval — or paste merchant API credentials if you have a JazzCash merchant account and set the callback URL in the merchant portal." },
  { value: "payfast", label: "PayFast (Pakistan)", presetName: "PayFast",
    instructions: "PayFast merchant portal → paste your Merchant ID and secured key/API credentials here, and set the callback URL below as your IPN/notify URL in the portal." },
  { value: "cryptomus", label: "Cryptomus", presetName: "Cryptomus",
    instructions: "Cryptomus dashboard → create a merchant/project, paste the Merchant ID and payment API key here, and set the callback URL below as the webhook (url_callback) in your project settings." },
  { value: "paypal", label: "PayPal", presetName: "PayPal",
    instructions: "developer.paypal.com → Apps & Credentials: paste Client ID and Secret, create a webhook pointing to the callback URL below, then paste its Webhook ID." },
  { value: "stripe", label: "Stripe", presetName: "Card (Stripe)",
    instructions: "Stripe Dashboard → Developers → API keys: paste the secret key. Then Developers → Webhooks: add the callback URL below and paste its signing secret (whsec_…)." },
  { value: "crypto_gateway", label: "NOWPayments (crypto)", presetName: "Crypto (NOWPayments)",
    instructions: "NOWPayments dashboard → Store settings: paste your API key and IPN secret. The callback URL below is sent automatically as the IPN callback for each payment." },
  { value: "custom", label: "Custom gateway", presetName: "Custom gateway",
    instructions: "Paste your gateway account/merchant ID and API key/secret, write the account details customers see, and set the callback URL below in your gateway dashboard if it supports webhooks. Otherwise customers submit proof and you approve manually." },
  { value: "manual", label: "Custom manual", presetName: "",
    instructions: "No gateway and no callback: customers pay to the account details you write, submit transaction ID / proof, and you approve in Transactions → Recovery / proof payments." },
];
const gatewayInfo = (g: string) => GATEWAYS.find((x) => x.value === g);
const truthy = (v: unknown) => v === true || v === 1 || v === "true" || v === "1";


function GatewayOps({ data, act }: { data: R; act: (b: R, m: string) => Promise<R | undefined> }) {
  const ops: R = data.gatewayOps ?? {};
  const stats: R = ops.stats ?? {};
  const events: R[] = ops.events ?? [];
  const [testing, setTesting] = useState("");
  const [testResults, setTestResults] = useState<Record<string, { ok: boolean; detail: string }>>({});
  const [logsPopup, setLogsPopup] = useState<{ title: string; rows: R[] } | null>(null);
  const cards: [string, string, string][] = [
    ["API requests", String(stats.api_24h ?? 0), "last 24 hours"],
    ["Webhooks", String(stats.webhooks_24h ?? 0), "callbacks · 24h"],
    ["Failed", String(stats.failed_24h ?? 0), "last 24 hours"],
    ["Pending", String(stats.pending_gateway ?? 0), "gateway payments"],
    ["Approved", String(stats.approved_24h ?? 0), "last 24 hours"],
    ["Volume", money(stats.volume_24h ?? 0), "approved · 24h"],
  ];
  const methods = (data.paymentMethods ?? []).filter((m: R) => m.gateway && !["manual", "custom"].includes(String(m.gateway)));
  return (<section className="card gw-ops" aria-label="Payment gateway operations">
    <div className="gw-ops-head"><div>
      <h2>Gateway Operations</h2>
      <p className="muted small">Real API requests, webhooks and failures. Balance credits only after a verified payment, exactly once.</p>
    </div><span className="row" style={{ gap: 8 }}>
      <button className="btn btn-sm" onClick={() => setLogsPopup({ title: "Latest logs", rows: events.slice(0, 10) })}>
        <FileText size={15} aria-hidden /> Logs</button>
      <span className="chip chip-ok"><span className="gw-live-dot" aria-hidden />Live log</span></span></div>
    <div className="gw-stats">
      {cards.map(([label, value, sub]) => (
        <div key={label} className={`gw-stat${label === "Failed" && Number(stats.failed_24h ?? 0) > 0 ? " gw-stat-bad" : ""}`}>
          <span>{label}</span><strong className="tnum">{value}</strong><small>{sub}</small>
        </div>))}
    </div>
    {methods.length > 0 && (<div className="gw-block">
      <h3>Connectivity</h3>
      <div className="gw-conn-list">
      {methods.map((m: R) => {
        const last = events.find((e) => e.gateway === m.gateway && e.method_name === m.name);
        const ok = m.gateway_configured && last?.status !== "failed";
        return (<div key={m.id} className="gw-conn">
          <PaymentLogo name={m.name} gateway={m.gateway} logoUrl={m.logo_url || ""} size={40} />
          <div className="gw-conn-main">
            <div className="gw-conn-title"><strong>{m.name}</strong>
              <span className={`chip ${ok ? "chip-ok" : "chip-warn"}`}>{m.gateway_configured ? (last?.status === "failed" ? "last event failed — check keys" : "keys saved") : "keys missing"}</span>
</div>
            <span className="small muted">{gatewayInfo(String(m.gateway))?.label || m.gateway}
              {last ? ` · last ${dateStr(last.created_at)} · ${String(last.event_type).replace(/_/g, " ")} · ${last.status}` : " · no events yet"}</span>
          </div>
          <button className="btn btn-sm" aria-label={`Logs for ${m.name}`}
            onClick={() => setLogsPopup({ title: `${m.name} — latest logs`,
              rows: events.filter((e) => e.gateway === m.gateway && e.method_name === m.name).slice(0, 10) })}>
            <FileText size={15} aria-hidden /> Logs</button>
          <button className="btn btn-sm" disabled={testing === m.id}
            onClick={async () => { setTesting(m.id);
              const r = await act({ action: "a.gateway-test", methodId: m.id }, "Connection test finished.");
              if (r) setTestResults((prev) => ({ ...prev, [m.id]: {
                ok: Boolean(r.ok), detail: String(r.detail || (r.ok ? "Connection OK." : "Connection test failed.")) } }));
              setTesting(""); }}>
            {testing === m.id ? <Processing /> : "Test connection"}</button>
          {testResults[m.id] && <span className="small" role="status" style={{ flexBasis: "100%",
            color: testResults[m.id].ok ? "var(--green, #137333)" : "var(--red, #b3261e)" }}>
            {testResults[m.id].ok ? "✓ " : "✗ "}{testResults[m.id].detail}</span>}
        </div>); })}
      </div>
    </div>)}
    {logsPopup && <Modal title={logsPopup.title} onClose={() => setLogsPopup(null)}>
      <p className="muted small">Top {logsPopup.rows.length} newest logs only.</p>
      {logsPopup.rows.length === 0
        ? <Empty title="No logs yet." body="Create a checkout, receive a webhook, or run Test connection." />
        : <div className="gw-events">{logsPopup.rows.map((e) => (
          <article key={e.id} className="gw-event">
            <PaymentLogo name={e.method_name} gateway={e.gateway} size={34} />
            <div className="gw-event-main">
              <div className="gw-event-title">
                <strong>{gatewayInfo(String(e.gateway))?.label || e.gateway}</strong>
                <span className="small muted">{e.direction === "outbound" ? "→" : "←"} {String(e.event_type).replace(/_/g, " ")}</span>
                <StatusChip status={e.status === "ok" || e.status === "credited" || e.status === "verified" ? "approved" : e.status === "failed" ? "rejected" : "pending"} />
              </div>
              <span className="small muted">{dateStr(e.created_at)}{e.method_name ? ` · ${e.method_name}` : ""}
                {e.payment_id ? ` · payment ${shortId(e.payment_id)}` : ""}
                {e.http_status ? ` · HTTP ${e.http_status}` : ""}{e.duration_ms != null ? ` · ${e.duration_ms}ms` : ""}</span>
              {e.detail && <span className="small muted gw-detail">{e.detail}</span>}
            </div>
          </article>))}
        </div>}
    </Modal>}
  </section>);
}

function PaymentMethods({ data, run, err }: { data: R; run: Run; err: (e: unknown) => void }) {
  const empty = { methodId: "", name: "", details: "", instructions: "", minAmount: "0", maxAmount: "0",
    bonusPct: "0", feePct: "0", feeFixed: "0", minTotalAmount: "0", dailyLimit: "0", description: "",
    verificationFileName: "", verificationFileContent: "", verificationMeta: "",
    countries: "", status: "active", gateway: "manual",
    secretKey: "", webhookSecret: "", clientId: "", clientSecret: "", webhookId: "", mode: "live", logoUrl: "", accountId: "", publicKey: "",
    apiKey: "", ipnSecret: "", integritySalt: "", currency: "", fxRate: "", checkoutUrl: "",
    keyId: "", merchantId: "", merchantKey: "", passphrase: "", securedKey: "", storeId: "", hashKey: "",
    password: "", accessToken: "", locationId: "", productId: "", storePassword: "",
    appKey: "", appSecret: "", username: "", baseUrl: "",
    publishableKey: "", walletAddress: "", clientVersion: "", webhookUsername: "", webhookPassword: "",
    websiteName: "", secretWord: "", instanceUrl: "" };
  const noOpts = { description: false, bonus: false, fee: false, minTotal: false, limits: false };
  const [form, setForm] = useState<R>(empty);
  const [opts, setOpts] = useState(noOpts);
  const [verOpen, setVerOpen] = useState<"" | "file" | "meta">("");
  const [step, setStep] = useState<"list" | "form">("list");
  const [callback, setCallback] = useState<{ webhookUrl: string; callbackUrl: string; instructions: string; showCallback: boolean }>(
    { webhookUrl: "", callbackUrl: "", instructions: "", showCallback: false });
  const [iconOpen, setIconOpen] = useState(false);
  const [iconCustom, setIconCustom] = useState(false);
  const act = async (b: R, m: string) => { try { const r = await run(b, m); return r; } catch (e) { err(e); } };
  const gateway = form.gateway;
  const [page, setPage] = useState(0);
  const [gwSearch, setGwSearch] = useState("");
  const [saving, setSaving] = useState(false);
  // Gateway catalogue comes from the server (official credential fields,
  // instructions, docs) so new gateways appear here automatically.
  const catalogue: R[] = (data.gateways?.length ? data.gateways : GATEWAYS.map((g) => ({ id: g.value, ...g })))
    .map((g: R) => ({ ...g, value: g.id || g.value,
      presetName: String(g.label || "").replace(/\s*\(.*\)\s*$/, "") }));
  const ordered = [...catalogue].sort((a, b) =>
    (a.value === "manual" ? -2 : a.value === "custom" ? 2 : 0) - (b.value === "manual" ? -2 : b.value === "custom" ? 2 : 0));
  const gwInfo = (g: string) => catalogue.find((x) => x.value === g) || gatewayInfo(g);
  const selected: R | undefined = gwInfo(gateway) as R | undefined;
  const isGateway = gateway !== "manual" && gateway !== "custom";
  const callbackRequired = Boolean(selected?.callbackRequired);
  const pickGateway = (g: R) => {
    setForm({ ...empty, gateway: g.value, name: g.value === "manual" ? "" : g.presetName,
      logoUrl: g.value === "manual" ? "preset:bank" : `preset:${g.value}` });
    setOpts(noOpts); setVerOpen("");
    setStep("form");
  };
  const showForm = step === "form" || Boolean(form.methodId);
  const origin = typeof location !== "undefined" ? location.origin : "";
  const qs = `?panel=${encodeURIComponent(String(data.tenant.slug))}&method=${encodeURIComponent(form.name || selected?.presetName || gateway)}`;
  const webhookUrl = `${origin}/api/webhooks/${gateway}${qs}`;
  const callbackUrl = `${origin}/api/gateway/callback/${gateway}${qs}`;
  const iconValue = iconCustom ? "custom"
    : form.logoUrl === "none" ? "none"
    : String(form.logoUrl || "").startsWith("preset:") ? String(form.logoUrl)
    : form.logoUrl ? "custom" : `preset:${gateway === "manual" ? "bank" : gateway}`;
  const optRow = (key: keyof typeof noOpts, label: string, hint: string, fields: React.ReactNode) => (
    <div className="pm-opt" key={key}>
      <SwitchRow label={label} hint={hint} checked={opts[key]}
        onChange={(v) => setOpts({ ...opts, [key]: v })} />
      {opts[key] && <div className="pm-opt-fields">{fields}</div>}
    </div>);
  return (<div style={{ display: "grid", gap: 16 }}>
    <PageHead title="Payment Methods" desc="How customers add funds. Manual proof methods or instant gateways with your own keys."
      action={<AddGate label="+ Add payment method" title={showForm ? "" : "Add payment method"} forceOpen={Boolean(form.methodId)}>
    {!showForm ? (<div>
      <p className="muted small" style={{ marginTop: 0 }}>Choose a payment method. Tap one and its setup opens — nothing else is shown before that.</p>
      <input className="input" name="gatewaySearch" type="search" value={gwSearch}
        onChange={(e) => setGwSearch(e.target.value)} placeholder="Search by name…" aria-label="Search payment methods by name" />
      <div style={{ display: "grid", marginTop: 10, border: "1px solid var(--line)", borderRadius: 14, overflow: "hidden" }}>
        {ordered.filter((g) => !gwSearch.trim() || String(g.label).toLowerCase().includes(gwSearch.trim().toLowerCase()))
          .map((g) => (
          <button key={g.value} type="button" onClick={() => pickGateway(g)}
            style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", textAlign: "left",
              padding: "12px 14px", background: "transparent", border: 0,
              borderBottom: "1px solid var(--line)", cursor: "pointer", color: "inherit" }}>
            <PaymentLogo name={g.presetName || g.label} gateway={g.value}
              logoUrl={g.value === "manual" ? "preset:bank" : `preset:${g.value}`} size={42} />
            <span style={{ flex: 1, minWidth: 0 }}>
              <strong style={{ display: "block" }}>{g.value === "manual" ? "Manual" : g.label}</strong>
              <span className="small muted">{g.value === "manual" || g.value === "custom"
                ? "Customer pays you directly, submits proof, you approve"
                : g.value === "easypaisa" ? "Hosted checkout; return stays pending until you approve (no signed callback)"
                : "Instant checkout · verified callback credits exactly once"}</span>
            </span>
            <span aria-hidden style={{ fontSize: "1.25rem", color: "var(--muted)" }}>›</span>
          </button>))}
        {ordered.every((g) => gwSearch.trim() && !String(g.label).toLowerCase().includes(gwSearch.trim().toLowerCase())) &&
          <p className="muted small" style={{ padding: "12px 14px", margin: 0 }}>No payment method matches “{gwSearch}”.</p>}
      </div>
    </div>) : (
    <form onSubmit={async (e) => {
      e.preventDefault();
      if (iconValue === "custom" && !form.logoUrl) {
        err(new Error("Upload your custom icon first, or pick “No icon” / the gateway icon."));
        return;
      }
      setSaving(true);
      const r = await act({ action: "a.payment-method-save", ...form,
        // A closed option toggle clears that option on save.
        description: opts.description ? form.description : "",
        bonusPct: opts.bonus ? Number(form.bonusPct) : 0,
        feePct: opts.fee ? Number(form.feePct) : 0,
        feeFixed: opts.fee ? Number(form.feeFixed) : 0,
        minTotalAmount: opts.minTotal ? Number(form.minTotalAmount) : 0,
        minAmount: opts.limits ? Number(form.minAmount) : 0,
        maxAmount: opts.limits ? Number(form.maxAmount) : 0,
        dailyLimit: opts.limits ? Number(form.dailyLimit) : 0 },
        form.methodId ? "Payment method updated." : "Payment method added. Customers see it in Add funds.");
      if (r) {
        const savedWebhook = String(r.webhookUrl || "");
        const savedCallback = String(r.callbackUrl || "");
        if (savedWebhook || savedCallback) {
          setCallback({ webhookUrl: savedWebhook, callbackUrl: savedCallback,
            instructions: String(r.instructions || gwInfo(gateway)?.instructions || ""),
            showCallback: callbackRequired });
        }
        setForm(empty); setOpts(noOpts); setVerOpen(""); setStep("list");
      }
      setSaving(false);
    }}>
      <div className="pm-head">
        <button type="button" className="pm-back" aria-label="Back to all payment methods"
          onClick={() => { setStep("list"); setForm(empty); setOpts(noOpts); setVerOpen(""); }}>
          <ArrowLeft size={19} aria-hidden /></button>
        <h3>{form.methodId ? "Edit payment method" : "Add payment method"}</h3>
      </div>
      <div className="pm-hero">
        <PaymentLogo name={form.name || selected?.presetName} gateway={gateway} logoUrl={form.logoUrl || ""} size={72} />
        <strong>{selected?.presetName || selected?.label || gateway}</strong>
      </div>
      <Field label="Name"><input className="input" name="name" required value={form.name}
        onChange={(e) => setForm({ ...form, name: e.target.value })}
        placeholder="e.g. Bank transfer, PayPal, USDT…" /></Field>
      <Field label="Payment system icon">
        <div className="pm-icon-pick">
          <button type="button" className="input pm-icon-btn" aria-haspopup="listbox"
            aria-expanded={iconOpen} aria-label="Payment system icon"
            onClick={() => setIconOpen(!iconOpen)}>
            <PaymentLogo name={form.name || selected?.presetName} gateway={gateway}
              logoUrl={iconValue === "custom" ? (form.logoUrl || "none") : iconValue} size={30} />
            <span>{iconValue === "none" ? "No icon"
              : iconValue === "custom" ? "Custom icon (upload)"
              : iconValue === `preset:${gateway === "manual" ? "bank" : gateway}`
                ? `${selected?.presetName || "Gateway"} icon`
                : PAYMENT_LOGO_PRESETS.find((p) => `preset:${p.key}` === iconValue)?.label || "Preset icon"}</span>
            <span className="pm-icon-chev" aria-hidden>▾</span>
          </button>
          {iconOpen && <div className="pm-icon-list" role="listbox" aria-label="Preset icons">
            {[{ value: `preset:${gateway === "manual" ? "bank" : gateway}`,
                label: `${selected?.presetName || "Gateway"} icon (default)` },
              { value: "custom", label: "Custom icon (upload from device)" }]
              .map((o) => (
              <button key={o.value} type="button" role="option" aria-selected={iconValue === o.value}
                className={`pm-icon-opt${iconValue === o.value ? " on" : ""}`}
                onClick={() => { setIconCustom(o.value === "custom"); setForm({ ...form, logoUrl: o.value === "custom" ? "" : o.value }); setIconOpen(false); }}>
                <PaymentLogo name={o.label} gateway={gateway}
                  logoUrl={o.value === "custom" ? (form.logoUrl || "none") : o.value} size={34} />
                <span>{o.label}</span>
                {iconValue === o.value && <small>Selected</small>}
              </button>))}
          </div>}
        </div>
      </Field>
      {iconValue === "custom" && (
        <Field label="Custom icon" hint="Upload from your device. It is saved to your Library and shown in Add funds.">
          <ImageUpload slug={data.tenant.slug} value={form.logoUrl || ""}
            onChange={(url) => { setIconCustom(true); setForm({ ...form, logoUrl: url }); }} kind="payment logo" label="Upload custom icon" />
        </Field>)}
      <section className="pm-section" aria-label="Connection">
        <h4>Connection</h4>
        <p className="pm-sub">{isGateway
          ? "Take this info from payment system cabinet"
          : "Shown to customers in Add funds — they pay you directly, then submit proof for your approval."}</p>
        {selected?.instructions && <p className="small muted" style={{ margin: 0 }}>{selected.instructions}</p>}
        {selected?.docsUrl && <a className="small" href={selected.docsUrl} target="_blank" rel="noreferrer">
          Official {selected.label} page ↗</a>}
        {isGateway && <>
          {(selected?.credentialFields ?? []).map((f: R) => (
            <Field key={f.key} label={f.label} hint={f.hint || (f.secret ? "Blank keeps the saved value. Secret keys are encrypted and never shown again." : undefined)}>
              <input className="input" name={f.key} type={f.secret ? "password" : "text"} autoComplete="off"
                inputMode={f.key === "fxRate" ? "decimal" : undefined}
                value={form[f.key] ?? ""} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
            </Field>))}
          {(gateway === "easypaisa" || gateway === "jazzcash") && (
            <Field label="Account details shown to customer (manual fallback)"><textarea className="input" name="details" value={form.details} onChange={(e) => setForm({ ...form, details: e.target.value })} placeholder="Account number — account title…" /></Field>)}
        </>}
        {!isGateway && <>
          <Field label="Account details shown to customer"><textarea className="input" name="details" value={form.details} onChange={(e) => setForm({ ...form, details: e.target.value })} placeholder="0300-1234567 — Account title: Your Name…" /></Field>
          <Field label="Instructions"><input className="input" name="instructions" value={form.instructions} onChange={(e) => setForm({ ...form, instructions: e.target.value })} placeholder="Send, then submit transaction ID…" /></Field>
          <div className="manual-preview" aria-label="Customer preview">
            <span className="small muted"><strong>Customer preview</strong> — this is exactly what customers see in Add funds</span>
            <div className="manual-preview-head">
              <PaymentLogo name={form.name} gateway={gateway} logoUrl={form.logoUrl || ""} size={42} />
              <strong>{form.name || "Your method name"}</strong>
              <span className="chip" style={{ marginLeft: "auto" }}>Manual</span>
            </div>
            <pre>{form.details || "Account number — account title (write it above)"}</pre>
            <span className="small muted">{form.instructions || "Customer sends the money, then submits proof for your approval."}</span>
            <span className="small muted">Customer steps: 1) Pay to the account above. 2) Enter the amount in Add funds.
              3) {form.requireTxnId ? "Enter the transaction ID (required). " : "Transaction ID is optional. "}
              {form.requireProof ? "Upload payment proof (required). " : "Payment proof upload is optional. "}
              4) Submit — you approve or reject in Transactions, and approval credits exactly once.</span>
          </div>
        </>}
        {!isGateway && <div>
          <SwitchRow label="Require transaction ID" hint="Customer must enter the transaction ID when submitting this payment."
            checked={Boolean(form.requireTxnId)} onChange={(v) => setForm({ ...form, requireTxnId: v })} />
          <SwitchRow label="Require proof upload" hint="Customer must upload payment proof (screenshot/receipt) when submitting."
            checked={Boolean(form.requireProof)} onChange={(v) => setForm({ ...form, requireProof: v })} />
        </div>}
      </section>
      {isGateway && (
      <section className="pm-section" aria-label="Verification method">
        <h4>Verification method</h4>
        <p className="pm-sub pm-sub-warn">Only if required</p>
        <div className="pm-verify-row">
          <button type="button" className={`pm-verify-btn${verOpen === "file" ? " on" : ""}`}
            aria-expanded={verOpen === "file"}
            onClick={() => setVerOpen(verOpen === "file" ? "" : "file")}>
            <Paperclip size={17} aria-hidden /><span>Verification file{form.verificationFileName ? " ✓" : ""}</span></button>
          <button type="button" className={`pm-verify-btn${verOpen === "meta" ? " on" : ""}`}
            aria-expanded={verOpen === "meta"}
            onClick={() => setVerOpen(verOpen === "meta" ? "" : "meta")}>
            <Code2 size={17} aria-hidden /><span>Meta tag{form.verificationMeta ? " ✓" : ""}</span></button>
        </div>
        {verOpen === "file" && <div style={{ display: "grid", gap: 12 }}>
          <p className="small muted" style={{ margin: 0 }}>1) Upload the verification file the payment system gave you.
            2) Save. The file then opens at your panel address below.</p>
          <Field label="Verification file">
            <input className="input" type="file" name="verificationFileUpload"
              accept=".txt,.html,.htm,.xml,text/plain,text/html"
              aria-label="Upload verification file from device"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                if (f.size > 65536) { err(new Error("Verification file is too large (max 64 KB).")); return; }
                const content = await f.text();
                setForm({ ...form, verificationFileName: f.name, verificationFileContent: content });
              }} />
          </Field>
          {form.verificationFileName && <div className="row" style={{ alignItems: "center" }}>
            <span className="small"><strong>{form.verificationFileName}</strong> ready — save to publish it.</span>
            <button type="button" className="btn btn-sm" onClick={() =>
              setForm({ ...form, verificationFileName: "", verificationFileContent: "" })}>Remove file</button>
          </div>}
          {form.verificationFileName && form.verificationFileContent && (
            <CopyField label="Verification file URL"
              value={`${origin}/panel/${encodeURIComponent(String(data.tenant.slug))}/${encodeURIComponent(form.verificationFileName)}`}
              hint="After saving, open this link to check. On your own domain/subdomain the same file opens at the domain root." />)}
        </div>}
        {verOpen === "meta" && <div style={{ display: "grid", gap: 12 }}>
          <p className="small muted" style={{ margin: 0 }}>1) Paste the meta tag the payment system gave you.
            2) Save. It is added to your panel page head automatically. Clear it to remove.</p>
          <Field label="Meta tag"><textarea className="input" name="verificationMeta" spellCheck={false}
            value={form.verificationMeta} placeholder={'<meta name="verification" content="abc123">'}
            onChange={(e) => setForm({ ...form, verificationMeta: e.target.value })} /></Field>
        </div>}
      </section>)}
      {isGateway && (
      <section className="pm-section" aria-label="Webhooks">
        <h4>Webhooks</h4>
        <p className="pm-sub">Add this to payment system cabinet</p>
        <CopyField label="Webhook URL" value={webhookUrl}
          hint="Paste this one URL in the gateway dashboard (Webhooks / IPN / notifications)." />
        {callbackRequired && <CopyField label="Callback / return URL" value={callbackUrl}
          hint="This gateway also asks for a return URL — paste this one there." />}
        <span className="row">
          <a className="btn btn-sm" href={webhookUrl} target="_blank" rel="noreferrer">Open to test</a>
          {callbackRequired && <a className="btn btn-sm" href={callbackUrl} target="_blank" rel="noreferrer">Open callback to test</a>}
        </span>
        <p className="small muted" style={{ margin: 0 }}>Save first, then copy the URL. After saving, tap
          Test connection in Gateway Operations.</p>
      </section>)}
      <section className="pm-section" aria-label="Options">
        <h4>Options</h4>
        <div>
          {optRow("description", "Description", "Short text customers see under this method in Add funds.",
            <Field label="Description"><textarea className="input" name="description" value={form.description}
              placeholder="e.g. Instant card payment, credits in seconds…"
              onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>)}
          {optRow("bonus", "Payment bonus", "Extra % credited on top of the amount the customer adds.",
            <Field label="Bonus %"><input className="input" name="bonusPct" inputMode="decimal" value={form.bonusPct}
              onChange={(e) => setForm({ ...form, bonusPct: e.target.value })} /></Field>)}
          {optRow("fee", "Extra Fee", "Added to what the customer pays. The entered amount still credits in full.",
            <div className="grid grid-2">
              <Field label="Extra fee %"><input className="input" name="feePct" inputMode="decimal" value={form.feePct}
                onChange={(e) => setForm({ ...form, feePct: e.target.value })} /></Field>
              <Field label="Extra fee fixed ($)"><MoneyInput name="feeFixed" value={String(form.feeFixed ?? "")}
                onChange={(v) => setForm({ ...form, feeFixed: v })} /></Field>
            </div>)}
          {optRow("minTotal", "Minimum total payment", "The total paid (including extra fee) must reach at least this.",
            <Field label="Minimum total payment ($)"><MoneyInput name="minTotalAmount" value={String(form.minTotalAmount ?? "")}
              onChange={(v) => setForm({ ...form, minTotalAmount: v })} /></Field>)}
          {optRow("limits", "Payment limits", "Per-payment minimum/maximum and a daily limit per customer. 0 = no limit.",
            <div className="grid grid-2">
              <Field label="Minimum per payment ($)"><MoneyInput name="minAmount" value={String(form.minAmount ?? "")}
                onChange={(v) => setForm({ ...form, minAmount: v })} /></Field>
              <Field label="Maximum per payment ($)"><MoneyInput name="maxAmount" value={String(form.maxAmount ?? "")}
                onChange={(v) => setForm({ ...form, maxAmount: v })} /></Field>
              <Field label="Daily limit per customer ($)"><MoneyInput name="dailyLimit" value={String(form.dailyLimit ?? "")}
                onChange={(v) => setForm({ ...form, dailyLimit: v })} /></Field>
            </div>)}
        </div>
        <div className="grid grid-2">
          {!isGateway && <Field label="Allowed countries (blank = all)"><input className="input" name="countries" value={form.countries} onChange={(e) => setForm({ ...form, countries: e.target.value })} placeholder="PK,IN,BD…" /></Field>}
          <Field label="Status"><select className="input" name="status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
            <option value="active">Active</option><option value="disabled">Disabled</option></select></Field>
        </div>
      </section>
      <div className="pm-savebar">
        <BusyBtn busy={saving} busyLabel="Processing Request" type="submit">
          {form.methodId ? "Save changes" : "+ Add payment method"}</BusyBtn>
        {form.methodId && <button type="button" className="btn"
          onClick={() => { setForm(empty); setOpts(noOpts); setVerOpen(""); setStep("list"); }}>Cancel edit</button>}
      </div>
    </form>)}
    </AddGate>} />
    <GatewayOps data={data} act={act} />
    <div className="card">
      <p className="muted small" style={{ marginTop: 0 }}>No payment methods are added by default. Customers only see the methods you add and enable here — enable/disable any method manually with its button.</p>
      {(data.paymentMethods ?? []).length === 0 ? <Empty title="No methods yet." body="No payment methods by default — tap + Add payment method and pick a gateway preset or custom manual." /> : (data.paymentMethods as R[]).slice(page * 10, page * 10 + 10).map((m: R) => {
        const gw = String(m.gateway || "manual");
        const isGw = gw !== "manual" && gw !== "custom";
        const qs2 = `?panel=${encodeURIComponent(String(data.tenant.slug))}&method=${encodeURIComponent(String(m.name))}`;
        const savedWebhookUrl = isGw ? String(m.webhookUrl || `${origin}/api/webhooks/${gw}${qs2}`) : "";
        const savedCallbackUrl = isGw ? String(m.callbackUrl || `${origin}/api/gateway/callback/${gw}${qs2}`) : "";
        const requireTxnId = truthy(m.require_txn_id ?? m.requireTxnId);
        const requireProof = truthy(m.require_proof ?? m.requireProof);
        const toggleStatus = () => act({ action: "a.payment-method-save", methodId: m.id, name: m.name,
          details: m.details || "", instructions: m.instructions || "", minAmount: Number(m.min_amount ?? 0),
          maxAmount: Number(m.max_amount ?? 0), bonusPct: Number(m.bonus_pct ?? 0), feePct: Number(m.fee_pct ?? 0),
          countries: m.countries || "", gateway: gw, mode: "live", logoUrl: m.logo_url || "",
          requireTxnId, requireProof, status: m.status === "active" ? "disabled" : "active" },
          m.status === "active" ? "Method disabled — customers no longer see it." : "Method enabled — customers can use it now.");
        return (
        <div key={m.id} className="pm-saved-card">
          <div className="pm-saved-main"><span className="row" style={{ gap: 10 }}><PaymentLogo name={m.name} gateway={m.gateway} logoUrl={m.logo_url || ""} size={40} /><strong>{m.name}</strong></span> <StatusChip status={m.status} />
            <span className="chip" style={{ marginLeft: 6 }}>{m.gateway || "manual"}{m.gateway && !["manual", "custom"].includes(String(m.gateway)) ? (m.gateway_configured ? " · keys saved" : " · keys missing") : ""}</span>
            {m.description && <div className="small muted" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{m.description}</div>}
            <div className="small muted" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{m.details || (m.gateway === "manual" ? "No account details yet — customers cannot pay." : "Gateway checkout.")}</div>
            <div className="small muted tnum">Min {money(m.min_amount)}{Number(m.max_amount) > 0 ? ` · Max ${money(m.max_amount)}` : ""}
              {Number(m.min_total_amount) > 0 ? ` · Min total ${money(m.min_total_amount)}` : ""}
              {Number(m.daily_limit) > 0 ? ` · Daily limit ${money(m.daily_limit)}` : ""}
              {Number(m.bonus_pct) > 0 ? ` · +${Number(m.bonus_pct)}% bonus` : ""}
              {Number(m.fee_pct) > 0 || Number(m.fee_fixed) > 0
                ? ` · extra fee ${Number(m.fee_pct) > 0 ? `${Number(m.fee_pct)}%` : ""}${Number(m.fee_pct) > 0 && Number(m.fee_fixed) > 0 ? " + " : ""}${Number(m.fee_fixed) > 0 ? money(m.fee_fixed) : ""}` : ""}
              {!isGw && m.countries ? ` · ${m.countries}` : ""}</div>
            {!isGw && (requireTxnId || requireProof) && <div className="row" style={{ marginTop: 6 }}>
              {requireTxnId && <span className="chip">Transaction ID required</span>}
              {requireProof && <span className="chip">Proof upload required</span>}</div>}
            {isGw
              ? <div className="small" style={{ marginTop: 8, display: "grid", gap: 10 }}>
                  <span className="muted">{m.status !== "active"
                    ? "Status: disabled — customers cannot see or use this method. Enable it when ready."
                    : m.gateway_configured
                      ? "Status: active, keys saved. Paste the Webhook URL in the gateway dashboard, then Test connection in Gateway Operations."
                      : "Status: active but keys are missing — customers cannot complete checkout until you Edit and paste the merchant keys."}
                    {gw === "easypaisa" ? " Easypaisa payments stay pending until you approve them." : ""}</span>
                  <CopyField label="Webhook URL" value={savedWebhookUrl}
                    hint="Paste in gateway dashboard (Webhooks / IPN)" />
                  {Boolean(m.callback_required) && <CopyField label="Callback / return URL" value={savedCallbackUrl}
                    hint="Return URL in the gateway dashboard" />}
                  <span className="row">
                    <a className="btn btn-sm" href={savedWebhookUrl} target="_blank" rel="noreferrer">Open to test</a>
                    {Boolean(m.callback_required) && <a className="btn btn-sm" href={savedCallbackUrl} target="_blank" rel="noreferrer">Open callback to test</a>}
                  </span>
                  <span className="muted">{String(m.instructionsText || m.setup_instructions || m.setupInstructions || gatewayInfo(gw)?.instructions || "")}</span>
                </div>
              : <div className="small muted" style={{ marginTop: 8 }}>Manual / custom method — no webhook or callback URL is needed. Customer pays to the account details above, submits {requireTxnId ? "transaction ID" : "transaction ID (optional)"}{requireProof ? " and proof upload" : " and proof (optional)"} in Add funds, and you approve or reject in Transactions → Recovery / proof payments. Approval credits exactly once.</div>}
          </div>
          <div className="row pm-saved-actions">
            <button className="btn btn-sm" aria-pressed={m.status === "active"} onClick={toggleStatus}>
              {m.status === "active" ? "Disable" : "Enable"}</button>
            <button className="btn btn-sm" onClick={() => {
              setStep("form"); setVerOpen("");
              setOpts({
                description: Boolean(String(m.description || "").trim()),
                bonus: Number(m.bonus_pct ?? 0) > 0,
                fee: Number(m.fee_pct ?? 0) > 0 || Number(m.fee_fixed ?? 0) > 0,
                minTotal: Number(m.min_total_amount ?? 0) > 0,
                limits: Number(m.min_amount ?? 0) > 0 || Number(m.max_amount ?? 0) > 0
                  || Number(m.daily_limit ?? 0) > 0,
              });
              setForm({ ...empty, methodId: m.id, name: m.name, details: m.details || "",
                instructions: m.instructions || "", minAmount: String(m.min_amount ?? 0),
                maxAmount: String(m.max_amount ?? 0), bonusPct: String(m.bonus_pct ?? 0),
                feePct: String(m.fee_pct ?? 0), feeFixed: String(m.fee_fixed ?? 0),
                minTotalAmount: String(m.min_total_amount ?? 0), dailyLimit: String(m.daily_limit ?? 0),
                description: m.description || "",
                verificationFileName: m.verification_file_name || "",
                verificationFileContent: m.verification_file_content || "",
                verificationMeta: m.verification_meta || "",
                countries: m.countries || "", requireTxnId, requireProof,
                status: m.status, gateway: gw, mode: "live", logoUrl: m.logo_url || "" });
            }}>Edit</button>
            <button className="btn btn-sm btn-danger" onClick={() => void askConfirm(`Delete ${m.name}?`).then(ok => { if (ok) void act({ action: "a.payment-method-delete", methodId: m.id }, "Method deleted."); })}>Delete</button>
          </div>
        </div>); })}
      <Pager page={page} setPage={setPage} total={(data.paymentMethods ?? []).length} />
    </div>
    {callback.webhookUrl && (
      <Modal title="Payment method saved" onClose={() =>
        setCallback({ webhookUrl: "", callbackUrl: "", instructions: "", showCallback: false })}>
        <div style={{ display: "grid", gap: 12 }}>
          <p className="small muted" style={{ margin: 0 }}>
            Paste this Webhook URL in your gateway dashboard (Webhooks / IPN / notifications), then tap
            Test connection in Gateway Operations.</p>
          <CopyField label="Webhook URL" value={callback.webhookUrl}
            hint="Tap the URL or copy icon to copy" />
          <span className="row">
            <a className="btn btn-sm" href={callback.webhookUrl} target="_blank" rel="noreferrer">Open to test</a>
          </span>
          {callback.showCallback && callback.callbackUrl && <>
            <CopyField label="Callback / return URL" value={callback.callbackUrl}
              hint="Return URL in the gateway dashboard" />
            <span className="row">
              <a className="btn btn-sm" href={callback.callbackUrl} target="_blank" rel="noreferrer">Open callback to test</a>
            </span>
          </>}
          {callback.instructions && <p className="small" style={{ margin: 0 }}>{callback.instructions}</p>}
          <button type="button" className="btn btn-primary" onClick={() =>
            setCallback({ webhookUrl: "", callbackUrl: "", instructions: "", showCallback: false })}>
            Done</button>
        </div>
      </Modal>)}
  </div>);
}
function DripAdmin({ data, run, err }: { data: R; run: Run; err: (e: unknown) => void }) {
  const [page, setPage] = useState(0);
  const act = async (b: R, m: string) => { try { await run(b, m); } catch (e) { err(e); } };
  return (<div className="card">
    <h2 style={{ fontSize: "1.3rem", marginBottom: 6 }}>Drip-feed &amp; subscriptions</h2>
    <p className="muted small">Each run becomes a normal order and is charged when it starts. Runs process from the platform scheduler; pause or cancel any drip-feed here.</p>
    {(data.dripOrders ?? []).length === 0 ? <Empty title="No drip-feed orders yet." body="Customers create them from the Drip-feed tab or API runs parameter." /> : (
      <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Customer</th><th>Service</th><th>Progress</th><th>Next run</th><th>Status</th><th></th></tr></thead>
        <tbody>{(data.dripOrders as R[]).slice(page * 10, page * 10 + 10).map((d: R) => <tr key={d.id}>
          <td>{d.customer_email}<div className="small muted" style={{ overflowWrap: "anywhere" }}>{d.link}</div></td>
          <td>{d.service_name}</td>
          <td className="tnum">{d.delivered_quantity}/{d.total_quantity} · run {d.completed_runs}/{d.runs} · every {d.interval_minutes} min</td>
          <td>{d.status === "active" ? dateStr(d.next_run_at) : "—"}</td>
          <td><StatusChip status={d.status} /></td>
          <td>{d.status !== "completed" && d.status !== "canceled" && <div className="row">
            {d.status === "active"
              ? <button className="btn btn-sm" onClick={() => act({ action: "a.drip-status", dripId: d.id, status: "paused" }, "Drip-feed paused.")}>Pause</button>
              : <button className="btn btn-sm btn-primary" onClick={() => act({ action: "a.drip-status", dripId: d.id, status: "active" }, "Drip-feed resumed.")}>Resume</button>}
            <button className="btn btn-sm btn-danger" onClick={() => void askConfirm("Cancel remaining runs?").then(ok => { if (ok) void act({ action: "a.drip-status", dripId: d.id, status: "canceled" }, "Drip-feed canceled."); })}>Cancel</button>
          </div>}</td>
        </tr>)}</tbody></table></div>)}
    <Pager page={page} setPage={setPage} total={(data.dripOrders ?? []).length} />
  </div>);
}

const ANNOUNCE_PRICES = { notification: 0.19, banner: 0.49, both: 0.68 } as const;
type AnnounceKind = keyof typeof ANNOUNCE_PRICES;
function Announcements({ data, run, err, ok }: { data: R; run: Run; err: (e: unknown) => void; ok: (t: string) => void }) {
  const t = data.tenant;
  const [form, setForm] = useState<{ title: string; body: string; kind: AnnounceKind; days: string }>(
    { title: "", body: "", kind: "notification", days: "7" });
  const [popup, setPopup] = useState({
    title: t.popup_title || "", body: t.popup_body || "", enabled: !!t.popup_enabled,
    startsAt: t.popup_starts_at ? String(t.popup_starts_at).slice(0, 16) : "",
    endsAt: t.popup_ends_at ? String(t.popup_ends_at).slice(0, 16) : "",
  });
  const [busy, setBusy] = useState("");
  const price = ANNOUNCE_PRICES[form.kind];
  const balance = Number(t.platform_balance ?? 0);
  const insufficient = balance < price;
  const days = Math.min(30, Math.max(0, Math.round(Number(form.days) || 0)));
  const kinds: [AnnounceKind, string, string][] = [
    ["notification", "Notification", "In-app notification to every active customer"],
    ["banner", "Banner", "Banner on your landing page and customer dashboard"],
    ["both", "Notification + Banner", "Both the notification and the banner"],
  ];
  return (<div style={{ display: "grid", gap: 16 }}>
    <PageHead title="Announcements" desc="Message all customers, or schedule a pop-up. Announcements are charged from your platform wallet." />
    <Collapsible title="Send announcement" summary={`Notification $0.19 · Banner $0.49 · Both $0.68 · wallet ${money(balance)}`}>
    <form onSubmit={async (e) => {
      e.preventDefault();
      if (!(await askConfirm(`Send this ${form.kind === "both" ? "notification + banner" : form.kind}? $${price.toFixed(2)} will be charged from your platform wallet (balance ${money(balance)}).`))) return;
      setBusy("announce");
      try {
        const r = await run({ action: "a.announce", title: form.title, body: form.body, kind: form.kind,
          days: form.kind === "notification" ? 0 : days });
        ok(r.message || `Announcement sent. Charged $${Number(r.charged ?? price).toFixed(2)}${r.balance != null ? ` · wallet balance ${money(r.balance)}` : ""}.`);
        setForm({ title: "", body: "", kind: "notification", days: "7" });
      } catch (ex) { err(ex); } finally { setBusy(""); }
    }}>
      <Field label="Announcement type">
        <div className="grid grid-3" role="radiogroup" aria-label="Announcement type">
          {kinds.map(([kind, label, blurb]) => (
            <button key={kind} type="button" role="radio" aria-checked={form.kind === kind}
              className="card card-flat" onClick={() => setForm({ ...form, kind })}
              style={{ padding: 14, textAlign: "start", cursor: "pointer",
                outline: form.kind === kind ? "2px solid var(--accent)" : "none" }}>
              <strong>{label}</strong>
              <span className="stat-num" style={{ display: "block", fontSize: "1.25rem", margin: "4px 0" }}>${ANNOUNCE_PRICES[kind].toFixed(2)}</span>
              <span className="small muted">{blurb}</span>
            </button>))}
        </div>
      </Field>
      <Field label="Title"><input className="input" name="title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Eid sale — 20% bonus…" /></Field>
      <Field label="Message"><textarea className="input" name="body" value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} placeholder="Details customers should know…" /></Field>
      {form.kind !== "notification" && (
        <Field label="Banner days (0–30)" hint="How many days the banner stays up.">
          <input className="input" name="days" type="number" min={0} max={30} step={1} value={form.days}
            onChange={(e) => setForm({ ...form, days: e.target.value })}
            onBlur={() => setForm({ ...form, days: String(days) })} style={{ maxWidth: 180 }} />
        </Field>)}
      <p className="small" style={{ margin: "0 0 12px" }}>
        Platform wallet balance: <strong className="tnum">{money(balance)}</strong> · this announcement costs <strong>${price.toFixed(2)}</strong>.
        {insufficient && <strong style={{ color: "var(--red)" }}> Insufficient balance — top up your platform wallet in Profile / Wallet before sending.</strong>}
      </p>
      <BusyBtn busy={busy === "announce"} busyLabel="Processing Request">Send announcement — ${price.toFixed(2)}</BusyBtn>
      {t.announcement && <div className="toast" style={{ marginTop: 16 }}><strong>Current banner:</strong> {t.announcement}</div>}
    </form>
    </Collapsible>
    <Collapsible title="Pop-up message" summary={popup.enabled ? "Enabled" : "Disabled"}>
    <form onSubmit={async (e) => {
      e.preventDefault(); setBusy("popup");
      try {
        await run({ action: "a.popup-save", title: popup.title, body: popup.body, enabled: popup.enabled,
          startsAt: popup.startsAt ? new Date(popup.startsAt).toISOString() : "", endsAt: popup.endsAt ? new Date(popup.endsAt).toISOString() : "" }, "Pop-up saved.");
      } catch (ex) { err(ex); } finally { setBusy(""); }
    }}>
      <p className="muted small">Shown once per visit on your landing page and customer dashboard. Dismissible. Schedule it for sales and announcements.</p>
      <label className="row" style={{ marginBottom: 14 }}>
        <input type="checkbox" checked={popup.enabled} onChange={(e) => setPopup({ ...popup, enabled: e.target.checked })} />
        Pop-up enabled
      </label>
      <Field label="Pop-up title"><input className="input" name="title" value={popup.title} onChange={(e) => setPopup({ ...popup, title: e.target.value })} placeholder="20% deposit bonus this week…" /></Field>
      <Field label="Pop-up message"><textarea className="input" name="body" value={popup.body} onChange={(e) => setPopup({ ...popup, body: e.target.value })} placeholder="Add funds today and get…" /></Field>
      <div className="grid grid-2">
        <Field label="Starts (optional)"><input className="input" type="datetime-local" name="startsAt" value={popup.startsAt} onChange={(e) => setPopup({ ...popup, startsAt: e.target.value })} /></Field>
        <Field label="Ends (optional)"><input className="input" type="datetime-local" name="endsAt" value={popup.endsAt} onChange={(e) => setPopup({ ...popup, endsAt: e.target.value })} /></Field>
      </div>
      {popup.title && <div className="card card-flat" style={{ padding: 16, marginBottom: 16 }}>
        <div className="small muted">Preview</div><strong>{popup.title}</strong>
        <p className="muted small" style={{ margin: "5px 0 0" }}>{popup.body}</p></div>}
      <BusyBtn busy={busy === "popup"} busyLabel="Processing Request">Save pop-up</BusyBtn>
    </form>
    </Collapsible>
  </div>);
}

function Appearance({ data, run, err, slug, go }: { data: R; run: Run; err: (e: unknown) => void; slug: string; go: (t: string) => void }) {
  const t = data.tenant;
  let faq0: { q: string; a: string }[] = [];
  try { faq0 = JSON.parse(t.faq_json || "[]"); } catch { faq0 = []; }
  const [form, setForm] = useState({
    theme: themeBySlug(t.theme).slug, accent: t.accent, landingLayout: t.landing_layout || themeBySlug(t.theme).landing,
    logoText: t.logo_text || "", heroTitle: t.hero_title || "", heroSubtitle: t.hero_subtitle || "", logoUrl: t.logo_url || "",
    seoTitle: t.seo_title || "", seoDescription: t.seo_description || "", seoKeywords: t.seo_keywords || "", ogImageUrl: t.og_image_url || "", faviconUrl: t.favicon_url || "",
    darkLogoUrl: readSvcSettings(t).cfg.darkLogoUrl,
  });
  const [faq, setFaq] = useState(faq0);
  const lt0 = (t.landing_text ?? {}) as R;
  const [landingText, setLandingText] = useState({
    topText: String(lt0.topText ?? ""), ctaText: String(lt0.ctaText ?? "Register free"),
    secondaryCtaText: String(lt0.secondaryCtaText ?? "See prices"),
    servicesHeading: String(lt0.servicesHeading ?? "Popular services"),
    whyHeading: String(lt0.whyHeading ?? ""), faqHeading: String(lt0.faqHeading ?? "Frequently asked questions"),
    feature1Title: String(lt0.feature1Title ?? ""), feature1Body: String(lt0.feature1Body ?? ""),
    feature2Title: String(lt0.feature2Title ?? ""), feature2Body: String(lt0.feature2Body ?? ""),
    feature3Title: String(lt0.feature3Title ?? ""), feature3Body: String(lt0.feature3Body ?? ""),
  });
  const setLT = (k: string, v: string) => setLandingText((x) => ({ ...x, [k]: v }));
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [dark, setDark] = useState(false);
  const [busy, setBusy] = useState(false);
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    try {
      // Logo, dark logo, favicon and OG image are free — always send form values.
      await run({ action: "a.appearance", ...form, faq, landingText }, "Appearance saved.");
      const { raw, cfg } = readSvcSettings(t);
      if (cfg.darkLogoUrl !== form.darkLogoUrl)
        await run({ action: "a.service-settings", settings: svcPayload(raw, { ...cfg, darkLogoUrl: form.darkLogoUrl }) });
      setTimeout(() => location.reload(), 700);
    } catch (ex) { err(ex); setBusy(false); }
  };
  return (<form onSubmit={save} style={{ display: "grid", gap: 16 }}>
    <PageHead title="Design" desc="Theme, landing page, branding and SEO. Groups start closed — open one at a time." />
    <Collapsible title="Theme" summary={themeBySlug(form.theme).name}>
    <div>
      <div className="spread">
        <div><h2 style={{ fontSize: "1.35rem" }}>Theme — layout, not just colour</h2>
          <p className="muted small" style={{ margin: "4px 0 0" }}>Four themes: sidebar, icon rail, top bar or shop — each changes landing hero, typography, animation and decoration. Applies to landing page, customer panel and this admin.</p></div>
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
      <div style={{ marginTop: 20, maxWidth: 760, marginInline: "auto" }}>
        <ThemeCarousel selected={form.theme} name={t.name} dark={dark}
          onSelect={(th) => setForm({ ...form, theme: th.slug, accent: th.accent, landingLayout: th.landing })} />
      </div>
      <div className="row" style={{ marginTop: 18 }}>
        <button type="button" className="btn btn-sm" onClick={() => {
          const blob = new Blob([JSON.stringify({ kind: "panelforge-theme", version: 1, ...form, faq, landingText }, null, 2)], { type: "application/json" });
          const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
          a.download = `${slug}-theme-backup.json`; a.click(); URL.revokeObjectURL(a.href);
        }}>Export theme backup</button>
        <label className="btn btn-sm" style={{ cursor: "pointer" }}>Import theme backup
          <input type="file" accept="application/json,.json" hidden onChange={async (e) => {
            const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
            try {
              const j = JSON.parse(await f.text());
              if (j.kind !== "panelforge-theme") throw new Error("That file is not a PanelForge theme backup.");
              const pick = (k: string, dflt: string) => typeof j[k] === "string" ? j[k] : dflt;
              setForm({ theme: themeBySlug(pick("theme", form.theme)).slug, accent: pick("accent", form.accent),
                landingLayout: pick("landingLayout", form.landingLayout), logoText: pick("logoText", ""),
                heroTitle: pick("heroTitle", ""), heroSubtitle: pick("heroSubtitle", ""), logoUrl: pick("logoUrl", ""),
                seoTitle: pick("seoTitle", ""), seoDescription: pick("seoDescription", ""), seoKeywords: pick("seoKeywords", ""),
                ogImageUrl: pick("ogImageUrl", ""), faviconUrl: pick("faviconUrl", ""), darkLogoUrl: pick("darkLogoUrl", form.darkLogoUrl) });
              if (Array.isArray(j.faq)) setFaq(j.faq.filter((x: R) => x && typeof x.q === "string" && typeof x.a === "string"));
              if (j.landingText && typeof j.landingText === "object")
                setLandingText((x) => ({ ...x, ...Object.fromEntries(Object.entries(j.landingText)
                  .filter(([k, v]) => k in x && typeof v === "string")) }));
              notify("Theme backup loaded — press Save to apply it.");
            } catch (ex) { err(ex); }
          }} />
        </label>
        <span className="small muted">Backup covers theme, colours, landing layout, branding, SEO and FAQ.</span>
      </div>
    </div>
    </Collapsible>
    <Collapsible title="Landing page" summary={form.landingLayout}>
      <div>
        <div className="landing-chips" role="radiogroup" aria-label="Landing layout">
          {LANDING_LAYOUTS.map((l) => (
            <button type="button" key={l.slug} role="radio" aria-checked={form.landingLayout === l.slug}
              className={`landing-chip${form.landingLayout === l.slug ? " on" : ""}`} title={l.blurb}
              onClick={() => setForm({ ...form, landingLayout: l.slug })}>{l.name}</button>
          ))}
        </div>
        <p className="small muted" style={{ marginTop: 12 }}>
          Preview live: <Link href={`/panel/${slug}`} target="_blank">open landing page</Link> after saving.
        </p>
        <div style={{ display: "grid", gap: 12, marginTop: 16 }}>
          <strong>Landing text</strong>
          <p className="small muted" style={{ margin: 0 }}>Every heading and button on your landing page, in your words. Blank fields use the default text.</p>
          <Field label="Top line (small text above the title)" hint="Blank = nothing shown.">
            <input className="input" name="topText" value={landingText.topText} onChange={(e) => setLT("topText", e.target.value)} placeholder="e.g. Trusted by 5,000+ customers" /></Field>
          <Field label="Hero title"><input className="input" name="heroTitle" value={form.heroTitle} onChange={(e) => setForm({ ...form, heroTitle: e.target.value })} placeholder={`Grow your accounts with ${t.name}…`} /></Field>
          <Field label="Hero subtitle"><textarea className="input" name="heroSubtitle" value={form.heroSubtitle} onChange={(e) => setForm({ ...form, heroSubtitle: e.target.value })} placeholder="Followers, likes and views at honest prices…" /></Field>
          <div className="grid grid-2">
            <Field label="Main button text"><input className="input" name="ctaText" value={landingText.ctaText} onChange={(e) => setLT("ctaText", e.target.value)} /></Field>
            <Field label="Second button text"><input className="input" name="secondaryCtaText" value={landingText.secondaryCtaText} onChange={(e) => setLT("secondaryCtaText", e.target.value)} /></Field>
            <Field label="Services heading"><input className="input" name="servicesHeading" value={landingText.servicesHeading} onChange={(e) => setLT("servicesHeading", e.target.value)} /></Field>
            <Field label="Why-choose-us heading"><input className="input" name="whyHeading" value={landingText.whyHeading} onChange={(e) => setLT("whyHeading", e.target.value)} placeholder={`Why choose ${t.name}?`} /></Field>
            <Field label="FAQ heading"><input className="input" name="faqHeading" value={landingText.faqHeading} onChange={(e) => setLT("faqHeading", e.target.value)} /></Field>
          </div>
          {[1, 2, 3].map((n) => (
            <div key={n} className="grid grid-2">
              <Field label={`Feature ${n} title`}><input className="input" name={`feature${n}Title`}
                value={landingText[`feature${n}Title` as keyof typeof landingText]}
                onChange={(e) => setLT(`feature${n}Title`, e.target.value)} /></Field>
              <Field label={`Feature ${n} text`}><input className="input" name={`feature${n}Body`}
                value={landingText[`feature${n}Body` as keyof typeof landingText]}
                onChange={(e) => setLT(`feature${n}Body`, e.target.value)} /></Field>
            </div>
          ))}
        </div>
      </div>
    </Collapsible>
    <Collapsible title="Logo & favicon" summary={form.logoText || t.name}>
      <div style={{ display: "grid", gap: 16 }}>
      <div style={{ display: "grid", gap: 16 }}>
        <div className="soc-media-box">
          <strong>Logo</strong>
          {form.logoUrl
            ? <img src={form.logoUrl} alt="Panel logo preview" className="soc-media-preview" />
            : <span className="small muted">No logo yet — your panel name shows instead.</span>}
          <span className="small muted">.svg or .png, recommended 520×128, transparent background.</span>
          <ImageUpload slug={slug} kind="logo" value={form.logoUrl} onChange={(url) => setForm({ ...form, logoUrl: url })} label="Upload" />
        </div>
        <div className="soc-media-box">
          <strong>Dark theme logo</strong>
          {form.darkLogoUrl
            ? <img src={form.darkLogoUrl} alt="Dark theme logo preview" className="soc-media-preview dark-bg" />
            : <span className="small muted">Optional. Shown when a customer uses dark mode; otherwise the main logo is used.</span>}
          <span className="small muted">.svg or .png, recommended 520×128, light colours on transparent.</span>
          <ImageUpload slug={slug} kind="dark logo" value={form.darkLogoUrl} onChange={(url) => setForm({ ...form, darkLogoUrl: url })} label="Upload" />
        </div>
        <div className="soc-media-box">
          <strong>Favicon</strong>
          {form.faviconUrl
            ? <img src={form.faviconUrl} alt="Favicon preview" className="soc-media-preview sq" />
            : <span className="small muted">No favicon yet — the browser tab shows a default icon.</span>}
          <span className="small muted">Square .png or .svg, recommended 512×512.</span>
          <ImageUpload slug={slug} kind="favicon" value={form.faviconUrl} onChange={(url) => setForm({ ...form, faviconUrl: url })} label="Upload" />
        </div>
        <Field label="Logo text"><input className="input" name="logoText" value={form.logoText} onChange={(e) => setForm({ ...form, logoText: e.target.value })} placeholder={t.name} /></Field>
        <WatermarkRow data={data} go={go} />
      </div>
      </div>
    </Collapsible>
    <Collapsible title="Colors" summary={form.accent}>
      <div>
        <Field label="Accent colour" hint="Tints links and highlights on your landing page and customer panel. Primary buttons stay blue for a consistent look."><div className="row">
          <input type="color" aria-label="Accent colour" value={form.accent} onChange={(e) => setForm({ ...form, accent: e.target.value })}
            style={{ width: 56, height: 48, border: "1px solid var(--line)", borderRadius: 14, background: "var(--surface)" }} />
          <input className="input" style={{ width: 150 }} name="accent" value={form.accent} onChange={(e) => setForm({ ...form, accent: e.target.value })} />
        </div></Field>
        <div className="row" aria-label="Colour presets">
          {["#2563eb", "#0d9488", "#7c3aed", "#db2777", "#ea580c", "#16a34a", "#0f172a"].map((c) => (
            <button key={c} type="button" aria-label={`Accent ${c}`} aria-pressed={form.accent === c}
              onClick={() => setForm({ ...form, accent: c })}
              style={{ width: 42, height: 42, borderRadius: "50%", background: c, cursor: "pointer",
                border: form.accent === c ? "3px solid var(--ink)" : "2px solid var(--line)" }} />
          ))}
        </div>
      </div>
    </Collapsible>
    <Collapsible title="SEO — Google & social sharing" summary={form.seoTitle || "Smart defaults"}>
      <div>
      <p className="muted small">Custom title/description for your panel on Google, WhatsApp and Facebook. Blank = smart defaults from your panel name.</p>
      <Field label="SEO title"><input className="input" name="seoTitle" value={form.seoTitle} onChange={(e) => setForm({ ...form, seoTitle: e.target.value })} placeholder={`${t.name} — Cheap SMM Panel | Followers, Likes, Views`} /></Field>
      <Field label="SEO description"><textarea className="input" name="seoDescription" value={form.seoDescription} onChange={(e) => setForm({ ...form, seoDescription: e.target.value })} placeholder="Buy Instagram followers, TikTok views, YouTube subscribers at honest prices. Fast delivery, secure payments accepted." /></Field>
      <div className="grid grid-2">
        <Field label="SEO keywords"><input className="input" name="seoKeywords" value={form.seoKeywords} onChange={(e) => setForm({ ...form, seoKeywords: e.target.value })} placeholder="smm panel, instagram followers, tiktok views" /></Field>
        <Field label="Share image (OG image)"><ImageUpload slug={slug} value={form.ogImageUrl} onChange={(url) => setForm({ ...form, ogImageUrl: url })} kind="share image" label="Upload share image" /></Field>
      </div>
      </div>
    </Collapsible>
    <Collapsible title="Landing FAQ" summary={`${faq.length} questions`}>
      <div>
      <div className="spread"><span className="small muted">Questions on your landing page</span>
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
    </Collapsible>
    <div className="save-bar"><BusyBtn busy={busy} busyLabel="Processing Request">Save appearance</BusyBtn></div>
  </form>);
}


/** Stable field component (defined once) — inline components remount on
    every keystroke and steal focus / close the phone keyboard. */
function IntField({ label, name, value, onChange, ph, type, hint }: {
  label: string; name: string; value: string; onChange: (v: string) => void;
  ph?: string; type?: string; hint?: string;
}) {
  return <Field label={label} hint={hint}>
    <input className="input" name={name} type={type || "text"} spellCheck={false} autoComplete="off"
      value={value} placeholder={ph} onChange={(e) => onChange(e.target.value)} />
  </Field>;
}
function Integrations({ data, run, err }: { data: R; run: Run; err: (e: unknown) => void }) {
  const t = data.tenant;
  const configured = data.integrationsConfigured ?? {};
  const [open, setOpen] = useState("");
  const [busy, setBusy] = useState("");
  const [form, setForm] = useState({
    whatsapp: t.whatsapp || "", telegram: t.telegram || "", gaId: t.ga_id || "", gtmId: t.gtm_id || "",
    metaPixelId: t.meta_pixel_id || "", tiktokPixelId: t.tiktok_pixel_id || "",
    socialInstagram: t.social_instagram || "", socialTiktok: t.social_tiktok || "",
    socialYoutube: t.social_youtube || "", socialFacebook: t.social_facebook || "",
    socialX: t.social_x || "", socialDiscord: t.social_discord || "", supportEmail: t.support_email || "",
    smtpHost: "", smtpPort: "587", smtpUser: "", smtpPass: "", smtpFrom: "", smtpSecure: false,
    webhookUrl: t.webhook_url || "", webhookSecret: "", telegramBotToken: "", telegramChatId: t.telegram_chat_id || "",
    discordWebhook: "", slackWebhook: "",
    turnstileSiteKey: t.turnstile_site_key || "", turnstileSecret: "",
    livechatProvider: t.livechat_provider || "", livechatId: t.livechat_id || "",
    customHeadCode: t.custom_head_code || "", customFooterCode: t.custom_footer_code || "",
    oauthGoogleEnabled: Boolean(t.oauth_google_enabled), oauthGoogleClientId: t.oauth_google_client_id || "", oauthGoogleSecret: "",
    oauthDiscordEnabled: Boolean(t.oauth_discord_enabled), oauthDiscordClientId: t.oauth_discord_client_id || "", oauthDiscordSecret: "",
    oauthVkEnabled: Boolean(t.oauth_vk_enabled), oauthVkClientId: t.oauth_vk_client_id || "", oauthVkSecret: "",
    oauthTelegramEnabled: Boolean(t.oauth_telegram_enabled), oauthTelegramBotUsername: t.oauth_telegram_bot_username || "", oauthTelegramBotToken: "",
  });
  const callbackUrl = (provider: string) =>
    `${typeof location !== "undefined" ? location.origin : ""}/api/oauth/${provider}/callback/${t.slug}`;
  const oauthFields = (provider: string, label: string, idKey: string, secretKey: string,
    enabledKey: string, steps: string[], idLabel = "Client ID", secretLabel = "Client secret") => (<>
    <SwitchRow label={`${label} login`} hint={`Show "Continue with ${label}" on your panel login and signup.`}
      checked={Boolean((form as R)[enabledKey])} onChange={(v) => set(enabledKey, v)} />
    <Field label="Callback / redirect URL (paste this in the provider app)">
      <CopyField label="Callback URL" value={callbackUrl(provider)} /></Field>
    <ol className="small muted" style={{ margin: 0, paddingInlineStart: 18, display: "grid", gap: 4 }}>
      {steps.map((step, i) => <li key={i}>{step}</li>)}
    </ol>
    <IntField label={idLabel} name={idKey} value={String((form as R)[idKey] ?? "")} onChange={(v) => set(idKey, v)} />
    <IntField label={secretLabel} name={secretKey} value={String((form as R)[secretKey] ?? "")}
      onChange={(v) => set(secretKey, v)} type="password" hint="Encrypted. Blank keeps the saved secret." />
  </>);
  const set = (k: string, v: string | boolean) => setForm({ ...form, [k]: v });
  const save = async (keys: string[]) => {
    setBusy("save");
    try {
      const body: R = { action: "a.integrations" };
      keys.forEach((k) => { body[k] = (form as R)[k]; });
      await run(body, "Saved. It now works on your panel.");
      setOpen("");
    } catch (e) { err(e); } finally { setBusy(""); }
  };
  const test = async (kind: string) => {
    setBusy(kind);
    try { const r = await run({ action: "a.integration-test", kind }); notify(r.message); }
    catch (e) { err(e); } finally { setBusy(""); }
  };
  type Card = { id: string; name: string; brand: string; purpose: string; on: boolean; help: string;
    keys: string[]; testKind?: string; fields: React.ReactNode };
  const cards: Card[] = [
    { id: "ga", name: "Google Analytics 4", brand: "Google Analytics", purpose: "Visitor analytics on your panel", on: Boolean(form.gaId), keys: ["gaId"], testKind: "ga",
      help: "Google Analytics → Admin → Data streams → your web stream → Measurement ID (starts with G-).",
      fields: <IntField label="Measurement ID" name="gaId" value={String((form as R).gaId ?? "")} onChange={(v) => set("gaId", v)} ph="G-XXXXXXXXXX…" /> },
    { id: "gtm", name: "Google Tag Manager", brand: "Google Tag Manager", purpose: "Manage all tags in one place", on: Boolean(form.gtmId), keys: ["gtmId"], testKind: "gtm",
      help: "tagmanager.google.com → your container ID (starts with GTM-).",
      fields: <IntField label="Container ID" name="gtmId" value={String((form as R).gtmId ?? "")} onChange={(v) => set("gtmId", v)} ph="GTM-XXXXXXX…" /> },
    { id: "meta", name: "Meta Pixel", brand: "Facebook", purpose: "Facebook/Instagram ad tracking", on: Boolean(form.metaPixelId), keys: ["metaPixelId"], testKind: "meta",
      help: "Meta Events Manager → your pixel → Pixel ID (numbers only).",
      fields: <IntField label="Pixel ID" name="metaPixelId" value={String((form as R).metaPixelId ?? "")} onChange={(v) => set("metaPixelId", v)} ph="123456789012345…" /> },
    { id: "tiktokpx", name: "TikTok Pixel", brand: "TikTok", purpose: "TikTok ad tracking", on: Boolean(form.tiktokPixelId), keys: ["tiktokPixelId"], testKind: "tiktok",
      help: "TikTok Ads Manager → Events → your pixel ID.",
      fields: <IntField label="Pixel ID" name="tiktokPixelId" value={String((form as R).tiktokPixelId ?? "")} onChange={(v) => set("tiktokPixelId", v)} ph="CXXXXXXXXXXXXXXXXXXX…" /> },
    { id: "whatsapp", name: "WhatsApp", brand: "WhatsApp", purpose: "Floating chat button for customers", on: Boolean(form.whatsapp), keys: ["whatsapp"],
      help: "Your WhatsApp number with country code, no plus sign.",
      fields: <IntField label="WhatsApp number" name="whatsapp" value={String((form as R).whatsapp ?? "")} onChange={(v) => set("whatsapp", v)} ph="923001234567…" /> },
    { id: "telegram", name: "Telegram", brand: "Telegram", purpose: "Channel/group link in footer", on: Boolean(form.telegram), keys: ["telegram"],
      help: "Your public Telegram username.",
      fields: <IntField label="Telegram username" name="telegram" value={String((form as R).telegram ?? "")} onChange={(v) => set("telegram", v)} ph="@yourpanel…" /> },
    { id: "instagram", name: "Instagram", brand: "Instagram", purpose: "Social link in footer", on: Boolean(form.socialInstagram), keys: ["socialInstagram"],
      help: "Your Instagram username.", fields: <IntField label="Instagram username" name="socialInstagram" value={String((form as R).socialInstagram ?? "")} onChange={(v) => set("socialInstagram", v)} ph="@yourpanel…" /> },
    { id: "tiktok", name: "TikTok", brand: "TikTok", purpose: "Social link in footer", on: Boolean(form.socialTiktok), keys: ["socialTiktok"],
      help: "Your TikTok username.", fields: <IntField label="TikTok username" name="socialTiktok" value={String((form as R).socialTiktok ?? "")} onChange={(v) => set("socialTiktok", v)} ph="@yourpanel…" /> },
    { id: "youtube", name: "YouTube", brand: "YouTube", purpose: "Social link in footer", on: Boolean(form.socialYoutube), keys: ["socialYoutube"],
      help: "Channel handle or full URL.", fields: <IntField label="YouTube channel" name="socialYoutube" value={String((form as R).socialYoutube ?? "")} onChange={(v) => set("socialYoutube", v)} ph="@yourchannel…" /> },
    { id: "facebook", name: "Facebook", brand: "Facebook", purpose: "Social link in footer", on: Boolean(form.socialFacebook), keys: ["socialFacebook"],
      help: "Page name or full URL.", fields: <IntField label="Facebook page" name="socialFacebook" value={String((form as R).socialFacebook ?? "")} onChange={(v) => set("socialFacebook", v)} ph="yourpage…" /> },
    { id: "x", name: "X (Twitter)", brand: "X", purpose: "Social link in footer", on: Boolean(form.socialX), keys: ["socialX"],
      help: "Your X username.", fields: <IntField label="X username" name="socialX" value={String((form as R).socialX ?? "")} onChange={(v) => set("socialX", v)} ph="@yourpanel…" /> },
    { id: "discordlink", name: "Discord server", brand: "Discord", purpose: "Invite link in footer", on: Boolean(form.socialDiscord), keys: ["socialDiscord"],
      help: "Discord server invite code or full invite URL.",
      fields: <IntField label="Discord invite" name="socialDiscord" value={String((form as R).socialDiscord ?? "")} onChange={(v) => set("socialDiscord", v)} ph="discord.gg/yourserver…" /> },
    { id: "tgbot", name: "Telegram Bot alerts", brand: "Telegram", purpose: "Order/payment alerts to your chat", on: Boolean(configured.telegramBot), keys: ["telegramBotToken", "telegramChatId"], testKind: "telegram",
      help: "Create a bot with @BotFather for the token. Chat ID: message your bot, then open api.telegram.org/bot<token>/getUpdates. Secret fields blank = keep saved.",
      fields: <><IntField label="Bot token (from @BotFather)" name="telegramBotToken" value={String((form as R).telegramBotToken ?? "")} onChange={(v) => set("telegramBotToken", v)} type="password" hint="Blank keeps the saved token." />
        <IntField label="Chat ID" name="telegramChatId" value={String((form as R).telegramChatId ?? "")} onChange={(v) => set("telegramChatId", v)} ph="-1001234567890…" /></> },
    { id: "discordwh", name: "Discord Webhook", brand: "Discord", purpose: "Alerts posted to a Discord channel", on: Boolean(configured.discordWebhook), keys: ["discordWebhook"], testKind: "discord",
      help: "Discord channel → Edit Channel → Integrations → Webhooks → New Webhook → Copy URL. Blank = keep saved.",
      fields: <IntField label="Webhook URL" name="discordWebhook" value={String((form as R).discordWebhook ?? "")} onChange={(v) => set("discordWebhook", v)} ph="https://discord.com/api/webhooks/…" hint="Blank keeps the saved URL." /> },
    { id: "slackwh", name: "Slack Webhook", brand: "Slack", purpose: "Alerts posted to a Slack channel", on: Boolean(configured.slackWebhook), keys: ["slackWebhook"], testKind: "slack",
      help: "Slack app → Incoming Webhooks → add to a channel → copy the webhook URL. Blank = keep saved.",
      fields: <IntField label="Incoming webhook URL" name="slackWebhook" value={String((form as R).slackWebhook ?? "")} onChange={(v) => set("slackWebhook", v)} ph="https://hooks.slack.com/services/…" hint="Blank keeps the saved URL." /> },
    { id: "webhook", name: "Custom Webhook", brand: "Webhook", purpose: "Signed events to your own server", on: Boolean(configured.webhook || form.webhookUrl), keys: ["webhookUrl", "webhookSecret"], testKind: "webhook",
      help: "Your server receives POST events signed with the secret (x-panelforge-signature header).",
      fields: <><IntField label="Webhook URL" name="webhookUrl" value={String((form as R).webhookUrl ?? "")} onChange={(v) => set("webhookUrl", v)} ph="https://your-server.example/hook…" />
        <IntField label="Signing secret" name="webhookSecret" value={String((form as R).webhookSecret ?? "")} onChange={(v) => set("webhookSecret", v)} type="password" hint="Blank keeps the saved secret." /></> },
    { id: "smtp", name: "SMTP email", brand: "Email", purpose: "Send customer emails from your address", on: Boolean(configured.smtp), keys: ["smtpHost", "smtpPort", "smtpUser", "smtpPass", "smtpFrom", "smtpSecure", "supportEmail"], testKind: "smtp",
      help: "From your mail provider (Gmail app password, Zoho, your hosting). Secret fields blank = keep saved.",
      fields: <><IntField label="SMTP host" name="smtpHost" value={String((form as R).smtpHost ?? "")} onChange={(v) => set("smtpHost", v)} ph="smtp.gmail.com…" />
        <IntField label="SMTP port" name="smtpPort" value={String((form as R).smtpPort ?? "")} onChange={(v) => set("smtpPort", v)} ph="587…" />
        <IntField label="SMTP user" name="smtpUser" value={String((form as R).smtpUser ?? "")} onChange={(v) => set("smtpUser", v)} />
        <IntField label="SMTP password" name="smtpPass" value={String((form as R).smtpPass ?? "")} onChange={(v) => set("smtpPass", v)} type="password" hint="Blank keeps the saved password." />
        <IntField label="From address" name="smtpFrom" value={String((form as R).smtpFrom ?? "")} onChange={(v) => set("smtpFrom", v)} ph="support@yourpanel.com…" />
        <IntField label="Support email (shown to customers)" name="supportEmail" value={String((form as R).supportEmail ?? "")} onChange={(v) => set("supportEmail", v)} ph="support@yourpanel.com…" type="email" />
        <label className="row"><input type="checkbox" checked={form.smtpSecure}
          onChange={(e) => set("smtpSecure", e.target.checked)} /> Implicit TLS (port 465)</label></> },
    { id: "turnstile", name: "Cloudflare Turnstile", brand: "Cloudflare", purpose: "Bot protection on login/signup", on: Boolean(form.turnstileSiteKey), keys: ["turnstileSiteKey", "turnstileSecret"], testKind: "turnstile",
      help: "Cloudflare dashboard → Turnstile → Add site. Copy site key and secret key. Secret blank = keep saved.",
      fields: <><IntField label="Site key" name="turnstileSiteKey" value={String((form as R).turnstileSiteKey ?? "")} onChange={(v) => set("turnstileSiteKey", v)} />
        <IntField label="Secret key" name="turnstileSecret" value={String((form as R).turnstileSecret ?? "")} onChange={(v) => set("turnstileSecret", v)} type="password" hint="Blank keeps the saved secret." /></> },
    { id: "livechat", name: "Live chat widget", brand: "Live chat", purpose: "Crisp or Tawk.to chat on your panel", on: Boolean(form.livechatId), keys: ["livechatProvider", "livechatId"],
      help: "Crisp: Settings → Website Settings → Website ID. Tawk.to: property ID from your chat link.",
      fields: <><Field label="Provider"><select className="input" name="livechatProvider" value={form.livechatProvider}
          onChange={(e) => set("livechatProvider", e.target.value)}>
          <option value="">None</option><option value="crisp">Crisp</option><option value="tawk">Tawk.to</option>
        </select></Field>
        <IntField label="Website / property ID" name="livechatId" value={String((form as R).livechatId ?? "")} onChange={(v) => set("livechatId", v)} /></> },
    { id: "customcode", name: "Custom code", brand: "Custom code", purpose: "Extra scripts in head/footer", on: Boolean(form.customHeadCode || form.customFooterCode), keys: ["customHeadCode", "customFooterCode"],
      help: "Advanced: bad code can break your panel. It runs on your panel pages only, never in admin.",
      fields: <><Field label="Custom head code"><textarea className="input" name="customHeadCode" rows={5} spellCheck={false}
          value={form.customHeadCode} onChange={(e) => set("customHeadCode", e.target.value)} /></Field>
        <Field label="Custom footer code"><textarea className="input" name="customFooterCode" rows={5} spellCheck={false}
          value={form.customFooterCode} onChange={(e) => set("customFooterCode", e.target.value)} /></Field></> },
  ];
  cards.push(
    { id: "oauth-google", name: "Google login", brand: "Google", purpose: "Customers log in with Google",
      on: Boolean(form.oauthGoogleEnabled && form.oauthGoogleClientId),
      keys: ["oauthGoogleEnabled", "oauthGoogleClientId", "oauthGoogleSecret"],
      help: "Uses your own Google app, so the consent screen shows your panel name.",
      fields: oauthFields("google", "Google", "oauthGoogleClientId", "oauthGoogleSecret", "oauthGoogleEnabled", [
        "Open Google Cloud Console → APIs & Services → Credentials.",
        "Create OAuth client ID → Web application.",
        "Under Authorized redirect URIs paste the callback URL above, then save.",
        "Copy the Client ID and Client secret here, turn the toggle on and Save.",
      ]) },
    { id: "oauth-discord", name: "Discord login", brand: "Discord", purpose: "Customers log in with Discord",
      on: Boolean(form.oauthDiscordEnabled && form.oauthDiscordClientId),
      keys: ["oauthDiscordEnabled", "oauthDiscordClientId", "oauthDiscordSecret"],
      help: "Uses your own Discord application.",
      fields: oauthFields("discord", "Discord", "oauthDiscordClientId", "oauthDiscordSecret", "oauthDiscordEnabled", [
        "Open discord.com/developers/applications → New Application.",
        "OAuth2 → Redirects → Add Redirect and paste the callback URL above.",
        "Copy the Client ID and Client Secret here, turn the toggle on and Save.",
      ]) },
    { id: "oauth-telegram", name: "Telegram login", brand: "Telegram", purpose: "Customers log in with Telegram",
      on: Boolean(form.oauthTelegramEnabled && form.oauthTelegramBotUsername),
      keys: ["oauthTelegramEnabled", "oauthTelegramBotUsername", "oauthTelegramBotToken"],
      help: "Uses the official Telegram Login Widget with your bot.",
      fields: oauthFields("telegram", "Telegram", "oauthTelegramBotUsername", "oauthTelegramBotToken", "oauthTelegramEnabled", [
        "Message @BotFather → /newbot and create a bot.",
        "Send /setdomain to BotFather, pick your bot, and set your panel domain (the domain in the callback URL).",
        "Copy the bot username and bot token here, turn the toggle on and Save.",
      ], "Bot username (without @)", "Bot token") },
    { id: "oauth-vk", name: "VK login", brand: "VK", purpose: "Customers log in with VK ID",
      on: Boolean(form.oauthVkEnabled && form.oauthVkClientId),
      keys: ["oauthVkEnabled", "oauthVkClientId", "oauthVkSecret"],
      help: "Uses VK ID (OAuth 2.1 with PKCE). The secret is optional for VK ID apps.",
      fields: oauthFields("vk", "VK", "oauthVkClientId", "oauthVkSecret", "oauthVkEnabled", [
        "Open id.vk.com → create an application (VK ID).",
        "Add the callback URL above as the trusted redirect URI, exactly as shown.",
        "Copy the application ID here (secret optional), turn the toggle on and Save.",
      ], "Application ID", "Service token / secret (optional)") },
  );
  const groups: [string, string[]][] = [
    ["Social login", ["oauth-google", "oauth-discord", "oauth-telegram", "oauth-vk"]],
    ["Analytics", ["ga", "gtm", "meta", "tiktokpx"]],
    ["Chat & social", ["whatsapp", "telegram", "instagram", "tiktok", "youtube", "facebook", "x", "discordlink"]],
    ["Alerts & automation", ["tgbot", "discordwh", "slackwh", "webhook"]],
    ["Email, security & more", ["smtp", "turnstile", "livechat", "customcode"]],
  ];
  const active = cards.find((c) => c.id === open);
  return (<div style={{ display: "grid", gap: 18 }}>
    <PageHead title="Integrations" desc="Social login first, then service integrations. Tap Connect — each popup saves only that integration." />
    {groups.map(([group, ids]) => (
      <section key={group} className="card" style={{ padding: 0, overflow: "hidden" }}>
        <h3 style={{ fontSize: "1rem", margin: 0, padding: "16px 18px 10px" }}>{group}</h3>
        <div>
          {ids.map((id) => { const c = cards.find((x) => x.id === id)!; return (
            <div key={id} className="spread" style={{ borderTop: "1px solid var(--line)", padding: "14px 18px", gap: 14 }}>
              <span className="row" style={{ gap: 14, minWidth: 0 }}>
                <SocialBadge name={c.brand} size={44} />
                <span style={{ minWidth: 0 }}>
                  <strong style={{ display: "block" }}>{c.name}</strong>
                  <span className="small muted">{c.purpose}</span>
                </span>
              </span>
              <span className="row" style={{ gap: 10, flex: "none" }}>
                <span className={`chip ${c.on ? "chip-ok" : ""}`}>{c.on ? "Connected" : "Not connected"}</span>
                <button type="button" className={`btn btn-sm${c.on ? "" : " btn-primary"}`}
                  aria-haspopup="dialog" onClick={() => setOpen(id)}>{c.on ? "Configure" : "Connect"}</button>
              </span>
            </div>); })}
        </div>
      </section>
    ))}
    {active && <Modal title={active.name} onClose={() => setOpen("")}
      footer={<>
        <button type="button" className="btn" onClick={() => setOpen("")}>Cancel</button>
        {active.testKind && <BusyBtn busy={busy === active.testKind} busyLabel="Processing Request"
          className="btn" onClick={() => test(active.testKind!)}>Test</BusyBtn>}
        <BusyBtn busy={busy === "save"} busyLabel="Processing Request" onClick={() => save(active.keys)}>Save {active.name}</BusyBtn>
      </>}>
      <p className="muted small" style={{ margin: 0 }}>{active.purpose}. {active.help}</p>
      {active.fields}
      {active.testKind && <p className="small muted" style={{ margin: 0 }}>Save first, then Test — tests use saved values.</p>}
    </Modal>}
  </div>);
}

function Domain({ data, run, err, ok }: { data: R; run: Run; err: (e: unknown) => void; ok: (t: string) => void }) {
  const t = data.tenant;
  const [domain, setDomain] = useState(t.custom_domain
    || (typeof location !== "undefined" ? new URLSearchParams(location.search).get("domain") || "" : ""));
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
      <p className="muted small">Custom domain is included on Free and Premium. Use your own domain instead of the subdomain: add it, create the DNS records shown, then verify. Status is checked live — never faked.
        {t.custom_domain && <> Current: <strong>{t.custom_domain}</strong> <StatusChip status={t.domain_status} /></>}</p>
      <div className="row">
        <input className="input" style={{ maxWidth: 340 }} name="domain" spellCheck={false} value={domain}
          onChange={(e) => setDomain(e.target.value)} placeholder="yourpanel.com…" aria-label="Custom domain" />
        <BusyBtn busy={busy === "add"} busyLabel="Processing Request" onClick={async () => {
          setBusy("add");
          try { const r = await run({ action: "a.domain-add", domain }); setDns(r.dns); ok(r.message); }
          catch (e) { err(e); } finally { setBusy(""); }
        }}>Add domain</BusyBtn>
        {t.custom_domain && <BusyBtn busy={busy === "verify"} busyLabel="Processing Request" onClick={async () => {
          setBusy("verify");
          try { const r = await run({ action: "a.domain-verify" }); setDns(r.dns); ok(r.message); }
          catch (e) { err(e); } finally { setBusy(""); }
        }}>Verify DNS</BusyBtn>}
        {t.custom_domain && <button className="btn btn-danger" onClick={() => void askConfirm("Remove custom domain?").then(ok => { if (ok) void act({ action: "a.domain-remove" }, "Custom domain removed."); })}>Remove</button>}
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
  const [adminKey, setAdminKey] = useState(""); const [apiBusy, setApiBusy] = useState(false);
  return (<div className="grid grid-2" style={{ alignItems: "start" }}>
    <div className="card">
      <h2 style={{ fontSize: "1.35rem", marginBottom: 8 }}>Panel API for resellers</h2>
      <p className="muted">Your customers generate keys in their API tab. Standard SMM API v2. Prices are set by the server. Send <code>idempotency_key</code> so a retry never charges twice.</p>
      <Field label="Endpoint"><div className="row"><code style={{ overflowWrap: "anywhere" }}>POST {endpoint}</code><CopyBtn text={endpoint} /></div></Field>
      <p className="small muted">Preview domain fallback: <code>POST /api/v2?panel={slug}</code>.</p>
      <h3 style={{ fontSize: "1.05rem", margin: "16px 0 8px" }}>Money rules</h3>
      <ul className="muted" style={{ paddingInlineStart: 18, display: "grid", gap: 5, margin: 0 }}>
        <li>Wallet is in USD. Every credit and debit is recorded, and balance never goes below zero.</li>
        <li>Drip-feed charges per run when the run starts.</li>
        <li>Partial/canceled orders refund exactly once.</li>
        <li>Provider timeouts become needs-review — never auto-resent.</li>
      </ul>
      <h3 style={{ fontSize: "1.05rem", margin: "18px 0 8px" }}>Tenant Admin API</h3>
      <p className="muted small">Separate key for your own scripts: stats, wallet, orders, users, services, complete/cancel order.
        Header <code>x-admin-api-key</code>. Key is shown once only — save it somewhere safe.</p>
      <Field label="Admin API endpoint"><div className="row"><code style={{ overflowWrap: "anywhere" }}>POST {adminEndpoint}</code><CopyBtn text={adminEndpoint} /></div></Field>
      <div className="row">
        <button className="btn btn-primary" disabled={apiBusy} onClick={async () => {
          if (!(await askConfirm("Generate a new Admin API key? The old key stops working."))) return;
          setApiBusy(true);
          try { const r = await run({ action: "a.api-key-admin" }); setAdminKey(r.apiKey); ok("Admin API key generated — copy it now."); }
          catch (e) { err(e); } finally { setApiBusy(false); }
        }}>{apiBusy ? <Processing /> : "Generate Admin API key"}</button>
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
  const [range, setRange] = useState(30); const [page, setPage] = useState(0);
  const [now] = useState(() => Date.now());
  const daily: R[] = (data.daily ?? []).filter((d: R) =>
    range === 0 || new Date(String(d.day)).getTime() > now - range * 86400000);
  const sum = (key: string) => daily.reduce((a, d) => a + Number(d[key] ?? 0), 0);
  const revenue = sum("revenue"), cost = sum("cost");
  const maxRev = Math.max(1, ...daily.map((d) => Number(d.revenue)));
  return (<div style={{ display: "grid", gap: 16 }}>
    <div className="card">
      <div className="spread">
        <div><h2 style={{ fontSize: "1.35rem" }}>Statistics</h2>
          <p className="muted small" style={{ margin: "4px 0 0" }}>Revenue, provider cost and profit from orders.</p></div>
        <div className="row">
          {[[7, "7 days"], [30, "30 days"], [90, "90 days"], [0, "All loaded"]].map(([v, label]) => (
            <button key={String(v)} className={`btn btn-sm${range === v ? " btn-dark" : ""}`} onClick={() => setRange(Number(v))}>{label}</button>
          ))}
          <button className="btn btn-sm" onClick={() => downloadCsv("statistics.csv",
            [["day", "orders", "revenue", "cost", "profit"],
             ...daily.map((d) => [String(d.day).slice(0, 10), d.orders, d.revenue, d.cost,
               (Number(d.revenue) - Number(d.cost)).toFixed(6)])])}>Export CSV</button>
        </div>
      </div>
      <div className="grid grid-4" style={{ marginTop: 18 }}>
        {[["Orders", sum("orders")], ["Revenue", money(revenue)], ["Provider cost", money(cost)],
          ["Gross profit", money(revenue - cost)], ["Net profit", money(revenue - cost)],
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
            title={`${String(d.day).slice(0, 10)}: ${money(d.revenue)} revenue, ${money(Number(d.revenue) - Number(d.cost))} profit`} />)}
        </div>
        <div className="tbl-wrap" style={{ marginTop: 16 }}><table className="tbl">
          <thead><tr><th>Day</th><th>Orders</th><th>Revenue</th><th>Cost</th><th>Profit</th></tr></thead>
          <tbody>{[...daily].reverse().slice(page * 10, page * 10 + 10).map((d) => <tr key={String(d.day)}>
            <td>{String(d.day).slice(0, 10)}</td><td className="tnum">{d.orders}</td>
            <td className="tnum">{money(d.revenue)}</td><td className="tnum">{money(d.cost)}</td>
            <td className="tnum">{money(Number(d.revenue) - Number(d.cost))}</td></tr>)}</tbody></table></div>
        <Pager page={page} setPage={setPage} total={daily.length} />
      </>}
    </div>
  </div>);
}

function TopProviders({ data, go }: { data: R; go: (t: string) => void }) {
  const [search, setSearch] = useState(""); const [page, setPage] = useState(0);
  const rows: R[] = (data.topProviders ?? []).filter((p: R) =>
    `${p.name} ${p.category} ${p.description}`.toLowerCase().includes(search.toLowerCase()));
  return (<div className="card">
    <h2 style={{ fontSize: "1.35rem", marginBottom: 6 }}>Top Providers</h2>
    <p className="muted small">Platform-curated directory. Connect pre-fills name + API URL in Providers; you paste your own API key there. Keys are encrypted and never shared.</p>
    <Field label="Search providers"><input className="input" name="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Provider or category…" /></Field>
    {rows.length === 0 ? <Empty title="No curated providers yet." body="The platform owner adds providers here. You can still connect any SMM API v2 provider manually in Providers." /> :
      <div className="grid grid-2">{rows.slice(page * 10, page * 10 + 10).map((p) => (
        <article key={p.id} className="card card-flat">
          <div className="spread"><strong>{p.name}</strong>{p.category && <span className="chip">{p.category}</span>}</div>
          <p className="muted small">{p.description || "SMM API v2 provider."}</p>
          <p className="small muted" style={{ overflowWrap: "anywhere" }}>{p.url}</p>
          <button className="btn btn-primary btn-sm" onClick={() => {
            try { sessionStorage.setItem("pf-provider-prefill", JSON.stringify({ name: p.name, url: p.url })); } catch { /* ignore */ }
            go("providers");
          }}>Connect this provider</button>
        </article>))}</div>}
    <Pager page={page} setPage={setPage} total={rows.length} />
  </div>);
}

const MANAGER_ROLE_ART: Record<string, { color: string; path: string }> = {
  admin: { color: "#2563eb", path: "M12 2l8 3v6c0 5-3.4 9.4-8 11-4.6-1.6-8-6-8-11V5l8-3Zm-1.2 13.6 5-5-1.4-1.4-3.6 3.6-1.6-1.6-1.4 1.4 3 3Z" },
  moderator: { color: "#0d9488", path: "M12 3a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm0 12c4.4 0 8 2.2 8 5v1H4v-1c0-2.8 3.6-5 8-5Zm7.5-9.5 1 3h3.1l-2.5 1.9 1 3-2.6-1.9-2.6 1.9 1-3-2.5-1.9h3.1l1-3Z" },
  agent: { color: "#ea580c", path: "M12 2a8 8 0 0 1 8 8v4a3 3 0 0 1-3 3h-1v-7h4a8 8 0 0 0-16 0h4v7H7a3 3 0 0 1-3-3v-4a8 8 0 0 1 8-8Zm3 15.5V20a2 2 0 0 1-2 2h-2v-2h2v-2.5h2Z" },
  seo: { color: "#7c3aed", path: "M10.5 3a7.5 7.5 0 1 0 4.6 13.3l5 5 1.9-1.9-5-5A7.5 7.5 0 0 0 10.5 3Zm0 2a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11Zm-3 8.5 2.5-3 2 2 3.5-4.5 1.5 1.2-5 6.3-2-2-1.5 1.8-1-1.3Z" },
};
function Managers({ data, run, err }: { data: R; run: Run; err: (e: unknown) => void }) {
  const roles: R = data.managerRoles ?? {
    admin: { label: "Admin", hint: "Full access", permissions: data.managerPermissions ?? [] },
    moderator: { label: "Moderator", hint: "Orders, users, payments, support", permissions: ["orders", "users", "payments", "tickets", "statistics"] },
    agent: { label: "Agent", hint: "Support tickets and order help", permissions: ["orders", "tickets"] },
    seo: { label: "SEO", hint: "Design, pages and meta", permissions: ["appearance", "pages", "statistics"] },
  };
  const ownerPanels: R[] = data.ownerPanels ?? [{ id: data.tenant.id, name: data.tenant.name, slug: data.tenant.slug }];
  const [form, setForm] = useState({ email: "", role: "agent",
    permissions: [...(roles.agent?.permissions ?? ["orders", "tickets"])] as string[],
    panelIds: [data.tenant.id] as string[] });
  const [editTick, setEditTick] = useState(0);
  const act = async (b: R, m: string) => { try { const r = await run(b); if (r.message) notify(r.message); else notify(m); return true; } catch (e) { err(e); return false; } };
  const [page, setPage] = useState(0);
  const pickRole = (role: string) => setForm((f) => ({ ...f, role,
    permissions: [...(roles[role]?.permissions ?? [])] }));
  return (<div style={{ display: "grid", gap: 16 }}>
    <div className="card spread" style={{ alignItems: "center", gap: 18, flexWrap: "wrap" }}>
      <div style={{ minWidth: 240, flex: 1 }}>
        <strong>Your team, your rules</strong>
        <p className="small muted" style={{ margin: "6px 0 0" }}>Give Admin, Moderator, Agent or SEO access only to the panels and areas each person needs.</p>
      </div>
      <figure style={{ margin: 0, maxWidth: 300 }}>
        <img src="/illustrations/team-manager.svg" alt="Manager and team working together"
          style={{ width: "100%", height: "auto", borderRadius: 14 }} loading="lazy" />
        <figcaption className="small muted">Illustration by Kawalan Studio via IconScout</figcaption>
      </figure>
    </div>
    <PageHead title="Managers" desc="Staff roles with limited permissions, per panel. Permissions are enforced on the server and audit-logged."
      action={<AddGate label="+ Invite manager" title="Invite a manager" openSignal={editTick}>
    <form onSubmit={async (e) => {
      e.preventDefault();
      if (await act({ action: "a.manager-save", ...form }, "Manager saved."))
        setForm({ email: "", role: "agent", permissions: [...(roles.agent?.permissions ?? [])], panelIds: [data.tenant.id] });
    }} style={{ display: "grid", gap: 12 }}>
      <p className="muted small" style={{ margin: 0 }}>They log in with a platform account using this exact email, then open the panel admin.</p>
      <Field label="Manager email"><input className="input" type="email" name="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="manager@example.com…" /></Field>
      <Field label="Role">
        <div className="grid grid-2" style={{ gap: 10 }} role="radiogroup" aria-label="Manager role">
          {Object.entries(roles).map(([key, role]: [string, R]) => {
            const art = MANAGER_ROLE_ART[key] ?? MANAGER_ROLE_ART.agent;
            return (<button key={key} type="button" role="radio" aria-checked={form.role === key}
              className={`int-card${form.role === key ? " on" : ""}`}
              style={form.role === key ? { borderColor: art.color, outline: `2px solid ${art.color}` } : undefined}
              onClick={() => pickRole(key)}>
              <span className="social-badge" style={{ background: art.color, width: 44, height: 44 }} aria-hidden>
                <svg viewBox="0 0 24 24" fill="currentColor"><path d={art.path} /></svg></span>
              <strong>{role.label}</strong>
              <span className="small muted">{role.hint}</span>
            </button>);
          })}
        </div></Field>
      <Field label="Accessible panels">
        <div className="grid grid-2" style={{ gap: 8 }}>
          {ownerPanels.map((pn: R) => (
            <label key={pn.id} className="row small">
              <input type="checkbox" checked={form.panelIds.includes(pn.id)}
                onChange={(e) => setForm({ ...form, panelIds: e.target.checked
                  ? [...form.panelIds, pn.id] : form.panelIds.filter((x) => x !== pn.id) })} />
              {pn.name} <span className="muted">({pn.slug})</span>
            </label>
          ))}
        </div></Field>
      <Field label="Permissions" hint="Preset by role — fine-tune if needed.">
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
    </form></AddGate>} />
    <div className="card">
      {(data.managers ?? []).length === 0 ? <Empty title="No managers yet." body="Tap + Invite manager to add support staff." /> : (data.managers as R[]).slice(page * 10, page * 10 + 10).map((m: R) => {
        let perms: string[] = [];
        try { perms = JSON.parse(m.permissions || "[]"); } catch { perms = []; }
        const art = MANAGER_ROLE_ART[String(m.role || "agent").toLowerCase()] ?? MANAGER_ROLE_ART.agent;
        return (<div key={m.id} className="spread" style={{ borderBottom: "1px solid var(--line)", padding: "11px 0" }}>
          <div className="row" style={{ gap: 10 }}>
            <span className="social-badge" style={{ background: art.color, width: 38, height: 38 }} aria-hidden>
              <svg viewBox="0 0 24 24" fill="currentColor"><path d={art.path} /></svg></span>
            <span><strong>{m.email}</strong> <StatusChip status={m.status} />
              <span className="small muted" style={{ display: "block" }}>
                {roles[String(m.role || "").toLowerCase()]?.label ?? m.role} · {perms.join(", ") || "no permissions"}</span></span>
          </div>
          <div className="row">
            <button className="btn btn-sm" onClick={() => {
              setForm({ email: m.email, role: roles[String(m.role || "").toLowerCase()] ? String(m.role).toLowerCase() : "agent",
                permissions: perms, panelIds: [data.tenant.id] });
              setEditTick((x) => x + 1); }}>Edit</button>
            <button className="btn btn-sm btn-danger" onClick={() => void askConfirm(`Remove manager ${m.email} from this panel?`).then(ok => { if (ok) void act({ action: "a.manager-delete", managerId: m.id }, "Manager removed."); })}>Remove</button>
          </div>
        </div>);
      })}
      <Pager page={page} setPage={setPage} total={(data.managers ?? []).length} />
    </div>
  </div>);
}

function LanguageSettings({ data, run, err }: { data: R; run: Run; err: (e: unknown) => void }) {
  const t = data.tenant;
  const [form, setForm] = useState({ language: t.language || "en", currency: t.currency || "USD" });
  const languages = LANGUAGES;
  return (<div style={{ display: "grid", gap: 16 }}>
    <PageHead title="Language & Currency" desc="Panel language, direction and display currency." />
    <Collapsible title="Language & currency" summary={`${form.language.toUpperCase()} · ${form.currency}`}>
    <form onSubmit={async (e) => {
    e.preventDefault();
    try {
      await run({ action: "a.settings", name: t.name, theme: themeBySlug(t.theme).slug, accent: t.accent,
        announcement: t.announcement, paymentDetails: t.payment_details, whatsapp: t.whatsapp, telegram: t.telegram,
        language: form.language, currency: form.currency, minDeposit: t.min_deposit,
        guestOrderEnabled: t.guest_order_enabled, referralBonusPct: t.referral_bonus_pct,
        lowBalanceThreshold: t.low_balance_threshold }, "Language and currency saved.");
    } catch (ex) { err(ex); }
  }}>
    <p className="muted small">Panel direction switches to RTL for Urdu/Arabic. Wallet stays in USD; display currency converts with live rates. Customers can pick their own display currency in Account.</p>
    <div className="grid grid-2">
      <Field label="Panel language"><select className="input" name="language" value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })}>
        {languages.map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select></Field>
      <Field label="Default display currency"><select className="input" name="currency" value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })}>
        {CURRENCY_OPTIONS.map(([c, name]) => <option key={c} value={c}>{c} — {name}</option>)}</select></Field>
    </div>
    <p className="small muted">{LANGUAGES.length} languages · {CURRENCY_OPTIONS.length} currencies. Primary currency is the default customers see; wallet accounting stays in USD.</p>
    <button className="btn btn-primary">Save language</button>
    </form>
    </Collapsible>
  </div>);
}

function SupportFaq({ data, run, err, go }: { data: R; run: Run; err: (e: unknown) => void; go: (t: string) => void }) {
  const [replies, setReplies] = useState<string[]>(data.cannedReplies ?? []);
  const [draft, setDraft] = useState("");
  const act = async (next: string[]) => {
    try { await run({ action: "a.canned-save", replies: next }, "Canned replies saved."); setReplies(next); }
    catch (e) { err(e); }
  };
  const [page, setPage] = useState(0);
  return (<div style={{ display: "grid", gap: 16 }}>
    <PageHead title="Support & FAQ" desc="Canned replies, landing FAQ and ticket shortcuts." />
    <Collapsible title="Canned replies" summary={`${replies.length} replies`}>
    <div>
      <p className="muted small">One-click replies inside Support tickets.</p>
      <div className="row">
        <input className="input" style={{ flex: 1, minWidth: 200 }} name="canned" value={draft}
          onChange={(e) => setDraft(e.target.value)} placeholder="Example: Order is in progress, please wait 1–6 hours…" />
        <button className="btn btn-primary" onClick={() => { if (draft.trim()) { void act([...replies, draft.trim()]); setDraft(""); } }}>Add</button>
      </div>
      <div style={{ display: "grid", gap: 10, marginTop: 16 }}>
        {replies.length === 0 && <Empty title="No canned replies yet." />}
        {replies.slice(page * 10, page * 10 + 10).map((r, i) => (
          <div key={i} className="spread card card-flat" style={{ padding: 12 }}>
            <span>{r}</span>
            <button className="btn btn-sm btn-danger" onClick={() => act(replies.filter((_, j) => j !== page * 10 + i))}>Delete</button>
          </div>
        ))}
      </div>
      <Pager page={page} setPage={setPage} total={replies.length} />
    </div>
    </Collapsible>
    <div className="card">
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
  return (<div style={{ display: "grid", gap: 16 }}>
    <PageHead title="Notifications" desc="Which channels alert you for each event. Connect channels in Integrations." />
    <Collapsible title="Notification matrix" summary="Events × channels">
    <form onSubmit={async (e) => {
    e.preventDefault();
    try { await run({ action: "a.notification-matrix", matrix }, "Notification matrix saved."); } catch (ex) { err(ex); }
  }}>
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
    </form>
    </Collapsible>
  </div>);
}

const POPUP_ICONS: [string, string][] = [["none", "No icon"], ["gift", "Gift"], ["flame", "Flame"],
  ["star", "Star"], ["percent", "Percent"], ["megaphone", "Megaphone"], ["heart", "Heart"], ["zap", "Zap"]];
function popupIcon(icon: unknown, size = 18) {
  switch (String(icon || "none")) {
    case "gift": return <Gift size={size} aria-hidden />;
    case "flame": return <Flame size={size} aria-hidden />;
    case "star": return <Star size={size} aria-hidden />;
    case "percent": return <Percent size={size} aria-hidden />;
    case "megaphone": return <Megaphone size={size} aria-hidden />;
    case "heart": return <Heart size={size} aria-hidden />;
    case "zap": return <Zap size={size} aria-hidden />;
    default: return null;
  }
}
const popupKindLabel = (k: unknown) =>
  k === "service" ? "Service offer" : k === "promo" ? "Promo code" : "Standard";
const stripHtml = (v: unknown) => String(v ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

function Popups({ data, run, err }: { data: R; run: Run; err: (e: unknown) => void }) {
  const empty: R = { popupId: "", title: "", body: "", icon: "none", kind: "standard",
    serviceIds: "", discountPct: "", promoCode: "", onlyCustomers: false,
    target: "all", enabled: true, startsAt: "", endsAt: "" };
  const [form, setForm] = useState<R>(empty);
  const [page, setPage] = useState(0);
  const [editorKey, setEditorKey] = useState(0);
  const [linkOpen, setLinkOpen] = useState(false); const [linkUrl, setLinkUrl] = useState("");
  const [imageOpen, setImageOpen] = useState(false); const [imageUrl, setImageUrl] = useState("");
  const editorRef = useRef<HTMLDivElement | null>(null);
  const rangeRef = useRef<Range | null>(null);
  const act = async (b: R, m: string) => { try { await run(b, m); return true; } catch (e) { err(e); return false; } };
  const set = (patch: R) => setForm((f: R) => ({ ...f, ...patch }));
  const reset = () => { setForm(empty); setEditorKey((k) => k + 1); setLinkOpen(false); setImageOpen(false); };
  const syncBody = () => set({ body: editorRef.current?.innerHTML || "" });
  const saveSel = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount && editorRef.current?.contains(sel.anchorNode))
      rangeRef.current = sel.getRangeAt(0).cloneRange();
  };
  const exec = (cmd: string, value?: string) => {
    editorRef.current?.focus();
    if (rangeRef.current) {
      const sel = window.getSelection();
      sel?.removeAllRanges(); sel?.addRange(rangeRef.current);
    }
    if (cmd === "foreColor" || cmd === "fontSize") document.execCommand("styleWithCSS", false, "true");
    document.execCommand(cmd, false, value);
    saveSel(); syncBody();
  };
  const toolBtn = (label: React.ReactNode, title: string, cmd: string, value?: string, style?: React.CSSProperties) => (
    <button type="button" className="btn btn-sm" title={title} aria-label={title} style={{ padding: "4px 10px", ...style }}
      onMouseDown={(e) => e.preventDefault()} onClick={() => exec(cmd, value)}>{label}</button>
  );
  const plain = stripHtml(form.body);
  const previewServiceIds = String(form.serviceIds || "").split(/[\s,]+/).map((x) => x.trim()).filter(Boolean);
  const typeCard = (kind: string, label: string, preview: React.ReactNode) => (
    <label key={kind} className="card card-flat" style={{ padding: 12, display: "grid", gap: 8, cursor: "pointer",
      outline: form.kind === kind ? "3px solid var(--accent)" : "none" }}>
      <span className="row" style={{ gap: 8 }}>
        <input type="radio" name="popupKind" checked={form.kind === kind} onChange={() => set({ kind })} />
        <strong>{label}</strong></span>
      {preview}
    </label>
  );
  return (<div style={{ display: "grid", gap: 16 }}>
    <PageHead title="Pop-ups" desc="Pop-ups are offers and messages shown inside your panel. Announcements are separate — use Send announcement to message customers."
      action={<AddGate label="+ Create pop-up" title={form.popupId ? "Edit modal window" : "Creating modal window"} forceOpen={Boolean(form.popupId)}>
    <form onSubmit={async (e) => {
      e.preventDefault();
      const payload = { title: form.title, body: form.body, icon: form.icon, kind: form.kind,
        serviceIds: String(form.serviceIds || "").trim(),
        discountPct: Number(form.discountPct) || 0, promoCode: String(form.promoCode || "").trim(),
        onlyCustomers: Boolean(form.onlyCustomers), target: form.target, enabled: Boolean(form.enabled),
        startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : "",
        endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : "" };
      const done = form.popupId
        ? await act({ action: "a.popup-update", popupId: form.popupId, ...payload }, "Pop-up updated.")
        : await act({ action: "a.popup-add", ...payload }, "Pop-up created.");
      if (done) reset();
    }}>
      <p className="muted small">Pop-ups are for offers and messages shown in the panel. Announcements are separate — “Send announcement” messages customers directly.</p>
      <div className="grid grid-2">
        <Field label="Title"><input className="input" name="title" required value={form.title}
          onChange={(e) => set({ title: e.target.value })} placeholder="Big sale today…" /></Field>
        <Field label="Icon"><select className="input" name="icon" value={form.icon}
          onChange={(e) => set({ icon: e.target.value })}>
          {POPUP_ICONS.map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select></Field>
      </div>
      <div style={{ display: "grid", gap: 8, marginBottom: 14 }}>
        <strong className="small">Content</strong>
        <div className="row" style={{ gap: 4, flexWrap: "wrap" }} role="toolbar" aria-label="Content formatting">
          {toolBtn(<strong>B</strong>, "Bold", "bold")}
          {toolBtn(<em>i</em>, "Italic", "italic")}
          {toolBtn(<u>U</u>, "Underline", "underline")}
          {toolBtn(<s>S</s>, "Strikethrough", "strikeThrough")}
          {toolBtn("</>", "Code", "formatBlock", "<pre>")}
          <button type="button" className="btn btn-sm" style={{ padding: "4px 10px" }} title="Insert link"
            onMouseDown={(e) => { e.preventDefault(); saveSel(); }}
            onClick={() => { setLinkOpen(!linkOpen); setImageOpen(false); }}>Link</button>
          <button type="button" className="btn btn-sm" style={{ padding: "4px 10px" }} title="Insert image by URL"
            onMouseDown={(e) => { e.preventDefault(); saveSel(); }}
            onClick={() => { setImageOpen(!imageOpen); setLinkOpen(false); }}>Image</button>
          {toolBtn("Left", "Align left", "justifyLeft")}
          {toolBtn("Center", "Align center", "justifyCenter")}
          {toolBtn("Right", "Align right", "justifyRight")}
          {toolBtn("• List", "Bulleted list", "insertUnorderedList")}
          {toolBtn("1. List", "Numbered list", "insertOrderedList")}
          <select className="input" aria-label="Font size" defaultValue=""
            style={{ width: 110, minHeight: 34, padding: "4px 8px" }}
            onChange={(e) => { if (e.target.value) exec("fontSize", e.target.value); e.target.value = ""; }}>
            <option value="">Font size</option><option value="2">Small</option><option value="3">Normal</option>
            <option value="4">Large</option><option value="5">Bigger</option><option value="6">Huge</option>
          </select>
          <input type="color" aria-label="Text colour" defaultValue="#2563eb"
            style={{ width: 42, height: 34, border: "1px solid var(--line)", borderRadius: 10, background: "var(--surface)", cursor: "pointer" }}
            onChange={(e) => exec("foreColor", e.target.value)} />
          {toolBtn("↩", "Undo", "undo")}
          {toolBtn("↪", "Redo", "redo")}
        </div>
        <div className="row" style={{ gap: 4, flexWrap: "wrap" }} aria-label="Insert emoji">
          {["🎁", "🔥", "⭐", "💸", "🚀", "❤️", "⚡", "🎉", "💰", "👍"].map((em) => (
            <button key={em} type="button" className="btn btn-sm" style={{ padding: "4px 8px" }}
              aria-label={`Insert ${em}`} onMouseDown={(e) => e.preventDefault()}
              onClick={() => exec("insertText", em)}>{em}</button>
          ))}
        </div>
        {linkOpen && <div className="row" style={{ gap: 6 }}>
          <input className="input" style={{ flex: 1, minWidth: 180 }} aria-label="Link URL" placeholder="https://…"
            value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} />
          <button type="button" className="btn btn-sm btn-primary" onClick={() => {
            if (linkUrl.trim()) exec("createLink", linkUrl.trim());
            setLinkUrl(""); setLinkOpen(false);
          }}>Insert link</button>
        </div>}
        {imageOpen && <div className="row" style={{ gap: 6 }}>
          <input className="input" style={{ flex: 1, minWidth: 180 }} aria-label="Image URL" placeholder="Image URL https://…"
            value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} />
          <button type="button" className="btn btn-sm btn-primary" onClick={() => {
            if (imageUrl.trim()) exec("insertImage", imageUrl.trim());
            setImageUrl(""); setImageOpen(false);
          }}>Insert image</button>
        </div>}
        <div ref={(el) => {
            editorRef.current = el;
            if (el && el.dataset.loadedFor !== String(editorKey)) {
              el.innerHTML = form.body || ""; el.dataset.loadedFor = String(editorKey);
            }
          }}
          contentEditable suppressContentEditableWarning role="textbox" aria-multiline="true" aria-label="Pop-up content"
          onInput={syncBody} onMouseUp={saveSel} onKeyUp={saveSel} onBlur={() => { saveSel(); syncBody(); }}
          style={{ minHeight: 140, padding: 14, borderRadius: 14, border: "1px solid var(--line)",
            background: "var(--surface)", overflowWrap: "anywhere" }} />
        <span className="small muted">Select text, then use the toolbar. Formatting is saved as HTML.</span>
      </div>
      <div style={{ display: "grid", gap: 8, marginBottom: 14 }}>
        <strong className="small">Type</strong>
        <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))" }}>
          {typeCard("standard", "Standard", (
            <span style={{ display: "grid", gap: 4, textAlign: "center", padding: "10px 6px",
              border: "1px solid var(--line)", borderRadius: 12 }}>
              {popupIcon(form.icon, 22) && <span style={{ display: "grid", placeItems: "center" }}>{popupIcon(form.icon, 22)}</span>}
              <strong className="small">{form.title || "Your title"}</strong>
              <span className="small muted">{plain.slice(0, 80) || "Your message shows here."}</span>
            </span>))}
          {typeCard("service", "Service offer", (
            <span style={{ display: "grid", gap: 4, padding: "10px 6px",
              border: "1px solid var(--line)", borderRadius: 12 }}>
              {(previewServiceIds.length ? previewServiceIds.slice(0, 3) : ["101", "102"]).map((id) => (
                <span key={id} className="spread small"><span>Service ID {id}</span>
                  <strong>{Number(form.discountPct) ? `-${Number(form.discountPct)}%` : "discount"}</strong></span>
              ))}
            </span>))}
          {typeCard("promo", "Promo code", (
            <span style={{ display: "grid", placeItems: "center", padding: "14px 6px",
              border: "2px dashed var(--accent)", borderRadius: 12 }}>
              <strong style={{ fontSize: "1.3rem", letterSpacing: 2 }}>{String(form.promoCode || "CODE").toUpperCase()}</strong>
              <span className="small muted">customers copy this code</span>
            </span>))}
        </div>
      </div>
      {form.kind === "promo" && <Field label="Promo code" hint="Shown big in the pop-up so customers can copy it.">
        <input className="input" name="promoCode" value={form.promoCode} spellCheck={false}
          onChange={(e) => set({ promoCode: e.target.value })} placeholder="SALE20" /></Field>}
      {form.kind === "service" && <div className="grid grid-2">
        <Field label="Service IDs" hint="Comma separated, for example: 101, 102, 205">
          <input className="input" name="serviceIds" value={form.serviceIds} spellCheck={false}
            onChange={(e) => set({ serviceIds: e.target.value })} placeholder="101, 102" /></Field>
        <Field label="Discount %">
          <input className="input" name="discountPct" inputMode="decimal" value={form.discountPct}
            onChange={(e) => set({ discountPct: e.target.value })} placeholder="20" /></Field>
      </div>}
      <div style={{ display: "grid", gap: 4, marginBottom: 8 }}>
        <strong className="small">Options</strong>
        <SwitchRow label="Only for customers" hint="Show only to logged-in customers, not guests."
          checked={Boolean(form.onlyCustomers)} onChange={(v) => set({ onlyCustomers: v })} />
        <SwitchRow label="Enabled" hint="Turn off to hide this pop-up without deleting it."
          checked={Boolean(form.enabled)} onChange={(v) => set({ enabled: v })} />
      </div>
      <div className="grid grid-2">
        <Field label="Target"><select className="input" name="target" value={form.target} onChange={(e) => set({ target: e.target.value })}>
          <option value="all">Everyone</option><option value="guest">Guests (landing)</option><option value="customer">Customers</option></select></Field>
        <Field label="Starts"><input className="input" type="datetime-local" name="startsAt" value={form.startsAt} onChange={(e) => set({ startsAt: e.target.value })} /></Field>
        <Field label="Offer ending"><input className="input" type="datetime-local" name="endsAt" value={form.endsAt} onChange={(e) => set({ endsAt: e.target.value })} /></Field>
      </div>
      <div className="row"><button className="btn btn-primary">{form.popupId ? "Save pop-up" : "Create pop-up"}</button>
        {form.popupId && <button type="button" className="btn" onClick={reset}>Cancel edit</button>}</div>
    </form></AddGate>} />
    <div className="card">
      {(data.popups ?? []).length === 0 ? <Empty title="No pop-ups yet." body="Tap + Create pop-up for a sale or offer. Announcements are separate — use Send announcement to message customers." /> :
        (data.popups as R[]).slice(page * 10, page * 10 + 10).map((p: R) => (
          <div key={p.id} className="spread" style={{ borderBottom: "1px solid var(--line)", padding: "11px 0" }}>
            <div><span className="row" style={{ gap: 8 }}>{popupIcon(p.icon)}<strong>{p.title}</strong>
              <StatusChip status={p.enabled ? "active" : "disabled"} />
              <span className="chip">{popupKindLabel(p.kind)}</span>
              {p.icon && p.icon !== "none" && <span className="chip">{String(p.icon)}</span>}
              {Number(p.discount_pct) > 0 && <span className="chip chip-accent">-{Number(p.discount_pct)}%</span>}
              {p.promo_code && <span className="chip">{String(p.promo_code)}</span>}
              {truthy(p.only_customers) && <span className="chip">customers only</span>}</span>
              <div className="small muted">{p.target} · views {p.views} · dismissals {p.dismissals} · clicks {p.clicks}</div>
              <div className="small muted">{stripHtml(p.body).slice(0, 160)}</div></div>
            <div className="row">
              <button className="btn btn-sm" onClick={() => {
                setForm({ popupId: p.id, title: p.title, body: p.body || "", icon: p.icon || "none",
                  kind: p.kind || "standard",
                  serviceIds: Array.isArray(p.service_ids) ? p.service_ids.join(", ") : String(p.service_ids ?? ""),
                  discountPct: p.discount_pct == null ? "" : String(p.discount_pct),
                  promoCode: p.promo_code || "", onlyCustomers: truthy(p.only_customers),
                  target: p.target, enabled: Boolean(p.enabled),
                  startsAt: p.starts_at ? String(p.starts_at).slice(0, 16) : "",
                  endsAt: p.ends_at ? String(p.ends_at).slice(0, 16) : "" });
                setEditorKey((k) => k + 1);
              }}>Edit</button>
              <button className="btn btn-sm btn-danger" onClick={() => void askConfirm("Delete this pop-up?").then(ok => { if (ok) void act({ action: "a.popup-delete", popupId: p.id }, "Pop-up deleted."); })}>Delete</button>
            </div>
          </div>))}
      <Pager page={page} setPage={setPage} total={(data.popups ?? []).length} />
    </div>
  </div>);
}

function ServicesSettings({ data, run, err }: { data: R; run: Run; err: (e: unknown) => void }) {
  const { raw, cfg: cfg0 } = readSvcSettings(data.tenant);
  const [cfg, setCfg] = useState<SvcCfg>(cfg0);
  const [busy, setBusy] = useState(false);
  const setC = (patch: Partial<SvcCfg>) => setCfg((c) => ({ ...c, ...patch }));
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    try {
      await run({ action: "a.service-settings", settings: svcPayload(raw, cfg) }, "Services settings saved.");
    } catch (ex) { err(ex); } finally { setBusy(false); }
  };
  return (<form onSubmit={save} style={{ display: "grid", gap: 14 }}>
    <PageHead title="Services settings" desc="How ordering behaves for customers. Same settings as Control Panel → General settings → Services settings." />
    <section className="card" style={{ display: "grid", gap: 4 }}>
      <SwitchRow label="Cancel failed orders automatically" hint="When a provider rejects/fails an order, cancel it and refund the customer without waiting for you."
        checked={cfg.cancelFailedAuto} onChange={(v) => setC({ cancelFailedAuto: v })} />
      <SwitchRow label="Drip-feed orders" hint="Customers can split an order into runs over time (e.g. 100 per day)."
        checked={cfg.dripFeedEnabled} onChange={(v) => setC({ dripFeedEnabled: v })} />
      <SwitchRow label="Average completion time" hint="Show each service's average completion/start time to customers."
        checked={cfg.avgTimeEnabled} onChange={(v) => setC({ avgTimeEnabled: v })} />
      <SwitchRow label="Show API page" hint="Customers see the API page with their key and docs. Turn off to hide reseller API access."
        checked={cfg.showApiPage} onChange={(v) => setC({ showApiPage: v })} />
      <SwitchRow label="Multiple order page" hint="Customers can place several orders at once, one per line (mass order)."
        checked={cfg.multipleOrderPage} onChange={(v) => setC({ multipleOrderPage: v })} />
      <SwitchRow label="Form packages automatically" hint="Show the five quantity packages below as quick-pick buttons on the order form."
        checked={cfg.formPackagesAuto} onChange={(v) => setC({ formPackagesAuto: v })} />
      <SwitchRow label="Mark popular package" hint="Show a “Popular” mark on the default package so customers pick it faster."
        checked={cfg.showPopularMark} onChange={(v) => setC({ showPopularMark: v })} />
      <div className="grid grid-3" style={{ marginTop: 14 }}>
        {cfg.packageQuantities.map((q, i) => (
          <Field key={i} label={`Package ${i + 1}`}>
            <input className="input" name={`package${i + 1}`} inputMode="numeric" value={String(q)}
              onChange={(e) => setC({ packageQuantities: cfg.packageQuantities.map((x, j) =>
                j === i ? Math.max(0, Math.round(Number(e.target.value.replace(/[^0-9]/g, "")) || 0)) : x) })} />
          </Field>
        ))}
        <Field label="Default package">
          <select className="input" name="defaultQuantity" value={String(cfg.defaultQuantity)}
            onChange={(e) => setC({ defaultQuantity: Number(e.target.value) })}>
            {cfg.packageQuantities.map((q, i) => <option key={i} value={q}>Package {i + 1} — {q.toLocaleString()}</option>)}
          </select>
        </Field>
        <Field label="Show service prices as">
          <select className="input" name="priceDisplay" value={cfg.priceDisplay}
            onChange={(e) => setC({ priceDisplay: e.target.value })}>
            <option value="per1000">Per 1000 (standard SMM)</option>
            <option value="per100">Per 100</option>
            <option value="per10000">Per 10000</option>
          </select>
        </Field>
      </div>
      <p className="small muted" style={{ margin: 0 }}>Price display is display only — order charges are calculated the same either way.</p>
    </section>
    <div className="save-bar"><BusyBtn busy={busy} busyLabel="Processing Request">Save services settings</BusyBtn></div>
  </form>);
}

const REG_FIELD_TYPES: [string, string][] = [
  ["text", "Text"], ["email", "Email"], ["phone", "Phone"], ["number", "Number"],
  ["select", "Select (dropdown)"], ["checkbox", "Checkbox"],
];
function RegistrationFields({ data, run, err }: { data: R; run: Run; err: (e: unknown) => void }) {
  const parsed = parseJsonish<R[]>(data.tenant.registration_fields, []);
  const [fields, setFields] = useState<R[]>(Array.isArray(parsed) ? parsed : []);
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ label: "", type: "text", required: false, options: "" });
  const rawKey = typeof data.tenant.registration_fields === "string"
    ? data.tenant.registration_fields : JSON.stringify(data.tenant.registration_fields ?? []);
  useEffect(() => {
    const next = parseJsonish<R[]>(data.tenant.registration_fields, []);
    setFields(Array.isArray(next) ? next : []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rawKey]);
  const saveAll = async (next: R[], message: string) => {
    try { await run({ action: "a.registration-fields", fields: next }, message); setFields(next); return true; }
    catch (e) { err(e); return false; }
  };
  const openAdd = () => { setEditing(null); setForm({ label: "", type: "text", required: false, options: "" }); setOpen(true); };
  const openEdit = (i: number) => {
    const f = fields[i];
    setEditing(i);
    setForm({ label: f.label || "", type: f.type || "text", required: Boolean(f.required),
      options: Array.isArray(f.options) ? f.options.join("\n") : String(f.options || "") });
    setOpen(true);
  };
  return (<Collapsible title="Custom registration fields"
    summary={fields.length ? `${fields.length} extra field${fields.length === 1 ? "" : "s"} on signup` : "None — name, email, password only"}>
    <div style={{ display: "grid", gap: 12 }}>
      <div className="spread">
        <p className="muted small" style={{ margin: 0 }}>Extra questions customers answer when they register (e.g. WhatsApp number, city).</p>
        <button type="button" className="btn btn-primary" onClick={openAdd}>+ Add field</button>
      </div>
      {fields.length === 0 ? <Empty title="No custom fields yet." body="Tap + Add field to ask for a phone number, city or anything else at signup." />
        : fields.slice(page * 10, page * 10 + 10).map((f, i) => {
          const idx = page * 10 + i;
          return <div key={String(f.id ?? f.key ?? idx)} className="spread" style={{ borderBottom: "1px solid var(--line)", padding: "10px 0" }}>
            <div><strong>{f.label}</strong> <span className="chip">{f.type || "text"}</span>
              {f.required && <span className="chip chip-warn" style={{ marginLeft: 6 }}>required</span>}
              {Array.isArray(f.options) && f.options.length > 0 &&
                <div className="small muted">{f.options.join(" · ")}</div>}</div>
            <div className="row">
              <button type="button" className="btn btn-sm" onClick={() => openEdit(idx)}>Edit</button>
              <button type="button" className="btn btn-sm btn-danger" onClick={() => void askConfirm(`Delete the “${f.label}” registration field?`)
                .then((ok) => { if (ok) void saveAll(fields.filter((_, j) => j !== idx), "Registration field deleted."); })}>Delete</button>
            </div>
          </div>;
        })}
      <Pager page={page} setPage={setPage} total={fields.length} />
    </div>
    {open && <Modal title={editing == null ? "Add registration field" : "Edit registration field"} onClose={() => setOpen(false)}
      footer={<button type="button" className="btn" onClick={() => setOpen(false)}>Close</button>}>
      <form onSubmit={async (e) => {
        e.preventDefault();
        const prev = editing == null ? {} : fields[editing];
        const field: R = { ...prev, id: prev.id ?? prev.key ?? (slugify(form.label) || `field-${Date.now()}`),
          key: prev.key ?? prev.id ?? (slugify(form.label) || `field-${Date.now()}`),
          label: form.label.trim(), type: form.type, required: form.required,
          options: form.type === "select"
            ? form.options.split(/[\n,]/).map((o) => o.trim()).filter(Boolean) : [] };
        const next = editing == null ? [...fields, field] : fields.map((f, j) => j === editing ? field : f);
        if (await saveAll(next, editing == null ? "Registration field added." : "Registration field saved.")) setOpen(false);
      }}>
        <Field label="Label"><input className="input" name="label" required value={form.label}
          onChange={(e) => setForm({ ...form, label: e.target.value })} placeholder="WhatsApp number…" /></Field>
        <div className="grid grid-2">
          <Field label="Type"><select className="input" name="type" value={form.type}
            onChange={(e) => setForm({ ...form, type: e.target.value })}>
            {REG_FIELD_TYPES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select></Field>
          <label className="row" style={{ alignItems: "center", gap: 10, alignSelf: "end", marginBottom: 14 }}>
            <input type="checkbox" checked={form.required} onChange={(e) => setForm({ ...form, required: e.target.checked })} />
            <strong>Required</strong></label>
        </div>
        {form.type === "select" && <Field label="Options (one per line)">
          <textarea className="input" name="options" rows={4} value={form.options}
            onChange={(e) => setForm({ ...form, options: e.target.value })} placeholder={"Lahore\nKarachi\nFaisalabad"} /></Field>}
        <button className="btn btn-primary">{editing == null ? "Add field" : "Save field"}</button>
      </form>
    </Modal>}
  </Collapsible>);
}

const SYSTEM_PAGES: [string, string, string][] = [
  ["terms", "Terms of Service", "By using this panel you agree to these terms.\n\nWrite your terms of service here — what customers can order, delivery times, and what happens if a service drops."],
  ["privacy", "Privacy Policy", "We collect only the information needed to run your account and orders.\n\nWrite your privacy policy here — what you collect, why, and how customers can contact you about their data."],
  ["contact", "Contact", "Questions about an order or payment? Contact us and we will reply as soon as we can.\n\nAdd your WhatsApp number, Telegram or support email here."],
];
/** SEO indexing checks + warnings with one-tap optimize fixes. */
function SeoWarnings({ data, run, err }: { data: R; run: Run; err: (e: unknown) => void }) {
  const t = data.tenant;
  const pages: R[] = data.pages ?? [];
  const blog = pages.filter((p) => p.kind === "blog" && p.status === "published");
  const extra = pages.filter((p) => p.kind !== "blog" && p.status === "published" && p.page_type !== "link");
  const [busy, setBusy] = useState("");
  const fix = async (kind: string) => {
    setBusy(kind);
    try { const r = await run({ action: "a.seo-optimize", fix: kind }); notify(r.message || "Optimized."); }
    catch (e) { err(e); } finally { setBusy(""); }
  };
  type Warn = { level: "error" | "warn" | "ok"; text: string; fixKind?: string; fixLabel?: string };
  const warnings: Warn[] = [];
  const title = String(t.seo_title || "");
  const desc = String(t.seo_description || "");
  if (!title) warnings.push({ level: "error", text: "Meta title is empty — Google will invent one. Set a keyword title for your panel.", fixKind: "meta", fixLabel: "Optimize meta" });
  else if (title.length < 30 || title.length > 60) warnings.push({ level: "warn", text: `Meta title is ${title.length} characters — aim for 30–60 so it is not cut in search results.` });
  else warnings.push({ level: "ok", text: "Meta title length is good for indexing." });
  if (!desc) warnings.push({ level: "error", text: "Meta description is empty — search results will show random page text.", fixKind: "meta", fixLabel: "Optimize meta" });
  else if (desc.length < 70 || desc.length > 160) warnings.push({ level: "warn", text: `Meta description is ${desc.length} characters — aim for 70–160.` });
  else warnings.push({ level: "ok", text: "Meta description length is good." });
  if (!String(t.seo_keywords || "").trim()) warnings.push({ level: "warn", text: "No meta keywords set for the panel.", fixKind: "meta", fixLabel: "Add keywords" });
  if (!t.og_image_url) warnings.push({ level: "warn", text: "No share (OG) image — WhatsApp/Facebook shares will look plain. Upload one in Design → SEO." });
  else warnings.push({ level: "ok", text: "Share (OG) image is set." });
  if (!t.hero_title) warnings.push({ level: "warn", text: "Landing hero title is default — a custom title with your main keyword ranks better. Edit in Design → Landing page." });
  if (blog.length === 0) warnings.push({ level: "warn", text: "No published blog posts — blog posts are how panels get free Google traffic. Publish your first post below." });
  else {
    const missingMeta = blog.filter((p) => !p.meta_title || !p.meta_description).length;
    if (missingMeta) warnings.push({ level: "error", text: `${missingMeta} blog post(s) missing meta title/description.`, fixKind: "blog-meta", fixLabel: "Optimize blog meta" });
    else warnings.push({ level: "ok", text: `All ${blog.length} blog post(s) have meta title and description.` });
    const missingCover = blog.filter((p) => !p.cover_url).length;
    if (missingCover) warnings.push({ level: "warn", text: `${missingCover} blog post(s) have no cover image — posts with images get more clicks.` });
    const thin = blog.filter((p) => String(p.body || "").trim().length < 300).length;
    if (thin) warnings.push({ level: "warn", text: `${thin} blog post(s) are very short (under 300 characters) — thin content ranks poorly.` });
  }
  const pageMissingMeta = extra.filter((p) => !p.meta_title || !p.meta_description).length;
  if (pageMissingMeta) warnings.push({ level: "warn", text: `${pageMissingMeta} extra page(s) missing meta title/description.`, fixKind: "page-meta", fixLabel: "Optimize page meta" });
  const draftCount = pages.filter((p) => p.status === "draft").length;
  if (draftCount) warnings.push({ level: "warn", text: `${draftCount} draft page/post(s) are not indexed until published.` });
  warnings.push({ level: "ok", text: "Indexing: published pages and posts are public and crawlable; drafts and hidden/customer-only pages are not listed." });
  const icon = (level: string) => level === "error" ? "✕" : level === "warn" ? "!" : "✓";
  const color = (level: string) => level === "error" ? "var(--red)" : level === "warn" ? "var(--amber)" : "var(--green)";
  return (<section className="card" style={{ display: "grid", gap: 10 }}>
    <div className="spread"><strong>SEO warnings &amp; indexing checks</strong>
      <span className="chip">{warnings.filter((w) => w.level !== "ok").length} to fix</span></div>
    {warnings.map((w, i) => (
      <div key={i} className="spread" style={{ borderBottom: "1px solid var(--line)", padding: "8px 0", alignItems: "center" }}>
        <span className="row" style={{ gap: 10, alignItems: "flex-start" }}>
          <span aria-hidden style={{ width: 24, height: 24, borderRadius: "50%", flex: "none",
            display: "inline-flex", alignItems: "center", justifyContent: "center",
            border: `2px solid ${color(w.level)}`, color: color(w.level), fontWeight: 800, fontSize: 13 }}>{icon(w.level)}</span>
          <span className="small">{w.text}</span>
        </span>
        {w.fixKind && <BusyBtn busy={busy === w.fixKind} busyLabel="Processing Request" className="btn btn-sm"
          onClick={() => fix(w.fixKind!)}>{w.fixLabel || "Optimize"}</BusyBtn>}
      </div>
    ))}
  </section>);
}

function PagesAdmin({ data, run, err, slug, mode, go }: {
  data: R; run: Run; err: (e: unknown) => void; slug: string; mode: "pages" | "blog"; go: (t: string) => void;
}) {
  const blog = mode === "blog";
  const empty: R = { pageId: "", pageSlug: "", title: "", body: "", status: "published", sort: "0",
    kind: blog ? "blog" : "page", metaTitle: "", metaDescription: "", metaKeywords: "", excerpt: "", coverUrl: "",
    showInFooter: !blog, pageType: "page", linkUrl: "", visibility: blog ? "hidden" : "footer" };
  const [form, setForm] = useState<R>(empty);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const act = async (b: R, m: string) => { try { await run(b, m); return true; } catch (e) { err(e); return false; } };
  const all: R[] = data.pages ?? [];
  const rows = all.filter((p: R) => blog ? p.kind === "blog" : (p.kind ?? "page") !== "blog")
    .filter((p: R) => `${p.title} ${p.slug}`.toLowerCase().includes(search.toLowerCase()));
  const missingSystem = blog ? [] : SYSTEM_PAGES.filter(([s]) => !all.some((p: R) => p.slug === s));
  const openAdd = () => { setForm(empty); setOpen(true); };
  const openEdit = (p: R) => {
    setForm({ pageId: p.id, pageSlug: p.slug, title: p.title, body: p.body || "", status: p.status || "published",
      sort: String(p.sort ?? 0), kind: p.kind || (blog ? "blog" : "page"),
      metaTitle: p.meta_title || "", metaDescription: p.meta_description || "",
      excerpt: p.excerpt || "", coverUrl: p.cover_url || "", metaKeywords: p.meta_keywords || "",
      pageType: p.page_type || "page", linkUrl: p.link_url || "",
      visibility: p.visibility || (p.show_in_footer ? "footer" : "hidden"),
      showInFooter: p.show_in_footer == null ? !blog : Boolean(p.show_in_footer) });
    setOpen(true);
  };
  const t = data.tenant;
  return (<div style={{ display: "grid", gap: 16 }}>
    <PageHead title={blog ? "Meta SEO Blog" : "Extra pages"}
      desc={blog ? "Blog posts that bring Google traffic to your panel. Each post has its own meta title and description."
        : "Custom pages like refund policy, plus your Terms, Privacy and Contact pages — shown in the landing footer."}
      action={<button type="button" className="btn btn-primary" onClick={openAdd}>{blog ? "+ New blog post" : "+ Create page"}</button>} />
    {blog && <SeoWarnings data={data} run={run} err={err} />}
    {blog && <Collapsible title="Meta settings (SEO)" summary={t.seo_title || "Smart defaults from panel name"}>
      <div style={{ display: "grid", gap: 8 }}>
        <div className="small"><span className="muted">Meta title:</span> <strong>{t.seo_title || `${t.name} — Cheap SMM Panel | Followers, Likes, Views`}</strong></div>
        <div className="small"><span className="muted">Meta description:</span> {t.seo_description || "Smart default from your panel name and services."}</div>
        {t.seo_keywords && <div className="small"><span className="muted">Keywords:</span> {t.seo_keywords}</div>}
        <p className="small muted" style={{ margin: 0 }}>These cover your whole panel on Google/WhatsApp. Each blog post below can override them with its own meta title and description.</p>
        <div><button type="button" className="btn" onClick={() => go("settings")}>Edit meta settings in General</button></div>
      </div>
    </Collapsible>}
    {!blog && missingSystem.length > 0 && <div className="card">
      <h3 style={{ fontSize: "1.1rem", marginBottom: 6 }}>System pages</h3>
      <p className="muted small">Every panel needs these. Create one and it appears below, ready to edit — it starts as a draft.</p>
      <div className="row">
        {missingSystem.map(([pageSlug, title, body]) => (
          <button key={pageSlug} type="button" className="btn"
            onClick={() => void act({ action: "a.page-save", pageSlug, title, body, status: "draft", sort: 0,
              kind: "system", showInFooter: true, metaTitle: "", metaDescription: "", excerpt: "", coverUrl: "" },
              `${title} created as a draft — edit it below, then publish.`)}>+ Create {title}</button>
        ))}
      </div>
    </div>}
    <div className="card">
      <Field label={blog ? "Search blog posts" : "Search pages"}>
        <input className="input" name="search" value={search} placeholder="Title or slug…"
          onChange={(e) => { setSearch(e.target.value); setPage(0); }} /></Field>
      {rows.length === 0 ? <Empty title={blog ? "No blog posts yet." : "No pages here."}
          body={blog ? "Tap + New blog post — write about cheap followers, payment methods, anything customers Google."
            : "Tap + Create page for a refund policy or FAQ, or create the system pages above."} />
        : rows.slice(page * 10, page * 10 + 10).map((p: R) => (
          <div key={p.id} className="spread" style={{ borderBottom: "1px solid var(--line)", padding: "10px 0" }}>
            <div className="row" style={{ alignItems: "center", gap: 12 }}>
              {blog && p.cover_url && <img src={p.cover_url} alt="" style={{ width: 56, height: 40, objectFit: "cover", borderRadius: 8 }} />}
              <div><strong>{p.title}</strong> <StatusChip status={p.status} />
                {!blog && <span className="chip" style={{ marginLeft: 6 }}>{p.kind === "system" ? "system" : "custom"}</span>}
                {!blog && <span className="chip" style={{ marginLeft: 6 }}>{p.page_type === "link" ? "link" : "page"}</span>}
                {!blog && <span className="chip" style={{ marginLeft: 6 }}>{p.visibility || (p.show_in_footer ? "footer" : "hidden")}</span>}
                <div className="small muted">{p.page_type === "link" ? p.link_url : `/page/${p.slug}`}</div>
                {blog && p.excerpt && <div className="small muted">{String(p.excerpt).slice(0, 140)}</div>}
                {blog && (p.meta_title || p.meta_description) &&
                  <div className="small muted">Meta: {p.meta_title || "—"}</div>}
              </div>
            </div>
            <div className="row">
              {p.page_type === "link"
                ? <a className="btn btn-sm" href={p.link_url} target="_blank" rel="noreferrer">Open link</a>
                : <Link className="btn btn-sm" href={`/panel/${slug}/page/${p.slug}`}>Open</Link>}
              <button type="button" className="btn btn-sm" onClick={() => openEdit(p)}>Edit</button>
              {p.kind !== "system" && <button type="button" className="btn btn-sm btn-danger"
                onClick={() => void askConfirm(`Delete “${p.title}”?`).then((ok) => { if (ok) void act({ action: "a.page-delete", pageId: p.id }, blog ? "Blog post deleted." : "Page deleted."); })}>Delete</button>}
            </div>
          </div>))}
      <Pager page={page} setPage={setPage} total={rows.length} />
    </div>
    {open && <Modal title={form.pageId ? (blog ? "Edit blog post" : "Edit page") : (blog ? "New blog post" : "Create page")}
      onClose={() => setOpen(false)}
      footer={<button type="button" className="btn" onClick={() => setOpen(false)}>Close</button>}>
      <form onSubmit={async (e) => {
        e.preventDefault();
        const payload: R = { action: "a.page-save", pageId: form.pageId,
          pageSlug: slugify(form.pageSlug || form.title), title: form.title.trim(), body: form.body,
          status: form.status, sort: Number(form.sort) || 0, kind: blog ? "blog" : form.kind,
          metaTitle: form.metaTitle, metaDescription: form.metaDescription, metaKeywords: form.metaKeywords,
          excerpt: blog ? form.excerpt : "", coverUrl: blog ? form.coverUrl : "",
          pageType: blog ? "page" : form.pageType, linkUrl: blog ? "" : form.linkUrl,
          visibility: blog ? "hidden" : form.visibility,
          showInFooter: blog ? false : form.visibility === "footer" };
        if (await act(payload, blog ? "Blog post saved." : "Page saved.")) { setForm(empty); setOpen(false); }
      }}>
        <p className="muted small">{blog
          ? "Published posts open at " : "Published pages open at "}
          <code>/panel/{slug}/page/{slugify(form.pageSlug || form.title) || "your-slug"}</code>
          {!blog && " and can show in your landing footer."}</p>
        <Field label="Title"><input className="input" name="title" required value={form.title}
          onChange={(e) => setForm((f: R) => ({ ...f, title: e.target.value,
            pageSlug: f.pageId ? f.pageSlug : slugify(e.target.value) }))}
          placeholder={blog ? "How to buy Instagram followers safely…" : "Refund policy…"} /></Field>
        <div className="grid grid-2">
          <Field label="Slug"><input className="input" name="pageSlug" spellCheck={false} required value={form.pageSlug}
            onChange={(e) => setForm({ ...form, pageSlug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-") })}
            placeholder={blog ? "buy-instagram-followers…" : "refund-policy…"} /></Field>
          <Field label="Status"><select className="input" name="status" value={form.status}
            onChange={(e) => setForm({ ...form, status: e.target.value })}>
            <option value="published">Published</option><option value="draft">Draft</option></select></Field>
        </div>
        {blog && <>
          <Field label="Excerpt (short summary shown in the blog list)">
            <textarea className="input" name="excerpt" rows={2} value={form.excerpt}
              onChange={(e) => setForm({ ...form, excerpt: e.target.value })} /></Field>
          <Field label="Cover image"><ImageUpload slug={slug} kind="cover" value={form.coverUrl}
            onChange={(url) => setForm({ ...form, coverUrl: url })} label="Upload cover" /></Field>
        </>}
        {!blog && <>
          <Field label="Type">
            <div className="grid grid-2" style={{ gap: 10 }} role="radiogroup" aria-label="Page type">
              {([["page", "Page", "Content page on your panel"], ["link", "Link", "Opens an external URL"]] as const).map(([type, label, hint]) => (
                <button key={type} type="button" role="radio" aria-checked={form.pageType === type}
                  className="int-card" style={form.pageType === type ? { outline: "2px solid var(--accent, #2563eb)" } : undefined}
                  onClick={() => setForm({ ...form, pageType: type })}>
                  <strong>{label}</strong><span className="small muted">{hint}</span>
                </button>
              ))}
            </div></Field>
          {form.pageType === "link" && <Field label="Link URL">
            <input className="input" name="linkUrl" spellCheck={false} required value={form.linkUrl}
              onChange={(e) => setForm({ ...form, linkUrl: e.target.value })} placeholder="https://example.com/…" /></Field>}
          <Field label="Visibility">
            <select className="input" name="visibility" value={form.visibility}
              onChange={(e) => setForm({ ...form, visibility: e.target.value })}>
              <option value="footer">Show in footer (landing + panel)</option>
              <option value="sidebar">Show in customer sidebar menu</option>
              <option value="customers">Only for logged-in customers</option>
              <option value="hidden">Hidden (direct link only)</option>
            </select></Field>
        </>}
        {(blog || form.pageType !== "link") && <Field label="Content"
          hint="Blank line = new paragraph. **bold**, ## heading, - list item and [text](https://…) links work.">
          <div className="row" style={{ gap: 6, marginBottom: 8 }}>
            {([["Bold", "**text**"], ["Heading", "\n## Heading\n"], ["List item", "\n- Item"], ["Link", "[text](https://example.com)"]] as const).map(([label, insert]) => (
              <button key={label} type="button" className="btn btn-sm"
                onClick={() => setForm((f: R) => ({ ...f, body: `${f.body || ""}${insert}` }))}>{label}</button>
            ))}
          </div>
          <textarea className="input" name="body" rows={9} value={form.body}
            onChange={(e) => setForm({ ...form, body: e.target.value })} /></Field>}
        <div className="grid grid-2">
          <Field label="Meta title (Google)"><input className="input" name="metaTitle" value={form.metaTitle}
            onChange={(e) => setForm({ ...form, metaTitle: e.target.value })}
            placeholder={form.title || "Blank = page title"} /></Field>
          <Field label="Sort order"><input className="input" name="sort" inputMode="numeric" value={form.sort}
            onChange={(e) => setForm({ ...form, sort: e.target.value })} /></Field>
        </div>
        <Field label="Meta description (Google)"><textarea className="input" name="metaDescription" rows={2}
          value={form.metaDescription} onChange={(e) => setForm({ ...form, metaDescription: e.target.value })}
          placeholder="One or two lines that make people click your result…" /></Field>
        <Field label="Meta keywords (SEO)"><input className="input" name="metaKeywords" value={form.metaKeywords}
          onChange={(e) => setForm({ ...form, metaKeywords: e.target.value })}
          placeholder="refund policy, smm panel, terms…" /></Field>
        <button className="btn btn-primary">{blog ? "Save blog post" : "Save page"}</button>
      </form>
    </Modal>}
  </div>);
}

function WalletPlans({ data, run, err, slug, go }: { data: R; run: Run; err: (e: unknown) => void; slug: string; go: (t: string) => void }) {
  const [form, setForm] = useState({ amount: "10", method: "Bank transfer", proof: "" });
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(0); const [topPage, setTopPage] = useState(0);
  return (<div style={{ display: "grid", gap: 16 }}>
    <PageHead title="Profile / Wallet" desc="Your platform wallet pays for Premium ($0.99 lifetime) and announcements (notification $0.19 · banner $0.49 · both $0.68). No commission on orders." />
    <div className="grid grid-4">
      {[["Platform wallet", money(data.tenant.platform_balance)],
        ["Plan", isPremiumTenant(data.tenant) ? "Premium" : "Free"]].map(([k, v]) => (
        <div key={String(k)} className="card"><div className="small muted">{k}</div><div className="stat-num">{String(v)}</div>
          {k === "Plan" && isPremiumTenant(data.tenant) &&
            <div className="small muted">Lifetime — never expires</div>}</div>
      ))}
    </div>
    <div className="card spread" style={{ flexWrap: "wrap", gap: 12 }}>
      <div><strong>Plans</strong>
        <div className="small muted">Compare Free vs Premium and buy Premium on the separate Plans page.</div></div>
      <button type="button" className="btn" onClick={() => go("plans")}><Crown size={16} aria-hidden /> See Plans</button>
    </div>
    <Collapsible title="Top up platform wallet" summary={`Balance ${money(data.tenant.platform_balance)}`}>
      <form onSubmit={async (e) => {
        e.preventDefault(); setBusy(true);
        try {
          const r = await run({ action: "t.topup-submit", slug, amount: Number(form.amount), method: form.method, proof: form.proof });
          notify(r.message); setForm({ ...form, proof: "" });
        } catch (ex) { err(ex); } finally { setBusy(false); }
      }}>
        <p className="muted small">Pay the platform owner using the details shown on the main site (ask support if not shown), then submit proof.
          Owner approval credits this wallet exactly once. The wallet is charged only for Premium and announcements.</p>
        <div className="grid grid-2">
          <Field label="Amount"><MoneyInput name="amount" required value={String(form.amount ?? "")} onChange={(v) => setForm({ ...form, amount: v })} /></Field>
          <Field label="Method"><select className="input" name="method" value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })}>
            {["Bank transfer", "Card / PayPal", "Crypto (manual)", "Other"].map((m) => <option key={m}>{m}</option>)}</select></Field>
        </div>
        <Field label="Transaction ID / proof"><input className="input" name="proof" required value={form.proof} onChange={(e) => setForm({ ...form, proof: e.target.value })} placeholder="Transaction ID, sender, amount…" /></Field>
        <BusyBtn busy={busy} busyLabel="Processing Request">Submit top-up proof</BusyBtn>
        {(data.topups ?? []).length > 0 && <div style={{ marginTop: 16 }}>
          <strong className="small">Your top-ups</strong>
          {(data.topups as R[]).slice(topPage * 10, topPage * 10 + 10).map((tp: R) => <div key={tp.id} className="spread small" style={{ padding: "7px 0", borderBottom: "1px solid var(--line)" }}>
            <span>{money(tp.amount)} via {tp.method} · {dateStr(tp.created_at)}</span><StatusChip status={tp.status} /></div>)}
          <Pager page={topPage} setPage={setTopPage} total={(data.topups ?? []).length} />
        </div>}
      </form>
    </Collapsible>
      <div className="card">
        <div className="spread"><h3 style={{ fontSize: "1.2rem" }}>Platform wallet ledger</h3>
          <button className="btn btn-sm" onClick={() => downloadCsv("platform-wallet.csv",
            [["date", "type", "amount", "balance_before", "balance_after", "reason"],
             ...(data.platformTx ?? []).map((x: R) => [x.created_at, x.type, x.amount, x.balance_before, x.balance_after, x.reason])])}>Export CSV</button></div>
        {(data.platformTx ?? []).length === 0 ? <Empty title="No top-ups or charges yet." body="Premium and announcement charges and top-ups appear here." /> : (
          <div className="tbl-wrap"><table className="tbl"><thead><tr><th>When</th><th>Type</th><th>Amount</th><th>Balance</th><th>Reason</th></tr></thead>
            <tbody>{(data.platformTx as R[]).slice(page * 10, page * 10 + 10).map((x: R) => <tr key={x.id}>
              <td>{dateStr(x.created_at)}</td><td>{x.type}</td>
              <td className="tnum" style={{ color: Number(x.amount) < 0 ? "var(--red)" : "var(--green)", fontWeight: 700 }}>{money(x.amount)}</td>
              <td className="tnum">{money(x.balance_before)} → {money(x.balance_after)}</td><td>{x.reason}</td></tr>)}</tbody></table></div>)}
        <Pager page={page} setPage={setPage} total={(data.platformTx ?? []).length} />
      </div>
  </div>);
}
