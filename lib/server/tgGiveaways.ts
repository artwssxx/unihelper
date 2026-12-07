import "server-only";
import { randomInt } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { escapeHtml, isInChat, parseCommand, type Keyboard, type TgCallback, type TgChatMember, type TgUpdate, type TgUserLite } from "@/lib/telegram/bot";
import {
  announceKeyboard, announceText, applyGwButton, applyGwText, fmtEnds, fromShort, gwBack, gwNext, gwPrompt, MODE_LABEL, PICK_LABEL, pickWinners, postLink,
  resultsText, shortId, topAlert, type Candidate, type Giveaway, type GwDraft, type GwResults,
} from "@/lib/telegram/giveaways";
import { mention, nameOf, type Person } from "@/lib/telegram/groups";
import { activeDraftKind, dropDraft, loadDraft, saveDraft } from "./botDrafts";
import { supabaseAdmin } from "./supabase";
import { send, tg } from "./tgBot";
import { BOT, canManage, invitedCount, personalInviteLink, sendInviteDm } from "./tgGroups";

// Розыгрыши: мастер в личке бота (админы чата и администраторы бота), пост в чате с кнопками «Участвовать»,
// «Моя ссылка-приглашение», «Рейтинг»; итоги — автоматически в дату окончания (ленивая проверка на каждом
// обновлении бота и ежедневный cron) или вручную. Победителей выбирает код (crypto), не ИИ.

type Db = SupabaseClient;
const COLS = "id,chat_id,title,prize,description,image,mode,pick,winners,min_score,starts_at,ends_at,status,message_id,created_by,results";

async function giveawayById(db: Db, id: string): Promise<Giveaway | null> {
  const { data } = await db.from("tg_giveaways").select(COLS).eq("id", id).maybeSingle();
  return (data as Giveaway) ?? null;
}
async function participants(db: Db, id: string): Promise<number> {
  return (await db.from("tg_giveaway_entries").select("user_id", { count: "exact", head: true }).eq("giveaway_id", id)).count ?? 0;
}
async function chatInfo(db: Db, chatId: number): Promise<{ title: string; username: string | null; type: string } | null> {
  const { data } = await db.from("tg_groups").select("title,username,type").eq("chat_id", chatId).maybeSingle();
  return data ? { title: (data.title as string) ?? String(chatId), username: data.username as string | null, type: data.type as string } : null;
}

/** Чаты, где человек может провести розыгрыш: все — администратору бота, иначе — где он админ. */
async function manageableChats(db: Db, userId: number): Promise<{ chat_id: number; title: string | null }[]> {
  const { data } = await db.from("tg_groups").select("chat_id,title").in("bot_status", ["member", "administrator"]).order("updated_at", { ascending: false }).limit(40);
  const out: { chat_id: number; title: string | null }[] = [];
  for (const g of (data ?? []) as { chat_id: number; title: string | null }[]) if (await canManage(db, g.chat_id, userId)) out.push(g);
  return out;
}

// ── Мастер ──

async function ask(db: Db, chatId: number, userId: number, d: GwDraft) {
  const p = gwPrompt(d, d.step === "chat" ? await manageableChats(db, userId) : []);
  if (d.step === "preview" && d.image) {
    const r = await tg("sendPhoto", { chat_id: chatId, photo: d.image, caption: p.text.slice(0, 1024), parse_mode: "HTML", reply_markup: p.keyboard });
    if (r.ok) return;
  }
  await send(chatId, p.text, p.keyboard);
}

export async function startWizard(db: Db, user: TgUserLite, chatId: number | null) {
  let d: GwDraft = { step: "chat" };
  if (chatId != null) {
    if (!(await canManage(db, chatId, user.id))) return void (await send(user.id, "Розыгрыш в этом чате могут создать только его админы."));
    const c = await chatInfo(db, chatId);
    d = gwNext({ step: "chat", chatId, chatTitle: c?.title ?? String(chatId) });
  }
  await saveDraft(db, user.id, "giveaway", d);
  await ask(db, user.id, user.id, d);
}

