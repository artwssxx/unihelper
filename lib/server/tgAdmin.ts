import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { escapeHtml, parseCommand, type TgCallback, type TgUpdate, type TgUserLite } from "@/lib/telegram/bot";
import {
  BROADCAST_FOOTER, broadcastList, broadcastMenu, broadcastPreview, groupCard, groupList, PAGE_SIZE, userCardMessage, userList, usersOverview,
  type BroadcastRow, type GroupRow, type Segment, type UserCard, type UserFilter, type UserRow,
} from "@/lib/telegram/adminPanel";
import { settingsMessage, settingsOf } from "@/lib/telegram/groups";
import { staffMenu } from "@/lib/telegram/staff";
import { registeredUsers } from "./audience";
import { activeDraftKind, dropDraft, loadDraft, saveDraft } from "./botDrafts";
import { award, balanceOf } from "./coins";
import { savePlanForUser } from "./plan";
import { supabaseAdmin } from "./supabase";
import { send, setupBot, tg } from "./tgBot";
import { giveawayList } from "./tgGiveaways";
import { ratingFor, ratingRows } from "./tgGroups";
import { staffRole } from "./tgStaff";
import { wishAdminCallback } from "./tgWishes";

// Админка в боте (только администраторы из bot_staff): пользователи (поиск, карточка, Pro, UniCoins, сообщение),
// рассылка по сегментам (пачками, с отпиской), группы и каналы (статистика, настройки, рейтинг), розыгрыши,
// настройки бота (вебхук и команды). Каждое действие пишется в bot_actions.

type Db = SupabaseClient;
type AdminDraft = { await: "search" } | { await: "msg"; userId: string } | { await: "bc"; segment: Segment } | { await: "bcok"; segment: Segment; text: string };

const log = (db: Db, from: TgUserLite, action: string, ref?: string) =>
  db.from("bot_actions").insert({ telegram_id: from.id, role: "admin", action, ref: ref ?? null }).then(() => undefined);
const ROW_COLS = "user_id,display_name,telegram_username,telegram_id,plan,plan_expires_at,updated_at,grade:data->profile->>grade,city:data->profile->>city";

// ── Пользователи ──

async function overview(db: Db) {
  const head = (t: string) => db.from(t).select("*", { count: "exact", head: true });
  const now = new Date().toISOString();
  const day = new Date(Date.now() - 86400_000).toISOString();
  const week = new Date(Date.now() - 7 * 86400_000).toISOString();
  const n = async (q: PromiseLike<{ count: number | null }>) => (await q).count ?? 0;
  const [total, withTg, pro, active7, active1, contacts, groups, giveaways] = await Promise.all([
    registeredUsers(),
    n(head("user_state").not("telegram_id", "is", null)),
    n(head("user_state").eq("plan", "pro").or(`plan_expires_at.is.null,plan_expires_at.gt.${now}`)),
    // Восстановленные строки (0036) не считаем активностью, пока владелец не зашёл.
    n(head("user_state").gte("updated_at", week).is("data->>_restored", null)),
    n(head("user_state").gte("updated_at", day).is("data->>_restored", null)),
    n(head("tg_contacts")),
    n(head("tg_groups").in("bot_status", ["member", "administrator"])),
    n(head("tg_giveaways").eq("status", "active")),
  ]);
  return usersOverview({ total, withTg, pro, active7, active1, contacts, groups, giveaways });
}

