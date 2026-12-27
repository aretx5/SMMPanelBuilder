import type { Metadata } from "next";
export const metadata: Metadata = { title: "FAQ", description: "Answers about creating your SMM panel free, Premium at $0.99 lifetime, payments, domains, live chat support and the watermark.", alternates: { canonical: "/faq" } };
import { Faq } from "@/components/marketing";
export default function Page(){ return <Faq />; }
