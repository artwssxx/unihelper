"use client";

import type { ActiveAttempt } from "@/lib/mocks/client";
import { moduleStats } from "@/lib/mocks/runnerUi";
import { FlagDot } from "./ReviewScreen";

// Сетка вопросов модуля сбоку: текущий, отвеченные, флажки — и переход к проверке ответов.
export default function QuestionGrid({ a, goTo, onReview }: { a: ActiveAttempt; goTo: (i: number) => void; onReview: () => void }) {
  const s = moduleStats(a.att.questions.map((q) => q.id), a.answers, a.flags);
  return (
    <div className="rounded-3xl border border-line bg-surface p-5">
      <div className="flex items-baseline justify-between gap-3">
        <div className="font-extrabold">Вопросы {a.exam === "sat" ? "модуля" : "теста"}</div>
        <div className="text-sm font-bold tabular-nums text-muted">{`${s.answered} из ${s.total}`}</div>
      </div>
      <div className="mt-4 grid grid-cols-[repeat(auto-fill,40px)] gap-2">
        {s.list.map((q) => {
          const cur = q.index === a.cur;
          return (
            <button
              key={q.id}
              onClick={() => goTo(q.index)}
              aria-label={`Вопрос ${q.index + 1}${q.answered ? ", отвечено" : ""}${q.flagged ? ", с флажком" : ""}`}
              aria-current={cur ? "step" : undefined}
              className={`relative h-10 w-10 rounded-[10px] border-[1.5px] text-sm font-bold transition-colors ${
                cur ? "border-primary bg-primary text-white" : q.answered ? "border-primary-soft-2 bg-primary-soft text-primary-ink hover:border-primary" : "border-line bg-surface text-ink hover:border-primary-mid"
              }`}
            >
              {q.index + 1}
              {q.flagged && <FlagDot />}
            </button>
          );
        })}
      </div>
      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-[12.5px] text-muted">
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded border border-primary-soft-2 bg-primary-soft" />Отвечено</span>
        <span className="flex items-center gap-1.5"><span className="relative mr-1 h-3 w-3 rounded border border-line"><FlagDot small /></span>С флажком</span>
      </div>
      <button onClick={onReview} className="btn-secondary mt-4 w-full justify-center py-2.5 text-sm">
        Проверить ответы
      </button>
      {a.exam === "sat" && (
        <p className="mt-3 text-[12.5px] leading-relaxed text-muted">
          Внутри модуля можно вернуться к любому вопросу.{a.att.module > 1 ? " К модулю 1 вернуться нельзя." : ""}
        </p>
      )}
    </div>
  );
}
