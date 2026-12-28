import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";
import type { EventItem } from "@/lib/content/events";
import type { Profile, Program } from "@/lib/types";
import { SITE } from "./config";
import { supabase } from "./supabase";

// Данные ученика и контент — с того же сервера, что у сайта. Последняя копия хранится на телефоне:
// приложение открывается сразу, а свежие данные подтягиваются в фоне.

export type StepStatus = "todo" | "doing" | "done";
export type UserData = {
  profile?: Profile;
  contact?: { fullName?: string };
  myPrograms?: string[];
  roadmap?: Record<string, StepStatus>;
  mocks?: { id: string; type: string; mode?: string; at?: string; score?: number; band?: number; scaled?: { low: number; high: number } }[];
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

export async function clearData() {
  set({ me: null, content: null, error: null, at: 0 });
  await AsyncStorage.removeItem(CACHE).catch(() => {});
}

export function useData(): State {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state, () => state);
}
