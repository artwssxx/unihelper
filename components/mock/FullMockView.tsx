"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import * as I from "@/components/icons";
import ProLock from "@/components/ProLock";
import ScoreHero from "@/components/ScoreHero";
import EmptyState from "@/components/ui/EmptyState";
import PageHeader from "@/components/ui/PageHeader";
import { usePlan } from "@/lib/auth";
import { useStore } from "@/lib/clientStore";
import { fmtNum } from "@/lib/format";
import { fmtTime, hardModeAvailable, loadActive, saveFull } from "@/lib/mocks/client";
import {
  FULL_TITLE, STEP_TITLE, breakLeft, currentStep, fullSummary, newFullMock, overallLabel, stepHref,
  type FullKind, type FullMock, type FullStep,
} from "@/lib/mocks/fullMock";
import { limitLock, monthUsage } from "@/lib/mocks/limits";
import { useCoins } from "@/lib/useCoins";

// Полный мок: SAT (Reading and Writing → перерыв 10 минут → Math, итог 400–1600) или IELTS (Listening → Reading →
// Writing, по желанию Speaking; Overall по правилу ielts.org). У каждой секции своя попытка; здесь — подготовка,
// ход (какая секция дальше, перерыв SAT, продолжить после перезагрузки) и итог по секциям.

const BACK = { href: "/mocks", label: "Моки" };
const MINUTES: Record<string, string> = { rw: "2 модуля · 64 мин", math: "2 модуля · 70 мин", listening: "4 части · около 30 мин", reading: "3 текста · 60 мин", writing: "2 задания · 60 мин", speaking: "3 части · около 12 мин" };
const BREAK_NOTE = "Перерыв 10 минут";

export default function FullMockView(props: { id: string | null; newKind: FullKind | null; mode: "light" | "hard"; speaking: boolean }) {
  if (props.newKind) return <Setup kind={props.newKind} mode={props.mode} speaking={props.speaking} />;
  return <Progress id={props.id} />;
}

function StepsList({ f, kind, speaking, onAction }: { f?: FullMock; kind: FullKind; speaking: boolean; onAction?: (i: number) => React.ReactNode }) {
  const steps: FullStep[] = f?.steps ?? (kind === "sat" ? ["rw", "math"] : ["listening", "reading", "writing", ...(speaking ? ["speaking"] : [])]).map((section) => ({ section: section as FullStep["section"], status: "todo" as const }));
  const cur = f ? currentStep(f) : 0;
  return (
    <ol className="space-y-2.5">
      {steps.map((s, i) => (
        <li key={s.section}>
          {kind === "sat" && i === 1 && (
            <p className="mb-2.5 ml-4 flex items-center gap-2 border-l-2 border-dashed border-line-2 py-1.5 pl-5 text-sm font-semibold text-muted"><I.Timer size={16} />{BREAK_NOTE}</p>
          )}
          <div className={`flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border-[1.5px] bg-surface p-4 ${cur === i ? "border-primary" : "border-line"}`}>
            <span className={`flex h-10 w-10 flex-none items-center justify-center rounded-xl text-[15px] font-extrabold ${s.status === "done" ? "bg-green-soft text-green" : s.status === "interrupted" ? "bg-red-soft text-red" : cur === i ? "bg-primary text-white" : "bg-line-3 text-muted"}`}>
              {s.status === "done" ? <I.Check size={18} /> : s.status === "interrupted" ? <I.Close size={18} /> : i + 1}
            </span>
            <div className="min-w-0 flex-1 basis-[55%]">
              <div className="font-extrabold">{STEP_TITLE[s.section]}</div>
              <div className="text-sm text-muted">{s.status === "done" ? stepScore(s) : s.status === "interrupted" ? "прервано — без балла" : MINUTES[s.section]}</div>
            </div>
            {/* На телефоне кнопка — своей строкой во всю ширину, чтобы не сжимать название секции. */}
            {onAction?.(i) && <div className="flex w-full sm:w-auto [&>a]:w-full sm:[&>a]:w-auto">{onAction(i)}</div>}
          </div>
        </li>
      ))}
    </ol>
  );
}

function stepScore(s: FullStep): string {
  if (s.low && s.high) return `≈ ${s.low}–${s.high}, примерная оценка`;
  if (typeof s.band === "number") return `band ≈ ${fmtNum(s.band)}, примерная оценка`;
  return s.section === "writing" ? "сдано, без оценки ИИ" : "сдано";
}

