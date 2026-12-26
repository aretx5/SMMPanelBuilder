import type { Metadata } from "next";
export const metadata: Metadata = { title: "Pricing", description: "PanelForge pricing: free to start and sell, 5% commission only on completed orders. No activation fee.", alternates: { canonical: "/pricing" } };
import { Pricing } from "@/components/marketing";
export default function Page(){ return <Pricing />; }
