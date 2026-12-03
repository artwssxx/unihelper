// Европейские реестры (источники владельца, группа europe_registers): чистые функции разбора с тестами.
//   eter — ETER / EHESO Microdata (публичный API eter-project.com/api/4.0, CC BY 4.0): студенты, иностранцы, бакалавриат,
//     преподаватели, год основания, тип вуза; ID ETER и DEQAR. Платы за обучение в ETER нет (только доходы вуза от платы).
//   deqar — результаты внешней оценки качества из DEQAR (EQAR) в выгрузке Europass QDR (набор «European Union» и профиль
//     AMS, Turtle): агентство, вид оценки, решение, срок → факт qa_result.
//   europass_qdr / qqi — программы бакалавриата и магистратуры (EQF 6–7) из страновых наборов Europass QDR; Ирландия —
//     Irish Register of Qualifications, который QQI публикует в QDR.
// Запись и сопоставление с вузами — scripts/ingest/europeRegisters.ts.

import { FACT_FIELDS } from "@/lib/catalogFacts";
import { iso2Of } from "./countryCodes";
import { excerptOf, type FactDraft } from "./factDraft";
import { hostOf } from "./normalize";
import type { DegreeLevel, ProgramRec } from "./programs";
import { refs, textIn, typesOf, val, vals, type TtlGraph, type TtlNode } from "./europeRegistersTtl";

const clip = (s: string | null | undefined, n: number) => (s ? s.replace(/\s+/g, " ").trim().slice(0, n) || null : null);
const academicYear = (y: number) => `${y}/${String(y + 1).slice(2)}`;

// ── ETER / EHESO Microdata ─────────────────────────────────────────────────

/** Поля запроса HEIs/query: базовые сведения, студенты, персонал, ID EQAR. */
export const ETER_FIELDS = [
  "BAS.ETERID", "BAS.REFYEAR", "BAS.COUNTRY", "BAS.RORID", "BAS.INSTNAME", "BAS.INSTNAMEENGL", "BAS.ACRONYM", "BAS.LEGALSTAT",
  "BAS.INSTCATENGL", "BAS.INSTCATSTAND", "BAS.FOUNDYEAR", "BAS.WEBSITE", "GEO.CITY",
  "STUD.TOTALISCED5_7", "STUD.FLAGTOTALISCED5_7", "STUD.ISCED5_7FOR", "STUD.FLAGISCED5_7CITIZ", "STUD.ISCED6TOTAL", "STUD.FLAGISCED6TOTAL",
  "STUD.ISCED7TOTAL", "PERS.TOTACAHC", "PERS.FLAGTOTACAHC", "EQAR.ID",
] as const;

/** Ячейка ответа ETER: значение {v} или код пропуска {c: "m" | "a" | "x" | …}. */
export type EterCell = { v?: unknown; c?: string };
export type EterRow = Record<string, EterCell | undefined>;

export interface EterValue { v: number; year: number; flags: string[] }

export interface EterHei {
  eterId: string;
  country: string;
  ror: string | null;
  deqar: string | null;
  name: string;
  nameLocal: string | null;
  acronym: string | null;
  website: string | null;
  host: string | null;
  city: string | null;
  founded: number | null;
  category: string | null;
  catStand: number | null;
  legal: number | null;
  students: EterValue | null;
  foreign: EterValue | null;
  bachelor: EterValue | null;
  master: EterValue | null;
  staff: EterValue | null;
  year: number;
}

/** Код страны ETER → ISO2 (UK → GB, EL → GR). */
export function eterCountry(code: string | null | undefined): string | null {
  const c = (code ?? "").trim().toUpperCase();
  if (c === "UK") return "GB";
  if (c === "EL") return "GR";
  return /^[A-Z]{2}$/.test(c) ? c : null;
}

/** ROR из ETER («https://ror.org/03a62bv60») → короткий вид «03a62bv60». */
export function rorShort(v: unknown): string | null {
  const m = /(?:ror\.org\/)?(0[a-z0-9]{8})\s*$/i.exec(typeof v === "string" ? v.trim() : "");
  return m ? m[1].toLowerCase() : null;
}

const str = (c: EterCell | undefined): string | null => (typeof c?.v === "string" && c.v.trim() ? c.v.trim() : null);
const numOf = (c: EterCell | undefined): number | null => (typeof c?.v === "number" && Number.isFinite(c.v) ? c.v : null);
const flagsOf = (c: EterCell | undefined): string[] => {
  const v = c?.v;
  const list = Array.isArray(v) ? v : typeof v === "string" ? v.split(/[\s,;]+/) : [];
  return [...new Set(list.filter((x): x is string => typeof x === "string" && x.trim() !== "").map((x) => x.trim().toLowerCase()))];
};