async function publish(db: Db, user: TgUserLite, d: GwDraft) {
  if (d.chatId == null || !d.title || !d.prize || !d.mode || !d.winners || !d.endsAt) return void (await send(user.id, "Заполни все шаги розыгрыша."));
  if (!(await canManage(db, d.chatId, user.id))) return void (await send(user.id, "Ты больше не админ этого чата — опубликовать нельзя."));
  const row = {
    chat_id: d.chatId, title: d.title, prize: d.prize, description: d.description || null, image: d.image || null, mode: d.mode,
    pick: d.mode === "random" ? "weighted" : d.pick ?? "weighted", winners: d.winners, min_score: d.mode === "random" ? 0 : d.minScore ?? 0,
    starts_at: new Date().toISOString(), ends_at: d.endsAt, status: "active", created_by: user.id,
  };
  const { data, error } = await db.from("tg_giveaways").insert(row).select(COLS).single();
  if (error || !data) return void (await send(user.id, "Не получилось сохранить розыгрыш. Попробуй ещё раз."));
  const g = data as Giveaway;
  const text = announceText(g, 0);
  const kb = announceKeyboard(g, BOT, 0);
  const r = g.image && text.length <= 1024
    ? await tg<{ message_id: number }>("sendPhoto", { chat_id: g.chat_id, photo: g.image, caption: text, parse_mode: "HTML", reply_markup: kb })
    : await tg<{ message_id: number }>("sendMessage", { chat_id: g.chat_id, text, parse_mode: "HTML", link_preview_options: { is_disabled: true }, reply_markup: kb });
  if (!r.ok || !r.result) {
    await db.from("tg_giveaways").delete().eq("id", g.id);
    return void (await send(user.id, "Бот не смог написать в чат. Проверь, что он там есть и может писать (в канале — администратором), и опубликуй снова."));
  }
  await db.from("tg_giveaways").update({ message_id: r.result.message_id }).eq("id", g.id);
  await dropDraft(db, user.id, "giveaway");
  const c = await chatInfo(db, g.chat_id);
  const link = postLink(g.chat_id, c?.username, r.result.message_id);
  await send(user.id, `<b>Розыгрыш опубликован.</b> Итоги подведу сам ${fmtEnds(g.ends_at)} (по Ташкенту).${g.mode === "referral" ? "\nДля приглашений боту нужно право «Пригласительные ссылки» и обновления о новых участниках — сделай его админом." : ""}`, {
    inline_keyboard: [...(link ? [[{ text: "Открыть пост", url: link }]] : []), [{ text: "Управление розыгрышем", callback_data: `gw:o:${shortId(g.id)}` }]],
  });
}

// ── Карточка розыгрыша для организатора ──

async function adminCard(db: Db, chatId: number, g: Giveaway) {
  const n = await participants(db, g.id);
  const c = await chatInfo(db, g.chat_id);
  const lines = [
    `<b>${escapeHtml(g.title)}</b> · ${escapeHtml(c?.title ?? "")}`,
    `Приз: ${escapeHtml(g.prize)} · победителей: ${g.winners}`,
    `${MODE_LABEL[g.mode]}${g.mode !== "random" ? ` · ${PICK_LABEL[g.pick].toLowerCase()}` : ""}${g.min_score ? ` · минимум ${g.min_score}` : ""}`,
    `Статус: ${g.status === "active" ? `идёт, итоги ${fmtEnds(g.ends_at)}` : g.status === "finished" ? "итоги подведены" : "отменён"} · участников: ${n}`,
    ...(g.results?.winners.length ? ["", "Победители:", ...g.results.winners.map((w, i) => `${i + 1}. ${mention(w)}${g.mode !== "random" ? ` — ${w.score}` : ""}`)] : []),
  ];
  const id = shortId(g.id);
  const link = postLink(g.chat_id, c?.username, g.message_id);
  const kb: Keyboard = {
    inline_keyboard: [
      ...(g.status === "active" ? [[{ text: "Подвести итоги сейчас", callback_data: `gw:f:${id}` }], [{ text: "Отменить розыгрыш", callback_data: `gw:x:${id}` }]] : []),
      ...(g.status === "finished" ? [[{ text: "Перевыбрать победителей", callback_data: `gw:rr:${id}` }]] : []),
      ...(link ? [[{ text: "Пост в чате", url: link }]] : []),
    ],
  };
  await send(chatId, lines.join("\n"), kb);
}

