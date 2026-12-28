import AsyncStorage from "@react-native-async-storage/async-storage";
import type { ShopItemId, TaskId } from "@/lib/coins";
import { api } from "~/lib/data";

// Действия с монетами — те же запросы, что у сайта (lib/useCoins.ts, components/coins/CoinPill.tsx).
// Начисляет и списывает только сервер; здесь — вызов и разбор ответа.

type Res = { ok: boolean; message?: string };
const json = async (r: Response | null): Promise<Record<string, unknown>> => (r ? ((await r.json().catch(() => ({}))) as Record<string, unknown>) : {});
const msg = (j: Record<string, unknown>, fallback: string) => (typeof j.message === "string" && j.message ? j.message : fallback);

/** День по Ташкенту — как у сайта (UTC+5). */
export const tashkentDay = () => new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10);
const CHECKIN_KEY = "uh-checkin";

type Checkin = { awarded: number; streak: number } | null;
let checkinInflight: Promise<Checkin> | null = null;

/**
 * Ежедневный заход: POST /api/coins/checkin без тела → { awarded, streak }.
 * Как на сайте — один раз в день по Ташкенту (метка в памяти телефона), сервер сам не даст начислить дважды.
 * Одновременные вызовы получают общий ответ. force — ручная кнопка «Отметиться»: без проверки метки.
 * null — не отмечено (метка уже стоит или нет связи).
 */
export function dailyCheckin(force = false): Promise<Checkin> {
  if (force) return runCheckin(true);
  if (!checkinInflight) checkinInflight = runCheckin(false).finally(() => { checkinInflight = null; });
  return checkinInflight;
}

async function runCheckin(force: boolean): Promise<Checkin> {
  const day = tashkentDay();
  if (!force) {
    const last = await AsyncStorage.getItem(CHECKIN_KEY).catch(() => null);
    if (last === day) return null;
  }
  const r = await api("/api/coins/checkin", { method: "POST" }).catch(() => null);
  if (!r?.ok) return null;
  AsyncStorage.setItem(CHECKIN_KEY, day).catch(() => {});
  const j = await json(r);
  return { awarded: Number(j.awarded) || 0, streak: Number(j.streak) || 0 };
}

/** Забрать награду за задание: POST /api/coins/claim { task } → { ok, awarded } или 409 { ok: false, message }. */
export async function claimTask(task: TaskId): Promise<Res & { awarded?: number }> {
  const r = await api("/api/coins/claim", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ task }) }).catch(() => null);
  const j = await json(r);
  if (r?.status === 429) return { ok: false, message: "Слишком часто. Подожди минуту и попробуй снова." };
  return r?.ok ? { ok: true, awarded: Number(j.awarded) || 0 } : { ok: false, message: msg(j, r ? "Не получилось." : "Нет связи. Проверь интернет.") };
}

/** Покупка в магазине: POST /api/coins/buy { item, ref? } → { ok, balance, pro } или 409 { message }. */
export async function buyItem(item: ShopItemId, ref?: string): Promise<Res & { pro?: boolean; balance?: number }> {
  const r = await api("/api/coins/buy", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ item, ref }) }).catch(() => null);
  const j = await json(r);
  return r?.ok ? { ok: true, pro: Boolean(j.pro), balance: Number(j.balance) } : { ok: false, message: msg(j, r ? "Не получилось." : "Нет связи. Проверь интернет.") };
}

/** Отзыв о UniHelper: POST /api/coins/feedback { rating 1–5, text от 30 символов } → { ok, awarded }. */
export async function sendFeedback(rating: number, text: string): Promise<Res & { awarded?: number }> {
  const r = await api("/api/coins/feedback", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ rating, text }) }).catch(() => null);
  const j = await json(r);
  return r?.ok ? { ok: true, awarded: Number(j.awarded) || 0 } : { ok: false, message: msg(j, r ? "Не получилось отправить." : "Нет связи. Проверь интернет.") };
}
