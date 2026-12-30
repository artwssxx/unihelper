"use client";

import { Check, ChevronDown, Spark, Warn } from "@/components/icons";
import ScoreHero, { ScoreBar } from "@/components/ScoreHero";
import { fmtNum } from "@/lib/format";
import type { InterviewItem, InterviewResult } from "@/lib/interview";

/**
 * Результат симулятора интервью: итог 1–5 и уровень, 5 критериев с признаками (засчитанный — с дословной цитатой
 * из ответа), что получилось и что улучшить, разбор каждого ответа с планом «как построить ответ» (не готовый текст).
 */
export default function InterviewResultView({ r, items, answers, compare }: {
  r: InterviewResult;
  items: InterviewItem[];
  answers: Record<string, string>;
  compare?: { prev: number | null; best: number | null; record: boolean } | null;
}) {
  const m = r.metrics;
  const fromAi = r.tipsFrom === "ai";
  return (
    <div className="space-y-5">
      <ScoreHero
        label="Итог интервью"
        value={`${fmtNum(r.overall)} из 5`}
        note={`${r.level}. Тренировочная оценка, не шанс поступления: баллы посчитал код по признакам, подтверждённым цитатами из твоих ответов.`}
        tiles={[
          { label: "Вопросов", value: String(m.answers) },
          { label: "Слов в ответах", value: String(m.words) },
          { label: "Оценка", value: r.source === "ai" ? "ИИ" : "по правилам" },
        ]}
      >
        {compare && compare.prev != null && (
          <p className="mt-4 border-t border-navy-line pt-3 text-sm font-semibold text-navy-text">
            {compare.record
              ? `Новый личный рекорд: прежний лучший — ${fmtNum(compare.best)} из 5.`
              : `Прошлая попытка — ${fmtNum(compare.prev)} из 5, лучший результат — ${fmtNum(compare.best ?? compare.prev)} из 5.`}
          </p>
        )}
      </ScoreHero>

      <section className="grid gap-3 md:grid-cols-2">
        {r.criteria.map((c) => (
          <div key={c.key} className="card space-y-3">
            <ScoreBar label={<b className="text-base font-extrabold">{c.name}</b>} value={c.score == null ? "—" : `${c.score} из 5`} share={c.score == null ? null : c.score / 5} />
            {c.score == null ? (
              <p className="text-sm text-muted">Не оценивается: интервью было не на английском.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {c.checks.map((k) => (
                  <li key={k.key} className="flex gap-2.5">
                    <span className={`mt-0.5 flex h-5 w-5 flex-none items-center justify-center rounded-full ${k.met ? "bg-green-soft text-green" : "border border-line-2"}`} aria-hidden>
                      {k.met && <Check size={13} />}
                    </span>
                    <span className="min-w-0">
                      <span className={k.met ? "font-semibold" : "text-muted"}>{k.label}</span>
                      <span className="sr-only">{k.met ? ": есть" : ": пока нет"}</span>
                      {k.quote && <span className="mt-1 block rounded-lg bg-line-3 px-2.5 py-1 italic text-body" translate="no">«{k.quote}»</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </section>

      {(r.strengths.length > 0 || r.improve.length > 0) && (
        <section className="grid gap-3 md:grid-cols-2">
          {r.strengths.length > 0 && (
            <div className="card">
              <h3 className="m-0 flex items-center gap-2 text-lg font-extrabold"><Check size={18} className="text-green" /> Что получилось</h3>
              <ul className="mt-2 space-y-1.5 text-sm text-body" translate={fromAi ? "no" : undefined}>{r.strengths.map((s) => <li key={s}>{s}</li>)}</ul>
            </div>
          )}
          {r.improve.length > 0 && (
            <div className="card">
              <h3 className="m-0 flex items-center gap-2 text-lg font-extrabold"><Spark size={18} className="text-primary" /> Что улучшить</h3>
              <ul className="mt-2 space-y-1.5 text-sm text-body" translate={fromAi ? "no" : undefined}>{r.improve.map((s) => <li key={s}>{s}</li>)}</ul>
            </div>
          )}
        </section>
      )}

      <section className="space-y-2">
        <h2 className="m-0 text-xl font-extrabold">Разбор ответов</h2>
        <p className="text-sm text-muted">План — это шаги, как построить ответ сильнее. Готовых ответов для заучивания нет: говори своими словами о своём опыте.</p>
        {items.map((q, i) => {
          const f = r.answers.find((a) => a.qid === q.id);
          return (
            <details key={q.id} className="group card py-4" open={i === 0}>
              <summary className="flex cursor-pointer list-none items-start justify-between gap-3 [&::-webkit-details-marker]:hidden">
                <span className="min-w-0">
                  <span className="lbl block uppercase">{q.followUp ? "Уточняющий вопрос" : `Вопрос ${items.slice(0, i + 1).filter((x) => !x.followUp).length}`}</span>
                  <span className="mt-1 block font-bold" translate="no">{q.text}</span>
                </span>
                <ChevronDown size={18} className="mt-1 flex-none text-muted transition-transform group-open:rotate-180" />
              </summary>
              <div className="mt-3 space-y-3 text-sm">
                <p className="whitespace-pre-line rounded-xl bg-line-3 px-3 py-2 text-body" translate="no">{answers[q.id]?.trim() || "Нет ответа"}</p>
                {f && <p className="text-body" translate={f.noteAi ? "no" : undefined}>{f.note}</p>}
                {f && f.outline.length > 0 && (
                  <div>
                    <div className="font-bold">Как построить ответ</div>
                    <ol className="mt-1 list-decimal space-y-1 pl-5 text-body" translate={f.outlineAi ? "no" : undefined}>{f.outline.map((s) => <li key={s}>{s}</li>)}</ol>
                  </div>
                )}
              </div>
            </details>
          );
        })}
      </section>

      <section className="card">
        <h3 className="m-0 text-lg font-extrabold">Что посчитал код</h3>
        <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Metric label="Слов в среднем" value={String(m.avgWords)} hint="Хороший ответ — 60–200" />
          <Metric label="Короткие ответы" value={String(m.shortAnswers)} hint="Меньше 25 слов" />
          <Metric label="С примером" value={`${m.withExample} из ${m.answers}`} hint="Случай, цифры, даты" />
          <Metric label="Слова-паразиты" value={`${fmtNum(m.fillersPer100)} на 100 слов`} hint="um, ну, haligi…" />
        </dl>
      </section>

      <ul className="space-y-1.5 text-sm text-muted">
        {r.notes.map((n) => <li key={n} className="flex gap-2"><Warn size={15} color="currentColor" className="mt-0.5 flex-none" />{n}</li>)}
      </ul>
    </div>
  );
}

function Metric({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-2xl bg-line-3 px-3 py-2.5">
      <dt className="text-xs font-bold text-muted">{label}</dt>
      <dd className="mt-0.5 font-extrabold tabular-nums">{value}</dd>
      {hint && <dd className="text-[11px] text-muted">{hint}</dd>}
    </div>
  );
}