// ── Подсчёт и итоги ──

async function candidates(db: Db, g: Giveaway): Promise<(Candidate & Person)[]> {
  const { data } = await db.from("tg_giveaway_entries").select("user_id,username,first_name,joined_at").eq("giveaway_id", g.id).limit(5000);
  const entries = (data ?? []) as { user_id: number; username: string | null; first_name: string | null; joined_at: string }[];
  const score = new Map<number, number>();
  if (g.mode === "activity") {
    const day = (iso: string) => new Date(Date.parse(iso) + 5 * 3600_000).toISOString().slice(0, 10);
    const { data: r } = await db.rpc("tg_activity_rating", { p_chat: g.chat_id, p_from: day(g.starts_at), p_to: day(g.ends_at), p_limit: 5000 });
    for (const x of (r ?? []) as { user_id: number; points: number }[]) score.set(Number(x.user_id), x.points);
  } else if (g.mode === "referral") {
    const { data: r } = await db.rpc("tg_referral_rating", { p_chat: g.chat_id, p_from: g.starts_at, p_to: g.ends_at, p_limit: 5000 });
    for (const x of (r ?? []) as { user_id: number; invited: number }[]) score.set(Number(x.user_id), x.invited);
  }
  return entries.map((e) => ({ user_id: Number(e.user_id), username: e.username, first_name: e.first_name, joined_at: e.joined_at, score: g.mode === "random" ? 1 : score.get(Number(e.user_id)) ?? 0 }));
}

/** Случайность для лотереи — криптографическая. */
const rng = () => randomInt(0, 2 ** 31) / 2 ** 31;

async function finalize(db: Db, g: Giveaway, announce = true): Promise<GwResults> {
  const cands = await candidates(db, g);
  const winners = pickWinners(cands, g.winners, g.pick, g.min_score, rng) as (Candidate & Person)[];
  const results: GwResults = { participants: cands.length, winners: winners.map((w) => ({ user_id: w.user_id, first_name: w.first_name ?? null, username: w.username ?? null, score: w.score })), finishedAt: new Date().toISOString() };
  const done: Giveaway = { ...g, status: "finished", results };
  await db.from("tg_giveaways").update({ status: "finished", results }).eq("id", g.id);
  if (!announce) return results;
  await tg("sendMessage", { chat_id: g.chat_id, text: resultsText(done, results), parse_mode: "HTML", ...(g.message_id ? { reply_parameters: { message_id: g.message_id, allow_sending_without_reply: true } } : {}) });
  await refreshPost(db, done, results.participants);
  for (const w of results.winners) await send(w.user_id, `<b>Поздравляем!</b> Ты выиграл(а) в розыгрыше «${escapeHtml(g.title)}»: ${escapeHtml(g.prize)}. Организатор свяжется с тобой.`);
  if (g.created_by) await adminCard(db, g.created_by, done);
  return results;
}

async function refreshPost(db: Db, g: Giveaway, n: number) {
  if (!g.message_id) return;
  const text = announceText(g, n);
  const kb = announceKeyboard(g, BOT, n);
  const r = g.image
    ? await tg("editMessageCaption", { chat_id: g.chat_id, message_id: g.message_id, caption: text.slice(0, 1024), parse_mode: "HTML", reply_markup: kb })
    : await tg("editMessageText", { chat_id: g.chat_id, message_id: g.message_id, text, parse_mode: "HTML", link_preview_options: { is_disabled: true }, reply_markup: kb });
  return r.ok;
}

/** Подвести итоги розыгрышей, у которых наступила дата окончания. Захват — обновлением статуса, чтобы не подвести дважды. */
export async function finishDueGiveaways(): Promise<number> {
  const db = supabaseAdmin();
  if (!db) return 0;
  const { data } = await db.from("tg_giveaways").select(COLS).eq("status", "active").lte("ends_at", new Date().toISOString()).limit(5);
  let n = 0;
  for (const g of (data ?? []) as Giveaway[]) {
    const { data: claimed } = await db.from("tg_giveaways").update({ status: "finished" }).eq("id", g.id).eq("status", "active").select("id");
    if (!claimed?.length) continue;
    await finalize(db, g);
    n++;
  }
  return n;
}

