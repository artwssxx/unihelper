import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { MAX_ESSAYS, type EssayDoc, type PracticeEntry } from "@/lib/essayKit";
import { patchMe, saveData, useData, type Me } from "~/lib/data";
import { supabase } from "~/lib/supabase";
import { EMPTY, applyTo, fromData, hasLost, merge, type Axis, type Local, type Slices } from "./merge";

// Эссе и практика на телефоне. Правило слияния — как у сайта (lib/stateMerge.ts):
// эссе — по id, при совпадении целиком берётся более свежее (updatedAt); удалённые id копятся в `removed`
// и не возвращаются ни с одного устройства; практика — по дню, тоже более свежая; идеи — объединение.
// Правки сразу видны на экране и лежат копией на телефоне (ключ с префиксом uh-cache — clearData() стирает его при выходе),
// в аккаунт уходят пачкой: через несколько секунд после последней правки, при уходе с экрана и при сворачивании приложения.

const KEY = "uh-cache-essays-v1";
const SYNC_DELAY = 4000;

export type SyncStatus = "idle" | "pending" | "saving" | "saved" | "error";
type Snap = { local: Local; loaded: boolean; status: SyncStatus };

let snap: Snap = { local: EMPTY, loaded: false, status: "idle" };
let remote: Record<string, unknown> | null = null;
let version = 0;
const subs = new Set<() => void>();
const set = (p: Partial<Snap>) => { snap = { ...snap, ...p }; subs.forEach((f) => f()); };
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const getSnap = () => snap;

/** Текущее состояние, как его видит экран. */
const current = () => merge(fromData(remote), snap.local);

// ───────────── Хранение на телефоне ─────────────

let persistTimer: ReturnType<typeof setTimeout> | null = null;
function persist() {
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => { AsyncStorage.setItem(KEY, JSON.stringify(snap.local)).catch(() => {}); }, 300);
}

let loading: Promise<void> | null = null;
function load(): Promise<void> {
  if (snap.loaded) return Promise.resolve();
  if (!loading) {
    loading = AsyncStorage.getItem(KEY)
      .then((raw) => {
        const saved = raw ? ({ ...EMPTY, ...(JSON.parse(raw) as Partial<Local>) } as Local) : EMPTY;
        set({ local: saved, loaded: true, status: saved.dirty ? "pending" : "idle" });
      })
      .catch(() => set({ loaded: true }))
      .finally(() => { loading = null; });
  }
  return loading;
}

/** Данные аккаунта пришли: чужая копия на телефоне — стираем; неотправленное или потерянное — отправляем. */
function onRemote(me: Me | null) {
  if (!me) return;
  remote = me.data as Record<string, unknown>;
  if (!snap.loaded) return;
  const uid = me.user.id;
  if (snap.local.uid && snap.local.uid !== uid) {
    set({ local: { ...EMPTY, uid }, status: "idle" });
    persist();
    return;
  }
  if (!snap.local.uid) { set({ local: { ...snap.local, uid } }); persist(); }
  // Эссе есть на телефоне, но в аккаунте его нет или там старее (сохранение затёрли параллельно) — отправим ещё раз.
  const lost = hasLost(fromData(remote), snap.local.docs);
  if (snap.local.dirty || lost) {
    if (!snap.local.dirty) set({ local: { ...snap.local, dirty: true } });
    schedule(1200);
  }
}

// ───────────── Отправка в аккаунт ─────────────

let timer: ReturnType<typeof setTimeout> | null = null;
function schedule(delay = SYNC_DELAY) {
  if (timer) clearTimeout(timer);
  if (snap.status !== "saving") set({ status: "pending" });
  timer = setTimeout(() => { void flushEssays(); }, delay);
}

let chain: Promise<boolean> = Promise.resolve(true);
/** Отправить всё неотправленное сейчас (уход с экрана, сворачивание, результат проверки). */
export function flushEssays(): Promise<boolean> {
  if (timer) { clearTimeout(timer); timer = null; }
  chain = chain.then(async () => {
    if (!snap.local.dirty || !snap.local.uid) return true;
    // Копия на телефоне — только для своего аккаунта: вышел и вошёл другой — чужое не отправляем (и стираем).
    const { data: auth } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
    const uid = auth.session?.user.id;
    if (!uid) return false;
    if (uid !== snap.local.uid) {
      set({ local: { ...EMPTY, uid }, status: "idle" });
      persist();
      return true;
    }
    const sent = snap.local;
    const stamp = version;
    set({ status: "saving" });
    const ok = await saveData((d) => applyTo(d, sent));
    if (ok) {
      const still = version !== stamp;
      set({ local: { ...snap.local, dirty: still, axis: snap.local.axis === sent.axis ? null : snap.local.axis }, status: still ? "pending" : "saved" });
      if (still) schedule();
    } else set({ status: "error" });
    persist();
    return ok;
  });
  return chain;
}

