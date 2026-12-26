import type { Metadata } from "next";
export const metadata: Metadata = { title: "Direct SMM Providers", description: "Direct SMM providers you can connect to your PanelForge panel by API — import services, set markup, switch providers without downtime.", alternates: { canonical: "/providers" } };
import { ProvidersDirectory } from "@/components/marketing";
export default function Page(){ return <ProvidersDirectory />; }
