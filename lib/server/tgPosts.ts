import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { escapeHtml, parseCommand, type Keyboard, type TgCallback, type TgMessage, type TgUpdate } from "@/lib/telegram/bot";
import {
  applyWelcome, checkPost, checkWelcome, cleanEntities, EVERY_OPTIONS, intervalMenu, isDue, MIN_MSGS_OPTIONS, minMsgsMenu, POSTS_MAX, postCard, postsList,
  WELCOME_HINT, welcomeEditor, type ScheduledPost,
} from "@/lib/telegram/groupTools";
import { settingsMessage, settingsOf } from "@/lib/telegram/groups";
import { activeDraftKind, dropDraft, loadDraft, saveDraft } from "./botDrafts";
import { supabaseAdmin } from "./supabase";
import { send, tg } from "./tgBot";
import { canManage, groupOf, type GroupRow } from "./tgGroups";

// Инструменты админов чата в личке бота: своё приветствие (wl:*) и сообщения по расписанию (sp:*).
// Права проверяются на каждой кнопке и каждом вводе: админ чата или администратор бота.
// Отправка по расписанию — runScheduledPosts() в botTick (после вебхуков и в cron).

type Db = SupabaseClient;
const POST_COLS = "id,chat_id,text,entities,photo,every_min,enabled,delete_prev,anchor_at,last_sent_at,last_msg_id,sends,min_msgs,msgs_at_send";

/** Счётчик сообщений чата — точка отсчёта «минимального актива». */
async function chatMsgCount(db: Db, chatId: number): Promise<number> {
  const { data } = await db.from("tg_groups").select("msg_count").eq("chat_id", chatId).maybeSingle();
  return Number(data?.msg_count ?? 0);
}

/** true — обновление обработано здесь. */
export async function handlePostsUpdate(u: TgUpdate): Promise<boolean> {
  const db = supabaseAdmin();
  if (!db) return false;
  const cq = u.callback_query;
  if (cq?.data && /^(wl|sp):/.test(cq.data)) return callback(db, cq).then(() => true);
  const m = u.message;
  if (!m?.from || m.chat.type !== "private" || parseCommand(m.text)) return false;
  const kind = await activeDraftKind(db, m.from.id);
  if (kind === "welcome") return welcomeInput(db, m).then(() => true);
  if (kind === "post") return postInput(db, m).then(() => true);
  return false;
}

const settingsView = (g: GroupRow) =>
  settingsMessage(g.title ?? "чат", g.chat_id, settingsOf(g.settings), { admin: g.bot_status === "administrator", canDelete: g.can_delete, canRestrict: g.can_restrict, canInvite: g.can_invite });

async function postById(db: Db, id: number): Promise<ScheduledPost | null> {
  const { data } = await db.from("tg_scheduled_posts").select(POST_COLS).eq("id", id).maybeSingle();
  return (data as ScheduledPost) ?? null;
}
async function postsOf(db: Db, chatId: number): Promise<ScheduledPost[]> {
  const { data } = await db.from("tg_scheduled_posts").select(POST_COLS).eq("chat_id", chatId).order("id").limit(POSTS_MAX);
  return (data ?? []) as ScheduledPost[];
}

