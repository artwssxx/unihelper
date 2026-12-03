// Таджикистан: план приёма Национального центра тестирования (ntc.tj, PDF «Феҳристи комбинатсияҳои ихтисосҳо» по группам
// специальностей). Таблица: ID | код и специальность | вуз | город | форма | бюджет / платно (сумма в сомони) | язык | мест.
// Ячейки в несколько строк выровнены по вертикали по центру строки таблицы: строки ячейки распределяются по строкам таблицы
// динамическим программированием (центр блока строк ячейки — как можно ближе к строке с ID). Чистые функции, PDF читает адаптер.

import { normName } from "./normalize";
import type { ProgramRec } from "./programs";
import { academicYear } from "./centralAsia";

/** Фрагмент текста страницы PDF: x, y — левый нижний угол (y растёт вверх), w — ширина. */
export interface PdfItem { str: string; x: number; y: number; w: number }

export type TjSection = "he" | "sve" | "creative" | "list" | "toc" | null;

/** Раздел документа по заголовку на странице (или null — заголовка нет, раздел продолжается). */
export function tjSectionOf(items: PdfItem[]): TjSection {
  const t = items.map((i) => i.str).join(" ").replace(/\s+/g, " ").toUpperCase();
  if (/МУНДАРИҶА/.test(t)) return "toc";
  if (/ФЕҲРИСТИ МУАССИСАҲОИ/.test(t)) return "list";
  if (/ЭҶОДӢ ВА МАҲОРАТИ/.test(t)) return "creative";
  if (/МИЁНАИ КАСБӢ ВА НАҚШАИ/.test(t)) return "sve";
  if (/ОЛИИ КАСБӢ ВА НАҚШАИ/.test(t)) return "he";
  return null;
}

const FORM: Record<string, string> = { "рӯзона": "очная", "фосилавӣ": "дистанционная", "ғоибона": "заочная", "шабона": "вечерняя" };
const FORM_RE = /^(рӯзона|фосилавӣ|ғоибона|шабона)/u;
const TYPE_RE = /^(ройгон|пулакӣ)/u;
export const TJ_LANG: Record<string, string> = {
  "тоҷикӣ": "tg", "русӣ": "ru", "англисӣ": "en", "ӯзбекӣ": "uz", "узбекӣ": "uz", "қирғизӣ": "ky", "туркманӣ": "tk", "арабӣ": "ar",
  "олмонӣ": "de", "фаронсавӣ": "fr", "хитоӣ": "zh", "форсӣ": "fa", "туркӣ": "tr", "кореягӣ": "ko",
};
const LANG_RE = new RegExp(`^(${Object.keys(TJ_LANG).join("|")})`, "u");
const isInt = (s: string) => /^\d{1,5}$/.test(s.trim());
/** Начало ячейки специальности: код (цифры, иногда с буквами — «6B06109», через «/» — два кода). */
const CODE_START = /^\d[\dA-ZА-Я]{4,15}(\/\S+)?(\s|$)/u;

/** Строка таблицы плана приёма. */
export interface TjRow {
  id: number;
  code: string;
  specialty: string;
  institution: string;
  city: string | null;
  form: string | null;
  paid: boolean;
  /** Сумма оплаты (сомони); иногда в ячейке две суммы. */
  fees: number[];
  languages: string[];
  quota: number;
  /** Особые экзамены: «(ИЭваММ)» — творческие, «(Г.1)/(Г.2)» — дополнительные профильные. */
  exam: "creative" | "additional" | null;
  /** Номер сноски к сумме оплаты (текст — tjFootnotes). */
  footnote: string | null;
  /** Группа специальностей (файл плана), ставит адаптер: одна программа может быть в нескольких группах. */
  group?: string | null;
}

/** Текст строки ячейки: фрагменты по x, пробел — только если между ними есть зазор («WEB» «-» «дизайн» → «WEB-дизайн»). */
function lineText(items: PdfItem[]): string {
  const s = [...items].sort((a, b) => a.x - b.x);
  let out = "";
  let end = -Infinity;
  for (const i of s) {
    out += (out && i.x - end > 1.5 ? " " : "") + i.str.trim();
    end = i.x + i.w;
  }
  return out.trim();
}