/** Строки HEIs/query за несколько лет → вуз: сведения — из последнего года, показатели — из последнего года, где они есть. */
export function eterMerge(rows: EterRow[]): EterHei[] {
  const byId = new Map<string, EterRow[]>();
  for (const r of rows) {
    const id = str(r["BAS.ETERID"]);
    if (!id) continue;
    byId.set(id, [...(byId.get(id) ?? []), r]);
  }
  const out: EterHei[] = [];
  for (const [eterId, list] of byId) {
    const sorted = [...list].sort((a, b) => (numOf(b["BAS.REFYEAR"]) ?? 0) - (numOf(a["BAS.REFYEAR"]) ?? 0));
    const last = sorted[0];
    const country = eterCountry(str(last["BAS.COUNTRY"]));
    const nameEn = str(last["BAS.INSTNAMEENGL"]);
    const nameLocal = str(last["BAS.INSTNAME"]);
    const name = nameEn ?? nameLocal;
    if (!country || !name) continue;
    const latest = (field: string, flagField?: string): EterValue | null => {
      for (const r of sorted) {
        const v = numOf(r[field]);
        const year = numOf(r["BAS.REFYEAR"]);
        if (v != null && year != null) return { v, year, flags: flagField ? flagsOf(r[flagField]) : [] };
      }
      return null;
    };
    const firstStr = (field: string) => sorted.map((r) => str(r[field])).find(Boolean) ?? null;
    const firstNum = (field: string) => sorted.map((r) => numOf(r[field])).find((x) => x != null) ?? null;
    const website = firstStr("BAS.WEBSITE");
    const deqar = firstStr("EQAR.ID");
    out.push({
      eterId,
      country,
      ror: rorShort(firstStr("BAS.RORID")),
      deqar: deqar && /^DEQARINST\d+$/.test(deqar) ? deqar : null,
      name,
      nameLocal: nameLocal && nameLocal !== name ? nameLocal : null,
      acronym: firstStr("BAS.ACRONYM"),
      website,
      host: hostOf(website),
      city: firstStr("GEO.CITY"),
      founded: firstNum("BAS.FOUNDYEAR"),
      category: firstStr("BAS.INSTCATENGL"),
      catStand: firstNum("BAS.INSTCATSTAND"),
      legal: firstNum("BAS.LEGALSTAT"),
      students: latest("STUD.TOTALISCED5_7", "STUD.FLAGTOTALISCED5_7"),
      foreign: latest("STUD.ISCED5_7FOR", "STUD.FLAGISCED5_7CITIZ"),
      bachelor: latest("STUD.ISCED6TOTAL", "STUD.FLAGISCED6TOTAL"),
      master: latest("STUD.ISCED7TOTAL"),
      staff: latest("PERS.TOTACAHC", "PERS.FLAGTOTACAHC"),
      year: numOf(last["BAS.REFYEAR"]) ?? 0,
    });
  }
  return out;
}

const FLAG_RU: Record<string, string> = {
  rd: "числа округлены",
  d: "определение в стране отличается от стандарта ETER",
  i: "есть пояснение в метаданных ETER",
  r: "есть примечание ETER",
  p: "предварительные данные",
  b: "разрыв временного ряда",
  de: "разрыв ряда из-за слияния или разделения вузов",
  c: "часть данных конфиденциальна",
  ms: "нет части подкатегорий",
  ic: "ETER пометил данные как противоречивые",
  o: "ETER пометил значение как выброс",
};
/** Флаги ETER «ic» (противоречиво) и «o» (выброс): факт пишем, но как непроверенный. */
const DOUBTFUL = new Set(["ic", "o"]);

function flagNote(flags: string[]): string {
  const t = flags.map((f) => FLAG_RU[f]).filter(Boolean);
  return t.length ? ` Флаги ETER: ${t.join("; ")}.` : "";
}

const CAT_RU: Record<number, string> = { 1: "Университет", 2: "Университет прикладных наук", 0: "Другой вуз" };
const LEGAL_RU: Record<number, string> = { 0: "государственный", 1: "частный", 2: "частный, финансируется государством" };

/** Тип вуза по стандартной классификации ETER и правовой статус: «Университет прикладных наук, государственный». */
export function eterTypeRu(catStand: number | null, legal: number | null): string | null {
  const cat = catStand != null ? CAT_RU[catStand] : undefined;
  const lg = legal != null ? LEGAL_RU[legal] : undefined;
  if (!cat && !lg) return null;
  return cat && lg ? `${cat}, ${lg}` : cat ?? `Вуз, ${lg}`;
}

export const ETER_URL = "https://eter-project.com/data/data-for-download-and-visualisations/database/";