async function callback(db: Db, cq: TgCallback) {
  const answer = (text?: string, alert = false) => tg("answerCallbackQuery", { callback_query_id: cq.id, ...(text ? { text, show_alert: alert } : {}) });
  const [pre, act, a1, a2] = (cq.data ?? "").split(":");
  const from = cq.from;
  // Показать экран: поменять это же сообщение, а если нельзя (фото, старое) — прислать новое.
  const show = async (v: { text: string; keyboard: Keyboard }) => {
    const msg = cq.message;
    if (msg && msg.chat.type === "private") {
      const r = await tg("editMessageText", { chat_id: msg.chat.id, message_id: msg.message_id, text: v.text, parse_mode: "HTML", link_preview_options: { is_disabled: true }, reply_markup: v.keyboard });
      if (r.ok) return;
    }
    await send(from.id, v.text, v.keyboard);
  };

  // Чат: у wl — в самой кнопке, у sp — у сообщения (кроме списка, нового и отмены).
  let post: ScheduledPost | null = null;
  let chatId: number;
  if (pre === "sp" && !["l", "n", "x"].includes(act)) {
    post = await postById(db, Number(a1));
    if (!post) return answer("Сообщение не найдено — возможно, его удалили", true);
    chatId = Number(post.chat_id);
  } else chatId = Number(a1);
  if (!Number.isFinite(chatId)) return answer();
  if (!(await canManage(db, chatId, from.id))) return answer("Это могут только админы чата", true);
  const g = await groupOf(db, chatId);
  if (!g) return answer("Чат не найден", true);
  const title = g.title ?? "чат";

  if (pre === "wl") {
    if (act === "s") {
      await answer();
      return show(settingsView(g));
    }
    if (act === "e") {
      await saveDraft(db, from.id, "welcome", { chatId });
      await answer();
      return void (await send(from.id, `Пришли текст приветствия для «${escapeHtml(title)}» одним сообщением (до 1000 символов).\n${WELCOME_HINT}`, { inline_keyboard: [[{ text: "Отмена", callback_data: `wl:x:${chatId}` }]] }));
    }
    if (act === "x") {
      await dropDraft(db, from.id, "welcome");
      await answer("Отменено");
      return show(welcomeEditor(chatId, title, settingsOf(g.settings)));
    }
    if (act === "d" || act === "off" || act === "on") {
      const s = applyWelcome(settingsOf(g.settings), act === "d" ? "default" : act);
      await db.from("tg_groups").update({ settings: s, updated_at: new Date().toISOString() }).eq("chat_id", chatId);
      await answer("Сохранено");
      return show(welcomeEditor(chatId, title, s));
    }
    await answer();
    return show(welcomeEditor(chatId, title, settingsOf(g.settings)));
  }

  // sp — сообщения по расписанию.
  if (act === "l") {
    await answer();
    return show(postsList(chatId, title, await postsOf(db, chatId)));
  }
  if (act === "n") {
    if ((await postsOf(db, chatId)).length >= POSTS_MAX) return answer(`Не больше ${POSTS_MAX} сообщений на чат`, true);
    await saveDraft(db, from.id, "post", { chatId });
    await answer();
    return void (await send(from.id, `Пришли сообщение для «${escapeHtml(title)}» — текст или фото с подписью. Жирный, курсив и ссылки сохранятся.`, { inline_keyboard: [[{ text: "Отмена", callback_data: `sp:x:${chatId}` }]] }));
  }
  if (act === "x") {
    await dropDraft(db, from.id, "post");
    await answer("Отменено");
    return show(postsList(chatId, title, await postsOf(db, chatId)));
  }
  const p = post!;
  if (act === "o") {
    await answer();
    return show(postCard(p, title));
  }
  if (act === "s") {
    const ok = await sendPost(db, p);
    await answer(ok ? "Отправлено в чат" : "Не получилось — проверь, что бот в чате и может писать", !ok);
    return show(postCard((await postById(db, p.id)) ?? p, title));
  }
  if (act === "i") {
    await answer();
    return show(intervalMenu(p));
  }
  if (act === "iv") {
    const min = Number(a2);
    if (!(EVERY_OPTIONS as readonly number[]).includes(min)) return answer();
    // Отсчёт актива — с момента выбора расписания: нужен новый актив, а не старые сообщения.
    const patch = { every_min: min, enabled: true, anchor_at: new Date().toISOString(), msgs_at_send: await chatMsgCount(db, chatId), updated_at: new Date().toISOString() };
    await db.from("tg_scheduled_posts").update(patch).eq("id", p.id);
    await answer("Сохранено");
    return show(postCard({ ...p, ...patch }, title));
  }
  if (act === "m") {
    await answer();
    return show(minMsgsMenu(p));
  }
  if (act === "mv") {
    const n = Number(a2);
    if (!(MIN_MSGS_OPTIONS as readonly number[]).includes(n)) return answer();
    await db.from("tg_scheduled_posts").update({ min_msgs: n, updated_at: new Date().toISOString() }).eq("id", p.id);
    await answer("Сохранено");
    return show(postCard({ ...p, min_msgs: n }, title));
  }
  if (act === "t") {
    const enabled = !p.enabled;
    const patch = { enabled, ...(enabled ? { anchor_at: new Date().toISOString(), msgs_at_send: await chatMsgCount(db, chatId) } : {}), updated_at: new Date().toISOString() };
    await db.from("tg_scheduled_posts").update(patch).eq("id", p.id);
    await answer(enabled ? "Продолжаю по расписанию" : "На паузе");
    return show(postCard({ ...p, ...patch }, title));
  }
  if (act === "p") {
    await db.from("tg_scheduled_posts").update({ delete_prev: !p.delete_prev, updated_at: new Date().toISOString() }).eq("id", p.id);
    await answer("Сохранено");
    return show(postCard({ ...p, delete_prev: !p.delete_prev }, title));
  }
  if (act === "e") {
    await saveDraft(db, from.id, "post", { chatId, postId: p.id });
    await answer();
    return void (await send(from.id, "Пришли новый текст или фото с подписью — заменю это сообщение. Расписание останется прежним.", { inline_keyboard: [[{ text: "Отмена", callback_data: `sp:o:${p.id}` }]] }));
  }
  if (act === "d") {
    await answer();
    return show({ text: "Удалить это сообщение из расписания? Уже отправленное в чат останется.", keyboard: { inline_keyboard: [[{ text: "Да, удалить", callback_data: `sp:dy:${p.id}` }, { text: "Нет", callback_data: `sp:o:${p.id}` }]] } });
  }
  if (act === "dy") {
    await db.from("tg_scheduled_posts").delete().eq("id", p.id);
    await answer("Удалено");
    return show(postsList(chatId, title, await postsOf(db, chatId)));
  }
  return answer();
}

