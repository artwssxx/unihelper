"use client";

import Link from "next/link";
import ReviewBanner from "@/components/review/ReviewBanner";
import { useEffect, useState } from "react";
import * as I from "@/components/icons";
import IeltsTrend from "@/components/IeltsTrend";
import MockTrend from "@/components/MockTrend";
import ProLock from "@/components/ProLock";
import { useCoins } from "@/lib/useCoins";
import { usePlan } from "@/lib/auth";
import { useStore } from "@/lib/clientStore";
import { SECTION_TITLE, hardModeAvailable, loadResult } from "@/lib/mocks/client";
import type { Section } from "@/lib/mocks/types";
import { isPartial, parseScope, scopeQuery, TOPICS, type MockScope } from "@/lib/mocks/scope";

/** Варианты «части мока» для карточки: значение — параметры адреса (part/topic/n). */
function partOptions(section: Section): [string, string][] {
  if (section === "math" || section === "rw") return [["", "Полный мок (2 модуля)"], ["part=module", "Один модуль"], ...TOPICS[section]!.map((t): [string, string] => [`part=topic&topic=${encodeURIComponent(t)}`, `Тема: ${t}`])];
  if (section === "reading") return [["", "Полный мок (3 текста)"], ["part=passage&n=1", "Пассаж 1"], ["part=passage&n=2", "Пассаж 2"], ["part=passage&n=3", "Пассаж 3"], ...TOPICS.reading!.map((t): [string, string] => [`part=topic&topic=${encodeURIComponent(t)}`, `Тип вопросов: ${t}`])];
  return [["", "Оба задания"], ["part=task&n=1", "Только Task 1"], ["part=task&n=2", "Только Task 2"]];
}

