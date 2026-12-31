import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { munBase, tashkentToday, type MunItem } from "@/lib/muns";
import { SITE_URL } from "@/lib/site";
import { parseCommand, type Keyboard, type TgCallback, type TgUpdate } from "@/lib/telegram/bot";
import {
  canRemind, munCardMessage, munIdFromStart, munReminderKeyboard, munReminderMessage, munRemindHour, munsListMessage, MUN_REMIND_MAX, MUNS_START,
  parseMunCallback, planReminder, remindOnText, seenOnSubscribe, reminderDate, type MunRemindKind, type MunSubs,
} from "@/lib/telegram/muns";
import { getContent } from "./contentStore";
import { supabaseAdmin } from "./supabase";
import { send, tg } from "./tgBot";

// uniMUNs в боте: /muns (/mun) — ближайшие MUNы (в личке и в группах), карточка MUN (кнопки с номерами, ссылка
// t.me/<бот>?start=mun_<id>), напоминания о дедлайне регистрации и о начале (таблица mun_reminders, миграция 0059)
// и их отправка в botTick. Тексты и расчёт «когда напоминать» — lib/telegram/muns.ts.

type Db = SupabaseClient;
const BOT = process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME ?? "";
const base = () => munBase(SITE_URL);

async function allMuns(): Promise<MunItem[]> {
  return (await getContent("muns")) as MunItem[];
}
async function munById(id: string): Promise<MunItem | null> {
  return (await allMuns()).find((m) => m.id === id && m.published) ?? null;
}

async function subsOf(db: Db, tgId: number, munId: string): Promise<MunSubs> {
  const { data } = await db.from("mun_reminders").select("kind").eq("telegram_id", tgId).eq("mun_id", munId);
  const kinds = new Set((data ?? []).map((r) => r.kind as string));
  return { deadline: kinds.has("deadline"), start: kinds.has("start") };
}

/** Текстовое сообщение меняем на месте; не вышло (старое, фото) — присылаем новое. */
async function show(chatId: number, m: { text: string; keyboard: Keyboard }, editId?: number) {
  if (editId) {
    const r = await tg("editMessageText", { chat_id: chatId, message_id: editId, text: m.text, parse_mode: "HTML", link_preview_options: { is_disabled: true }, reply_markup: m.keyboard });
    if (r.ok || /not modified/i.test(r.description ?? "")) return;
  }
  await send(chatId, m.text, m.keyboard);
}

async function showList(chatId: number, editId?: number) {
  await show(chatId, munsListMessage(await allMuns(), base(), { chat: "private" }), editId);
}

async function showCard(db: Db, chatId: number, tgId: number, m: MunItem, editId?: number, fromList = true) {
  await show(chatId, munCardMessage(m, { site: SITE_URL, base: base(), subs: await subsOf(db, tgId, m.id), fromList }), editId);
}

/** Список MUNов для группы: только ссылки (кнопки-карточки и мини-приложение в группах не работают). */
export async function munsGroupMessage(): Promise<{ text: string; keyboard: Keyboard }> {
  return munsListMessage(await allMuns(), base(), { chat: "group", bot: BOT || undefined });
}

/** true — обновление обработано здесь (личка: /muns, /mun, /start muns, /start mun_<id>, кнопки mn:*). */
export async function handleMunsUpdate(u: TgUpdate): Promise<boolean> {
  const cq = u.callback_query;
  if (cq?.data?.startsWith("mn:")) {
    const db = supabaseAdmin();
    if (!db) return tg("answerCallbackQuery", { callback_query_id: cq.id, text: "Сейчас недоступно, попробуй позже" }).then(() => true);
    return handleCallback(db, cq).then(() => true);
  }
  const m = u.message;
  if (!m?.from || m.chat.type !== "private") return false;
  const cmd = parseCommand(m.text);
  if (!cmd) return false;
  if (cmd.cmd === "muns" || cmd.cmd === "mun" || (cmd.cmd === "start" && cmd.arg === MUNS_START)) {
    await showList(m.chat.id);
    return true;
  }
  const id = cmd.cmd === "start" ? munIdFromStart(cmd.arg) : null;
  if (!id) return false;
  const mun = await munById(id);
  const db = supabaseAdmin();
  if (!mun || !db) {
    await send(m.chat.id, "Этого MUN уже нет. Ближайшие — /muns.");
    return true;
  }
  await showCard(db, m.chat.id, m.from.id, mun, undefined, false);
  return true;
}

