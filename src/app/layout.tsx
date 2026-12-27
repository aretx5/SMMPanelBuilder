import type { Metadata, Viewport } from "next";
import "./globals.css";
const SITE = process.env.NEXT_PUBLIC_SITE_URL || "https://smm-panel-builder.vercel.app";
export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: "PanelForge — Create Your Own SMM Panel Free", template: "%s | PanelForge" },
  description: "Build your own branded SMM panel free, no coding. Themes, providers, global payment methods, wallet, API and SEO included. Live instantly on your panel link.",
  keywords: ["smm panel", "create smm panel", "smm panel builder", "cheap smm panel", "instagram followers panel", "tiktok views", "youtube subscribers", "socpanel alternative"],
  robots: { index: true, follow: true },
  openGraph: { type: "website", siteName: "PanelForge", title: "PanelForge — Create Your Own SMM Panel Free", description: "Your own branded SMM panel, live in minutes. Themes, providers, payments, wallet and API included.", url: SITE },
  twitter: { card: "summary_large_image", title: "PanelForge — Create Your Own SMM Panel Free", description: "Your own branded SMM panel, live in minutes." },
  alternates: { canonical: "/" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: [{ media: "(prefers-color-scheme: light)", color: "#ffffff" }, { media: "(prefers-color-scheme: dark)", color: "#000000" }] };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: `try{var t=localStorage.getItem('pf-theme');if(t)document.documentElement.dataset.theme=t}catch(e){}` }} />
        {children}
        <script dangerouslySetInnerHTML={{ __html: `if('serviceWorker' in navigator){addEventListener('load',function(){navigator.serviceWorker.register('/sw.js').catch(function(){})})}` }} />
      </body>
    </html>
  );
}
