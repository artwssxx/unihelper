// Узбекистан — официальные источники о вузах и приёме. Чистые функции разбора (с тестами); загрузка и запись —
// scripts/ingest/uzbekistan.ts.
//  • my.uzbmb.uz (Агентство по оценке знаний и навыков, ДТМ; страница «OTM» указана агентством в его реестре открытых
//    данных): вузы и направления бакалавриата — форма и язык обучения, предметы теста, проходные баллы по контракту
//    за прошлые годы, сумма контракта у негосударственных вузов.
//  • stat.edu.uz (Минвуз, HEMIS): официальный список вузов (код, ИНН, форма собственности, район) и «паспорт» вуза.
//  • jdpu.uz: квоты и проходные баллы на сайте одного вуза (Джизакский педагогический).
// Людей не берём: ни ФИО ректоров, ни телефонов, ни почты.

import type { FactDraft } from "./factDraft";
import { hostOf, normName } from "./normalize";
import type { DegreeLevel, ProgramRec } from "./programs";

// ── Общее ───────────────────────────────────────────────────────────────────

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

/** Текст из фрагмента HTML: без комментариев и тегов, сущности раскрыты, пробелы схлопнуты. */
export function htmlText(s: string): string {
  return s
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) =>
      e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENT[e.toLowerCase()] ?? m,
    )
    .replace(/\s+/g, " ")
    .trim();
}

