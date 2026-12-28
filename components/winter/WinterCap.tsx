"use client";

import { useWinter } from "@/lib/useSeason";
import Baubles, { type Bauble } from "./Baubles";
import SnowCap from "./SnowCap";

const CARD: Bauble[] = [
  { x: "5%", len: 8, size: 50, c: "white", right: true },
  { x: "14%", len: 2, size: 38, c: "orange", right: true },
];

/** Зима на яркой карточке кабинета: снежная шапка и пара шаров в правом верхнем углу (если включено в админке). */
export default function WinterCap(props: { inside?: boolean; seed?: number }) {
  const { caps, decor } = useWinter();
  return (
    <>
      {caps && <SnowCap {...props} />}
      {decor && <Baubles items={CARD} />}
    </>
  );
}
