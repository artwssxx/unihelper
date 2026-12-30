import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import {
  advance, mergeSessions, nextFocus, pauseTimer, readTimer, resumeTimer, startTimer, stopTimer,
  type StudySession, type Subject, type TimerEvent, type TimerMode, type TimerState,
} from "@/lib/studyTimer";
import { patchMe, saveData, type UserData } from "~/lib/data";
import { supabase } from "~/lib/supabase";
import { syncTimerAlerts } from "./notify";

// Таймер учёбы на телефоне — как lib/useStudyTimer.ts сайта: идущий таймер хранится моментами времени (AsyncStorage
// uh-study-timer), а не тиками, поэтому он «идёт» и при закрытом приложении; итог фаз считает advance при следующем
// открытии. Сессии — в данных ученика (store.studySessions, слияние по id с учётом removed), как на сайте.
// Не ушедшие на сервер сессии (нет связи) лежат в uh-study-pending и уходят при следующей возможности.

const KEY = "uh-study-timer";
const PENDING = "uh-study-pending";

type Data = UserData & { studySessions?: StudySession[]; removed?: string[] };

let state: TimerState | null = null;
let ready = false;
let pending: StudySession[] = [];
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

const loaded = Promise.all([AsyncStorage.getItem(KEY), AsyncStorage.getItem(PENDING)])
  .then(([raw, p]) => {
    if (!ready) state = raw ? readTimer(JSON.parse(raw)) : null;
    pending = mergeSessions(pending, p ? JSON.parse(p) : []);
  })
  .catch(() => {})
  .finally(() => { ready = true; emit(); });

// Другой аккаунт на этом телефоне не продолжает чужой таймер (ключи удаляет clearData при выходе).
supabase.auth.onAuthStateChange((e) => {
  if (e !== "SIGNED_OUT") return;
  state = null;
  pending = [];
  emit();
  void syncTimerAlerts(null);
});

function write(s: TimerState | null) {
  state = s;
  ready = true;
  emit();
  (s ? AsyncStorage.setItem(KEY, JSON.stringify(s)) : AsyncStorage.removeItem(KEY)).catch(() => {});
  void syncTimerAlerts(s);
}

const savePending = () => AsyncStorage.setItem(PENDING, JSON.stringify(pending)).catch(() => {});

let flushing: Promise<void> | null = null;
/** Отправить накопленные сессии: свежие данные с сервера + наши (слияние по id, удалённые не возвращаем). */
export function flushSessions(): Promise<void> {
  if (flushing || !pending.length) return flushing ?? Promise.resolve();
  flushing = (async () => {
    const batch = pending;
    const ok = await saveData((d) => ({ ...d, studySessions: mergeSessions(d.studySessions, batch, (d.removed as string[] | undefined) ?? []) }));
    if (ok) {
      const sent = new Set(batch.map((x) => x.id));
      pending = pending.filter((x) => !sent.has(x.id));
      void savePending();
    }
  })().finally(() => { flushing = null; });
  return flushing;
}

function saveSessions(xs: StudySession[]) {
  if (!xs.length) return;
  pending = mergeSessions(pending, xs);
  void savePending();
  // Сразу на экране (статистика, строка на главной), сервер — следом.
  patchMe((d) => {
    const cur = d as Data;
    return { ...cur, studySessions: mergeSessions(cur.studySessions, xs, cur.removed ?? []) } as UserData;
  });
  void flushSessions();
}

/** Удалить ошибочное занятие: из сессий и в removed — чтобы слияние устройств его не вернуло. */
export async function removeSession(id: string): Promise<boolean> {
  pending = pending.filter((x) => x.id !== id);
  void savePending();
  const drop = (d: Data): Data => ({ ...d, studySessions: (d.studySessions ?? []).filter((x) => x.id !== id), removed: [...new Set([...(d.removed ?? []), id])].slice(-300) });
  patchMe((d) => drop(d as Data) as UserData);
  return saveData((d) => drop(d as Data) as Record<string, unknown>);
}

/** Сессии ученика: с сервера и ещё не отправленные. */
export function sessionsOf(data: UserData | undefined): StudySession[] {
  return mergeSessions((data as Data | undefined)?.studySessions, pending, (data as Data | undefined)?.removed ?? []);
}

/** Довести таймер до «сейчас»: завершённые фазы — в сессии. События — конец фокуса или перерыва. */
function sync(now = Date.now()): TimerEvent[] {
  if (!state) return [];
  const r = advance(state, now);
  if (!r.events.length) return [];
  saveSessions(r.sessions);
  write(r.state);
  return r.events;
}

export const timer = {
  start(mode: TimerMode, subject: Subject, opts?: { focusMin?: number; breakMin?: number }) { write(startTimer(mode, subject, Date.now(), opts)); },
  pause() {
    sync();
    if (state) write(pauseTimer(state, Date.now()));
  },
  resume() { if (state) write(resumeTimer(state, Date.now())); },
  next() { if (state) write(nextFocus(state, Date.now())); },
  stop() {
    if (!state) return;
    saveSessions(stopTimer(state, Date.now()));
    write(null);
  },
  setSubject(subject: Subject) { if (state) write({ ...state, subject }); },
  /** Переставить уведомления (например, после того как ученик разрешил их). */
  resyncAlerts() { void syncTimerAlerts(state); },
};

const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const snap = () => state;
/** Сколько открыто основных экранов таймера: пока он есть, итоги фаз считает он (и подаёт сигнал), а не строка на главной. */
let mains = 0;

/**
 * Таймер для экрана и главной: состояние, «сейчас» (тикает раз в секунду, пока таймер идёт и приложение открыто)
 * и признак, что сохранённое состояние прочитано. onEvent — конец фокуса или перерыва (сигнал, подпись).
 * passive — строка на главной: итоги фаз считает, только когда экран таймера не открыт (иначе он пропустит сигнал).
 */
export function useStudyTimer(onEvent?: (e: TimerEvent) => void, passive = false) {
  const s = useSyncExternalStore(subscribe, snap, snap);
  const isReady = useSyncExternalStore(subscribe, () => ready, () => ready);
  const [now, setNow] = useState(() => Date.now());
  const running = s?.runningSince != null;
  const handler = useRef(onEvent);
  useEffect(() => { handler.current = onEvent; });

  useEffect(() => {
    if (passive) return;
    mains++;
    return () => { mains--; };
  }, [passive]);

  useEffect(() => {
    let off = false;
    const tick = () => {
      if (off) return;
      const t = Date.now();
      setNow(t);
      if (!passive || mains === 0) for (const e of sync(t)) handler.current?.(e);
    };
    void loaded.then(tick);
    void flushSessions();
    if (!running) return () => { off = true; };
    let id: ReturnType<typeof setInterval> | null = AppState.currentState === "active" ? setInterval(tick, 1000) : null;
    const sub = AppState.addEventListener("change", (st) => {
      if (st === "active") {
        tick();
        id ??= setInterval(tick, 1000);
      } else if (id) {
        clearInterval(id);
        id = null;
      }
    });
    return () => {
      off = true;
      if (id) clearInterval(id);
      sub.remove();
    };
  }, [running, passive]);

  return { state: s, ready: isReady, now };
}

