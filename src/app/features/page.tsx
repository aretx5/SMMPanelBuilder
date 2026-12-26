import type { Metadata } from "next";
export const metadata: Metadata = { title: "Features", description: "Everything PanelForge includes: themes, providers, payments, wallet, drip-feed, promocodes and API.", alternates: { canonical: "/features" } };
import { Features } from "@/components/marketing";
export default function Page(){ return <Features />; }
