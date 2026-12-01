"use client";

import FitPills from "@/components/FitPills";
import { countryName } from "@/lib/countries";
import { FUNDING_LABEL_NAMES, totalCost } from "@/lib/scoring/fit";
import type { FitResult, Program } from "@/lib/types";

type Row = { program: Program; fit: FitResult };

const money = (x: number) => (x > 0 ? `$${x.toLocaleString("ru-RU")}` : "бесплатно");
const FUND_TYPE: Record<Program["funding"]["type"], string> = { none: "нет", partial: "частичное", full: "полное" };
const BASIS: Record<Program["funding"]["basis"], string> = { need: "по нужде (need-based)", merit: "за достижения (merit)", government: "государственный грант", none: "" };

const ROWS: [string, (i: Row) => React.ReactNode][] = [
  ["Страна", ({ program: p }) => `${countryName(p.country)}${p.city ? `, ${p.city}` : ""}`],
  ["Оценка правил", ({ fit }) => <FitPills fit={fit} />],
  ["Обучение в год", ({ program: p }) => money(p.tuitionUsd)],
  ["Проживание в год", ({ program: p }) => money(p.livingUsd)],
  ["Всего в год без гранта", ({ program: p }) => <b>{money(totalCost(p))}</b>],
  ["Финансирование", ({ program: p }) => [FUND_TYPE[p.funding.type], BASIS[p.funding.basis]].filter(Boolean).join(", ")],
  ["Метка финансирования", ({ fit }) => FUNDING_LABEL_NAMES[fit.funding.label]],
  ["Мин. IELTS", ({ program: p }) => (p.requirements.minIelts != null ? String(p.requirements.minIelts).replace(".", ",") : "—")],
  ["SAT", ({ program: p }) => (p.requirements.satRequired ? "обязателен" : "не обязателен")],
  ["Доля принятых", ({ program: p }) => (p.acceptanceRate != null ? `${Math.round(p.acceptanceRate * 100)} из 100` : "нет данных")],
  ["Сроки", ({ program: p }) => p.deadlineNote || "уточни на сайте"],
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
      <p className="mt-2 text-xs text-muted">Суммы — ориентир по каталогу; точные цифры и сроки сверяй на официальных сайтах программ.</p>
    </div>
  );
}
