// «Подарки-пожелания» (тестовая функция бота): пост с 20 кнопками-подарками в канал или группу, где бот — админ.
// Режимы: popup — пожелание открывается окошком (кнопки wish:<номер>, отвечает бот), copy — кнопка копирует пожелание.
// Включает, выключает и публикует админ бота (bot_staff admin) из админки: ad:wish… Чистые функции — с тестами в wishes.test.ts.

import { escapeHtml, type InlineButton, type Keyboard } from "./bot";

export type WishMode = "popup" | "copy";
export interface WishState {
  enabled: boolean;
  mode: WishMode;
}
export const WISH_DEFAULT: WishState = { enabled: false, mode: "popup" };

export const WISH_EMOJI = "🎁";
export const WISH_PER_ROW = 4;

export const WISH_TEXT_POPUP =
  "🎄✨ <b>A GIFT FOR YOU</b> ✨🎄\n\nNew year, new beginnings, new opportunities.\n\nChoose a gift and discover your little wish. 🎁";
export const WISH_TEXT_COPY = `${WISH_TEXT_POPUP}\n\nTap a gift, then <b>paste your wish in the comments</b>!`;

/** Не менять порядок и не удалять — только дописывать в конец: опубликованные кнопки помнят номер пожелания. */
export const WISHES = [
  "May all your final exams go perfectly, with straight A's!",
  "May you get accepted into your dream university!",
  "May this year bring you happiness, confidence, and new opportunities.",
  "May every goal you set become a little closer every day.",
  "May you meet people who make your life brighter.",
  "May you have the courage to try something new.",
  "May your hard work bring you results you can be proud of.",
  "May your biggest dreams stop feeling so far away.",
  "May you travel to places you have always wanted to see.",
  "May your days be filled with laughter and good memories.",
  "May you always find inspiration when you need it most.",
  "May this year bring you exciting adventures.",
  "May you be surrounded by kindness and support.",
  "May you discover talents you never knew you had.",
  "May every challenge teach you something valuable.",
  "May you have more reasons to smile than to worry.",
  "May your friendships grow stronger and more meaningful.",
  "May you find time for everything that makes you happy.",
  "May unexpected good news find its way to you.",
  "May the new year become one of your favourite chapters.",
];

/** Перемешивание Фишера — Йетса; rnd — для тестов. */
export function shuffled<T>(xs: T[], rnd: () => number = Math.random): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

type WishButton = { text: string; callback_data?: string; copy_text?: { text: string } };

/** Кнопки поста: подарки в случайном порядке по 4 в ряд. */
export function wishKeyboard(mode: WishMode, rnd: () => number = Math.random): { inline_keyboard: WishButton[][] } {
  const buttons: WishButton[] = shuffled(WISHES.map((_, i) => i), rnd).map((i) =>
    mode === "copy" ? { text: WISH_EMOJI, copy_text: { text: `${WISH_EMOJI} ${WISHES[i]}` } } : { text: WISH_EMOJI, callback_data: `wish:${i}` },
  );
  const rows: WishButton[][] = [];
  for (let k = 0; k < buttons.length; k += WISH_PER_ROW) rows.push(buttons.slice(k, k + WISH_PER_ROW));
  return { inline_keyboard: rows };
}

export const wishPostText = (mode: WishMode) => (mode === "copy" ? WISH_TEXT_COPY : WISH_TEXT_POPUP);

/** Номер пожелания из кнопки «wish:<номер>» или null. */
export function parseWish(data: string | undefined): number | null {
  const m = /^wish:(\d{1,3})$/.exec(data ?? "");
  if (!m) return null;
  const i = Number(m[1]);
  return i < WISHES.length ? i : null;
}

/** Текст окошка (Telegram показывает до 200 символов). */
export const wishAlert = (i: number) => `${WISH_EMOJI} ${WISHES[i]}`.slice(0, 200);
export const WISH_CLOSED = "Подарки сейчас закрыты — загляни позже.";

const MODE_LABEL: Record<WishMode, string> = { popup: "пожелание в окошке", copy: "пожелание копируется" };
const b = (text: string, data: string): InlineButton => ({ text, callback_data: data });

/** Экран функции в админке бота. */
export function wishPanel(s: WishState): { text: string; keyboard: Keyboard } {
  return {
    text: [
      "<b>Подарки-пожелания</b> (тестовая функция)",
      "",
      "Пост с 20 подарками: нажал — получил пожелание. Публикуется в канал или группу, где бот — администратор.",
      "",
      `Сейчас: <b>${s.enabled ? "включено" : "выключено"}</b> · режим: ${MODE_LABEL[s.mode]}`,
      s.enabled ? "Выключишь — публиковать нельзя, а на нажатия в старых постах бот ответит, что подарки закрыты." : "Включи, чтобы публиковать и отвечать на нажатия.",
    ].join("\n"),
    keyboard: {
      inline_keyboard: [
        [b(s.enabled ? "Выключить" : "Включить", s.enabled ? "ad:wish:off" : "ad:wish:on"), b(s.mode === "popup" ? "Режим: копировать" : "Режим: окошко", "ad:wish:mode")],
        ...(s.enabled ? [[b("Предпросмотр мне", "ad:wish:test"), b("Отправить в канал или группу", "ad:wish:pick")]] : []),
        [b("Меню", "ad:menu")],
      ],
    },
  };
}

export interface WishTarget {
  chat_id: number;
  title: string | null;
  type: string;
  username: string | null;
}
const TYPE: Record<string, string> = { channel: "канал", group: "группа", supergroup: "группа" };

/** Куда отправить: чаты, где бот — администратор. */
export function wishTargets(rows: WishTarget[]): { text: string; keyboard: Keyboard } {
  return {
    text: rows.length
      ? "<b>Куда отправить подарки?</b>\nКаналы и группы, где бот — администратор."
      : "Бот пока не администратор ни в одном канале или группе. Добавь его администратором с правом публикации.",
    keyboard: {
      inline_keyboard: [
        ...rows.slice(0, 20).map((g) => [b(`${(g.title ?? String(g.chat_id)).slice(0, 40)} · ${TYPE[g.type] ?? g.type}`, `ad:wish:to:${g.chat_id}`)]),
        [b("Назад", "ad:wish")],
      ],
    },
  };
}

/** Подтверждение публикации. */
export function wishConfirm(t: WishTarget, mode: WishMode): { text: string; keyboard: Keyboard } {
  return {
    text: `Отправить пост с подарками в <b>${escapeHtml(t.title ?? String(t.chat_id))}</b>${t.username ? ` (@${escapeHtml(t.username)})` : ""}?\nРежим: ${MODE_LABEL[mode]}.`,
    keyboard: { inline_keyboard: [[b("Отправить", `ad:wish:go:${t.chat_id}`), b("Отмена", "ad:wish")]] },
  };
}