/** Факты вуза из ETER. `thisYear` — для проверки года основания. */
export function eterFacts(h: EterHei, thisYear: number): FactDraft[] {
  const out: FactDraft[] = [];
  const src = `Источник: ETER / EHESO Microdata (данные национальной статистики), ETER ID ${h.eterId}.`;
  const base = (v: EterValue): Partial<FactDraft> => ({
    as_of: academicYear(v.year),
    source_url: ETER_URL,
    ...(v.flags.some((f) => DOUBTFUL.has(f)) ? { verification_status: "unverified" as const } : {}),
  });
  const s = h.students && h.students.v >= 1 ? h.students : null;
  if (s) {
    out.push({
      ...base(s), field: "students_total", value: Math.round(s.v), excerpt: `STUD.TOTALISCED5_7 = ${s.v} (${s.year})`,
      note: `Студенты ISCED 5–7: короткие программы, бакалавриат и магистратура, без аспирантуры; ${academicYear(s.year)} учебный год.${flagNote(s.flags)} ${src}`,
    });
  }
  const b = h.bachelor && h.bachelor.v >= 1 ? h.bachelor : null;
  if (b && (!s || s.year !== b.year || b.v <= s.v)) {
    out.push({
      ...base(b), field: "students_undergrad", value: Math.round(b.v), excerpt: `STUD.ISCED6TOTAL = ${b.v} (${b.year})`,
      note: `Студенты бакалавриата (ISCED 6), ${academicYear(b.year)} учебный год.${flagNote(b.flags)} ${src}`,
    });
  }
  const f = h.foreign && h.foreign.v >= 0 ? h.foreign : null;
  if (f && (!s || s.year !== f.year || f.v <= s.v)) {
    out.push({
      ...base(f), field: "students_intl", value: Math.round(f.v), excerpt: `STUD.ISCED5_7FOR = ${f.v} (${f.year})`,
      note: `Студенты с иностранным гражданством (ISCED 5–7), ${academicYear(f.year)} учебный год.${flagNote(f.flags)} ${src}`,
    });
    if (s && s.year === f.year && f.v <= s.v) {
      const flags = [...new Set([...s.flags, ...f.flags])];
      out.push({
        ...base({ ...f, flags }), field: "intl_share", value: Math.round((f.v / s.v) * 1000) / 1000,
        excerpt: `STUD.ISCED5_7FOR / STUD.TOTALISCED5_7 = ${f.v} / ${s.v} (${f.year})`,
        note: `Расчёт: иностранцы ÷ все студенты ISCED 5–7, ${academicYear(f.year)} учебный год.${flagNote(flags)} ${src}`,
      });
    }
  }
  const st = h.staff && h.staff.v >= 1 ? h.staff : null;
  if (st) {
    out.push({
      ...base(st), field: "staff_academic", value: Math.round(st.v), excerpt: `PERS.TOTACAHC = ${st.v} (${st.year})`,
      note: `Академический персонал по головам (не в ставках, вместе с совместителями), ${st.year} год.${flagNote(st.flags)} ${src}`,
    });
  }
  if (h.founded != null && Number.isInteger(h.founded) && h.founded >= 1000 && h.founded <= thisYear) {
    out.push({
      field: "founded", value: h.founded, as_of: String(h.year), source_url: ETER_URL, excerpt: `BAS.FOUNDYEAR = ${h.founded}`,
      note: `Год основания по ETER (у объединённых вузов может быть годом создания нынешнего юрлица). ${src}`,
    });
  }
  const type = eterTypeRu(h.catStand, h.legal);
  if (type) {
    out.push({
      field: "institution_type", value: type, as_of: String(h.year), source_url: ETER_URL, excerpt: excerptOf(h.category),
      note: `Тип по стандартной классификации ETER (университет / университет прикладных наук / другой вуз) и правовой статус; в цитате — категория вуза в стране. ${src}`,
    });
  }
  return out.filter((x) => x.field in FACT_FIELDS);
}

/** Язык названий вуза в стране (для синонимов); многоязычные страны — null. */
export const COUNTRY_LANG: Record<string, string> = {
  AT: "de", DE: "de", LI: "de", FR: "fr", IT: "it", ES: "es", PT: "pt", PL: "pl", CZ: "cs", SK: "sk", HU: "hu", RO: "ro", BG: "bg",
  GR: "el", CY: "el", HR: "hr", SI: "sl", LT: "lt", LV: "lv", EE: "et", SE: "sv", DK: "da", NO: "no", NL: "nl", TR: "tr", AL: "sq",
  RS: "sr", MK: "mk", ME: "sr", IS: "is", BA: "bs", XK: "sq", FI: "fi",
};

