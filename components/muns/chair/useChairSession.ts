"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { applyAction, isChairCode, isLocalCode, newSession, replay, sanitizeSession, type ChairAction, type ChairActionBody, type ChairSession } from "@/lib/munChair";

// Заседание чеира на клиенте: копия в localStorage (работает без сети), сохранение на сервер с задержкой ~0,5 с,
// опрос раз в 1,5 с (только когда вкладка видна). Изменения — действиями (lib/munChair.ts): если сочеир сохранил
// раньше (409), свои несохранённые действия переигрываются поверх свежего состояния. Часы поправляются по серверу,
// чтобы таймер на пульте, у сочеира и на проекторе показывал одно и то же.

const INDEX = "uh-mun-chairs";
const LOCAL = (code: string) => `uh-mun-chair:${code}`;
const SAVE_DELAY = 500;
const SAVE_MAX_WAIT = 2000;
const POLL_MS = 1500;

export interface ChairIndexItem {
  code: string;
  /** Ключ редактирования; null — только просмотр. */
  key: string | null;
  committee: string;
  agenda: string;
  updatedAt: number;
}

interface Stored {
  base: ChairSession;
  /** Версия base на сервере; 0 — заседание только на этом устройстве. */
  version: number;
  pending: ChairAction[];
}

// ── Часы сервера ───────────────────────────────────────────────────────────

let skew = 0;
let bestRtt = Number.POSITIVE_INFINITY;
/** «Сейчас» по часам сервера (без сети — по своим). */
export const serverNow = () => Date.now() + skew;
function noteServerTime(t0: number, t1: number, now: unknown) {
  if (typeof now !== "number") return;
  const rtt = t1 - t0;
  if (rtt > bestRtt + 250) return;
  bestRtt = Math.min(bestRtt, rtt);
  skew = Math.round(now - (t0 + t1) / 2);
}