// ── Счётчик участников на посте: не чаще раза в 5 секунд ──
const lastEdit = new Map<string, number>();

// ── Вход ──

/** true — обновление про розыгрыши обработано здесь. */
export async function handleGiveawayUpdate(u: TgUpdate): Promise<boolean> {
  const db = supabaseAdmin();
  if (!db) return false;
  const cq = u.callback_query;
  if (cq?.data?.startsWith("gw:")) return callback(db, cq).then(() => true);
  const m = u.message;
  if (!m?.from || m.chat.type !== "private") return false;
  const cmd = parseCommand(m.text);
  if (cmd?.cmd === "giveaway" || cmd?.cmd === "konkurs" || (cmd?.cmd === "start" && cmd.arg === "giveaway")) return startWizard(db, m.from, null).then(() => true);
  if (cmd?.cmd === "start" && /^gw_[0-9a-f]{32}$/.test(cmd.arg)) return referralStart(db, m.from, fromShort(cmd.arg.slice(3))!).then(() => true);
  if (cmd?.cmd === "start" && /^inv_-?\d{5,20}$/.test(cmd.arg)) return inviteStart(db, m.from, Number(cmd.arg.slice(4))).then(() => true);
  if (cmd) return false;
  // Ввод для мастера — только если он открыт последним.
  if ((await activeDraftKind(db, m.from.id)) !== "giveaway") return false;
  const d = await loadDraft<GwDraft>(db, m.from.id, "giveaway");
  if (!d) return false;
  if (/^(назад|back|orqaga)$/i.test(m.text?.trim() ?? "")) {
    const b = gwBack(d);
    await saveDraft(db, m.from.id, "giveaway", b);
    await ask(db, m.from.id, m.from.id, b);
    return true;
  }
  if (d.step === "image") {
    const photo = m.photo?.length ? [...m.photo].sort((a, b) => b.width * b.height - a.width * a.height)[0] : null;
    if (!photo) {
      await send(m.chat.id, "Пришли картинку как фото или нажми «Без картинки».", gwPrompt(d).keyboard);
      return true;
    }
    const next = gwNext({ ...d, image: photo.file_id });
    await saveDraft(db, m.from.id, "giveaway", next);
    await ask(db, m.from.id, m.from.id, next);
    return true;
  }
  const r = applyGwText(d, m.text ?? m.caption ?? "");
  if ("error" in r) {
    await send(m.chat.id, r.error, gwPrompt(d).keyboard);
    return true;
  }
  await saveDraft(db, m.from.id, "giveaway", r.draft);
  await ask(db, m.from.id, m.from.id, r.draft);
  return true;
}

/** /start gw_<id>: участвовать и получить личную ссылку-приглашение. */
async function referralStart(db: Db, user: TgUserLite, id: string) {
  const g = await giveawayById(db, id);
  if (!g || g.status !== "active") return void (await send(user.id, "Этот розыгрыш уже закончился."));
  const c = await chatInfo(db, g.chat_id);
  const member = await tg<TgChatMember>("getChatMember", { chat_id: g.chat_id, user_id: user.id });
  if (!isInChat(member.result)) return void (await send(user.id, `Сначала вступи в «${escapeHtml(c?.title ?? "чат")}», потом снова нажми «Моя ссылка-приглашение».`));
  await db.from("tg_giveaway_entries").upsert({ giveaway_id: g.id, user_id: user.id, username: user.username ?? null, first_name: user.first_name ?? null }, { onConflict: "giveaway_id,user_id", ignoreDuplicates: true });
  const link = await personalInviteLink(db, g.chat_id, user.id);
  if (!link) return void (await send(user.id, "Боту не хватает права «Пригласительные ссылки» в этом чате — напиши админу."));
  const n = await invitedCount(db, g.chat_id, user.id, g.starts_at, g.ends_at);
  await send(user.id, [
    `<b>Ты участвуешь в розыгрыше «${escapeHtml(g.title)}»</b>`,
    `Приз: ${escapeHtml(g.prize)} · итоги ${fmtEnds(g.ends_at)}`,
    "",
    "Твоя ссылка-приглашение:",
    link,
    "",
    `Приглашено за время розыгрыша и осталось в чате: <b>${n}</b>. Засчитываются только вступившие по этой ссылке; кто вышел — не считается.`,
  ].join("\n"));
}

