import type { Metadata } from "next";
export const metadata: Metadata = { title: "Owner log in", description: "Platform owner log in.", robots: { index: false, follow: false } };
import { Login } from "@/components/account";
export default function Page(){ return <Login ownerOnly />; }
