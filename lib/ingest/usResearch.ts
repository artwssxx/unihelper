// Исследовательские наборы по вузам США (аудит docs/data-sources): разбор строк в факты каталога.
//   opportunity_insights_data — CollegeAdmissions_Data.csv (Chetty, Deming, Friedman 2023): 139 избирательных вузов,
//     показатели по группам дохода родителей. Берём одно отношение, которое прямо считается из таблицы:
//     rel_att_cond_app группы «Top 1» к группе «70-80» → текст admission_by_income. Только абитуриенты из США.
//   opendataset_us — OpenDataSet 1.0 (CDS и IPEDS, 2023–24; CDS извлечён моделью Document AI). Рейтинг US News не берём.
// Чистые функции с тестами (lib/ingest/usResearch.test.ts); запись — scripts/ingest/usResearch.ts.

import { excerptOf, type FactDraft } from "./factDraft";
import { num } from "./normalize";

// ——— Opportunity Insights ———

/** OPEID кластера («1434») → 8-значный OPEID головного кампуса, как в College Scorecard («00143400»). */
export function opeid8(superOpeid: string | null | undefined): string | null {
  const s = (superOpeid ?? "").trim();
  if (!/^\d{1,6}$/.test(s)) return null;
  return s.padStart(6, "0") + "00";
}

/** «2.13» → «2,1»; целое — без «,0». */
const times = (x: number) => {
  const r = Math.round(x * 10) / 10;
  const s = (Number.isInteger(r) ? String(r) : r.toFixed(1)).replace(".", ",");
  return `${s} ${Number.isInteger(r) && r >= 5 ? "раз" : "раза"}`;
};

export interface OiCollege { opeid: string; opeid8: string | null; name: string; ratio: number; top1: number; middle: number; fact: FactDraft }

/**
 * Строки одного вуза (по группам дохода) → факт admission_by_income. Нет обеих групп — null.
 * Отношение: rel_att_cond_app («Top 1») / rel_att_cond_app («70-80») — во сколько раз чаще подавшие заявку из семей топ-1%
 * по доходу шли в этот вуз, чем подавшие из семей 70–80-го перцентиля с сопоставимыми баллами SAT/ACT.
 */
export function oiCollege(rows: Record<string, string>[], sourceUrl: string): OiCollege | null {
  if (!rows.length) return null;
  const by = (lab: string) => num(rows.find((r) => r.par_income_lab?.trim() === lab)?.rel_att_cond_app);
  const top1 = by("Top 1");
  const middle = by("70-80");
  if (top1 == null || middle == null || top1 <= 0 || middle <= 0) return null;
  const ratio = top1 / middle;
  const lead = "Среди подавших заявку с сопоставимыми баллами SAT/ACT абитуриенты из семей с доходом в топ-1%";
  const tail = "чем из семей с доходом на уровне 70–80-го перцентиля.";
  const text =
    ratio >= 1.1 ? `${lead} шли сюда учиться в ${times(ratio)} чаще, ${tail}`
    : ratio <= 1 / 1.1 ? `${lead} шли сюда учиться в ${times(1 / ratio)} реже, ${tail}`
    : `${lead} шли сюда учиться примерно так же часто, как абитуриенты из семей с доходом на уровне 70–80-го перцентиля.`;
  const r0 = rows[0];
  return {
    opeid: r0.super_opeid.trim(),
    opeid8: opeid8(r0.super_opeid),
    name: r0.name.trim(),
    ratio,
    top1,
    middle,
    fact: {
      field: "admission_by_income",
      value: text,
      as_of: "2011–2015",
      source_url: sourceUrl,
      excerpt: excerptOf(`rel_att_cond_app: Top 1 = ${top1.toFixed(3)}; 70-80 = ${middle.toFixed(3)}`),
      note:
        "Opportunity Insights (Chetty, Deming, Friedman, 2023): отношение показателя rel_att_cond_app (сколько подавших заявку пошли " +
        "учиться в этот вуз, с поправкой на баллы SAT/ACT) для семей с доходом в топ-1% и на уровне 70–80-го перцентиля. " +
        "Абитуриенты из США, сдававшие SAT/ACT в 2011, 2013 и 2015 гг.; значения — оценки с добавленным для приватности шумом. " +
        "Об иностранных абитуриентах данных нет; это не шанс поступления.",
      verification_status: "unverified",
    },
  };
}

/** Все строки CSV → вузы (группировка по super_opeid). */
export function oiColleges(rows: Record<string, string>[], sourceUrl: string): OiCollege[] {
  const groups = new Map<string, Record<string, string>[]>();
  for (const r of rows) {
    const k = r.super_opeid?.trim();
    if (!k) continue;
    const g = groups.get(k);
    if (g) g.push(r);
    else groups.set(k, [r]);
  }
  return [...groups.values()].map((g) => oiCollege(g, sourceUrl)).filter((x): x is OiCollege => x != null);
}

// ——— OpenDataSet (US colleges) ———

export interface OdsCollege { name: string; state: string | null; facts: FactDraft[] }

const ODS_NOTE = "OpenDataSet 1.0 (IPEDS и Common Data Set 2023–24; CDS извлечён автоматически), сверь с сайтом вуза.";

/** Строка листа «Main» → вуз и факты (численность, иностранцы, сбор за заявку, студентов на преподавателя). */
export function odsCollege(r: Record<string, string>, sourceUrl: string): OdsCollege | null {
  const name = r.College?.trim();
  if (!name) return null;
  const base = { as_of: "2023-24", source_url: sourceUrl, verification_status: "unverified" as const };
  const facts: FactDraft[] = [];
  const ug = num(r["Undergraduate enrollment"]);
  const grad = num(r["Graduate enrollment"]);
  if (ug != null && ug > 0) {
    facts.push({ ...base, field: "students_undergrad", value: Math.round(ug), note: `Студентов бакалавриата (IPEDS). ${ODS_NOTE}` });
    if (grad != null && grad >= 0) facts.push({ ...base, field: "students_total", value: Math.round(ug + grad), note: `Бакалавриат и магистратура вместе (IPEDS). ${ODS_NOTE}` });
    // «U.S. Nonresident total» — часть разбивки студентов бакалавриата по происхождению (сумма разбивки = бакалавриат).
    const nonres = num(r["U.S. Nonresident total"]);
    if (nonres != null && nonres >= 0 && nonres <= ug) {
      facts.push({ ...base, field: "students_intl", value: Math.round(nonres), note: `Иностранных студентов бакалавриата (U.S. Nonresident, IPEDS). ${ODS_NOTE}` });
      facts.push({ ...base, field: "intl_share", value: Math.round((nonres / ug) * 10000) / 10000, note: `Доля иностранных среди студентов бакалавриата (U.S. Nonresident, IPEDS). ${ODS_NOTE}` });
    }
  }
  const fee = num(r["App Fee"]);
  if (fee != null && fee >= 0 && fee < 1000) facts.push({ ...base, field: "application_fee", value: fee, unit: "USD", note: `Сбор за заявку на бакалавриат (Common Data Set). ${ODS_NOTE}` });
  const sfr = num(r["Student-to-faculty ratio"]);
  if (sfr != null && sfr > 0 && sfr < 200) facts.push({ ...base, field: "students_per_staff", value: Math.round(sfr), note: `Студентов на одного преподавателя. ${ODS_NOTE}` });
  return { name, state: r.State?.trim() || null, facts };
}
