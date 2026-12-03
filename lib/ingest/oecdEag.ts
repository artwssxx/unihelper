// OECD Education at a Glance через SDMX API (sdmx.oecd.org): факты стран для каталога.
// В API есть доля взрослых с высшим образованием (DF_LSO_NEAC_DISTR_EA) → tertiary_attainment.
// Плату за обучение (индикатор C5) API не отдаёт — её в SDMX нет, страницы oecd.org за Cloudflare: не загружаем.
// Чистые функции с тестами (lib/ingest/oecdEag.test.ts); запись — scripts/ingest/oecdEag.ts.

import { iso2Of } from "./countryCodes";
import type { FactDraft } from "./factDraft";
import { num } from "./normalize";

export const EAG_AGENCY = "OECD.EDU.IMEP";
export const ATTAIN_FLOW = "DSD_EAG_LSO_EA@DF_LSO_NEAC_DISTR_EA";
// Порядок измерений DSD_EAG_LSO_EA: REF_AREA.SEX.AGE.ATTAINMENT_LEV.EDUCATION_FIELD.MEASURE.INCOME.BIRTH_PLACE.MIGRATION_AGE.
// EDU_STATUS.LABOUR_FORCE_STATUS.DURATION_UNEMP.UNIT_MEASURE.STATISTICAL_OPERATION.WORK_TIME_ARNGMNT.QUESTIONNAIRE.FREQ
const ATTAIN_KEY = ["", "_T", "Y25T64", "ISCED11A_5T8", "", "", "", "", "", "", "", "", "", "OBS", "", "", ""].join(".");

/** Запрос SDMX (CSV): все страны, оба пола, 25–64 года, высшее образование (ISCED 5–8), наблюдения. */
export function attainmentUrl(startPeriod: number): string {
  return `https://sdmx.oecd.org/public/rest/data/${EAG_AGENCY},${ATTAIN_FLOW},1.0/${ATTAIN_KEY}?startPeriod=${startPeriod}&format=csvfile`;
}

/** Страница набора в OECD Data Explorer — ссылка «источник» в карточке. */
export const ATTAIN_EXPLORER = `https://data-explorer.oecd.org/vis?lc=en&df[ds]=dsDisseminateFinalDMZ&df[id]=${encodeURIComponent(ATTAIN_FLOW)}&df[ag]=${EAG_AGENCY}`;

const STATUS_NOTE: Record<string, string> = {
  B: "разрыв временного ряда",
  D: "определение отличается",
  E: "оценка",
  P: "предварительное значение",
  U: "низкая надёжность",
  W: "включает данные другой категории",
};

export interface CountryFact { country: string; fact: FactDraft }

/**
 * Строки CSV SDMX → последний год по каждой стране: доля 25–64-летних с высшим образованием (0..1).
 * Агрегаты (OECD, EU25, G20) и пустые/конфиденциальные значения пропускаются.
 */
export function attainmentFacts(rows: Record<string, string>[], sourceUrl: string = ATTAIN_EXPLORER): CountryFact[] {
  const latest = new Map<string, { year: string; v: number; status: string }>();
  for (const r of rows) {
    if (r.SEX !== "_T" || r.AGE !== "Y25T64" || r.ATTAINMENT_LEV !== "ISCED11A_5T8" || (r.STATISTICAL_OPERATION && r.STATISTICAL_OPERATION !== "OBS")) continue;
    if (r.UNIT_MEASURE && r.UNIT_MEASURE !== "PT_POP_SEX_AGE") continue;
    if (r.CONF_STATUS && r.CONF_STATUS !== "F") continue;
    const country = iso2Of(r.REF_AREA);
    const v = num(r.OBS_VALUE);
    const year = r.TIME_PERIOD?.trim();
    if (!country || v == null || v < 0 || v > 100 || !/^\d{4}$/.test(year ?? "")) continue;
    const prev = latest.get(country);
    if (!prev || year! > prev.year) latest.set(country, { year: year!, v, status: (r.OBS_STATUS ?? "").trim() });
  }
  return [...latest.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([country, { year, v, status }]) => ({
      country,
      fact: {
        field: "tertiary_attainment",
        value: Math.round(v * 10) / 1000,
        as_of: year,
        source_url: sourceUrl,
        excerpt: null,
        note:
          "Доля взрослых 25–64 лет с высшим образованием (уровни ISCED 5–8), OECD Education at a Glance." +
          (STATUS_NOTE[status] ? ` Отметка OECD: ${STATUS_NOTE[status]}.` : ""),
      },
    }));
}
