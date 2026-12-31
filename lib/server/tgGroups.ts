import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { upcoming, whenText, type EventItem } from "@/lib/content/events";
import { eventBotLink, eventShareUrl } from "@/lib/eventLinks";
import { SITE_URL } from "@/lib/site";
import { escapeHtml, isInChat, type Keyboard, type TgCallback, type TgChat, type TgChatMemberUpdated, type TgMessage, type TgUpdate, type TgUserLite } from "@/lib/telegram/bot";
import {
  captchaMessage, CAPTCHA_MIN, GROUP_HELP, hasLink, helloText, judgeMessage, linkReviewCard, msgHash, linkReviewDone, LINK_DECISION, meText, mention, ownCommand, parseDuration, periodStart, ratingMessage,
  settingsMessage, settingsOf, toggleSetting, TOGGLES, welcomeText, type GroupSettings, type LinkDecision, type MemberSnap, type Review, type Period, type Person, type RatingKind, type RatingRow, type ToggleKey,
  askPrompt,
  askReplyKind,
} from "@/lib/telegram/groups";
import { postLink } from "@/lib/telegram/giveaways";
import { applyWelcome, checkWelcome, welcomeEditor, welcomePreview } from "@/lib/telegram/groupTools";
import { groupReply } from "./ai";
import { uniReqsIn } from "./uniRequirements";
import { mentionedCountries } from "@/lib/knowledge";
import { calledByName, chatMode, CHAT_LIMITS, continuesTalk, isYuniMessage, noteWithoutName, parseTurns, pushTurn, stripAddress, turnsBlock } from "@/lib/telegram/groupChat";
import { saveDraft } from "./botDrafts";
import { getContent } from "./contentStore";
import { takeQuota } from "./rateLimit";
import { supabaseAdmin } from "./supabase";
import { send, sendLong, tg } from "./tgBot";
import { munsGroupMessage } from "./tgMuns";

// Бот в группах и каналах: учёт актива и рейтинг (с защитой от спама), приветствие и капча новичков, модерация
// (/warn, /unwarn, /mute, /unmute, /ban), личные ссылки-приглашения и учёт приглашённых, ответы Юни (/ask), лента ивентов.
// Нужны права администратора: удалять сообщения, ограничивать участников, приглашать по ссылкам; и обновления
// chat_member в вебхуке (setupBot).

type Db = SupabaseClient;
export const BOT = process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME ?? "";
const TZ = 5 * 3600_000;
const today = (now = Date.now()) => new Date(now + TZ).toISOString().slice(0, 10);

export interface GroupRow {
  chat_id: number; type: string; title: string | null; username: string | null; bot_status: string | null;
  can_delete: boolean; can_restrict: boolean; can_invite: boolean; settings: Partial<GroupSettings> | null;
}
const isGroupChat = (c: TgChat | undefined) => c?.type === "group" || c?.type === "supergroup";

export async function groupOf(db: Db, chatId: number): Promise<GroupRow | null> {
  const { data } = await db.from("tg_groups").select("chat_id,type,title,username,bot_status,can_delete,can_restrict,can_invite,settings").eq("chat_id", chatId).maybeSingle();
  return (data as GroupRow) ?? null;
}

/** Запись о чате: создаём при первом сообщении (права узнаём у Telegram), обновляем название. */
async function ensureGroup(db: Db, chat: TgChat): Promise<GroupRow> {
  const cur = await groupOf(db, chat.id);
  if (cur && cur.title === (chat.title ?? null)) return cur;
  let rights = { bot_status: cur?.bot_status ?? null, can_delete: cur?.can_delete ?? false, can_restrict: cur?.can_restrict ?? false, can_invite: cur?.can_invite ?? false };
  if (!cur) {
    const me = await botId();
    const m = me ? await tg<{ status: string; can_delete_messages?: boolean; can_restrict_members?: boolean; can_invite_users?: boolean }>("getChatMember", { chat_id: chat.id, user_id: me }) : null;
    if (m?.ok && m.result) rights = { bot_status: m.result.status, can_delete: Boolean(m.result.can_delete_messages), can_restrict: Boolean(m.result.can_restrict_members), can_invite: Boolean(m.result.can_invite_users) };
  }
  const row = { chat_id: chat.id, type: chat.type, title: chat.title ?? null, username: chat.username ?? null, ...rights, updated_at: new Date().toISOString() };
  await db.from("tg_groups").upsert(row, { onConflict: "chat_id" });
  return { ...row, settings: cur?.settings ?? {} };
}

let me: number | null = null;
async function botId(): Promise<number | null> {
  if (me) return me;
  const r = await tg<{ id: number }>("getMe", {});
  me = r.result?.id ?? null;
  return me;
}

// Админы чата: один запрос на 10 минут (getChatAdministrators), чтобы не спрашивать на каждое сообщение.
const adminCache = new Map<number, { at: number; ids: Set<number>; humans: number[] }>();
export async function chatAdmins(chatId: number): Promise<Set<number>> {
  return (await adminsOf(chatId)).ids;
}
/** Админы-люди (без ботов, в том числе без нашего) — кому слать карточки проверки. */
export async function chatAdminHumans(chatId: number): Promise<number[]> {
  return (await adminsOf(chatId)).humans;
}
async function adminsOf(chatId: number): Promise<{ ids: Set<number>; humans: number[] }> {
  const c = adminCache.get(chatId);
  if (c && Date.now() - c.at < 10 * 60_000) return c;
  const r = await tg<{ user: TgUserLite & { is_bot?: boolean }; status: string }[]>("getChatAdministrators", { chat_id: chatId });
  const list = r.result ?? [];
  const v = { at: Date.now(), ids: new Set(list.map((a) => a.user.id)), humans: list.filter((a) => !a.user.is_bot).map((a) => a.user.id) };
  adminCache.set(chatId, v);
  return v;
}
async function isStaffAdmin(db: Db, tgId: number): Promise<boolean> {
  const { data } = await db.from("bot_staff").select("role").eq("telegram_id", tgId).maybeSingle();
  return data?.role === "admin";
}
/** Может настраивать чат и проводить розыгрыши: админ чата или администратор бота. */
export async function canManage(db: Db, chatId: number, userId: number): Promise<boolean> {
  return (await chatAdmins(chatId)).has(userId) || (await isStaffAdmin(db, userId));
}

