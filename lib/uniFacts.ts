// Короткие факты о вузе для списка «Все вузы мира»: город и год основания (ROR), официальная статистика США
// (College Scorecard) и, если уже собрана, карточка ИИ. Чистые функции — выбор записи каталога и перенос
// официальных цифр в программу для оценки.

import { baseDomain, hostOf, normName } from "./ingest/normalize";
import { costMetaOf, isCurrency, usdPerYear } from "./costs";
import type { Program } from "./types";

export type UsControl = "public" | "private_nonprofit" | "private_forprofit";

export interface UniFacts {
  /** id записи каталога — по нему «Подробнее» показывает программы из национальных баз. */
  instId: string | null;
  /** Сколько программ этого вуза есть в национальных базах (Франция, Австралия, США). */
  programs: number | null;
  /** Ключевые факты источников (catalog_facts): плата, студенты, трудоустройство, проходной балл… — для карточки списка. */
  keyFacts?: { field: string; value: unknown; unit: string | null; unverified: boolean }[] | null;
  /** Название в реестре ROR, если заметно отличается от названия в списке (обычно английское). */
  altName: string | null;
  city: string | null;
  founded: number | null;
  acronym: string | null;
  /** Официальные данные США (College Scorecard). */
  us: {
    acceptance: number | null;
    sat25: number | null;
    sat75: number | null;
    undergrads: number | null;
    intlShare: number | null;
    /** Обучение и сборы для студентов из других штатов — иностранцы платят не меньше. */
    tuition: number | null;
    /** Полная стоимость года (у государственных — по ставке для жителей штата). */
    total: number | null;
    control: UsControl | null;
    release: string | null;
  } | null;
  /** Из карточки, собранной ИИ (не проверено экспертом). */
  ai: { type: "public" | "private" | null; qsRank: number | null; tuitionUsd: number | null; students: number | null; summary: string | null } | null;
}

export type InstCandidate = { id: string; name: string; country_code: string | null; domains: string[] | null; base_domains?: string[] | null; parent_ror: string | null };

/**
 * Запись каталога для вуза справочника: точный домен сайта (совпадение названия, затем основной кампус),
 * затем общий регистрируемый домен — при совпадении названия или если сайт в справочнике и есть главный домен вуза,
 * а основная запись с таким доменом одна («uos.ac.kr» ↔ «english.uos.ac.kr»); затем точное название в той же стране.
 */
export function pickInstitution<T extends InstCandidate>(hit: { name: string; country: string; web: string | null }, cands: T[]): T | null {
  const inCountry = cands.filter((c) => !c.country_code || c.country_code === hit.country);
  const nn = normName(hit.name);
  const host = hostOf(hit.web);
  const sameName = (c: T) => normName(c.name) === nn;
  if (host) {
    const exact = inCountry.filter((c) => c.domains?.includes(host));
    if (exact.length) return exact.find(sameName) ?? exact.find((c) => !c.parent_ror) ?? exact[0];
    const base = baseDomain(host);
    const byBase = inCountry.filter((c) => c.base_domains?.includes(base) || c.domains?.some((d) => d === base || d.endsWith("." + base)));
    const named = byBase.find(sameName);
    if (named) return named;
    const roots = [...new Map(byBase.filter((c) => !c.parent_ror).map((c) => [c.id, c])).values()];
    if (host === base && roots.length === 1) return roots[0];
  }
  return inCountry.find(sameName) ?? null;
}

/** Другое название из реестра — только если это не то же название в другом написании и не его часть. */
export function altNameOf(listName: string, registryName: string | null | undefined): string | null {
  if (!registryName) return null;
  const a = normName(listName), b = normName(registryName);
  if (!b || a === b || a.includes(b) || b.includes(a)) return null;
  return registryName;
}

/** Регистрируемые домены сайтов — ключ поиска в каталоге (колонка base_domains). */
export function lookupBases(webs: (string | null)[]): string[] {
  const out = new Set<string>();
  for (const w of webs) {
    const h = hostOf(w);
    if (h) out.add(baseDomain(h));
  }
  return [...out];
}