/** Аккаунты по фильтру: «последние» — по дате регистрации (auth), остальные — из user_state. */
async function listUsers(db: Db, filter: UserFilter, page: number): Promise<{ rows: UserRow[]; more: boolean }> {
  const from = page * PAGE_SIZE;
  if (filter === "new") {
    const { data } = await db.auth.admin.listUsers({ page: 1, perPage: 1000 });
    const ids = (data?.users ?? []).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(from, from + PAGE_SIZE + 1).map((u) => u.id);
    if (!ids.length) return { rows: [], more: false };
    const { data: st } = await db.from("user_state").select(ROW_COLS).in("user_id", ids.slice(0, PAGE_SIZE));
    const byId = new Map(((st ?? []) as unknown as UserRow[]).map((r) => [r.user_id, r]));
    const rows = ids.slice(0, PAGE_SIZE).map((id) => byId.get(id) ?? { user_id: id, display_name: null, telegram_username: null, telegram_id: null, plan: "free", plan_expires_at: null, updated_at: "" });
    return { rows, more: ids.length > PAGE_SIZE };
  }
  let q = db.from("user_state").select(ROW_COLS);
  if (filter === "pro") q = q.eq("plan", "pro").or(`plan_expires_at.is.null,plan_expires_at.gt.${new Date().toISOString()}`);
  if (filter === "tg") q = q.not("telegram_id", "is", null);
  if (filter === "active") q = q.gte("updated_at", new Date(Date.now() - 7 * 86400_000).toISOString()).is("data->>_restored", null);
  const { data } = await q.order("updated_at", { ascending: false }).range(from, from + PAGE_SIZE);
  const rows = (data ?? []) as unknown as UserRow[];
  return { rows: rows.slice(0, PAGE_SIZE), more: rows.length > PAGE_SIZE };
}

/** Поиск: Telegram ID, ID аккаунта, почта, @username или имя. */
async function searchUsers(db: Db, raw: string): Promise<UserRow[]> {
  const q = raw.trim();
  if (/^\d{5,15}$/.test(q)) return ((await db.from("user_state").select(ROW_COLS).eq("telegram_id", Number(q)).limit(5)).data ?? []) as unknown as UserRow[];
  if (/^[0-9a-f-]{36}$/i.test(q)) return ((await db.from("user_state").select(ROW_COLS).eq("user_id", q.toLowerCase()).limit(1)).data ?? []) as unknown as UserRow[];
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(q)) {
    const { data } = await db.auth.admin.listUsers({ page: 1, perPage: 1000 });
    const ids = (data?.users ?? []).filter((u) => u.email?.toLowerCase().includes(q.toLowerCase())).map((u) => u.id).slice(0, 10);
    return ids.length ? (((await db.from("user_state").select(ROW_COLS).in("user_id", ids)).data ?? []) as unknown as UserRow[]) : [];
  }
  const s = q.replace(/^@/, "").replace(/[,()*%\\]/g, "").slice(0, 40);
  if (s.length < 2) return [];
  const { data } = await db.from("user_state").select(ROW_COLS).or(`telegram_username.ilike.%${s}%,display_name.ilike.%${s}%`).order("updated_at", { ascending: false }).limit(10);
  return (data ?? []) as unknown as UserRow[];
}

async function userCard(db: Db, userId: string): Promise<UserCard | null> {
  const { data: st } = await db.from("user_state").select("user_id,display_name,telegram_username,telegram_id,plan,plan_expires_at,plan_source,updated_at,tg_notify,tg_diary_remind,data").eq("user_id", userId).maybeSingle();
  const { data: au } = await db.auth.admin.getUserById(userId);
  if (!st && !au?.user) return null;
  return {
    user_id: userId, display_name: st?.display_name ?? null, telegram_username: st?.telegram_username ?? null, telegram_id: st?.telegram_id ?? null,
    plan: st?.plan ?? "free", plan_expires_at: st?.plan_expires_at ?? null, plan_source: st?.plan_source ?? null, updated_at: st?.updated_at ?? "",
    tg_notify: st?.tg_notify ?? true, tg_diary_remind: st?.tg_diary_remind ?? false, data: (st?.data ?? {}) as Record<string, unknown>,
    email: au?.user?.email ?? null, created_at: au?.user?.created_at ?? null, last_sign_in_at: au?.user?.last_sign_in_at ?? null, coins: await balanceOf(db, userId),
  };
}

async function showCard(db: Db, chatId: number, userId: string, editId?: number) {
  const u = await userCard(db, userId);
  if (!u) return void (await send(chatId, "Аккаунт не найден."));
  const m = userCardMessage(u);
  if (editId) {
    const r = await tg("editMessageText", { chat_id: chatId, message_id: editId, text: m.text, parse_mode: "HTML", link_preview_options: { is_disabled: true }, reply_markup: m.keyboard });
    if (r.ok) return;
  }
  await send(chatId, m.text, m.keyboard);
}