/** /start inv_<чат>: личная ссылка в чат (без розыгрыша). */
async function inviteStart(db: Db, user: TgUserLite, chatId: number) {
  const c = await chatInfo(db, chatId);
  if (!c) return void (await send(user.id, "Чат не найден."));
  const member = await tg<TgChatMember>("getChatMember", { chat_id: chatId, user_id: user.id });
  if (!isInChat(member.result)) return void (await send(user.id, `Ссылку дают участникам «${escapeHtml(c.title)}».`));
  const r = await sendInviteDm(db, chatId, user, c.title);
  if (r === "no_right") await send(user.id, "Боту не хватает права «Пригласительные ссылки» в этом чате — напиши админу.");
}

async function callback(db: Db, cq: TgCallback) {
  const answer = (text?: string, alert = false) => tg("answerCallbackQuery", { callback_query_id: cq.id, ...(text ? { text, show_alert: alert } : {}) });
  const [, act, a1, a2] = (cq.data ?? "").split(":");
  const from = cq.from;
  // Мастер.
  if (act === "w") {
    const d = await loadDraft<GwDraft>(db, from.id, "giveaway");
    if (a1 === "cancel") {
      await dropDraft(db, from.id, "giveaway");
      await answer("Отменено");
      return void (await send(from.id, "Черновик розыгрыша удалён."));
    }
    if (!d) return answer("Черновик не найден — начни заново: /giveaway", true);
    let next: GwDraft | null = null;
    if (a1 === "back") next = gwBack(d);
    else if (a1 === "chat" && d.step === "chat") {
      const chatId = Number(a2);
      if (!(await canManage(db, chatId, from.id))) return answer("Ты не админ этого чата", true);
      const c = await chatInfo(db, chatId);
      next = gwNext({ ...d, chatId, chatTitle: c?.title ?? String(chatId) });
    } else if (a1 === "pub" && d.step === "preview") {
      await answer("Публикую…");
      return publish(db, from, d);
    } else next = applyGwButton(d, a1, a2 ?? "");
    if (!next) return answer("Эта кнопка уже не к месту");
    await saveDraft(db, from.id, "giveaway", next);
    await answer();
    return ask(db, from.id, from.id, next);
  }
  if (act === "new") {
    await answer();
    return startWizard(db, from, a1 ? Number(a1) : null);
  }
  const id = a1 ? fromShort(a1) : null;
  const g = id ? await giveawayById(db, id) : null;
  if (!g) return answer("Розыгрыш не найден", true);
  if (act === "j") {
    if (g.status !== "active" || Date.parse(g.ends_at) <= Date.now()) return answer("Розыгрыш уже закончился", true);
    const member = await tg<TgChatMember>("getChatMember", { chat_id: g.chat_id, user_id: from.id });
    if (!isInChat(member.result)) return answer("Участвовать могут только участники чата (подписчики канала)", true);
    const { data: was } = await db.from("tg_giveaway_entries").select("user_id").eq("giveaway_id", g.id).eq("user_id", from.id).maybeSingle();
    if (!was) await db.from("tg_giveaway_entries").insert({ giveaway_id: g.id, user_id: from.id, username: from.username ?? null, first_name: from.first_name ?? null });
    await answer(was ? "Ты уже участвуешь" : g.mode === "referral" ? "Ты участвуешь! Возьми личную ссылку кнопкой «Моя ссылка-приглашение»" : g.mode === "activity" ? "Ты участвуешь! Пиши в чате по делу — очки идут в рейтинг розыгрыша" : "Ты участвуешь! Удачи", true);
    const last = lastEdit.get(g.id) ?? 0;
    if (!was && Date.now() - last > 5000) {
      lastEdit.set(g.id, Date.now());
      await refreshPost(db, g, await participants(db, g.id));
    }
    return;
  }
  if (act === "top") {
    const cands = (await candidates(db, g)).filter((c) => c.score > 0).sort((a, b) => b.score - a.score);
    const i = cands.findIndex((c) => c.user_id === from.id);
    return answer(topAlert(cands.map((c) => ({ person: c, score: c.score })), i >= 0 ? { place: i + 1, score: cands[i].score } : null, g.mode === "referral" ? "приглаш." : "очк."), true);
  }
  if (act === "res") {
    const w = g.results?.winners ?? [];
    return answer(w.length ? `Победители: ${w.map((x) => nameOf(x).replace(/&lt;|&gt;|&amp;/g, "")).join(", ")}`.slice(0, 195) : g.status === "cancelled" ? "Розыгрыш отменён" : "Победителей нет", true);
  }
  // Управление — организатору: админу чата или администратору бота.
  if (!(await canManage(db, g.chat_id, from.id))) return answer("Управлять розыгрышем могут админы чата", true);
  if (act === "o") {
    await answer();
    return adminCard(db, cq.message?.chat.id ?? from.id, g);
  }
  if (act === "f") {
    const { data: claimed } = await db.from("tg_giveaways").update({ status: "finished" }).eq("id", g.id).eq("status", "active").select("id");
    if (!claimed?.length) return answer("Итоги уже подведены", true);
    await answer("Подвожу итоги…");
    await finalize(db, g);
    return;
  }
  if (act === "x") {
    if (a2 !== "yes") {
      await answer();
      return void (await send(from.id, `Отменить розыгрыш «${escapeHtml(g.title)}»? Участники увидят, что он отменён.`, { inline_keyboard: [[{ text: "Да, отменить", callback_data: `gw:x:${a1}:yes` }, { text: "Нет", callback_data: `gw:o:${a1}` }]] }));
    }
    await db.from("tg_giveaways").update({ status: "cancelled" }).eq("id", g.id).eq("status", "active");
    await answer("Отменён");
    await refreshPost(db, { ...g, status: "cancelled" }, await participants(db, g.id));
    return void (await send(from.id, "Розыгрыш отменён."));
  }
  if (act === "rr" && g.status === "finished") {
    await answer("Перевыбираю…");
    const r = await finalize(db, { ...g, status: "active" }, false);
    await tg("sendMessage", { chat_id: g.chat_id, text: `<b>Победители перевыбраны.</b>\n\n${resultsText({ ...g, status: "finished" }, r)}`, parse_mode: "HTML", ...(g.message_id ? { reply_parameters: { message_id: g.message_id, allow_sending_without_reply: true } } : {}) });
    for (const w of r.winners) await send(w.user_id, `<b>Поздравляем!</b> Ты выиграл(а) в розыгрыше «${escapeHtml(g.title)}»: ${escapeHtml(g.prize)}. Организатор свяжется с тобой.`);
    return adminCard(db, from.id, { ...g, status: "finished", results: r });
  }
  return answer();
}

