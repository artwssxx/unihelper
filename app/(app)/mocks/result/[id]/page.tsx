"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import * as I from "@/components/icons";
import ScoreHero, { ScoreBar } from "@/components/ScoreHero";
import EmptyState from "@/components/ui/EmptyState";
import PageHeader from "@/components/ui/PageHeader";
import { useStore, type MockHistoryItem } from "@/lib/clientStore";
import { fmtNum, fmtOf } from "@/lib/format";
import { lessonsForDomainsIn, useContent } from "@/lib/useContent";
import { DOMAIN_LABEL } from "@/lib/mocks/labels";
import { SECTION_TITLE, fmtTime, loadResult, type StoredResult, type WritingResult } from "@/lib/mocks/client";
import { isPartial, scopeLabel } from "@/lib/mocks/scope";
import { PERCENTILE_NOTE, PERCENTILE_SOURCE, satScoreContext } from "@/lib/mocks/satContext";
import type { MockResult, ReviewItem } from "@/lib/mocks/types";
import { writingBand, writingChecks } from "@/lib/writingRules";
import ListeningMap from "@/components/mock/ListeningMap";
import type { ListeningTranscript } from "@/lib/mocks/listening";

const L = "ABCDEFGH";
const BACK = { href: "/mocks", label: "Моки" };

/** Тема вопроса для подписи: SAT — домен, IELTS Reading — тип вопроса (как в «Точности по темам»). */
const topicOf = (it: Pick<ReviewItem, "domain" | "skill">) => (/^(Passage|Part) \d/.test(it.domain) ? it.skill : DOMAIN_LABEL[it.domain] ?? it.domain);

export default function ResultPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [r, setR] = useState<StoredResult | null | undefined>(undefined);
  const { lessons: LESSONS } = useContent();
  const store = useStore();
  useEffect(() => setR(loadResult(id)), [id]);

  if (r === undefined) return null;
  if (!r) {
    return (
      <div className="space-y-6">
        <PageHeader back={BACK} title="Результат не найден" />
        <EmptyState icon={<I.Timer size={20} />} title="Результата нет на этом устройстве" text="Разбор хранится в браузере, где ты проходил мок. Балл есть в истории попыток." action={<Link href="/mocks#history" className="btn-primary px-4 py-2.5 text-sm">История попыток</Link>} />
      </div>
    );
  }
  if (r.kind === "writing") return <WritingResultView r={r.result} mode={r.mode} />;
  if (r.kind === "interrupted") {
    return (
      <div className="space-y-6">
        <PageHeader
          back={BACK}
          eyebrow={<span className="uppercase">Попытка прервана</span>}
          title={SECTION_TITLE[r.section]}
          lead="В хард-режиме выход из полного экрана или смена вкладки завершает попытку. Балл не засчитан и в профиль не идёт."
          actions={<Link href="/mocks#mocks" className="btn-primary">Новая попытка</Link>}
        />
        {r.review && <Review items={r.review} />}
        {r.transcripts?.length ? <Transcripts parts={r.transcripts} review={r.review ?? []} /> : null}
      </div>
    );
  }

  const res = r.result;
  const partial = isPartial(res.scope);
  const lessons = lessonsForDomainsIn(LESSONS, res.weakDomains);
  const prev = previousAttempt(store?.mocks ?? [], res, r.finishedAt);
  const value = partial ? `≈ ${fmtNum(res.level)}` : res.exam === "sat" ? `≈ ${res.scoreLow}–${res.scoreHigh}` : `≈ ${fmtNum(res.band)}`;
  return (
    <div className="space-y-6">
      <PageHeader
        back={BACK}
        eyebrow={<span className="uppercase">{partial ? `Результат мока · ${scopeLabel(res.scope)}` : "Результат мока"}</span>}
        title={SECTION_TITLE[res.section]}
        lead={
          partial
            ? "Часть мока: уровень 1–9 по этой части, сколько верно и разбор по темам. Это ориентир — балл экзамена по части не считается, в профиль и графики она не идёт."
            : res.mode === "hard"
            ? "Хард-режим: балл добавлен в силу профиля с пометкой «по моку». Для требований вузов он не используется."
            : "Лёгкий режим: балл тренировочный и в профиль не идёт."
        }
        actions={
          <>
            <Link href="/mocks#mocks" className="btn-primary">Ещё один мок</Link>
            <Link href="/mocks#history" className="btn-secondary">Все попытки</Link>
          </>
        }
      />

      <ScoreHero
        label={partial ? "Уровень по части, 1–9" : res.exam === "sat" ? "Примерный балл секции" : "Примерный band"}
        value={value}
        note={partial ? "Примерная оценка по части, не балл экзамена." : "Примерная оценка, не официальный балл."}
        tiles={[
          { label: "Верно", value: fmtOf(res.raw.correct, res.raw.total) },
          { label: "Время на вопрос", value: fmtTime(res.avgTimeSec) },
          res.exam === "sat" && !partial
            ? { label: "Модуль 2", value: res.module2Path === "hard" ? "сложный" : "лёгкий" }
            : { label: "Режим", value: res.mode === "hard" ? "хард" : "лёгкий" },
        ]}
      >
        {prev && <p className="mt-4 border-t border-navy-line pt-3 text-sm font-semibold text-navy-text">{prev}</p>}
      </ScoreHero>

      {res.exam === "sat" && !partial && res.scoreLow != null && res.scoreHigh != null && (res.section === "math" || res.section === "rw") && (
        <SatContextCard low={res.scoreLow} high={res.scoreHigh} section={res.section} />
      )}

      <section className="grid gap-5 lg:grid-cols-2">
        <div className="card">
          <h2 className="m-0 text-xl font-extrabold">Точность по темам</h2>
          <div className="mt-4 space-y-3.5">
            {res.domains.map((d) => (
              <ScoreBar key={d.domain} label={DOMAIN_LABEL[d.domain] ?? d.domain} value={fmtOf(d.correct, d.total)} share={d.total ? d.correct / d.total : null} />
            ))}
          </div>
        </div>
        <div className="card">
          <h2 className="m-0 text-xl font-extrabold">Что делать дальше</h2>
          <ol className="mt-4 space-y-3">
            {res.tips.map((t, i) => (
              <li key={i} className="flex gap-3 text-[15px] leading-relaxed">
                <span className="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-primary-soft text-sm font-extrabold text-primary-ink">{i + 1}</span>
                {t}
              </li>
            ))}
          </ol>
          {lessons.length > 0 && (
            <>
              <h3 className="lbl mt-6 uppercase">Тебе нужны эти уроки</h3>
              <div className="mt-3 flex flex-col gap-2">
                {lessons.map((l) => (
                  <Link key={l.id} href={`/lessons/${l.id}`} className="flex min-h-12 items-center gap-3 rounded-xl border border-line px-4 py-2.5 text-sm font-bold hover:border-primary-mid">
                    <span className="min-w-0 flex-1">{l.title}</span>
                    <span className="flex-none whitespace-nowrap font-semibold text-muted">{`${l.minutes} мин`}</span>
                    <I.ChevronRight size={18} className="flex-none text-muted" />
                  </Link>
                ))}
              </div>
            </>
          )}
        </div>
      </section>

      <Review items={res.review} />
      {res.transcripts?.length ? <Transcripts parts={res.transcripts} review={res.review} /> : null}
    </div>
  );
}