const MUTE = {
  can_send_messages: false, can_send_audios: false, can_send_documents: false, can_send_photos: false, can_send_videos: false, can_send_video_notes: false,
  can_send_voice_notes: false, can_send_polls: false, can_send_other_messages: false, can_add_web_page_previews: false,
};
/** Права по умолчанию в чате — их возвращаем после мута и капчи. */
async function defaultPerms(chatId: number): Promise<Record<string, boolean>> {
  const r = await tg<{ permissions?: Record<string, boolean> }>("getChat", { chat_id: chatId });
  return r.result?.permissions ?? Object.fromEntries(Object.keys(MUTE).map((k) => [k, true]));
}
const reply = (chatId: number, to: number, text: string, keyboard?: Keyboard) =>
  tg("sendMessage", { chat_id: chatId, text, parse_mode: "HTML", link_preview_options: { is_disabled: true }, reply_parameters: { message_id: to, allow_sending_without_reply: true }, ...(keyboard ? { reply_markup: keyboard } : {}) });
const personOf = (u: TgUserLite): Person => ({ user_id: u.id, first_name: u.first_name ?? null, username: u.username ?? null });

// ── Личные ссылки-приглашения ──

/** Личная ссылка человека в чат (создаёт бот; по ней засчитываются приглашённые). null — у бота нет права приглашать. */
export async function personalInviteLink(db: Db, chatId: number, userId: number): Promise<string | null> {
  const { data } = await db.from("tg_invite_links").select("link").eq("chat_id", chatId).eq("user_id", userId).is("giveaway_id", null).limit(1).maybeSingle();
  if (data?.link) return data.link as string;
  const r = await tg<{ invite_link: string }>("createChatInviteLink", { chat_id: chatId, name: `uh:${userId}`.slice(0, 32) });
  if (!r.ok || !r.result?.invite_link) return null;
  await db.from("tg_invite_links").insert({ link: r.result.invite_link, chat_id: chatId, user_id: userId });
  return r.result.invite_link;
}
/**
 * Ссылка «вступить» для того, кто не в чате: у публичного — t.me/<имя>, у закрытого — общая ссылка бота
 * (создаётся один раз, имя «uh:join» — приглашённые по ней никому не засчитываются). null — у бота нет права.
 */
export async function joinUrl(db: Db, chatId: number): Promise<string | null> {
  const { data } = await db.from("tg_groups").select("username,join_link").eq("chat_id", chatId).maybeSingle();
  if (data?.username) return `https://t.me/${data.username}`;
  if (data?.join_link) return data.join_link as string;
  const r = await tg<{ invite_link: string }>("createChatInviteLink", { chat_id: chatId, name: "uh:join" });
  if (!r.ok || !r.result?.invite_link) return null;
  await db.from("tg_groups").update({ join_link: r.result.invite_link }).eq("chat_id", chatId);
  return r.result.invite_link;
}
export async function invitedCount(db: Db, chatId: number, userId: number, from?: string | null, to?: string | null): Promise<number> {
  let q = db.from("tg_referrals").select("invited", { count: "exact", head: true }).eq("chat_id", chatId).eq("inviter", userId).is("left_at", null);
  if (from) q = q.gte("joined_at", from);
  if (to) q = q.lte("joined_at", to);
  return (await q).count ?? 0;
}
/** Отправить человеку его ссылку в личку. false — он ещё не писал боту. */
export async function sendInviteDm(db: Db, chatId: number, user: TgUserLite, title: string): Promise<"ok" | "no_dm" | "no_right"> {
  const link = await personalInviteLink(db, chatId, user.id);
  if (!link) return "no_right";
  const n = await invitedCount(db, chatId, user.id);
  const r = await send(user.id, [`<b>Твоя ссылка-приглашение в «${escapeHtml(title)}»</b>`, link, "", `Приглашено и осталось в чате: ${n}. Засчитываются те, кто вступил по этой ссылке; кто вышел — не считается.`].join("\n"));
  return r.ok ? "ok" : "no_dm";
}

// ── Рейтинги ──

async function people(db: Db, chatId: number, ids: number[]): Promise<Map<number, Person>> {
  if (!ids.length) return new Map();
  const { data } = await db.from("tg_group_members").select("user_id,first_name,username").eq("chat_id", chatId).in("user_id", ids);
  return new Map(((data ?? []) as Person[]).map((p) => [p.user_id, p]));
}
export async function ratingRows(db: Db, chatId: number, period: Period, kind: RatingKind, limit = 50): Promise<RatingRow[]> {
  const ps = periodStart(period);
  if (kind === "a") {
    const { data } = await db.rpc("tg_activity_rating", { p_chat: chatId, p_from: ps.day, p_to: null, p_limit: limit });
    return ((data ?? []) as { user_id: number; points: number }[]).map((r) => ({ user_id: Number(r.user_id), value: r.points }));
  }
  const { data } = await db.rpc("tg_referral_rating", { p_chat: chatId, p_from: ps.at, p_to: null, p_limit: limit });
  return ((data ?? []) as { user_id: number; invited: number }[]).map((r) => ({ user_id: Number(r.user_id), value: r.invited }));
}
export async function ratingFor(db: Db, chatId: number, title: string, period: Period, kind: RatingKind, viewer: number | null) {
  const rows = await ratingRows(db, chatId, period, kind);
  return ratingMessage({ title, chatId, period, kind, rows, people: await people(db, chatId, rows.slice(0, 10).map((r) => r.user_id)), viewer });
}

// ── Вход ──

/** true — обновление про группы и каналы обработано здесь. */
export async function handleGroupUpdate(u: TgUpdate): Promise<boolean> {
  const db = supabaseAdmin();
  if (!db) return false;
  if (u.my_chat_member) return botMembership(db, u.my_chat_member).then(() => true);
  if (u.chat_member) return memberChange(db, u.chat_member).then(() => true);
  const cq = u.callback_query;
  if (cq?.data && /^(gr|gs|gc):/.test(cq.data)) return groupCallback(db, cq).then(() => true);
  const lr = cq?.data?.match(/^lr:(ok|del|warn|ban):(\d{1,18})$/);
  if (cq && lr) return linkDecision(db, cq, lr[1] as LinkDecision, Number(lr[2])).then(() => true);
  const m = u.message;
  if (m && isGroupChat(m.chat)) return groupMessage(db, m).then(() => true);
  return false;
}

