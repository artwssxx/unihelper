// Списки вузов ученика — та же логика, что у страницы программ сайта (app/(app)/programs/page.tsx), чистыми функциями:
// подбор (каталог + свои вузы + общая база без дублей), «Мой список» со скрытыми дублями, строки вне фильтра подбора,
// фильтры и порядок, «Добавить и оценить» без второй копии, правки «Моего списка» и своих вузов (что записать в аккаунт).
// Метки ставит код подбора (lib/scoring); здесь только сборка и порядок. Партнёрство на порядок не влияет.

import { costMetaOf } from "./costs";
import { CHECK_DEADLINES } from "./deadlines";
import { programLangs, type StudyLang } from "./languages";
import { combinePrograms, effectiveMine, idsOf, reconcile } from "./programMerge";
import { evaluateProgram, totalCost } from "./scoring/fit";
import { matchPrograms, type MatchItem } from "./scoring/match";
import type { FitLabel, Major, Profile, Program } from "./types";
import { uniCountryKey } from "./uniName";

export type ListTab = "match" | "mine" | "custom";
export type LabelFilter = FitLabel | "all" | "eligible";
export type Where = "all" | "abroad" | "local";
export type SortKey = "fit" | "cost" | "funding";
/** Строка выдачи: outside — программа из списка ученика, которая не проходит общий фильтр подбора (страны или направления). */
export type Row = MatchItem & { outside?: boolean };

/** По умолчанию в подборе скрыты «не соответствует», а в своих списках видно всё, что ученик добавил сам. */
export const LABEL_DEFAULT: Record<ListTab, LabelFilter> = { match: "eligible", mine: "all", custom: "all" };
const ADM_ORDER: Record<FitLabel, number> = { high: 0, realistic: 1, ambitious: 2, not_eligible: 3 };
const FUND_ORDER = { self_funded: 0, high: 1, medium: 2, low: 3, none: 4 } as const;

/** Что лежит в аккаунте ученика (store сайта): «Мой список» и свои вузы (с копиями вузов общей базы, pooled). */
export interface ListStore {
  myPrograms?: string[];
  customUnis?: Program[];
}

export interface Lists {
  /** Профиль с учётом фильтра направления. */
  profile: Profile;
  custom: Program[];
  pooled: Program[];
  aliasOf: Map<string, string>;
  /** Подбор: каталог + свои + общая база, отфильтрованные по странам и направлениям, с метками. */
  all: Row[];
  /** Свои вузы и «Мой список», которые не проходят фильтр подбора, — с оценкой, посчитанной на месте. */
  outside: Row[];
  /** «Мой список» с учётом скрытых дублей. */
  mine: Set<string>;
}

/** Свои вузы из аккаунта: только записи с названием и страной (старые или битые записи не ломают подбор). */
export function customUnisOf(data: { customUnis?: unknown } | null | undefined): Program[] {
  const raw = data?.customUnis;
  if (!Array.isArray(raw)) return [];
  return raw.filter((p): p is Program => Boolean(p && typeof p === "object" && typeof (p as Program).id === "string" && typeof (p as Program).university === "string" && typeof (p as Program).country === "string" && (p as Program).typical && (p as Program).requirements && (p as Program).funding));
}

/** Собрать подбор как на сайте. major — фильтр «одно направление» (null — все направления ученика). */
export function buildLists(profile: Profile, catalog: Program[], customUnis: Program[], pool: Program[], myPrograms: string[], major: Major | null = null): Lists {
  const { custom, pooled, aliasOf } = combinePrograms(catalog, customUnis, pool);
  const eff: Profile = major ? { ...profile, major, majors: [major] } : profile;
  const m = matchPrograms(eff, [...catalog, ...custom, ...pooled]);
  const all: Row[] = [...m.abroad, ...m.local];
  const mine = effectiveMine(myPrograms, aliasOf);
  const have = new Set(all.map((i) => i.program.id));
  const outside: Row[] = [...catalog, ...custom, ...pooled]
    .filter((p, i, arr) => !have.has(p.id) && (p.isCustom || mine.has(p.id)) && arr.findIndex((x) => x.id === p.id) === i)
    .map((p) => ({ program: p, fit: evaluateProgram(eff, p), outside: true }));
  return { profile: eff, custom, pooled, aliasOf, all, outside, mine };
}

/** Строки вкладки: подбор — только прошедшие фильтр, свои списки — всё, что ученик добавил. */
export function rowsOf(l: Lists, tab: ListTab): Row[] {
  const rows = tab === "match" ? l.all : [...l.all, ...l.outside];
  return rows.filter((i) => (tab === "mine" ? l.mine.has(i.program.id) : tab === "custom" ? Boolean(i.program.isCustom) : true));
}

/** Число на вкладке: подбор — без «не соответствует», свои списки — всё. */
export function tabCount(l: Lists, tab: ListTab): number {
  if (tab === "match") return l.all.filter((i) => i.fit.admission.label !== "not_eligible").length;
  return rowsOf(l, tab).length;
}

