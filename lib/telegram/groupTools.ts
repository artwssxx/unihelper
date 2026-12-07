// Инструменты админов чата в личке бота: своё приветствие и сообщения по расписанию.
// Чистые функции (с тестами в groupTools.test.ts); сервер — lib/server/tgPosts.ts.
//
// Кнопки: wl:<действие>:<чат> — приветствие; sp:<действие>:<id или чат> — сообщения по расписанию.

import { escapeHtml, type InlineButton, type Keyboard } from "./bot";
import { DEFAULT_WELCOME, type GroupSettings } from "./groups";

// ── Приветствие ──

export const WELCOME_MAX = 1000;
export const WELCOME_HINT = "Можно вставить {name} — имя новичка (с упоминанием) и {chat} — название чата.";

/** Как сейчас: выключено, стандартное или своё. */
export function welcomeMode(s: GroupSettings): "off" | "default" | "custom" {
  return s.welcome === "" ? "off" : s.welcome ? "custom" : "default";
}

/** Предпросмотр: {name} и {chat} подставлены, без упоминаний. */
export function welcomePreview(text: string, chat: string): string {
  return escapeHtml(text).replace(/\{name\}/g, "<b>Имя</b>").replace(/\{chat\}/g, escapeHtml(chat));
}

/** Проверка своего текста приветствия. */
export function checkWelcome(text: string): { text: string } | { error: string } {
  const t = text.trim();
  if (t.length < 5) return { error: "Слишком коротко — хотя бы 5 символов." };
  if (t.length > WELCOME_MAX) return { error: `Не длиннее ${WELCOME_MAX} символов.` };
  return { text: t };
}

/** Применить действие к настройкам: своё, стандартное, выключить, включить (вернуть своё, если было). */
export function applyWelcome(s: GroupSettings, act: "set" | "default" | "off" | "on", text?: string): GroupSettings {
  if (act === "set" && text) return { ...s, welcome: text, welcomeSaved: undefined };
  if (act === "default") return { ...s, welcome: null, welcomeSaved: undefined };
  if (act === "off") return { ...s, welcome: "", welcomeSaved: s.welcome || s.welcomeSaved || undefined };
  return { ...s, welcome: s.welcomeSaved || null, welcomeSaved: undefined };
}

/** Экран приветствия в личке. */
export function welcomeEditor(chatId: number, title: string, s: GroupSettings): { text: string; keyboard: Keyboard } {
  const mode = welcomeMode(s);
  const current = mode === "custom" ? (s.welcome as string) : mode === "default" ? DEFAULT_WELCOME : s.welcomeSaved || DEFAULT_WELCOME;
  return {
    text: [
      `<b>Приветствие новичков в «${escapeHtml(title)}»</b>`,
      `Сейчас: ${mode === "off" ? "выключено" : mode === "custom" ? "своё" : "стандартное"}`,
      "",
      `<blockquote>${welcomePreview(current, title)}</blockquote>`,
      "",
      WELCOME_HINT,
    ].join("\n"),
    keyboard: {
      inline_keyboard: [
        [{ text: "Написать своё", callback_data: `wl:e:${chatId}` }],
        [
          ...(mode !== "default" ? [{ text: "Стандартное", callback_data: `wl:d:${chatId}` }] : []),
          mode === "off" ? { text: "Включить", callback_data: `wl:on:${chatId}` } : { text: "Выключить", callback_data: `wl:off:${chatId}` },
        ],
        [{ text: "К настройкам чата", callback_data: `wl:s:${chatId}` }],
      ],
    },
  };
}

// ── Сообщения по расписанию ──

export interface ScheduledPost {
  id: number;
  chat_id: number;
  text: string | null;
  entities: unknown[] | null;
  photo: string | null;
  /** 0 — только по кнопке «Отправить сейчас». */
  every_min: number;
  enabled: boolean;
  delete_prev: boolean;
  anchor_at: string;
  last_sent_at: string | null;
  last_msg_id: number | null;
  sends: number;
  /** Минимальный актив: столько сообщений в чате с прошлой отправки (или с выбора расписания). */
  min_msgs: number;
  /** Счётчик сообщений чата на момент прошлой отправки или выбора расписания. */
  msgs_at_send: number | null;
}

/** Состояние чата для расписания: всего сообщений (счётчик бота) и время последнего. */
export interface ChatActivity { msgCount: number; lastMsgAt: number | null }

