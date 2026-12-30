import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { careerResult, cleanAnswers, withChosen, type CareerResult, type CareerState } from "@/lib/career";
import type { Major, Profile } from "@/lib/types";
import { patchMe, saveData, useData, type UserData } from "~/lib/data";
import { supabase } from "~/lib/supabase";

// Профориентация на телефоне: ответы теста — в данных ученика (store.career, как на сайте), но не по запросу на каждое
// нажатие: новые ответы копятся (и лежат на телефоне в uh-career-pending, если приложение закроют) и уходят пачкой
// через пару секунд, при уходе с экрана и при сворачивании. Все записи — по очереди, чтобы «заново» не смешалось с ответами.

const PENDING = "uh-career-pending";
type Data = UserData & { career?: CareerState; activities?: unknown[]; scores?: unknown[] };

let pending: Record<string, number> = {};
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const savePending = () => AsyncStorage.setItem(PENDING, JSON.stringify(pending)).catch(() => {});

AsyncStorage.getItem(PENDING)
  .then((raw) => {
    if (!raw) return;
    pending = { ...cleanAnswers(JSON.parse(raw)), ...pending };
    emit();
  })
  .catch(() => {});

supabase.auth.onAuthStateChange((e) => {
  if (e === "SIGNED_OUT") { pending = {}; emit(); }
});

const now = () => new Date().toISOString();
const careerOf = (d: Record<string, unknown> | UserData | undefined): CareerState => ((d as Data | undefined)?.career ?? { answers: {}, updatedAt: "" });

let queue: Promise<unknown> = Promise.resolve();
/** Записать изменение теста: свежие данные с сервера → правка → сохранение (по очереди). */
function enqueue(fn: (c: CareerState, d: Record<string, unknown>) => Record<string, unknown>): Promise<boolean> {
  const run = queue.then(() => saveData((d) => fn(careerOf(d), d)));
  queue = run.catch(() => false);
  return run;
}

let timer: ReturnType<typeof setTimeout> | null = null;
/** Отправить накопленные ответы; ушедшие убираем из очереди, если их не поменяли, пока шёл запрос. */
export function flushAnswers(): Promise<boolean> {
  if (timer) { clearTimeout(timer); timer = null; }
  const batch = { ...pending };
  if (!Object.keys(batch).length) return Promise.resolve(true);
  return enqueue((c, d) => ({ ...d, career: { ...c, answers: { ...cleanAnswers(c.answers), ...batch }, updatedAt: now() } })).then((ok) => {
    if (ok) {
      for (const [k, v] of Object.entries(batch)) if (pending[k] === v) delete pending[k];
      pending = { ...pending };
      void savePending();
      emit();
    }
    return ok;
  });
}

export function answer(id: string, v: number) {
  pending = { ...pending, [id]: v };
  void savePending();
  emit();
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => { void flushAnswers(); }, 2500);
}

/** Показать результат: ответы, время, код — одной записью (и сразу на экране). */
export async function finish(code: string): Promise<boolean> {
  if (timer) { clearTimeout(timer); timer = null; }
  const batch = { ...pending };
  const at = now();
  const apply = (c: CareerState): CareerState => ({ ...c, answers: { ...cleanAnswers(c.answers), ...batch }, finishedAt: at, code, explanation: null, updatedAt: at });
  patchMe((d) => ({ ...d, career: apply(careerOf(d)) }) as UserData);
  const ok = await enqueue((c, d) => ({ ...d, career: apply(c) }));
  if (ok) {
    for (const [k, v] of Object.entries(batch)) if (pending[k] === v) delete pending[k];
    pending = { ...pending };
    void savePending();
    emit();
  }
  return ok;
}

/** Начать заново: ответы стираются, выбранные направления в профиле и скрытая подсказка остаются. */
export function restart(): Promise<boolean> {
  if (timer) { clearTimeout(timer); timer = null; }
  pending = {};
  void savePending();
  emit();
  const apply = (c: CareerState): CareerState => ({ answers: {}, updatedAt: now(), finishedAt: null, code: null, chosen: c.chosen, hintOff: c.hintOff });
  patchMe((d) => ({ ...d, career: apply(careerOf(d)) }) as UserData);
  return enqueue((c, d) => ({ ...d, career: apply(c) }));
}

/** Объяснение Юни — в career.explanation (только для этого кода). */
export function saveExplanation(text: string, code: string): Promise<boolean> {
  const at = now();
  const apply = (c: CareerState): CareerState => ({ ...c, explanation: { text, source: "ai", code, at }, updatedAt: at });
  patchMe((d) => ({ ...d, career: apply(careerOf(d)) }) as UserData);
  return enqueue((c, d) => ({ ...d, career: apply(c) }));
}

/** «Сделать основным» / «Добавить направлением»: направления профиля и выбранное в тесте — одной записью. */
export function saveMajors(patch: Pick<Profile, "major" | "majors">, major: Major): Promise<boolean> {
  const apply = (d: Record<string, unknown> | UserData) => {
    const p = (d as Data).profile;
    return p ? { ...d, profile: { ...p, ...patch }, career: withChosen(careerOf(d), major) } : d;
  };
  patchMe((d) => apply(d) as UserData);
  return enqueue((_c, d) => apply(d) as Record<string, unknown>);
}

const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const snap = () => pending;

/** Тест и результат: сохранённое состояние + ещё не ушедшие ответы; результат — когда тест закончен. */
export function useCareer() {
  const { me } = useData();
  const extra = useSyncExternalStore(subscribe, snap, snap);
  // Открыли экран — досылаем то, что не ушло в прошлый раз; уход с экрана и сворачивание — ответы уходят сразу.
  useEffect(() => {
    void flushAnswers();
    const sub = AppState.addEventListener("change", (s) => { if (s !== "active") void flushAnswers(); });
    return () => { sub.remove(); void flushAnswers(); };
  }, []);
  const data = me?.data as Data | undefined;
  const career = careerOf(data);
  const answers = { ...cleanAnswers(career.answers), ...extra };
  const profile = data?.profile ?? null;
  let result: CareerResult | null = null;
  if (profile && career.finishedAt) {
    result = careerResult({
      answers, profile,
      activities: data?.activities as Parameters<typeof careerResult>[0]["activities"],
      mocks: data?.mocks,
      scores: data?.scores as Parameters<typeof careerResult>[0]["scores"],
    });
  }
  return { loaded: Boolean(me), profile, career, answers, result, data };
}
