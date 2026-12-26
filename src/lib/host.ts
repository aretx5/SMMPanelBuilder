// Subdomain-first tenant resolution (pure, unit-tested).
// - <slug>.<base-domain>        -> that tenant's panel (primary route)
// - <slug>.localhost            -> that tenant's panel (local dev)
// - any other hostname          -> custom domain candidate (DB lookup decides)
// - base domain, www, *.vercel.app, localhost, IPs -> platform site
//   (wildcard subdomains are impossible on *.vercel.app; panels there use the
//   silent /panel/[slug] fallback until a real domain is attached)
export type HostKind =
  | { kind: "subdomain"; slug: string }
  | { kind: "custom"; host: string }
  | { kind: "platform" };

const PLATFORM_SUBS = new Set(["www", "app", "api", "admin", "owner", "mail", "ftp", "blog", "help", "status", "support"]);

export function parseTenantHost(rawHost: string, baseDomain?: string | null): HostKind {
  const host = (rawHost || "").split(":")[0].trim().toLowerCase().replace(/\.$/, "");
  if (!host || host === "localhost" || /^\d+\.\d+\.\d+\.\d+$/.test(host) || host.includes("[")) return { kind: "platform" };
  if (host.endsWith(".vercel.app") || host === "vercel.app") return { kind: "platform" };
  if (host.endsWith(".localhost")) {
    const sub = host.slice(0, -".localhost".length);
    if (sub && !sub.includes(".") && !PLATFORM_SUBS.has(sub)) return { kind: "subdomain", slug: sub };
    return { kind: "platform" };
  }
  const base = (baseDomain || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  if (base) {
    if (host === base || host === `www.${base}`) return { kind: "platform" };
    if (host.endsWith("." + base)) {
      const sub = host.slice(0, -(base.length + 1));
      if (sub && !sub.includes(".")) {
        return PLATFORM_SUBS.has(sub) ? { kind: "platform" } : { kind: "subdomain", slug: sub };
      }
      return { kind: "platform" };
    }
    return { kind: "custom", host };
  }
  // No base domain configured: a 3+ part hostname is treated as a custom
  // domain candidate; the DB lookup decides whether it belongs to a panel.
  return { kind: "custom", host };
}

/** The address shown to panel owners/customers. Subdomain-first, never /panel/slug. */
export function panelAddress(slug: string, baseDomain?: string | null, customDomain?: string | null, domainStatus?: string | null): string {
  if (customDomain && domainStatus === "verified") return customDomain;
  const base = (baseDomain || "").trim().toLowerCase();
  if (base) return `${slug}.${base}`;
  return `smm-panel-builder.vercel.app/panel/${slug}`;
}
export const panelUrl = (slug: string, baseDomain?: string | null, customDomain?: string | null, domainStatus?: string | null) =>
  `https://${panelAddress(slug, baseDomain, customDomain, domainStatus)}`;
