// Открытые данные Азии (адаптер asia_open): общее для Тайваня, Японии, Индонезии и Таиланда — запись вуза из источника,
// сопоставление с каталогом (домен → название → местные варианты названия → единственный вуз на регистрируемом домене),
// группы направлений ISCED-F 2013 и разбор чисел. Чистые функции с тестами; запись — в scripts/ingest/asiaOpen.ts.

import { matchInstitution, type InstIndex } from "./match";
import { baseDomain, hostOf, normName } from "./normalize";
import { sharedStrings, sheetRows, unzip } from "./xlsxSheet";

/** Вуз из национальной выгрузки (ключ — его ID в источнике). */
export interface AsiaInst {
  key: string;
  /** Название, как в источнике (местный язык). */
  name: string;
  /** Язык названия для синонима (zh, ja, id, th). */
  lang: string;
  city: string | null;
  host: string | null;
  website: string | null;
  /** Другие написания для сопоставления (台/臺, без «公立» и т. п.) — синонимами не пишутся. */
  altNames: string[];
  /** Размер (студенты/программы) — при дублях остаётся крупнейший. */
  size: number | null;
  /** Можно создать в каталоге, если не нашли (только вузы с сайтом и программами от бакалавриата). */
  create: boolean;
  established?: number | null;
}

/** Сайт из выгрузки → хост: пробелы, «https://.site», точка в конце, несколько адресов через пробел/запятую. */
export function cleanHost(url: unknown): string | null {
  if (typeof url !== "string") return null;
  const first = url.trim().split(/[\s,;]+/)[0] ?? "";
  const s = first.replace(/^([a-z]+:\/\/)\.+/i, "$1").replace(/^\.+/, "").replace(/\.+(?=\/|$)/, "");
  return hostOf(s);
}

export type AsiaMatch = { id: string; by: "host" | "domain" | "name" | "alt" | "base" };

/**
 * Вуз каталога для записи: как matchInstitution (сайт, общий домен с тем же названием, название), затем другие написания
 * названия и, по флагу baseDomain, единственный вуз на том же академическом домене (у ROR бывает «english.tku.edu.tw» вместо
 * «www.tku.edu.tw»). Флаг — только для источников, где у каждого вуза свой домен: в Индонезии под одним доменом фонда бывают разные вузы.
 */
export function matchAsia(idx: InstIndex, rec: Pick<AsiaInst, "host" | "name" | "city" | "altNames">, opts: { baseDomain?: boolean } = {}): AsiaMatch | null {
  const m = matchInstitution(idx, { host: rec.host, name: rec.name, city: rec.city });
  if (m) return m;
  for (const alt of rec.altNames) {
    const a = matchInstitution(idx, { host: null, name: alt, city: rec.city });
    if (a) return { id: a.id, by: "alt" };
  }
  // Только для источников, где у каждого вуза свой домен (Тайвань), и только на академических доменах (не blogspot.com).
  if (opts.baseDomain && rec.host && ACADEMIC_HOST.test(rec.host)) {
    const ids = idx.byBase.get(baseDomain(rec.host));
    if (ids?.size === 1) return { id: [...ids][0], by: "base" };
  }
  return null;
}

/** Домен вуза: «.edu», «.edu.tw», «.ac.jp», «.ac.id» и т. п. */
export const ACADEMIC_HOST = /\.(edu|ac)(\.[a-z]{2})?$/;

/** Создавать недостающие вузы можно, если их не больше 40% записей (иначе сопоставление сломано — стоп). */
export const CREATE_SHARE_MAX = 0.4;
export const creationAllowed = (total: number, toCreate: number) => total > 0 && toCreate <= total * CREATE_SHARE_MAX;

/** Ключ названия, одинаковый для 台 и 臺 (в каталоге встречаются оба написания). */
export const twNameVariants = (name: string): string[] => {
  const a = name.replace(/臺/g, "台");
  const b = name.replace(/台/g, "臺");
  return [...new Set([a, b])].filter((x) => x !== name);
};

export const sameName = (a: string, b: string) => normName(a) === normName(b);

