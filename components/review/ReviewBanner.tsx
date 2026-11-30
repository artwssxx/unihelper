"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useStore } from "@/lib/clientStore";
import { dueCards } from "@/lib/reviewCards";
import { syncMockMistakes } from "@/lib/reviewSync";

/** Плашка «к повторению сегодня»: ошибки из моков и уроков по расписанию FSRS. */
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
    <Link href="/lessons/review" className="card flex items-center justify-between gap-3 p-4 hover:border-primary-mid">
      <span>
        <b className="block">{due ? `К повторению сегодня: ${due}` : "Повторение ошибок: на сегодня всё"}</b>
        <span className="text-sm text-muted">Вопросы, где ты ошибся в моках и уроках, возвращаются, пока не закрепятся. Всего карточек: {cards.length}.</span>
      </span>
      <span className={due ? "btn-primary flex-none px-4 py-2 text-sm" : "btn-secondary flex-none px-4 py-2 text-sm"}>{due ? "Повторить" : "Открыть"}</span>
    </Link>
  );
}