/**
 * Карточка по id: из подбора или вне его; скрытый дубль (ссылка на pool-… или второй свой вуз) открывает карточку,
 * которая его заменила. Программы не из подбора оцениваются на месте.
 */
export function findRow(l: Lists, catalog: Program[], id: string): Row | null {
  const openId = l.aliasOf.get(id) ?? id;
  const hit = [...l.all, ...l.outside].find((i) => i.program.id === openId);
  if (hit) return hit;
  const p = [...catalog, ...l.custom, ...l.pooled].find((x) => x.id === openId);
  return p ? { program: p, fit: evaluateProgram(l.profile, p), outside: true } : null;
}

export interface Filters {
  q: string;
  countries: string[];
  where: Where;
  major: Major | null;
  /** Обучение + проживание, $ в год; null — без лимита. */
  maxCost: number | null;
  funding: "any" | "full" | "some";
  studyLang: StudyLang | "any";
}
export const NO_FILTERS: Filters = { q: "", countries: [], where: "all", major: null, maxCost: null, funding: "any", studyLang: "any" };

/** Сколько «дополнительных» фильтров включено (направление, стоимость, финансирование, язык, страны). */
export const moreFilters = (f: Filters) => f.countries.length + (f.major ? 1 : 0) + (f.maxCost != null ? 1 : 0) + (f.funding !== "any" ? 1 : 0) + (f.studyLang !== "any" ? 1 : 0);

/** Все фильтры, кроме метки и «запасных», — чтобы быстрые кнопки показывали честные числа. */
export function applyFilters(rows: Row[], f: Filters): Row[] {
  const q = f.q.trim().toLowerCase();
  return rows.filter((i) => {
    const p = i.program;
    if (q && !`${p.university} ${p.name} ${p.city}`.toLowerCase().includes(q)) return false;
    if (f.countries.length && !f.countries.includes(p.country)) return false;
    if (f.where === "abroad" && p.isLocal) return false;
    if (f.where === "local" && !p.isLocal) return false;
    if (f.major && p.majors !== "any" && !p.majors.includes(f.major)) return false;
    // Стоимость неизвестна — под лимит не подходит: не можем обещать, что уложится.
    if (f.maxCost != null && (totalCost(p) ?? Infinity) > f.maxCost) return false;
    if (f.funding === "full" && p.funding.type !== "full") return false;
    if (f.funding === "some" && p.funding.type === "none") return false;
    if (f.studyLang !== "any" && !programLangs(p).some((t) => t.lang === f.studyLang)) return false;
    return true;
  });
}

export const byLabel = (l: LabelFilter, i: Row) => (l === "all" ? true : l === "eligible" ? i.fit.admission.label !== "not_eligible" : i.fit.admission.label === l);

export function labelCounts(base: Row[]): Record<LabelFilter | "backup", number> {
  return {
    eligible: base.filter((i) => byLabel("eligible", i)).length,
    all: base.length,
    high: base.filter((i) => byLabel("high", i)).length,
    realistic: base.filter((i) => byLabel("realistic", i)).length,
    ambitious: base.filter((i) => byLabel("ambitious", i)).length,
    not_eligible: base.filter((i) => byLabel("not_eligible", i)).length,
    backup: base.filter((i) => i.fit.isBackup).length,
  };
}

/** Порядок: «fit» — запасные варианты после целевых, затем метка поступления и финансирования; «cost» — неизвестная стоимость в конце. */
export function sortRows(rows: Row[], sort: SortKey): Row[] {
  return [...rows].sort((a, b) =>
    sort === "cost"
      ? (totalCost(a.program) ?? Infinity) - (totalCost(b.program) ?? Infinity) || 0
      : sort === "funding"
        ? FUND_ORDER[a.fit.funding.label] - FUND_ORDER[b.fit.funding.label] || ADM_ORDER[a.fit.admission.label] - ADM_ORDER[b.fit.admission.label]
        : Number(a.fit.isBackup) - Number(b.fit.isBackup) || ADM_ORDER[a.fit.admission.label] - ADM_ORDER[b.fit.admission.label] || FUND_ORDER[a.fit.funding.label] - FUND_ORDER[b.fit.funding.label],
  );
}

/** Страны, которые есть во вкладке (для фильтра), — по названию. */
export const countriesOf = (rows: Row[], name: (c: string) => string) => [...new Set(rows.map((i) => i.program.country))].sort((a, b) => name(a).localeCompare(name(b), "ru"));

// ——— «Мой список» ———

export type ToggleCheck = { on: boolean; group: string[]; fromPool: Program | null } | { limit: true };

/**
 * Добавить в «Мой список» или убрать: убрать — вместе со скрытыми дублями этого вуза и их сохранёнными копиями;
 * добавить вуз из общей базы — с копией в своих вузах (pooled, в лимит своих не входит): он нужен дорожной карте,
 * главной и родителю, даже если база обновится. limit — упёрлись в лимит тарифа.
 */
export function checkToggle(l: Pick<Lists, "mine" | "aliasOf" | "pooled">, id: string, limit: number): ToggleCheck {
  const on = l.mine.has(id);
  if (!on && l.mine.size >= limit) return { limit: true };
  return { on, group: idsOf(id, l.aliasOf), fromPool: l.pooled.find((p) => p.id === id) ?? null };
}