/** IELTS Listening: текст записи по частям — открывается только после сдачи; на карте — правильные места. */
function Transcripts({ parts, review }: { parts: ListeningTranscript[]; review: ReviewItem[] }) {
  const mapAnswers = Object.fromEntries(review.filter((x) => x.skill === "Map labelling").map((x) => [x.answer, x.stem]));
  return (
    <section className="card space-y-3">
      <div>
        <h2 className="m-0 text-xl font-extrabold">Текст записи</h2>
        <p className="mt-1 text-sm text-muted">Найди место, где звучит ответ, и послушай, что тебя запутало: часто говорящий сначала называет неверный вариант.</p>
      </div>
      {parts.map((p) => (
        <details key={p.id} className="group rounded-2xl border border-line p-4 open:bg-line-3">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-bold [&::-webkit-details-marker]:hidden">
            {`Part ${p.n}`}
            <I.ChevronDown size={18} className="flex-none text-muted transition-transform group-open:rotate-180" />
          </summary>
          {p.map && <ListeningMap map={p.map} answers={mapAnswers} className="mt-3 rounded-2xl border border-line bg-surface p-3" />}
          <div className="mt-3 space-y-2 text-[15px] leading-relaxed" translate="no">
            {p.lines.map((l, i) => (
              <p key={i} className={l.who === "Narrator" ? "italic text-muted" : ""}><b className="text-ink">{l.who}:</b> {l.text}</p>
            ))}
          </div>
        </details>
      ))}
    </section>
  );
}