/** Названия для сопоставления: английское, местное, местное без пояснения в скобках. */
export function eterNames(h: EterHei): string[] {
  const out = [h.name];
  if (h.nameLocal) out.push(h.nameLocal, h.nameLocal.replace(/\s*\([^()]*\)\s*$/, "").trim());
  out.push(h.name.replace(/\s*\([^()]*\)\s*$/, "").trim());
  return [...new Set(out.filter(Boolean))];
}

// ── DEQAR в Europass QDR ───────────────────────────────────────────────────

export interface QaOrg {
  deqarId: string | null;
  deqarUrl: string | null;
  eterId: string | null;
  name: string;
  altNames: string[];
  host: string | null;
  country: string | null;
}

export type QaDecision = "positive" | "positive_with_conditions_or_restrictions" | "negative";

export interface QaRecord {
  reportUrl: string;
  level: "institutional" | "programme";
  title: string | null;
  agency: string | null;
  decision: QaDecision | null;
  from: string | null;
  to: string | null;
  orgs: QaOrg[];
}

const ISO_DATE = /^(\d{4}-\d{2}-\d{2})/;
const dateOf = (s: string | null) => (s && ISO_DATE.exec(s)?.[1]) || null;

/** Страна ресурса: elm:location → spatialCode / address.countryCode (…/country/AUT) → ISO2. */
function countryOfNode(g: TtlGraph, node: TtlNode | undefined): string | null {
  for (const locId of refs(node, "elm:location")) {
    const loc = g.get(locId);
    const codes = [...refs(loc, "elm:spatialCode"), ...refs(loc, "elm:address").flatMap((a) => refs(g.get(a), "elm:countryCode"))];
    for (const c of codes) {
      const m = /\/country\/([A-Z]{3})$/.exec(c);
      const iso2 = m ? iso2Of(m[1]) : null;
      if (iso2) return iso2;
    }
  }
  return null;
}

/** Сайт организации: foaf:homepage, иначе форма контакта. Порталы-агрегаторы не считаем сайтом вуза. */
const PORTAL_HOSTS = /(^|\.)(europa\.eu|studienwahl\.at|ausbildungskompass\.at|lerneninoesterreich\.at|mon\.bg|europass\.bg|qqi\.ie|irq\.ie|ahovoks\.be|vlaamsekwalificatiestructuur\.be|ncfhe\.gov\.mt|mfhea\.mt|niid\.lv|nok\.si|eqar\.eu|deqar\.eu)$/;
function hostOfOrg(g: TtlGraph, org: TtlNode | undefined): string | null {
  const urls = [
    ...refs(org, "foaf:homepage").map((w) => val(g.get(w), "elm:contentUrl")),
    ...refs(org, "elm:contactPoint").flatMap((cp) => refs(g.get(cp), "elm:contactForm").map((w) => val(g.get(w), "elm:contentUrl"))),
  ];
  for (const u of urls) {
    const h = hostOf(u);
    if (h && !PORTAL_HOSTS.test(h)) return h;
  }
  return null;
}

