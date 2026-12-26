import { Legal } from "@/components/marketing";
export default async function Page({ params }: { params: Promise<{ doc: string }> }) {
  return <Legal doc={(await params).doc} />;
}
