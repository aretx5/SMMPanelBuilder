import type { Metadata } from "next";
export const metadata: Metadata = { title: "Log in", description: "Log in to your PanelForge account.", alternates: { canonical: "/login" } };
import { Login } from "@/components/account";
export default function Page(){ return <Login />; }
