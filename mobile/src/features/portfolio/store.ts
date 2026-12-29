import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import type { ActivityItem } from "@/lib/activities";
import type { PortfolioState } from "@/lib/clientStore";
import type { PortfolioSnapshot } from "@/lib/portfolio";
import { defaultPortfolio, isMinor, normalizePortfolio, portfolioAccess, publishError, siteUrl, snapshotFor, snapshotKey, attendedLines, type PortfolioContact } from "@/lib/portfolioKit";
import { refreshCoins, useCoins } from "~/lib/coins";
import { SITE } from "~/lib/config";
import { getDataState, patchMe, saveData, useData, type Me, type UserData } from "~/lib/data";
import { deleteSite, fetchAttended, fetchSite, putSite, type SiteRow } from "./api";

// Портфолио на телефоне. Правки видны сразу, лежат копией на телефоне (ключ с префиксом uh-cache — clearData() стирает
// его при выходе) и уходят в аккаунт через секунду: свежие данные аккаунта → наше `portfolio` целиком (saveData),
// как update(() => ({ portfolio })) на странице /portfolio сайта. Публикация — PUT /api/portfolio со снимком (lib/portfolio.ts).

const KEY = "uh-cache-portfolio-v1";
const SYNC_DELAY = 1100;

export type SyncStatus = "idle" | "pending" | "saving" | "saved" | "error";
type Local = { uid: string | null; pf: PortfolioState | null; dirty: boolean; pubKey: string | null };
type Snap = {
  local: Local;
  loaded: boolean;
  status: SyncStatus;
  /** Опубликованная страница по данным сервера: undefined — ещё не знаем, null — не опубликована. */
  site: SiteRow | null | undefined;
  /** Ивенты с подтверждённым участием; null — ещё не загружены. */
  attended: string[] | null;
};

let snap: Snap = { local: { uid: null, pf: null, dirty: false, pubKey: null }, loaded: false, status: "idle", site: undefined, attended: null };
let ver = 0;
let lastMe: Me | null = null;
const subs = new Set<() => void>();
const set = (p: Partial<Snap>) => { snap = { ...snap, ...p }; subs.forEach((f) => f()); };
const setLocal = (p: Partial<Local>) => set({ local: { ...snap.local, ...p } });
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const getSnap = () => snap;

type Data = Record<string, unknown> & { portfolio?: PortfolioState; contact?: PortfolioContact; activities?: ActivityItem[] };
const dataOf = (me: Me | null | undefined) => (me?.data as Data | undefined) ?? null;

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
        const s = raw ? (JSON.parse(raw) as Partial<Local>) : null;
        const local: Local = { uid: s?.uid ?? null, pf: s?.pf ?? null, dirty: Boolean(s?.dirty && s?.pf), pubKey: s?.pubKey ?? null };
        set({ local, loaded: true, status: local.dirty ? "pending" : "idle" });
      })
      .catch(() => set({ loaded: true }))
      .finally(() => { loading = null; });
  }
  return loading;
}

/** Пришли данные аккаунта: чужой аккаунт — стираем копию; без своих правок — берём портфолио аккаунта; с правками — досылаем. */
function onRemote(me: Me | null) {
  if (!me || !snap.loaded || me === lastMe) return;
  lastMe = me;
  const uid = me.user.id;
  const d = dataOf(me);
  if (snap.local.uid && snap.local.uid !== uid) {
    set({ local: { uid, pf: null, dirty: false, pubKey: null }, status: "idle", site: undefined, attended: null });
    void reloadServer();
  }
  if (!snap.local.uid) setLocal({ uid });
  if (snap.local.dirty) { schedule(700); persist(); return; }
  const remote = d?.portfolio;
  const pf = remote && typeof remote === "object" ? remote : snap.local.pf ?? defaultPortfolio(d?.contact?.fullName);
  if (JSON.stringify(pf) !== JSON.stringify(snap.local.pf)) setLocal({ pf });
  persist();
}

let timer: ReturnType<typeof setTimeout> | null = null;
let savedTimer: ReturnType<typeof setTimeout> | null = null;
function schedule(delay = SYNC_DELAY) {
  if (timer) clearTimeout(timer);
  if (snap.status !== "saving") set({ status: "pending" });
  timer = setTimeout(() => { void flushPortfolio(); }, delay);
}

let chain: Promise<boolean> = Promise.resolve(true);
/** Отправить неотправленные правки сейчас (уход с экрана, сворачивание, публикация). */
export function flushPortfolio(): Promise<boolean> {
  if (timer) { clearTimeout(timer); timer = null; }
  chain = chain.then(async () => {
    const { pf, dirty, uid } = snap.local;
    if (!dirty || !pf || !uid || getDataState().me?.user.id !== uid) return true;
    const v = ver;
    set({ status: "saving" });
    const ok = await saveData((d) => ({ ...d, portfolio: pf }));
    if (ok) {
      // Ответ сервера мог прийти из более раннего запроса — показываем ровно то, что сохранили.
      patchMe((d) => ({ ...d, portfolio: pf }) as UserData);
      if (v === ver) {
        setLocal({ dirty: false });
        set({ status: "saved" });
        if (savedTimer) clearTimeout(savedTimer);
        savedTimer = setTimeout(() => { if (snap.status === "saved") set({ status: "idle" }); }, 2600);
      } else schedule();
    } else set({ status: "error" });
    persist();
    return ok;
  });
  return chain;
}