/** Строки текста (по y) одной колонки, сверху вниз. */
function linesOf(items: PdfItem[]): { y: number; text: string }[] {
  const sorted = [...items].sort((a, b) => b.y - a.y);
  const groups: PdfItem[][] = [];
  for (const i of sorted) {
    const g = groups[groups.length - 1];
    // Пометки вроде «(ИЭваММ)» и сноски приподняты на 3–4 pt — это та же строка (межстрочный интервал ≈ 11,5 pt).
    if (g && Math.abs(g[0].y - i.y) <= 4.5) g.push(i);
    else groups.push([i]);
  }
  return groups.map((g) => ({ y: g.reduce((s, i) => s + i.y, 0) / g.length, text: lineText(g) })).filter((l) => l.text);
}

/**
 * Строки колонки → строки таблицы: каждой строке таблицы — подряд идущий (возможно пустой) блок строк, центр блока ближе всего
 * к y строки таблицы. rowsY — сверху вниз (по убыванию y).
 */
export function assignLines(lines: { y: number; text: string }[], rowsY: number[], maxBlock = 6, emptyCost = 6): string[][] {
  const L = lines.length;
  const R = rowsY.length;
  const INF = Number.POSITIVE_INFINITY;
  const f: number[][] = Array.from({ length: L + 1 }, () => new Array<number>(R + 1).fill(INF));
  const from: number[][] = Array.from({ length: L + 1 }, () => new Array<number>(R + 1).fill(-1));
  f[0][0] = 0;
  for (let j = 1; j <= R; j++) {
    for (let i = 0; i <= L; i++) {
      for (let k = i; k >= Math.max(0, i - maxBlock); k--) {
        if (f[k][j - 1] === INF) continue;
        let cost: number;
        if (k === i) cost = emptyCost;
        else {
          let s = 0;
          for (let t = k; t < i; t++) s += lines[t].y;
          cost = Math.abs(s / (i - k) - rowsY[j - 1]);
        }
        if (f[k][j - 1] + cost < f[i][j]) { f[i][j] = f[k][j - 1] + cost; from[i][j] = k; }
      }
    }
  }
  const out: string[][] = Array.from({ length: R }, () => []);
  if (f[L][R] === INF) return out;
  for (let i = L, j = R; j > 0; j--) {
    const k = from[i][j];
    out[j - 1] = lines.slice(k, i).map((l) => l.text);
    i = k;
  }
  return out;
}

