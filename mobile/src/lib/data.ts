import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";
import type { EventItem } from "@/lib/content/events";
import { LIMITS } from "@/lib/plans";
import type { Profile, Program } from "@/lib/types";
import { SITE } from "./config";
import { supabase } from "./supabase";

// Данные ученика и контент — с того же сервера, что у сайта. Последняя копия хранится на телефоне:
// приложение открывается сразу, а свежие данные подтягиваются в фоне.

export type StepStatus = "todo" | "doing" | "done";
/** Как MockHistoryItem в lib/clientStore.ts (сайт). */
export type MockHistory = {
  attemptId: string; exam: "sat" | "ielts"; section: "math" | "rw" | "reading" | "writing"; mode: "light" | "hard";
  status: "completed" | "interrupted"; finishedAt: string; scoreLow?: number; scoreHigh?: number; band?: number;
  weakDomains?: string[]; part?: string; raw?: { correct: number; total: number }; level?: number;
};
export type UserData = {
  profile?: Profile;
  contact?: { fullName?: string };
  myPrograms?: string[];
  roadmap?: Record<string, StepStatus>;
  mocks?: MockHistory[];
  strengthHistory?: { score: number; at: string }[];
};
export type Me = { user: { id: string; email?: string | null; name?: string | null }; data: UserData; plan: "pro" | "free"; planExpiresAt: string | null; planSource: string | null };
export type Content = { programs: Program[]; events: EventItem[] };
type State = { me: Me | null; content: Content | null; loading: boolean; error: string | null; at: number };

let state: State = { me: null, content: null, loading: false, error: null, at: 0 };
const subs = new Set<() => void>();
const set = (p: Partial<State>) => { state = { ...state, ...p }; subs.forEach((f) => f()); };
const CACHE = "uh-cache-v1";

export async function api(path: string, init: RequestInit = {}): Promise<Response> {
  const { data } = await supabase.auth.getSession();
  const headers = new Headers(init.headers);
  if (data.session) headers.set("authorization", `Bearer ${data.session.access_token}`);
  headers.set("x-uh-lang", "ru");
  return fetch(SITE + path, { ...init, headers });
}

export async function loadCache() {
  try {
    const raw = await AsyncStorage.getItem(CACHE);
    if (raw && !state.me) set(JSON.parse(raw));
  } catch {}
}

let inflight: Promise<void> | null = null;
export function refresh(): Promise<void> {
  if (inflight) return inflight;
  set({ loading: true, error: null });
  inflight = (async () => {
    try {
      const [m, c] = await Promise.all([api("/api/me/state"), api("/api/content")]);
      if (!m.ok) throw new Error(m.status === 401 ? "auth" : `me ${m.status}`);
      const me = (await m.json()) as Me;
      const content = c.ok ? ((await c.json()) as Content) : state.content;
      set({ me, content, loading: false, at: Date.now() });
      AsyncStorage.setItem(CACHE, JSON.stringify({ me, content, at: Date.now() })).catch(() => {});
    } catch (e) {
      set({ loading: false, error: e instanceof Error ? e.message : "error" });
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

// Данные ученика на телефоне — при выходе удаляем всё, чтобы следующий аккаунт на этом телефоне их не увидел (тема остаётся).
const PERSONAL = /^uh-(cache|checkin|mock-|quiz-draft|yuni)/;

export async function clearData() {
  set({ me: null, content: null, error: null, at: 0 });
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => PERSONAL.test(k));
    if (keys.length) await AsyncStorage.multiRemove(keys);
  } catch {}
}

export function useData(): State {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state, () => state);
}

/** Изменить данные ученика без потерь: берём свежее состояние с сервера (сайт мог что-то поменять), правим, сохраняем целиком. */
export async function saveData(patch: (d: Record<string, unknown>) => Record<string, unknown>): Promise<boolean> {
  try {
    const fresh = await api("/api/me/state");
    if (!fresh.ok) return false;
    const cur = ((await fresh.json()) as { data?: Record<string, unknown> }).data ?? {};
    const res = await api("/api/me/state", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ data: patch(cur) }) });
    if (!res.ok) return false;
    await refresh();
    return true;
  } catch {
    return false;
  }
}

/** Поправить данные на экране сразу (до ответа сервера). */
export function patchMe(fn: (d: UserData) => UserData) {
  if (state.me) set({ me: { ...state.me, data: fn(state.me.data) } });
}

/** «Мой список»: добавить или убрать программу (сразу на экране, затем на сервере). Лимит Free — как на сайте (LIMITS). */
export async function toggleMine(id: string): Promise<"added" | "removed" | "limit" | "error"> {
  const cur = state.me?.data.myPrograms ?? [];
  const has = cur.includes(id);
  const limit = LIMITS[state.me?.plan === "pro" ? "pro" : "free"].myPrograms;
  if (!has && cur.length >= limit) return "limit";
  patchMe((d) => ({ ...d, myPrograms: has ? (d.myPrograms ?? []).filter((x) => x !== id) : [...(d.myPrograms ?? []), id] }));
  const ok = await saveData((d) => {
    const list = Array.isArray(d.myPrograms) ? (d.myPrograms as string[]) : [];
    return { ...d, myPrograms: has ? list.filter((x) => x !== id) : list.includes(id) ? list : [...list, id] };
  });
  if (!ok) { refresh(); return "error"; }
  return has ? "removed" : "added";
}
