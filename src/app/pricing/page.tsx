import type { Metadata } from "next";
export const metadata: Metadata = { title: "Pricing", description: "Free forever with no commission: up to 1,000 services, Fast Customer Support, live chat and all payment gateways. Premium $0.99/month for unlimited services, no watermark, own logo, IP/country blacklist, priority support and custom domain.", alternates: { canonical: "/pricing" } };
import { Pricing } from "@/components/marketing";
export default function Page(){ return <Pricing />; }