// ── Рассылка ──

const SEG: Segment[] = ["contacts", "linked", "pro"];
async function segmentCount(db: Db, s: Segment): Promise<number> {
  const head = (t: string) => db.from(t).select("*", { count: "exact", head: true });
  if (s === "contacts") return (await head("tg_contacts").eq("muted", false)).count ?? 0;
  let q = head("user_state").not("telegram_id", "is", null).eq("tg_notify", true);
  if (s === "pro") q = q.eq("plan", "pro").or(`plan_expires_at.is.null,plan_expires_at.gt.${new Date().toISOString()}`);
  return (await q).count ?? 0;
}
/** Следующая пачка получателей (по возрастанию Telegram ID после курсора). Отписавшиеся не попадают. */
async function recipients(db: Db, s: Segment, cursor: number, limit: number, optedOut: Set<number>): Promise<number[]> {
  if (s === "contacts") {
    const { data } = await db.from("tg_contacts").select("telegram_id").eq("muted", false).gt("telegram_id", cursor).order("telegram_id").limit(limit);
    return ((data ?? []) as { telegram_id: number }[]).map((r) => Number(r.telegram_id)).filter((id) => !optedOut.has(id) && id > 0);
  }
  let q = db.from("user_state").select("telegram_id").not("telegram_id", "is", null).eq("tg_notify", true).gt("telegram_id", cursor);
  if (s === "pro") q = q.eq("plan", "pro").or(`plan_expires_at.is.null,plan_expires_at.gt.${new Date().toISOString()}`);
  const { data } = await q.order("telegram_id").limit(limit);
  return ((data ?? []) as { telegram_id: number }[]).map((r) => Number(r.telegram_id));
}

/**
 * Отправка идущих рассылок: пачками по 25 в секунду, пока есть время. Прогресс — в tg_broadcasts (курсор),
 * следующий вызов продолжит с места остановки (ленивая проверка на обновлениях бота и cron).
 */