/** Текст своего приветствия из лички. */
async function welcomeInput(db: Db, m: TgMessage) {
  const from = m.from!;
  const d = await loadDraft<{ chatId: number }>(db, from.id, "welcome");
  const g = d ? await groupOf(db, d.chatId) : null;
  if (!d || !g) {
    await dropDraft(db, from.id, "welcome");
    return void (await send(from.id, "Чат не найден. Открой настройки ещё раз: /settings в чате."));
  }
  if (!(await canManage(db, g.chat_id, from.id))) {
    await dropDraft(db, from.id, "welcome");
    return void (await send(from.id, "Ты больше не админ этого чата."));
  }
  const r = checkWelcome(m.text ?? m.caption ?? "");
  if ("error" in r) return void (await send(from.id, r.error, { inline_keyboard: [[{ text: "Отмена", callback_data: `wl:x:${g.chat_id}` }]] }));
  const s = applyWelcome(settingsOf(g.settings), "set", r.text);
  await db.from("tg_groups").update({ settings: s, updated_at: new Date().toISOString() }).eq("chat_id", g.chat_id);
  await dropDraft(db, from.id, "welcome");
  const v = welcomeEditor(g.chat_id, g.title ?? "чат", s);
  await send(from.id, `<b>Сохранено.</b> Новые участники увидят это приветствие.\n\n${v.text}`, v.keyboard);
}

/** Текст или фото для сообщения по расписанию (новое или замена). */
async function postInput(db: Db, m: TgMessage) {
  const from = m.from!;
  const d = await loadDraft<{ chatId: number; postId?: number }>(db, from.id, "post");
  const g = d ? await groupOf(db, d.chatId) : null;
  if (!d || !g) {
    await dropDraft(db, from.id, "post");
    return void (await send(from.id, "Чат не найден. Открой настройки ещё раз: /settings в чате."));
  }
  if (!(await canManage(db, g.chat_id, from.id))) {
    await dropDraft(db, from.id, "post");
    return void (await send(from.id, "Ты больше не админ этого чата."));
  }
  const cancel = { inline_keyboard: [[{ text: "Отмена", callback_data: d.postId ? `sp:o:${d.postId}` : `sp:x:${g.chat_id}` }]] };
  if (!m.text && !m.photo?.length) return void (await send(from.id, "Пока умею текст и фото с подписью. Пришли одно из них.", cancel));
  const photo = m.photo?.length ? [...m.photo].sort((a, b) => b.width * b.height - a.width * a.height)[0].file_id : null;
  const text = m.text ?? m.caption ?? "";
  const err = checkPost(text, Boolean(photo));
  if (err) return void (await send(from.id, err, cancel));
  const row = { text: text || null, entities: cleanEntities(m.text ? m.entities : m.caption_entities), photo, updated_at: new Date().toISOString() };
  await dropDraft(db, from.id, "post");
  if (d.postId) {
    await db.from("tg_scheduled_posts").update(row).eq("id", d.postId).eq("chat_id", g.chat_id);
    const p = await postById(db, d.postId);
    if (!p) return void (await send(from.id, "Сообщение не найдено."));
    const v = postCard(p, g.title ?? "чат");
    return void (await send(from.id, `<b>Текст обновлён.</b>\n\n${v.text}`, v.keyboard));
  }
  const { count } = await db.from("tg_scheduled_posts").select("id", { count: "exact", head: true }).eq("chat_id", g.chat_id);
  if ((count ?? 0) >= POSTS_MAX) return void (await send(from.id, `Не больше ${POSTS_MAX} сообщений на чат — удали лишнее.`));
  const { data, error } = await db.from("tg_scheduled_posts").insert({ chat_id: g.chat_id, ...row, every_min: 0, msgs_at_send: await chatMsgCount(db, g.chat_id), created_by: from.id }).select(POST_COLS).single();
  if (error || !data) return void (await send(from.id, "Не получилось сохранить. Попробуй ещё раз."));
  const v = intervalMenu(data as ScheduledPost);
  await send(from.id, `<b>Сохранено.</b> ${v.text}\n«По кнопке» — бот пришлёт его, только когда нажмёшь «Отправить сейчас».`, v.keyboard);
}