/** Контекст примерного балла SAT: процентиль по официальной таблице College Board и порог готовности (lib/mocks/satContext). */
function SatContextCard({ low, high, section }: { low: number; high: number; section: "math" | "rw" }) {
  const c = satScoreContext(low, high, section);
  const b = c.benchmark;
  const tone = b.status === "above" ? "bg-green-soft text-green" : b.status === "below" ? "bg-orange-soft text-orange-ink-2" : "bg-primary-soft text-primary-ink";
  return (
    <section className="card grid gap-6 md:grid-cols-2">
      <div>
        <h2 className="lbl m-0 uppercase">Процентиль</h2>
        <p className="mt-1 text-3xl font-extrabold">{c.label}</p>
        <p className="mt-1 text-sm font-semibold text-muted">{PERCENTILE_NOTE}</p>
        <p className="mt-3 text-sm leading-relaxed text-body">{c.detail}</p>
        <p className="mt-1 text-xs leading-relaxed text-muted">{`${PERCENTILE_SOURCE}: ${c.table}.`}</p>
      </div>
      <div>
        <h2 className="lbl m-0 uppercase">Порог готовности College Board</h2>
        <p className="mt-1 text-3xl font-extrabold">{b.benchmark}</p>
        <span className={`pill mt-2 ${tone}`}>{b.status === "above" ? "выше порога" : b.status === "below" ? "ниже порога" : "около порога"}</span>
        <p className="mt-3 text-sm leading-relaxed text-body">{b.text}</p>
        <p className="mt-1 text-xs leading-relaxed text-muted">College and Career Readiness: 480 по Reading and Writing, 530 по Math.</p>
      </div>
    </section>
  );
}

/** Прошлая попытка той же секции (и той же части) — одной фразой для сравнения. */
function previousAttempt(history: MockHistoryItem[], res: MockResult, finishedAt: string): string | null {
  const part = isPartial(res.scope) ? scopeLabel(res.scope) : undefined;
  const prev = history
    .filter((h) => h.attemptId !== res.attemptId && h.section === res.section && h.status === "completed" && (h.part ?? undefined) === part && h.finishedAt < finishedAt)
    .sort((a, b) => b.finishedAt.localeCompare(a.finishedAt))[0];
  if (!prev) return null;
  const date = new Date(prev.finishedAt).toLocaleDateString("ru-RU", { day: "numeric", month: "short" });
  if (part) {
    if (prev.level == null || res.level == null) return null;
    const d = res.level - prev.level;
    return `Прошлая попытка (${date}): уровень ≈ ${fmtNum(prev.level)}${d ? `, сейчас ${d > 0 ? "выше" : "ниже"} на ${fmtNum(Math.abs(d))}` : ", столько же"}.`;
  }
  if (res.exam === "sat") {
    if (!prev.scoreLow || !prev.scoreHigh || !res.scoreLow || !res.scoreHigh) return null;
    const d = Math.round((res.scoreLow + res.scoreHigh) / 2 - (prev.scoreLow + prev.scoreHigh) / 2);
    return `Прошлая попытка (${date}): ≈ ${prev.scoreLow}–${prev.scoreHigh}${d ? `, сейчас ${d > 0 ? "выше" : "ниже"} примерно на ${Math.abs(d)}` : ", примерно столько же"}.`;
  }
  if (prev.band == null || res.band == null) return null;
  const d = res.band - prev.band;
  return `Прошлая попытка (${date}): band ≈ ${fmtNum(prev.band)}${d ? `, сейчас ${d > 0 ? "выше" : "ниже"} на ${fmtNum(Math.abs(d))}` : ", столько же"}.`;
}

