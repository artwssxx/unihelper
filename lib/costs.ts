// Стоимость программы по частям: плата за обучение и расходы на жизнь в стране — отдельными цифрами,
// у каждой — источник. Официальные данные (вуз, страна) важнее черновика ИИ; неизвестное так и показываем —
// «нет данных», без выдуманных сумм. Чистые функции (клиент и сервер); Funding Fit считает по ним же.

import type { CostMeta, CostOrigin, Program } from "./types";

/** Примерный курс к доллару для пересчёта официальных сумм в местной валюте. Пересматривать раз в сезон. */
export const FX_USD = { USD: 1, EUR: 1.16, GBP: 1.33, CAD: 0.72, KRW: 0.00072, JPY: 0.0067, UZS: 0.00008 } as const;
export type Currency = keyof typeof FX_USD;
export const isCurrency = (c: string | null | undefined): c is Currency => Boolean(c && c in FX_USD);

export type Period = "month" | "semester" | "year";
const PER_YEAR: Record<Period, number> = { month: 12, semester: 2, year: 1 };
const PER_TEXT: Record<Period, string> = { month: "в месяц", semester: "за семестр", year: "в год" };

/** Официальная сумма по стране — с источником, ссылкой и пояснением. Значения сверены с data/catalog/country_facts. */
export interface OfficialAmount {
  min: number;
  max: number;
  currency: Currency;
  per: Period;
  source: string;
  url: string;
  asOf: string;
  /** Что это за сумма — коротко, для подписи. */
  note: string;
}

/**
 * Официальные цифры по странам (порталы Study in…): проживание — для всех вузов страны, плата за обучение —
 * только для государственных университетов (у частных и прикладных своя плата). Нет страны — нет цифры.
 */
export const COUNTRY_COSTS: Record<string, { living?: OfficialAmount; publicTuition?: OfficialAmount }> = {
  DE: {
    living: {
      min: 992, max: 992, currency: "EUR", per: "month", source: "Study in Germany (DAAD)", asOf: "2025",
      url: "https://www.study-in-germany.com/en/plan-your-studies/preparation/funding/",
      note: "сумма, которую нужно подтвердить для визы",
    },
  },
  CZ: {
    living: {
      min: 500, max: 800, currency: "EUR", per: "month", source: "Study in Czechia", asOf: "2026",
      url: "https://studyin.gov.cz/get-ready-for-czechia/living-costs",
      note: "общежитие или общая квартира; в Праге и Брно больше",
    },
  },
  KR: {
    living: {
      min: 750000, max: 1000000, currency: "KRW", per: "month", source: "Study in Korea", asOf: "2026",
      url: "https://www.studyinkorea.go.kr/en/life/livingExpense.do",
      note: "средние расходы на жильё, еду и транспорт",
    },
  },
  AT: {
    publicTuition: {
      min: 726.72, max: 726.72, currency: "EUR", per: "semester", source: "Study in Austria (OeAD)", asOf: "2026",
      url: "https://studyinaustria.at/en/tuition",
      note: "государственные университеты, студенты из стран вне ЕС; плюс взнос ÖH",
    },
  },
  JP: {
    publicTuition: {
      min: 820000, max: 910000, currency: "JPY", per: "year", source: "Study in Japan (JASSO)", asOf: "2026",
      url: "https://www.studyinjapan.go.jp/en/planning/academic-fees/",
      note: "первый год со вступительным взносом: национальные ≈ 820 000, местные публичные ≈ 910 000 иен",
    },
  },
};

const round10 = (x: number) => Math.round(x / 10) * 10;
/** Сумма в валюте за период → доллары в год (округление до 10). */
export const usdPerYear = (amount: number, currency: Currency, per: Period) => round10(amount * PER_YEAR[per] * FX_USD[currency]);

const local = (x: number) => x.toLocaleString("ru-RU", { maximumFractionDigits: 2 });
/** «726,72 EUR за семестр × 2», «750 000–1 000 000 KRW в месяц × 12». */
export function amountText(a: Pick<OfficialAmount, "min" | "max" | "currency" | "per">): string {
  const v = a.min === a.max ? local(a.min) : `${local(a.min)}–${local(a.max)}`;
  return `${v} ${a.currency} ${PER_TEXT[a.per]}${a.per === "year" ? "" : ` × ${PER_YEAR[a.per]}`}`;
}
const officialLabel = (a: OfficialAmount) => `${a.source}, ${a.asOf}: ${amountText(a)} — ${a.note}`;

/** Вуз похож на государственный университет (не прикладной и не частный) — к нему применима плата страны для государственных вузов. */
const NOT_PUBLIC_UNI = /\b(fh|fachhochschule|hochschule|applied sciences|privat\w*|private|college|p[aä]dagogische)\b/i;

/** Официальная плата страны для государственного университета; null — не подходит или нет данных. */
export function countryTuition(country: string, type: "public" | "private" | null | undefined, name: string): { usd: number; low: number; source: string } | null {
  const t = COUNTRY_COSTS[country.toUpperCase()]?.publicTuition;
  if (!t || type !== "public" || NOT_PUBLIC_UNI.test(name)) return null;
  return { usd: usdPerYear(t.max, t.currency, t.per), low: usdPerYear(t.min, t.currency, t.per), source: officialLabel(t) };
}

