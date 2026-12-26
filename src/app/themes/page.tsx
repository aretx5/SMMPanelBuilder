import type { Metadata } from "next";
export const metadata: Metadata = { title: "Themes", description: "12 pre-built PanelForge themes with different layouts, light and dark, customizable colours.", alternates: { canonical: "/themes" } };
import { Themes } from "@/components/marketing";
export default function Page(){ return <Themes />; }