/** Широкие группы направлений ISCED-F 2013 (первые две цифры кода) — по-русски. */
export const ISCED_BROAD: Record<string, string> = {
  "00": "Общие программы",
  "01": "Образование и педагогика",
  "02": "Искусство и гуманитарные науки",
  "03": "Социальные науки, журналистика и информация",
  "04": "Бизнес, управление и право",
  "05": "Естественные науки, математика и статистика",
  "06": "Информационно-коммуникационные технологии",
  "07": "Инженерия, производство и строительство",
  "08": "Сельское, лесное, рыбное хозяйство и ветеринария",
  "09": "Здравоохранение и социальное обеспечение",
  "10": "Сфера услуг",
};

/** Число из ячейки: «28,430», « 12 », «／», пусто → null. */
export function cellNum(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string") return null;
  const s = v.replace(/[,\s]/g, "");
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  return Number(s);
}

/** Сумма ячеек (пустые и «／» — ноль); null, если ни одной числовой. */
export function sumCells(vals: unknown[]): number | null {
  let s = 0;
  let any = false;
  for (const v of vals) {
    const n = cellNum(v);
    if (n != null) {
      s += n;
      any = true;
    }
  }
  return any ? s : null;
}

/** Учебный год «2025/26» по году начала. */
export const academicYear = (start: number) => `${start}/${String(start + 1).slice(2)}`;

/** Строки листа с машинной строкой подписей (как в «大学基本情報»): индекс колонки по подписи. */
export function columnsOf(head: string[]): Map<string, number> {
  const m = new Map<string, number>();
  head.forEach((h, i) => {
    const k = (h ?? "").trim();
    if (k && !m.has(k)) m.set(k, i);
  });
  return m;
}

/** CSV с любым разделителем (в выгрузках Таиланда — «;» и «,»): кавычки, "" внутри кавычек, CRLF, BOM. */
export function parseDelimited(text: string, delim = ","): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let q = false;
  const s = text.replace(/^﻿/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"') {
        if (s[i + 1] === '"') { field += '"'; i++; } else q = false;
      } else field += c;
    } else if (c === '"') q = true;
    else if (c === delim) { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const [head, ...rest] = rows.filter((r) => r.some((v) => v.trim()));
  if (!head) return [];
  const cols = head.map((h) => h.trim());
  return rest.map((r) => Object.fromEntries(cols.map((c, i) => [c, (r[i] ?? "").trim()])));
}

/** Разделитель по первой строке: «;» или «,». */
export const delimiterOf = (text: string) => {
  const first = text.slice(0, text.indexOf("\n") > 0 ? text.indexOf("\n") : 2000);
  return (first.match(/;/g)?.length ?? 0) > (first.match(/,/g)?.length ?? 0) ? ";" : ",";
};

/** Общие строки без фуриганы: японские ячейки хранят чтение в <rPh>, иначе «学校名» превращается в «学校名ガッコウメイ». */
export const withoutRuby = (xml: string) => xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "");

/** Первый лист XLSX → строки (как readXlsx, но без фуриганы в текстах). */
export function readXlsxPlain(buf: Buffer): string[][] {
  const files = unzip(buf);
  const wb = files.get("xl/workbook.xml")?.toString("utf8") ?? "";
  const rels = files.get("xl/_rels/workbook.xml.rels")?.toString("utf8") ?? "";
  const rid = /<sheet\b[^>]*\br:id="([^"]+)"/.exec(wb)?.[1];
  const rel = rid ? [...rels.matchAll(/<Relationship\b[^>]*>/g)].map((m) => m[0]).find((t) => t.includes(`Id="${rid}"`)) : null;
  const target = rel ? /Target="([^"]+)"/.exec(rel)?.[1] : null;
  const path = target ? (target.startsWith("/") ? target.slice(1) : `xl/${target}`) : "xl/worksheets/sheet1.xml";
  const sheet = files.get(path) ?? files.get("xl/worksheets/sheet1.xml");
  if (!sheet) throw new Error("XLSX: лист не найден");
  const shared = sharedStrings(withoutRuby(files.get("xl/sharedStrings.xml")?.toString("utf8") ?? ""));
  return sheetRows(withoutRuby(sheet.toString("utf8")), shared);
}
