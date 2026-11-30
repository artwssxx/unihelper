"use client";

import { Check, Mic, Spark, Warn } from "@/components/icons";
import { SOUND_LABEL, soundSummary } from "@/lib/pronunciation";
import type { PronDetail, SpeakingResult } from "@/lib/speaking";

const fmt = (b: number) => (Number.isInteger(b) ? String(b) : b.toFixed(1)).replace(".", ",");
const dec = (x: number) => String(x).replace(".", ",");

/** Результат IELTS Speaking: band диапазоном («примерная оценка»), 4 критерия с цитатами, метрики и советы. */
export default function SpeakingResultView({ r }: { r: SpeakingResult }) {
  const m = r.metrics;
  return (
    <div className="space-y-5">
      <section className="card flex flex-wrap items-center gap-5">
        <div className="flex h-28 w-28 flex-none flex-col items-center justify-center rounded-[26px] bg-inv text-white">
          <span className="text-xs font-bold text-navy-text">BAND</span>
          <span className="text-4xl font-extrabold tabular-nums">{fmt(r.overall)}</span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="lbl">ПРИМЕРНАЯ ОЦЕНКА</div>
          <p className="mt-1 text-2xl font-extrabold">Диапазон {fmt(r.low)}–{fmt(r.high)}</p>
          <p className="mt-1 text-sm text-body">
            {r.source === "ai" ? "Критерии оценил ИИ-экзаменатор, итог посчитан по правилу IELTS." : "Оценка по правилам — по темпу, словарю и сложности фраз; без ИИ она грубее."} Это не официальный балл.
          </p>
        </div>
      </section>

      <section className="grid gap-3 md:grid-cols-2">
        {r.criteria.map((c) => (
          <div key={c.key} className="card space-y-2">
            <div className="flex items-start justify-between gap-3">
              <h3 className="m-0 text-base font-extrabold">{c.name}</h3>
              <span className="pill flex-none bg-primary-soft text-[15px] tabular-nums text-primary-ink">{c.band === null ? "—" : fmt(c.band)}</span>
            </div>
            {c.band !== null && <div className="h-[6px] rounded-full bg-line-2" aria-hidden><div className="h-[6px] rounded-full bg-primary" style={{ width: `${(c.band / 9) * 100}%` }} /></div>}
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
              <div className="flex justify-between text-sm"><span>{label}</span><b className="tabular-nums">{fmt(p.audio!.features![k])}</b></div>
              <div className="mt-1 h-[6px] rounded-full bg-line-2" aria-hidden><div className="h-[6px] rounded-full bg-primary" style={{ width: `${(p.audio!.features![k] / 9) * 100}%` }} /></div>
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
          <div className="text-sm font-bold">Чтение вслух: понято {p.read.correct} из {p.read.total} слов</div>
          <div className="mt-1 h-[6px] rounded-full bg-line-2" aria-hidden><div className={`h-[6px] rounded-full ${p.read.wer <= 0.1 ? "bg-green" : p.read.wer <= 0.25 ? "bg-primary" : "bg-orange"}`} style={{ width: `${(p.read.correct / Math.max(1, p.read.total)) * 100}%` }} /></div>
          {groups.length ? (
            <ul className="mt-3 space-y-2 text-sm">
              {groups.map((g) => (
                <li key={g.sound}>
                  <b>{SOUND_LABEL[g.sound]}:</b>{" "}
                  <span translate="no">{p.read!.mismatches.filter((m) => m.sound === g.sound).slice(0, 5).map((m) => `${m.heard ? `${m.expected} → ${m.heard}` : m.note ? m.expected : `${m.expected} (пропущено)`}${m.note ? ` (${m.note})` : ""}`).join(", ")}</span>
                </li>
              ))}
            </ul>
          ) : <p className="mt-2 text-sm text-green">Все слова распознаны верно.</p>}
          <p className="mt-2 text-xs text-muted">«→» — как слово прозвучало. Ошибки нашли распознавание речи и ИИ, который слушал чтение с текстом перед глазами.</p>
        </div>
      )}
      {p.audio?.tips.length ? <ul className="list-disc space-y-1 pl-5 text-sm text-body" translate="no">{p.audio.tips.map((t) => <li key={t}>{t}</li>)}</ul> : null}
    </section>
  );
}
