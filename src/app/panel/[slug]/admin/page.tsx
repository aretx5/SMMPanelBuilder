import { Admin } from "@/components/admin";
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  return <Admin slug={(await params).slug} />;
}
