"use client";

import { useWinter } from "@/lib/useSeason";
import SnowCap from "./SnowCap";

/** Снежная шапка, если зимнее оформление включено (для карточек кабинета). */
export default function WinterCap(props: { inside?: boolean; seed?: number }) {
  const { caps } = useWinter();
  return caps ? <SnowCap {...props} /> : null;
}
