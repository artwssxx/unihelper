// Розыгрыши в группах и каналах: мастер создания (в личке бота), пост с кнопками, выбор победителей, итоги.
// Режимы: random — случайно среди нажавших «Участвовать»; activity — по очкам актива за время розыгрыша;
// referral — по приглашённым по личной ссылке (кто ещё в чате). Победители: weighted — шанс пропорционален
// очкам, top — первые в рейтинге. Чистые функции (с тестами в giveaways.test.ts).

import { parseWhen } from "@/lib/eventWhen";
import { escapeHtml, type InlineButton, type Keyboard } from "./bot";
import { mention, nameOf, type Person } from "./groups";

export type GwMode = "random" | "activity" | "referral";
export type GwPick = "weighted" | "top";
export const MODE_LABEL: Record<GwMode, string> = { random: "Случайно среди участников", activity: "По активу в чате", referral: "По приглашённым друзьям" };
export const PICK_LABEL: Record<GwPick, string> = { weighted: "Шанс по очкам (лотерея)", top: "Первые места в рейтинге" };

export interface Giveaway {
  id: string;
  chat_id: number;
  title: string;
  prize: string;
  description: string | null;
  image: string | null;
  mode: GwMode;
  pick: GwPick;
  winners: number;
  min_score: number;
  starts_at: string;
  ends_at: string;
  status: "active" | "finished" | "cancelled";
  message_id: number | null;
  created_by: number | null;
  results: GwResults | null;
}
export interface GwResults {
  participants: number;
  winners: { user_id: number; first_name?: string | null; username?: string | null; score: number }[];
  finishedAt: string;
}

/** Короткий ID для кнопок и ссылок: UUID без дефисов (32 символа). */
export const shortId = (uuid: string) => uuid.replace(/-/g, "");
export const fromShort = (s: string) => (/^[0-9a-f]{32}$/.test(s) ? `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}` : null);

// ── Мастер ──

export const GW_STEPS = ["chat", "title", "prize", "description", "image", "mode", "pick", "winners", "minScore", "ends", "preview"] as const;
export type GwStep = (typeof GW_STEPS)[number];
export interface GwDraft {
  step: GwStep;
  chatId?: number;
  chatTitle?: string;
  title?: string;
  prize?: string;
  /** "" — без описания. */
  description?: string;
  /** file_id картинки; "" — без картинки. */
  image?: string;
  mode?: GwMode;
  pick?: GwPick;
  winners?: number;
  minScore?: number;
  endsAt?: string;
}

export function gwFlow(d: GwDraft): GwStep[] {
  return GW_STEPS.filter((s) => !(s === "pick" && d.mode === "random") && !(s === "minScore" && d.mode === "random"));
}
const filled = (d: GwDraft, s: GwStep): boolean =>
  s === "chat" ? d.chatId != null
  : s === "title" ? Boolean(d.title)
  : s === "prize" ? Boolean(d.prize)
  : s === "description" ? d.description !== undefined
  : s === "image" ? d.image !== undefined
  : s === "mode" ? Boolean(d.mode)
  : s === "pick" ? Boolean(d.pick)
  : s === "winners" ? Boolean(d.winners)
  : s === "minScore" ? d.minScore !== undefined
  : s === "ends" ? Boolean(d.endsAt)
  : true;
export const gwNext = (d: GwDraft): GwDraft => ({ ...d, step: gwFlow(d).find((s) => !filled(d, s)) ?? "preview" });
export function gwBack(d: GwDraft): GwDraft {
  const f = gwFlow(d);
  const i = f.indexOf(d.step);
  return i > 0 ? { ...d, step: f[i - 1] } : d;
}

const TZ_MS = 5 * 3600_000;
/** «12 декабря, 18:00» по Ташкенту. */
export function fmtEnds(iso: string): string {
  const t = new Date(Date.parse(iso) + TZ_MS);
  const m = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"][t.getUTCMonth()];
  return `${t.getUTCDate()} ${m}, ${t.toISOString().slice(11, 16)}`;
}