/** Апострофы узбекской латиницы (ʻ ʼ ‘ ’ ' ` ´) пишут по-разному — для сравнения убираем все. */
const APOS = /[ʻʼʽ‘’'`´ʹ]/g;

/**
 * Ключ названия вуза на узбекском (латиница): апострофы и кавычки убраны, частые опечатки выправлены.
 * «O‘zbekiston Milliy universiteti» и «Oʻzbekiston milliy universiteti» → «ozbekiston milliy universiteti».
 */
export function uzKey(name: string): string {
  return normName(name.replace(APOS, ""))
    .replace(/\b(?:univeristeti|universitet|university)\b/g, "universiteti")
    .replace(/\b(?:institut|institute)\b/g, "instituti")
    .replace(/\bfilliali\b/g, "filiali")
    .replace(/\bfakultet\b/g, "fakulteti");
}

/** Ключ без почётной части «… nomidagi» / «… nomli» в начале: «Mirzo Ulug‘bek nomidagi O‘zbekiston Milliy universiteti» → «ozbekiston milliy universiteti». */
export function uzCoreKey(name: string): string {
  const k = uzKey(name);
  const m = /\b(?:nomidagi|nomli)\b\s+(.+)$/.exec(k);
  return m ? m[1] : k;
}

const tokens = (k: string) => new Set(k.split(" ").filter((t) => t.length > 1));

/** Сходство наборов слов (Жаккар), 0..1. */
export function tokenSimilarity(a: string, b: string): number {
  const x = tokens(a);
  const y = tokens(b);
  if (!x.size || !y.size) return 0;
  let both = 0;
  for (const t of x) if (y.has(t)) both++;
  return both / (x.size + y.size - both);
}

/** Число из ячейки: «127.60», «28 500 000», «-», «Mavjud emas» → число или null. */
export function cellNumber(s: string | null | undefined): number | null {
  const t = (s ?? "").replace(/[\s ]/g, "").replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** Балл для текста: 66.3 → «66,3». */
export const scoreText = (n: number) => String(Math.round(n * 100) / 100).replace(".", ",");

// ── Города ──────────────────────────────────────────────────────────────────

/** Узбекское название города → как в ROR (латиница, привычная форма); остальные — как есть, с заглавной. */
const CITY: Record<string, string> = {
  toshkent: "Tashkent", samarqand: "Samarkand", buxoro: "Bukhara", andijon: "Andijan", namangan: "Namangan", qarshi: "Qarshi",
  urganch: "Urgench", fargona: "Fergana", nukus: "Nukus", termiz: "Termez", qoqon: "Kokand", chirchiq: "Chirchiq", jizzax: "Jizzakh",
  navoiy: "Navoiy", shahrisabz: "Shahrisabz", denov: "Denov", guliston: "Guliston", olmaliq: "Olmaliq", xiva: "Khiva",
  kattaqorgon: "Kattakurgan", margilon: "Margilan", angren: "Angren", zarafshon: "Zarafshan", nurafshon: "Nurafshon",
  yangiyer: "Yangiyer", chimboy: "Chimbay", qongirot: "Kungrad", tortkol: "Turtkul", urgut: "Urgut", bekobod: "Bekabad",
  ohangaron: "Akhangaran", kogon: "Kagan", xonobod: "Khanabad", gijduvon: "Gijduvan", asaka: "Asaka", sirdaryo: "Sirdaryo",
};

export function cityName(uz: string): string {
  const k = uzKey(uz).replace(/\s+/g, "");
  if (CITY[k]) return CITY[k];
  const s = uz.replace(APOS, "’").trim();
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}

/** Город из адреса «O‘zbekiston Respublikasi, Andijon shahar, Universitet ko‘chasi 129-uy» или района HEMIS «Andijon shahri». */
export function cityOf(address: string | null | undefined, region?: string | null): string | null {
  const m = /([\p{L}ʻʼ‘’'`-]+)\s+(?:shahar|shahri|şahar|şahri|sh\.)(?=$|[\s,.])/iu.exec(address ?? "");
  if (m && !/^(?:respublikasi|viloyati)$/i.test(m[1])) return cityName(m[1]);
  if (region && /^toshkent shahri$/i.test(region.trim())) return "Tashkent";
  return null;
}

// ── my.uzbmb.uz: список вузов ───────────────────────────────────────────────

export interface UzbmbUni {
  /** ID вуза в системе агентства (адрес /university-about-direction/<id>). */
  id: string;
  region: string | null;
  name: string;
  /** Davlat — государственный, Nodavlat — негосударственный. */
  ownership: string | null;
}

/** Страница /university/1: вкладки регионов и карточки вузов (на любом языке интерфейса). */
export function parseUzbmbList(html: string): UzbmbUni[] {
  const tabName = new Map<string, string>();
  for (const m of html.matchAll(/data-id="(bd-university-tab\d+)"[^>]*>\s*([^<]+?)\s*<\/div>/g)) tabName.set(m[1], htmlText(m[2]));
  const parts = html.split(/<div class="bd-university-tab-content[^"]*"\s+data-id="([^"]+)">/);
  const out: UzbmbUni[] = [];
  const seen = new Set<string>();
  for (let i = 1; i < parts.length; i += 2) {
    const region = tabName.get(parts[i]) ?? null;
    for (const m of parts[i + 1].matchAll(/<a href="\/university-about-direction\/(\d+)"[\s\S]*?<span>[\s\S]*?<\/span>\s*<span>([\s\S]*?)<\/span>([\s\S]*?)<\/a>/g)) {
      if (seen.has(m[1])) continue;
      seen.add(m[1]);
      const badge = /<small[^>]*badge[^>]*>([\s\S]*?)<\/small>/.exec(m[3]);
      out.push({ id: m[1], region, name: htmlText(m[2]), ownership: badge ? htmlText(badge[1]) : null });
    }
  }
  return out;
}

// ── my.uzbmb.uz: страница направлений вуза ──────────────────────────────────

export interface UzbmbScore {
  year: number;
  grant: number | null;
  contract: number | null;
}

export interface UzbmbCard {
  /** data-key карточки — ID направления (вуз × направление × форма × язык) в системе агентства. */
  key: string;
  name: string;
  form: string;
  lang: string;
  /** Сумма контракта, сум; у государственных вузов сайт её не показывает. */
  fee: number | null;
  /** «Mavjud emas» в колонке гранта — грантовых мест на этой форме нет. */
  grantAvailable: boolean | null;
  grantCount: number | null;
  contractCount: number | null;
  subjects: string[];
  scores: UzbmbScore[];
}

export interface UzbmbPage {
  name: string | null;
  website: string | null;
  address: string | null;
  cards: UzbmbCard[];
  hasNext: boolean;
}

function scoreRows(block: string, kind: "Grand" | "Kontrakt"): Map<number, number | null> {
  const out = new Map<number, number | null>();
  const re = new RegExp(`<div class="bd-accordion-table-body[^"]*">\\s*<div><span>O.tish bali</span>\\s*${kind}\\s*</div>([\\s\\S]*?)</div>\\s*(?=<div class="bd-accordion-table-body|</div>)`, "u");
  const m = re.exec(block);
  if (!m) return out;
  for (const y of m[1].matchAll(/<span>\s*(\d{4})\s*<\/span>\s*([\d.,]*)/g)) {
    const v = cellNumber(y[2]);
    out.set(Number(y[1]), v != null && v > 0 ? v : null);
  }
  return out;
}

/** Колонка таблицы по подписи «<span>Kontrakt miqdori</span>значение». */
function col(block: string, label: string): string | null {
  const m = new RegExp(`<span>\\s*${label}\\s*</span>([\\s\\S]*?)</div>`).exec(block);
  return m ? htmlText(m[1]) : null;
}

export function parseUzbmbCard(chunk: string): UzbmbCard | null {
  const key = /^\s*data-key="(\d+)"/.exec(chunk)?.[1];
  const head = /<button class="accordion-button[^>]*>\s*<div>\s*<div>([\s\S]*?)<\/div>\s*<div>\s*<span>([\s\S]*?)<\/span>\s*<span>([\s\S]*?)<\/span>/.exec(chunk);
  if (!key || !head) return null;
  const body = chunk.replace(/<!--[\s\S]*?-->/g, "");
  // Первая таблица карточки (контракт, грант, предметы) — до блока проходных баллов.
  const start = body.indexOf('<div class="bd-accordion-table-body">');
  const end = body.indexOf("d-grid gap-2 mt-1", start);
  const cols = start < 0 ? "" : body.slice(start, end < 0 ? undefined : end);
  // Вторая колонка — грант: «Grand soni» + число или «-», либо «Mavjud emas».
  const cells = [...cols.matchAll(/<div class="col">([\s\S]*?)<\/div>/g)].map((m) => m[1]);
  const grantCell = htmlText((cells[1] ?? "").replace(/<span>[\s\S]*?<\/span>/, (s) => (/Grand soni/i.test(s) ? "" : s)));
  const grantAvailable = /mavjud emas/i.test(grantCell) ? false : /-|\d/.test(grantCell) ? true : null;
  const grants = scoreRows(body, "Grand");
  const contracts = scoreRows(body, "Kontrakt");
  const years = [...new Set([...grants.keys(), ...contracts.keys()])].sort((a, b) => b - a);
  return {
    key,
    name: htmlText(head[1]),
    form: htmlText(head[2]),
    lang: htmlText(head[3]),
    fee: cellNumber(col(cols, "Kontrakt miqdori")),
    grantAvailable,
    grantCount: grantAvailable === false ? null : cellNumber(grantCell),
    contractCount: cellNumber(col(cols, "Kontrakt soni")),
    subjects: [col(cols, "Fan 1"), col(cols, "Fan 2")].filter((s): s is string => Boolean(s && s !== "-")),
    scores: years.map((year) => ({ year, grant: grants.get(year) ?? null, contract: contracts.get(year) ?? null })),
  };
}

export function parseUzbmbPage(html: string): UzbmbPage {
  const contact = /<div class="bd-about-university-contact">([\s\S]*?)<\/div>/.exec(html)?.[1] ?? "";
  const spans = [...contact.matchAll(/<span>([\s\S]*?)<\/span>/g)].map((m) => htmlText(m[1]));
  const web = spans.find((s) => /^Web sayt:|^Веб[- ]сайт:/i.test(s))?.replace(/^[^:]+:\s*/, "") ?? null;
  const address = spans.find((s) => !/^[^:]{2,20}:/.test(s)) ?? null;
  const cards = html.split('<div class="card_box"').slice(1).map(parseUzbmbCard).filter((c): c is UzbmbCard => c !== null);
  const next = /<li class="page-item page-next( disabled)?"/.exec(html);
  return {
    name: htmlText(/<h1>([\s\S]*?)<\/h1>/.exec(html)?.[1] ?? "") || null,
    website: web && hostOf(web) ? web : null,
    address: address || null,
    cards,
    hasNext: Boolean(next && !next[1]),
  };
}

/** Русские названия направлений с той же страницы в русском интерфейсе: data-key → название. */
export function uzbmbNames(html: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const chunk of html.split('<div class="card_box"').slice(1)) {
    const c = parseUzbmbCard(chunk);
    if (c) out.set(c.key, c.name);
  }
  return out;
}

const LANG: [RegExp, string][] = [
  [/^o.?zbek/i, "uz"], [/^rus/i, "ru"], [/^qoraqalpoq/i, "kaa"], [/^tojik/i, "tg"], [/^qozoq/i, "kk"], [/^turkman/i, "tk"],
  [/^qirg.?iz/i, "ky"], [/^ingliz/i, "en"], [/^nemis/i, "de"], [/^fransuz/i, "fr"], [/^koreys/i, "ko"], [/^yapon/i, "ja"],
  [/^xitoy/i, "zh"], [/^arab/i, "ar"], [/^turk(?!man)/i, "tr"],
];

/** Язык обучения по подписи сайта: «O‘zbekcha» → uz, «Ingliz tili» → en. */
export function uzbmbLanguage(label: string): string | null {
  const s = label.replace(APOS, "").trim();
  return LANG.find(([re]) => re.test(s))?.[1] ?? null;
}

const LANG_RU: Record<string, string> = { uz: "узбекский", ru: "русский", kaa: "каракалпакский", tg: "таджикский", kk: "казахский", tk: "туркменский", ky: "киргизский", en: "английский", de: "немецкий", fr: "французский", ko: "корейский", ja: "японский", zh: "китайский", ar: "арабский", tr: "турецкий" };

/** Форма обучения → подпись для study_mode и уровень (форма «Magistratura» — магистратура). */
export function uzbmbForm(label: string): { mode: string | null; level: DegreeLevel } {
  const s = label.replace(APOS, "").trim().toLowerCase();
  if (s === "kunduzgi") return { mode: "очная", level: "bachelor" };
  if (s === "sirtqi") return { mode: "заочная", level: "bachelor" };
  if (s === "kechki") return { mode: "вечерняя", level: "bachelor" };
  if (s === "masofaviy") return { mode: "дистанционная", level: "bachelor" };
  if (s === "maxsus sirtqi") return { mode: "специальная заочная", level: "bachelor" };
  if (s === "part-time") return { mode: "part-time", level: "bachelor" };
  if (s === "magistratura") return { mode: null, level: "master" };
  return { mode: label.trim() || null, level: "bachelor" };
}

export const UZBMB_SOURCE = "uzbmb_otm";
export const UZBMB_BASE = "https://my.uzbmb.uz";
const CREATIVE = /ijodiy imtihon/i;

export interface UzbmbUniInfo extends UzbmbUni {
  website: string | null;
  address: string | null;
  /** Город (по адресу на сайте агентства или району HEMIS). */
  city: string | null;
}

/** Направление → строка catalog_programs. Проходной балл по гранту сайт скрывает (0) — такие не пишем. */
export function uzbmbProgram(card: UzbmbCard, uni: UzbmbUniInfo, nameRu: string | null, retrieved: string): ProgramRec | null {
  if (!card.name) return null;
  const form = uzbmbForm(card.form);
  const lang = uzbmbLanguage(card.lang);
  const withScore = card.scores.filter((s) => s.contract != null || s.grant != null);
  const latest = withScore[0] ?? null;
  const url = `${UZBMB_BASE}/university-about-direction/${uni.id}`;
  return {
    instKey: uni.id,
    instName: uni.name,
    city: uni.city,
    host: hostOf(uni.website),
    row: {
      external_key: `${UZBMB_SOURCE}:${card.key}`,
      source_id: UZBMB_SOURCE,
      institution_name: uni.name,
      country_code: "UZ",
      city: uni.city,
      name: card.name.slice(0, 300),
      degree_level: form.level,
      field: null,
      languages: lang ? [lang] : [],
      duration_months: null,
      study_mode: form.mode,
      official_url: url,
      tuition_min: card.fee,
      tuition_max: card.fee,
      currency: card.fee != null ? "UZS" : null,
      tuition_note: card.fee != null ? "контракт за год (сумма на сайте агентства my.uzbmb.uz)" : null,
      academic_year: latest ? `${latest.year}/${String(latest.year + 1).slice(2)}` : null,
      extra: {
        session: latest?.year ?? null,
        name_uz: card.name,
        name_ru: nameRu && nameRu !== card.name ? nameRu : undefined,
        form_uz: card.form,
        language_uz: card.lang,
        exam_subjects: card.subjects.length ? card.subjects : undefined,
        creative_exam: card.subjects.some((s) => CREATIVE.test(s)) || undefined,
        passing_score_contract: latest?.contract ?? undefined,
        passing_score_grant: latest?.grant ?? undefined,
        passing_scores: withScore.length ? withScore : undefined,
        quota_grant: card.grantCount ?? undefined,
        quota_contract: card.contractCount ?? undefined,
        grant_places: card.grantAvailable === false ? false : undefined,
        ownership: uni.ownership,
        region: uni.region,
        uzbmb_university_id: uni.id,
        direction_id: card.key,
        retrieved,
        score_note: "Проходной балл — минимальный балл теста ДТМ, с которым приняли на контракт в этом году (сводная таблица агентства, без данных абитуриентов).",
      },
    },
  };
}

/** Факты вуза по его направлениям: число направлений, самый низкий проходной балл, диапазон контракта, языки. */
export function uzbmbInstitutionFacts(cards: UzbmbCard[], uni: { id: string }, asOf: string): FactDraft[] {
  const url = `${UZBMB_BASE}/university-about-direction/${uni.id}`;
  const bachelor = cards.filter((c) => uzbmbForm(c.form).level === "bachelor");
  const out: FactDraft[] = [];
  const names = new Set(bachelor.map((c) => uzKey(c.name)));
  if (names.size) {
    out.push({ field: "programs_count", value: names.size, as_of: asOf, source_url: url, note: "Направлений бакалавриата в системе приёма агентства (одно направление на разных формах и языках считается один раз)." });
  }
  // Самый низкий проходной балл по контракту за последний год с баллами (очная форма, если есть).
  const year = Math.max(0, ...bachelor.flatMap((c) => c.scores.filter((s) => s.contract != null).map((s) => s.year)));
  if (year) {
    const at = (c: UzbmbCard) => c.scores.find((s) => s.year === year)?.contract ?? null;
    const day = bachelor.filter((c) => uzbmbForm(c.form).mode === "очная" && at(c) != null);
    const pool = day.length ? day : bachelor.filter((c) => at(c) != null);
    const min = Math.min(...pool.map((c) => at(c)!));
    out.push({
      field: "passing_score_min",
      value: `${scoreText(min)} балла ДТМ (контракт${day.length ? ", очная форма" : ""}, приём ${year})`,
      as_of: String(year),
      source_url: url,
      note: "Самый низкий проходной балл по контракту среди направлений вуза в этом году (по сводной таблице агентства); на популярные направления балл выше.",
    });
  }
  const fees = bachelor.map((c) => c.fee).filter((f): f is number => f != null && f > 0);
  if (fees.length) {
    out.push({ field: "contract_fee", value: { min: Math.min(...fees), max: Math.max(...fees) }, unit: "UZS", as_of: asOf, source_url: url, note: "Плата по контракту за год по направлениям бакалавриата (суммы на сайте агентства на дату выгрузки)." });
  }
  const langs = [...new Set(bachelor.map((c) => uzbmbLanguage(c.lang)).filter((l): l is string => Boolean(l)))];
  if (langs.length) {
    out.push({ field: "language_of_instruction", value: langs.map((l) => LANG_RU[l] ?? l).join(", "), as_of: asOf, source_url: url, note: "Языки обучения на направлениях бакалавриата в системе приёма агентства." });
  }
  return out;
}

// ── stat.edu.uz (HEMIS) ─────────────────────────────────────────────────────

export const STAT_SOURCE = "uz_stat_edu";
export const STAT_BASE = "https://stat.edu.uz";

export interface HemisUni {
  code: string;
  name: string;
  tin: string | null;
  ownership: string | null;
  district: string | null;
  region: string | null;
}

export function parseHemisList(json: unknown): HemisUni[] {
  if (!Array.isArray(json)) return [];
  const out: HemisUni[] = [];
  for (const r of json as Record<string, unknown>[]) {
    const code = typeof r.code === "string" || typeof r.code === "number" ? String(r.code).trim() : "";
    const name = typeof r.name === "string" ? r.name.replace(/\s+/g, " ").trim() : "";
    if (!code || !name) continue;
    const s = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
    out.push({ code, name, tin: s(r.tin), ownership: s(r.ownership), district: s(r.district), region: s(r.region) });
  }
  return out;
}

const OWNERSHIP: Record<string, string> = { davlat: "государственный", nodavlat: "негосударственный", xorijiy: "иностранный (филиал или совместный вуз)" };
const UNI_TYPE: Record<string, string> = {
  universitet: "Университет", institut: "Институт", akademiya: "Академия", konservatoriya: "Консерватория", filial: "Филиал",
  fakultet: "Факультет", markaz: "Центр", maktab: "Высшая школа", "oliy maktab": "Высшая школа", kollej: "Колледж",
};

/** «Universitet» + «Davlat» → «Университет, государственный». */
export function institutionType(type: string | null | undefined, ownership: string | null | undefined): string | null {
  const t = type ? UNI_TYPE[normName(type.replace(APOS, ""))] ?? type.trim() : null;
  const o = ownership ? OWNERSHIP[uzKey(ownership)] ?? ownership.trim() : null;
  return [t, o].filter(Boolean).join(", ") || null;
}

type Passport = {
  generalInfo?: { universityType?: string | null; ownership?: string | null; universityUrl?: string | null; address?: string | null };
  nqaae?: {
    accreditationStatus?: string | null; accreditationStatusText?: string | null; establishedYear?: number | string | null;
    certificateNumber?: string | null; certificateValidUntil?: string | null; ottCategory?: string | null;
  } | null;
  students?: { totalCount?: number | null; foreignCount?: number | null } | null;
  studentsByEducationType?: { name?: string; count?: number }[] | null;
  teachers?: { totalCount?: number | null } | null;
};

const posInt = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v > 0 ? v : null);

/** Сайт вуза из паспорта (если указан). */
export function passportWebsite(p: unknown): string | null {
  const u = (p as Passport | null)?.generalInfo?.universityUrl;
  if (typeof u !== "string" || !hostOf(u)) return null;
  return /^https?:\/\//i.test(u.trim()) ? u.trim() : `https://${u.trim()}`;
}

/** Год основания из блока аккредитации паспорта (если есть). */
export function passportFounded(p: unknown): number | null {
  const y = Number((p as Passport | null)?.nqaae?.establishedYear);
  return Number.isInteger(y) && y >= 1800 && y <= 2100 ? y : null;
}

/** Паспорт вуза HEMIS → факты: студенты (всего, бакалавриат, иностранцы), преподаватели, тип, год основания, аккредитация. */
export function passportFacts(p: unknown, code: string, asOf: string): FactDraft[] {
  const d = p as Passport | null;
  if (!d || typeof d !== "object") return [];
  const url = `${STAT_BASE}/higher-edu/universities/${code}/passport`;
  const base = { as_of: asOf, source_url: url };
  const out: FactDraft[] = [];
  const total = posInt(d.students?.totalCount);
  if (total) out.push({ ...base, field: "students_total", value: total, note: "Студенты вуза в HEMIS на дату выгрузки (все уровни и формы обучения)." });
  const bach = posInt(d.studentsByEducationType?.find((x) => /^bakalavr/i.test(x.name ?? ""))?.count);
  if (bach) out.push({ ...base, field: "students_undergrad", value: bach, note: "Студенты бакалавриата в HEMIS на дату выгрузки." });
  const foreign = typeof d.students?.foreignCount === "number" && d.students.foreignCount >= 0 ? d.students.foreignCount : null;
  if (foreign != null && total) {
    out.push({ ...base, field: "students_intl", value: foreign, note: "Иностранные граждане среди студентов в HEMIS на дату выгрузки." });
    out.push({ ...base, field: "intl_share", value: Math.round((foreign / total) * 10000) / 10000, note: "Доля иностранных граждан среди студентов (HEMIS, на дату выгрузки)." });
  }
  const staff = posInt(d.teachers?.totalCount);
  if (staff) out.push({ ...base, field: "staff_academic", value: staff, note: "Преподаватели вуза, учтённые в HEMIS на дату выгрузки." });
  const type = institutionType(d.generalInfo?.universityType, d.generalInfo?.ownership);
  if (type) out.push({ ...base, field: "institution_type", value: type, note: "Тип и форма собственности по данным Минвуза (HEMIS)." });
  const founded = passportFounded(d);
  if (founded) out.push({ ...base, field: "founded", value: founded, note: "Год основания из сведений об аккредитации (NQAAE) в паспорте вуза." });
  const q = d.nqaae;
  if (q && (q.accreditationStatusText || q.accreditationStatus)) {
    const parts = [String(q.accreditationStatusText ?? q.accreditationStatus).trim()];
    if (q.certificateNumber) parts.push(`свидетельство ${String(q.certificateNumber).trim()}`);
    if (q.certificateValidUntil) parts.push(`действует до ${String(q.certificateValidUntil).trim()}`);
    if (q.ottCategory) parts.push(`категория вуза: ${String(q.ottCategory).trim()}`);
    out.push({ ...base, field: "qa_result", value: `Аккредитация NQAAE: ${parts.join("; ")}`, note: "Государственная аккредитация вуза (NQAAE) по паспорту вуза в HEMIS." });
  }
  return out;
}

/** Город вуза HEMIS по району: «Andijon shahri» → Andijan; районы Ташкента → Tashkent. */
export function hemisCity(u: Pick<HemisUni, "district" | "region">): string | null {
  return cityOf(u.district, u.region);
}

// ── Сопоставление списков агентства и Минвуза ───────────────────────────────

const PART = /\b(?:fakulteti|fakultet|filiali|kampusi|manzili)\b/;

/** «Toshkent moliya instituti Andijon fakulteti» → «toshkent moliya instituti» (головной вуз); иначе null. */
export function parentKey(name: string): string | null {
  const k = uzKey(name);
  if (!/\bfakulteti\b/.test(k)) return null;
  const m = /^(.+?\b(?:universiteti|instituti|akademiyasi))\b/.exec(k);
  return m ? m[1] : null;
}

export type Crosswalk = { code: string; by: "manual" | "name" | "core" | "code" | "similar" | "parent" };

/** Ручная таблица «ID агентства → код HEMIS» (data/catalog/uzbekistan/uzbmb_hemis.json); parent — программы головного вуза. */
export type ManualCrosswalk = Record<string, { code: string; parent?: boolean; note?: string }>;

/**
 * Вуз агентства → код HEMIS: ручная таблица; точное совпадение ключа названия (в том же регионе, если кандидатов
 * несколько); без «… nomidagi»; тот же код в том же регионе при хоть сколько-то похожем названии (≥ 0,25 — коды
 * старых государственных вузов в обеих системах из одного классификатора, а названия меняются при переименовании);
 * факультет → головной вуз; похожий набор слов в том же регионе (≥ 0,75, единственный лучший).
 */
export function crosswalkUzbmb(unis: UzbmbUni[], hemis: HemisUni[], manual: ManualCrosswalk = {}): Map<string, Crosswalk> {
  const byKey = new Map<string, HemisUni[]>();
  const byCore = new Map<string, HemisUni[]>();
  const push = (m: Map<string, HemisUni[]>, k: string, h: HemisUni) => m.set(k, [...(m.get(k) ?? []), h]);
  for (const h of hemis) {
    push(byKey, uzKey(h.name), h);
    push(byCore, uzCoreKey(h.name), h);
  }
  const region = (r: string | null) => uzKey(r ?? "").replace(/\bresp\b/, "respublikasi");
  const one = (cands: HemisUni[] | undefined, reg: string | null) => {
    if (!cands?.length) return null;
    if (cands.length === 1) return cands[0];
    const same = cands.filter((h) => region(h.region) === region(reg));
    return same.length === 1 ? same[0] : null;
  };
  const out = new Map<string, Crosswalk>();
  const byCode = new Map(hemis.map((h) => [h.code, h]));
  for (const u of unis) {
    const m = manual[u.id];
    if (m && byCode.has(m.code)) { out.set(u.id, { code: m.code, by: m.parent ? "parent" : "manual" }); continue; }
    const exact = one(byKey.get(uzKey(u.name)), u.region);
    if (exact) { out.set(u.id, { code: exact.code, by: "name" }); continue; }
    const core = one(byCore.get(uzCoreKey(u.name)), u.region);
    if (core) { out.set(u.id, { code: core.code, by: "core" }); continue; }
    const same = byCode.get(u.id);
    if (same && region(same.region) === region(u.region) && tokenSimilarity(uzCoreKey(u.name), uzCoreKey(same.name)) >= 0.25) { out.set(u.id, { code: same.code, by: "code" }); continue; }
    const parent = parentKey(u.name);
    if (parent) {
      const p = one(byKey.get(parent), null) ?? one(byCore.get(parent), null);
      if (p) { out.set(u.id, { code: p.code, by: "parent" }); continue; }
    }
    const k = uzCoreKey(u.name);
    const isPart = PART.test(uzKey(u.name));
    const scored = hemis
      .filter((h) => region(h.region) === region(u.region) && PART.test(uzKey(h.name)) === isPart)
      .map((h) => ({ h, s: tokenSimilarity(k, uzCoreKey(h.name)) }))
      .sort((a, b) => b.s - a.s);
    if (scored[0] && scored[0].s >= 0.75 && (!scored[1] || scored[1].s < scored[0].s)) out.set(u.id, { code: scored[0].h.code, by: "similar" });
  }
  return out;
}

// ── jdpu.uz: квоты и проходные баллы на сайте вуза ──────────────────────────

export interface JdpuRow {
  code: string;
  name: string;
  form: string;
  lang: string;
  quota: number | null;
  score: number | null;
}

/**
 * Таблица «O‘tish ballari to‘g‘risida ma’lumot»: строка направления (№, шифр, название, язык, квота, балл) и строки
 * других языков того же направления (язык, квота, балл); заголовки «Kunduzgi» / «Sirtqi» меняют форму обучения.
 */
export function parseJdpuScores(html: string): JdpuRow[] {
  const table = /<table[\s\S]*?<\/table>/.exec(html)?.[0] ?? "";
  const out: JdpuRow[] = [];
  let form = "";
  let cur: { code: string; name: string } | null = null;
  for (const tr of table.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
    const cells = [...tr[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map((m) => htmlText(m[1]));
    if (!cells.length) continue;
    if (cells.length === 1 || (cells.filter(Boolean).length === 1 && !/^\d+$/.test(cells[0]))) {
      const t = cells.find(Boolean) ?? "";
      if (/kunduzgi|sirtqi|kechki|masofaviy|full-time|part-time|evening/i.test(t)) form = t;
      continue;
    }
    if (cells.length >= 6 && /^\d{8}$/.test(cells[1])) {
      cur = { code: cells[1], name: cells[2] };
      out.push({ ...cur, form, lang: cells[3], quota: cellNumber(cells[4]), score: cellNumber(cells[5]) });
    } else if (cur && cells.length >= 3 && cellNumber(cells[cells.length - 2]) != null) {
      out.push({ ...cur, form, lang: cells[cells.length - 3], quota: cellNumber(cells[cells.length - 2]), score: cellNumber(cells[cells.length - 1]) });
    }
  }
  return out.filter((r) => r.name && (r.quota != null || r.score != null));
}
