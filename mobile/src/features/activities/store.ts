import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { profilePatch, type ActivityItem, type ItemKind } from "@/lib/activities";
import type { Profile } from "@/lib/types";
import { getDataState, patchMe, saveData, useData, type Me, type UserData } from "~/lib/data";
import { applyOps, fromData, moved, patchNote, pushOp, sameList, type Op, type Slice } from "./model";

// Активности и награды на телефоне. Правки — операции (добавить/изменить, удалить, оценка, порядок), они сразу видны
// на экране, лежат копией на телефоне (ключ с префиксом uh-cache — clearData() стирает его при выходе) и уходят в аккаунт
// пачкой: свежие данные аккаунта → операции → сохранение целиком (saveData). Правила те же, что у сайта
// (lib/stateMerge.ts): записи по id, удалённые id копятся в `removed` и не возвращаются; анкету список только поднимает
// (profilePatch), как save() на странице /activities сайта.

const KEY = "uh-cache-activities-v1";
const SYNC_DELAY = 1200;
const VERIFY_MS = 60_000;

export type SyncStatus = "idle" | "pending" | "saving" | "saved" | "error";
type Local = { uid: string | null; ops: Op[] };
type Snap = { local: Local; loaded: boolean; status: SyncStatus; notice: string | null };

let snap: Snap = { local: { uid: null, ops: [] }, loaded: false, status: "idle", notice: null };
/** Последняя отправленная пачка: проверяем, что её не затёрло параллельное сохранение (другой раздел, сайт). */
let sent: { ops: Op[]; at: number; retried: boolean } | null = null;
let lastMe: Me | null = null;
/** Пачка, которая сейчас уходит: с ней новые правки не склеиваем и после сохранения убираем именно её. */
let inflight: Op[] = [];
const subs = new Set<() => void>();
const set = (p: Partial<Snap>) => { snap = { ...snap, ...p }; subs.forEach((f) => f()); };
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const getSnap = () => snap;

const dataOf = (me: Me | null | undefined) => (me?.data as Record<string, unknown> | undefined) ?? null;
/** Текущий список, как его видит экран: данные аккаунта + неотправленные правки. */
const view = (): Slice => applyOps(fromData(dataOf(getDataState().me)), snap.local.ops);

let persistTimer: ReturnType<typeof setTimeout> | null = null;
function persist() {
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => { AsyncStorage.setItem(KEY, JSON.stringify(snap.local)).catch(() => {}); }, 250);
}

let loading: Promise<void> | null = null;
function load(): Promise<void> {
  if (snap.loaded) return Promise.resolve();
  if (!loading) {
    loading = AsyncStorage.getItem(KEY)
      .then((raw) => {
        const saved = raw ? (JSON.parse(raw) as Partial<Local>) : null;
        const local: Local = { uid: saved?.uid ?? null, ops: Array.isArray(saved?.ops) ? saved.ops : [] };
        set({ local, loaded: true, status: local.ops.length ? "pending" : "idle" });
      })
      .catch(() => set({ loaded: true }))
      .finally(() => { loading = null; });
  }
  return loading;
}

/** Пришли данные аккаунта: чужие правки на телефоне — стираем; неотправленное — отправляем; затёртое — шлём ещё раз. */
function onRemote(me: Me | null) {
  if (!me || !snap.loaded || me === lastMe) return;
  lastMe = me;
  const uid = me.user.id;
  if (snap.local.uid && snap.local.uid !== uid) {
    sent = null;
    set({ local: { uid, ops: [] }, status: "idle" });
    persist();
    return;
  }
  if (!snap.local.uid) { set({ local: { ...snap.local, uid } }); persist(); }
  if (sent && !sent.retried && Date.now() - sent.at < VERIFY_MS) {
    const r = fromData(dataOf(me));
    if (!sameList(applyOps(r, sent.ops).activities, r.activities)) {
      sent = { ...sent, retried: true };
      set({ local: { ...snap.local, ops: [...sent.ops, ...snap.local.ops] } });
      persist();
    }
  }
  if (snap.local.ops.length) schedule(800);
}

let timer: ReturnType<typeof setTimeout> | null = null;
function schedule(delay = SYNC_DELAY) {
  if (timer) clearTimeout(timer);
  if (snap.status !== "saving") set({ status: "pending" });
  timer = setTimeout(() => { void flushActivities(); }, delay);
}

