import type { Metadata } from "next";
export const metadata: Metadata = { title: "API Docs", description: "PanelForge reseller API v2 and admin API documentation with examples.", alternates: { canonical: "/docs" } };
import { Docs } from "@/components/marketing";
export default function Page(){ return <Docs />; }