/** Что записать в аккаунт (применяется к свежим данным с сервера). */
export function applyToggle(s: ListStore, id: string, c: { on: boolean; group: string[]; fromPool: Program | null }): Required<Pick<ListStore, "myPrograms">> & ListStore {
  const list = s.myPrograms ?? [];
  const rest = (s.customUnis ?? []).filter((x) => !(x.pooled && c.group.includes(x.id)));
  if (c.on) return { myPrograms: list.filter((x) => !c.group.includes(x)), customUnis: rest };
  return { myPrograms: list.includes(id) ? list : [...list, id], ...(c.fromPool ? { customUnis: [...rest, c.fromPool] } : {}) };
}

// ——— Свои вузы ———

const slug = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24) || "uni";

/** Пустой свой вуз для ручной формы: неизвестное — «нет данных», а не выдуманная сумма. */
export function emptyCustom(name: string, country: string, web: string | null, major: Major, rnd = Math.random()): Program {
  return {
    id: `custom-${slug(name)}-${rnd.toString(36).slice(2, 6) || "0000"}`,
    name: "Бакалавриат", university: name, country, city: "", isLocal: country === "UZ", isPartner: false, isCustom: true,
    majors: [major], url: web, qsRank: null, acceptanceRate: null,
    typical: { gpa100: null, ielts: null, sat: null },
    requirements: { minIelts: null, minGpa100: null, satRequired: false },
    tuitionUsd: NaN, livingUsd: 0, costMeta: { tuition: "unknown", living: "unknown" },
    funding: { type: "none", basis: "none", needBlindIntl: null, availableToUz: true, note: "" },
    weights: { essay: 0.3, recommendations: 0.2, interview: 0.2 }, isFullGrant: false,
    deadlineNote: CHECK_DEADLINES, verifiedAt: null,
  };
}

/** Перед сохранением: пустая плата за обучение — «нет данных» (0 + unknown), а не NaN (в JSON это null, и подбор теряет вуз). */
export function finalizeCustom(p: Program): Program {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { fresh: _f, ...rest } = p as Program & { fresh?: boolean };
  const meta = costMetaOf(rest);
  return Number.isFinite(rest.tuitionUsd) ? { ...rest, costMeta: meta } : { ...rest, tuitionUsd: 0, costMeta: { ...meta, tuition: "unknown", tuitionSource: null } };
}

export type SaveCheck = { limit: true } | { program: Program; note: "dup" | "updated" | "added" };

/**
 * Сохранить свой вуз: тот же вуз уже есть среди своих (под другим названием) — обновляем его, второй копии нет.
 * Новый сверх лимита тарифа — limit.
 */
export function checkSaveCustom(raw: Program, stored: Program[], custom: Program[], limit: number): SaveCheck {
  const p0 = finalizeCustom(raw);
  const dup = stored.some((x) => x.id === p0.id) ? undefined : custom.find((x) => uniCountryKey(x) === uniCountryKey(p0));
  const p = dup ? { ...p0, id: dup.id } : p0;
  const exists = stored.some((x) => x.id === p.id);
  if (!exists && custom.length >= limit) return { limit: true };
  return { program: p, note: dup ? "dup" : exists ? "updated" : "added" };
}

export const applySaveCustom = (s: ListStore, p: Program): ListStore => ({ customUnis: [...(s.customUnis ?? []).filter((x) => x.id !== p.id), p] });

/** Удалить свой вуз — и из «Моего списка». */
export const applyRemoveCustom = (s: ListStore, id: string): ListStore => ({ customUnis: (s.customUnis ?? []).filter((x) => x.id !== id), myPrograms: (s.myPrograms ?? []).filter((x) => x !== id) });

/** Дополнить свой вуз данными карточки из справочника (без второй копии). */
export const applyReconcile = (s: ListStore, ownId: string, p: Program): ListStore => ({ customUnis: (s.customUnis ?? []).map((x) => (x.id === ownId ? reconcile(x, p) : x)) });

export type WorldPlan =
  | { kind: "catalog"; id: string }
  | { kind: "own"; id: string }
  | { kind: "pooled"; id: string; inList: boolean }
  | { kind: "new" };

/** «Добавить и оценить» из «Все вузы мира»: если вуз уже есть в каталоге, своих или общей базе — без второй копии. */
export function planAddFromWorld(p: Program, catalog: Program[], l: Pick<Lists, "custom" | "pooled" | "mine">): WorldPlan {
  const k = uniCountryKey(p);
  const cat = catalog.find((x) => uniCountryKey(x) === k);
  if (cat) return { kind: "catalog", id: cat.id };
  const own = l.custom.find((x) => uniCountryKey(x) === k);
  if (own) return { kind: "own", id: own.id };
  const inPool = l.pooled.find((x) => uniCountryKey(x) === k);
  if (inPool) return { kind: "pooled", id: inPool.id, inList: l.mine.has(inPool.id) };
  return { kind: "new" };
}
