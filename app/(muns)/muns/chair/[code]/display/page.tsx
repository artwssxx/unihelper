import type { Metadata } from "next";
import ChairDisplay from "@/components/muns/chair/ChairDisplay";

export const metadata: Metadata = { title: "Экран заседания", robots: { index: false, follow: false } };

export default async function ChairDisplayPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <ChairDisplay key={code} code={decodeURIComponent(code)} />;
}