async function handleCallback(db: Db, cq: TgCallback) {
  const answer = (text?: string) => tg("answerCallbackQuery", { callback_query_id: cq.id, ...(text ? { text } : {}) });
  const a = parseMunCallback(cq.data);
  const chatId = cq.message?.chat.id ?? cq.from.id;
  const editId = cq.message && !cq.message.photo ? cq.message.message_id : undefined;
  if (!a) return void (await answer());
  if (a.op === "list") {
    await answer();
    return showList(chatId, editId);
  }
  const mun = await munById(a.id);
  if (a.op === "card") {
    if (!mun) return void (await answer("Этого MUN уже нет"));
    await answer();
    return showCard(db, chatId, cq.from.id, mun, editId);
  }
  // Напоминания.
  if (!a.on) {
    await db.from("mun_reminders").delete().eq("telegram_id", cq.from.id).eq("mun_id", a.id).eq("kind", a.kind);
    await answer(a.from === "note" ? "Напоминание отключено" : "Напоминание выключено");
    if (!mun) return;
    if (a.from === "card") return showCard(db, chatId, cq.from.id, mun, editId);
    // Под самим напоминанием: текст оставляем, «Отключить» меняем на карточку MUN (там можно включить снова).
    if (cq.message) await tg("editMessageReplyMarkup", { chat_id: chatId, message_id: cq.message.message_id, reply_markup: munReminderKeyboard(mun, a.kind, { site: SITE_URL, base: base(), active: false }) });
    return;
  }
  if (!mun) return void (await answer("Этого MUN уже нет"));
  if (!canRemind(a.kind, mun)) {
    await answer(a.kind === "deadline" ? "Регистрация уже закрывается — напоминать не о чем" : "MUN совсем скоро — напоминать не о чем");
    return showCard(db, chatId, cq.from.id, mun, editId);
  }
  const { count } = await db.from("mun_reminders").select("mun_id", { count: "exact", head: true }).eq("telegram_id", cq.from.id);
  if ((count ?? 0) >= MUN_REMIND_MAX) {
    await answer("Слишком много напоминаний. Выключи ненужные в карточках MUNов.");
    return;
  }
  const { error } = await db
    .from("mun_reminders")
    .upsert({ telegram_id: cq.from.id, mun_id: mun.id, kind: a.kind, sent: seenOnSubscribe(a.kind, reminderDate(a.kind, mun)) }, { onConflict: "telegram_id,mun_id,kind", ignoreDuplicates: true });
  if (error) {
    console.error("[tg muns] subscribe", error.message);
    return void (await answer("Не получилось включить. Попробуй через минуту."));
  }
  await answer(remindOnText(a.kind, mun));
  await showCard(db, chatId, cq.from.id, mun, editId);
}

// ── Отправка напоминаний (botTick) ──

type ReminderRow = { telegram_id: number; mun_id: string; kind: MunRemindKind; sent: string[] | null };
const GONE = /blocked|deactivated|chat not found|user is deactivated/i;

let lastRun = 0;
/**
 * Напоминания о дедлайнах и начале MUNов — не чаще раза в 30 минут на инстанс и только днём по Ташкенту (8–22).
 * Перед отправкой — захват в базе (mun_reminder_claim дописывает ключ, только если его ещё нет): параллельные тики
 * не пошлют дважды. Кто нажал /stop (tg_contacts.muted) — не пишем. Прошедшие MUNы — подписки удаляем.
 * scope — только эти Telegram ID (локальная проверка с TG_TICK_ONLY_CHATS; база общая с рабочим ботом).
 */
export async function runMunReminders(scope: number[] | null = null, force = false, now = new Date()): Promise<number> {
  if (!force && Date.now() - lastRun < 30 * 60_000) return 0;
  if (!munRemindHour(now)) return 0;
  lastRun = Date.now();
  const db = supabaseAdmin();
  if (!db) return 0;
  let q = db.from("mun_reminders").select("telegram_id,mun_id,kind,sent").order("telegram_id").limit(5000);
  if (scope) q = q.in("telegram_id", scope.length ? scope : [0]);
  const { data, error } = await q;
  if (error) {
    console.error("[tg muns] reminders", error.message);
    return 0;
  }
  const rows = (data ?? []) as ReminderRow[];
  if (!rows.length) return 0;
  const muns = new Map((await allMuns()).map((m) => [m.id, m]));
  if (!muns.size) return 0; // контент не прочитался — ничего не трогаем
  const today = tashkentToday(now);
  const due: { row: ReminderRow; mun: MunItem; key: string; date: string; left: number }[] = [];
  const drop = new Set<string>();
  for (const r of rows) {
    const mun = muns.get(r.mun_id);
    const plan = planReminder(r.kind, r.sent ?? [], mun, today);
    if (plan?.do === "drop") drop.add(r.mun_id);
    else if (plan?.do === "send" && mun) due.push({ row: r, mun, key: plan.key, date: plan.date, left: plan.left });
  }
  if (drop.size) await db.from("mun_reminders").delete().in("mun_id", [...drop]);
  if (!due.length) return 0;

  const ids = [...new Set(due.map((d) => Number(d.row.telegram_id)))];
  const muted = new Set<number>();
  for (let i = 0; i < ids.length; i += 500) {
    const { data: mm } = await db.from("tg_contacts").select("telegram_id").in("telegram_id", ids.slice(i, i + 500)).eq("muted", true);
    for (const x of mm ?? []) muted.add(Number(x.telegram_id));
  }
  const started = Date.now();
  const gone = new Set<number>();
  let sent = 0, batch = 0;
  for (const d of due) {
    const tgId = Number(d.row.telegram_id);
    if (muted.has(tgId) || gone.has(tgId)) continue;
    if (Date.now() - started > (force ? 40_000 : 15_000)) break; // остальным — в следующий тик
    const { data: claimed, error: ce } = await db.rpc("mun_reminder_claim", { p_telegram: tgId, p_mun: d.row.mun_id, p_kind: d.row.kind, p_key: d.key, p_date: d.date });
    if (ce || claimed !== true) continue;
    const msg = munReminderMessage(d.mun, d.row.kind, d.left, { site: SITE_URL, base: base(), today });
    const r = await send(tgId, msg.text, msg.keyboard);
    if (r.ok) sent++;
    else if (GONE.test(r.description ?? "")) gone.add(tgId);
    // ~25 сообщений в секунду — ниже лимита Telegram.
    if (++batch % 25 === 0) await new Promise((res) => setTimeout(res, 1100));
  }
  // Заблокировал бота или удалил аккаунт — напоминания этому человеку больше не нужны.
  if (gone.size) await db.from("mun_reminders").delete().in("telegram_id", [...gone]);
  return sent;
}