/** Плата за обучение из фактов источников (проверенных): «для иностранцев» важнее средней. Доллары в год, верх диапазона. */
export function officialTuition(f: UniFacts | null | undefined): { usd: number; source: string } | null {
  for (const field of ["tuition_intl", "tuition_avg", "contract_fee"] as const) {
    const x = f?.keyFacts?.find((k) => k.field === field && !k.unverified);
    if (!x || !isCurrency(x.unit)) continue;
    const v = x.value as number | { min?: number | null; max?: number | null } | null;
    const amount = typeof v === "number" ? v : v && typeof v === "object" ? v.max ?? v.min ?? null : null;
    if (amount == null || !(amount > 0)) continue;
    const text = typeof v === "number" ? `${Math.round(v).toLocaleString("ru-RU")} ${x.unit}` : `${[v!.min, v!.max].filter((n): n is number => n != null).map((n) => Math.round(n).toLocaleString("ru-RU")).join("–")} ${x.unit}`;
    const what = field === "tuition_intl" ? "плата для иностранцев" : field === "contract_fee" ? "контракт" : "средняя плата по вузу";
    return { usd: usdPerYear(amount, x.unit, "year"), source: `${what} по данным источника: ${text} в год` };
  }
  return null;
}

/**
 * Официальные цифры важнее черновика ИИ: доля принятых, середина SAT поступивших и обучение из College Scorecard,
 * плата за обучение из фактов источников (Academy Info, USTAT, my.uzbmb.uz…). Метку по-прежнему ставит код подбора —
 * меняются только входные данные. Цифры, которые ввёл сам ученик, не трогаем.
 */
export function withOfficialFacts(p: Program, f: UniFacts | null | undefined): Program {
  const us = f?.us;
  const meta = costMetaOf(p);
  const ai = meta.tuition === "unknown" ? null : p.tuitionUsd;
  // Ученик ввёл сам — его цифра; остальное (ИИ, нет данных, общая цифра страны) уточняет источник по вузу.
  const canReplace = meta.tuition !== "user";
  let out = p;
  if (us) {
    const sat = us.sat25 != null && us.sat75 != null ? Math.round((us.sat25 + us.sat75) / 20) * 10 : null;
    // Обучение для других штатов — нижняя граница для иностранца: стоимость не занижаем.
    const useUs = us.tuition != null && canReplace && (ai == null || us.tuition >= ai);
    out = {
      ...p,
      city: p.city || f?.city || "",
      acceptanceRate: us.acceptance != null && us.acceptance > 0 && us.acceptance <= 1 ? us.acceptance : p.acceptanceRate,
      typical: { ...p.typical, sat: sat ?? p.typical.sat },
      tuitionUsd: useUs ? us.tuition! : p.tuitionUsd,
      ...(useUs ? { costMeta: { ...meta, tuition: "official" as const, tuitionSource: "College Scorecard (Минобразования США): ставка для студентов из других штатов, иностранцы платят не меньше" } } : {}),
    };
    if (useUs || us.tuition != null) return out;
  }
  const t = canReplace ? officialTuition(f) : null;
  return t ? { ...out, tuitionUsd: t.usd, costMeta: { ...meta, tuition: "official", tuitionSource: t.source } } : out;
}

/** Есть ли что показать, кроме названия. */
export const hasFacts = (f: UniFacts | null | undefined) => Boolean(f && (f.altName || f.city || f.founded || f.acronym || f.programs || f.keyFacts?.length || f.us || f.ai));

/** Какие факты источников показывать в карточке списка — по порядку важности для ученика (тот же список — в directory_signals(), миграция 0029). */
export const KEY_FACT_FIELDS = ["tuition_intl", "tuition_avg", "contract_fee", "passing_score_min", "students_total", "intl_share", "employment_rate", "recognized_by", "qa_result"] as const;
