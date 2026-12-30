"use client";

import type { ReactNode } from "react";
import * as I from "@/components/icons";
import EmptyState from "@/components/ui/EmptyState";
import type { MockHistoryItem } from "@/lib/clientStore";
import { fmtNum } from "@/lib/format";
import type { ScoreRecord } from "@/lib/scores";
import { cleanSpeaking, type SpeakingAttempt } from "@/lib/speakingHistory";

// Динамика IELTS: официальные результаты (Overall) и моки UniHelper (Listening, Reading, Writing, Speaking) на одной шкале 4–9.

type Kind = "official" | "self" | "listening" | "reading" | "writing" | "speaking";
type Pt = { t: number; v: number; kind: Kind };
// Цвета — токены (работают в обеих темах); в SVG задаём через style, атрибуты var() не понимают.
const SERIES = [
  { id: "official", name: "Официальный / со слов (Overall)", color: "var(--acc)" },
  { id: "listening", name: "Мок Listening", color: "var(--viz-3)" },
  { id: "reading", name: "Мок Reading", color: "var(--pri)" },
  { id: "writing", name: "Мок Writing", color: "var(--pri2)" },
  { id: "speaking", name: "Мок Speaking", color: "var(--green)" },
] as const;
const KIND_NAME: Record<Kind, string> = { official: "официальный", self: "со слов", listening: "мок Listening", reading: "мок Reading", writing: "мок Writing", speaking: "мок Speaking" };
// Подпись под баллом — целыми фразами, чтобы словарь находил перевод.
const LAST_NOTE: Record<Kind, string> = {
  official: "Последний результат — официальный.",
  self: "Последний результат — со слов, без отчёта.",
  listening: "Последний результат — мок Listening: примерная оценка, не официальный балл.",
  reading: "Последний результат — мок Reading: примерная оценка, не официальный балл.",
  writing: "Последний результат — мок Writing: примерная оценка, не официальный балл.",
  speaking: "Последний результат — мок Speaking: примерная оценка, не официальный балл.",
};

/** Ряды графика. speaking — история store.speaking (итоговый band попытки). */
export function ieltsSeries(mocks: MockHistoryItem[], scores: ScoreRecord[], speaking: unknown = []) {
  const mock = (section: "listening" | "reading" | "writing"): Pt[] =>
    mocks
      .filter((m) => m.exam === "ielts" && m.section === section && m.status === "completed" && typeof m.band === "number")
      .map((m) => ({ t: new Date(m.finishedAt).getTime(), v: m.band as number, kind: section }));
  const official: Pt[] = scores
    .filter((s) => s.exam === "ielts" && typeof s.ielts?.overall === "number")
    .map((s) => ({ t: new Date(s.date).getTime(), v: s.ielts!.overall as number, kind: s.kind === "official" ? "official" : "self" }));
  const sp: Pt[] = cleanSpeaking(speaking).map((a) => ({ t: new Date(a.finishedAt).getTime(), v: a.overall, kind: "speaking" }));
  const sort = (a: Pt[]) => a.sort((x, y) => x.t - y.t).slice(-8);
  return { official: sort(official), listening: sort(mock("listening")), reading: sort(mock("reading")), writing: sort(mock("writing")), speaking: sort(sp) };
}

export default function IeltsTrend({ mocks, scores, speaking, emptyAction }: { mocks: MockHistoryItem[]; scores: ScoreRecord[]; speaking?: SpeakingAttempt[]; emptyAction?: ReactNode }) {
  const s = ieltsSeries(mocks, scores, speaking);
  const all = [...s.official, ...s.listening, ...s.reading, ...s.writing, ...s.speaking];
  if (!all.length) {
    return (
      <EmptyState
        className="mt-4"
        icon={<I.Chart size={20} />}
        title="Пока нет результатов IELTS"
        text="Пройди мок IELTS Listening, Reading, Writing или Speaking или добавь свой результат — здесь появится динамика band."
        action={emptyAction}
      />
    );
  }
  const last = [...s.official].pop() ?? [...s.listening, ...s.reading, ...s.writing, ...s.speaking].sort((a, b) => a.t - b.t).pop()!;
  const t0 = Math.min(...all.map((p) => p.t)), t1 = Math.max(...all.map((p) => p.t));
  const W = 520, H = 170, L = 30, R = 10, T = 10, B = 22;
  const lo = Math.min(4, Math.floor(Math.min(...all.map((p) => p.v)))), hi = 9;
  const x = (t: number) => (t1 === t0 ? (L + W - R) / 2 : L + ((t - t0) / (t1 - t0)) * (W - L - R));
  const y = (v: number) => T + ((hi - v) / (hi - lo)) * (H - T - B);
  const ticks = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  return (
    <div>
      <div className="mt-3 text-[40px] font-extrabold tracking-tight tabular-nums">≈ {fmtNum(last.v)}</div>
      <p className="text-xs text-muted">{LAST_NOTE[last.kind]}</p>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 w-full" role="img" aria-label={`Динамика IELTS: ${all.map((p) => `${KIND_NAME[p.kind]} ${fmtNum(p.v)}`).join(", ")}`}>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} style={{ stroke: "var(--line)" }} />
            <text x={L - 8} y={y(v) + 4} fontSize="11" textAnchor="end" style={{ fill: "var(--muted)" }}>{v}</text>
          </g>
        ))}
        {SERIES.map((ser) => {
          const pts = s[ser.id];
          if (!pts.length) return null;
          return (
            <g key={ser.id}>
              {pts.length > 1 && <polyline fill="none" style={{ stroke: ser.color }} strokeWidth="2.5" strokeLinejoin="round" points={pts.map((p) => `${x(p.t)},${y(p.v)}`).join(" ")} />}
              {pts.map((p, i) => (
                <circle key={i} cx={x(p.t)} cy={y(p.v)} r={ser.id === "official" ? 5 : 4} style={{ fill: ser.color }}>
                  <title>{`${KIND_NAME[p.kind]}: ${fmtNum(p.v)} — ${new Date(p.t).toLocaleDateString("ru-RU")}`}</title>
                </circle>
              ))}
            </g>
          );
        })}
      </svg>
      <div className="mt-2 flex flex-wrap gap-3 text-xs text-muted">
        {SERIES.filter((ser) => s[ser.id].length).map((ser) => (
          <span key={ser.id} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: ser.color }} />{ser.name}</span>
        ))}
      </div>
    </div>
  );
}
