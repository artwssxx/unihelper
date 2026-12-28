import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { TgCallback, TgUpdate, TgUserLite } from "@/lib/telegram/bot";
import { parseWish, WISH_CLOSED, WISH_DEFAULT, wishAlert, wishConfirm, wishKeyboard, wishPanel, wishPostText, wishTargets, type WishMode, type WishState, type WishTarget } from "@/lib/telegram/wishes";
import { supabaseAdmin } from "./supabase";
import { tg } from "./tgBot";

// «Подарки-пожелания»: настройки (вкл/выкл, режим) — в bot_settings (миграция 0045), публикация — из админки бота,
// ответы на нажатия wish:<номер> в каналах и группах — здесь.

type Db = SupabaseClient;
const KEY = "wishes";

let cache: { at: number; v: WishState } | null = null;
export async function wishState(db: Db): Promise<WishState> {
  if (cache && Date.now() - cache.at < 30_000) return cache.v;
  const { data } = await db.from("bot_settings").select("value").eq("key", KEY).maybeSingle();
  const v = { ...WISH_DEFAULT, ...((data?.value as Partial<WishState>) ?? {}) };
  cache = { at: Date.now(), v };
  return v;
}
async function saveState(db: Db, v: WishState) {
  await db.from("bot_settings").upsert({ key: KEY, value: v, updated_at: new Date().toISOString() }, { onConflict: "key" });
  cache = { at: Date.now(), v };
}

/** Нажатие на подарок в посте (любой человек в канале или группе): пожелание окошком. true — обработано. */
export async function handleWishUpdate(u: TgUpdate): Promise<boolean> {
  const cq = u.callback_query;
  const i = parseWish(cq?.data);
  if (!cq || i == null) return false;
  const db = supabaseAdmin();
  const on = db ? (await wishState(db)).enabled : false;
  await tg("answerCallbackQuery", { callback_query_id: cq.id, text: on ? wishAlert(i) : WISH_CLOSED, show_alert: true });
  return true;
}

async function targets(db: Db): Promise<WishTarget[]> {
  const { data } = await db.from("tg_groups").select("chat_id,title,type,username").eq("bot_status", "administrator").order("title").limit(30);
  return (data ?? []) as WishTarget[];
}

async function publish(chatId: number, mode: WishMode) {
  return tg<{ message_id: number }>("sendMessage", { chat_id: chatId, text: wishPostText(mode), parse_mode: "HTML", reply_markup: wishKeyboard(mode) });
}

/**
 * Кнопки админки ad:wish[:действие[:чат]] — права админа бота уже проверены в tgAdmin.
 * edit — заменить текущий экран, answer — ответ на нажатие.
 */
export async function wishAdminCallback(
  db: Db,
  cq: TgCallback,
  from: TgUserLite,
  act: string | undefined,
  arg: string | undefined,
  ui: { edit: (m: { text: string; keyboard: { inline_keyboard: unknown[] } }) => Promise<void>; answer: (text?: string, alert?: boolean) => Promise<unknown>; log: (action: string, ref?: string) => Promise<void> },
): Promise<void> {
  const s = await wishState(db);
  switch (act) {
    case "on":
    case "off": {
      const v = { ...s, enabled: act === "on" };
      await saveState(db, v);
      await ui.log(act === "on" ? "wishes_on" : "wishes_off");
      await ui.answer(v.enabled ? "Включено" : "Выключено");
      return ui.edit(wishPanel(v));
    }
    case "mode": {
      const v: WishState = { ...s, mode: s.mode === "popup" ? "copy" : "popup" };
      await saveState(db, v);
      await ui.answer(v.mode === "popup" ? "Пожелание — в окошке" : "Пожелание — копируется");
      return ui.edit(wishPanel(v));
    }
    case "test": {
      if (!s.enabled) return void (await ui.answer("Сначала включи функцию", true));
      const r = await publish(cq.from.id, s.mode);
      return void (await ui.answer(r.ok ? "Предпросмотр отправлен тебе в личку" : "Не получилось отправить", !r.ok));
    }
    case "pick": {
      if (!s.enabled) return void (await ui.answer("Сначала включи функцию", true));
      await ui.answer();
      return ui.edit(wishTargets(await targets(db)));
    }
    case "to": {
      const t = (await targets(db)).find((x) => x.chat_id === Number(arg));
      if (!t) return void (await ui.answer("Бот больше не администратор в этом чате", true));
      await ui.answer();
      return ui.edit(wishConfirm(t, s.mode));
    }
    case "go": {
      if (!s.enabled) return void (await ui.answer("Функция выключена", true));
      const t = (await targets(db)).find((x) => x.chat_id === Number(arg));
      if (!t) return void (await ui.answer("Бот больше не администратор в этом чате", true));
      const r = await publish(t.chat_id, s.mode);
      if (r.ok) await ui.log("wishes_post", String(t.chat_id));
      await ui.answer(r.ok ? "Пост с подарками опубликован" : `Не получилось: ${(r.description ?? "ошибка Telegram").slice(0, 150)}`, !r.ok);
      return ui.edit(wishPanel(s));
    }
    default:
      await ui.answer();
      return ui.edit(wishPanel(s));
  }
}