/** Отправить в чат (прошлую копию — удалить, если так настроено). */
export async function sendPost(db: Db, p: ScheduledPost): Promise<boolean> {
  if (p.delete_prev && p.last_msg_id) await tg("deleteMessage", { chat_id: p.chat_id, message_id: p.last_msg_id });
  const r = p.photo
    ? await tg<{ message_id: number }>("sendPhoto", { chat_id: p.chat_id, photo: p.photo, ...(p.text ? { caption: p.text, ...(p.entities ? { caption_entities: p.entities } : {}) } : {}) })
    : await tg<{ message_id: number }>("sendMessage", { chat_id: p.chat_id, text: p.text ?? "", ...(p.entities ? { entities: p.entities } : {}) });
  if (!r.ok || !r.result) return false;
  await db.from("tg_scheduled_posts").update({ last_msg_id: r.result.message_id, last_sent_at: new Date().toISOString(), sends: (p.sends ?? 0) + 1, msgs_at_send: await chatMsgCount(db, p.chat_id) }).eq("id", p.id);
  return true;
}

/** По расписанию: что пора — отправить. Захват — по last_sent_at, чтобы два инстанса не отправили дважды. */
export async function runScheduledPosts(scope: number[] | null = null): Promise<number> {
  const db = supabaseAdmin();
  if (!db) return 0;
  let q = db.from("tg_scheduled_posts").select(POST_COLS).eq("enabled", true).gt("every_min", 0);
  if (scope) q = q.in("chat_id", scope);
  const { data } = await q.limit(200);
  const posts = (data ?? []) as ScheduledPost[];
  if (!posts.length) return 0;
  const chats = [...new Set(posts.map((p) => Number(p.chat_id)))];
  const { data: gs } = await db.from("tg_groups").select("chat_id,type,bot_status,msg_count,last_msg_at").in("chat_id", chats);
  const info = new Map(((gs ?? []) as { chat_id: number; type: string; bot_status: string | null; msg_count: number | null; last_msg_at: string | null }[]).map((g) => [Number(g.chat_id), g]));
  const now = Date.now();
  let sent = 0;
  for (const p of posts) {
    const g = info.get(Number(p.chat_id));
    if (!g || !["member", "administrator"].includes(g.bot_status ?? "")) continue;
    const activity = { msgCount: Number(g.msg_count ?? 0), lastMsgAt: g.last_msg_at ? Date.parse(g.last_msg_at) : null };
    if (!isDue(p, now, activity, g.type === "channel")) continue;
    let q = db.from("tg_scheduled_posts").update({ last_sent_at: new Date(now).toISOString() }).eq("id", p.id);
    q = p.last_sent_at ? q.eq("last_sent_at", p.last_sent_at) : q.is("last_sent_at", null);
    const { data: claimed } = await q.select("id");
    if (!claimed?.length) continue;
    if (await sendPost(db, p)) sent++;
  }
  return sent;
}
