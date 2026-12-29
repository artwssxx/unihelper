import AsyncStorage from "@react-native-async-storage/async-storage";
import { useMemo, useSyncExternalStore } from "react";
import type { EventItem } from "@/lib/content/events";
import type { Answers, AppStatus, HistoryItem } from "@/lib/eventForms";
import { api, saveData, useData } from "~/lib/data";

// Записи на ивенты — как на сайте (app/(app)/events/page.tsx): запись хранится в данных ученика (`events`)
// и билетом на сервере (/api/events/ticket). Записи из бота и билеты после принятой заявки есть только на сервере.

export type RegStatus = "registered" | "waitlist" | "cancelled";
export type EventRegistration = { status: RegStatus; ticket: string; sharedFields: string[]; at: string };
/** Заявка ученика с сервера (GET /api/events/apply) — без путей к файлам. */
export type MyApplication = {
  id: string; event_id: string; status: AppStatus; reply: string | null; created_at: string; updated_at: string;
  answers: Answers; files: { field: string; name: string; size: number }[]; history: HistoryItem[];
};
type TicketRow = { event_id: string; status: RegStatus | "attended"; ticket: string };

type Server = {
  loaded: boolean;
  attended: Set<string>;
  /** Действующие билеты (не отменённые) — в т. ч. после принятой заявки. */
  tickets: Record<string, string>;
  regs: Record<string, { ticket: string; status: RegStatus }>;
  apps: Record<string, MyApplication>;
};

let server: Server = { loaded: false, attended: new Set(), tickets: {}, regs: {}, apps: {} };
/** Только что сделанные записи и отмены: видны сразу, пока данные аккаунта не обновились. */
let local: Record<string, EventRegistration> = {};
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };

let inflight: Promise<void> | null = null;
/** Билеты и заявки ученика с сервера. */
export function loadRegs(): Promise<void> {
  if (inflight) return inflight;
  inflight = (async () => {
    const [t, a] = await Promise.all([
      api("/api/events/ticket").then((r) => (r.ok ? (r.json() as Promise<{ tickets?: TicketRow[] }>) : null)).catch(() => null),
      api("/api/events/apply").then((r) => (r.ok ? (r.json() as Promise<{ applications?: MyApplication[] }>) : null)).catch(() => null),
    ]);
    const ts = t?.tickets ?? [];
    server = {
      loaded: true,
      attended: t ? new Set(ts.filter((x) => x.status === "attended").map((x) => x.event_id)) : server.attended,
      tickets: t ? Object.fromEntries(ts.filter((x) => x.status !== "cancelled").map((x) => [x.event_id, x.ticket])) : server.tickets,
      regs: t ? Object.fromEntries(ts.filter((x) => x.status !== "attended").map((x) => [x.event_id, { ticket: x.ticket, status: x.status as RegStatus }])) : server.regs,
      apps: a ? Object.fromEntries((a.applications ?? []).map((x) => [x.event_id, { ...x, answers: x.answers ?? {}, files: x.files ?? [], history: x.history ?? [] }])) : server.apps,
    };
    emit();
    void botUsername(); // заранее: билет с QR откроется и без сети
  })().finally(() => { inflight = null; });
  return inflight;
}

export type Regs = {
  loaded: boolean;
  regs: Record<string, EventRegistration>;
  apps: Record<string, MyApplication>;
  attended: Set<string>;
  tickets: Record<string, string>;
  /** Записан(а) или подал(а) заявку (не отменено). */
  isMine: (e: Pick<EventItem, "id">) => boolean;
};

/** Записи ученика: из аккаунта + с сервера (сервер важнее, если билет тот же или в аккаунте записи нет) + только что сделанные. */
export function useEventRegs(): Regs {
  const { me } = useData();
  const s = useSyncExternalStore(subscribe, () => server, () => server);
  const l = useSyncExternalStore(subscribe, () => local, () => local);
  const stored = (me?.data as { events?: Record<string, EventRegistration> } | undefined)?.events;
  return useMemo(() => {
    const out: Record<string, EventRegistration> = { ...(stored ?? {}) };
    for (const [id, r] of Object.entries(s.regs)) {
      const cur = out[id];
      if (!cur || cur.ticket === r.ticket || cur.status === "cancelled")
        out[id] = { status: r.status, ticket: r.ticket, sharedFields: cur?.sharedFields ?? ["name"], at: cur?.at ?? new Date().toISOString() };
    }
    Object.assign(out, l);
    const isMine = (e: Pick<EventItem, "id">) =>
      Boolean((out[e.id] && out[e.id].status !== "cancelled") || (s.apps[e.id] && s.apps[e.id].status !== "cancelled"));
    return { loaded: s.loaded, regs: out, apps: s.apps, attended: s.attended, tickets: s.tickets, isMine };
  }, [stored, s, l]);
}