/** Окончание: «12.12 18:00», «завтра 20:00», «через 3 дня»; без времени — 20:00. Не раньше чем через 10 минут, не позже 90 дней. */
export function parseEnds(input: string, now = new Date()): { iso: string } | { error: string } {
  const s = input.trim().toLowerCase();
  const rel = s.match(/^через\s+(\d{1,2})\s*(час|ч|дн|день|дня|дней|д|недел)/);
  let ms: number;
  if (rel) {
    const n = Number(rel[1]);
    ms = now.getTime() + n * (/^(час|ч)/.test(rel[2]) ? 3600_000 : /^недел/.test(rel[2]) ? 7 * 86400_000 : 86400_000);
  } else {
    const w = parseWhen(s, now);
    if ("error" in w) return { error: "Не понял дату. Напиши так: 15.12 20:00, «завтра 20:00» или «через 3 дня»." };
    const time = w.time ?? "20:00";
    ms = Date.parse(`${w.date}T${time}:00+05:00`);
  }
  if (ms < now.getTime() + 10 * 60_000) return { error: "Окончание — хотя бы через 10 минут." };
  if (ms > now.getTime() + 90 * 86400_000) return { error: "Не дольше 90 дней." };
  return { iso: new Date(ms).toISOString() };
}

type Btn = InlineButton;
const row = (...b: [string, string][]): Btn[] => b.map(([text, d]) => ({ text, callback_data: `gw:w:${d}` }));
const nav = (d: GwDraft): Btn[] => [...(gwFlow(d).indexOf(d.step) > 0 ? row(["Назад", "back"]) : []), ...row(["Отмена", "cancel"])];

/** Вопрос шага мастера. chats — чаты, где можно провести розыгрыш. */
export function gwPrompt(d: GwDraft, chats: { chat_id: number; title: string | null }[] = []): { text: string; keyboard: Keyboard } {
  const kb = (rows: Btn[][]) => ({ inline_keyboard: [...rows, nav(d)] });
  switch (d.step) {
    case "chat":
      return chats.length
        ? { text: "<b>Новый розыгрыш.</b> В каком чате или канале?", keyboard: kb(chats.slice(0, 20).map((c) => [{ text: (c.title ?? String(c.chat_id)).slice(0, 60), callback_data: `gw:w:chat:${c.chat_id}` }])) }
        : { text: "Нет чатов, где ты можешь провести розыгрыш. Добавь бота в группу или канал администратором и напиши там /giveaway.", keyboard: kb([]) };
    case "title": return { text: `Чат: <b>${escapeHtml(d.chatTitle ?? "")}</b>\nНазвание розыгрыша (до 100 символов), например «Новогодний розыгрыш».`, keyboard: kb([]) };
    case "prize": return { text: "Приз (до 200 символов), например «Курс подготовки к IELTS» или «3 месяца Pro».", keyboard: kb([]) };
    case "description": return { text: "Описание и условия (до 1500 символов): что за приз, как участвовать, как вручим. Или пропусти.", keyboard: kb([row(["Без описания", "skip"])]) };
    case "image": return { text: "Картинка к посту — пришли фото. Или пропусти.", keyboard: kb([row(["Без картинки", "skip"])]) };
    case "mode": return { text: "Как выбрать победителей?", keyboard: kb((Object.keys(MODE_LABEL) as GwMode[]).map((m) => row([MODE_LABEL[m], `mode:${m}`]))) };
    case "pick": return { text: d.mode === "referral" ? "Победители по приглашённым:" : "Победители по активу:", keyboard: kb((Object.keys(PICK_LABEL) as GwPick[]).map((p) => row([PICK_LABEL[p], `pick:${p}`]))) };
    case "winners": return { text: "Сколько победителей? Нажми или напиши число (до 50).", keyboard: kb([row(["1", "win:1"], ["2", "win:2"], ["3", "win:3"], ["5", "win:5"], ["10", "win:10"])]) };
    case "minScore": return { text: `Минимум, чтобы участвовать в выборе: ${d.mode === "referral" ? "приглашённых" : "очков актива"}. Напиши число или нажми «Без минимума».`, keyboard: kb([row(["Без минимума", "min:0"], [d.mode === "referral" ? "1" : "10", d.mode === "referral" ? "min:1" : "min:10"], [d.mode === "referral" ? "3" : "50", d.mode === "referral" ? "min:3" : "min:50"])]) };
    case "ends": return { text: "Когда подвести итоги? По Ташкенту: <code>15.12 20:00</code>, «завтра 20:00» или «через 3 дня».", keyboard: kb([row(["Через 1 день", "end:1"], ["Через 3 дня", "end:3"], ["Через неделю", "end:7"])]) };
    case "preview": return { text: `<b>Предпросмотр</b>\n\n${announceText(draftAsGiveaway(d), 0)}`, keyboard: { inline_keyboard: [row(["Опубликовать", "pub"]), [...row(["Назад", "back"]), ...row(["Отмена", "cancel"])]] } };
  }
}