type Resp = { status: number; json: Record<string, unknown> };
async function call(method: string, url: string, opts: { key?: string | null; body?: unknown; keepalive?: boolean } = {}): Promise<Resp | null> {
  const t0 = Date.now();
  try {
    const r = await fetch(url, {
      method,
      cache: "no-store",
      keepalive: opts.keepalive,
      headers: { ...(opts.body !== undefined ? { "content-type": "application/json" } : {}), ...(opts.key ? { "x-chair-key": opts.key } : {}) },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
    const json = (await r.json().catch(() => ({}))) as Record<string, unknown>;
    noteServerTime(t0, Date.now(), json.now);
    return { status: r.status, json };
  } catch {
    return null;
  }
}

export function chairUid(len = 10): string {
  const abc = "abcdefghijkmnpqrstuvwxyz23456789";
  const b = new Uint8Array(len);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => abc[x % abc.length]).join("");
}

// ── localStorage ───────────────────────────────────────────────────────────

export function readIndex(): ChairIndexItem[] {
  try {
    const v = JSON.parse(localStorage.getItem(INDEX) || "[]");
    return Array.isArray(v) ? v.filter((x) => x && typeof x.code === "string") : [];
  } catch {
    return [];
  }
}
function writeIndex(list: ChairIndexItem[]) {
  try {
    localStorage.setItem(INDEX, JSON.stringify(list.slice(0, 50)));
  } catch {}
}
export function rememberSession(item: Partial<ChairIndexItem> & { code: string }) {
  const list = readIndex();
  const old = list.find((x) => x.code === item.code);
  const merged: ChairIndexItem = {
    code: item.code,
    key: item.key !== undefined ? item.key : old?.key ?? null,
    committee: item.committee ?? old?.committee ?? "",
    agenda: item.agenda ?? old?.agenda ?? "",
    updatedAt: item.updatedAt ?? old?.updatedAt ?? Date.now(),
  };
  if (old && old.key && !merged.key) merged.key = old.key;
  writeIndex([merged, ...list.filter((x) => x.code !== item.code)].sort((a, b) => b.updatedAt - a.updatedAt));
}
export function forgetSession(code: string) {
  writeIndex(readIndex().filter((x) => x.code !== code));
  try {
    localStorage.removeItem(LOCAL(code));
  } catch {}
}
function readLocal(code: string): Stored | null {
  try {
    const v = JSON.parse(localStorage.getItem(LOCAL(code)) || "null");
    const base = sanitizeSession(v?.base);
    if (!base) return null;
    return { base, version: Number(v.version) || 0, pending: Array.isArray(v.pending) ? v.pending.filter((a: ChairAction) => a && typeof a.t === "string" && typeof a.at === "number") : [] };
  } catch {
    return null;
  }
}
function writeLocal(code: string, s: Stored) {
  try {
    localStorage.setItem(LOCAL(code), JSON.stringify(s));
  } catch {}
}
const localView = (s: Stored) => replay(s.base, s.pending);

// ── Создание ───────────────────────────────────────────────────────────────

export type CreateResult = { ok: true; code: string; local: boolean } | { ok: false; message: string };

/** Создать заседание: на сервере (код и ключ), без сети — только на этом устройстве. */
export async function createChair(input: Parameters<typeof newSession>[0]): Promise<CreateResult> {
  const data = newSession(input, serverNow(), () => chairUid(8));
  const res = await call("POST", "/api/muns/chair", { body: { data } });
  if (res?.status === 200 && isChairCode(res.json.code) && typeof res.json.editKey === "string") {
    const code = res.json.code;
    writeLocal(code, { base: data, version: Number(res.json.version) || 1, pending: [] });
    rememberSession({ code, key: res.json.editKey, committee: data.committee, agenda: data.agenda, updatedAt: data.updatedAt });
    return { ok: true, code, local: false };
  }
  if (res && res.status === 429) return { ok: false, message: String(res.json.message || "Слишком много новых заседаний за сутки.") };
  if (res && res.status === 400) return { ok: false, message: "Проверьте название комитета и делегации." };
  const code = `local-${chairUid(10)}`;
  writeLocal(code, { base: data, version: 0, pending: [] });
  rememberSession({ code, key: null, committee: data.committee, agenda: data.agenda, updatedAt: data.updatedAt });
  return { ok: true, code, local: true };
}

/** Удалить заседание с сервера (только с ключом) и с устройства. */
export async function deleteChair(code: string): Promise<boolean> {
  const item = readIndex().find((x) => x.code === code);
  if (isLocalCode(code) || !item?.key) {
    forgetSession(code);
    return true;
  }
  const res = await call("DELETE", `/api/muns/chair/${code}`, { key: item.key });
  if (res && (res.status === 200 || res.status === 404)) {
    forgetSession(code);
    return true;
  }
  return false;
}

/** Заседание только на устройстве → на сервер (получить код). */
async function uploadLocal(code: string, data: ChairSession): Promise<{ code: string } | { error: string }> {
  const res = await call("POST", "/api/muns/chair", { body: { data } });
  if (res?.status === 200 && isChairCode(res.json.code) && typeof res.json.editKey === "string") {
    const next = res.json.code;
    writeLocal(next, { base: data, version: Number(res.json.version) || 1, pending: [] });
    rememberSession({ code: next, key: res.json.editKey, committee: data.committee, agenda: data.agenda, updatedAt: data.updatedAt });
    forgetSession(code);
    return { code: next };
  }
  return { error: res ? String(res.json.message || "Сервер не принял заседание.") : "Нет связи с сервером." };
}

// ── Пульт ──────────────────────────────────────────────────────────────────

export type SyncState = "saved" | "saving" | "offline" | "local" | "readonly" | "denied" | "gone";
export type LoadState = "loading" | "ready" | "missing" | "error";

export function useChairSession(code: string) {
  const [view, setView] = useState<ChairSession | null>(null);
  const [load, setLoad] = useState<LoadState>("loading");
  const [sync, setSync] = useState<SyncState>("saved");
  const [key, setKey] = useState<string | null>(null);
  const local = isLocalCode(code);
  const st = useRef({ base: null as ChairSession | null, version: 0, pending: [] as ChairAction[], inflight: false, firstPendingAt: 0, canEdit: false, key: null as string | null, timer: undefined as ReturnType<typeof setTimeout> | undefined });
  const [canEdit, setCanEditState] = useState(false);
  const setCanEdit = useCallback((v: boolean) => {
    st.current.canEdit = v;
    setCanEditState(v);
  }, []);
  const viewRef = useRef<ChairSession | null>(null);

  const show = useCallback((s: ChairSession | null) => {
    viewRef.current = s;
    setView(s);
  }, []);

  const persist = useCallback(() => {
    const s = st.current;
    if (!s.base) return;
    writeLocal(code, { base: s.base, version: s.version, pending: s.pending });
    const v = viewRef.current ?? s.base;
    rememberSession({ code, committee: v.committee, agenda: v.agenda, updatedAt: v.updatedAt });
  }, [code]);

  const save = useCallback(async (): Promise<void> => {
    const s = st.current;
    if (local || s.inflight || !s.key || !s.canEdit || !s.base || !s.pending.length) return;
    s.inflight = true;
    setSync("saving");
    const n = s.pending.length;
    const data = viewRef.current!;
    const res = await call("PUT", `/api/muns/chair/${code}`, { key: s.key, body: { data, baseVersion: s.version } });
    s.inflight = false;
    if (!res) {
      setSync("offline");
      s.timer = setTimeout(() => void save(), 4000);
      return;
    }
    if (res.status === 200) {
      s.base = data;
      s.version = Number(res.json.version) || s.version + 1;
      s.pending = s.pending.slice(n);
      s.firstPendingAt = s.pending.length ? Date.now() : 0;
      persist();
      setSync(s.pending.length ? "saving" : "saved");
      if (s.pending.length) {
        clearTimeout(s.timer);
        s.timer = setTimeout(() => void save(), SAVE_DELAY);
      }
      return;
    }
    if (res.status === 409) {
      const fresh = sanitizeSession(res.json.data);
      if (fresh) {
        s.base = fresh;
        s.version = Number(res.json.version) || s.version;
        show(replay(fresh, s.pending));
        persist();
        return save();
      }
    }
    if (res.status === 403) {
      setCanEdit(false);
      setSync("denied");
      return;
    }
    if (res.status === 404) {
      setSync("gone");
      return;
    }
    setSync("offline");
    s.timer = setTimeout(() => void save(), 5000);
  }, [code, local, persist, show, setCanEdit]);

  const scheduleSave = useCallback(() => {
    const s = st.current;
    if (local) return;
    if (!s.firstPendingAt) s.firstPendingAt = Date.now();
    clearTimeout(s.timer);
    const wait = Math.max(0, Math.min(SAVE_DELAY, s.firstPendingAt + SAVE_MAX_WAIT - Date.now()));
    s.timer = setTimeout(() => void save(), wait);
  }, [local, save]);

  const poll = useCallback(async () => {
    const s = st.current;
    if (local || s.inflight || !s.base || document.hidden) return;
    const res = await call("GET", `/api/muns/chair/${code}?since=${s.version}`, { key: s.canEdit ? s.key : null });
    if (!res) {
      setSync((x) => (x === "saved" || x === "saving" ? "offline" : x));
      return;
    }
    if (res.status === 404) {
      setSync("gone");
      return;
    }
    if (res.status !== 200) return;
    setSync((x) => (x === "offline" || x === "gone" ? (s.pending.length ? "saving" : s.canEdit ? "saved" : "readonly") : x));
    if (s.pending.length && !s.inflight) scheduleSave();
    const version = Number(res.json.version);
    if (res.json.unchanged || !(version > s.version) || s.inflight) return;
    const fresh = sanitizeSession(res.json.data);
    if (!fresh) return;
    s.base = fresh;
    s.version = version;
    show(replay(fresh, s.pending));
    if (s.canEdit) persist();
  }, [code, local, persist, scheduleSave, show]);

  // загрузка
  useEffect(() => {
    let alive = true;
    const s = st.current;
    // ключ из ссылки-приглашения: запомнить и убрать из адреса
    const url = new URL(window.location.href);
    const urlKey = url.searchParams.get("key");
    if (urlKey && /^[A-Za-z0-9_-]{16,64}$/.test(urlKey)) {
      rememberSession({ code, key: urlKey, updatedAt: Date.now() });
      url.searchParams.delete("key");
      window.history.replaceState(window.history.state, "", url.pathname + (url.search ? url.search : "") + url.hash);
    }
    const k = readIndex().find((x) => x.code === code)?.key ?? null;
    s.key = k;
    setKey(k);
    const stored = readLocal(code);
    if (stored) {
      s.base = stored.base;
      s.version = stored.version;
      s.pending = stored.pending;
      setCanEdit(local || Boolean(k));
      show(localView(stored));
      setLoad("ready");
    }
    if (local) {
      setCanEdit(true);
      setSync("local");
      if (!stored) setLoad("missing");
      return;
    }
    if (!isChairCode(code)) {
      setLoad("missing");
      return;
    }
    (async () => {
      const res = await call("GET", `/api/muns/chair/${code}`, { key: k });
      if (!alive) return;
      if (!res) {
        if (stored) setSync("offline");
        else setLoad("error");
        return;
      }
      if (res.status === 404) {
        if (stored) setSync("gone");
        else setLoad("missing");
        return;
      }
      if (res.status !== 200) {
        if (stored) setSync("offline");
        else setLoad("error");
        return;
      }
      const fresh = sanitizeSession(res.json.data);
      if (!fresh) {
        setLoad("error");
        return;
      }
      const canEdit = res.json.canEdit === true;
      setCanEdit(canEdit);
      const version = Number(res.json.version) || 1;
      if (!stored || version > s.version || !canEdit) {
        s.base = fresh;
        s.version = version;
        if (!canEdit) s.pending = [];
      }
      show(replay(s.base!, s.pending));
      setLoad("ready");
      setSync(!canEdit ? (k ? "denied" : "readonly") : s.pending.length ? "saving" : "saved");
      if (canEdit) {
        persist();
        if (s.pending.length) scheduleSave();
      }
    })();
    return () => {
      alive = false;
    };
  }, [code, local, persist, scheduleSave, show, setCanEdit]);

  // опрос, возвращение на вкладку и в сеть, уход со страницы
  useEffect(() => {
    if (local) return;
    const s = st.current;
    const id = setInterval(() => void poll(), POLL_MS);
    const onVis = () => {
      if (!document.hidden) void poll();
      else if (s.pending.length && s.key && s.canEdit) void save();
    };
    const onOnline = () => {
      void poll();
      if (s.pending.length) scheduleSave();
    };
    const onHide = () => {
      if (!s.pending.length || !s.key || !s.canEdit || s.inflight || !viewRef.current) return;
      void call("PUT", `/api/muns/chair/${code}`, { key: s.key, body: { data: viewRef.current, baseVersion: s.version }, keepalive: true });
    };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("online", onOnline);
    window.addEventListener("pagehide", onHide);
    return () => {
      clearInterval(id);
      clearTimeout(s.timer);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("pagehide", onHide);
    };
  }, [code, local, poll, save, scheduleSave]);

  const dispatch = useCallback(
    (body: ChairActionBody) => {
      const s = st.current;
      const cur = viewRef.current;
      if (!s.canEdit || !cur || !s.base) return;
      const a = { ...body, at: serverNow() } as ChairAction;
      const next = applyAction(cur, a);
      if (next === cur) return;
      if (local) {
        s.base = next;
        show(next);
        persist();
        return;
      }
      s.pending = [...s.pending, a].slice(-2000);
      show(next);
      persist();
      setSync("saving");
      scheduleSave();
    },
    [local, persist, scheduleSave, show],
  );

  /** Заседание только на устройстве → получить код на сервере. */
  const upload = useCallback(async () => {
    if (!local || !viewRef.current) return { error: "Нечего сохранять." } as const;
    return uploadLocal(code, viewRef.current);
  }, [code, local]);

  return { state: view, load, sync, key, local, canEdit: load === "ready" && canEdit && sync !== "denied", dispatch, upload };
}

// ── Экран проектора ────────────────────────────────────────────────────────

/**
 * Только чтение: опрос сервера раз в 1,5 с и копия пульта с этого же устройства (вкладка или второй экран —
 * обновляется сразу через событие storage, работает и без сети). Показывается более свежее.
 */
export function useChairView(code: string) {
  const [view, setView] = useState<ChairSession | null>(null);
  const [load, setLoad] = useState<LoadState>("loading");
  const [online, setOnline] = useState(true);
  /** Когда последний раз получили ответ сервера (для «нет связи — показываю последние данные»). */
  const [lastOk, setLastOk] = useState(() => Date.now());
  const local = isLocalCode(code);
  const ref = useRef({ server: null as ChairSession | null, version: 0, device: null as ChairSession | null });

  const pick = useCallback(() => {
    const { server, device } = ref.current;
    const best = !server ? device : !device ? server : device.updatedAt > server.updatedAt ? device : server;
    if (best) {
      setView(best);
      setLoad("ready");
    }
  }, []);

  useEffect(() => {
    const readDevice = () => {
      const s = readLocal(code);
      ref.current.device = s ? localView(s) : null;
      pick();
    };
    readDevice();
    const onStorage = (e: StorageEvent) => {
      if (e.key === LOCAL(code)) readDevice();
    };
    window.addEventListener("storage", onStorage);
    if (local) {
      if (!ref.current.device) setLoad("missing");
      return () => window.removeEventListener("storage", onStorage);
    }
    if (!isChairCode(code)) {
      setLoad("missing");
      return () => window.removeEventListener("storage", onStorage);
    }
    let alive = true;
    const fetchOnce = async () => {
      if (document.hidden) return;
      const v = ref.current.version;
      const res = await call("GET", `/api/muns/chair/${code}${v ? `?since=${v}` : ""}`);
      if (!alive) return;
      setOnline(Boolean(res));
      if (!res) {
        if (!ref.current.server && !ref.current.device) setLoad("error");
        return;
      }
      if (res.status === 200) setLastOk(Date.now());
      if (res.status === 404) {
        if (!ref.current.device) setLoad("missing");
        return;
      }
      if (res.status !== 200 || res.json.unchanged) return;
      const fresh = sanitizeSession(res.json.data);
      if (!fresh) return;
      ref.current.server = fresh;
      ref.current.version = Number(res.json.version) || 0;
      pick();
    };
    void fetchOnce();
    const id = setInterval(() => void fetchOnce(), POLL_MS);
    const onVis = () => {
      if (!document.hidden) void fetchOnce();
    };
    // сеть вернулась — сразу за свежим состоянием
    const onOnline = () => void fetchOnce();
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("online", onOnline);
    return () => {
      alive = false;
      clearInterval(id);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [code, local, pick]);

  return { state: view, load, online, lastOk, local };
}

/** Перерисовка по таймеру (для идущих часов); active=false — реже. */
export function useNow(active: boolean, ms = 250): number {
  const [now, setNow] = useState(() => serverNow());
  useEffect(() => {
    setNow(serverNow());
    const id = setInterval(() => setNow(serverNow()), active ? ms : 1000);
    return () => clearInterval(id);
  }, [active, ms]);
  return now;
}