/** Билет — UUID (его проверяет сервер и кладёт в QR). */
export function newTicket(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string; getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  const b = new Uint8Array(16);
  if (c?.getRandomValues) c.getRandomValues(b);
  else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

async function postTicket(eventId: string, ticket: string, status: RegStatus): Promise<boolean> {
  const r = await api("/api/events/ticket", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ eventId, ticket, status }) }).catch(() => null);
  return Boolean(r?.ok);
}

/** Билет на сервер ещё раз (как на сайте при открытии билета): записи, сделанные до серверных билетов, тоже находятся по QR. */
export const syncTicket = (eventId: string, reg: EventRegistration) => (reg.status === "cancelled" ? Promise.resolve(true) : postTicket(eventId, reg.ticket, reg.status));

/** Запись — в данные аккаунта, по очереди (запись и быстрая отмена не перетирают друг друга). */
let saving: Promise<unknown> = Promise.resolve();
function saveReg(id: string, reg: EventRegistration) {
  saving = saving
    .then(() => saveData((d) => ({ ...d, events: { ...((d.events as Record<string, EventRegistration> | undefined) ?? {}), [id]: reg } })))
    .then(() => loadRegs())
    .catch(() => {});
}

/** Записаться (или в лист ожидания): билет на сервер, запись — в данные ученика. Как RegisterModal сайта. */
export async function register(e: EventItem, sharedFields: string[]): Promise<EventRegistration | null> {
  const reg: EventRegistration = { status: e.registered >= e.capacity ? "waitlist" : "registered", ticket: newTicket(), sharedFields, at: new Date().toISOString() };
  if (!(await postTicket(e.id, reg.ticket, reg.status))) return null;
  local = { ...local, [e.id]: reg };
  emit();
  // Билет уже на сервере — запись в данных аккаунта догонит в фоне (сайт и так подхватывает записи с сервера).
  saveReg(e.id, reg);
  return reg;
}

/** Отменить запись: тот же билет со статусом «отменено». */
export async function cancelRegistration(e: EventItem, reg: EventRegistration): Promise<boolean> {
  const next: EventRegistration = { ...reg, status: "cancelled" };
  if (!(await postTicket(e.id, reg.ticket, "cancelled"))) return false;
  local = { ...local, [e.id]: next };
  emit();
  saveReg(e.id, next);
  return true;
}

/** Отозвать заявку (организатор увидит, что её отозвали). */
export async function withdrawApplication(id: string): Promise<boolean> {
  const r = await api(`/api/events/apply?id=${encodeURIComponent(id)}`, { method: "DELETE" }).catch(() => null);
  const ok = Boolean(r?.ok && ((await r.json().catch(() => null)) as { ok?: boolean } | null)?.ok);
  await loadRegs();
  return ok;
}

/** Бот для QR билета: из настроек приложения или с сервера (тот же, что у сайта). Запоминаем на телефоне —
 *  QR билета должен показываться и без интернета у входа на ивент. */
const BOT_KEY = "uh-tg-bot";
let bot: string | null | undefined = process.env.EXPO_PUBLIC_TELEGRAM_BOT_USERNAME || undefined;
let botLoading: Promise<string | null> | null = null;
export function botUsername(): Promise<string | null> {
  if (bot !== undefined) return Promise.resolve(bot);
  botLoading ??= (async () => {
    const saved = await AsyncStorage.getItem(BOT_KEY).catch(() => null);
    const j = await api("/api/telegram/link").then((r) => (r.ok ? (r.json() as Promise<{ bot?: string | null }>) : null)).catch(() => null);
    if (j) {
      bot = j.bot ?? null;
      if (bot) AsyncStorage.setItem(BOT_KEY, bot).catch(() => {});
      return bot;
    }
    return saved || null; // нет сети — последний известный бот (или подпись билета без бота, как на сайте)
  })().finally(() => { botLoading = null; });
  return botLoading;
}