const mode = (xs: number[]) => {
  const m = new Map<number, number>();
  for (const x of xs) m.set(Math.round(x), (m.get(Math.round(x)) ?? 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? null;
};

/** Строки таблицы одной страницы раздела «вузы». Пустой массив — на странице нет таблицы или колонки не распознаны. */
export function tjPageRows(items: PdfItem[], problems: string[] = []): TjRow[] {
  const its = items.filter((i) => i.str.trim());
  // Подвал: примечание и номер страницы.
  // Расшифровка сокращений («ДИҚҚАТ! Ихтисораҳо…») под последней таблицей — не данные.
  const legendY = Math.max(-Infinity, ...its.filter((i) => /^(Д?ИҚҚАТ|Ихтисораҳо дар ҷадвал)/u.test(i.str.trim())).map((i) => i.y));
  const body = its.filter((i) => i.y > 72 && i.y > legendY + 2 && !/^(Эзоҳ|Таъкид менамоем)/u.test(i.str.trim()));
  const head = body.find((i) => i.str.trim() === "ID");
  const top = head ? head.y - 12 : Number.POSITIVE_INFINITY;
  const data = body.filter((i) => i.y < top);
  const codeXs = data.filter((i) => CODE_START.test(i.str.trim())).map((i) => i.x);
  const specX = mode(codeXs);
  const formXs = data.filter((i) => FORM_RE.test(i.str.trim())).map((i) => i.x);
  const typeXs = data.filter((i) => TYPE_RE.test(i.str.trim())).map((i) => i.x);
  const langXs = data.filter((i) => LANG_RE.test(i.str.trim())).map((i) => i.x);
  if (specX == null || !formXs.length || !typeXs.length || !langXs.length) return [];
  // Колонки выровнены по левому краю: начало — самое частое x (слово «тоҷикӣ» может встретиться и в названии специальности).
  const formX = mode(formXs)!;
  const typeX = mode(typeXs)!;
  const langX = mode(langXs)!;
  const quotaXs = data.filter((i) => isInt(i.str) && i.x > langX + 10).map((i) => i.x);
  if (!quotaXs.length) return [];
  const quotaX = Math.min(...quotaXs);
  // Город: заголовок «(шаҳр/ноҳия)», иначе самое частое начало фрагментов перед колонкой формы.
  const cityHead = body.find((i) => /шаҳр\/ноҳия/u.test(i.str));
  const between = data.filter((i) => i.x > specX + 120 && i.x < formX - 4 && i.x + i.w < formX);
  const cityX = cityHead ? cityHead.x : (() => {
    const xs = between.map((i) => Math.round(i.x));
    const m = new Map<number, number>();
    for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);
    const peaks = [...m].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([x]) => x);
    return Math.max(...peaks);
  })();
  const instX = mode(between.filter((i) => i.x < cityX - 20).map((i) => i.x));
  if (instX == null) return [];
  const ids = data.filter((i) => isInt(i.str) && i.x < specX - 3).sort((a, b) => b.y - a.y);
  if (!ids.length) return [];
  const rowsY = ids.map((i) => i.y);
  const cols: [number, number][] = [
    [specX - 3, instX - 3], [instX - 3, cityX - 3], [cityX - 3, formX - 3], [formX - 3, typeX - 3], [typeX - 3, langX - 3], [langX - 3, quotaX - 3], [quotaX - 3, Infinity],
  ];
  const cells = cols.map(([a, b]) => assignLines(linesOf(data.filter((i) => i.x >= a && i.x < b && !(isInt(i.str) && i.x < specX - 3))), rowsY));
  const out: TjRow[] = [];
  ids.forEach((idItem, r) => {
    const [spec, inst, city, form, type, lang, quota] = cells.map((c) => c[r].join(" ").replace(/\s+/g, " ").trim());
    // Пометки экзаменов: «(ИЭваММ)» — творческие, «(Г.1)», «(Г.2)» — дополнительные профильные (могут стоять до или после названия).
    const exam = /\(ИЭ\s*ва\s*ММ\)/u.test(spec) ? "creative" : /\(Г\.\s*\d\)/u.test(spec) ? "additional" : null;
    const clean = spec.replace(/\(ИЭ\s*ва\s*ММ\)|\(Г\.\s*\d\)/gu, " ").replace(/\s+/g, " ").trim();
    const pm = /^((?:\([^)]{1,40}\)\s*)*)(\d[\dA-ZА-Я]{4,15}(?:\/\d[\dA-ZА-Я]{4,15})?)\s*-\s*(.+)$/u.exec(clean);
    const sm = pm ? [pm[0], pm[2], `${pm[3]}${pm[1].trim() ? ` ${pm[1].trim()}` : ""}`] : null;
    const qs = quota.match(/\d{1,5}/g);
    const q = qs ? Number(qs[qs.length - 1]) : NaN;
    // Сноска к сумме — надстрочная цифра до или после («пулакӣ (4946)3»).
    const tm = /^(?:(\d)\s+)?(ройгон|пулакӣ)\s*(\([\d\s()]+\))?\s*(\d)?\s*$/u.exec(type);
    const langs = [...new Set(lang.split(/[\s,]+/).map((w) => TJ_LANG[w]).filter(Boolean))];
    if (!sm || !inst || !Number.isFinite(q) || !tm || !langs.length) {
      if (problems.length < 20) problems.push(`ID ${idItem.str}: «${spec.slice(0, 40)}» | «${inst.slice(0, 30)}» | ${type} | ${lang} | ${quota}`);
      return;
    }
    const fm = FORM_RE.exec(form);
    out.push({
      id: Number(idItem.str),
      code: sm[1],
      specialty: sm[2].trim(),
      exam,
      institution: inst,
      city: city || null,
      form: fm ? FORM[fm[1]] : null,
      paid: tm[2] === "пулакӣ",
      // «(7500 (7375))» — две суммы в одной ячейке: берём обе (диапазон).
      fees: (tm[3]?.match(/\d[\d\s]*\d|\d/g) ?? []).map((x) => Number(x.replace(/\s+/g, ""))).filter((x) => x > 0),
      footnote: tm[1] ?? tm[4] ?? null,
      languages: langs,
      quota: q,
    });
  });
  return out;
}

/**
 * Сноски документа (страница с расшифровкой сокращений): строка из одной цифры, за ней текст до следующей такой строки.
 * Например, «1 — в сумму входят общежитие и питание», «3 — сумма указана без обязательных налогов».
 */