/** Последнее сообщение в чате должно быть не старше этого — иначе чат затих, не пишем. */
export const ACTIVE_RECENT_MIN = 30;
export const MIN_MSGS_OPTIONS = [1, 3, 5, 10, 20] as const;
const msgWord = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? "сообщение" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? "сообщения" : "сообщений");
/** «хотя бы 3 сообщения с прошлого раза, последнее — не старше 30 минут». */
export const activityRule = (n: number) => `хотя бы ${n} ${msgWord(n)} с прошлого раза, последнее — не старше ${ACTIVE_RECENT_MIN} минут`;

export const POSTS_MAX = 10;
/** Варианты расписания (минуты); 0 — только по кнопке. */
export const EVERY_OPTIONS = [0, 5, 10, 20, 30, 60, 180, 360, 720, 1440] as const;

export function everyLabel(min: number): string {
  if (!min) return "только по кнопке";
  if (min < 60) return `каждые ${min} мин`;
  if (min === 60) return "каждый час";
  if (min < 1440) return `каждые ${min / 60} ч`;
  if (min === 1440) return "раз в сутки";
  return `каждые ${Math.round(min / 1440)} дн.`;
}
const shortEvery = (min: number) => (!min ? "По кнопке" : min < 60 ? `${min} мин` : min < 1440 ? `${min / 60} ч` : `${Math.round(min / 1440)} дн.`);

/** Начало текста для списков. */
export function postExcerpt(p: Pick<ScheduledPost, "text" | "photo">, max = 50): string {
  const t = (p.text ?? "").replace(/\s+/g, " ").trim();
  const base = t ? (t.length > max ? `${t.slice(0, max - 1)}…` : t) : "";
  return p.photo ? `[фото]${base ? ` ${base}` : ""}` : base || "(пусто)";
}

/** Разметка из сообщения админа, которую можно переслать в чат (своих эмодзи у бота нет). */
export function cleanEntities(list: unknown): unknown[] | null {
  if (!Array.isArray(list)) return null;
  const ok = list.filter((e) => e && typeof e === "object" && (e as { type?: string }).type !== "custom_emoji");
  return ok.length ? ok : null;
}

/** Проверка текста сообщения (с фото — подпись до 1024, без фото — до 4096). */
export function checkPost(text: string, withPhoto: boolean): string | null {
  if (!withPhoto && !text.trim()) return "Пришли текст или фото с подписью.";
  if (withPhoto && text.length > 1024) return "Подпись к фото — до 1024 символов.";
  if (text.length > 4000) return "Текст — до 4000 символов.";
  return null;
}

/**
 * Пора ли отправить. По времени — прошёл интервал с прошлой отправки (или с выбора расписания). В группе ещё и
 * минимальный актив: с прошлой отправки в чате не меньше min_msgs сообщений и последнее — не старше 30 минут
 * (в пустой или затихший чат не пишем). Канал — только по времени.
 */
export function isDue(p: ScheduledPost, now: number, chat: ChatActivity | null, isChannel: boolean): boolean {
  if (!p.enabled || !p.every_min) return false;
  const from = Math.max(Date.parse(p.anchor_at) || 0, p.last_sent_at ? Date.parse(p.last_sent_at) : 0);
  if (now - from < p.every_min * 60_000) return false;
  if (isChannel) return true;
  if (!chat || chat.lastMsgAt == null || now - chat.lastMsgAt > ACTIVE_RECENT_MIN * 60_000) return false;
  return chat.msgCount - (p.msgs_at_send ?? 0) >= Math.max(1, p.min_msgs || 1);
}

const TZ_MS = 5 * 3600_000;
const hm = (iso: string) => new Date(Date.parse(iso) + TZ_MS).toISOString().slice(11, 16);
const dm = (iso: string) => {
  const d = new Date(Date.parse(iso) + TZ_MS);
  return `${d.getUTCDate()}.${String(d.getUTCMonth() + 1).padStart(2, "0")} ${hm(iso)}`;
};

/** Список сообщений чата. */
export function postsList(chatId: number, title: string, posts: ScheduledPost[]): { text: string; keyboard: Keyboard } {
  return {
    text: [
      `<b>Сообщения по расписанию · ${escapeHtml(title)}</b>`,
      "Бот сам присылает в чат сообщение раз в выбранное время или по кнопке. В группе — только при минимальном активе: в чате пишут, и с прошлого раза набралось нужное число сообщений.",
      "",
      ...(posts.length
        ? posts.map((p, i) => `${i + 1}. ${escapeHtml(postExcerpt(p))} · ${everyLabel(p.every_min)}${p.every_min && !p.enabled ? " · на паузе" : ""}`)
        : ["Пока нет ни одного."]),
    ].join("\n"),
    keyboard: {
      inline_keyboard: [
        ...posts.map((p, i) => [{ text: `${i + 1}. ${postExcerpt(p, 40)}`, callback_data: `sp:o:${p.id}` }]),
        ...(posts.length < POSTS_MAX ? [[{ text: "Новое сообщение", callback_data: `sp:n:${chatId}` }]] : []),
        [{ text: "К настройкам чата", callback_data: `wl:s:${chatId}` }],
      ],
    },
  };
}

