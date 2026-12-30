"use client";

import { useEffect, useState } from "react";
import * as I from "@/components/icons";
import { CAREER_ITEMS, CAREER_SCALE, careerProgress, cleanAnswers, nextQuestion } from "@/lib/career";

/**
 * Тест интересов: одно утверждение на экране, пять ответов, сразу дальше. Ответы сохраняются после каждого
 * нажатия (store.career) — можно закрыть и продолжить с того же места. Клавиши 1–5 выбирают ответ.
 */
export default function CareerTest({ answers, onAnswer, onFinish }: {
  answers: Record<string, number>;
  onAnswer: (id: string, v: number) => void;
  onFinish: () => void;
}) {
  const a = cleanAnswers(answers);
  const { done, total } = careerProgress(a);
  const [idx, setIdx] = useState(() => Math.min(nextQuestion(a), total - 1));
  const [started, setStarted] = useState(done > 0);
  const item = CAREER_ITEMS[idx];
  const all = done === total;

  const choose = (v: number) => {
    onAnswer(item.id, v);
    const next = { ...a, [item.id]: v };
    const n = CAREER_ITEMS.findIndex((x, i) => i > idx && next[x.id] == null);
    const first = nextQuestion(next);
    setIdx(n >= 0 ? n : first < total ? first : idx);
  };

  useEffect(() => {
    if (!started) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement)?.closest("input, textarea, select")) return;
      const v = Number(e.key);
      if (v >= 1 && v <= 5) choose(6 - v);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!started) {
    return (
      <section className="card max-w-2xl space-y-4">
        <h2 className="m-0 text-xl font-extrabold">Тест интересов</h2>
        <p className="text-body">{`${total} коротких утверждений о занятиях — около 5 минут. Отвечай, как есть, а не как «правильно»: здесь нет хороших и плохих ответов.`}</p>
        <ul className="space-y-1.5 text-sm text-body">
          <li className="flex gap-2"><I.Check size={18} className="mt-0.5 flex-none text-green" />Интересы — по модели Холланда (RIASEC), утверждения — наши, про жизнь школьника.</li>
          <li className="flex gap-2"><I.Check size={18} className="mt-0.5 flex-none text-green" />Сильные стороны берём из того, что уже есть: оценки, олимпиады, активности, моки.</li>
          <li className="flex gap-2"><I.Check size={18} className="mt-0.5 flex-none text-green" />Ответы сохраняются — можно закрыть и вернуться позже.</li>
        </ul>
        <button className="btn-primary" onClick={() => setStarted(true)}>Начать тест</button>
      </section>
    );
  }

  return (
    <section className="card max-w-2xl" aria-label="Тест интересов">
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="font-bold">{`Вопрос ${idx + 1} из ${total}`}</span>
        <span className="text-muted">{`Отвечено: ${done}`}</span>
      </div>
      <div className="mt-2 h-[7px] rounded-full bg-line-2" aria-hidden>
        <div className="h-[7px] rounded-full bg-primary transition-[width]" style={{ width: `${(done / total) * 100}%` }} />
      </div>

      <p className="mt-6 text-sm font-bold text-muted">Насколько тебе нравится:</p>
      <h2 className="mt-1.5 min-h-[3.5em] text-[22px] font-extrabold leading-snug sm:text-2xl">{item.text}</h2>

      <div className="mt-4 grid gap-2" role="radiogroup" aria-label="Ответ">
        {CAREER_SCALE.map((s, k) => (
          <button
            key={s.v}
            type="button"
            role="radio"
            aria-checked={a[item.id] === s.v}
            data-on={a[item.id] === s.v}
            className="chip min-h-12 w-full justify-between"
            onClick={() => choose(s.v)}
          >
            <span>{s.label}</span>
            <span className="hidden text-xs font-bold text-muted sm:inline" aria-hidden>{k + 1}</span>
          </button>
        ))}
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
        <button className="btn-secondary px-3 py-2 text-sm" disabled={idx === 0} onClick={() => setIdx(idx - 1)}>
          <I.ChevronLeft size={16} /> Назад
        </button>
        {all ? (
          <button className="btn-primary py-2.5 text-sm" onClick={onFinish}>Показать результат</button>
        ) : (
          <button className="btn-secondary px-3 py-2 text-sm" disabled={a[item.id] == null || idx >= total - 1} onClick={() => setIdx(idx + 1)}>
            Дальше <I.ChevronRight size={16} />
          </button>
        )}
      </div>
      <p className="mt-3 text-xs text-muted">Ответы сохраняются сразу — можно закрыть страницу и продолжить потом.</p>
    </section>
  );
}
