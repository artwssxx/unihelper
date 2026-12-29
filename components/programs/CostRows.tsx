import { missingCost, programCost, usdText, type CostPart } from "@/lib/costs";
import { visaCosts } from "@/lib/visaCosts";
import type { CostOrigin, Program } from "@/lib/types";

// Стоимость программы по частям: плата за обучение и расходы на жизнь в стране — отдельными строками,
// у каждой цифры — откуда она. Неизвестное — «нет данных», без подставленных сумм (см. lib/costs.ts).

/** Короткая пометка источника в карточке списка (каталог эксперта — без пометки). */
const TAG: Partial<Record<CostOrigin, string>> = { official: "официально", ai: "оценка ИИ", user: "твои данные" };

const perYear = (part: Pick<CostPart, "usd" | "low">) => {
  const v = usdText(part);
  return v ? `${v}/год` : null;
};

/** Ячейки для карточки списка (внутри <dl>): обучение, проживание и итог, если обе части известны. */
export function CostSummary({ program }: { program: Program }) {
  const c = programCost(program);
  const cell = (label: string, part: CostPart) => (
    <div>
      <dt className="inline text-muted">{label}: </dt>
      <dd className="inline font-semibold">
        {perYear(part) ?? <span className="font-normal text-muted">нет данных</span>}
        {part.usd != null && TAG[part.origin] && <span className="ml-1.5 text-xs font-normal text-muted">{TAG[part.origin]}</span>}
      </dd>
    </div>
  );
  return (
    <>
      {cell("Обучение", c.tuition)}
      {cell("Проживание", c.living)}
      {c.total != null && (
        <div>
          <dt className="inline text-muted">Всего без гранта: </dt>
          <dd className="inline font-semibold">{perYear({ usd: c.total, low: c.lowTotal })}</dd>
        </div>
      )}
    </>
  );
}

/** Строки «Подробнее»: каждая цифра с источником, итог или что именно неизвестно. */
export function CostDetails({ program }: { program: Program }) {
  const c = programCost(program);
  const row = (k: string, v: React.ReactNode, src?: string | null) => (
    <div className="flex justify-between gap-4 border-t border-line-3 py-2 text-sm">
      <span className="text-muted">{k}</span>
      <span className="text-right font-semibold">
        {v}
        {src && <span className="mt-0.5 block text-xs font-normal text-muted">{src}</span>}
      </span>
    </div>
  );
  const missing = missingCost(c);
  return (
    <>
      {row("Обучение", perYear(c.tuition) ?? "нет данных — сверь на сайте вуза", c.tuition.usd != null ? c.tuition.source : null)}
      {row("Проживание в стране", perYear(c.living) ?? "нет данных — сверь на сайте вуза", c.living.usd != null ? c.living.source : null)}
      {row("Всего без гранта", c.total != null ? perYear({ usd: c.total, low: c.lowTotal }) : `не посчитать: нет данных — ${missing.join(" и ")}`)}
      {!program.isLocal &&
        visaCosts(String(program.country)).map((v) => (
          <div key={v.label} className="flex justify-between gap-4 border-t border-line-3 py-2 text-sm">
            <span className="text-muted">{v.kind === "fee" ? `${v.label} (сверх стоимости)` : v.label}</span>
            <span className="text-right font-semibold">
              {v.amount}
              <a href={v.source} target="_blank" rel="noreferrer" className="mt-0.5 block text-xs font-normal text-primary hover:underline" translate="no">
                {new URL(v.source).hostname.replace(/^www\./, "")}
              </a>
            </span>
          </div>
        ))}
    </>
  );
}
