"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import * as I from "@/components/icons";
import { useStore } from "@/lib/clientStore";
import { dueCards } from "@/lib/reviewCards";
import { syncMockMistakes } from "@/lib/reviewSync";

/**
 * Плашка «Ошибки к повторению»: вопросы из моков и уроков по расписанию повторений.
 * На моках и в уроках она второстепенная — кнопка вторичная, вёрстка как у карточки Speaking (на телефоне колонкой).
 */
export default function ReviewBanner() {
  const store = useStore();
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    syncMockMistakes();
    setNow(new Date());
  }, []);
  const cards = store?.cards ?? [];
  if (!now || !cards.length) return null;
  const due = dueCards(cards, now).length;
  return (
    <Link href="/lessons/review" className="card lift flex flex-col gap-3 p-5 hover:border-primary-mid sm:flex-row sm:items-center sm:gap-4">
      <span className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-primary-soft text-primary"><I.Flip size={20} /></span>
      <span className="min-w-0 flex-1">
        <b className="block text-[16px]">{due ? `Ошибки к повторению: ${due}` : "Ошибки на сегодня повторены"}</b>
        <span className="mt-0.5 block text-sm text-body">Вопросы из моков и уроков, где ты ошибся, возвращаются по расписанию, пока не закрепятся.</span>
      </span>
      <span className="btn-secondary flex-none self-start px-4 py-2 text-sm sm:self-center">{due ? "Повторить" : "Открыть"}</span>
    </Link>
  );
}