/** Ввод текста на шаге мастера. */
export function applyGwText(d: GwDraft, text: string, now = new Date()): { draft: GwDraft } | { error: string } {
  const t = text.trim();
  switch (d.step) {
    case "title": return t.length < 3 || t.length > 100 ? { error: "Название — от 3 до 100 символов." } : { draft: gwNext({ ...d, title: t }) };
    case "prize": return t.length < 2 || t.length > 200 ? { error: "Приз — от 2 до 200 символов." } : { draft: gwNext({ ...d, prize: t }) };
    case "description": return t.length > 1500 ? { error: "Описание — до 1500 символов." } : { draft: gwNext({ ...d, description: t }) };
    case "winners": {
      const n = Number(t);
      return Number.isInteger(n) && n >= 1 && n <= 50 ? { draft: gwNext({ ...d, winners: n }) } : { error: "Число победителей — от 1 до 50." };
    }
    case "minScore": {
      const n = Number(t);
      return Number.isInteger(n) && n >= 0 && n <= 100000 ? { draft: gwNext({ ...d, minScore: n }) } : { error: "Напиши число от 0." };
    }
    case "ends": {
      const r = parseEnds(t, now);
      return "error" in r ? r : { draft: gwNext({ ...d, endsAt: r.iso }) };
    }
    default: return { error: "Здесь нужно нажать кнопку." };
  }
}

/** Нажатие кнопки мастера (кроме выбора чата, назад, отмены и публикации — их решает сервер). */
export function applyGwButton(d: GwDraft, act: string, arg: string, now = new Date()): GwDraft | null {
  if (act === "skip" && d.step === "description") return gwNext({ ...d, description: "" });
  if (act === "skip" && d.step === "image") return gwNext({ ...d, image: "" });
  if (act === "mode" && (arg === "random" || arg === "activity" || arg === "referral")) return gwNext({ ...d, mode: arg, ...(arg === "random" ? { pick: "weighted" as const, minScore: 0 } : { pick: undefined, minScore: undefined }) });
  if (act === "pick" && (arg === "weighted" || arg === "top")) return gwNext({ ...d, pick: arg });
  if (act === "win" && Number(arg) >= 1) return gwNext({ ...d, winners: Math.min(50, Number(arg)) });
  if (act === "min" && Number(arg) >= 0) return gwNext({ ...d, minScore: Number(arg) });
  if (act === "end" && Number(arg) >= 1) {
    const r = parseEnds(`через ${Number(arg)} дн`, now);
    return "error" in r ? null : gwNext({ ...d, endsAt: r.iso });
  }
  return null;
}

export function draftAsGiveaway(d: GwDraft): Giveaway {
  return {
    id: "00000000-0000-0000-0000-000000000000", chat_id: d.chatId ?? 0, title: d.title ?? "", prize: d.prize ?? "", description: d.description || null, image: d.image || null,
    mode: d.mode ?? "random", pick: d.pick ?? "weighted", winners: d.winners ?? 1, min_score: d.minScore ?? 0, starts_at: new Date().toISOString(),
    ends_at: d.endsAt ?? new Date().toISOString(), status: "active", message_id: null, created_by: null, results: null,
  };
}

// ── Пост розыгрыша ──

/** Как участвовать — по режиму. */
function howTo(g: Giveaway): string {
  const min = g.min_score > 0 ? ` (минимум — ${g.min_score} ${g.mode === "referral" ? "приглаш." : "очк."})` : "";
  if (g.mode === "random") return "Нажми «Участвовать» — победителей выберем случайно.";
  if (g.mode === "activity") return `Нажми «Участвовать» и общайся в чате по делу: очки — за содержательные сообщения, флуд и повторы не считаются${min}. ${g.pick === "top" ? "Побеждают первые в рейтинге." : "Чем больше очков, тем выше шанс."}`;
  return `Нажми «Моя ссылка» — бот даст личную ссылку-приглашение. Засчитываются друзья, вступившие по ней и оставшиеся в чате${min}. ${g.pick === "top" ? "Побеждают пригласившие больше всех." : "Чем больше друзей, тем выше шанс."}`;
}