export async function runBroadcasts(budgetMs = 25_000): Promise<number> {
  const db = supabaseAdmin();
  if (!db) return 0;
  const started = Date.now();
  const { data } = await db.from("tg_broadcasts").select("id,text,segment,sent,failed,cursor").eq("status", "sending").order("created_at").limit(3);
  let total = 0;
  const { data: off } = await db.from("user_state").select("telegram_id").eq("tg_notify", false).not("telegram_id", "is", null);
  const optedOut = new Set(((off ?? []) as { telegram_id: number }[]).map((r) => Number(r.telegram_id)));
  for (const b of (data ?? []) as { id: string; text: string; segment: Segment; sent: number; failed: number; cursor: number }[]) {
    let { sent, failed, cursor } = b;
    for (;;) {
      if (Date.now() - started > budgetMs) return total;
      // Остановили из админки — выходим.
      const { data: st } = await db.from("tg_broadcasts").select("status").eq("id", b.id).maybeSingle();
      if (st?.status !== "sending") break;
      const ids = await recipients(db, b.segment, Number(cursor), 25, optedOut);
      if (!ids.length) {
        await db.from("tg_broadcasts").update({ status: "done", updated_at: new Date().toISOString() }).eq("id", b.id);
        break;
      }
      const res = await Promise.all(ids.map((id) => send(id, `${escapeHtml(b.text)}${BROADCAST_FOOTER}`)));
      sent += res.filter((r) => r.ok).length;
      failed += res.filter((r) => !r.ok).length;
      total += ids.length;
      cursor = Math.max(...ids);
      await db.from("tg_broadcasts").update({ sent, failed, cursor, updated_at: new Date().toISOString() }).eq("id", b.id);
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
  return total;
}

// ── Группы ──

async function groups(db: Db): Promise<GroupRow[]> {
  const { data } = await db.from("tg_groups").select("chat_id,title,type,username,bot_status,can_delete,can_restrict,can_invite").in("bot_status", ["member", "administrator"]).order("updated_at", { ascending: false }).limit(30);
  const rows = (data ?? []) as GroupRow[];
  await Promise.all(rows.map(async (g) => {
    g.members = (await db.from("tg_group_members").select("user_id", { count: "exact", head: true }).eq("chat_id", g.chat_id).gt("points", 0)).count ?? 0;
  }));
  return rows;
}
async function groupCardFor(db: Db, chatId: number) {
  const { data: g } = await db.from("tg_groups").select("chat_id,title,type,username,bot_status,can_delete,can_restrict,can_invite").eq("chat_id", chatId).maybeSingle();
  if (!g) return null;
  const [act, refs, gws] = await Promise.all([
    db.rpc("tg_activity_rating", { p_chat: chatId, p_from: new Date(Date.now() + 5 * 3600_000 - 6 * 86400_000).toISOString().slice(0, 10), p_to: null, p_limit: 1000 }),
    ratingRows(db, chatId, "week", "r", 1000),
    db.from("tg_giveaways").select("id", { count: "exact", head: true }).eq("chat_id", chatId).eq("status", "active"),
  ]);
  const rows = ((act.data ?? []) as { user_id: number; points: number; messages: number }[]);
  const ids = rows.slice(0, 5).map((r) => Number(r.user_id));
  const { data: ppl } = ids.length ? await db.from("tg_group_members").select("user_id,first_name,username").eq("chat_id", chatId).in("user_id", ids) : { data: [] };
  const names = new Map(((ppl ?? []) as { user_id: number; first_name: string | null; username: string | null }[]).map((p) => [Number(p.user_id), p.first_name || (p.username ? `@${p.username}` : "участник")]));
  return groupCard(g as GroupRow, {
    week: rows.slice(0, 5).map((r) => ({ user_id: Number(r.user_id), points: r.points, name: names.get(Number(r.user_id)) ?? "участник" })),
    messagesWeek: rows.reduce((s, r) => s + (r.messages ?? 0), 0), activeWeek: rows.length, invitedWeek: refs.reduce((s, r) => s + r.value, 0), giveaways: gws.count ?? 0,
  });
}

// ── Вход ──

/** true — обновление обработано админкой. */
export async function handleAdminUpdate(u: TgUpdate): Promise<boolean> {
  const db = supabaseAdmin();
  if (!db) return false;
  const cq = u.callback_query;
  if (cq?.data?.startsWith("ad:")) return callback(db, cq).then(() => true);
  const m = u.message;
  if (!m?.from || m.chat.type !== "private" || !m.text) return false;
  if (parseCommand(m.text)) return false;
  if ((await activeDraftKind(db, m.from.id)) !== "admin") return false;
  if ((await staffRole(db, m.from)) !== "admin") return false;
  const d = await loadDraft<AdminDraft>(db, m.from.id, "admin");
  if (!d) return false;
  const text = m.text.trim();
  if (d.await === "search") {
    await dropDraft(db, m.from.id, "admin");
    const rows = await searchUsers(db, text);
    if (rows.length === 1) return showCard(db, m.chat.id, rows[0].user_id).then(() => true);
    const l = userList(rows, "find", 0, false, `Поиск «${escapeHtml(text.slice(0, 40))}»`);
    await send(m.chat.id, l.text, l.keyboard);
    return true;
  }
  if (d.await === "msg") {
    await dropDraft(db, m.from.id, "admin");
    const { data: st } = await db.from("user_state").select("telegram_id").eq("user_id", d.userId).maybeSingle();
    if (!st?.telegram_id) {
      await send(m.chat.id, "У пользователя нет Telegram.");
      return true;
    }
    const r = await send(st.telegram_id as number, `<b>Сообщение от команды UniHelper</b>\n\n${escapeHtml(text.slice(0, 3500))}`);
    await log(db, m.from, "user_message", d.userId);
    await send(m.chat.id, r.ok ? "Отправлено." : "Не дошло: пользователь заблокировал бота или не писал ему.", { inline_keyboard: [[{ text: "Карточка", callback_data: `ad:u:${d.userId}` }]] });
    return true;
  }
  if (d.await === "bc" || d.await === "bcok") {
    if (text.length < 5 || text.length > 3500) {
      await send(m.chat.id, "Текст рассылки — от 5 до 3500 символов.");
      return true;
    }
    const segment = d.segment;
    await saveDraft(db, m.from.id, "admin", { await: "bcok", segment, text });
    const p = broadcastPreview(text, segment, await segmentCount(db, segment));
    await send(m.chat.id, p.text, p.keyboard);
    return true;
  }
  return false;
}

async function callback(db: Db, cq: TgCallback) {
  const answer = (text?: string, alert = false) => tg("answerCallbackQuery", { callback_query_id: cq.id, ...(text ? { text, show_alert: alert } : {}) });
  if ((await staffRole(db, cq.from)) !== "admin") return answer("Нужны права администратора бота", true);
  const chatId = cq.message?.chat.id ?? cq.from.id;
  const editId = cq.message && !cq.message.photo ? cq.message.message_id : undefined;
  const edit = async (m: { text: string; keyboard: { inline_keyboard: unknown[] } }) => {
    if (editId) {
      const r = await tg("editMessageText", { chat_id: chatId, message_id: editId, text: m.text, parse_mode: "HTML", link_preview_options: { is_disabled: true }, reply_markup: m.keyboard });
      if (r.ok) return;
    }
    await send(chatId, m.text, m.keyboard as never);
  };
  const [, act, a1, a2] = (cq.data ?? "").split(":");
  const from = cq.from;
  switch (act) {
    case "menu": {
      await answer();
      const mm = staffMenu("admin");
      return edit({ text: mm.text, keyboard: mm.keyboard });
    }
    case "users": await answer(); return edit(await overview(db));
    case "ul": {
      await answer();
      const f = (["new", "pro", "tg", "active"].includes(a1) ? a1 : "new") as UserFilter;
      const page = Math.max(0, Number(a2) || 0);
      const { rows, more } = await listUsers(db, f, page);
      return edit(userList(rows, f, page, more));
    }
    case "find":
      await answer();
      await saveDraft(db, from.id, "admin", { await: "search" });
      return void (await send(chatId, "Кого найти? Напиши @username, имя, Telegram ID, почту или ID аккаунта."));
    case "u": await answer(); return showCard(db, chatId, a1, editId);
    case "pro": {
      const days = Number(a2);
      const { data: st } = await db.from("user_state").select("plan,plan_expires_at,telegram_id").eq("user_id", a1).maybeSingle();
      if (days > 0) {
        const base = st?.plan === "pro" && st.plan_expires_at && Date.parse(st.plan_expires_at) > Date.now() ? Date.parse(st.plan_expires_at) : Date.now();
        const until = base + days * 86400_000;
        await savePlanForUser(a1, "pro", until, "admin");
        await log(db, from, `pro_grant_${days}`, a1);
        if (st?.telegram_id) await send(st.telegram_id as number, `Команда UniHelper открыла тебе <b>Pro</b> до ${new Date(until).toLocaleDateString("ru-RU", { day: "numeric", month: "long", timeZone: "Asia/Tashkent" })}.`);
        await answer(`Pro продлён на ${days} дн.`);
      } else {
        await savePlanForUser(a1, "free", null, null);
        await log(db, from, "pro_revoke", a1);
        await answer("Pro снят");
      }
      return showCard(db, chatId, a1, editId);
    }
    case "coin": {
      const amount = Math.min(10000, Math.max(1, Number(a2) || 0));
      const ok = await award(db, a1, amount, "admin", `${from.id}:${Date.now()}`);
      await log(db, from, `coins_${amount}`, a1);
      const { data: st } = await db.from("user_state").select("telegram_id").eq("user_id", a1).maybeSingle();
      if (ok && st?.telegram_id) await send(st.telegram_id as number, `Команда UniHelper начислила тебе <b>${amount} UniCoins</b>.`);
      await answer(ok ? `Начислено ${amount}` : "Не получилось начислить", !ok);
      return showCard(db, chatId, a1, editId);
    }
    case "msg":
      await answer();
      await saveDraft(db, from.id, "admin", { await: "msg", userId: a1 });
      return void (await send(chatId, "Напиши сообщение — отправлю пользователю в бот от имени команды UniHelper."));
    case "bc": {
      await answer();
      await dropDraft(db, from.id, "admin");
      const counts = Object.fromEntries(await Promise.all(SEG.map(async (s) => [s, await segmentCount(db, s)]))) as Record<Segment, number>;
      return edit(broadcastMenu(counts));
    }
    case "bcs": {
      if (!SEG.includes(a1 as Segment)) return answer();
      await answer();
      await saveDraft(db, from.id, "admin", { await: "bc", segment: a1 as Segment });
      return void (await send(chatId, "Напиши текст рассылки одним сообщением (до 3500 символов). Перед отправкой покажу, как он выглядит."));
    }
    case "bcgo": {
      const d = await loadDraft<AdminDraft>(db, from.id, "admin");
      if (!d || d.await !== "bcok" || d.segment !== a1) return answer("Сначала напиши текст рассылки", true);
      const total = await segmentCount(db, d.segment);
      const { error } = await db.from("tg_broadcasts").insert({ text: d.text, segment: d.segment, created_by: from.id, total });
      if (error) return answer("Не получилось запустить", true);
      await dropDraft(db, from.id, "admin");
      await log(db, from, `broadcast_${d.segment}`, String(total));
      await answer("Рассылка запущена");
      if (cq.message) await tg("editMessageReplyMarkup", { chat_id: chatId, message_id: cq.message.message_id, reply_markup: { inline_keyboard: [] } });
      await send(chatId, `Рассылка запущена: ${total} получателей. Ход — «Прошлые рассылки».`, { inline_keyboard: [[{ text: "Прошлые рассылки", callback_data: "ad:bcl" }]] });
      await runBroadcasts(40_000);
      return;
    }
    case "bcl": {
      await answer();
      const { data } = await db.from("tg_broadcasts").select("id,segment,total,sent,failed,status,created_at,text").order("created_at", { ascending: false }).limit(5);
      return edit(broadcastList((data ?? []) as BroadcastRow[]));
    }
    case "bcx":
      await db.from("tg_broadcasts").update({ status: "cancelled", updated_at: new Date().toISOString() }).eq("id", a1).eq("status", "sending");
      await log(db, from, "broadcast_cancel", a1);
      await answer("Остановлена");
      return edit(broadcastList(((await db.from("tg_broadcasts").select("id,segment,total,sent,failed,status,created_at,text").order("created_at", { ascending: false }).limit(5)).data ?? []) as BroadcastRow[]));
    case "groups": await answer(); return edit(groupList(await groups(db)));
    case "g": {
      await answer();
      const c = await groupCardFor(db, Number(a1));
      return c ? edit(c) : void (await send(chatId, "Чат не найден."));
    }
    case "gs": {
      await answer();
      const { data: g } = await db.from("tg_groups").select("chat_id,title,bot_status,can_delete,can_restrict,can_invite,settings").eq("chat_id", Number(a1)).maybeSingle();
      if (!g) return;
      const sm = settingsMessage(g.title ?? "чат", g.chat_id as number, settingsOf(g.settings), { admin: g.bot_status === "administrator", canDelete: g.can_delete, canRestrict: g.can_restrict, canInvite: g.can_invite });
      return void (await send(chatId, sm.text, sm.keyboard));
    }
    case "gtop": {
      const { data: g } = await db.from("tg_groups").select("title").eq("chat_id", Number(a1)).maybeSingle();
      const r = await ratingFor(db, Number(a1), (g?.title as string) ?? "чат", "week", "a", null);
      const s = await send(Number(a1), r.text, r.keyboard);
      return answer(s.ok ? "Рейтинг отправлен в чат" : "Бот не смог написать в чат", !s.ok);
    }
    case "gws": await answer(); return edit(await giveawayList(db, from.id));
    case "wish": return wishAdminCallback(db, cq, from, a1, a2, { edit, answer, log: async (action, ref) => { await log(db, from, action, ref); } });
    case "setup": {
      await answer("Обновляю…");
      const r = await setupBot();
      await log(db, from, "bot_setup");
      return void (await send(chatId, ["<b>Настройки бота</b>", ...r.steps.map((s) => `${s.ok ? "готово" : "ошибка"}: ${escapeHtml(s.name)}${s.ok || !s.note ? "" : ` — ${escapeHtml(s.note)}`}`)].join("\n")));
    }
  }
  return answer();
}
