import type { Metadata } from "next";
export const metadata: Metadata = { title: "Pricing", description: "Free forever with no commission: 5 panels per email, custom domain, up to 1,000 services, fast support, live chat and all payment gateways. Premium $0.99 lifetime for unlimited panels and services, custom domain, no watermark, IP/country blacklist and priority support.", alternates: { canonical: "/pricing" } };
import { Pricing } from "@/components/marketing";
export default function Page(){ return <Pricing />; }