export function qaOrg(g: TtlGraph, id: string): QaOrg | null {
  const n = g.get(id);
  const name = textIn(n, "rov:legalName", ["en"])?.v.trim();
  if (!n || !name) return null;
  let deqarId: string | null = null;
  let deqarUrl: string | null = null;
  let eterId: string | null = null;
  for (const idRef of refs(n, "adms:identifier")) {
    const idn = g.get(idRef);
    const v = val(idn, "skos:notation")?.trim() ?? "";
    const scheme = val(idn, "adms:schemeAgency")?.trim() ?? "";
    if (/^DEQARINST\d+$/.test(v)) deqarId = v;
    else if (/^https:\/\/data\.deqar\.eu\/institution\/\d+$/.test(v)) deqarUrl = v;
    else if (/^ETER$/i.test(scheme) && /^[A-Z]{2}\d{3,5}$/.test(v)) eterId = v;
  }
  const altNames = refs(n, "elm:additionalNote")
    .map((r) => g.get(r))
    .filter((note) => /alternative-name/.test(val(note, "dct:subject") ?? ""))
    .map((note) => val(note, "elm:noteLiteral")?.trim() ?? "")
    .filter((s) => s && s !== name && !/&#\d+;/.test(s));
  const legal = vals(n, "rov:legalName").map((t) => t.v.trim()).filter((s) => s && s !== name);
  return { deqarId, deqarUrl, eterId, name, altNames: [...new Set([...legal, ...altNames])], host: hostOfOrg(g, n), country: countryOfNode(g, n) };
}

const DECISIONS = new Set<QaDecision>(["positive", "positive_with_conditions_or_restrictions", "negative"]);

/** Аккредитации DEQAR из графа QDR (только опубликованные, status «released»). */
export function qaRecords(g: TtlGraph): QaRecord[] {
  const out: QaRecord[] = [];
  for (const [id, n] of g) {
    if (!typesOf(n).includes("elm:Accreditation") || val(n, "elm:status") !== "released") continue;
    const landing = refs(n, "elm:landingPage").map((w) => val(g.get(w), "elm:contentUrl")).find((u) => u && /^https?:\/\//.test(u));
    const type = val(n, "dct:type") ?? "";
    const title = textIn(n, "dct:title", ["en"])?.v.trim() || null;
    const level = /003293d2ce$/.test(type) ? "institutional" : /e57dddfcf3$/.test(type) ? "programme" : /institution|audit|iqa/i.test(title ?? "") ? "institutional" : "programme";
    const dec = (val(n, "elm:decision") ?? "").replace(/.*\//, "") as QaDecision;
    const agentNode = g.get(refs(n, "elm:accreditingAgent")[0] ?? "");
    const orgs = refs(n, "elm:organisation").map((o) => qaOrg(g, o)).filter((o): o is QaOrg => Boolean(o));
    if (!orgs.length) continue;
    out.push({
      reportUrl: landing ?? id,
      level,
      title,
      agency: textIn(agentNode, "rov:legalName", ["en"])?.v.trim() || null,
      decision: DECISIONS.has(dec) ? dec : null,
      from: dateOf(val(n, "dct:issued")),
      to: dateOf(val(n, "elm:expiryDate")),
      orgs,
    });
  }
  return out;
}

export interface QaSummary {
  org: QaOrg;
  inst: QaRecord | null;
  programmes: number;
  programmesPositive: number;
  latestProgramme: QaRecord | null;
}

/** Ключ вуза в DEQAR: DEQARINST, иначе ETER ID, иначе страна + название. */
export const qaKey = (o: QaOrg) => o.deqarId ?? (o.eterId ? `eter:${o.eterId}` : `${o.country ?? "??"}:${o.name.toLowerCase()}`);

export interface QaAcc { seen: Set<string>; map: Map<string, QaSummary> }

/**
 * Сводка по вузу: последняя институциональная оценка и число программных. Отчёт DEQAR учитывается один раз,
 * даже если он есть и в наборе «European Union», и в профиле AMS (`acc` — накопитель между файлами и наборами).
 */
export function qaSummaries(recs: QaRecord[], acc: QaAcc = { seen: new Set(), map: new Map() }): QaAcc {
  const later = (a: QaRecord | null, b: QaRecord) => !a || (b.from ?? "") > (a.from ?? "");
  for (const r of recs) {
    for (const o of r.orgs) {
      const key = qaKey(o);
      const seenKey = `${key}|${r.reportUrl}`;
      if (acc.seen.has(seenKey)) continue;
      acc.seen.add(seenKey);
      const s = acc.map.get(key) ?? { org: o, inst: null, programmes: 0, programmesPositive: 0, latestProgramme: null };
      // Сведения о вузе — из самой полной записи (с ETER ID и сайтом).
      if ((!s.org.eterId && o.eterId) || (!s.org.host && o.host) || (!s.org.deqarUrl && o.deqarUrl)) {
        s.org = { ...s.org, ...Object.fromEntries(Object.entries(o).filter(([, v]) => v != null)), altNames: [...new Set([...s.org.altNames, ...o.altNames])] } as QaOrg;
      }
      if (r.level === "institutional") {
        if (later(s.inst, r)) s.inst = r;
      } else {
        s.programmes++;
        if (r.decision === "positive" || r.decision === "positive_with_conditions_or_restrictions") s.programmesPositive++;
        if (later(s.latestProgramme, r)) s.latestProgramme = r;
      }
      acc.map.set(key, s);
    }
  }
  return acc;
}

const DECISION_RU: Record<QaDecision, string> = {
  positive: "положительное",
  positive_with_conditions_or_restrictions: "положительное с условиями",
  negative: "отрицательное",
};
const ruDate = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`;

/** Факт qa_result по сводке DEQAR; `today` — «YYYY-MM-DD» (для пометки «срок истёк»). */
export function qaFact(s: QaSummary, today: string): FactDraft | null {
  const sourceUrl = s.org.deqarUrl ?? s.inst?.reportUrl ?? s.latestProgramme?.reportUrl ?? null;
  const url = sourceUrl && /^https?:\/\//.test(sourceUrl) ? sourceUrl : null;
  const note = "DEQAR — база отчётов о внешней оценке качества агентств из реестра EQAR; выгрузка Europass QDR (только отчёты из обязательной системы оценки страны). Решение и сроки — как их передало агентство.";
  if (s.inst) {
    const r = s.inst;
    const parts = [`Институциональная оценка${r.title ? ` «${r.title}»` : ""}${r.agency ? ` — ${r.agency}` : ""}`];
    if (r.decision) parts.push(`решение: ${DECISION_RU[r.decision]}`);
    if (r.from && r.to) parts.push(`действует с ${ruDate(r.from)} по ${ruDate(r.to)}${r.to < today ? " (срок истёк)" : ""}`);
    else if (r.from) parts.push(`от ${ruDate(r.from)}, срок действия агентство не указало`);
    let text = parts.join("; ");
    if (s.programmes) text += `. Программных оценок в DEQAR: ${s.programmes}`;
    return {
      field: "qa_result", value: text, as_of: r.from, source_url: url,
      excerpt: excerptOf([r.title, r.agency, r.decision, [r.from, r.to].filter(Boolean).join(" – ")].filter(Boolean).join(" | ")),
      note,
    };
  }
  if (s.programmes && s.latestProgramme) {
    const r = s.latestProgramme;
    const last = [r.agency, r.from ? ruDate(r.from) : null, r.decision ? `решение: ${DECISION_RU[r.decision]}` : null].filter(Boolean).join(", ");
    return {
      field: "qa_result",
      value: `Внешняя оценка программ: ${s.programmes} в DEQAR (положительных: ${s.programmesPositive})${last ? `; последняя — ${last}` : ""}. Институциональной оценки в выгрузке нет`,
      as_of: r.from, source_url: url,
      excerpt: excerptOf([r.title, r.agency, r.decision, r.from].filter(Boolean).join(" | ")),
      note,
    };
  }
  return null;
}

// ── Программы Europass QDR ─────────────────────────────────────────────────

export interface QdrQual { eqf: number | null; isced: string | null; title: string | null }

/** Квалификации набора по идентификатору (Бельгия-Фландрия, Мальта: программа ссылается на квалификацию из другого файла). */
export function qdrQualifications(g: TtlGraph, into = new Map<string, QdrQual>()): Map<string, QdrQual> {
  for (const [, n] of g) {
    if (!typesOf(n).includes("elm:Qualification")) continue;
    const q = qualOf(n);
    if (q.eqf == null) continue;
    for (const idRef of refs(n, "adms:identifier")) {
      const v = val(g.get(idRef), "skos:notation")?.trim();
      if (v) into.set(v, q);
    }
  }
  return into;
}

function qualOf(n: TtlNode | undefined): QdrQual {
  const eqf = Number(/\/eqf\/(\d)$/.exec(val(n, "elm:EQFLevel") ?? "")?.[1] ?? NaN);
  const isced = /\/isced-f\/(\d{2,4})$/.exec(val(n, "elm:ISCEDFCode") ?? "")?.[1] ?? null;
  return { eqf: Number.isFinite(eqf) ? eqf : null, isced, title: textIn(n, "dct:title", ["en"])?.v.trim() || null };
}

/** ISO 639-2/3 (EU authority) → ISO 639-1. */
const LANG2: Record<string, string> = {
  ENG: "en", DEU: "de", FRA: "fr", NLD: "nl", ITA: "it", SPA: "es", POR: "pt", POL: "pl", CES: "cs", SLK: "sk", HUN: "hu", RON: "ro",
  BUL: "bg", ELL: "el", HRV: "hr", SLV: "sl", LIT: "lt", LAV: "lv", EST: "et", FIN: "fi", SWE: "sv", DAN: "da", NOR: "no", NOB: "no",
  ISL: "is", GLE: "ga", MLT: "mt", SRP: "sr", RUS: "ru", TUR: "tr", LTZ: "lb", CAT: "ca", EUS: "eu", GLG: "gl", ALB: "sq", SQI: "sq",
  MKD: "mk", UKR: "uk", CYM: "cy", GER: "de", FRE: "fr", DUT: "nl", GRE: "el", CZE: "cs", SLO: "sk", RUM: "ro", ICE: "is",
};
export const langOf = (iri: string | null | undefined) => LANG2[/\/language\/([A-Z]{3})$/.exec(iri ?? "")?.[1] ?? ""] ?? null;

/** Продолжительность ISO 8601 («P2Y», «P3Y6M», «P268D», «P36M») → месяцы; 0 и непонятное → null. */
export function durationMonths(d: string | null | undefined): number | null {
  const m = /^P(?:(\d+(?:\.\d+)?)Y)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)W)?(?:(\d+(?:\.\d+)?)D)?(?:T.*)?$/.exec((d ?? "").trim());
  if (!m || m[0] === "P") return null;
  const months = Number(m[1] ?? 0) * 12 + Number(m[2] ?? 0) + (Number(m[3] ?? 0) * 7) / 30.44 + Number(m[4] ?? 0) / 30.44;
  const r = Math.round(months);
  return r >= 1 && r <= 120 ? r : null;
}

/** Широкие области ISCED-F 2013 (две первые цифры) — по-русски. */
export const ISCED_F_RU: Record<string, string> = {
  "00": "Общие программы", "01": "Педагогика", "02": "Искусство и гуманитарные науки", "03": "Социальные науки, журналистика и информация",
  "04": "Бизнес, управление и право", "05": "Естественные науки, математика и статистика", "06": "Информационные технологии",
  "07": "Инженерия, производство и строительство", "08": "Сельское хозяйство, лесное и рыбное хозяйство, ветеринария",
  "09": "Здравоохранение и социальная работа", "10": "Услуги",
};

export interface QdrProvider { name: string; names: string[]; host: string | null; ids: string[] }

export interface QdrProgram {
  loId: string;
  title: string;
  titleLocal: string | null;
  eqf: number;
  isced: string | null;
  languages: string[];
  durationMonths: number | null;
  url: string | null;
  provider: QdrProvider;
  faculty: string | null;
}

/** «University of Ljubljana, Faculty of Arts» → вуз «University of Ljubljana», факультет «Faculty of Arts». */
export function splitFaculty(name: string): { base: string; faculty: string | null } {
  const m = /^(.{6,}?),\s*((?:the\s+)?(?:faculty|fakulteta|fakultät|fakultāte|school|academy|akademija|institute|college|department)\b.*)$/i.exec(name.trim());
  return m ? { base: m[1].trim(), faculty: m[2].replace(/\s+/g, " ").trim() } : { base: name.trim(), faculty: null };
}

const GENERIC_URL = /^https?:\/\/(www\.)?europa\.eu\/europass\/?$/i;

/** Программы бакалавриата и магистратуры (EQF 6–7, status «released») из графа странового набора QDR. */
export function qdrPrograms(g: TtlGraph, quals: Map<string, QdrQual> = new Map()): QdrProgram[] {
  const out: QdrProgram[] = [];
  for (const [id, n] of g) {
    if (!typesOf(n).includes("elm:LearningOpportunity") || val(n, "elm:status") !== "released") continue;
    const specId = refs(n, "elm:learningAchievementSpecification")[0];
    const spec = g.get(specId ?? "");
    let q = qualOf(spec);
    if (q.eqf == null) {
      for (const idRef of refs(spec, "adms:identifier")) {
        const hit = quals.get(val(g.get(idRef), "skos:notation")?.trim() ?? "");
        if (hit) { q = { ...hit, title: q.title ?? hit.title }; break; }
      }
    }
    if (q.eqf !== 6 && q.eqf !== 7) continue;
    const en = textIn(n, "dct:title", ["en"]);
    const local = vals(n, "dct:title").find((t) => t.t === "lit" && t.lang && t.lang !== "en" && t.v.trim());
    // Английское название, обрезанное в источнике («… and ...»), хуже полного местного.
    const enCut = en && /(\.\.\.|…)\s*$/.test(en.v) && local ? null : en;
    const title = clip(enCut?.v ?? local?.v ?? en?.v ?? q.title, 300);
    const orgId = refs(n, "elm:providedBy")[0];
    const org = g.get(orgId ?? "");
    const orgName = textIn(org, "rov:legalName", ["en"])?.v.trim();
    if (!title || !orgName) continue;
    const { base, faculty } = splitFaculty(orgName);
    // Варианты для сопоставления: как есть, без факультета, до первой запятой («Trinity College Dublin, University of Dublin»).
    const names = [...new Set([orgName, base, ...vals(org, "rov:legalName").map((t) => t.v.trim()).flatMap((s) => [s, splitFaculty(s).base]), orgName.split(",")[0].trim()].filter((x) => x.length >= 4))];
    const ids = refs(org, "adms:identifier").map((r) => val(g.get(r), "skos:notation")?.trim() ?? "").filter(Boolean);
    const homes = refs(n, "foaf:homepage").map((w) => g.get(w)).filter(Boolean);
    const urlNode = homes.find((w) => langOf(val(w, "dct:language")) === "en") ?? homes[0];
    const url = val(urlNode, "elm:contentUrl");
    const langs = [...new Set([...refs(n, "elm:defaultLanguage"), ...refs(spec, "dct:language")].map(langOf).filter((x): x is string => Boolean(x)))];
    out.push({
      loId: /([0-9a-f-]{36})$/.exec(id)?.[1] ?? id,
      title,
      titleLocal: local && local.v.trim() !== title ? clip(local.v, 300) : null,
      eqf: q.eqf,
      isced: q.isced,
      languages: langs,
      durationMonths: durationMonths(val(n, "elm:duration")),
      url: url && /^https?:\/\//.test(url) && !GENERIC_URL.test(url) ? url : null,
      provider: { name: base, names, host: hostOfOrg(g, org), ids },
      faculty,
    });
  }
  return out;
}

/** Не степень, хотя в названии есть «bachelor/master»: вторые бакалавриаты/магистратуры Фландрии, послевузовские сертификаты, курсы, экзамены мастера. */
const NOT_DEGREE_FIRST = /bachelor-na-bachelor|banaba|master-na-master|manama|post-?\s?gradua(at|te)\s+(certificate|diploma|cert\b)|\bPG\.?\s?(cert|dip)|\bSP\.?\s?cert|lehrgang|zertifikat|weiterbildung|getuigschrift|meisterprüfung|befähigungsprüfung|ausbildung zu/i;
const NOT_DEGREE = /\b(certificate|cert|award|diploma|micro-?credential|module|short course|special purpose|minor|summer school|cpd)\b/i;
const BACHELOR = /bachelor|bakalaur|baccalaur|undergraduate|\bB\.?\s?(A|Sc|Eng|Ed|Comm|Mus|Bus|BS)\b|\bBSc\b|\bLL\.?B\b/i;
const MASTER = /master|magist|postgraduate (studies )?program|\bM\.?\s?(A|Sc|S|Eng|BA|Ed|Phil|Res|Arch|Mus|Litt|BS|FA|PH|Econ)\b|\bMSc\b|\bLL\.?M\b|\bMBA\b/i;

/** Можно ли определить степень только по EQF, если в названии нет «бакалавр/магистр» (зависит от набора страны). */
export type EqfFallback = { 6: boolean; 7: boolean };

/**
 * Уровень программы для каталога: по названию (бакалавр/магистр), иначе — по EQF (6 — бакалавриат, 7 — магистратура), если это
 * разрешено для набора страны (в Латвии и Словении EQF 7 без «магистра» — ординатура и специализации, не магистратура).
 * Сертификаты, «award», дипломы и курсы повышения квалификации того же уровня EQF — не степень: null (не берём).
 */
export function qdrDegree(p: Pick<QdrProgram, "title" | "titleLocal" | "eqf">, fallback: EqfFallback = { 6: true, 7: true }): DegreeLevel | null {
  const t = `${p.title} ${p.titleLocal ?? ""}`;
  if (NOT_DEGREE_FIRST.test(t)) return null;
  if (BACHELOR.test(t)) return "bachelor";
  if (MASTER.test(t)) return "master";
  if (NOT_DEGREE.test(t)) return null;
  if (p.eqf === 6 && fallback[6]) return "bachelor";
  if (p.eqf === 7 && fallback[7]) return "master";
  return null;
}

/** Повторы одной программы (разные наборы, кампусы, годы): один вуз + название + уровень — одна запись. */
export function dedupeQdr<T extends { instKey: string; row: { name: string; degree_level: string } }>(recs: T[]): T[] {
  const seen = new Map<string, T>();
  for (const r of recs) {
    const k = `${r.instKey}|${r.row.name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()}|${r.row.degree_level}`;
    if (!seen.has(k)) seen.set(k, r);
  }
  return [...seen.values()];
}

/** Программа QDR → запись catalog_programs (вуз сопоставляет адаптер по instKey). */
export function qdrProgramRec(p: QdrProgram, o: { sourceId: string; country: string; instKey: string; portal: string | null; fallback?: EqfFallback }): ProgramRec | null {
  const level = qdrDegree(p, o.fallback);
  if (!level) return null;
  // «000» и подобные — код не указан (у Фландрии), а не «общие программы» (0011 и т. п.).
  const field = p.isced && !/^0+$/.test(p.isced) ? ISCED_F_RU[p.isced.slice(0, 2)] ?? null : null;
  return {
    instKey: o.instKey,
    instName: p.provider.name,
    city: null,
    host: p.provider.host,
    row: {
      external_key: `${o.sourceId}:${p.loId}`,
      source_id: o.sourceId,
      institution_name: p.provider.name,
      country_code: o.country,
      city: null,
      name: p.title,
      degree_level: level,
      field,
      languages: p.languages,
      duration_months: p.durationMonths,
      study_mode: null,
      official_url: p.url,
      tuition_min: null,
      tuition_max: null,
      currency: null,
      tuition_note: null,
      academic_year: null,
      extra: {
        eqf: p.eqf,
        isced_f: p.isced,
        title_local: p.titleLocal,
        faculty: p.faculty,
        provider_name: p.provider.names[0] !== p.provider.name ? p.provider.names[0] : undefined,
        portal: o.portal,
      },
    },
  };
}
