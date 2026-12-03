"use client";

import { Check, Mic, Spark, Warn } from "@/components/icons";
import ScoreHero, { ScoreBar } from "@/components/ScoreHero";
import { fmtNum, fmtOf } from "@/lib/format";
import { SOUND_LABEL, soundSummary } from "@/lib/pronunciation";
import type { PronDetail, SpeakingResult } from "@/lib/speaking";

const fmt = (b: number) => fmtNum(b);
const dec = (x: number) => fmtNum(x, 2);

/**
 * Результат IELTS Speaking: band диапазоном («примерная оценка»), 4 критерия с цитатами, метрики и советы.
 * compare — сравнение с историей до этой попытки (compareSpeaking из lib/speakingHistory.ts).
 */
export default function SpeakingResultView({ r, compare }: { r: SpeakingResult; compare?: { prev: number | null; best: number | null; record: boolean } | null }) {
  const m = r.metrics;
  return (
    <div className="space-y-5">
      <ScoreHero
        label="Примерный band"
        value={`≈ ${fmt(r.overall)}`}
        note={r.source === "ai" ? "Примерная оценка, не официальный балл. Критерии оценил ИИ-экзаменатор, итог посчитан по правилу IELTS." : "Примерная оценка, не официальный балл. Оценка по правилам — по темпу, словарю и сложности фраз; без ИИ она грубее."}
        tiles={[
          { label: "Диапазон", value: `${fmt(r.low)}–${fmt(r.high)}` },
          { label: "Слов в ответах", value: String(m.words) },
          { label: "Оценка", value: r.source === "ai" ? "ИИ" : "по правилам" },
        ]}
      >
        {compare && compare.prev != null && (
          <p className="mt-4 border-t border-navy-line pt-3 text-sm font-semibold text-navy-text">
            {compare.record ? <span>{`Новый личный рекорд: прежний лучший ≈ ${fmt(compare.best!)}.`}</span> : <span>{`Прошлая попытка ≈ ${fmt(compare.prev)}, лучший результат ≈ ${fmt(compare.best ?? compare.prev)}.`}</span>}
          </p>
        )}
      </ScoreHero>

      <section className="grid gap-3 md:grid-cols-2">
        {r.criteria.map((c) => (
          <div key={c.key} className="card space-y-2">
            <h3 className="sr-only">{c.name}</h3>
            <ScoreBar label={c.name} value={c.band === null ? "—" : fmt(c.band)} share={c.band === null ? null : c.band / 9} />
            {c.comment && <p className="text-sm text-body" translate="no">{c.comment}</p>}
            {c.quotes.length > 0 && (
              <ul className="space-y-1">
                {c.quotes.map((q) => <li key={q} className="rounded-lg bg-line-3 px-3 py-1.5 text-sm italic" translate="no">«{q}»</li>)}
              </ul>
            )}
          </div>
        ))}
      </section>

      {r.pronunciation && <PronunciationBlock p={r.pronunciation} />}

      <section className="card">
        <h3 className="m-0 text-lg font-extrabold">Что посчитал код</h3>
        <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Metric label="Темп" value={m.wpm === null ? "—" : `${m.wpm} сл/мин`} hint="Естественная речь — 110–160" />
          <Metric label="Слова-паразиты" value={`${dec(m.fillersPer100)} на 100 слов`} hint="um, uh, you know…" />
          <Metric label="Разнообразие слов" value={`${Math.round(m.variety * 100)} из 100`} hint="Разных слов в отрезке из 50" />
          <Metric label="Сложные предложения" value={`${dec(m.complexPer100)} на 100 слов`} hint="because, although, which…" />
          <Metric label="Всего слов" value={String(m.words)} />
          <Metric label="Part 2" value={`${m.part2Words} слов${m.part2Sec ? `, ${m.part2Sec} с` : ""}`} hint="Цель — 1,5–2 минуты" />
          <Metric label="Связки" value={`${dec(m.linkersPer100)} на 100 слов`} hint="for example, however…" />
          <Metric label="Короткие ответы" value={String(m.shortAnswers)} hint="Part 1 < 12 слов, Part 3 < 25" />
        </dl>
      </section>

      {(r.strengths.length > 0 || r.tips.length > 0) && (
        <section className="grid gap-3 md:grid-cols-2">
          {r.strengths.length > 0 && (
            <div className="card">
              <h3 className="m-0 flex items-center gap-2 text-lg font-extrabold"><Check size={18} className="text-green" /> Что получилось</h3>
              <ul className="mt-2 space-y-1.5 text-sm text-body" translate="no">{r.strengths.map((s) => <li key={s}>{s}</li>)}</ul>
            </div>
          )}
          {r.tips.length > 0 && (
            <div className="card">
              <h3 className="m-0 flex items-center gap-2 text-lg font-extrabold"><Spark size={18} className="text-primary" /> Что делать дальше</h3>
              <ul className="mt-2 space-y-1.5 text-sm text-body" translate="no">{r.tips.map((s) => <li key={s}>{s}</li>)}</ul>
            </div>
          )}
        </section>
      )}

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

const FEATURES: [keyof NonNullable<NonNullable<PronDetail["audio"]>["features"]>, string][] = [
  ["sounds", "Отдельные звуки"], ["stress", "Ударение"], ["intonation", "Интонация и ритм"], ["connected", "Слитность речи"],
];

/** Произношение подробно: что услышал ИИ в записи Part 2 и какие слова при чтении вслух распознались неверно. */
function PronunciationBlock({ p }: { p: PronDetail }) {
  const groups = p.read ? soundSummary(p.read.mismatches) : [];
  return (
    <section className="card space-y-4">
      <h3 className="m-0 flex items-center gap-2 text-lg font-extrabold"><Mic size={18} className="text-primary" /> Произношение подробно</h3>
      {p.audio?.features && (
        <div className="grid gap-3 sm:grid-cols-2">
          {FEATURES.map(([k, label]) => (
            <div key={k}>
              <ScoreBar label={label} value={fmt(p.audio!.features![k])} share={p.audio!.features![k] / 9} />
            </div>
          ))}
        </div>
      )}
      {p.audio?.issues.length ? (
        <div>
          <div className="text-sm font-bold">Что было трудно понять в записи</div>
          <ul className="mt-2 space-y-1.5 text-sm">
            {p.audio.issues.map((x) => <li key={x.word} className="rounded-lg bg-line-3 px-3 py-1.5"><b translate="no">{x.word}</b> — <span translate="no">{x.note}</span></li>)}
          </ul>
        </div>
      ) : null}
      {p.read && (
        <div>
          <ScoreBar label="Чтение вслух" value={`понято ${fmtOf(p.read.correct, p.read.total)} слов`} share={p.read.correct / Math.max(1, p.read.total)} />
          {groups.length ? (
            <ul className="mt-3 space-y-2 text-sm">
              {groups.map((g) => (
                <li key={g.sound}>
                  <b>{SOUND_LABEL[g.sound]}:</b>{" "}
                  <span translate="no">{p.read!.mismatches.filter((m) => m.sound === g.sound).slice(0, 5).map((m) => `${m.heard ? `${m.expected} (прозвучало как ${m.heard})` : m.note ? m.expected : `${m.expected} (пропущено)`}${m.note ? ` (${m.note})` : ""}`).join(", ")}</span>
                </li>
              ))}
            </ul>
          ) : <p className="mt-2 text-sm text-green">Все слова распознаны верно.</p>}
          <p className="mt-2 text-xs text-muted">Ошибки нашли распознавание речи и ИИ, который слушал чтение с текстом перед глазами.</p>
        </div>
      )}
      {p.audio?.tips.length ? <ul className="list-disc space-y-1 pl-5 text-sm text-body" translate="no">{p.audio.tips.map((t) => <li key={t}>{t}</li>)}</ul> : null}
    </section>
  );
}
