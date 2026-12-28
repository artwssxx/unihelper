import { evaluateProgram } from "@/lib/scoring/fit";
import { filterPrograms } from "@/lib/scoring/match";
import type { FitLabel, FitResult, FundingLabel, Profile, Program } from "@/lib/types";
import type { Theme } from "~/theme/tokens";

// Метки ставит код сайта (lib/scoring) — здесь только подписи и цвета. Поступление и финансирование не смешиваем.
export const ADMISSION: Record<FitLabel, string> = { high: "высокое соответствие", realistic: "реалистично", ambitious: "амбициозно", not_eligible: "не соответствует" };
export const FUNDING: Record<FundingLabel, string> = { self_funded: "семья может оплатить", high: "высокое", medium: "среднее", low: "низкое", none: "нет" };

export function admissionTone(l: FitLabel, t: Theme) {
  return l === "high" || l === "realistic" ? { fg: t.good, bg: t.goodBg } : l === "ambitious" ? { fg: t.warn, bg: t.warnBg } : { fg: t.bad, bg: t.badBg };
}
export function fundingTone(l: FundingLabel, t: Theme) {
  return l === "self_funded" || l === "high" ? { fg: t.good, bg: t.goodBg } : l === "medium" ? { fg: t.accent, bg: t.infoBg } : l === "low" ? { fg: t.warn, bg: t.warnBg } : { fg: t.bad, bg: t.badBg };
}

const ORDER = { high: 0, realistic: 1, ambitious: 2, not_eligible: 3 } as const;
const FORDER = { self_funded: 0, high: 1, medium: 2, low: 3, none: 4 } as const;

export type Matched = { program: Program; fit: FitResult };
/** Подбор как на сайте: фильтр по странам и направлениям, метки кода, сортировка по поступлению, затем по деньгам. */
export function matchAll(profile: Profile, programs: Program[]): Matched[] {
  return filterPrograms(profile, programs)
    .map((program) => ({ program, fit: evaluateProgram(profile, program) }))
    .sort((a, b) => ORDER[a.fit.admission.label] - ORDER[b.fit.admission.label] || FORDER[a.fit.funding.label] - FORDER[b.fit.funding.label] || a.program.university.localeCompare(b.program.university));
}