/** Подготовка: что будет, режим и Speaking; лимит Free. */
function Setup({ kind, mode: mode0, speaking: sp0 }: { kind: FullKind; mode: "light" | "hard"; speaking: boolean }) {
  const router = useRouter();
  const store = useStore();
  const { limits, isPro } = usePlan();
  const coins = useCoins();
  const [mode, setMode] = useState<"light" | "hard">(mode0);
  const [speaking, setSpeaking] = useState(sp0);
  const [canHard, setCanHard] = useState(false);
  useEffect(() => setCanHard(hardModeAvailable()), []);
  const hardOk = limits.hardMode || (coins.state?.unlocks.credits.hard_mock ?? 0) > 0;
  const lock = limitLock(kind === "sat" ? "full-sat" : "full-ielts", monthUsage(store?.mocks ?? []), limits);
  const effMode = canHard && hardOk ? mode : "light";
  const start = () => {
    const f = newFullMock({ id: crypto.randomUUID(), kind, mode: effMode, speaking });
    saveFull(f);
    router.replace(`/mocks/full?id=${f.id}`);
  };
  return (
    <div className="space-y-6">
      <PageHeader
        back={BACK}
        eyebrow={<span className="uppercase">Полный мок</span>}
        title={FULL_TITLE[kind]}
        lead={kind === "sat"
          ? "Как на digital SAT: Reading and Writing, перерыв 10 минут, Math. Итог 400–1600 — сумма секций, примерная оценка."
          : "Как на IELTS: Listening, Reading и Writing подряд, по желанию — Speaking в конце. Overall — среднее по секциям с округлением, как на экзамене."}
      />
      <section className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
        <div className="card space-y-4">
          <h2 className="m-0 text-lg font-extrabold">Секции по порядку</h2>
          <StepsList kind={kind} speaking={speaking} />
          <p className="text-sm text-muted">Между секциями можно остановиться: прогресс сохранится, продолжишь с этой страницы. Каждая секция идёт и в историю попыток.</p>
        </div>
        <div className="card space-y-5">
          <div>
            <h2 className="m-0 text-lg font-extrabold">Режим</h2>
            <div className="mt-3 flex rounded-xl bg-line-3 p-1" role="radiogroup" aria-label="Режим полного мока">
              {(["light", "hard"] as const).map((m) => (
                <button key={m} role="radio" aria-checked={effMode === m} disabled={m === "hard" && (!canHard || !hardOk)} onClick={() => setMode(m)}
                  className={`min-h-10 flex-1 rounded-lg px-3.5 py-2 text-sm font-bold transition disabled:opacity-40 ${effMode === m ? (m === "hard" ? "bg-orange-strong text-white" : "bg-primary text-white") : "text-muted"}`}>
                  {m === "light" ? "Лёгкий" : isPro || hardOk ? "Хард" : <span className="inline-flex items-center gap-1"><I.Lock size={13} />Хард · Pro</span>}
                </button>
              ))}
            </div>
            <p className="mt-2 text-sm text-body">
              {effMode === "hard"
                ? "Каждая секция — в полном экране с жёстким таймером. Выход из полного экрана прерывает секцию — и полный мок заканчивается без итога."
                : "С паузой и подсказками, на любом устройстве. Итог тренировочный и в силу профиля не идёт."}
            </p>
            {!canHard && <p className="mt-1 text-xs text-muted">Хард-режим — в браузере на компьютере.</p>}
          </div>
          {kind === "ielts" && (
            <label className="flex cursor-pointer items-start gap-3 rounded-2xl border-[1.5px] border-line p-4">
              <input type="checkbox" className="mt-0.5 h-5 w-5 flex-none accent-[var(--primary)]" checked={speaking} onChange={(e) => setSpeaking(e.target.checked)} />
              <span>
                <b className="block">Со Speaking</b>
                <span className="text-sm text-body">Голосом, около 12 минут, в конце. Без Speaking Overall считается по трём секциям — с пометкой «примерно».</span>
              </span>
            </label>
          )}
          {kind === "ielts" && !limits.writingAi && <p className="rounded-xl bg-line-3 px-4 py-3 text-sm text-body">В Free Writing — тренировка без оценки ИИ: Overall посчитается по остальным секциям.</p>}
          {lock ? (
            <div className="space-y-3">
              <p className="rounded-xl bg-orange-soft px-4 py-3 text-sm font-semibold text-orange-ink-2">{lock}</p>
              <ProLock compact title="полный мок" />
            </div>
          ) : (
            <button className="btn-primary w-full" onClick={start} disabled={!store}>{`Начать: ${STEP_TITLE[kind === "sat" ? "rw" : "listening"]}`}</button>
          )}
          <p className="text-xs leading-relaxed text-muted">Балл — примерная оценка, не официальный результат. {kind === "sat" ? "Порядок секций и перерыв — как на digital SAT (College Board)." : "Порядок секций — как в письменной части IELTS."}</p>
        </div>
      </section>
    </div>
  );
}