const CARDS: { exam: "sat" | "ielts"; section: Section; title: string; text: string; meta: string }[] = [
  { exam: "sat", section: "math", title: "SAT Math", text: "Алгебра, Advanced Math, данные и геометрия. Второй модуль подстраивается под результат первого.", meta: "2 модуля · 22 вопроса · 35 мин" },
  { exam: "sat", section: "rw", title: "SAT Reading & Writing", text: "Слова в контексте, доказательства, пунктуация и переходы — короткие тексты, как на digital SAT.", meta: "2 модуля · 27 вопросов · 32 мин" },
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
  const { limits, isPro } = usePlan();
  const coins = useCoins();
  const credits = coins.state?.unlocks.credits ?? {};
  // Хард-режим и Writing открываются Pro или купленными за UniCoins попытками.
  const hardOk = limits.hardMode || (credits.hard_mock ?? 0) > 0;
  const writingOk = limits.writingAi || (credits.writing_ai ?? 0) > 0;
  // Лимит Free считается по попыткам этого месяца.
  const month = new Date().toISOString().slice(0, 7);
  // Части мока — тренировка: в месячный лимит Free не входят.
  const thisMonth = history.filter((h) => h.finishedAt.startsWith(month) && !h.part);
  const used = { sat: thisMonth.filter((h) => h.exam === "sat").length, reading: thisMonth.filter((h) => h.section === "reading").length };
  const blocked = (s: Section, partial = false): string | null => {
    if (s === "writing" && !writingOk) return "IELTS Writing с ИИ-оценкой — в Pro или за UniCoins.";
    if (partial) return null;
    if ((s === "math" || s === "rw") && used.sat >= limits.satMocksPerMonth) return `В Free — ${limits.satMocksPerMonth} полный SAT-мок в месяц, этот уже пройден. Модуль или тема — бесплатно и без лимита.`;
    if (s === "reading" && used.reading >= limits.ieltsReadingPerMonth) return `В Free — ${limits.ieltsReadingPerMonth} полный IELTS Reading в месяц, этот уже пройден. Один пассаж или тип вопросов — бесплатно и без лимита.`;
    return null;
  };

  return (
    <div className="space-y-8">
      <section>
        <div className="eyebrow">МОКИ SAT И IELTS</div>
        <h1 className="mt-3 text-[34px] font-extrabold leading-[1.1] tracking-tight sm:text-[44px]">Тренируйся как на экзамене.</h1>
        <p className="mt-3 max-w-[640px] text-base leading-relaxed text-body">
          Лёгкий режим — с подсказками и паузой, на любом устройстве. Хард — как на экзамене: жёсткий таймер, полный экран, вышел из вкладки — попытка закончена.
        </p>
      </section>
      {!canHard && (
        <p className="rounded-2xl bg-orange-soft px-5 py-3 text-sm font-semibold text-orange-ink-2">
          Ты на телефоне или в Telegram — здесь доступен лёгкий режим. Хард-режим открой в браузере на компьютере.
        </p>
      )}

      <section className="grid gap-5 md:grid-cols-2">
        {CARDS.map((c) => {
          const key = c.section;
          const partQ = parts[key] ?? "";
          const scope: MockScope = parseScope(c.exam, c.section, Object.fromEntries(new URLSearchParams(partQ).entries()));
          const partial = isPartial(scope);
          const mode = partial ? "light" : modes[key] ?? "light";
          const hardOff = !canHard || partial;
          const lock = blocked(c.section, partial);
          const dark = false;
          return (
            <div key={key} className="card lift flex flex-col">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <h2 className="text-2xl font-extrabold">{c.title}</h2>
                <span className="pill whitespace-normal bg-line-3 text-muted">{c.meta}</span>
              </div>
              <p className="mt-3 text-[15px] leading-relaxed text-body">{c.text}</p>
              <label className={`mt-4 block text-sm font-semibold ${dark ? "text-navy-text" : "text-body"}`}>
                Что пройти
                <select
                  className={`input mt-1.5 py-2.5 text-[15px] ${dark ? "border-navy-line bg-navy-2 text-white" : ""}`}
                  value={partQ}
                  onChange={(e) => setParts({ ...parts, [key]: e.target.value })}
                >
                  {partOptions(c.section).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </label>
              {partial && <p className={`mt-2 text-xs ${dark ? "text-navy-text" : "text-muted"}`}>Часть мока — тренировка в лёгком режиме: уровень 1–9 по части и разбор по темам. В месячный лимит не входит.</p>}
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
                        mode === m ? (m === "hard" ? "bg-orange-ink text-white" : "bg-primary text-white") : "text-muted"
                      }`}
                    >
                      {m === "light" ? "Лёгкий" : isPro ? "Хард" : hardOk ? `Хард · ${credits.hard_mock}` : <span className="inline-flex items-center gap-1"><I.Lock size={13} />Хард · Pro</span>}
                    </button>
                  ))}
                </div>
                )}
                {lock && c.section === "writing" && !writingOk ? null : lock ? (
                  <>
                    <button type="button" className="btn-primary" onClick={() => setParts({ ...parts, [key]: c.section === "reading" ? "part=passage&n=1" : "part=module" })}>
                      {c.section === "reading" ? "Пройти один пассаж" : "Пройти один модуль"}
                    </button>
                    <Link href="/pricing" className="btn-secondary"><I.Lock size={16} /> Полный мок в Pro</Link>
                  </>
                ) : (
                <Link href={`/mocks/run?exam=${c.exam}&section=${c.section}&mode=${mode}${scopeQuery(scope)}`} className="btn-primary">
                  {partial ? "Начать" : "Начать мок"}
                </Link>
                )}
              </div>
              {lock && c.section === "writing" && !writingOk ? (
                <div className="mt-4"><ProLock title="IELTS Writing с ИИ-оценкой" text="Band по 4 критериям с цитатами из твоего текста. Одна проверка — за UniCoins." coins="writing_ai" /></div>
              ) : lock ? (
                <p className="mt-3 text-sm text-body">{lock}</p>
              ) : null}
              {(modes as Record<string, string>)[`${key}-lock`] && !hardOk && (
                <div className="mt-4"><ProLock title="Хард-режим — как на экзамене" text="Жёсткий таймер, полный экран, уход со вкладки прерывает попытку. Одну хард-попытку можно открыть за UniCoins." coins="hard_mock" onUnlocked={() => setModes({ ...modes, [key]: "hard" })} /></div>
              )}
            </div>
          );
        })}
      </section>

      <SpeakingCard />
      <ReviewBanner />

      <section className="card flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="m-0 text-xl font-extrabold">Уже сдавал IELTS или SAT?</h2>
          <p className="mt-1 max-w-[620px] text-sm text-body">Загрузи отчёт (PDF или фото) или опиши результат — разберём по секциям, сравним с требованиями твоих вузов и соберём план.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/mocks/report" className="btn-primary">Разобрать мой результат</Link>
          <Link href="/mocks/calculator" className="btn-secondary">Графический калькулятор</Link>
        </div>
      </section>

      <section className="grid gap-5 lg:grid-cols-2 2xl:grid-cols-[1fr_1fr_0.9fr]">
        <div className="card">
          <div className="flex items-center justify-between">
            <h2 className="m-0 text-xl font-extrabold">Динамика SAT</h2>
            <span className="pill bg-bg text-muted">примерно</span>
          </div>
          <MockTrend history={store?.mocks ?? []} />
        </div>
        <div className="card">
          <div className="flex items-center justify-between">
            <h2 className="m-0 text-xl font-extrabold">Динамика IELTS</h2>
            <Link href="/mocks/report" className="text-sm font-bold text-primary">+ результат</Link>
          </div>
          <IeltsTrend mocks={store?.mocks ?? []} scores={store?.scores ?? []} />
        </div>
        <div className="card">
          <h2 className="m-0 text-xl font-extrabold">Официальные пробники</h2>
          <p className="mt-2 text-sm leading-relaxed text-body">
            Наши моки — оригинальные вопросы в формате экзамена, а не задания из официальных материалов. Перед экзаменом пройди и официальные пробники.
          </p>
          <div className="mt-4 flex flex-col gap-2.5">
            <a className="btn-secondary justify-between" href="https://bluebook.collegeboard.org" target="_blank" rel="noopener noreferrer">
              Bluebook (College Board) <I.External size={16} />
            </a>
            <a className="btn-secondary justify-between" href="https://ielts.org" target="_blank" rel="noopener noreferrer">
              Официальный сайт IELTS <I.External size={16} />
            </a>
          </div>
          <p className="mt-4 text-xs leading-relaxed text-muted">
            Free: 1 полный SAT-мок и 1 IELTS Reading в месяц в лёгком режиме, части мока — без лимита. Pro — без лимита и хард-режим.
          </p>
        </div>
      </section>

      <section className="card">
        <h2 className="m-0 text-xl font-extrabold">История попыток</h2>
        {history.length === 0 ? (
          <p className="mt-3 text-sm text-muted">Пока пусто. Пройди первый мок — результат появится здесь.</p>
        ) : (
          <>
          <ul className="mt-3 divide-y divide-line-3 md:hidden">
            {history.map((h) => {
              const has = loadResult(h.attemptId);
              const body = (
                <>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{SECTION_TITLE[h.section]}</span>
                    <span className="block text-xs text-muted">
                      {new Date(h.finishedAt).toLocaleDateString("ru-RU", { day: "numeric", month: "short" })} · {h.mode === "hard" ? "хард" : "лёгкий"}{h.part ? ` · ${h.part}` : ""}
                    </span>
                  </span>
                  <span className="flex-none text-right font-bold"><MockScore h={h} /></span>
                  {has && <I.ChevronRight size={18} className="flex-none text-muted" />}
                </>
              );
              return (
                <li key={h.attemptId}>
                  {has ? <Link href={`/mocks/result/${h.attemptId}`} className="flex min-h-[52px] items-center gap-3 py-2.5">{body}</Link> : <div className="flex min-h-[52px] items-center gap-3 py-2.5">{body}</div>}
                </li>
              );
            })}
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
                {history.map((h) => (
                  <tr key={h.attemptId} className="border-t border-line-3">
                    <td className="py-3">{new Date(h.finishedAt).toLocaleDateString("ru-RU", { day: "numeric", month: "short" })}</td>
                    <td className="py-3 font-semibold">{SECTION_TITLE[h.section]}{h.part && <span className="block text-xs font-semibold text-muted">{h.part}</span>}</td>
                    <td className="py-3">{h.mode === "hard" ? <span className="pill bg-orange-soft text-orange-ink-2">хард</span> : <span className="pill bg-bg text-muted">лёгкий</span>}</td>
                    <td className="py-3 font-bold">
                      <MockScore h={h} />
                    </td>
                    <td className="py-3 text-right">
                      {loadResult(h.attemptId) && (
                      <Link className="inline-flex items-center gap-1 font-bold text-primary" href={`/mocks/result/${h.attemptId}`}>
                        Разбор <I.ChevronRight size={16} />
                      </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </section>
    </div>
  );
}

/** Результат попытки: диапазон, уровень части или «прервано». */
function MockScore({ h }: { h: NonNullable<ReturnType<typeof useStore>>["mocks"] extends (infer T)[] | undefined ? T : never }) {
  if (h.status === "interrupted") return <span className="text-red">прервано</span>;
  if (h.part && (h.level != null || h.raw))
    return <>{h.level != null ? `уровень ≈ ${String(h.level).replace(".", ",")}` : ""}{h.raw && <span className="block text-xs font-semibold text-muted">{h.raw.correct} из {h.raw.total}</span>}</>;
  if (h.scoreLow) return <>≈ {h.scoreLow}–{h.scoreHigh}</>;
  if (h.band != null) return <>band ≈ {String(h.band).replace(".", ",")}</>;
  return <>сдано</>;
}

/** IELTS Speaking голосом: отдельная карточка (свой экран, без хард-режима). */
function SpeakingCard() {
  const store = useStore();
  const last = store?.speaking?.at(-1);
  const fmt = (b: number) => String(b).replace(".", ",");
  return (
    <section className="card lift flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-5">
      <span className="flex h-14 w-14 flex-none items-center justify-center rounded-2xl bg-primary-soft text-primary"><I.Mic size={26} /></span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="m-0 text-2xl font-extrabold">IELTS Speaking</h2>
          <span className="pill bg-bg text-muted">3 части · ~12 мин · голосом</span>
        </div>
        <p className="mt-2 text-[15px] leading-relaxed text-body">
          Экзаменатор задаёт вопросы вслух, ты отвечаешь в микрофон. Оценка по 4 критериям IELTS с цитатами из твоих ответов.
          {last ? ` Последний результат: ≈ ${fmt(last.overall)} (${fmt(last.low)}–${fmt(last.high)}).` : ""}
        </p>
      </div>
      <Link href="/mocks/speaking" className="btn-primary self-start sm:self-center">Начать Speaking</Link>
    </section>
  );
}