export function tjFootnotes(items: PdfItem[]): Record<string, string> {
  // Только страницы с расшифровкой сокращений таблицы (на страницах таблицы одиночных цифр-строк не бывает: в строке с ID есть «мест»).
  if (!items.some((i) => /^(Д?ИҚҚАТ|Ихтисораҳо дар ҷадвал|Г\.\s?[12])/u.test(i.str.trim()))) return {};
  const lines = linesOf(items.filter((i) => i.str.trim()));
  const out: Record<string, string> = {};
  let cur: string | null = null;
  for (const l of lines) {
    // Номер сноски — отдельной строкой или в начале строки (приподнятая цифра попадает в строку текста).
    const m = /^(\d)(?:\s*(\p{Lu}.*))?$/u.exec(l.text);
    if (m) { cur = m[1]; out[cur] = m[2] ?? ""; continue; }
    if (/^(Гурӯҳи ихтисосҳои|Саҳифаи|Эзоҳ)/u.test(l.text)) { cur = null; continue; }
    if (cur) out[cur] = `${out[cur]} ${l.text}`.trim();
  }
  for (const k of Object.keys(out)) if (out[k].length < 30) delete out[k];
  return out;
}

/** Ключ вуза Таджикистана в источнике (у НЦТ нет кодов вузов): нормализованное название. */
export const tjInstKey = (name: string) => normName(name).replace(/\s+/g, "-").slice(0, 120);

const LANG_ORDER = ["tg", "ru", "en", "uz"];

/**
 * Строки плана → программы: одна программа = специальность × вуз × город × форма × язык; бюджетные и платные места —
 * в quota_grant и quota_contract, плата — из платных строк (сомони). footnotes — сноски по группе (файлу): группа → номер → текст.
 */
export function tjPrograms(rows: TjRow[], year: number, footnotes: Record<string, Record<string, string>> = {}): ProgramRec[] {
  const by = new Map<string, TjRow[]>();
  for (const r of rows) {
    const langs = [...r.languages].sort((a, b) => LANG_ORDER.indexOf(a) - LANG_ORDER.indexOf(b));
    const k = [r.code, tjInstKey(r.institution), normName(r.city ?? ""), r.form ?? "", langs.join("+")].join("|");
    by.set(k, [...(by.get(k) ?? []), { ...r, languages: langs }]);
  }
  const out: ProgramRec[] = [];
  for (const [k, g] of by) {
    const r = g[0];
    // Специальность из нескольких групп повторяется в каждом файле с другими ID — места считаем по одной группе (первой).
    const uniq = g.filter((x) => (x.group ?? null) === (r.group ?? null));
    const grant = uniq.filter((x) => !x.paid).reduce((s, x) => s + x.quota, 0);
    const contract = uniq.filter((x) => x.paid).reduce((s, x) => s + x.quota, 0);
    const fees = uniq.filter((x) => x.paid).flatMap((x) => x.fees);
    // Нумерация сносок своя в каждом файле группы.
    const note = uniq.map((x) => (x.footnote ? footnotes[x.group ?? ""]?.[x.footnote] : null)).find(Boolean) ?? null;
    const hash = k.split("|");
    out.push({
      instKey: tjInstKey(r.institution),
      instName: r.institution,
      city: r.city,
      host: null,
      row: {
        external_key: `tj_ntc:${year}:${hash[0]}:${hash[1].slice(0, 60)}:${normName(hash[2]).replace(/\s+/g, "-")}:${hash[3] || "x"}:${hash[4]}`,
        source_id: "tj_ntc",
        institution_name: r.institution,
        country_code: "TJ",
        city: r.city,
        name: `${r.specialty}`.slice(0, 300),
        degree_level: "bachelor",
        field: r.group ?? null,
        languages: r.languages,
        duration_months: null,
        study_mode: r.form,
        official_url: null,
        tuition_min: fees.length ? Math.min(...fees) : null,
        tuition_max: fees.length ? Math.max(...fees) : null,
        currency: fees.length ? "TJS" : null,
        tuition_note: fees.length ? "плата за обучение (платная форма, «пулакӣ») по плану приёма НЦТ, сомони; период в источнике не подписан (обычно — за учебный год), сумма может измениться — сверь с вузом" : null,
        academic_year: academicYear(year),
        extra: {
          session: year,
          code: r.code,
          quota_grant: grant || (contract ? 0 : null),
          quota_contract: contract || (grant ? 0 : null),
          quota_total: grant + contract,
          level_note: "первое высшее образование (бакалавриат или специалитет) на базе 11 классов",
          fee_note_tg: note ? note.slice(0, 400) : undefined,
          extra_exam: uniq.some((x) => x.exam === "creative") ? "творческий экзамен / экзамен на специальные способности" : uniq.some((x) => x.exam === "additional") ? "дополнительные профильные экзамены вуза" : undefined,
          admission: "централизованные вступительные экзамены НЦТ",
        },
      },
    });
  }
  return out;
}