export interface CostPart {
  /** Доллары в год для расчётов (верх диапазона). null — нет данных. */
  usd: number | null;
  /** Низ диапазона (если источник даёт диапазон), иначе = usd. */
  low: number | null;
  origin: CostOrigin;
  /** Подпись источника для «Подробнее». */
  source: string | null;
}
export interface ProgramCost {
  tuition: CostPart;
  living: CostPart;
  /** Полная стоимость года без гранта; null — одна из частей неизвестна. */
  total: number | null;
  /** Нижняя граница: сумма известных частей (по низу диапазона) — «не меньше». */
  lowTotal: number;
}

export const ORIGIN_LABEL: Record<CostOrigin, string> = {
  catalog: "каталог UniHelper",
  official: "официальные данные",
  ai: "оценка ИИ, не проверено",
  user: "введено тобой",
  unknown: "нет данных",
};

const isDraft = (p: Program) => Boolean(p.isCustom || p.pooled);

/**
 * Старые записи (до разделения стоимости): если ИИ ничего не знал о деньгах, подставлялись 15 000 + 10 000
 * (в Узбекистане 3 000 + 2 500). Такую пару честнее считать «нет данных».
 */
function legacyPlaceholder(p: Program): boolean {
  if (p.costMeta || !p.aiDraft) return false;
  return p.country === "UZ" ? p.tuitionUsd === 3000 && p.livingUsd === 2500 : p.tuitionUsd === 15000 && p.livingUsd === 10000;
}

/** Источник цифр, если у записи нет costMeta: каталог, черновик ИИ или ввод ученика. */
function originOf(p: Program, part: "tuition" | "living"): CostOrigin {
  if (p.costMeta) return p.costMeta[part];
  if (!isDraft(p)) return "catalog";
  if (legacyPlaceholder(p)) return "unknown";
  return p.aiDraft ? "ai" : "user";
}

/**
 * Стоимость по частям. Проживание у своих вузов и общей базы — официальная цифра страны, если она есть
 * и ученик не вводил свою; иначе черновик ИИ или «нет данных». Каталог эксперта не трогаем.
 */
export function programCost(p: Program): ProgramCost {
  const tOrigin = originOf(p, "tuition");
  const tuition: CostPart =
    tOrigin === "unknown"
      ? { usd: null, low: null, origin: "unknown", source: null }
      : { usd: p.tuitionUsd, low: p.tuitionUsd, origin: tOrigin, source: tOrigin === "official" ? p.costMeta?.tuitionSource ?? ORIGIN_LABEL.official : ORIGIN_LABEL[tOrigin] };

  const lOrigin = originOf(p, "living");
  const ctry = COUNTRY_COSTS[String(p.country).toUpperCase()]?.living;
  let living: CostPart;
  if (isDraft(p) && ctry && lOrigin !== "user") {
    living = { usd: usdPerYear(ctry.max, ctry.currency, ctry.per), low: usdPerYear(ctry.min, ctry.currency, ctry.per), origin: "official", source: officialLabel(ctry) };
  } else if (lOrigin === "unknown") {
    living = { usd: null, low: null, origin: "unknown", source: null };
  } else {
    living = { usd: p.livingUsd, low: p.livingUsd, origin: lOrigin, source: ORIGIN_LABEL[lOrigin] };
  }

  const total = tuition.usd != null && living.usd != null ? tuition.usd + living.usd : null;
  return { tuition, living, total, lowTotal: (tuition.low ?? 0) + (living.low ?? 0) };
}

/** Что неизвестно — для подписи: «плата за обучение», «расходы на жизнь». */
export function missingCost(c: ProgramCost): string[] {
  return [c.tuition.usd == null ? "плата за обучение" : null, c.living.usd == null ? "расходы на жизнь" : null].filter((x): x is string => x != null);
}

const ORIGIN_RANK: Record<CostOrigin, number> = { unknown: 0, ai: 1, catalog: 2, official: 3, user: 4 };
/** Какая цифра надёжнее: ввод ученика > официальные данные > каталог > ИИ > нет данных. */
export const betterOrigin = (a: CostOrigin, b: CostOrigin) => ORIGIN_RANK[a] > ORIGIN_RANK[b];

/** costMeta записи — явный или выведенный для старых записей. */
export function costMetaOf(p: Program): CostMeta {
  return { tuition: originOf(p, "tuition"), living: originOf(p, "living"), tuitionSource: p.costMeta?.tuitionSource ?? null };
}

/** «≈ $1 690» / «≈ $6 480–8 640». */
export function usdText(part: Pick<CostPart, "usd" | "low">): string | null {
  if (part.usd == null) return null;
  const f = (x: number) => `$${Math.round(x).toLocaleString("ru-RU")}`;
  return part.low != null && part.low !== part.usd ? `≈ ${f(part.low)}–${Math.round(part.usd).toLocaleString("ru-RU")}` : `≈ ${f(part.usd)}`;
}
