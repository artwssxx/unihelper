"use client";

import FitPills from "@/components/FitPills";
import { countryName } from "@/lib/countries";
import { programCost, usdText, type CostPart } from "@/lib/costs";
import { CHECK_DEADLINES, freshDeadline } from "@/lib/deadlines";
import { programLangsLabel } from "@/lib/languages";
import { FUNDING_LABEL_NAMES } from "@/lib/scoring/fit";
import type { FitResult, Program } from "@/lib/types";

type Row = { program: Program; fit: FitResult };

// Обучение и проживание — отдельно, неизвестное — «нет данных» (lib/costs.ts).
const money = (x: Pick<CostPart, "usd" | "low">) => (x.usd == null ? "нет данных" : x.usd > 0 ? usdText(x) : "бесплатно");
const FUND_TYPE: Record<Program["funding"]["type"], string> = { none: "нет", partial: "частичное", full: "полное" };
const BASIS: Record<Program["funding"]["basis"], string> = { need: "по нужде (need-based)", merit: "за достижения (merit)", government: "государственный грант", none: "" };

const ROWS: [string, (i: Row) => React.ReactNode][] = [
  ["Страна", ({ program: p }) => `${countryName(p.country)}${p.city ? `, ${p.city}` : ""}`],
  ["Оценка правил", ({ fit }) => <FitPills fit={fit} />],
  ["Обучение в год", ({ program: p }) => money(programCost(p).tuition)],
  ["Проживание в год", ({ program: p }) => money(programCost(p).living)],
  ["Всего в год без гранта", ({ program: p }) => {
    const c = programCost(p);
    return <b>{c.total == null ? "не посчитать" : money({ usd: c.total, low: c.lowTotal })}</b>;
  }],
  ["Финансирование", ({ program: p }) => [FUND_TYPE[p.funding.type], BASIS[p.funding.basis]].filter(Boolean).join(", ")],
  ["Метка финансирования", ({ fit }) => FUNDING_LABEL_NAMES[fit.funding.label]],
  // Язык и порог: английский — через IELTS, другие языки — уровень CEFR (без английского трека IELTS не нужен).
  ["Язык обучения", ({ program: p }) => programLangsLabel(p)],
  ["SAT", ({ program: p }) => (p.requirements.satRequired ? "обязателен" : "не обязателен")],
  ["Доля принятых", ({ program: p }) => (p.acceptanceRate != null ? `${Math.round(p.acceptanceRate * 100)} из 100` : "нет данных")],
  ["Сроки", ({ program: p }) => freshDeadline(p.deadlineNote) ?? CHECK_DEADLINES],
];

/** Сравнение 2–3 программ из «Моего списка»: деньги, метки правил, требования и сроки рядом. */
export default function CompareTable({ items }: { items: Row[] }) {
  return (
    <div>
      <div className="overflow-x-auto rounded-2xl border border-line">
        <table className="w-full min-w-[560px] border-collapse text-left text-sm">
          <thead>
            <tr className="bg-line-3">
              <th className="sticky left-0 z-10 w-[140px] bg-line-3 px-4 py-3 text-xs font-bold uppercase tracking-wide text-muted">Программа</th>
              {items.map((i) => (
                <th key={i.program.id} className="min-w-[170px] px-4 py-3 align-top">
                  <div className="font-extrabold" translate="no">{i.program.university}</div>
                  <div className="mt-0.5 text-xs font-semibold text-muted" translate="no">{i.program.name}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map(([label, cell]) => (
              <tr key={label} className="border-t border-line-3">
                <th scope="row" className="sticky left-0 z-10 bg-surface-solid px-4 py-3 text-xs font-bold text-muted">{label}</th>
                {items.map((i) => <td key={i.program.id} className="px-4 py-3 align-top">{cell(i)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-muted">Суммы — ориентир: каталог, официальные данные страны или оценка ИИ (откуда цифра — в «Подробнее» программы). Точные цифры и сроки сверяй на официальных сайтах программ.</p>
    </div>
  );
}
