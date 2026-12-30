import { useSyncExternalStore } from "react";
import type { PublicProfile } from "@/lib/community";
import type { FriendsOnEvents, FriendsState, InviteCandidate, Relation } from "@/lib/friends";
import { call, type Res } from "~/features/community/api";
import { supabase } from "~/lib/supabase";

// Друзья — те же API сайта (app/api/friends/*) с токеном приложения: список и заявки, мой код ссылки,
// карточка по коду, приглашения на ивенты и «кто из друзей идёт». Общий снимок списка — экран друзей,
// карточка участника и ивенты видят одно и то же.

const enc = encodeURIComponent;

export const F = {
  state: () => call<FriendsState>("/api/friends"),
  act: (action: "accept" | "decline" | "cancel" | "remove" | "request", userId: string) => call<{ ok: true; relation: Relation }>("/api/friends", "POST", { action, userId }),
  requestByCode: (code: string) => call<{ ok: true; relation: Relation }>("/api/friends", "POST", { action: "request", code }),
  byCode: (code: string) => call<{ code: string; person: PublicProfile; relation: Relation }>(`/api/friends/code?code=${enc(code)}`),
  resetCode: () => call<{ ok: true; code: string }>("/api/friends/code", "POST"),
  inviteList: (eventId: string) => call<{ friends: InviteCandidate[]; left: number }>(`/api/friends/invite?eventId=${enc(eventId)}`),
  invite: (eventId: string, userIds: string[]) => call<{ ok: true; sent: number; left: number; skipped?: number }>("/api/friends/invite", "POST", { eventId, userIds }),
  onEvents: () => call<FriendsOnEvents>("/api/friends/events"),
};

type State = { data: FriendsState | null; error: string | null; notReady: boolean };
const EMPTY: State = { data: null, error: null, notReady: false };
let state: State = EMPTY;
const subs = new Set<() => void>();
const set = (p: Partial<State>) => { state = { ...state, ...p }; subs.forEach((f) => f()); };

supabase.auth.onAuthStateChange((e) => { if (e === "SIGNED_OUT") state = EMPTY; });

let inflight: Promise<void> | null = null;
export function loadFriends(): Promise<void> {
  inflight ??= (async () => {
    const r = await F.state();
    if (r.ok) set({ data: r.data, error: null, notReady: false });
    else if (r.error === "not_ready") set({ notReady: true, error: null });
    else set({ error: r.message ?? (r.status === 0 ? "Нет связи с сервером. Проверь интернет." : "Друзья сейчас недоступны. Попробуй позже.") });
  })().finally(() => { inflight = null; });
  return inflight;
}

/** Действие с заявкой или дружбой; после — свежий список. */
export async function friendAction(action: "accept" | "decline" | "cancel" | "remove" | "request", userId: string): Promise<Res<{ ok: true; relation: Relation }>> {
  const r = await F.act(action, userId);
  await loadFriends();
  return r;
}

export function setMyCode(code: string) {
  if (state.data) set({ data: { ...state.data, code } });
}

/** Кто мы с участником друг другу — по списку друзей и заявок (null — список ещё не загружен). */
export function relationWith(s: FriendsState | null, userId: string): Relation | null {
  if (!s) return null;
  if (s.friends.some((p) => p.userId === userId)) return "friends";
  if (s.incoming.some((p) => p.userId === userId)) return "incoming";
  if (s.outgoing.some((p) => p.userId === userId)) return "outgoing";
  return "none";
}

const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const snap = () => state;
export const useFriends = () => useSyncExternalStore(subscribe, snap, snap);