export function announceText(g: Giveaway, participants: number): string {
  return [
    `<b>Розыгрыш: ${escapeHtml(g.title)}</b>`,
    `Приз: <b>${escapeHtml(g.prize)}</b>${g.winners > 1 ? ` · победителей: ${g.winners}` : ""}`,
    ...(g.description ? ["", escapeHtml(g.description)] : []),
    "",
    howTo(g),
    "",
    g.status === "active" ? `Итоги — ${fmtEnds(g.ends_at)} (по Ташкенту). Участников: ${participants}.` : g.status === "cancelled" ? "Розыгрыш отменён." : `Итоги подведены. Участников: ${participants}.`,
  ].join("\n");
}

/** Кнопки поста: участвовать, личная ссылка (по приглашениям), рейтинг. */
export function announceKeyboard(g: Giveaway, bot: string, participants: number): Keyboard {
  if (g.status !== "active") return { inline_keyboard: [[{ text: "Итоги", callback_data: `gw:res:${shortId(g.id)}` }]] };
  const rows: InlineButton[][] = [[{ text: `Участвовать · ${participants}`, callback_data: `gw:j:${shortId(g.id)}` }]];
  if (g.mode === "referral" && bot) rows.push([{ text: "Моя ссылка-приглашение", url: `https://t.me/${bot}?start=gw_${shortId(g.id)}` }]);
  if (g.mode !== "random") rows.push([{ text: "Рейтинг розыгрыша", callback_data: `gw:top:${shortId(g.id)}` }]);
  return { inline_keyboard: rows };
}

// ── Победители ──

export type Candidate = { user_id: number; score: number; joined_at?: string };

/**
 * Победители: top — по очкам (при равенстве — кто раньше вступил); weighted — лотерея без повторов, шанс пропорционален
 * очкам (в режиме random у всех по 1). Ниже минимума и с нулём — не участвуют. rng — для тестов.
 */
export function pickWinners(cands: Candidate[], n: number, pick: GwPick, minScore: number, rng: () => number = Math.random): Candidate[] {
  const pool = cands.filter((c) => c.score > 0 && c.score >= minScore);
  if (pick === "top") {
    return [...pool].sort((a, b) => b.score - a.score || (a.joined_at ?? "").localeCompare(b.joined_at ?? "")).slice(0, n);
  }
  const left = [...pool];
  const out: Candidate[] = [];
  while (out.length < n && left.length) {
    const total = left.reduce((s, c) => s + c.score, 0);
    let x = rng() * total;
    let i = 0;
    for (; i < left.length - 1; i++) {
      x -= left[i].score;
      if (x < 0) break;
    }
    out.push(left.splice(i, 1)[0]);
  }
  return out;
}

/** Итоги для чата: победители с упоминанием. */
export function resultsText(g: Giveaway, r: GwResults): string {
  const unit = g.mode === "activity" ? "очк." : g.mode === "referral" ? "приглаш." : "";
  if (!r.winners.length) return `<b>Итоги розыгрыша «${escapeHtml(g.title)}»</b>\nУчастников: ${r.participants}. Победителей нет — никто не выполнил условия.`;
  return [
    `<b>Итоги розыгрыша «${escapeHtml(g.title)}»</b>`,
    `Приз: ${escapeHtml(g.prize)} · участников: ${r.participants}`,
    "",
    ...r.winners.map((w, i) => `${i + 1}. ${mention(w)}${unit ? ` — ${w.score} ${unit}` : ""}`),
    "",
    "Поздравляем! Организатор свяжется с победителями.",
  ].join("\n");
}

/** Короткий рейтинг розыгрыша для всплывающего окна (до 200 символов). */
export function topAlert(rows: { person: Person; score: number }[], mine: { place: number; score: number } | null, unit: string): string {
  const lines = rows.slice(0, 5).map((r, i) => `${i + 1}. ${nameOf(r.person).replace(/&lt;|&gt;|&amp;/g, "")} — ${r.score}`);
  const me = mine ? `\nТы: ${mine.place}-е место, ${mine.score} ${unit}` : "";
  const text = (lines.length ? lines.join("\n") : "Пока пусто") + me;
  return text.length > 195 ? `${text.slice(0, 192)}…` : text;
}

/** Ссылка на пост в чате: публичный — t.me/<имя>/<id>, супергруппа — t.me/c/<id>/<сообщение>. */
export function postLink(chatId: number, username: string | null | undefined, messageId: number | null): string | null {
  if (!messageId) return null;
  if (username) return `https://t.me/${username}/${messageId}`;
  const s = String(chatId);
  return s.startsWith("-100") ? `https://t.me/c/${s.slice(4)}/${messageId}` : null;
}

