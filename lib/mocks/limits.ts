import type { PlanLimits } from "@/lib/plans";

// Месячный лимит Free на полные моки (части мока — без лимита). Полный SAT (RW + Math одной попыткой) — один
// SAT-мок; полный IELTS тратит один Listening и один Reading. Общие правила для страницы моков и полного мока.

type H = { attemptId: string; exam: string; section: string; finishedAt: string; part?: string; fullId?: string };

export function monthUsage(history: H[], month: string = new Date().toISOString().slice(0, 7)) {
  const full = history.filter((h) => h.finishedAt.startsWith(month) && !h.part);
  return {
    sat: new Set(full.filter((h) => h.exam === "sat").map((h) => h.fullId ?? h.attemptId)).size,
    reading: full.filter((h) => h.section === "reading").length,
    listening: full.filter((h) => h.section === "listening").length,
  };
}

export type LimitKey = "sat" | "reading" | "listening" | "full-sat" | "full-ielts";

/** Сообщение о лимите Free или null — можно начинать. */
export function limitLock(key: LimitKey, used: ReturnType<typeof monthUsage>, limits: Pick<PlanLimits, "satMocksPerMonth" | "ieltsReadingPerMonth" | "ieltsListeningPerMonth">): string | null {
  if ((key === "sat" || key === "full-sat") && used.sat >= limits.satMocksPerMonth)
    return `В Free — ${limits.satMocksPerMonth} полный SAT-мок в месяц, этот уже пройден. Модуль или тема — бесплатно и без лимита.`;
  if ((key === "listening" || key === "full-ielts") && used.listening >= limits.ieltsListeningPerMonth)
    return `В Free — ${limits.ieltsListeningPerMonth} полный IELTS Listening в месяц, этот уже пройден. Одна часть записи — бесплатно и без лимита.`;
  if ((key === "reading" || key === "full-ielts") && used.reading >= limits.ieltsReadingPerMonth)
    return `В Free — ${limits.ieltsReadingPerMonth} полный IELTS Reading в месяц, этот уже пройден. Один текст или тип вопросов — бесплатно и без лимита.`;
  return null;
}