function Review({ items }: { items: ReviewItem[] }) {
  const [filter, setFilter] = useState<"wrong" | "all">("wrong");
  const wrong = items.filter((i) => !i.correct).length;
  const shown = filter === "wrong" ? items.filter((i) => !i.correct) : items;
  return (
    <section className="card">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="m-0 text-xl font-extrabold">Разбор ответов</h2>
        <div className="flex rounded-xl bg-line-3 p-1 text-sm font-bold" role="radiogroup" aria-label="Какие вопросы показать">
          {(["wrong", "all"] as const).map((f) => (
            <button key={f} role="radio" aria-checked={filter === f} onClick={() => setFilter(f)} className={`min-h-9 rounded-lg px-3 py-1.5 ${filter === f ? "bg-surface-solid text-ink shadow-sm" : "text-muted"}`}>
              {f === "wrong" ? `Ошибки: ${wrong}` : `Все: ${items.length}`}
            </button>
          ))}
        </div>
      </div>
      {shown.length === 0 && <p className="mt-4 text-sm text-muted">Ошибок нет — отличная работа.</p>}
      <div className="mt-4 space-y-3">
        {shown.map((it) => {
          const n = items.indexOf(it) + 1;
          const [first, ...rest] = it.stem.split("\n");
          return (
            <details key={it.id} className="group rounded-2xl border border-line p-4 open:bg-line-3">
              <summary className="flex cursor-pointer list-none items-start gap-3 [&::-webkit-details-marker]:hidden">
                <span className={`mt-0.5 flex h-6 w-6 flex-none items-center justify-center rounded-full ${it.correct ? "bg-green-soft text-green" : "bg-red-soft text-red"}`}>
                  {it.correct ? <I.Check size={14} /> : <I.Close size={14} />}
                  <span className="sr-only">{it.correct ? "Верно" : "Ошибка"}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-[15px] font-semibold group-open:line-clamp-none">{`${n}. ${first}`}</span>
                  <span className="mt-1 block text-xs font-semibold text-muted">{it.timeSec ? `${topicOf(it)} · ${fmtTime(it.timeSec)}` : topicOf(it)}</span>
                </span>
                <I.ChevronDown size={18} className="mt-0.5 flex-none text-muted transition-transform group-open:rotate-180" />
              </summary>
              <div className="mt-3 space-y-2 text-[15px] leading-relaxed">
                {it.passage && <p className="whitespace-pre-line text-body">{it.passage}</p>}
                {rest.join("\n").trim() && <p className="whitespace-pre-line font-semibold">{rest.join("\n")}</p>}
                {/* Карта Listening: варианты — только буквы, показываем как вписанный ответ. */}
                {it.choices && !it.choices.every((c) => c.length <= 1) && (
                  <ul className="space-y-1">
                    {it.choices.map((c, i) => (
                      <li key={i} className={L[i] === it.answer ? "font-bold text-green" : L[i] === it.given ? "text-red line-through" : ""}>
                        {L[i]}. {c}
                      </li>
                    ))}
                  </ul>
                )}
                {(!it.choices || it.choices.every((c) => c.length <= 1)) && (
                  <p>
                    Твой ответ: <b className={it.correct ? "text-green" : "text-red"} translate="no">{it.given || "—"}</b> · Правильный: <b className="text-green">{it.answer}</b>
                  </p>
                )}
                {it.note && <p className="rounded-xl bg-orange-soft px-4 py-3 font-semibold text-orange-ink-2">{it.note}</p>}
                <p className="rounded-xl bg-primary-soft px-4 py-3 text-primary-ink">{it.explanation}</p>
                {it.strategy && (
                  <p className="rounded-xl border border-line px-4 py-3 text-body">
                    <b className="text-ink">Как решать такие задания.</b> {it.strategy}
                  </p>
                )}
              </div>
            </details>
          );
        })}
      </div>
    </section>
  );
}