/** Ход и итог полного мока. */
function Progress({ id }: { id: string | null }) {
  const store = useStore();
  const [now, setNow] = useState(() => new Date());
  const [activeSection, setActiveSection] = useState<string | null>(null);
  const f = id ? store?.fullMocks?.find((x) => x.id === id) ?? null : null;
  const cur = f ? currentStep(f) : null;
  const left = f ? breakLeft(f, now) : 0;
  useEffect(() => {
    const a = loadActive();
    setActiveSection(a?.full?.id === id ? a.section : null);
  }, [id]);
  useEffect(() => {
    if (!left) return;
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, [left]);

  if (!store) return null;
  if (!f) {
    return (
      <div className="space-y-6">
        <PageHeader back={BACK} title="Полный мок не найден" />
        <EmptyState icon={<I.Timer size={20} />} title="Такого полного мока нет" text="Начни новый полный SAT или IELTS на странице моков." action={<Link href="/mocks#mocks" className="btn-primary px-4 py-2.5 text-sm">К мокам</Link>} />
      </div>
    );
  }
  const sum = fullSummary(f);
  const hard = f.mode === "hard";
  const action = (i: number) => {
    const s = f.steps[i];
    if (s.status === "done" && s.attemptId) {
      return s.section === "speaking"
        ? <Link href="/mocks/speaking#progress" className="btn-secondary px-4 py-2 text-sm">Динамика</Link>
        : <Link href={`/mocks/result/${s.attemptId}`} className="btn-secondary px-4 py-2 text-sm">Разбор <I.ChevronRight size={16} /></Link>;
    }
    if (i !== cur) return null;
    const resume = activeSection === s.section;
    return <Link href={stepHref(f, i)} className="btn-primary px-4 py-2.5 text-sm">{resume ? "Продолжить" : left ? `Начать ${STEP_TITLE[s.section]} сейчас` : `Начать ${STEP_TITLE[s.section]}`}</Link>;
  };
  const tiles = f.steps.filter((s) => s.status === "done").map((s) => ({ label: STEP_TITLE[s.section], value: s.low && s.high ? `${s.low}–${s.high}` : typeof s.band === "number" ? fmtNum(s.band) : "—" }));
  return (
    <div className="space-y-6">
      <PageHeader
        back={BACK}
        eyebrow={<span className="uppercase">{`${hard ? "Хард-режим" : "Лёгкий режим"} · начат ${new Date(f.startedAt).toLocaleDateString("ru-RU", { day: "numeric", month: "long" })}`}</span>}
        title={FULL_TITLE[f.kind]}
        lead={sum.finished
          ? sum.interrupted ? `Секция ${STEP_TITLE[sum.interrupted]} прервана в хард-режиме — итог полного мока не считается. Пройденные секции — в истории попыток.` : "Все секции пройдены. Итог — примерная оценка, не официальный результат."
          : cur != null ? `Секция ${cur + 1} из ${f.steps.length}. Можно остановиться между секциями — прогресс сохранён.` : ""}
        actions={sum.finished ? <Link href={`/mocks/full?new=${f.kind}${f.speaking ? "&speaking=1" : ""}`} className="btn-primary">Новый полный мок</Link> : undefined}
      />

      {sum.sat && (
        <ScoreHero label="Примерный итог SAT, 400–1600" value={`≈ ${sum.sat.low}–${sum.sat.high}`} note="Сумма секций. Примерная оценка, не официальный балл." tiles={[...tiles, { label: "Режим", value: hard ? "хард" : "лёгкий" }]} />
      )}
      {sum.overall && (
        <ScoreHero label={overallLabel(sum.overall)} value={`≈ ${fmtNum(sum.overall.band)}`} note={sum.overall.full ? "Среднее четырёх секций с округлением, как на экзамене (.25 — вверх до .5, .75 — до целого)." : f.speaking ? "Не у всех секций есть балл — Overall по остальным, это примерно." : "Без Speaking: среднее по секциям с округлением, как на экзамене. Настоящий Overall — по четырём секциям."} tiles={tiles.slice(0, 3)}>
          {tiles.length > 3 && <p className="mt-3 text-sm font-semibold text-navy-text">{tiles.slice(3).map((t) => `${t.label}: ${t.value}`).join(" · ")}</p>}
        </ScoreHero>
      )}

      {left > 0 && cur != null && (
        <section className="card flex flex-wrap items-center gap-5 border-[1.5px] border-primary-soft-2">
          <span className="flex h-14 w-14 flex-none items-center justify-center rounded-2xl bg-primary-soft text-primary"><I.Timer size={26} /></span>
          <div className="min-w-0 flex-1">
            <h2 className="m-0 text-xl font-extrabold">{`Перерыв: ${fmtTime(left)}`}</h2>
            <p className="mt-1 text-sm text-body">Как на digital SAT — 10 минут между Reading and Writing и Math. Встань, попей воды. Начать Math можно и раньше.</p>
          </div>
        </section>
      )}

      <section className="card space-y-4">
        <h2 className="m-0 text-xl font-extrabold">Секции</h2>
        <StepsList f={f} kind={f.kind} speaking={f.speaking} onAction={action} />
        {hard && cur != null && <p className="text-sm text-muted">Хард-режим: каждая секция начинается в полном экране. Выход из него прерывает секцию и заканчивает полный мок без итога.</p>}
      </section>
    </div>
  );
}
