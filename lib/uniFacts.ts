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
    /** Кампус, к которому относятся цифры, если в списке — вуз целиком (Rutgers University → «Rutgers University-New Brunswick»). */
    campus?: string | null;
  } | null;
  /** Из карточки, собранной ИИ (не проверено экспертом). */
  ai: { type: "public" | "private" | null; qsRank: number | null; tuitionUsd: number | null; students: number | null; summary: string | null } | null;
}

/** `aliases` — другие названия записи (сокращение, название из реестра), с которыми совпало название из списка. */
export type InstCandidate = { id: string; name: string; country_code: string | null; domains: string[] | null; base_domains?: string[] | null; parent_ror: string | null; city?: string | null; aliases?: string[] | null };
type Hit = { name: string; country: string; web: string | null };

// ── Сравнение названий ──
// Служебные слова не различают вузы; «общие» слова (университет, колледж, штат) не делают два названия похожими.
const STOP = new Set(["of", "at", "the", "in", "and", "for", "de", "del", "la", "di", "du", "des"]);
const GENERIC = new Set(["university", "college", "colleges", "institute", "school", "state", "saint", "community", "campus", "system", "center", "centre", "universidad", "universite", "universitat", "universita"]);
const EXPAND: Record<string, string[]> = { suny: ["state", "university", "new", "york"], cuny: ["city", "university", "new", "york"], st: ["saint"] };

/** Слова названия для сравнения: без служебных слов, St. = Saint, SUNY/CUNY раскрыты, «Main Campus» в конце убран (так College Scorecard называет главный кампус). */
export function nameWords(s: string): string[] {
  const w = normName(s).split(" ").filter(Boolean).flatMap((x) => EXPAND[x] ?? [x]).filter((x) => !STOP.has(x));
  if (w.length > 2 && w[w.length - 2] === "main" && w[w.length - 1] === "campus") w.length -= 2;
  return w;
}
const keyOf = (s: string) => nameWords(s).join(" ");
const distinct = (w: string[]) => w.filter((x) => x.length >= 3 && !GENERIC.has(x));
/** Название из списка — сокращение полного («ASU» = Arizona State University, «MIT»). */
const isAcronym = (short: string[], full: string[]) => short.length === 1 && short[0].length >= 2 && short[0].length <= 8 && full.length > 1 && full.map((x) => x[0]).join("") === short[0];

/** Одна опечатка (замена, пропуск или лишняя буква) в длинном слове: «Bismark» ↔ «Bismarck», «Gasden» ↔ «Gadsden». */
function oneTypo(a: string, b: string): boolean {
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1);
  return a.length < b.length ? a.slice(i) === b.slice(i + 1) : a.slice(i + 1) === b.slice(i);
}

/**
 * Похожи ли названия: есть общее отличительное слово (или одно — часть другого: «Einsteinmed» ↔ «Einstein», «LaSalle» ↔ «La Salle»;
 * или с одной опечаткой), либо название из списка — сокращение. Нечего сравнивать (одни общие слова) — считаем похожими.
 */
export function namesRelated(listName: string, registryName: string): boolean {
  const a = nameWords(listName), b = nameWords(registryName);
  if (isAcronym(a, b)) return true;
  const da = distinct(a), db = distinct(b);
  if (!da.length || !db.length) return true;
  const ja = da.join(""), jb = db.join("");
  return da.some((x) => jb.includes(x)) || db.some((x) => ja.includes(x)) || da.some((x) => db.some((y) => oneTypo(x, y)));
}

/**
 * Насколько запись похожа на вуз из списка: [то же название (2 — своё, 1 — другое название из реестра, например прежнее),
 * доля слов записи, которые есть в названии из списка, общих слов].
 */
function closeness(hitWords: string[], c: InstCandidate): [number, number, number] {
  let best: [number, number, number] = [0, 0, 0];
  const hw = new Set(hitWords), hk = hitWords.join(" ");
  for (const [i, n] of [c.name, ...(c.aliases ?? [])].entries()) {
    const w = nameWords(n);
    const shared = w.filter((x) => hw.has(x)).length;
    const r: [number, number, number] = [w.join(" ") === hk ? (i === 0 ? 2 : 1) : 0, isAcronym(hitWords, w) ? 1 : w.length ? shared / w.length : 0, shared];
    if (r[0] > best[0] || (r[0] === best[0] && (r[1] > best[1] || (r[1] === best[1] && r[2] > best[2])))) best = r;
  }
  return best;
}