function WritingResultView({ r, mode }: { r: WritingResult; mode: "light" | "hard" }) {
  const tasks = (["task1", "task2"] as const).filter((k) => r[k]);
  const range = (t: { overallLow: number; overallHigh: number }) => (t.overallLow === t.overallHigh ? fmtNum(t.overallLow) : `${fmtNum(t.overallLow)}–${fmtNum(t.overallHigh)}`);
  // Итог двух заданий — как в истории попыток: Task 2 весит вдвое больше Task 1 (ielts-writing-task2-weight), шаг 0,5.
  const both = tasks.length === 2 ? writingBand([r.task1, r.task2]) : null;
  return (
    <div className="space-y-6">
      <PageHeader
        back={BACK}
        eyebrow={<span className="uppercase">{mode === "hard" ? "IELTS Writing · хард-режим" : "IELTS Writing · лёгкий режим"}</span>}
        title="Оценка Writing"
        lead="Примерная оценка ИИ по 4 официальным критериям, диапазоном. Не официальный балл."
        actions={<Link href="/mocks#history" className="btn-secondary">Все попытки</Link>}
      />
      {!r.ai && (
        <p className="rounded-2xl bg-orange-soft px-5 py-4 text-sm font-semibold text-orange-ink-2">
          {r.pro
            ? "Это тренировка без оценки ИИ: ниже — подсчёт слов и разбор по правилам. Band по 4 критериям — в Pro или за UniCoins."
            : r.limit
            ? "Лимит ИИ-проверок Writing на сегодня исчерпан. Тексты сохранены — проверь завтра."
            : "ИИ-оценка сейчас недоступна. Тексты сохранены, ниже — подсчёт слов."}
        </p>
      )}
      {tasks.length > 0 && (
        <ScoreHero
          label={both != null ? "Примерный band за два задания" : "Примерный band задания"}
          value={both != null ? `≈ ${fmtNum(both)}` : `≈ ${range(r[tasks[0]]!)}`}
          note={both != null ? "Примерная оценка, не официальный балл. Task 2 весит вдвое больше Task 1 — как на экзамене." : "Примерная оценка, не официальный балл."}
          tiles={[
            ...tasks.map((k) => ({ label: k === "task1" ? "Task 1" : "Task 2", value: range(r[k]!) })),
            { label: "Режим", value: mode === "hard" ? "хард" : "лёгкий" },
          ]}
        />
      )}
      {(["task1", "task2"] as const).map((k) => {
        const ev = r[k];
        const text = r.texts?.[k] ?? "";
        const checks = writingChecks(k === "task1" ? 1 : 2, text, r.minWords[k], r.prompts?.[k] ?? "");
        return (
          <section key={k} className="card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="m-0 text-xl font-extrabold">{k === "task1" ? "Task 1" : "Task 2"}</h2>
              <div className="flex flex-wrap gap-2">
                {ev && <span className="pill bg-primary-soft text-primary-ink">{`band ≈ ${range(ev)}`}</span>}
                <span className={`pill ${r.counts[k] >= r.minWords[k] ? "bg-green-soft text-green" : "bg-orange-soft text-orange-ink-2"}`}>
                  {`${r.counts[k]} слов, минимум ${r.minWords[k]}`}
                </span>
              </div>
            </div>
            {ev?.rules?.length ? (
              <div className="rounded-2xl bg-orange-soft px-4 py-3 text-sm text-orange-ink-2">
                <p className="m-0 font-extrabold">Официальные правила IELTS, которые учёл код</p>
                <ul className="mt-1.5 list-disc space-y-1 pl-5 font-semibold">
                  {ev.rules.map((x, i) => <li key={i}>{x}</li>)}
                </ul>
              </div>
            ) : null}
            {ev ? (
              <>
                <div className="grid gap-3 md:grid-cols-2">
                  {ev.criteria.map((c) => (
                    <div key={c.name} className="rounded-2xl border border-line p-4">
                      <ScoreBar label={c.name} value={fmtNum(c.band)} share={c.band / 9} />
                      <p className="mt-2 text-sm text-body" translate="no">{c.comment}</p>
                      {c.quotes.map((q, i) => (
                        <blockquote key={i} className="mt-2 rounded-lg bg-line-3 px-3 py-2 text-sm italic text-ink-2" translate="no">«{q}»</blockquote>
                      ))}
                    </div>
                  ))}
                </div>
                <ol className="list-decimal space-y-1 pl-5 text-[15px]" translate="no">
                  {ev.tips.map((t, i) => <li key={i}>{t}</li>)}
                </ol>
              </>
            ) : (
              <p className="text-sm text-muted">{r.texts?.[k]?.trim() ? "Оценки нет." : "Задание не выполнено."}</p>
            )}
            {checks.length > 0 && (
              <div className="rounded-2xl border border-line p-4">
                <h3 className="lbl m-0 uppercase">Разбор по правилам</h3>
                <p className="mt-1 text-xs text-muted">Проверка формы текста кодом — не оценка band.</p>
                <ul className="mt-3 space-y-2.5">
                  {checks.map((c) => (
                    <li key={c.key} className="flex gap-2.5 text-sm">
                      <span className={`mt-0.5 flex h-5 w-5 flex-none items-center justify-center rounded-full ${c.ok ? "bg-green-soft text-green" : "bg-orange-soft text-orange-ink-2"}`}>
                        {c.ok ? <I.Check size={12} /> : <I.Warn size={12} color="currentColor" />}
                      </span>
                      <span className="min-w-0">
                        <b className="block">{c.title}</b>
                        <span className="text-body" translate={c.key === "linkers" && c.ok ? "no" : undefined}>{c.detail}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {r.texts?.[k] && (
              <details className="group rounded-xl bg-line-3 p-4 text-sm">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 font-bold [&::-webkit-details-marker]:hidden">
                  Твой текст <I.ChevronDown size={16} className="text-muted transition-transform group-open:rotate-180" />
                </summary>
                <p className="mt-2 whitespace-pre-line leading-relaxed" translate="no">{r.texts[k]}</p>
              </details>
            )}
          </section>
        );
      })}
      <Link href="/mocks#mocks" className="btn-primary">Ещё один мок</Link>
    </div>
  );
}