// Свернули приложение — отправляем сразу; вернулись — досылаем то, что не ушло.
AppState.addEventListener("change", (s) => {
  if (s === "active") { if (snap.local.dirty) schedule(800); }
  else void flushEssays();
});

function mutate(fn: (s: Slices) => Partial<Slices> & { ideasGone?: string[]; axis?: Axis | null }) {
  const cur = current();
  const next = fn(cur);
  version++;
  set({
    local: {
      ...snap.local,
      docs: next.docs ?? cur.docs,
      removed: next.removed ?? cur.removed,
      entries: next.entries ?? cur.entries,
      ideas: next.ideas ?? cur.ideas,
      ideasGone: next.ideasGone ?? snap.local.ideasGone,
      axis: next.axis === undefined ? snap.local.axis : next.axis,
      dirty: true,
    },
  });
  persist();
  schedule();
}

// ───────────── Действия ─────────────

export const getDoc = (id: string) => current().docs.find((d) => d.id === id);
export const getEntry = (day: string) => current().entries.find((e) => e.day === day);

/** Изменить эссе; updatedAt ставится, только если что-то правда поменялось (иначе чужая правка с сайта проиграла бы). */
export function patchDoc(id: string, fn: (d: EssayDoc) => EssayDoc) {
  const cur = getDoc(id);
  if (!cur) return;
  const next = fn(cur);
  if (JSON.stringify(next) === JSON.stringify(cur)) return;
  mutate((s) => ({ docs: s.docs.map((d) => (d.id === id ? { ...next, updatedAt: new Date().toISOString() } : d)) }));
}

export function createDoc(t: { title: string; prompt: string; wordLimit: number | null }): string {
  const doc: EssayDoc = { id: `e-${Date.now().toString(36)}`, title: t.title, prompt: t.prompt, wordLimit: t.wordLimit, text: "", updatedAt: new Date().toISOString(), versions: [] };
  mutate((s) => ({ docs: [...s.docs, doc].slice(-MAX_ESSAYS) }));
  return doc.id;
}

export function removeDoc(id: string) {
  mutate((s) => ({ docs: s.docs.filter((d) => d.id !== id), removed: [...s.removed.filter((x) => x !== id), id].slice(-300) }));
  void flushEssays();
}

/** Ось «Эссе» в силе профиля по ИИ-проверке (как на сайте): сразу на экране и в аккаунт со следующей отправкой. */
export function setEssayAxis(axis: Axis) {
  patchMe((d) => (d.profile ? { ...d, profile: { ...d.profile, essays: axis } } : d));
  mutate(() => ({ axis }));
}

/** Запись практики за день (создаётся при первой правке). */
export function savePractice(day: string, theme: string, patch: Partial<PracticeEntry>) {
  mutate((s) => {
    const cur = s.entries.find((e) => e.day === day) ?? { day, theme, text: "", updatedAt: "" };
    const next = { ...cur, ...patch, updatedAt: new Date().toISOString() };
    return { entries: [...s.entries.filter((e) => e.day !== day), next].sort((a, b) => a.day.localeCompare(b.day)).slice(-60) };
  });
}

export function addIdea(x: string) {
  mutate((s) => ({ ideas: [...new Set([...s.ideas, x])].slice(-40), ideasGone: snap.local.ideasGone.filter((i) => i !== x) }));
}
export function removeIdea(x: string) {
  mutate((s) => ({ ideas: s.ideas.filter((i) => i !== x), ideasGone: [...snap.local.ideasGone.filter((i) => i !== x), x].slice(-80) }));
}

// ───────────── Хук для экранов ─────────────

export function useEssays() {
  const { me, content } = useData();
  const s = useSyncExternalStore(subscribe, getSnap, getSnap);
  useEffect(() => { void load(); }, []);
  useEffect(() => { onRemote(me); }, [me, s.loaded]);
  const view = useMemo(() => merge(fromData((me?.data as Record<string, unknown> | undefined) ?? null), s.local), [me, s.local]);
  const docs = useMemo(() => [...view.docs].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [view.docs]);
  return { ready: s.loaded && Boolean(me), me, content, docs, entries: view.entries, ideas: view.ideas, status: s.status };
}
