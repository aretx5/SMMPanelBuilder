import type { Metadata } from "next";
export const metadata: Metadata = { title: "FAQ", description: "Answers about creating your SMM panel, payments, commission, domains and support.", alternates: { canonical: "/faq" } };
import { Faq } from "@/components/marketing";
export default function Page(){ return <Faq />; }
