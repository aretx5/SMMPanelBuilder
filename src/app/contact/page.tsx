import type { Metadata } from "next";
export const metadata: Metadata = { title: "Contact", description: "Contact PanelForge support.", alternates: { canonical: "/contact" } };
import { Contact } from "@/components/marketing";
export default function Page(){ return <Contact />; }