const onBase = (c: InstCandidate, base: string) => Boolean(c.base_domains?.includes(base) || c.domains?.some((d) => d === base || d.endsWith("." + base)));
/** Система вузов штата («University of Alaska System») — не кампус и не главный кампус. */
const isSystem = (name: string) => /\bsystem\b/.test(normName(name));
/** Кампус вуза: «Purdue University-West Lafayette» для «Purdue University» (но не «… System»). */
const isCampusOf = (k: string, c: InstCandidate) => Boolean(k) && keyOf(c.name).startsWith(k + " ") && !isSystem(c.name);

/**
 * Запись каталога для вуза справочника: точный домен сайта (самое похожее название; в США — записи с данными раньше),
 * затем общий регистрируемый домен — при совпадении названия или если сайт в справочнике и есть главный домен вуза,
 * а основная запись с таким доменом одна («uos.ac.kr» ↔ «english.uos.ac.kr»); затем то же название в той же стране
 * (с учётом написания «at», «&», «St.», «Main Campus» и сокращений из реестра).
 * В США названия в справочнике и каталоге на одном языке: запись с совсем другим названием на том же домене — чужая
 * (устаревший домен в справочнике: cmc.edu у Central Methodist College — это Claremont McKenna), а кампус
 * («University of Puerto Rico-Humacao» для «University of Puerto Rico») берём, только если он заметно крупнее остальных.
 */
export function pickInstitution<T extends InstCandidate>(hit: Hit, cands: T[], hasData: (c: T) => boolean = () => false, size: (c: T) => number | null = () => null): T | null {
  const us = hit.country === "US";
  const hw = nameWords(hit.name), hk = hw.join(" ");
  const related = (c: T) => !us || namesRelated(hit.name, c.name) || (c.aliases ?? []).some((a) => namesRelated(hit.name, a));
  const inCountry = uniq(cands.filter((c) => (!c.country_code || c.country_code === hit.country) && related(c)));
  const same = (c: T) => [c.name, ...(c.aliases ?? [])].some((n) => keyOf(n) === hk);
  const order = new Map(inCountry.map((c, i) => [c.id, i]));
  // Вне США — как раньше: то же название, затем основная запись (названия часто на разных языках, по словам не сравниваем).
  const rank = (c: T): number[] => {
    const [eq, share, shared] = closeness(hw, c);
    const root = Number(!c.parent_ror), data = Number(hasData(c));
    return us ? [eq, share, shared, data, root] : [eq, root, data];
  };
  const best = (list: T[]) => [...list].sort((a, b) => cmp(rank(b), rank(a)) || order.get(a.id)! - order.get(b.id)!)[0] ?? null;
  const host = hostOf(hit.web);
  const base = host ? baseDomain(host) : null;
  // Кампус вместо вуза целиком — только явно главный: крупнейший и хотя бы вдвое крупнее любого другого вуза с данными на домене.
  const keep = (c: T | null) => (c && us && base && isCampusOf(hk, c) && !dominant(c, inCountry.filter((x) => onBase(x, base) && hasData(x) && !isOnline(x)), size) ? null : c);
  if (host && base) {
    // На этом домене есть подходящие записи — другие домены и одноимённые вузы не смотрим (их много в разных штатах).
    const exact = inCountry.filter((c) => c.domains?.includes(host));
    if (exact.length) return keep(best(exact));
    const byBase = inCountry.filter((c) => onBase(c, base));
    const named = best(byBase.filter(same));
    if (named) return named;
    // В США — единственная запись домена с полным названием, где есть все слова из списка («Olin College of Engineering»
    // на students.olin.edu = «Franklin W. Olin College of Engineering»); обратное (кампус → головной вуз) не берём.
    const wider = us ? byBase.filter((c) => hw.length > 1 && hw.every((w) => nameWords(c.name).includes(w))) : [];
    if (wider.length === 1 && keep(wider[0])) return wider[0];
    const roots = byBase.filter((c) => !c.parent_ror);
    if (host === base && roots.length === 1 && keep(roots[0])) return roots[0];
  }
  return best(inCountry.filter(same));
}

/** Дистанционное отделение («Worldwide & Online») — не главный кампус. */
const isOnline = (c: InstCandidate) => /\b(online|worldwide|global|distance)\b/.test(normName(c.name));