/** Бота добавили, убрали или поменяли права. */
async function botMembership(db: Db, cm: TgChatMemberUpdated) {
  const nm = cm.new_chat_member;
  const was = isInChat(cm.old_chat_member);
  const now = isInChat(nm);
  const row = {
    chat_id: cm.chat.id, type: cm.chat.type, title: cm.chat.title ?? null, username: cm.chat.username ?? null, bot_status: nm.status,
    can_delete: Boolean(nm.can_delete_messages), can_restrict: Boolean(nm.can_restrict_members), can_invite: Boolean(nm.can_invite_users), updated_at: new Date().toISOString(),
  };
  await db.from("tg_groups").upsert({ ...row, ...(!was && now ? { added_by: cm.from.id } : {}) }, { onConflict: "chat_id" });
  adminCache.delete(cm.chat.id);
  const rights = { admin: nm.status === "administrator", canDelete: row.can_delete, canRestrict: row.can_restrict, canInvite: row.can_invite };
  if (!was && now) {
    // В канале писать от имени бота некуда — пишем тому, кто добавил.
    if (cm.chat.type === "channel") await send(cm.from.id, `Бот добавлен в канал «${escapeHtml(cm.chat.title ?? "")}». В канале работают розыгрыши (по приглашённым или среди участников) и личные ссылки-приглашения. Новый розыгрыш — /giveaway.`);
    else await send(cm.chat.id, helloText(BOT, rights));
  } else if (was && now && rights.admin && cm.old_chat_member.status !== "administrator" && cm.chat.type !== "channel") {
    await send(cm.chat.id, "Спасибо, теперь я администратор. Настройки — /settings.");
  }
}

/** Вступление и выход: приглашённые по личным ссылкам, капча, приветствие. */
async function memberChange(db: Db, cm: TgChatMemberUpdated) {
  const user = cm.new_chat_member.user;
  if (user.is_bot) return;
  const joined = !isInChat(cm.old_chat_member) && isInChat(cm.new_chat_member);
  const left = isInChat(cm.old_chat_member) && !isInChat(cm.new_chat_member);
  const g = await ensureGroup(db, cm.chat);
  if (joined) await onJoin(db, g, user, cm.invite_link ?? null);
  else if (left) await onLeave(db, cm.chat.id, user.id);
}

async function onJoin(db: Db, g: GroupRow, user: TgUserLite, link: { invite_link: string; name?: string } | null) {
  const now = new Date().toISOString();
  // Вступление приходит дважды (сообщение о новом участнике и chat_member), часто одновременно на разные инстансы:
  // «новый ли вход» решает база атомарно (миграция 0038), второй раз не приветствуем.
  const { data: fresh, error } = await db.rpc("tg_member_join", { p_chat: g.chat_id, p_user: user.id, p_username: user.username ?? null, p_first: user.first_name ?? null });
  if (error) return;
  // Пришёл по личной ссылке: засчитываем пригласившему (один раз на человека, сам себя — нет).
  if (link) {
    const { data: l } = await db.from("tg_invite_links").select("user_id").eq("link", link.invite_link).maybeSingle();
    const inviter = (l?.user_id as number | undefined) ?? (link.name?.match(/^uh:(\d+)$/)?.[1] ? Number(link.name.slice(3)) : undefined);
    if (inviter && inviter !== user.id) {
      await db.from("tg_referrals").upsert({ chat_id: g.chat_id, invited: user.id, inviter, link: link.invite_link, joined_at: now, left_at: null }, { onConflict: "chat_id,invited", ignoreDuplicates: true });
      await db.from("tg_referrals").update({ left_at: null }).eq("chat_id", g.chat_id).eq("invited", user.id).eq("inviter", inviter);
      await db.from("tg_group_members").update({ invited_by: inviter }).eq("chat_id", g.chat_id).eq("user_id", user.id);
      const n = await invitedCount(db, g.chat_id, inviter);
      await send(inviter, `По твоей ссылке в «${escapeHtml(g.title ?? "")}» вступил(а) ${mention(personOf(user))}. Приглашено и в чате: ${n}.`);
    }
  }
  if (!fresh || g.type === "channel") return;
  const s = settingsOf(g.settings);
  const admins = await chatAdmins(g.chat_id);
  if (s.captcha && g.can_restrict && !admins.has(user.id)) {
    await tg("restrictChatMember", { chat_id: g.chat_id, user_id: user.id, permissions: MUTE, use_independent_chat_permissions: true });
    const c = captchaMessage(personOf(user));
    const r = await tg<{ message_id: number }>("sendMessage", { chat_id: g.chat_id, text: c.text, parse_mode: "HTML", reply_markup: c.keyboard });
    await db.from("tg_group_members").update({ captcha_until: new Date(Date.now() + CAPTCHA_MIN * 60_000).toISOString(), captcha_msg: r.result?.message_id ?? null }).eq("chat_id", g.chat_id).eq("user_id", user.id);
    return;
  }
  const w = welcomeText(s, personOf(user), g.title ?? "");
  if (w) await send(g.chat_id, w);
}

async function onLeave(db: Db, chatId: number, userId: number) {
  const now = new Date().toISOString();
  await db.from("tg_group_members").update({ left_at: now, updated_at: now }).eq("chat_id", chatId).eq("user_id", userId);
  await db.from("tg_referrals").update({ left_at: now }).eq("chat_id", chatId).eq("invited", userId).is("left_at", null);
}

