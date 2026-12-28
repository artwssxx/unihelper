"use client";

import { usePathname } from "next/navigation";
import { useWinter } from "@/lib/useSeason";
import Snow from "./Snow";

/** Общий зимний слой (снегопад) — в корневом layout. Гирлянда и шапки ставятся в шапках и карточках сами (useWinter). */
export default function WinterLayer() {
  const { snow } = useWinter();
  const path = usePathname() || "/";
  if (!snow) return null;
  // на главной снега больше, в кабинете — реже, чтобы не мешал читать
  return <Snow density={path === "/" ? 1 : 0.45} />;
}
