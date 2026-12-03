// Один вуз — одна карточка в подборе. Свои вузы ученика, общая база (pool-…) и каталог эксперта могут описывать
// один и тот же вуз под разными названиями («Universität Vienna» и «University of Vienna»): ключ — страна + uniKey.
// Каталог эксперта остаётся как есть (у вуза бывает несколько программ). Свой вуз ученика важнее общей базы,
// но берёт у дубля то, чего не знает сам (официальная плата, доля принятых, языки, действующие сроки).
// Чистые функции: страница программ и главная собирают подбор одинаково.

import { betterOrigin, costMetaOf } from "./costs";
import { freshDeadline } from "./deadlines";
import type { Program } from "./types";
import { uniCountryKey } from "./uniName";

/**
 * Дополнить свою запись данными дубля: пустые поля и более надёжные цифры стоимости.
 * Чем ученик заполнил сам — не трогаем; id, название и пометки записи остаются свои.
 */
export function reconcile(own: Program, other: Program, now = new Date()): Program {
  const a = costMetaOf(own);
  const b = costMetaOf(other);
  const tuitionFromOther = b.tuition !== "unknown" && betterOrigin(b.tuition, a.tuition);
  const livingFromOther = b.living !== "unknown" && betterOrigin(b.living, a.living);
  const fill = <T,>(x: T | null | undefined, y: T | null | undefined) => (x ?? y ?? null) as T | null;
  return {
    ...own,
    city: own.city || other.city,
    url: own.url ?? other.url,
    qsRank: fill(own.qsRank, other.qsRank),
    acceptanceRate: fill(own.acceptanceRate, other.acceptanceRate),
    typical: { gpa100: fill(own.typical.gpa100, other.typical.gpa100), ielts: fill(own.typical.ielts, other.typical.ielts), sat: fill(own.typical.sat, other.typical.sat) },
    requirements: { ...own.requirements, minIelts: fill(own.requirements.minIelts, other.requirements.minIelts), minGpa100: fill(own.requirements.minGpa100, other.requirements.minGpa100) },
    languages: own.languages?.length ? own.languages : other.languages ?? own.languages,
    tuitionUsd: tuitionFromOther ? other.tuitionUsd : own.tuitionUsd,
    livingUsd: livingFromOther ? other.livingUsd : own.livingUsd,
    costMeta: {
      tuition: tuitionFromOther ? b.tuition : a.tuition,
      living: livingFromOther ? b.living : a.living,
      tuitionSource: tuitionFromOther ? b.tuitionSource : a.tuitionSource,
    },
    deadlineNote: freshDeadline(own.deadlineNote, now) == null && freshDeadline(other.deadlineNote, now) != null ? other.deadlineNote : own.deadlineNote,
  };
}

export interface Combined {
  /** Свои вузы ученика (без дублей между собой, дополненные данными общей базы). */
  custom: Program[];
  /** Вузы общей базы, которых нет ни в каталоге, ни среди своих. */
  pooled: Program[];
  /** id скрытого дубля → id карточки, которая его заменяет (чтобы «Мой список» не терял вуз). */
  aliasOf: Map<string, string>;
}

/**
 * Собрать подбор без дублей: каталог + свои вузы + общая база (свежие карточки и сохранённые копии из «Моего списка»).
 * Свой вуз с ключом каталога остаётся (ученик добавил его сам), а общая база с ключом каталога или своего вуза — скрывается.
 */
export function combinePrograms(catalog: Program[], customUnis: Program[], pool: Program[], now = new Date()): Combined {
  const aliasOf = new Map<string, string>();
  const catalogByKey = new Map<string, Program>();
  for (const p of catalog) if (!catalogByKey.has(uniCountryKey(p))) catalogByKey.set(uniCountryKey(p), p);

  // Свои вузы: дубли между собой (добавлен дважды под разными названиями) → первая запись, дополненная остальными.
  const customByKey = new Map<string, Program>();
  for (const p of customUnis.filter((x) => Number.isFinite(x.tuitionUsd) && !x.pooled)) {
    const k = uniCountryKey(p);
    const cur = customByKey.get(k);
    if (!cur) customByKey.set(k, p);
    else {
      customByKey.set(k, reconcile(cur, p, now));
      aliasOf.set(p.id, cur.id);
    }
  }

  // Общая база: свежая карточка важнее сохранённой копии с тем же id; дальше — один вуз один раз.
  const fresh = new Map(pool.map((p) => [p.id, p]));
  const saved = customUnis.filter((x) => x.pooled && !fresh.has(x.id));
  const pooledByKey = new Map<string, Program>();
  for (const p of [...fresh.values(), ...saved]) {
    const k = uniCountryKey(p);
    const cat = catalogByKey.get(k);
    const own = customByKey.get(k);
    const first = pooledByKey.get(k);
    if (cat) aliasOf.set(p.id, cat.id);
    else if (own) {
      customByKey.set(k, reconcile(own, p, now));
      aliasOf.set(p.id, own.id);
    } else if (first) aliasOf.set(p.id, first.id);
    else pooledByKey.set(k, p);
  }
  return { custom: [...customByKey.values()], pooled: [...pooledByKey.values()], aliasOf };
}

/** «Мой список» с учётом скрытых дублей: id скрытой карточки считается id той, что её заменила. */
export const effectiveMine = (mine: string[], aliasOf: Map<string, string>) => new Set(mine.map((id) => aliasOf.get(id) ?? id));

/** Все id, которые означают эту карточку в «Моём списке» (она сама и её скрытые дубли). */
export const idsOf = (id: string, aliasOf: Map<string, string>) => [id, ...[...aliasOf].filter(([, to]) => to === id).map(([from]) => from)];