/**
 * Запись со статистикой College Scorecard для вуза из списка США, если у выбранной записи данных нет:
 * дубль под другим написанием (ROR и College Scorecard завели вуз дважды) — на домене вуза или в городе выбранной записи;
 * или главный кампус «<Название>-<кампус>» на домене вуза, если он хотя бы вдвое крупнее любого другого вуза с данными
 * (Rutgers University → Rutgers University-New Brunswick). У систем («University of Alaska System») кампус не угадываем,
 * дистанционные отделения («Worldwide & Online») не берём.
 */
export function scorecardRecord<T extends InstCandidate>(hit: Hit, picked: T | null, cands: T[], hasData: (c: T) => boolean, size: (c: T) => number | null): T | null {
  if (picked && hasData(picked)) return picked;
  if (hit.country !== "US") return null;
  const host = hostOf(hit.web);
  const base = host ? baseDomain(host) : null;
  const inCountry = uniq(cands.filter((c) => (!c.country_code || c.country_code === hit.country) && namesRelated(hit.name, c.name)));
  const keys = [...new Set([keyOf(hit.name), picked ? keyOf(picked.name) : ""].filter(Boolean))];
  const withData = inCountry.filter(hasData);
  // Дубль — на домене вуза или в том же городе, что выбранная запись (у Brooklyn College в ROR и College Scorecard разные домены).
  const sameCity = (c: T) => Boolean(picked?.city && c.city && normName(picked.city) === normName(c.city));
  const dup = withData.filter((c) => keys.includes(keyOf(c.name)) && ((base && onBase(c, base)) || sameCity(c)));
  if (dup.length) return [...dup].sort((a, b) => (size(b) ?? 0) - (size(a) ?? 0))[0];
  if (!base || isSystem(hit.name) || (picked && isSystem(picked.name))) return null;
  const local = withData.filter((c) => onBase(c, base) && !isOnline(c));
  const campuses = local.filter((c) => keys.some((k) => isCampusOf(k, c)));
  const top = [...campuses].sort((a, b) => (size(b) ?? 0) - (size(a) ?? 0))[0];
  return top && dominant(top, local, size) ? top : null;
}

/** Самая крупная запись группы (по числу студентов бакалавриата) и хотя бы вдвое крупнее следующей; одна — тоже. */
function dominant<T extends InstCandidate>(c: T, group: T[], size: (c: T) => number | null): boolean {
  const others = uniq(group).filter((x) => x.id !== c.id);
  if (!others.length) return true;
  const s = size(c);
  return s != null && s > 0 && others.every((x) => (size(x) ?? 0) * 2 <= s);
}

function uniq<T extends { id: string }>(list: T[]): T[] {
  return [...new Map(list.map((c) => [c.id, c])).values()];
}

function cmp(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

/**
 * Варианты написания названия для поиска записи каталога по точному названию: «&» = «and», «The …», «at»,
 * «St.» = «Saint», дефис/тире у кампуса («University of Wisconsin - Madison» = «University of Wisconsin–Madison»).
 */
export function nameVariants(name: string, max = 12): string[] {
  const out = new Set([name.replace(/\s+/g, " ").trim()]);
  const steps: ((s: string) => string[])[] = [
    (s) => [s.replace(/\s*&\s*/g, " and "), s.replace(/\s+and\s+/gi, " & ")],
    (s) => (/^the\s/i.test(s) ? [s.replace(/^the\s+/i, "")] : [`The ${s}`]),
    (s) => [s.replace(/\s+at\s+/gi, " "), s.replace(/\s+at\s+/gi, ", ")],
    (s) => [s.replace(/\bSaint\s/g, "St. "), s.replace(/\bSt\.?\s/g, "Saint ")],
    (s) => (/\s*[-–]\s*|,\s+/.test(s) ? [s.replace(/\s*[-–]\s*|,\s+/g, "-"), s.replace(/\s*[-–]\s*|,\s+/g, "–"), s.replace(/\s*[-–]\s*|,\s+/g, " - "), s.replace(/\s*[-–]\s*|,\s+/g, ", ")] : []),
  ];
  for (const step of steps) {
    for (const s of [...out]) {
      for (const v of step(s)) {
        const t = v.replace(/\s+/g, " ").trim();
        if (t && out.size < max) out.add(t);
      }
    }
  }
  return [...out];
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
