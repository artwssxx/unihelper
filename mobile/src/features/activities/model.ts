import {
  ACTIVITY_CATEGORIES, HONOR_CATEGORIES, itemHash, LEVELS, MAX_ITEMS, profilePatch,
  type ActivityItem, type ItemGrade, type ItemKind, type Letter, type Level,
} from "@/lib/activities";
import type { AchievementLevel, Profile } from "@/lib/types";
import type { Theme } from "~/theme/tokens";

// Чистая логика экранов «Активности»: подписи, тона оценок, правки списка операциями поверх данных аккаунта.
// Оценку A–E, итог и правила анкеты считает общий код сайта (lib/activities.ts) — здесь только применение.

export const KINDS: ItemKind[] = ["activity", "honor"];
export const KIND_ONE: Record<ItemKind, string> = { activity: "Активность", honor: "Награда" };
export const KIND_MANY: Record<ItemKind, string> = { activity: "Активности", honor: "Награды" };

export const categoriesOf = (k: ItemKind) => (k === "activity" ? ACTIVITY_CATEGORIES : HONOR_CATEGORIES);
export const categoryName = (i: Pick<ActivityItem, "kind" | "category">) => categoriesOf(i.kind).find(([k]) => k === i.category)?.[1] ?? "";
export const levelName = (l: Level | null | undefined) => (l ? LEVELS.find(([k]) => k === l)?.[1] ?? "" : "");
export const defaultCategory = (k: ItemKind) => categoriesOf(k)[0][0];

/** Примеры для пустого списка (как на сайте): нажатие открывает форму с уже выбранной категорией. */
export const EXAMPLES: Record<ItemKind, [string, string][]> = {
  activity: [["Клуб или кружок", "academic"], ["Волонтёрство", "leadership_service"], ["Спорт", "athletics"], ["IT-проект", "stem_research"], ["Помощь семье", "family"]],
  honor: [["Олимпиада", "olympiad"], ["Сертификат", "academic"], ["Стипендия", "scholarship"], ["Конкурс по искусству", "arts"]],
};

/** Цвет буквы — как на сайте: A и B зелёные, C синяя, D оранжевая, E красная. */
export function letterTone(t: Theme, l: Letter): { fg: string; bg: string } {
  if (l === "A" || l === "B") return { fg: t.good, bg: t.goodBg };
  if (l === "C") return { fg: t.accent, bg: t.infoBg };
  if (l === "D") return { fg: t.warn, bg: t.warnBg };
  return { fg: t.bad, bg: t.badBg };
}

export const isStale = (i: ActivityItem) => Boolean(i.grade && i.grade.hash !== itemHash(i));
export const needsGrade = (i: ActivityItem) => !i.grade || isStale(i);

/** Строка «9, 10 класс · 4 ч/нед · 30 нед/год». */
export function metaLine(i: ActivityItem): string {
  const parts = [i.grades.length ? `${i.grades.join(", ")} класс` : "классы не указаны"];
  if (i.kind === "activity" && i.hoursPerWeek != null) parts.push(`${i.hoursPerWeek} ч/нед`);
  if (i.kind === "activity" && i.weeksPerYear != null) parts.push(`${i.weeksPerYear} нед/год`);
  return parts.join(" · ");
}

/** Запись можно сохранить и отправить на оценку: те же условия, что у формы и API сайта. */
export const canSave = (x: Pick<ActivityItem, "title" | "description">) => x.title.trim().length >= 2 && x.title.length <= 60 && x.description.length <= 600;

/** Запись в виде, который принимает /api/ai/activity (без оценки и лишних полей). */
export function forApi(i: ActivityItem) {
  const int = (v: number | null, max: number) => (v == null || !Number.isFinite(v) ? null : Math.min(max, Math.max(0, Math.round(v))));
  return {
    id: i.id.slice(0, 40), kind: i.kind, category: i.category.slice(0, 40), title: i.title.trim().slice(0, 60), organization: i.organization.trim().slice(0, 120),
    description: i.description.trim().slice(0, 600), grades: i.grades.filter((g) => Number.isInteger(g) && g >= 8 && g <= 13).slice(0, 6),
    hoursPerWeek: int(i.hoursPerWeek, 80), weeksPerYear: int(i.weeksPerYear, 52), level: i.level ?? null, updatedAt: i.updatedAt.slice(0, 40),
  };
}

// ───────────── Правки списка операциями ─────────────
// Каждая правка — операция, которая применяется к свежим данным аккаунта (как update() на сайте): так правка с телефона
// не затирает то, что ученик успел поменять на сайте, а удалённое не возвращается ни с одного устройства.

