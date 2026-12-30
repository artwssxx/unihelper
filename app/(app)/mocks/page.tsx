"use client";

import Link from "next/link";
import ReviewBanner from "@/components/review/ReviewBanner";
import { useEffect, useState } from "react";
import * as I from "@/components/icons";
import IeltsTrend from "@/components/IeltsTrend";
import MockTrend from "@/components/MockTrend";
import ProLock from "@/components/ProLock";
import EmptyState from "@/components/ui/EmptyState";
import PageHeader from "@/components/ui/PageHeader";
import { useCoins } from "@/lib/useCoins";
import { usePlan } from "@/lib/auth";
import { useStore, type MockHistoryItem } from "@/lib/clientStore";
import { fmtNum, fmtOf } from "@/lib/format";
import { SECTION_TITLE, hardModeAvailable, loadResult } from "@/lib/mocks/client";
import { DOMAIN_LABEL } from "@/lib/mocks/labels";
import type { Section } from "@/lib/mocks/types";
import { isPartial, parseScope, scopeQuery, TOPICS, type MockScope } from "@/lib/mocks/scope";
import { criteriaLine, mockTimeline, speakingStats, type SpeakingAttempt } from "@/lib/speakingHistory";
import { FULL_TITLE, activeFull, currentStep, type FullKind } from "@/lib/mocks/fullMock";
import { limitLock, monthUsage } from "@/lib/mocks/limits";

/**
 * Варианты «части мока» для карточки: значение — параметры адреса (part/topic/n). Группы — чтобы выбор читался:
 * полный мок, короткая часть, одна тема.
 */
type PartGroup = { label?: string; options: [string, string][] };
const topicName = (t: string) => DOMAIN_LABEL[t] ?? t;
function partOptions(section: Section): PartGroup[] {
  if (section === "math" || section === "rw") {
    const math = section === "math";
    return [
      { options: [["", math ? "Полный мок: 2 модуля, 70 мин" : "Полный мок: 2 модуля, 64 мин"], ["part=module", math ? "Один модуль: 22 вопроса, 35 мин" : "Один модуль: 27 вопросов, 32 мин"]] },
      { label: "Одна тема: 10 вопросов", options: TOPICS[section]!.map((t): [string, string] => [`part=topic&topic=${encodeURIComponent(t)}`, topicName(t)]) },
    ];
  }
  if (section === "reading") {
    return [
      { options: [["", "Полный мок: 3 текста, 60 мин"]] },
      { label: "Один текст: около 13 вопросов, 20 мин", options: [["part=passage&n=1", "Текст 1 — проще"], ["part=passage&n=2", "Текст 2 — средний"], ["part=passage&n=3", "Текст 3 — сложнее"]] },
      { label: "Один тип вопросов", options: TOPICS.reading!.map((t): [string, string] => [`part=topic&topic=${encodeURIComponent(t)}`, t]) },
    ];
  }
  if (section === "listening") {
    return [
      { options: [["", "Полный мок: 4 части, 30 мин"]] },
      { label: "Одна часть: 10 вопросов", options: [["part=lpart&n=1", "Part 1 — разговор"], ["part=lpart&n=2", "Part 2 — монолог и карта"], ["part=lpart&n=3", "Part 3 — учебное обсуждение"], ["part=lpart&n=4", "Part 4 — лекция"]] },
    ];
  }
  return [{ options: [["", "Оба задания, 60 мин"], ["part=task&n=1", "Только Task 1: диаграмма, 20 мин"], ["part=task&n=2", "Только Task 2: эссе, 40 мин"]] }];
}

const CARDS: { exam: "sat" | "ielts"; section: Section; title: string; text: string; meta: string }[] = [
  { exam: "sat", section: "math", title: "SAT Math", text: "Алгебра, Advanced Math, данные и геометрия. Второй модуль подстраивается под результат первого.", meta: "2 модуля · 22 вопроса · 35 мин" },
  { exam: "sat", section: "rw", title: "SAT Reading & Writing", text: "Слова в контексте, доказательства, пунктуация и переходы — короткие тексты, как на digital SAT.", meta: "2 модуля · 27 вопросов · 32 мин" },
  { exam: "ielts", section: "listening", title: "IELTS Listening", text: "4 части записи: разговор, монолог с картой, учебное обсуждение и лекция. Разные голоса и акценты.", meta: "40 вопросов · около 30 мин" },
  { exam: "ielts", section: "reading", title: "IELTS Reading", text: "3 академических текста и 40 вопросов: True/False/Not Given, заголовки, пропуски.", meta: "40 вопросов · 60 мин" },
  { exam: "ielts", section: "writing", title: "IELTS Writing", text: "Task 1 по диаграмме и Task 2. ИИ ставит band по 4 критериям с цитатами из текста.", meta: "2 задания · 60 мин" },
];

