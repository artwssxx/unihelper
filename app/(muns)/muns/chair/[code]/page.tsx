import type { Metadata } from "next";
import ChairConsole from "@/components/muns/chair/ChairConsole";

export const metadata: Metadata = { title: "Пульт чеира", robots: { index: false, follow: false } };

export default async function ChairConsolePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <ChairConsole key={code} code={decodeURIComponent(code)} />;
}
