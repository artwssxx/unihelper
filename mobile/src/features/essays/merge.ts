import { migrateEssays, type EssayDoc, type PracticeEntry } from "@/lib/essayKit";

// Слияние эссе телефона и аккаунта — то же правило, что mergeStates на сайте (lib/stateMerge.ts):
// эссе — по id, при совпадении целиком берётся более свежее (updatedAt), удалённые id (`removed`) не возвращаются;
// практика — по дню, тоже более свежая, последние 60; идеи — объединение (без убранных на телефоне), последние 40.
// Чистые функции без пакетов.

export type Axis = "strong" | "ok" | "weak";
export type Local = {
  uid: string | null;
  docs: EssayDoc[];
  removed: string[];
  entries: PracticeEntry[];
  ideas: string[];
  /** Идеи, убранные на телефоне: объединение с аккаунтом их не возвращает. */
  ideasGone: string[];
  /** Ось «Эссе» в силе профиля после ИИ-проверки — ждёт отправки. */
  axis: Axis | null;
  dirty: boolean;
};
export type Slices = { docs: EssayDoc[]; removed: string[]; entries: PracticeEntry[]; ideas: string[] };

export const EMPTY: Local = { uid: null, docs: [], removed: [], entries: [], ideas: [], ideasGone: [], axis: null, dirty: false };

const newest = <T extends { updatedAt: string }>(a: T[], b: T[], key: (x: T) => string) => {
  const m = new Map<string, T>();
  for (const x of [...a, ...b]) {
    const cur = m.get(key(x));
    if (!cur || (x.updatedAt ?? "") > (cur.updatedAt ?? "")) m.set(key(x), x);
  }
  return [...m.values()];
};
const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

/** Эссе, удаления и практика из данных аккаунта; старый список `essays` — как эссе с историей (migrateEssays). */
export function fromData(d: Record<string, unknown> | null): Slices {
  if (!d) return { docs: [], removed: [], entries: [], ideas: [] };
  const old = arr<{ id: string; prompt: string; text: string; at: string }>(d.essays);
  const docs = Array.isArray(d.essayDocs) ? arr<EssayDoc>(d.essayDocs) : old.length ? migrateEssays(old) : [];
  const practice = (d.practice ?? {}) as { entries?: unknown; ideas?: unknown };
  return { docs, removed: arr<string>(d.removed), entries: arr<PracticeEntry>(practice.entries), ideas: arr<string>(practice.ideas) };
}

export function merge(r: Slices, l: Pick<Local, "docs" | "removed" | "entries" | "ideas" | "ideasGone">): Slices {
  const removed = [...new Set([...r.removed, ...l.removed])].slice(-300);
  const gone = new Set(removed);
  return {
    docs: newest(r.docs, l.docs, (x) => x.id).filter((x) => !gone.has(x.id)),
    removed,
    entries: newest(r.entries, l.entries, (x) => x.day).sort((x, y) => x.day.localeCompare(y.day)).slice(-60),
    ideas: [...new Set([...r.ideas, ...l.ideas])].filter((x) => !l.ideasGone.includes(x)).slice(-40),
  };
}

/** Что отправить в аккаунт: свежие данные аккаунта + копия телефона, остальное в данных не трогаем. */
export function applyTo(d: Record<string, unknown>, sent: Local): Record<string, unknown> {
  const m = merge(fromData(d), sent);
  const out: Record<string, unknown> = { ...d, essayDocs: m.docs };
  if (m.removed.length) out.removed = m.removed;
  if (m.entries.length || m.ideas.length || d.practice) out.practice = { ...((d.practice as object | undefined) ?? {}), entries: m.entries, ideas: m.ideas };
  const profile = d.profile as Record<string, unknown> | undefined;
  if (sent.axis && profile && typeof profile === "object") out.profile = { ...profile, essays: sent.axis };
  return out;
}

/** Есть ли на телефоне эссе, которого нет в аккаунте или там оно старее (и его не удаляли). */
export function hasLost(r: Slices, local: EssayDoc[]): boolean {
  return local.some((d) => {
    const there = r.docs.find((x) => x.id === d.id);
    return !r.removed.includes(d.id) && (!there || d.updatedAt > there.updatedAt);
  });
}
