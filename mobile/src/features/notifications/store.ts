import { useEffect, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { api } from "~/lib/data";
import { noticesSeen } from "~/lib/noticeTask";
import { supabase } from "~/lib/supabase";

// Уведомления аккаунта — как lib/useNotifications.ts сайта: общий снимок для колокольчика и экрана.
// GET /api/notifications → { items, unread }; POST { ids: "all" | uuid[] } — отметить прочитанными.
// Опрос раз в минуту, пока приложение на экране (один на всё приложение, сколько бы колокольчиков ни было).

export type Notice = { id: string; kind: string; title: string; body: string | null; link: string | null; read_at: string | null; created_at: string };
/** recent — прочитанные на этом экране только что: их ещё подсвечиваем как новые, пока экран открыт. */
export type NoticeSnap = { items: Notice[]; unread: number; loaded: boolean; failed: boolean; user: string | null; recent: string[] };

let snap: NoticeSnap = { items: [], unread: 0, loaded: false, failed: false, user: null, recent: [] };
const subs = new Set<() => void>();
const emit = (next: NoticeSnap) => {
  snap = next;
  subs.forEach((f) => f());
};
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => { subs.delete(f); };
};

let inflight: Promise<void> | null = null;
export function refreshNotifications(): Promise<void> {
  inflight ??= (async () => {
    const { data } = await supabase.auth.getSession();
    const user = data.session?.user.id ?? null;
    if (!user) {
      emit({ items: [], unread: 0, loaded: false, failed: false, user: null, recent: [] });
      return;
    }
    // Другой аккаунт на этом телефоне — старый список не показываем.
    if (snap.user && snap.user !== user) emit({ items: [], unread: 0, loaded: false, failed: false, user, recent: [] });
    const r = await api("/api/notifications", { headers: { "cache-control": "no-store" } }).catch(() => null);
    const j = r?.ok ? ((await r.json().catch(() => null)) as { items?: Notice[]; unread?: number } | null) : null;
    if (j) {
      emit({ ...snap, items: j.items ?? [], unread: j.unread ?? 0, loaded: true, failed: false, user });
      void noticesSeen(j.items ?? []);
    }
    else emit({ ...snap, failed: true, user });
  })().finally(() => { inflight = null; });
  return inflight;
}

/** Отметить всё прочитанным — сразу на экране, затем на сервере (как страница /notifications сайта). */
export async function markAllRead(): Promise<void> {
  if (!snap.unread) return;
  const now = new Date().toISOString();
  const ids = snap.items.filter((n) => !n.read_at).map((n) => n.id);
  emit({ ...snap, unread: 0, recent: [...new Set([...snap.recent, ...ids])], items: snap.items.map((n) => ({ ...n, read_at: n.read_at ?? now })) });
  await api("/api/notifications", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ids: "all" }) }).catch(() => undefined);
}

/** Экран уведомлений закрыт — подсветку «новое» больше не держим. */
export function clearRecent() {
  if (snap.recent.length) emit({ ...snap, recent: [] });
}

/** Отметить прочитанными отдельные уведомления. */
export async function markRead(ids: string[]): Promise<void> {
  const unread = ids.filter((id) => snap.items.some((n) => n.id === id && !n.read_at));
  if (!unread.length) return;
  const now = new Date().toISOString();
  emit({ ...snap, unread: Math.max(0, snap.unread - unread.length), items: snap.items.map((n) => (unread.includes(n.id) ? { ...n, read_at: n.read_at ?? now } : n)) });
  await api("/api/notifications", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ids: unread.slice(0, 100) }) }).catch(() => undefined);
}

// Опрос: пока есть хоть один подписчик и приложение активно — раз в минуту; вернулись в приложение — сразу.
let pollers = 0;
let timer: ReturnType<typeof setInterval> | null = null;
let appSub: { remove: () => void } | null = null;
function startPoll() {
  if (pollers++ > 0) return;
  void refreshNotifications();
  timer = setInterval(() => { if (AppState.currentState === "active") void refreshNotifications(); }, 60_000);
  appSub = AppState.addEventListener("change", (s) => { if (s === "active") void refreshNotifications(); });
}
function stopPoll() {
  if (--pollers > 0) return;
  if (timer) clearInterval(timer);
  timer = null;
  appSub?.remove();
  appSub = null;
}

/** Снимок уведомлений; poll — держать опрос, пока компонент на экране. */
export function useNotifications(poll = true): NoticeSnap {
  const s = useSyncExternalStore(subscribe, () => snap, () => snap);
  useEffect(() => {
    if (!poll) return;
    startPoll();
    return stopPoll;
  }, [poll]);
  return s;
}