/** Кто не прошёл капчу за 5 минут — удаляем из чата (с возможностью вернуться) и убираем сообщение капчи. */
export async function kickExpiredCaptchas(db: Db, scope: number[] | null = null): Promise<number> {
  let q = db.from("tg_group_members").select("chat_id,user_id,captcha_msg").lt("captcha_until", new Date().toISOString());
  if (scope) q = q.in("chat_id", scope);
  const { data } = await q.limit(50);
  for (const r of data ?? []) {
    await tg("banChatMember", { chat_id: r.chat_id, user_id: r.user_id, until_date: Math.floor(Date.now() / 1000) + 60 });
    await tg("unbanChatMember", { chat_id: r.chat_id, user_id: r.user_id, only_if_banned: true });
    if (r.captcha_msg) await tg("deleteMessage", { chat_id: r.chat_id, message_id: r.captcha_msg });
    await db.from("tg_group_members").update({ captcha_until: null, captcha_msg: null, left_at: new Date().toISOString() }).eq("chat_id", r.chat_id).eq("user_id", r.user_id);
  }
  return data?.length ?? 0;
}

// ── Сообщения в группе ──

async function groupMessage(db: Db, m: TgMessage) {
  const g = await ensureGroup(db, m.chat);
  if (m.new_chat_members?.length) {
    for (const u of m.new_chat_members) if (!u.is_bot) await onJoin(db, g, u, null);
    return;
  }
  if (m.left_chat_member) return onLeave(db, m.chat.id, m.left_chat_member.id);
  const from = m.from;
  if (!from || from.is_bot || m.sender_chat) return;
  const s = settingsOf(g.settings);
  const cmd = ownCommand(m.text, BOT);
  if (cmd) return groupCommand(db, g, s, m, from, cmd.cmd, cmd.arg);
  const text = m.text ?? m.caption ?? "";
  // К Юни обращаются: ответ на приглашение «/ask», ответ на любое сообщение Юни из недавнего разговора,
  // «Юни, …» в начале, упоминание бота. Остальные сообщения Юни не читает (и не тратит на них ИИ).
  if (s.ai && text) {
    const kind = askReplyKind(m, BOT);
    const repliedToBot = Boolean(m.reply_to_message?.from?.is_bot && m.reply_to_message.from.username?.toLowerCase() === BOT.toLowerCase());
    const turns = repliedToBot || kind ? parseTurns((await db.from("tg_groups").select("ai_turns").eq("chat_id", g.chat_id).maybeSingle()).data?.ai_turns, Date.now()) : null;
    const replied = turns ? isYuniMessage(turns, m.reply_to_message?.message_id) : null;
    if (kind === "prompt") await ask(db, g, s, m, from, stripAddress(text, BOT));
    else if (replied || kind === "followup") {
      if (continuesTalk(text)) await ask(db, g, s, m, from, stripAddress(text, BOT), replied?.a ?? m.reply_to_message?.text);
    } else if (calledByName(text) || (BOT && new RegExp(`@${BOT}\\b`, "i").test(text))) await ask(db, g, s, m, from, stripAddress(text, BOT));
  }
  await countActivity(db, g, s, m, from, text);
}

const REASON: Record<string, string> = { flood: "слишком много сообщений подряд" };

async function countActivity(db: Db, g: GroupRow, s: GroupSettings, m: TgMessage, from: TgUserLite, text: string) {
  const now = Date.now();
  const day = today(now);
  const mediaOnly = !text && Boolean(m.sticker || m.animation || m.photo || m.video || m.voice || m.video_note || m.document || m.audio);
  const album = m.media_group_id ?? null;
  const h = msgHash({ text, mediaOnly, album });
  // Сообщение учитываем атомарно в базе: параллельные сообщения (флуд) видят друг друга.
  const [hit, admins] = await Promise.all([
    db.rpc("tg_member_hit", { p_chat: g.chat_id, p_user: from.id, p_t: now, p_h: h, p_username: from.username ?? null, p_first: from.first_name ?? null }),
    chatAdmins(g.chat_id),
  ]);
  const row = (hit.data ?? {}) as { recent?: MemberSnap["recent"]; points?: number; messages?: number; last_point_at?: string | null; warnings?: number; joined_at?: string | null };
  const snap: MemberSnap = {
    messages: row.messages ?? 0, lastPointAt: row.last_point_at ? Date.parse(row.last_point_at) : null, recent: row.recent ?? [],
    warnings: row.warnings ?? 0, joinedAt: row.joined_at ? Date.parse(row.joined_at) : null,
  };
  const forwarded = Boolean(m.forward_origin || m.forward_from || m.forward_from_chat);
  const replyToOther = Boolean(m.reply_to_message?.from && m.reply_to_message.from.id !== from.id && !m.reply_to_message.from.is_bot);
  const v = judgeMessage(snap, { text, hasLink: hasLink(text, m.entities ?? m.caption_entities), mediaOnly, forwarded, replyToOther, album }, s, now, admins.has(from.id));
  let muteUntil: string | null = null;
  if (v.action !== "none" && g.can_delete) await tg("deleteMessage", { chat_id: g.chat_id, message_id: m.message_id });
  if (v.action === "mute" && g.can_restrict) {
    // Один мут на серию: следующие сообщения той же серии уже не мутим повторно.
    const until = Math.floor(now / 1000) + v.muteMinutes * 60;
    const r = await tg("restrictChatMember", { chat_id: g.chat_id, user_id: from.id, permissions: MUTE, use_independent_chat_permissions: true, until_date: until });
    if (r.ok) muteUntil = new Date(until * 1000).toISOString();
  }
  // Предупреждения бот сам не меняет (p_warnings: null — оставить как есть): их дают только админы.
  await db.rpc("tg_member_score", { p_chat: g.chat_id, p_user: from.id, p_points: v.points, p_warnings: null, p_muted_until: muteUntil });
  await db.rpc("tg_activity_add", { p_chat: g.chat_id, p_user: from.id, p_day: day, p_points: v.points });
  // Сообщаем, только если бот действительно что-то сделал (иначе без шума); о муте — один раз за минуту.
  if (v.spam && muteUntil) {
    const key = `${g.chat_id}:${from.id}:mute`;
    if (!noticed.has(key) || now - noticed.get(key)! > 60_000) {
      noticed.set(key, now);
      await send(g.chat_id, `${mention(personOf(from))} помолчит ${v.muteMinutes} мин.: ${REASON[v.spam]}. Пиши одним сообщением.`);
    }
  }
  if (v.review) await linkReview(db, g, m, from, text || m.caption || "", snap, v.review);
}
const noticed = new Map<string, number>();