/** Список розыгрышей для админки бота. */
export async function giveawayList(db: Db, userId: number): Promise<{ text: string; keyboard: Keyboard }> {
  const { data } = await db.from("tg_giveaways").select("id,chat_id,title,status,ends_at").order("created_at", { ascending: false }).limit(15);
  const rows = (data ?? []) as { id: string; chat_id: number; title: string; status: string; ends_at: string }[];
  const admins = await Promise.all(rows.map(async (g) => (await canManage(db, g.chat_id, userId)) ? g : null));
  const mine = admins.filter((g): g is (typeof rows)[number] => Boolean(g));
  const label = (s: string) => (s === "active" ? "идёт" : s === "finished" ? "итоги" : "отменён");
  return {
    text: ["<b>Розыгрыши</b>", "", ...(mine.length ? mine.map((g, i) => `${i + 1}. ${escapeHtml(g.title)} · ${label(g.status)} · ${fmtEnds(g.ends_at)}`) : ["Розыгрышей пока нет."])].join("\n"),
    keyboard: { inline_keyboard: [...mine.slice(0, 10).map((g, i) => [{ text: `${i + 1}. ${g.title.slice(0, 40)}`, callback_data: `gw:o:${shortId(g.id)}` }]), [{ text: "Новый розыгрыш", callback_data: "gw:new" }]] },
  };
}