/** Карточка одного сообщения. */
export function postCard(p: ScheduledPost, title: string, now = Date.now()): { text: string; keyboard: Keyboard } {
  const next = p.every_min && p.enabled ? Math.max(Date.parse(p.anchor_at) || 0, p.last_sent_at ? Date.parse(p.last_sent_at) : 0) + p.every_min * 60_000 : null;
  const id = p.id;
  return {
    text: [
      `<b>Сообщение по расписанию · ${escapeHtml(title)}</b>`,
      "",
      p.photo ? "С фото." : "",
      `<blockquote>${escapeHtml((p.text ?? "").slice(0, 600))}${(p.text ?? "").length > 600 ? "…" : ""}</blockquote>`,
      "",
      `Расписание: ${everyLabel(p.every_min)}${p.every_min && !p.enabled ? " — на паузе" : ""}`,
      ...(next ? [`Следующее: ${next <= now ? "как только в чате будет актив" : `не раньше ${dm(new Date(next).toISOString())}`}`] : []),
      ...(p.every_min ? [`Условие в группе: ${activityRule(p.min_msgs || 1)}.`] : []),
      `Отправлено: ${p.sends}${p.last_sent_at ? `, последнее — ${dm(p.last_sent_at)}` : ""}`,
      `Прошлую копию ${p.delete_prev ? "удаляю" : "оставляю"}.`,
    ].filter((l) => l !== "").join("\n"),
    keyboard: {
      inline_keyboard: [
        [{ text: "Отправить сейчас", callback_data: `sp:s:${id}` }],
        [{ text: "Расписание", callback_data: `sp:i:${id}` }, ...(p.every_min ? [{ text: p.enabled ? "Пауза" : "Продолжить", callback_data: `sp:t:${id}` }] : [])],
        ...(p.every_min ? [[{ text: `Мин. актив: ${p.min_msgs || 1} ${msgWord(p.min_msgs || 1)}`, callback_data: `sp:m:${id}` }]] : []),
        [{ text: p.delete_prev ? "Не удалять прошлую копию" : "Удалять прошлую копию", callback_data: `sp:p:${id}` }],
        [{ text: "Изменить текст", callback_data: `sp:e:${id}` }, { text: "Удалить", callback_data: `sp:d:${id}` }],
        [{ text: "Все сообщения", callback_data: `sp:l:${p.chat_id}` }],
      ],
    },
  };
}

/** Выбор расписания. */
export function intervalMenu(p: Pick<ScheduledPost, "id" | "every_min">): { text: string; keyboard: Keyboard } {
  const rows: InlineButton[][] = [];
  const opts = EVERY_OPTIONS.map((m) => ({ text: `${m === p.every_min ? "· " : ""}${shortEvery(m)}`, callback_data: `sp:iv:${p.id}:${m}` }));
  rows.push([opts[0]]);
  for (let i = 1; i < opts.length; i += 3) rows.push(opts.slice(i, i + 3));
  rows.push([{ text: "Назад", callback_data: `sp:o:${p.id}` }]);
  return { text: "Как часто присылать это сообщение в чат?", keyboard: { inline_keyboard: rows } };
}

/** Выбор минимального актива. */
export function minMsgsMenu(p: Pick<ScheduledPost, "id" | "min_msgs">): { text: string; keyboard: Keyboard } {
  return {
    text: `Сколько сообщений должно появиться в чате с прошлой отправки, чтобы бот снова написал? Последнее сообщение — не старше ${ACTIVE_RECENT_MIN} минут, иначе чат считается затихшим.`,
    keyboard: {
      inline_keyboard: [
        MIN_MSGS_OPTIONS.map((n) => ({ text: `${n === p.min_msgs ? "· " : ""}${n}`, callback_data: `sp:mv:${p.id}:${n}` })),
        [{ text: "Назад", callback_data: `sp:o:${p.id}` }],
      ],
    },
  };
}
