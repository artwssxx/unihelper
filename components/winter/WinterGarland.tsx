"use client";

import { useWinter } from "@/lib/useSeason";
import Garland from "./Garland";

/** Гирлянда по верхнему краю кабинета, если зимнее оформление включено. */
export default function WinterGarland({ className = "" }: { className?: string }) {
  const { garland } = useWinter();
  return garland ? <Garland className={className} height={28} /> : null;
}
