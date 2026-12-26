import type { Metadata } from "next";
export const metadata: Metadata = { title: "Create your panel", description: "Create your free PanelForge account and build your own branded SMM panel in minutes.", alternates: { canonical: "/signup" } };
import { Signup } from "@/components/account";
export default function Page(){ return <Signup />; }