export type Op =
  | { t: "upsert"; item: ActivityItem }
  | { t: "remove"; id: string }
  | { t: "grade"; id: string; grade: ItemGrade }
  | { t: "order"; kind: ItemKind; ids: string[] };

export type Slice = { activities: ActivityItem[]; removed: string[] };

const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

/** Список и удалённые id из данных аккаунта; удалённое не показываем (как alive() в lib/stateMerge.ts). */
export function fromData(d: Record<string, unknown> | null | undefined): Slice {
  const removed = arr<string>(d?.removed);
  const gone = new Set(removed);
  const activities = arr<ActivityItem>(d?.activities).filter((x) => x && typeof x.id === "string" && !gone.has(x.id));
  return { activities, removed };
}

function applyOp(s: Slice, op: Op): Slice {
  switch (op.t) {
    case "upsert": {
      if (s.removed.includes(op.item.id)) return s; // удалили на другом устройстве — не воскрешаем
      const i = s.activities.findIndex((x) => x.id === op.item.id);
      if (i < 0) return { ...s, activities: [...s.activities, op.item] };
      // Как на сайте: правка оставляет прошлую оценку, по отпечатку видно, что она устарела.
      const out = [...s.activities];
      out[i] = { ...op.item, grade: s.activities[i].grade };
      return { ...s, activities: out };
    }
    case "remove":
      return { activities: s.activities.filter((x) => x.id !== op.id), removed: [...s.removed.filter((x) => x !== op.id), op.id].slice(-300) };
    case "grade":
      return { ...s, activities: s.activities.map((x) => (x.id === op.id ? { ...x, grade: op.grade } : x)) };
    case "order": {
      // Переставляем записи одного вида на их же местах: записи другого вида не сдвигаются.
      const slots = s.activities.map((x, i) => (x.kind === op.kind ? i : -1)).filter((i) => i >= 0);
      const same = slots.map((i) => s.activities[i]);
      const rank = new Map(op.ids.map((id, n) => [id, n]));
      const pos = (x: ActivityItem) => rank.get(x.id) ?? (op.ids.length + same.indexOf(x));
      const sorted = [...same].sort((a, b) => pos(a) - pos(b));
      const out = [...s.activities];
      slots.forEach((slot, n) => { out[slot] = sorted[n]; });
      return { ...s, activities: out };
    }
  }
}

export function applyOps(s: Slice, ops: Op[]): Slice {
  return ops.reduce(applyOp, s);
}

/** Подряд идущие перестановки одного вида — одна операция (последняя). */
export function pushOp(ops: Op[], op: Op): Op[] {
  const last = ops[ops.length - 1];
  if (op.t === "order" && last?.t === "order" && last.kind === op.kind) return [...ops.slice(0, -1), op];
  return [...ops, op];
}

/** Сравнение без учёта порядка ключей (Postgres jsonb хранит ключи по-своему). */
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`;
  if (v && typeof v === "object") {
    return `{${Object.keys(v as object).filter((k) => (v as Record<string, unknown>)[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`).join(",")}}`;
  }
  return JSON.stringify(v ?? null);
}
export const sameList = (a: ActivityItem[], b: ActivityItem[]) => stable(a) === stable(b);

/** Новая позиция записи при перемещении вверх/вниз; null — двигать некуда. */
export function moved(list: ActivityItem[], kind: ItemKind, id: string, dir: -1 | 1): string[] | null {
  const ids = list.filter((i) => i.kind === kind).map((i) => i.id);
  const n = ids.indexOf(id);
  const j = n + dir;
  if (n < 0 || j < 0 || j >= ids.length) return null;
  [ids[n], ids[j]] = [ids[j], ids[n]];
  return ids;
}

export const isFull = (list: ActivityItem[], kind: ItemKind) => list.filter((i) => i.kind === kind).length >= MAX_ITEMS[kind];

const ACH: Record<AchievementLevel, string> = { none: "нет", school: "школа", city: "город или область", national: "страна", international: "международный" };

/** Что список поднял в анкете — подпись для ученика (анкету поднимает только profilePatch из lib/activities.ts). */
export function patchNote(list: ActivityItem[], p: Pick<Profile, "activitiesCount" | "bestAchievementLevel" | "ledSomething">): string | null {
  const patch = profilePatch(list, p);
  const parts: string[] = [];
  if (patch.activitiesCount != null) parts.push(`активностей — ${patch.activitiesCount}`);
  if (patch.bestAchievementLevel) parts.push(`уровень наград — ${ACH[patch.bestAchievementLevel]}`);
  if (patch.ledSomething) parts.push("есть руководящая роль");
  return parts.length ? `Анкета обновлена: ${parts.join(", ")}. Сила профиля пересчитана.` : null;
}
