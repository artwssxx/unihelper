"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { load, update } from "./clientStore";
import {
  advance, mergeSessions, nextFocus, pauseTimer, readTimer, resumeTimer, startTimer, stopTimer,
  type StudySession, type Subject, type TimerEvent, type TimerMode, type TimerState,
} from "./studyTimer";

// Идущий таймер учёбы — только в этом браузере (localStorage uh-study-timer): моменты времени, без тиков.
// Сессии — в данных ученика (store.studySessions), синхронизируются с аккаунтом. Вкладки видят изменения друг друга.

const KEY = "uh-study-timer";
const EVENT = "uh-study-timer";
let cache: { raw: string | null; state: TimerState | null } = { raw: null, state: null };

function read(): TimerState | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw !== cache.raw) cache = { raw, state: raw ? readTimer(JSON.parse(raw)) : null };
  } catch {
    cache = { raw: null, state: null };
  }
  return cache.state;
}

function write(s: TimerState | null) {
  try {
    if (s) localStorage.setItem(KEY, JSON.stringify(s));
    else localStorage.removeItem(KEY);
  } catch {}
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb: () => void) {
  const onStorage = (e: StorageEvent) => (e.key === KEY || e.key === null) && cb();
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", onStorage);
  };
}

function saveSessions(xs: StudySession[]) {
  if (!xs.length || load().demo?.active) return;
  update((s) => ({ studySessions: mergeSessions(s.studySessions, xs, s.removed) }));
}

/** Довести таймер до «сейчас»: завершённые фазы — в сессии. Возвращает события (конец фокуса, перерыва). */
function sync(now = Date.now()): TimerEvent[] {
  const cur = read();
  if (!cur) return [];
  const r = advance(cur, now);
  if (!r.events.length) return [];
  saveSessions(r.sessions);
  write(r.state);
  return r.events;
}

/**
 * Таймер учёбы для страницы и главной: состояние, «сейчас» (тикает раз в секунду, пока таймер идёт и вкладка видна)
 * и действия. onEvent — конец фокуса или перерыва, пока страница открыта (звук, вибрация).
 * passive — только смотреть (второй потребитель на той же странице): итоги фаз считает основной, иначе он пропустит сигнал.
 */
export function useStudyTimer(onEvent?: (e: TimerEvent) => void, passive = false) {
  const state = useSyncExternalStore(subscribe, read, () => null);
  const [now, setNow] = useState(0);
  const running = state?.runningSince != null;
  const handler = useRef(onEvent);
  useEffect(() => {
    handler.current = onEvent;
  });

  useEffect(() => {
    const tick = () => {
      const t = Date.now();
      setNow(t);
      if (!passive) for (const e of sync(t)) handler.current?.(e);
    };
    tick();
    if (!running) return;
    const id = window.setInterval(() => document.visibilityState === "visible" && tick(), 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [running, passive]);

  const start = useCallback((mode: TimerMode, subject: Subject, opts?: { focusMin?: number; breakMin?: number }) => write(startTimer(mode, subject, Date.now(), opts)), []);
  const pause = useCallback(() => {
    sync();
    const s = read();
    if (s) write(pauseTimer(s, Date.now()));
  }, []);
  const resume = useCallback(() => {
    const s = read();
    if (s) write(resumeTimer(s, Date.now()));
  }, []);
  const next = useCallback(() => {
    const s = read();
    if (s) write(nextFocus(s, Date.now()));
  }, []);
  const stop = useCallback(() => {
    const s = read();
    if (!s) return;
    saveSessions(stopTimer(s, Date.now()));
    write(null);
  }, []);
  const setSubject = useCallback((subject: Subject) => {
    const s = read();
    if (s) write({ ...s, subject });
  }, []);

  return { state, now: now || null, start, pause, resume, next, stop, setSubject };
}