// ── Ссылка новичка: на проверку админам чата ──

/** Ссылка новичка или повтор длинного текста: в чате ничего не делаем, админам — карточка с решением (одна открытая на участника). */
async function linkReview(db: Db, g: GroupRow, m: TgMessage, from: TgUserLite, text: string, snap: MemberSnap, reason: Review) {
  const { data, error } = await db.rpc("tg_link_review_add", { p_chat: g.chat_id, p_user: from.id, p_msg: m.message_id, p_first: from.first_name ?? null, p_username: from.username ?? null, p_text: text, p_reason: reason });
  const r = (data ?? {}) as { trusted?: boolean; id?: number; created?: boolean };
  if (error || r.trusted || !r.created || !r.id) return;
  const card = linkReviewCard({
    id: r.id, reason, chatTitle: g.title ?? "чат", person: personOf(from), text,
    joinedMinAgo: snap.joinedAt ? Math.round((Date.now() - snap.joinedAt) / 60_000) : null, messages: snap.messages + 1,
    link: postLink(g.chat_id, g.username, m.message_id),
  });
  const cards: { chat_id: number; message_id: number }[] = [];
  for (const admin of await chatAdminHumans(g.chat_id)) {
    const res = await tg<{ message_id: number }>("sendMessage", { chat_id: admin, text: card.text, parse_mode: "HTML", link_preview_options: { is_disabled: true }, reply_markup: card.keyboard });
    if (res.ok && res.result) cards.push({ chat_id: admin, message_id: res.result.message_id });
  }
  await db.from("tg_link_reviews").update({ cards, card_text: card.text }).eq("id", r.id);
}

/** Решение админа по карточке: lr:<ok|del|warn|ban>:<id>. Первое решение — итоговое, у всех админов карточка обновляется. */
async function linkDecision(db: Db, cq: TgCallback, d: LinkDecision, id: number) {
  const answer = (text?: string, alert = false) => tg("answerCallbackQuery", { callback_query_id: cq.id, ...(text ? { text, show_alert: alert } : {}) });
  const { data: rv } = await db.from("tg_link_reviews").select("id,chat_id,user_id,first_name,username,message_ids,cards,card_text,status,reason").eq("id", id).maybeSingle();
  if (!rv) return answer("Проверка не найдена", true);
  const chatId = Number(rv.chat_id);
  if (!(await canManage(db, chatId, cq.from.id))) return answer("Решать могут админы этого чата", true);
  if (rv.status !== "pending") return answer("Уже решено", true);
  const g = await groupOf(db, chatId);
  if (!g) return answer("Чат не найден", true);
  if (d !== "ok" && !g.can_delete) return answer("Боту не хватает права «Удалять сообщения» в чате", true);
  if (d === "ban" && !g.can_restrict) return answer("Боту не хватает права «Блокировать пользователей» в чате", true);
  const { data: claimed } = await db.from("tg_link_reviews").update({ status: d, decided_by: cq.from.id, decided_at: new Date().toISOString() }).eq("id", id).eq("status", "pending").select("id");
  if (!claimed?.length) return answer("Уже решено", true);
  const target: Person = { user_id: Number(rv.user_id), first_name: rv.first_name as string | null, username: rv.username as string | null };
  const msgs = ((rv.message_ids ?? []) as (number | string)[]).map(Number);
  if (d !== "ok") for (const mid of msgs) await tg("deleteMessage", { chat_id: chatId, message_id: mid });
  if (d === "ban") await tg("banChatMember", { chat_id: chatId, user_id: target.user_id });
  if (d === "warn") {
    const { data: row } = await db.from("tg_group_members").select("warnings").eq("chat_id", chatId).eq("user_id", target.user_id).maybeSingle();
    const w = (row?.warnings ?? 0) + 1;
    if (w >= 3 && g.can_restrict) {
      await tg("restrictChatMember", { chat_id: chatId, user_id: target.user_id, permissions: MUTE, use_independent_chat_permissions: true, until_date: Math.floor(Date.now() / 1000) + 3600 });
      await db.from("tg_group_members").update({ warnings: 0 }).eq("chat_id", chatId).eq("user_id", target.user_id);
      await send(chatId, `${mention(target)} получил(а) третье предупреждение и помолчит час.`);
    } else {
      await db.from("tg_group_members").update({ warnings: w }).eq("chat_id", chatId).eq("user_id", target.user_id);
      await send(chatId, `${mention(target)}, предупреждение ${w} из 3: ${rv.reason === "repeat" ? "одно и то же сообщение несколько раз" : "ссылки — после знакомства с чатом"}.`);
    }
  }
  await answer(`Готово: ${LINK_DECISION[d]}`);
  const done = `${rv.card_text ?? ""}\n\n${linkReviewDone(d, { user_id: cq.from.id, first_name: cq.from.first_name ?? null, username: cq.from.username ?? null }, msgs.length - 1)}`;
  for (const c of (rv.cards ?? []) as { chat_id: number; message_id: number }[]) {
    await tg("editMessageText", { chat_id: c.chat_id, message_id: c.message_id, text: done, parse_mode: "HTML", link_preview_options: { is_disabled: true } });
  }
}

// Пауза между ответами одному человеку (в памяти инстанса; дневные лимиты — takeQuota).
const lastAsk = new Map<string, number>();

