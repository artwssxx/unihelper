import type { Metadata } from "next";
import ChairHome from "@/components/muns/chair/ChairHome";

export const metadata: Metadata = {
  title: "Инструмент чеира",
  description: "Пульт чеира Model UN: наборы делегаций (СБ, ГА, ЕС, НАТО, АС), перекличка и кворум, GSL с уступкой времени и вопросами, моушены по старшинству, резолюции и поправки, поимённое голосование, экран для проектора и статистика для наград. Бесплатно и без регистрации.",
};

export default function ChairPage() {
  return <ChairHome />;
}
