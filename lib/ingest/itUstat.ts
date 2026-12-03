// Италия — портал USTAT (Ministero dell'Università e della Ricerca, Ufficio di Statistica): страницы вузов с таблицами
// «Popolazione studentesca», «Personale di Ateneo», «Contribuzione media». Лицензия данных портала — IODL 2.0 с указанием
// источника «MIUR, Ufficio Statistica e Studi». Чистые функции разбора HTML; загрузка и запись — scripts/ingest/itUstat.ts.

import { hostOf } from "./normalize";

const decode = (s: string) =>
  s
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ");
/** Текст ячейки: без подсказок (span с описанием), тегов и лишних пробелов. */
const cell = (s: string) =>
  decode(s.replace(/<span class='table-tooltip[\s\S]*?<\/span><\/span>/g, "").replace(/<span class='table-tooltip[\s\S]*?<\/div><\/span>/g, "").replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();

export type UstatAteneo = { path: string; slug: string; name: string; region: string | null; statale: boolean };

/** Список вузов со страницы /dati/didattica/italia/atenei (вкладка «Istituti»). */
export function ustatList(html: string): UstatAteneo[] {
  const out: UstatAteneo[] = [];
  const re = /<tr><td><a href="(\/dati\/didattica\/italia\/(atenei-(?:non-)?statali)\/([^"]+))">([^<]+)<\/a><\/td><td>([^<]*)<\/td><td>([^<]*)<\/td><\/tr>/g;
  for (const m of html.matchAll(re)) {
    out.push({ path: m[1], slug: m[3], name: decode(m[4]).trim(), region: decode(m[5]).trim() || null, statale: /^statale$/i.test(m[6].trim()) });
  }
  return [...new Map(out.map((a) => [a.path, a])).values()];
}

/** JS-массив после «data:» (строки в двойных кавычках): находим конец по скобкам, убираем висячие запятые. */
export function jsArrayAt(src: string, from: number): string[][] | null {
  const start = src.indexOf("[", from);
  if (start < 0) return null;
  let depth = 0;
  let inStr = false;
  for (let i = start; i < src.length; i++) {
    const ch = src[i];
    if (inStr) {
      if (ch === "\\") i++;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === "[") depth++;
    else if (ch === "]" && --depth === 0) {
      try {
        const v = JSON.parse(src.slice(start, i + 1).replace(/,(\s*\])/g, "$1").replace(/[\n\r\t]/g, " ")) as unknown[];
        return v.filter(Array.isArray).map((row) => (row as unknown[]).map((x) => cell(String(x ?? ""))));
      } catch {
        return null;
      }
    }
  }
  return null;
}

export type UstatTable = { title: string | null; rows: string[][] };
export type UstatPage = { website: string | null; host: string | null; tables: Record<string, UstatTable> };

/** Страница вуза: сайт и таблицы по id (T01-STUD, T02-PERS, T03-DSU…) с заголовком над таблицей. */
export function ustatPage(html: string): UstatPage {
  const site = html.match(/<a href="\s*([^"]+?)\s*"\s+title="Sito web ateneo"/);
  const website = site ? site[1].trim() : null;
  const tables: Record<string, UstatTable> = {};
  for (const m of html.matchAll(/<table id="([A-Z0-9-]+)"/g)) {
    const before = html.slice(Math.max(0, m.index! - 1500), m.index);
    const titles = [...before.matchAll(/<div class="objTitle">([\s\S]*?)<\/div>/g)];
    const dataAt = html.indexOf("data:", m.index);
    const nextTable = html.indexOf("<table id=", m.index! + 10);
    const rows = dataAt > 0 && (nextTable < 0 || dataAt < nextTable) ? jsArrayAt(html, dataAt) : null;
    tables[m[1]] = { title: titles.length ? cell(titles[titles.length - 1][1]) : null, rows: rows ?? [] };
  }
  return { website, host: hostOf(website), tables };
}

const int = (s: string | undefined) => {
  const t = (s ?? "").replace(/\./g, "").replace(",", ".").trim();
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  return Math.round(Number(t));
};
const rowOf = (t: UstatTable | undefined, re: RegExp) => t?.rows.find((r) => re.test(r[0] ?? ""));
const yearIn = (s: string | null | undefined) => s?.match(/(\d{4}\/\d{2,4})|anno (\d{4})/i)?.slice(1).find(Boolean) ?? null;

export type UstatFact = { field: string; value: unknown; unit: string | null; as_of: string | null; note: string };

/** Факты вуза из таблиц страницы. Пустые и нулевые значения не пишем. */
export function ustatFacts(a: Pick<UstatAteneo, "name" | "statale">, p: UstatPage): UstatFact[] {
  const out: UstatFact[] = [];
  const stud = p.tables["T01-STUD"];
  const iscritti = rowOf(stud, /^Iscritti/i);
  const total = int(iscritti?.[1]);
  const intl = int(iscritti?.[3]);
  const year = iscritti?.[4] || null;
  if (total) {
    out.push({ field: "students_total", value: total, unit: null, as_of: year, note: "Iscritti — студенты всех курсов laurea, laurea magistrale и ciclo unico, зачисленные на 31 июля конца учебного года (USTAT)" });
    if (intl != null) {
      out.push({ field: "students_intl", value: intl, unit: null, as_of: year, note: "Studenti internazionali — получили школьный аттестат за рубежом (независимо от гражданства), из числа iscritti (USTAT)" });
      out.push({ field: "intl_share", value: Math.round((intl / total) * 10000) / 10000, unit: null, as_of: year, note: "Доля studenti internazionali среди iscritti — расчёт по двум числам USTAT" });
    }
  }
  const staff = int(rowOf(p.tables["T02-PERS"], /^Personale docente e ricercatore/i)?.[1]);
  if (staff) out.push({ field: "staff_academic", value: staff, unit: null, as_of: yearIn(p.tables["T02-PERS"]?.title), note: "Personale docente e ricercatore — штатные преподаватели, исследователи по срочным контрактам, получатели исследовательских грантов и преподаватели по договору (USTAT)" });
  const fee = int(rowOf(p.tables["T03-DSU"], /^Contribuzione media/i)?.[1]);
  if (fee) out.push({ field: "tuition_avg", value: fee, unit: "EUR", as_of: yearIn(p.tables["T03-DSU"]?.title), note: "Contribuzione media — средняя фактически уплаченная плата студентов курсов laurea в год, без полностью освобождённых и без регионального налога DSU; для иностранцев плата может отличаться (USTAT)" });
  const online = /telematic/i.test(a.name);
  out.push({
    field: "institution_type",
    value: `${a.statale ? "государственный (statale)" : "негосударственный (non statale)"}${online ? ", дистанционный (università telematica)" : ""}`,
    unit: null,
    as_of: null,
    note: "Тип вуза по классификации MUR: statale — государственный, non statale — негосударственный, признанный государством",
  });
  return out;
}
