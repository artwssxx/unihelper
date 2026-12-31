import type { Metadata } from "next";
import ChairHome from "@/components/muns/chair/ChairHome";

export const metadata: Metadata = {
  title: "Инструмент чеира",
  description: "Пульт чеира Model UN: перекличка и кворум, спикеры и таймер, моушены, голосование, журнал и экран для проектора. Бесплатно и без регистрации.",
};

export default function ChairPage() {
  return <ChairHome />;
}