export default function MocksHub() {
  const store = useStore();
  const [modes, setModes] = useState<Record<string, "light" | "hard">>({});
  const [parts, setParts] = useState<Record<string, string>>({});
  const [canHard, setCanHard] = useState(true);
  useEffect(() => setCanHard(hardModeAvailable()), []);
  const history = [...(store?.mocks ?? [])].sort((a, b) => b.finishedAt.localeCompare(a.finishedAt));
  // «История попыток»: моки и Speaking одной лентой (лимит Free выше считается только по мокам).
  const timeline = mockTimeline(store?.mocks ?? [], store?.speaking);
  const { limits, isPro } = usePlan();
  const coins = useCoins();
  const credits = coins.state?.unlocks.credits ?? {};
  // Хард-режим и Writing открываются Pro или купленными за UniCoins попытками.
  const hardOk = limits.hardMode || (credits.hard_mock ?? 0) > 0;
  const writingOk = limits.writingAi || (credits.writing_ai ?? 0) > 0;
  // Лимит Free — по полным мокам этого месяца (части мока — тренировка, в лимит не входят; lib/mocks/limits).
  const used = monthUsage(history);
  const blocked = (s: Section, partial = false): string | null => {
    if (s === "writing") return writingOk ? null : "IELTS Writing с ИИ-оценкой — в Pro или за UniCoins.";
    if (partial) return null;
    return limitLock(s === "listening" ? "listening" : s === "reading" ? "reading" : "sat", used, limits);
  };
  const going = activeFull(store?.fullMocks);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Тренируйся как на экзамене"
        lead={
          <>
            <p>Лёгкий режим — с подсказками и паузой, на любом устройстве. Хард — как на экзамене: жёсткий таймер, полный экран, вышел из вкладки — попытка закончена.</p>
            {!canHard && <p className="mt-2 text-sm text-muted">Здесь доступен лёгкий режим. Хард-режим — в браузере на компьютере или в приложении UniHelper.</p>}
          </>
        }
      />

      {going && <ContinueFull id={going.id} kind={going.kind} step={currentStep(going)} total={going.steps.length} />}

      {/* Две категории: SAT и IELTS. В каждой — полный мок одной попыткой и секции по отдельности. */}
      <div id="mocks" className="scroll-mt-24 space-y-10">
      {(["sat", "ielts"] as const).map((exam) => (
      <section key={exam} className="space-y-5" aria-labelledby={`cat-${exam}`}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id={`cat-${exam}`} className="m-0 text-2xl font-extrabold tracking-tight">{exam === "sat" ? "SAT" : "IELTS"}</h2>
          <p className="m-0 text-sm text-muted">{exam === "sat" ? "Digital SAT: Reading and Writing и Math, по 2 адаптивных модуля" : "Academic: Listening, Reading, Writing и Speaking"}</p>
        </div>
        <FullCard kind={exam} lock={limitLock(exam === "sat" ? "full-sat" : "full-ielts", used, limits)} />
        <div className="grid gap-5 md:grid-cols-2">
        {CARDS.filter((c) => c.exam === exam).map((c) => {
          const key = c.section;
          const partQ = parts[key] ?? "";
          const scope: MockScope = parseScope(c.exam, c.section, Object.fromEntries(new URLSearchParams(partQ).entries()));
          const partial = isPartial(scope);
          const mode = partial ? "light" : modes[key] ?? "light";
          const hardOff = !canHard || partial;
          const lock = blocked(c.section, partial);
          return (
            <div key={key} className="card lift flex flex-col">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <h2 className="m-0 text-xl font-extrabold">{c.title}</h2>
                <span className="pill whitespace-normal bg-line-3 text-muted">{c.meta}</span>
              </div>
              <p className="mt-3 text-[15px] leading-relaxed text-body">{c.text}</p>
              <label className="mt-4 block text-sm font-semibold text-body">
                Что пройти
                <select className="input mt-1.5 py-2.5 text-[15px]" value={partQ} onChange={(e) => setParts({ ...parts, [key]: e.target.value })}>
                  {partOptions(c.section).map((g, gi) =>
                    g.label ? (
                      <optgroup key={gi} label={g.label}>
                        {g.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                      </optgroup>
                    ) : (
                      g.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)
                    ),
                  )}
                </select>
              </label>
              {partial && <p className="mt-2 text-xs text-muted">Часть мока — тренировка в лёгком режиме: уровень 1–9 по части и разбор по темам. В месячный лимит не входит.</p>}
              <div className="mt-auto flex flex-wrap items-center gap-3 pt-4">
                {canHard && (
                <div className="flex rounded-xl bg-line-3 p-1" role="radiogroup" aria-label={`Режим ${c.title}`}>
                  {(["light", "hard"] as const).map((m) => (
                    <button
                      key={m}
                      role="radio"
                      aria-checked={mode === m}
                      disabled={m === "hard" && hardOff}
                      onClick={() => (m === "hard" && !hardOk ? setModes({ ...modes, [key]: "light", [`${key}-lock`]: "hard" } as typeof modes) : setModes({ ...modes, [key]: m }))}
                      className={`rounded-lg px-3.5 py-2 text-sm font-bold transition disabled:opacity-40 ${
                        mode === m ? (m === "hard" ? "bg-orange-strong text-white" : "bg-primary text-white") : "text-muted"
                      }`}
                    >
                      {m === "light" ? "Лёгкий" : isPro ? "Хард" : hardOk ? `Хард · ${credits.hard_mock}` : <span className="inline-flex items-center gap-1"><I.Lock size={13} />Хард · Pro</span>}
                    </button>
                  ))}
                </div>
                )}
                {lock && c.section === "writing" && !writingOk ? (
                  // Free: тренировка Writing без оценки ИИ — таймер, подсчёт слов и разбор по правилам.
                  <Link href={`/mocks/run?exam=${c.exam}&section=${c.section}&mode=light${scopeQuery(scope)}`} className="btn-primary">Тренировка без ИИ</Link>
                ) : lock ? (
                  <>
                    <button type="button" className="btn-primary" onClick={() => setParts({ ...parts, [key]: c.section === "reading" ? "part=passage&n=1" : c.section === "listening" ? "part=lpart&n=1" : "part=module" })}>
                      {c.section === "reading" ? "Пройти один текст" : c.section === "listening" ? "Пройти одну часть" : "Пройти один модуль"}
                    </button>
                    <ProLock compact title="полный мок" />
                  </>
                ) : (
                <Link href={`/mocks/run?exam=${c.exam}&section=${c.section}&mode=${mode}${scopeQuery(scope)}`} className="btn-primary">
                  {partial ? "Начать" : "Начать мок"}
                </Link>
                )}
              </div>
              {lock && c.section === "writing" && !writingOk ? (
                <div className="mt-4 space-y-3">
                  <p className="text-sm text-body">Тренировка бесплатна: таймер, подсчёт слов и разбор по правилам. Band по 4 критериям от ИИ — в Pro или за UniCoins.</p>
                  <ProLock title="IELTS Writing с ИИ-оценкой" text="Band по 4 критериям с цитатами из твоего текста. Одна проверка — за UniCoins." coins="writing_ai" />
                </div>
              ) : lock ? (
                <p className="mt-3 text-sm text-body">{lock}</p>
              ) : null}
              {(modes as Record<string, string>)[`${key}-lock`] && !hardOk && (
                <div className="mt-4"><ProLock title="Хард-режим — как на экзамене" text="Жёсткий таймер, полный экран, уход со вкладки прерывает попытку. Одну хард-попытку можно открыть за UniCoins." coins="hard_mock" onUnlocked={() => setModes({ ...modes, [key]: "hard" })} /></div>
              )}
            </div>
          );
        })}
        </div>
        {exam === "ielts" && <SpeakingCard />}
      </section>
      ))}
      </div>

      <ReviewBanner />

      <section className="card flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="m-0 text-xl font-extrabold">Уже сдавал IELTS или SAT?</h2>
          <p className="mt-1 max-w-[620px] text-sm text-body">Загрузи отчёт (PDF или фото) или опиши результат — разберём по секциям, сравним с требованиями твоих вузов и соберём план.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/mocks/report" className="btn-primary">Разобрать мой результат</Link>
          <Link href="/mocks/calculator" className="btn-secondary">Графический калькулятор</Link>
        </div>
      </section>

      <section className="grid gap-5 lg:grid-cols-2">
        <div className="card">
          <div className="flex items-center justify-between gap-3">
            <h2 className="m-0 text-xl font-extrabold">Динамика SAT</h2>
            <span className="pill bg-line-3 text-muted">примерная оценка</span>
          </div>
          <MockTrend history={store?.mocks ?? []} />
        </div>
        <div className="card">
          <div className="flex items-center justify-between gap-3">
            <h2 className="m-0 text-xl font-extrabold">Динамика IELTS</h2>
            <Link href="/mocks/report" className="inline-flex min-h-9 items-center gap-1 text-sm font-bold text-primary"><I.Plus size={16} /> Результат</Link>
          </div>
          <IeltsTrend mocks={store?.mocks ?? []} scores={store?.scores ?? []} speaking={store?.speaking} emptyAction={<Link href="/mocks/report" className="btn-secondary px-4 py-2 text-sm">Добавить результат</Link>} />
        </div>
      </section>

      <section className="card flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 lg:max-w-[600px]">
          <h2 className="m-0 text-lg font-extrabold">Официальные пробники</h2>
          <p className="mt-1 text-sm leading-relaxed text-body">
            Наши моки — оригинальные вопросы в формате экзамена, а не задания из официальных материалов. Перед экзаменом пройди и официальные пробники.
          </p>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            Free: 1 полный SAT-мок, 1 IELTS Listening и 1 IELTS Reading в месяц в лёгком режиме, части мока — без лимита. Pro — без лимита и хард-режим.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5 lg:flex-none">
          <a className="btn-secondary py-2.5 text-sm" href="https://bluebook.collegeboard.org" target="_blank" rel="noopener noreferrer">
            Bluebook (College Board) <I.External size={16} />
          </a>
          <a className="btn-secondary py-2.5 text-sm" href="https://ielts.org" target="_blank" rel="noopener noreferrer">
            Официальный сайт IELTS <I.External size={16} />
          </a>
        </div>
      </section>

      <section id="history" className="card scroll-mt-24">
        <h2 className="m-0 text-xl font-extrabold">История попыток</h2>
        {timeline.length > 0 && <p className="mt-1 text-sm text-muted">Баллы моков и Speaking — примерная оценка, не официальный результат.</p>}
        {timeline.length === 0 ? (
          <EmptyState
            className="mt-4"
            icon={<I.Timer size={20} />}
            title="Пока пусто"
            text="Пройди первый мок — результат и разбор появятся здесь."
            action={<a href="#mocks" className="btn-secondary px-4 py-2 text-sm">Выбрать мок</a>}
          />
        ) : (
          <>
          <ul className="mt-3 divide-y divide-line-3 md:hidden">
            {timeline.map((row) => (row.kind === "mock" ? <MockRowMobile key={`m-${row.item.attemptId}`} h={row.item} /> : <SpeakingRowMobile key={`s-${row.item.id}`} a={row.item} />))}
          </ul>
          <div className="mt-4 hidden md:block">
            <table className="w-full text-left text-sm">
              <thead className="text-muted">
                <tr>
                  <th className="pb-2 font-semibold">Дата</th>
                  <th className="pb-2 font-semibold">Мок</th>
                  <th className="pb-2 font-semibold">Режим</th>
                  <th className="pb-2 font-semibold">Результат</th>
                  <th className="pb-2" />
                </tr>
              </thead>
              <tbody>
                {timeline.map((row) => (row.kind === "mock" ? <MockRow key={`m-${row.item.attemptId}`} h={row.item} /> : <SpeakingRow key={`s-${row.item.id}`} a={row.item} />))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </section>
    </div>
  );
}

const shortDate = (iso: string) => new Date(iso).toLocaleDateString("ru-RU", { day: "numeric", month: "short" });

/** Строка мока в истории (телефон): ссылка на разбор, если он сохранён на этом устройстве. */
function MockRowMobile({ h }: { h: MockHistoryItem }) {
  const has = loadResult(h.attemptId);
  const body = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{SECTION_TITLE[h.section]}</span>
        <span className="block text-xs text-muted">
          {shortDate(h.finishedAt)} · {h.mode === "hard" ? "хард" : "лёгкий"}{h.part ? ` · ${h.part}` : ""}{h.fullId ? " · в составе полного мока" : ""}
        </span>
      </span>
      <span className="flex-none text-right font-bold"><MockScore h={h} /></span>
      {has && <I.ChevronRight size={18} className="flex-none text-muted" />}
    </>
  );
  return (
    <li>
      {has ? <Link href={`/mocks/result/${h.attemptId}`} className="flex min-h-[52px] items-center gap-3 py-2.5">{body}</Link> : <div className="flex min-h-[52px] items-center gap-3 py-2.5">{body}</div>}
    </li>
  );
}

/** Строка мока в истории (таблица на широком экране). */
function MockRow({ h }: { h: MockHistoryItem }) {
  return (
    <tr className="border-t border-line-3">
      <td className="py-3">{shortDate(h.finishedAt)}</td>
      <td className="py-3 font-semibold">
        {SECTION_TITLE[h.section]}
        {h.part && <span className="block text-xs font-semibold text-muted">{h.part}</span>}
        {h.fullId && <Link href={`/mocks/full?id=${h.fullId}`} className="block text-xs font-semibold text-primary">в составе полного мока</Link>}
      </td>
      <td className="py-3">{h.mode === "hard" ? <span className="pill bg-orange-soft text-orange-ink-2">хард</span> : <span className="pill bg-line-3 text-muted">лёгкий</span>}</td>
      <td className="py-3 font-bold">
        <MockScore h={h} />
      </td>
      <td className="py-1.5 text-right">
        {loadResult(h.attemptId) && (
        <Link className="inline-flex min-h-9 items-center gap-1 rounded-lg px-1 font-bold text-primary" href={`/mocks/result/${h.attemptId}`}>
          Разбор <I.ChevronRight size={16} />
        </Link>
        )}
      </td>
    </tr>
  );
}

/** Попытка Speaking в истории (телефон): только баллы; подробности и динамика — на странице Speaking. */
function SpeakingRowMobile({ a }: { a: SpeakingAttempt }) {
  return (
    <li>
      <Link href="/mocks/speaking#progress" className="flex min-h-[52px] items-center gap-3 py-2.5">
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">IELTS · Speaking</span>
          <span className="block text-xs text-muted">{shortDate(a.finishedAt)} · {a.typed ? "текстом" : "голосом"}</span>
        </span>
        <span className="flex-none text-right font-bold">{`band ≈ ${fmtNum(a.overall)}`}</span>
        <I.ChevronRight size={18} className="flex-none text-muted" />
      </Link>
    </li>
  );
}

function SpeakingRow({ a }: { a: SpeakingAttempt }) {
  return (
    <tr className="border-t border-line-3">
      <td className="py-3">{shortDate(a.finishedAt)}</td>
      <td className="py-3 font-semibold">IELTS · Speaking{a.topic && <span className="block text-xs font-semibold text-muted" translate="no">{a.topic}</span>}</td>
      <td className="py-3"><span className="pill bg-line-3 text-muted">{a.typed ? "текстом" : "голосом"}</span></td>
      <td className="py-3 font-bold">
        {`band ≈ ${fmtNum(a.overall)}`}
        <span className="block text-xs font-semibold text-muted" translate="no">{criteriaLine(a, (x) => fmtNum(x))}</span>
      </td>
      <td className="py-1.5 text-right">
        <Link className="inline-flex min-h-9 items-center gap-1 rounded-lg px-1 font-bold text-primary" href="/mocks/speaking#progress">
          Динамика <I.ChevronRight size={16} />
        </Link>
      </td>
    </tr>
  );
}

/** Результат попытки: диапазон, уровень части или «прервано». */
function MockScore({ h }: { h: MockHistoryItem }) {
  if (h.status === "interrupted") return <span className="text-red">прервано</span>;
  if (h.part && (h.level != null || h.raw))
    return <>{h.level != null ? `уровень ≈ ${fmtNum(h.level)}` : ""}{h.raw && <span className="block text-xs font-semibold text-muted">{`верно ${fmtOf(h.raw.correct, h.raw.total)}`}</span>}</>;
  if (h.scoreLow) return <>{`≈ ${h.scoreLow}–${h.scoreHigh}`}</>;
  if (h.band != null) return <>{`band ≈ ${fmtNum(h.band)}`}</>;
  return <>сдано</>;
}

/** IELTS Speaking голосом: отдельная карточка (свой экран, без хард-режима), последний и лучший результат. */
function SpeakingCard() {
  const store = useStore();
  const st = speakingStats(store?.speaking);
  const last = st.last;
  return (
    <section id="speaking" className="card lift flex scroll-mt-24 flex-col gap-4 sm:flex-row sm:items-center sm:gap-5">
      <span className="flex h-14 w-14 flex-none items-center justify-center rounded-2xl bg-primary-soft text-primary"><I.Mic size={26} /></span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="m-0 text-xl font-extrabold">IELTS Speaking</h2>
          <span className="pill bg-line-3 text-muted">3 части · около 12 мин · голосом</span>
        </div>
        <p className="mt-2 text-[15px] leading-relaxed text-body">
          Экзаменатор задаёт вопросы вслух, ты отвечаешь в микрофон. Оценка по 4 критериям IELTS с цитатами из твоих ответов.
        </p>
        {last && (
          <>
            <p className="mt-1 text-sm font-semibold text-ink-2">{`Последний результат: ≈ ${fmtNum(last.overall)} (${fmtNum(last.low)}–${fmtNum(last.high)}), примерная оценка.`}</p>
            <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted">
              <span>{`Лучший ≈ ${fmtNum(st.best!.overall)} · попыток: ${st.count}`}</span>
              <Link href="/mocks/speaking#progress" className="inline-flex min-h-9 items-center gap-1 font-bold text-primary">Динамика по критериям <I.ChevronRight size={16} /></Link>
            </p>
          </>
        )}
      </div>
      <Link href="/mocks/speaking" className="btn-primary self-start sm:self-center">Начать Speaking</Link>
    </section>
  );
}

/** Полный мок одной попыткой: SAT (RW → перерыв → Math, итог 400–1600) или IELTS (L → R → W, по желанию Speaking). */
function FullCard({ kind, lock }: { kind: FullKind; lock: string | null }) {
  const steps = kind === "sat" ? ["Reading and Writing", "перерыв 10 мин", "Math"] : ["Listening", "Reading", "Writing", "Speaking — по желанию"];
  return (
    <div className="grad-card relative overflow-hidden rounded-[24px] p-6 text-white sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs font-extrabold uppercase tracking-[0.1em] text-navy-text">Одной попыткой</div>
          <h3 className="m-0 mt-1 text-2xl font-extrabold">{FULL_TITLE[kind]}</h3>
        </div>
        <span className="pill bg-white/10 text-white">{kind === "sat" ? "около 2 ч 25 мин" : "около 2 ч 30 мин"}</span>
      </div>
      <p className="mt-2 max-w-[640px] text-[15px] leading-relaxed text-navy-text">
        {kind === "sat"
          ? "Секции подряд, как на экзамене. Итог 400–1600 — сумма секций, примерная оценка."
          : "Секции подряд в порядке экзамена. Overall — по правилу IELTS; без Speaking — по трём секциям, с пометкой «примерно»."}
      </p>
      <ol className="mt-4 flex flex-wrap items-center gap-2 text-sm font-bold">
        {steps.map((t, i) => (
          <li key={t} className="flex items-center gap-2">
            {i > 0 && <I.ChevronRight size={14} className="text-navy-text" />}
            <span className={`rounded-lg px-2.5 py-1 ${t.startsWith("перерыв") || t.includes("по желанию") ? "border border-white/25 text-navy-text" : "bg-white/10"}`}>{t}</span>
          </li>
        ))}
      </ol>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        {lock ? (
          <>
            <span className="text-sm font-semibold text-navy-text">{lock}</span>
            <ProLock compact title="полный мок" />
          </>
        ) : (
          <Link href={`/mocks/full?new=${kind}`} className="btn-primary">{kind === "sat" ? "Начать полный SAT" : "Начать полный IELTS"}</Link>
        )}
      </div>
    </div>
  );
}

/** Незаконченный полный мок — продолжить с той секции, на которой остановился. */
function ContinueFull({ id, kind, step, total }: { id: string; kind: FullKind; step: number | null; total: number }) {
  return (
    <section className="card flex flex-wrap items-center gap-4 border-[1.5px] border-primary-soft-2">
      <span className="flex h-12 w-12 flex-none items-center justify-center rounded-2xl bg-primary-soft text-primary"><I.Timer size={22} /></span>
      <div className="min-w-0 flex-1 basis-[60%]">
        <h2 className="m-0 text-lg font-extrabold">{`${FULL_TITLE[kind]} не закончен`}</h2>
        <p className="mt-0.5 text-sm text-body">{step != null ? `Секция ${step + 1} из ${total}. Прогресс сохранён — продолжай, когда будешь готов.` : "Открой, чтобы посмотреть итог."}</p>
      </div>
      <Link href={`/mocks/full?id=${id}`} className="btn-primary w-full sm:w-auto">Продолжить</Link>
    </section>
  );
}
