"use client";

import { useState } from "react";
import * as I from "@/components/icons";
import type { ActiveAttempt } from "@/lib/mocks/client";
import { wordCount as words } from "@/lib/mocks/runnerUi";

export default function WritingView(props: { a: ActiveAttempt; setEssay: (t: "task1" | "task2", v: string) => void; hard: boolean; only?: "task1" | "task2" }) {
  const w = props.a.att.writing!;
  const [tab, setTab] = useState<"task1" | "task2">(props.only ?? "task1");
  const task = w[tab];
  const text = props.a.essays?.[tab] ?? "";
  const n = words(text);
  const pct = Math.min(100, Math.round((n / task.minWords) * 100));

  return (
    <main className="mx-auto max-w-[1340px] px-4 pb-12 pt-5 sm:px-6">
      <div className="mb-4 flex flex-wrap gap-2" role="tablist">
        {(props.only ? [props.only] : (["task1", "task2"] as const)).map((k) => {
          const c = words(props.a.essays?.[k] ?? "");
          const ok = c >= w[k].minWords;
          return (
            <button
              key={k}
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
              className={`flex min-h-10 items-center gap-2 rounded-xl px-4 text-sm font-bold ${tab === k ? "bg-primary text-white" : "border border-line bg-surface hover:border-primary-mid"}`}
            >
              {ok && <I.Check size={15} className={tab === k ? "text-white" : "text-green"} />}
              {w[k].title}
              <span className={`tabular-nums ${tab === k ? "text-white/80" : "text-muted"}`}>{`${c} слов`}</span>
            </button>
          );
        })}
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <article className="rounded-3xl border border-line bg-surface p-6">
          <div className="flex flex-wrap gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-line-3 px-2.5 py-1 text-[13px] font-bold text-body"><I.Timer size={14} />{`около ${task.minutes} мин`}</span>
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-line-3 px-2.5 py-1 text-[13px] font-bold text-body"><I.Pen size={14} />{`от ${task.minWords} слов`}</span>
            {!props.only && <span className="inline-flex items-center rounded-lg bg-primary-soft px-2.5 py-1 text-[13px] font-bold text-primary-ink">{tab === "task1" ? "Task 2 весит вдвое больше — оставь на него 40 минут" : "Главное задание: в оценке весит вдвое больше Task 1"}</span>}
          </div>
          <p className="mt-4 whitespace-pre-line text-[16px] leading-[1.7]">{task.prompt}</p>
          {tab === "task1" && <BarChart chart={w.task1.chart} />}
        </article>
        <div className="flex flex-col">
          <label htmlFor={`essay-${tab}`} className="sr-only">{`Твой ответ: ${task.title}`}</label>
          <textarea
            id={`essay-${tab}`}
            className="input min-h-[440px] flex-1 resize-y text-[16px] leading-[1.75]"
            spellCheck={false}
            placeholder="Пиши здесь…"
            value={text}
            onPaste={(e) => props.hard && e.preventDefault()}
            onChange={(e) => props.setEssay(tab, e.target.value)}
          />
          <div className="mt-3">
            <div className="h-1.5 overflow-hidden rounded-full bg-line-3" aria-hidden="true">
              <div className={`h-full rounded-full transition-[width] duration-300 ${n >= task.minWords ? "bg-green" : "bg-primary"}`} style={{ width: `${pct}%` }} />
            </div>
            <div className="mt-2 flex flex-wrap justify-between gap-2 text-sm">
              <span className={n >= task.minWords ? "font-bold text-green" : "text-muted"}>
                {n >= task.minWords ? `${n} слов — минимум есть` : `${n} из ${task.minWords} слов`}
              </span>
              <span className="text-muted">{props.hard ? "Вставка текста отключена · черновик хранится на этом устройстве" : "Черновик хранится на этом устройстве"}</span>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}

function BarChart({ chart }: { chart: { unit: string; series: string[]; categories: { label: string; values: number[] }[] } }) {
  // Шкала подбирается под данные: «красивый» шаг 1/2/5 × 10ⁿ, 4–7 делений.
  const top = Math.max(...chart.categories.flatMap((c) => c.values), 1);
  const raw = top / 5;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * pow).find((x) => x >= raw) ?? raw;
  const max = Math.ceil(top / step) * step;
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => Math.round(i * step * 100) / 100);
  // Цвета серий — токены (в SVG — через style: атрибуты var() не понимают).
  const colors = ["var(--primary-mid)", "var(--pri)"];
  const W = 520, H = 260, pad = 44, bw = 26;
  const groupW = (W - pad * 2) / chart.categories.length;
  const label = `Столбчатая диаграмма (${chart.unit}): ${chart.categories.map((c) => `${c.label} — ${c.values.join(" и ")}`).join("; ")}; годы ${chart.series.join(" и ")}`;
  return (
    <figure className="mt-5">
      <svg viewBox={`0 0 ${W} ${H + 40}`} className="w-full" role="img" aria-label={label}>
        {ticks.map((t) => {
          const y = H - (t / max) * (H - 20);
          return (
            <g key={t}>
              <line x1={pad} x2={W - 8} y1={y} y2={y} style={{ stroke: "var(--line)" }} />
              <text x={pad - 6} y={y + 4} fontSize="11" textAnchor="end" style={{ fill: "var(--muted)" }}>{t}</text>
            </g>
          );
        })}
        {chart.categories.map((c, ci) => {
          const x0 = pad + ci * groupW + groupW / 2 - bw;
          return (
            <g key={c.label}>
              {c.values.map((v, si) => {
                const h = (v / max) * (H - 20);
                return (
                  <g key={si}>
                    <rect x={x0 + si * bw} y={H - h} width={bw - 4} height={h} rx="4" style={{ fill: colors[si] }} />
                    <text x={x0 + si * bw + (bw - 4) / 2} y={H - h - 5} fontSize="11" textAnchor="middle" fontWeight="700" style={{ fill: "var(--text)" }}>{v}</text>
                  </g>
                );
              })}
              <text x={x0 + bw} y={H + 18} fontSize="12" textAnchor="middle" fontWeight="600" style={{ fill: "var(--text)" }}>{c.label}</text>
            </g>
          );
        })}
        <text x={8} y={14} fontSize="11" style={{ fill: "var(--muted)" }}>{chart.unit}</text>
      </svg>
      <figcaption className="mt-2 flex gap-4 text-sm text-muted">
        {chart.series.map((s, i) => (
          <span key={s} className="flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded-sm" style={{ background: colors[i] }} />
            {s}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}
