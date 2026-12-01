import * as I from "@/components/icons";
import { FIT_LABEL_NAMES, FUNDING_LABEL_NAMES } from "@/lib/scoring/fit";
import type { FitResult } from "@/lib/types";

/** Две метки рядом: «Поступление: …», «Финансирование: …» + «Запасной вариант». */
// Цвет метки по смыслу: высокое — зелёный, реалистично — основной, амбициозно — оранжевый, не соответствует — красный.
const ADM_TONE: Record<FitResult["admission"]["label"], string> = {
  high: "bg-green-soft text-green", realistic: "bg-primary-soft text-primary-ink", ambitious: "bg-orange-soft text-orange-ink-2", not_eligible: "bg-red-soft text-red",
};
const FUND_TONE: Partial<Record<FitResult["funding"]["label"], string>> = {
  high: "bg-green-soft text-green", self_funded: "bg-green-soft text-green", none: "bg-line-3 text-muted",
};

/** children — дополнительные плашки в том же ряду (например, «мало данных»). */
export default function FitPills({ fit, children }: { fit: FitResult; children?: React.ReactNode }) {
  const adm = FIT_LABEL_NAMES[fit.admission.label].toLowerCase();
  const fund = FUNDING_LABEL_NAMES[fit.funding.label].toLowerCase();
  return (
    <div className="flex flex-wrap gap-2">
      <span className={`pill ${ADM_TONE[fit.admission.label]}`}>
        Поступление: {adm}
      </span>
      <span className={`pill ${FUND_TONE[fit.funding.label] ?? "bg-orange-soft text-orange-ink-2"}`}>Финансирование: {fund}</span>
      {/* Обводка вместо тёмной заливки: заметно и в светлой, и в тёмной теме. */}
      {fit.isBackup && <span className="pill gap-1 border border-line-2 bg-surface-solid text-ink"><I.Shield size={12} />Запасной вариант</span>}
      {children}
    </div>
  );
}
