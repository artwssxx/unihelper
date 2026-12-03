// Открытые данные Азии (адаптер asia_open): общее для Тайваня, Японии, Индонезии и Таиланда — запись вуза из источника,
// сопоставление с каталогом (домен → название → местные варианты названия → единственный вуз на регистрируемом домене),
// группы направлений ISCED-F 2013 и разбор чисел. Чистые функции с тестами; запись — в scripts/ingest/asiaOpen.ts.

import { matchInstitution, type InstIndex } from "./match";
import { baseDomain, hostOf, normName } from "./normalize";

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
 * названия и, наконец, единственный вуз на том же регистрируемом домене (у ROR бывает «english.tku.edu.tw» вместо «www.tku.edu.tw»).
 */
export function matchAsia(idx: InstIndex, rec: Pick<AsiaInst, "host" | "name" | "city" | "altNames">): AsiaMatch | null {
  const m = matchInstitution(idx, { host: rec.host, name: rec.name, city: rec.city });
  if (m) return m;
  for (const alt of rec.altNames) {
    const a = matchInstitution(idx, { host: null, name: alt, city: rec.city });
    if (a) return { id: a.id, by: "alt" };
  }
  if (rec.host) {
    const ids = idx.byBase.get(baseDomain(rec.host));
    if (ids?.size === 1) return { id: [...ids][0], by: "base" };
  }
  return null;
}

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
