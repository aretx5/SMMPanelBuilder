"use client";
import Link from "next/link";
import { use, useEffect } from "react";
import { Logo, ThemeToggle, useLoad, Loading, Empty, themeStyle, type R } from "@/components/ui";

export default function TenantPage({ params }: { params: Promise<{ slug: string; page: string }> }) {
  const { slug, page } = use(params);
  const pub = useLoad(`/api/panel/${slug}`);
  if (!pub.data) return <main className="wrap section"><Loading label="Loading page…" /></main>;
  const tenant = pub.data.tenant;
  const found: R | undefined = (pub.data.pages ?? []).find((p: R) => p.slug === page);
  useEffect(() => { if (found) document.title = found.meta_title || `${found.title} · ${tenant.name}`; }, [found, tenant.name]);
  return (
    <div style={themeStyle(tenant)} dir={["ur", "ar"].includes(tenant.language) ? "rtl" : "ltr"}>
      <header className="header"><div className="wrap-wide header-in">
        <Logo name={tenant.logo_text || tenant.name} href={`/panel/${slug}`} mark={tenant.name} />
        <div style={{ marginInlineStart: "auto" }} className="row">
          <ThemeToggle />
          <Link className="btn btn-sm btn-primary" href={`/panel/${slug}`}>Open panel</Link>
        </div>
      </div></header>
      <main className="wrap section" style={{ maxWidth: 860 }}>
        {!found ? <Empty title="Page not found." body="This page is unpublished or does not exist." /> : <>
          {found.kind === "blog" && <p className="small muted">Blog</p>}
          <h1>{found.title}</h1>
          {found.excerpt ? <p className="muted" style={{ fontSize: 17 }}>{found.excerpt}</p> : null}
          {found.cover_url ? <img src={found.cover_url} alt={found.title} style={{ width: "100%", borderRadius: 16, marginTop: 16 }} /> : null}
          <div style={{ display: "grid", gap: 14, marginTop: 20 }}>
            {String(found.body || "").split(/\n{2,}/).filter(Boolean).map((para, i) => (
              <p key={i} style={{ margin: 0, whiteSpace: "pre-wrap" }}>{para}</p>
            ))}
          </div>
        </>}
        <div className="row" style={{ marginTop: 30 }}>
          {(pub.data.pages ?? []).filter((p: R) => p.show_in_footer !== false && p.kind !== "blog").map((p: R) => (
            <Link key={p.id} className="btn btn-sm" href={`/panel/${slug}/page/${p.slug}`}>{p.title}</Link>
          ))}
          <Link className="btn btn-sm" href={`/panel/${slug}`}>Back to {tenant.name}</Link>
        </div>
      </main>
      <footer className="footer"><div className="wrap-wide spread">
        <span className="small muted">{tenant.address} · Powered by PanelForge</span>
        <Link className="btn btn-sm" href={`/panel/${slug}/admin`}>Panel admin</Link>
      </div></footer>
    </div>
  );
}