let chain: Promise<boolean> = Promise.resolve(true);
/** Отправить неотправленные правки сейчас (уход с экрана, сворачивание, удаление). */
export function flushActivities(): Promise<boolean> {
  if (timer) { clearTimeout(timer); timer = null; }
  chain = chain.then(async () => {
    const ops = snap.local.ops;
    if (!ops.length || !snap.local.uid || getDataState().me?.user.id !== snap.local.uid) return true;
    inflight = ops;
    set({ status: "saving" });
    const box: { out?: Record<string, unknown> } = {};
    const ok = await saveData((d) => {
      const s = applyOps(fromData(d), ops);
      const next: Record<string, unknown> = { ...d, activities: s.activities };
      if (s.removed.length) next.removed = s.removed;
      const profile = d.profile as Profile | undefined;
      if (profile && typeof profile === "object") {
        const patch = profilePatch(s.activities, profile);
        if (Object.keys(patch).length) next.profile = { ...profile, ...patch };
      }
      box.out = next;
      return next;
    });
    const done = box.out;
    if (ok && done) {
      // Ответ сервера мог прийти из более раннего запроса — показываем ровно то, что сохранили.
      patchMe((d) => ({ ...d, activities: done.activities, removed: done.removed ?? (d as Record<string, unknown>).removed, profile: (done.profile as Profile | undefined) ?? d.profile }) as UserData);
      sent = { ops, at: Date.now(), retried: false };
      const rest = snap.local.ops.filter((o) => !ops.includes(o));
      set({ local: { ...snap.local, ops: rest }, status: rest.length ? "pending" : "saved" });
      if (rest.length) schedule();
    } else set({ status: "error" });
    inflight = [];
    persist();
    return ok;
  });
  return chain;
}

// Свернули приложение — отправляем сразу; вернулись — досылаем то, что не ушло.
AppState.addEventListener("change", (s) => {
  if (s === "active") { if (snap.local.ops.length) schedule(800); }
  else void flushActivities();
});

function enqueue(op: Op, delay = SYNC_DELAY) {
  const ops = snap.local.ops;
  const last = ops[ops.length - 1];
  set({ local: { ...snap.local, ops: last && inflight.includes(last) ? [...ops, op] : pushOp(ops, op) } });
  persist();
  schedule(delay);
}

let noticeTimer: ReturnType<typeof setTimeout> | null = null;
function notify(text: string | null) {
  if (noticeTimer) clearTimeout(noticeTimer);
  set({ notice: text });
  if (text) noticeTimer = setTimeout(() => set({ notice: null }), 7000);
}
export const clearNotice = () => notify(null);

// ───────────── Действия ─────────────

export const getItem = (id: string) => view().activities.find((i) => i.id === id);

/** Добавить или изменить запись. Если список поднял анкету (как на сайте) — скажем об этом. */
export function saveItem(item: ActivityItem) {
  const before = view().activities;
  const exists = before.some((i) => i.id === item.id);
  const next = exists ? before.map((i) => (i.id === item.id ? item : i)) : [...before, item];
  const profile = getDataState().me?.data.profile;
  const note = profile ? patchNote(next, profile) : null;
  enqueue({ t: "upsert", item });
  if (note) notify(note);
}

export function deleteItem(id: string) {
  enqueue({ t: "remove", id }, 300);
}

export function setGrade(id: string, grade: NonNullable<ActivityItem["grade"]>) {
  enqueue({ t: "grade", id, grade });
}

/** Выше или ниже в своём списке (в Common App важное — сверху). */
export function moveItem(kind: ItemKind, id: string, dir: -1 | 1): boolean {
  const ids = moved(view().activities, kind, id, dir);
  if (!ids) return false;
  Haptics.selectionAsync().catch(() => {});
  enqueue({ t: "order", kind, ids }, 1500);
  return true;
}

export const retrySync = () => { void flushActivities(); };

// ───────────── Хук для экранов ─────────────

export function useActivities() {
  const { me, content } = useData();
  const s = useSyncExternalStore(subscribe, getSnap, getSnap);
  useEffect(() => { void load(); }, []);
  useEffect(() => { onRemote(me); }, [me, s.loaded]);
  const v = useMemo(() => applyOps(fromData(dataOf(me)), s.local.ops), [me, s.local.ops]);
  // Анкета с учётом ещё не отправленного списка — сила профиля и оценка раздела меняются сразу.
  const profile = useMemo<Profile | undefined>(() => {
    const p = me?.data.profile;
    return p ? { ...p, ...profilePatch(v.activities, p) } : undefined;
  }, [me, v.activities]);
  return { ready: s.loaded && Boolean(me), me, content, items: v.activities, profile, status: s.status, notice: s.notice };
}
