import * as Haptics from "expo-haptics";
import { useSyncExternalStore } from "react";
import type { AppReview, SectionScore } from "@/lib/appReview";
import { runReview, saveReview } from "./api";
import type { ReviewData } from "./model";

// Разбор идёт вне экрана: ученик может уйти и вернуться — состояние и результат не теряются.

type State = {
  startedAt: number | null;
  error: string | null;
  limited: boolean;
  /** Разбор получен, но не сохранился в аккаунте — можно сохранить ещё раз. */
  unsaved: AppReview | null;
  /** Оценки разделов прошлого разбора — после нового показываем, что изменилось. */
  prev: SectionScore[] | null;
};
let state: State = { startedAt: null, error: null, limited: false, unsaved: null, prev: null };
const subs = new Set<() => void>();
const set = (p: Partial<State>) => { state = { ...state, ...p }; subs.forEach((f) => f()); };
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const get = () => state;

export const useRunner = () => useSyncExternalStore(subscribe, get, get);

export async function startReview(d: ReviewData, current: AppReview | undefined) {
  if (state.startedAt) return;
  set({ startedAt: Date.now(), error: null, limited: false, unsaved: null });
  try {
    const { review, limited } = await runReview(d);
    set({ prev: current?.sections ?? null, limited });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    if (!(await saveReview(review))) set({ unsaved: review });
  } catch {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    set({ error: "Не получилось сделать разбор. Проверь интернет и попробуй через минуту." });
  } finally {
    set({ startedAt: null });
  }
}

export async function retrySave() {
  const r = state.unsaved;
  if (!r) return;
  set({ unsaved: null });
  if (!(await saveReview(r))) set({ unsaved: r });
}

export const clearRunnerNote = () => set({ error: null, limited: false });