async function ask(db: Db, g: GroupRow, s: GroupSettings, m: TgMessage, from: TgUserLite, q: string, prevAnswer?: string) {
  // «/ask» без вопроса (например, из меню команд — Telegram отправляет её сразу): открываем поле ответа с подсказкой.
  if (q.length < 2) {
    const p = askPrompt(from.first_name);
    return void (await tg("sendMessage", { chat_id: g.chat_id, text: p.text, parse_mode: "HTML", reply_parameters: { message_id: m.message_id, allow_sending_without_reply: true }, reply_markup: p.reply_markup }));
  }
  // О поступлении (или названы страна/вуз) — полный ответ с базой знаний; иначе — короткий разговор.
  const mode = chatMode(q, mentionedCountries(q).length > 0 || uniReqsIn(q, 1).length > 0);
  if (mode === "chat" && !s.chat) {
    return void (await reply(g.chat_id, m.message_id, "В этом чате я отвечаю только на вопросы о поступлении — например: /ask какой IELTS нужен для GKS?"));
  }
  const key = `${g.chat_id}:${from.id}`;
  const now = Date.now();
  if (now - (lastAsk.get(key) ?? 0) < CHAT_LIMITS.cooldownMs) return;
  if (!takeQuota(`tg-group:${g.chat_id}:ask`, CHAT_LIMITS.perChat).ok || !takeQuota(`tg-group:${key}:ask`, CHAT_LIMITS.perUser).ok) {
    return void (await reply(g.chat_id, m.message_id, `На сегодня я в этом чате наговорился. Задай вопрос в личке${BOT ? ` — @${BOT}` : ""}.`));
  }
  lastAsk.set(key, now);
  await tg("sendChatAction", { chat_id: g.chat_id, action: "typing" });
  const [{ data: member }, { data: grp }] = await Promise.all([
    db.from("tg_group_members").select("ai_note").eq("chat_id", g.chat_id).eq("user_id", from.id).maybeSingle(),
    db.from("tg_groups").select("ai_turns").eq("chat_id", g.chat_id).maybeSingle(),
  ]);
  const turns = parseTurns(grp?.ai_turns, now);
  const name = (from.first_name?.trim() || (from.username ? `@${from.username}` : "участник")).slice(0, 40);
  const r = await groupReply({ question: q, mode, name, note: (member?.ai_note as string | null) ?? null, turns: turnsBlock(turns, now), prevAnswer });
  const kb: Keyboard | undefined = BOT && mode === "admissions" ? { inline_keyboard: [[{ text: "Личный план поступления", url: `https://t.me/${BOT}?start=group` }]] } : undefined;
  if (!r) return void (await reply(g.chat_id, m.message_id, `Юни сейчас занят. Спроси в личке${BOT ? ` — @${BOT}` : ""}.`));
  // Длинный ответ — 2–3 сообщения подряд (лимит Telegram 4096 знаков); первое — ответом на вопрос, кнопка — у последнего.
  const mids = await sendLong(g.chat_id, r.text, { replyTo: m.message_id, keyboard: kb, maxParts: 3 });
  // Память: реплика разговора (ответ на любое сообщение Юни продолжит его) и заметка об участнике, если Юни её обновила.
  await Promise.all([
    db.from("tg_groups").update({ ai_turns: pushTurn(turns, { u: from.id, n: name, q, a: r.text, mids, t: now }, now) }).eq("chat_id", g.chat_id),
    r.note ? db.from("tg_group_members").update({ ai_note: noteWithoutName(r.note, name), ai_note_at: new Date(now).toISOString() }).eq("chat_id", g.chat_id).eq("user_id", from.id) : Promise.resolve(),
  ]);
}

