import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useRef, useSyncExternalStore } from "react";
import type { ChatSummary, Post, PublicProfile } from "@/lib/community";
import { unreadTotal, visibleChats } from "@/lib/communityView";
import { supabase } from "~/lib/supabase";
import { C, type MeRes, type Res } from "./api";

// Общее состояние комьюнити на телефоне: моя карточка и блокировки, список чатов, карточки людей и проекты,
// которые уже видели (экраны участника и проекта открываются сразу). Только в памяти, кроме имён заблокированных
// (ключ uh-cache-* — его удаляет выход из аккаунта).

type State = {
  me: MeRes | null;
  meError: string | null;
  chats: ChatSummary[] | null;
  profiles: Record<string, PublicProfile>;
  posts: Record<string, Post>;
  blockedNames: Record<string, string>;
};

const EMPTY: State = { me: null, meError: null, chats: null, profiles: {}, posts: {}, blockedNames: {} };
let state: State = EMPTY;
const subs = new Set<() => void>();
const set = (p: Partial<State>) => { state = { ...state, ...p }; subs.forEach((f) => f()); };
const BLOCKED_KEY = "uh-cache-community-blocked";

AsyncStorage.getItem(BLOCKED_KEY)
  .then((v) => { if (v) set({ blockedNames: { ...JSON.parse(v), ...state.blockedNames } }); })
  .catch(() => {});

// Другой аккаунт на этом телефоне не должен увидеть чужие чаты и карточки.
supabase.auth.onAuthStateChange((e) => { if (e === "SIGNED_OUT") state = EMPTY; });

export const getCommunity = () => state;

export async function loadMe(): Promise<void> {
  const r = await C.me();
  if (r.ok) set({ me: r.data, meError: null });
  else set({ meError: r.message ?? (r.status === 0 ? "Нет связи с сервером. Проверь интернет." : "Комьюнити сейчас недоступно.") });
}

let chatsInflight: Promise<void> | null = null;
export function loadChats(): Promise<void> {
  if (chatsInflight) return chatsInflight;
  chatsInflight = (async () => {
    const r = await C.chats();
    if (r.ok) set({ chats: r.data.items });
    else if (!state.chats) set({ chats: [] });
    chatsInflight = null;
  })();
  return chatsInflight;
}

/** Запомнить карточки (из ленты людей, авторов проектов, участников организации). */
export function rememberProfiles(list: (PublicProfile | null | undefined)[]) {
  const next = { ...state.profiles };
  let changed = false;
  for (const p of list) if (p) { next[p.userId] = p; changed = true; }
  if (changed) set({ profiles: next });
}

export function rememberPosts(list: Post[]) {
  const next = { ...state.posts };
  for (const p of list) next[p.id] = p;
  set({ posts: next });
  rememberProfiles(list.map((p) => p.author));
}

export function forgetPost(id: string) {
  const next = { ...state.posts };
  delete next[id];
  set({ posts: next });
}

export function patchPost(id: string, patch: Partial<Post>) {
  const cur = state.posts[id];
  if (cur) set({ posts: { ...state.posts, [id]: { ...cur, ...patch } } });
}

/** Отметить чат прочитанным на экране (сервер отмечает сам, когда отдаёт сообщения). */
export function markChatRead(id: string) {
  if (state.chats?.some((c) => c.id === id && c.unread > 0)) set({ chats: state.chats.map((c) => (c.id === id ? { ...c, unread: 0 } : c)) });
}

const saveNames = (names: Record<string, string>) => AsyncStorage.setItem(BLOCKED_KEY, JSON.stringify(names)).catch(() => {});

/** Заблокировать: человек пропадает из людей, проектов, чатов и сообщений сразу, сервер — при следующей загрузке. */
export async function blockUser(userId: string, name: string): Promise<Res<{ ok: true }>> {
  const r = await C.block(userId, true);
  if (r.ok) {
    const me = state.me ? { ...state.me, blocked: [...new Set([...state.me.blocked, userId])] } : state.me;
    const blockedNames = { ...state.blockedNames, [userId]: name };
    set({ me, blockedNames });
    saveNames(blockedNames);
  }
  return r;
}

export async function unblockUser(userId: string): Promise<Res<{ ok: true }>> {
  const r = await C.block(userId, false);
  if (r.ok) {
    const me = state.me ? { ...state.me, blocked: state.me.blocked.filter((x) => x !== userId) } : state.me;
    const blockedNames = { ...state.blockedNames };
    delete blockedNames[userId];
    set({ me, blockedNames });
    saveNames(blockedNames);
  }
  return r;
}

const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const snap = () => state;

export function useCommunity() {
  const s = useSyncExternalStore(subscribe, snap, snap);
  const blocked = s.me?.blocked ?? [];
  const chats = s.chats ? visibleChats(s.chats, blocked) : null;
  return { ...s, blocked, chats, unread: chats ? unreadTotal(chats) : 0, hasCard: Boolean(s.me?.profile) };
}

// Обновление свайпом вниз на главном экране комьюнити: открытая вкладка перезагружает свой список.
const refreshers = new Set<{ current: () => unknown }>();

export function useRefresher(fn: () => unknown) {
  const ref = useRef(fn);
  useEffect(() => { ref.current = fn; });
  useEffect(() => {
    refreshers.add(ref);
    return () => { refreshers.delete(ref); };
  }, []);
}

export const refreshAll = () => Promise.all([...refreshers].map((r) => Promise.resolve(r.current())));