// Свернули приложение — отправляем сразу; вернулись — досылаем то, что не ушло.
AppState.addEventListener("change", (s) => {
  if (s === "active") { if (snap.local.dirty) schedule(800); }
  else void flushPortfolio();
});

export const retrySync = () => { void flushPortfolio(); };

/** Правка портфолио: сразу на экране, в аккаунт — через секунду. */
export function updatePortfolio(patch: Partial<PortfolioState> | ((pf: PortfolioState) => Partial<PortfolioState>)) {
  const base = normalizePortfolio(snap.local.pf ?? defaultPortfolio(dataOf(getDataState().me)?.contact?.fullName));
  const next = { ...base, ...(typeof patch === "function" ? patch(base) : patch) };
  ver++;
  setLocal({ pf: next, dirty: true });
  persist();
  schedule();
}

export async function loadSite() {
  const site = await fetchSite();
  if (site !== undefined) set({ site });
}

async function loadAttended() {
  const ids = await fetchAttended();
  if (ids) set({ attended: ids });
}

/** Обновить всё с сервера (свайп вниз): страница, билеты. */
export const reloadServer = () => Promise.all([loadSite(), loadAttended(), refreshCoins()]);

export type Result = { ok: boolean; text: string };

/** Опубликовать (или обновить) страницу. До 18 лет — только с согласием родителя (проверяет и сервер). */
export async function publish(args: { pf: PortfolioState; snap: PortfolioSnapshot; visibility: "link" | "public"; consent: boolean; minor: boolean }): Promise<Result> {
  const r = await putSite({ slug: args.pf.slug, visibility: args.visibility, parentConsent: args.consent, minor: args.minor, snapshot: args.snap });
  if (!r.ok || !r.path) return { ok: false, text: publishError(r.status, r.message) };
  const url = `${SITE}${r.path}`;
  const at = new Date().toISOString();
  updatePortfolio({ visibility: args.visibility, published: { url, at } });
  setLocal({ pubKey: snapshotKey(args.snap, args.pf.slug) });
  // Сразу показываем опубликованное; запрос ниже уточнит.
  set({ site: { slug: args.pf.slug, visibility: args.visibility, link_token: /[?&]k=([^&#]+)/.exec(r.path)?.[1] ?? null, published_at: at } });
  persist();
  void flushPortfolio();
  void loadSite();
  void refreshCoins(); // публичная страница со значком — задание UniCoins
  return { ok: true, text: args.visibility === "public" ? "Опубликовано." : "Опубликовано по ссылке — поисковики страницу не видят." };
}

export async function unpublish(): Promise<Result> {
  const ok = await deleteSite();
  if (!ok) return { ok: false, text: "Не получилось снять страницу. Проверь интернет и попробуй ещё раз." };
  updatePortfolio({ visibility: "draft", published: null });
  setLocal({ pubKey: null });
  set({ site: null });
  persist();
  void flushPortfolio();
  return { ok: true, text: "Страница снята с публикации." };
}

/** Всё для экранов: портфолио, публичный снимок, доступ Pro, статус публикации. */
export function usePortfolio() {
  const { me, content } = useData();
  const coins = useCoins();
  const s = useSyncExternalStore(subscribe, getSnap, getSnap);
  useEffect(() => {
    void load();
    void reloadServer();
  }, []);
  useEffect(() => { onRemote(me); }, [me, s.loaded]);

  const d = dataOf(me);
  const profile = me?.data.profile;
  const access = portfolioAccess(me?.plan, Boolean(coins?.unlocks.portfolioPro));
  const pf = useMemo(() => (s.local.pf ? normalizePortfolio(s.local.pf) : null), [s.local.pf]);
  const events = content?.events;
  const attended = useMemo(() => attendedLines(s.attended ?? [], events ?? []), [s.attended, events]);
  const pfSnap = useMemo(() => {
    if (!pf || !profile) return null;
    return snapshotFor({ pf, profile, contact: d?.contact, userName: me?.user.name, activities: d?.activities, attended, canHideBadge: access.hideBadge });
  }, [pf, profile, d?.contact, d?.activities, me?.user.name, attended, access.hideBadge]);

  // Что опубликовано: по данным сервера, а пока их нет — по записи в аккаунте.
  const published = s.site ? { url: siteUrl(SITE, s.site), visibility: s.site.visibility, at: s.site.published_at } : s.site === null ? null : pf?.published ? { url: pf.published.url, visibility: pf.visibility === "public" ? "public" as const : "link" as const, at: pf.published.at } : null;
  const key = pfSnap && pf ? snapshotKey(pfSnap, pf.slug) : null;
  /** Правки после публикации: true / false / null — не знаем (публиковали с другого устройства). */
  const changed = !published || !key || s.attended === null ? null : s.local.pubKey ? s.local.pubKey !== key : s.site && pf && s.site.slug !== pf.slug ? true : null;

  return {
    ready: s.loaded && Boolean(me) && Boolean(pf),
    me, profile, pf, snap: pfSnap, access, coins,
    minor: profile ? isMinor(profile) : false,
    contact: d?.contact ?? null,
    status: s.status,
    published, changed,
    attendedLoaded: s.attended !== null,
  };
}