async function groupCommand(db: Db, g: GroupRow, s: GroupSettings, m: TgMessage, from: TgUserLite, cmd: string, arg: string) {
  const chatId = g.chat_id;
  const title = g.title ?? "чат";
  switch (cmd) {
    case "top": case "rating": case "reyting": {
      const period: Period = /month|месяц|oy/i.test(arg) ? "month" : /all|всё|все|hammasi/i.test(arg) ? "all" : "week";
      const r = await ratingFor(db, chatId, title, period, /invite|приглаш|taklif/i.test(arg) ? "r" : "a", from.id);
      return void (await reply(chatId, m.message_id, r.text, r.keyboard));
    }
    case "me": {
      const [{ data: row }, week, invited] = await Promise.all([
        db.from("tg_group_members").select("points,messages,warnings,ai_note").eq("chat_id", chatId).eq("user_id", from.id).maybeSingle(),
        ratingRows(db, chatId, "week", "a", 1000),
        invitedCount(db, chatId, from.id),
      ]);
      const i = week.findIndex((r) => r.user_id === from.id);
      return void (await reply(chatId, m.message_id, meText(personOf(from), { pointsWeek: i >= 0 ? week[i].value : 0, placeWeek: i >= 0 ? i + 1 : null, pointsAll: row?.points ?? 0, messages: row?.messages ?? 0, invited, warnings: row?.warnings ?? 0, note: (row?.ai_note as string | null) ?? null })));
    }
    case "invite": case "ref": {
      const r = await sendInviteDm(db, chatId, from, title);
      if (r === "ok") return void (await reply(chatId, m.message_id, "Ссылка-приглашение отправлена тебе в личку."));
      if (r === "no_right") return void (await reply(chatId, m.message_id, "Боту нужно право администратора «Пригласительные ссылки», чтобы делать личные ссылки."));
      return void (await reply(chatId, m.message_id, "Сначала напиши боту в личку — потом пришлю ссылку туда.", BOT ? { inline_keyboard: [[{ text: "Получить ссылку", url: `https://t.me/${BOT}?start=inv_${chatId}` }]] } : undefined));
    }
    case "ask": case "savol":
      if (!s.ai) return;
      return ask(db, g, s, m, from, arg);
    case "forget": case "unut": {
      await db.from("tg_group_members").update({ ai_note: null, ai_note_at: null }).eq("chat_id", chatId).eq("user_id", from.id);
      return void (await reply(chatId, m.message_id, "Готово: Юни забыл всё, что ты ей о себе рассказывал(а) в этом чате."));
    }
    case "events": {
      const list = upcoming(((await getContent("events")) as EventItem[]).filter((e) => !e.organizer.startsWith("[Пример]"))).slice(0, 5);
      if (!list.length) return void (await reply(chatId, m.message_id, "Ближайших ивентов пока нет."));
      const text = ["<b>Ближайшие ивенты UniHelper</b>", "", ...list.map((e, i) => `${i + 1}. <a href="${eventShareUrl(SITE_URL, e.id)}">${escapeHtml(e.title)}</a> — ${escapeHtml(whenText(e))}`)].join("\n");
      return void (await reply(chatId, m.message_id, text, BOT ? { inline_keyboard: [[{ text: "Все ивенты и запись", url: `https://t.me/${BOT}?start=events` }]] } : undefined));
    }
    case "muns": case "mun": {
      const r = await munsGroupMessage();
      return void (await reply(chatId, m.message_id, r.text, r.keyboard));
    }
    case "help": case "start":
      return void (await reply(chatId, m.message_id, GROUP_HELP));
  }
  // Дальше — только админам чата и администраторам бота.
  const ADMIN_CMDS = ["settings", "setwelcome", "giveaway", "warn", "unwarn", "mute", "unmute", "ban", "unban"];
  if (!ADMIN_CMDS.includes(cmd)) return;
  if (!(await canManage(db, chatId, from.id))) return void (await reply(chatId, m.message_id, "Это команда для админов чата."));
  if (cmd === "settings") {
    const sm = settingsMessage(title, chatId, s, { admin: g.bot_status === "administrator", canDelete: g.can_delete, canRestrict: g.can_restrict, canInvite: g.can_invite });
    const r = await send(from.id, sm.text, sm.keyboard);
    return void (await reply(chatId, m.message_id, r.ok ? "Настройки отправил тебе в личку." : "Напиши боту в личку /start, потом снова /settings — настройки придут туда.", !r.ok && BOT ? { inline_keyboard: [[{ text: "Открыть бота", url: `https://t.me/${BOT}?start=settings` }]] } : undefined));
  }
  if (cmd === "setwelcome") {
    // /setwelcome текст — своё приветствие; off — выключить; default — стандартное; без текста — экран в личке.
    const a = arg.trim();
    if (!a) {
      const v = welcomeEditor(chatId, title, s);
      const r = await send(from.id, v.text, v.keyboard);
      return void (await reply(chatId, m.message_id, r.ok ? "Приветствие можно поменять в личке — я написал тебе." : "Напиши боту в личку /start, потом снова /setwelcome."));
    }
    const act = /^(off|выкл|выключить|o'chirish)$/i.test(a) ? "off" : /^(default|стандарт|стандартное|on|вкл)$/i.test(a) ? "default" : "set";
    const c = act === "set" ? checkWelcome(a) : null;
    if (c && "error" in c) return void (await reply(chatId, m.message_id, c.error));
    const next = applyWelcome(s, act, c && "text" in c ? c.text : undefined);
    await db.from("tg_groups").update({ settings: next, updated_at: new Date().toISOString() }).eq("chat_id", chatId);
    return void (await reply(chatId, m.message_id, act === "off" ? "Приветствие выключено." : act === "default" ? "Вернул стандартное приветствие." : `Приветствие обновлено:\n\n${welcomePreview(a, title)}`));
  }
  if (cmd === "giveaway") {
    await saveDraft(db, from.id, "giveaway", { step: "title", chatId, chatTitle: title });
    const r = await send(from.id, `<b>Новый розыгрыш в «${escapeHtml(title)}».</b>\nНазвание розыгрыша (до 100 символов).`, { inline_keyboard: [[{ text: "Отмена", callback_data: "gw:w:cancel" }]] });
    return void (await reply(chatId, m.message_id, r.ok ? "Создадим розыгрыш в личке — я написал тебе." : "Напиши боту в личку /start, потом снова /giveaway.", !r.ok && BOT ? { inline_keyboard: [[{ text: "Открыть бота", url: `https://t.me/${BOT}?start=giveaway` }]] } : undefined));
  }
  // Модерация: ответом на сообщение нарушителя.
  const target = m.reply_to_message?.from;
  if (!target || target.is_bot) return void (await reply(chatId, m.message_id, `Ответь этой командой на сообщение участника: /${cmd}${cmd === "mute" ? " 30" : cmd === "unwarn" ? " (или /unwarn all — снять все)" : ""}.`));
  if ((await chatAdmins(chatId)).has(target.id)) return void (await reply(chatId, m.message_id, "Админов чата я не трогаю."));
  const who = mention(personOf(target));
  if (cmd === "unwarn") {
    // /unwarn — снять одно предупреждение, /unwarn all — все.
    const { data: row } = await db.from("tg_group_members").select("warnings").eq("chat_id", chatId).eq("user_id", target.id).maybeSingle();
    const was = row?.warnings ?? 0;
    if (!was) return void (await send(chatId, `У ${who} нет предупреждений.`));
    const w = /^(all|все|всё|hammasi|0)$/i.test(arg.trim()) ? 0 : was - 1;
    await db.from("tg_group_members").update({ warnings: w, updated_at: new Date().toISOString() }).eq("chat_id", chatId).eq("user_id", target.id);
    return void (await send(chatId, w ? `С ${who} снято предупреждение, осталось ${w} из 3.` : `С ${who} сняты все предупреждения.`));
  }
  if (!g.can_restrict && cmd !== "warn") return void (await reply(chatId, m.message_id, "Боту нужно право «Блокировать пользователей»."));
  if (cmd === "warn") {
    const { data: row } = await db.from("tg_group_members").select("warnings").eq("chat_id", chatId).eq("user_id", target.id).maybeSingle();
    const w = (row?.warnings ?? 0) + 1;
    if (w >= 3 && g.can_restrict) {
      await tg("restrictChatMember", { chat_id: chatId, user_id: target.id, permissions: MUTE, use_independent_chat_permissions: true, until_date: Math.floor(Date.now() / 1000) + 3600 });
      await db.from("tg_group_members").upsert({ chat_id: chatId, user_id: target.id, warnings: 0, first_name: target.first_name ?? null, username: target.username ?? null }, { onConflict: "chat_id,user_id" });
      return void (await send(chatId, `${who} получил(а) третье предупреждение и помолчит час.`));
    }
    await db.from("tg_group_members").upsert({ chat_id: chatId, user_id: target.id, warnings: w, first_name: target.first_name ?? null, username: target.username ?? null }, { onConflict: "chat_id,user_id" });
    return void (await send(chatId, `${who}, предупреждение ${w} из 3${arg ? `: ${escapeHtml(arg.slice(0, 200))}` : ""}.`));
  }
  if (cmd === "mute") {
    const min = parseDuration(arg, 60);
    await tg("restrictChatMember", { chat_id: chatId, user_id: target.id, permissions: MUTE, use_independent_chat_permissions: true, until_date: Math.floor(Date.now() / 1000) + min * 60 });
    return void (await send(chatId, `${who} помолчит ${min >= 1440 ? `${Math.round(min / 1440)} дн.` : min >= 60 ? `${Math.round(min / 60)} ч.` : `${min} мин.`}`));
  }
  if (cmd === "unmute") {
    await tg("restrictChatMember", { chat_id: chatId, user_id: target.id, permissions: await defaultPerms(chatId), use_independent_chat_permissions: true });
    return void (await send(chatId, `${who} снова может писать.`));
  }
  if (cmd === "ban") {
    await tg("banChatMember", { chat_id: chatId, user_id: target.id });
    await tg("deleteMessage", { chat_id: chatId, message_id: m.reply_to_message!.message_id });
    return void (await send(chatId, `${who} удалён(а) из чата.`));
  }
  if (cmd === "unban") {
    await tg("unbanChatMember", { chat_id: chatId, user_id: target.id, only_if_banned: true });
    return void (await send(chatId, `${who} может вернуться в чат.`));
  }
}

// ── Кнопки ──

async function groupCallback(db: Db, cq: TgCallback) {
  const answer = (text?: string, alert = false) => tg("answerCallbackQuery", { callback_query_id: cq.id, ...(text ? { text, show_alert: alert } : {}) });
  const parts = (cq.data ?? "").split(":");
  const msg = cq.message;
  if (parts[0] === "gr" && parts[1] === "top") {
    const chatId = Number(parts[2]);
    const g = await groupOf(db, chatId);
    if (!g) return answer("Чат не найден");
    const r = await ratingFor(db, chatId, g.title ?? "чат", (["week", "month", "all"].includes(parts[3]) ? parts[3] : "week") as Period, parts[4] === "r" ? "r" : "a", cq.from.id);
    await answer();
    if (msg) await tg("editMessageText", { chat_id: msg.chat.id, message_id: msg.message_id, text: r.text, parse_mode: "HTML", link_preview_options: { is_disabled: true }, reply_markup: r.keyboard });
    return;
  }
  if (parts[0] === "gs") {
    const chatId = Number(parts[1]);
    const key = parts[2] as ToggleKey;
    if (!TOGGLES.some(([k]) => k === key)) return answer();
    if (!(await canManage(db, chatId, cq.from.id))) return answer("Настройки меняют только админы чата", true);
    const g = await groupOf(db, chatId);
    if (!g) return answer("Чат не найден");
    const s = toggleSetting(settingsOf(g.settings), key);
    await db.from("tg_groups").update({ settings: s, updated_at: new Date().toISOString() }).eq("chat_id", chatId);
    await answer("Сохранено");
    const sm = settingsMessage(g.title ?? "чат", chatId, s, { admin: g.bot_status === "administrator", canDelete: g.can_delete, canRestrict: g.can_restrict, canInvite: g.can_invite });
    if (msg) await tg("editMessageText", { chat_id: msg.chat.id, message_id: msg.message_id, text: sm.text, parse_mode: "HTML", reply_markup: sm.keyboard });
    return;
  }
  if (parts[0] === "gc") {
    // Капча: нажать может только сам новичок.
    if (Number(parts[1]) !== cq.from.id) return answer("Эта кнопка — для нового участника", true);
    if (!msg) return answer();
    const chatId = msg.chat.id;
    await tg("restrictChatMember", { chat_id: chatId, user_id: cq.from.id, permissions: await defaultPerms(chatId), use_independent_chat_permissions: true });
    await tg("deleteMessage", { chat_id: chatId, message_id: msg.message_id });
    await db.from("tg_group_members").update({ captcha_until: null, captcha_msg: null }).eq("chat_id", chatId).eq("user_id", cq.from.id);
    await answer("Готово, можно писать");
    const g = await groupOf(db, chatId);
    const w = g ? welcomeText(settingsOf(g.settings), personOf(cq.from), g.title ?? "") : null;
    if (w) await send(chatId, w);
  }
}

// ── Итоги недели и лента ивентов ──

/** По понедельникам: топ-5 недели в чатах с включёнными «Итогами недели». */
export async function postWeeklyTops(): Promise<number> {
  const db = supabaseAdmin();
  if (!db) return 0;
  const { data } = await db.from("tg_groups").select("chat_id,type,title,settings").in("bot_status", ["member", "administrator"]).in("type", ["group", "supergroup"]);
  let sent = 0;
  for (const g of data ?? []) {
    const s = settingsOf(g.settings);
    if (!s.weeklyTop || !s.rating) continue;
    const rows = await ratingRows(db, g.chat_id as number, "week", "a", 5);
    if (!rows.length) continue;
    const ppl = await people(db, g.chat_id as number, rows.map((r) => r.user_id));
    const text = ["<b>Итоги недели: самые активные</b>", "", ...rows.map((r, i) => `${i + 1}. ${mention(ppl.get(r.user_id) ?? { user_id: r.user_id })} — ${r.value} очк.`), "", "Спасибо, что помогаете друг другу! Рейтинг — /top."].join("\n");
    if ((await send(g.chat_id as number, text)).ok) sent++;
  }
  return sent;
}

/** Новый ивент — в чаты с включённой лентой ивентов (по направлениям чата). Кнопки — ссылками: веб-кнопки в группах не работают. */
export async function announceEventToGroups(e: EventItem, matches: (tags: string[], sub: string[] | null) => boolean): Promise<number> {
  const db = supabaseAdmin();
  if (!db) return 0;
  const { data } = await db.from("tg_groups").select("chat_id,type,settings").in("bot_status", ["member", "administrator"]);
  let sent = 0;
  for (const g of data ?? []) {
    const s = settingsOf(g.settings);
    if (!s.events?.length || !matches(e.tags, s.events)) continue;
    const text = [`<b>Новый ивент:</b> ${escapeHtml(e.title)}`, `${escapeHtml(whenText(e))} · ${escapeHtml(e.organizer)}`, "", escapeHtml(e.description.slice(0, 400))].join("\n");
    const kb: Keyboard = { inline_keyboard: [[{ text: "Подробнее и запись", url: BOT ? eventBotLink(BOT, e.id) : eventShareUrl(SITE_URL, e.id) }]] };
    if ((await send(g.chat_id as number, text, kb)).ok) sent++;
  }
  return sent;
}
