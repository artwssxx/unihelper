import FullMockView from "@/components/mock/FullMockView";

export const metadata = { title: "UniHelper — полный мок" };

// Полный мок: ?new=sat|ielts — подготовка (режим, Speaking), ?id=<uuid> — ход и итог (components/mock/FullMockView).
export default async function FullMockPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const kind = sp.new === "sat" || sp.new === "ielts" ? sp.new : null;
  const id = /^[0-9a-f-]{36}$/.test(sp.id ?? "") ? sp.id! : null;
  return <FullMockView key={id ?? kind ?? "none"} id={id} newKind={kind} mode={sp.mode === "hard" ? "hard" : "light"} speaking={sp.speaking === "1"} />;
}
