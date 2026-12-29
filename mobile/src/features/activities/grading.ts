import * as Haptics from "expo-haptics";
import { useSyncExternalStore } from "react";
import type { ActivityItem, ItemGrade } from "@/lib/activities";
import { api } from "~/lib/data";
import { canSave, forApi } from "./model";
import { setGrade } from "./store";

// Оценка A–E через /api/ai/activity — как на сайте: ИИ по шкале Common App, без ИИ или сверх лимита (25 в день) — сервер
// сам ставит оценку по правилам (source: "rules", limited: true). Состояние «оцениваем» общее для списка и редактора.

type State = { busy: string[]; batch: { done: number; total: number } | null; note: { id: string | null; text: string; kind: "warn" | "bad" } | null };
let state: State = { busy: [], batch: null, note: null };
const subs = new Set<() => void>();
const set = (p: Partial<State>) => { state = { ...state, ...p }; subs.forEach((f) => f()); };
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const get = () => state;

export const useGrading = () => useSyncExternalStore(subscribe, get, get);

async function request(item: ActivityItem): Promise<{ grade: ItemGrade; limited: boolean }> {
  const r = await api("/api/ai/activity", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ item: forApi(item) }) });
  const j = (await r.json().catch(() => ({}))) as { grade?: ItemGrade; limited?: boolean };
  if (!r.ok || !j.grade || !j.grade.overall) throw new Error(`grade ${r.status}`);
  return { grade: j.grade, limited: Boolean(j.limited) };
}

/** Оценить одну запись; оценка уходит в аккаунт вместе с остальными правками. */
export async function gradeItem(item: ActivityItem): Promise<boolean> {
  if (!canSave(item) || state.busy.includes(item.id)) return false;
  set({ busy: [...state.busy, item.id], note: state.note?.id === item.id ? null : state.note });
  try {
    const { grade, limited } = await request(item);
    setGrade(item.id, grade);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    if (limited) set({ note: { id: null, kind: "warn", text: "Лимит ИИ-оценок на сегодня исчерпан — показана оценка по правилам." } });
    return true;
  } catch {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    set({ note: { id: item.id, kind: "bad", text: "Не получилось оценить. Проверь интернет и попробуй ещё раз." } });
    return false;
  } finally {
    set({ busy: state.busy.filter((x) => x !== item.id) });
  }
}

/** Оценить по очереди всё, что без оценки или изменилось после неё. */
export async function gradeAll(items: ActivityItem[]) {
  if (state.batch) return;
  const list = items.filter(canSave);
  set({ batch: { done: 0, total: list.length }, note: null });
  for (const [n, it] of list.entries()) {
    const ok = await gradeItem(it);
    set({ batch: { done: n + 1, total: list.length } });
    if (!ok) break;
  }
  set({ batch: null });
}

export const clearGradeNote = () => set({ note: null });
