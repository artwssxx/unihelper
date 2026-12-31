// uniMUNs в боте: список ближайших MUNов (/muns), карточка MUN, напоминания о дедлайне регистрации и о начале.
// Чистые функции — без сети и базы (Telegram и база — lib/server/tgMuns.ts). Без node:crypto и без значений из ./bot:
// munBotLink берёт и сайт (кнопка «Напоминание в Telegram»).
//
// Кнопки (callback_data — до 64 байт): mn:l — список, mn:c<id> — карточка, mn:d<id> / mn:e<id> — напоминание
// о дедлайне вкл/выкл, mn:s<id> / mn:t<id> — о начале вкл/выкл, mn:x<id> / mn:y<id> — «Отключить напоминание» под
// самим напоминанием (о дедлайне / о начале). ID MUN — [a-z0-9-] до 60 знаков: «mn:» + буква + id = не больше 64 байт.
//
// Напоминания (по дате Ташкента): дедлайн — за 3 дня (этап d3: осталось 2–3 дня) и за день (d1); в день дедлайна (d0) —
// только если напоминание за день не приходило (подписался позже). Начало — за 3 дня (s3) и за день (s1).
// В sent — ключи «этап:дата»: дата сменилась — напоминания считаются по новой дате. Подписка внутри этапа отмечает
// его как «~этап:дата» (карточку человек только что видел) — следующий этап придёт в срок.

import { daysUntil, munApplyPath, munDates, munListLines, munUrl, priceLabel, regState, tashkentToday, upcomingMuns, type MunItem } from "@/lib/muns";
import type { InlineButton, Keyboard } from "./bot";
import { safePath } from "./client";

export const MUN_LIST_MAX = 15;
export const MUNS_START = "muns";
export type MunRemindKind = "deadline" | "start";
export const MUN_REMIND_KINDS: MunRemindKind[] = ["deadline", "start"];
/** Сколько напоминаний (MUN × вид) на человека — защита от бесконечных подписок. */
export const MUN_REMIND_MAX = 40;

const ID = /^[a-z0-9-]{1,60}$/;
export const isMunId = (id: string | null | undefined): id is string => Boolean(id && ID.test(id));

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// ── Ссылки ──

/** Параметр /start для карточки MUN: «mun_<id>» (лимит Telegram — 64 знака, только A–Z a–z 0–9 _ -). null — не влезает. */
export function munStartArg(id: string): string | null {
  const arg = `mun_${id}`;
  return isMunId(id) && arg.length <= 64 ? arg : null;
}

/** Ссылка на MUN в боте: /start mun_<id> открывает карточку с напоминаниями. Неподходящий id — общий список MUNов. */
export function munBotLink(bot: string, id: string): string {
  return `https://t.me/${bot.replace(/^@/, "")}?start=${munStartArg(id) ?? MUNS_START}`;
}

/** ID MUN из параметра /start: «mun_<id>». */
export function munIdFromStart(arg: string | null | undefined): string | null {
  const m = arg?.trim().match(/^mun_([a-z0-9-]{1,60})$/);
  return m ? m[1] : null;
}

/** Мини-приложение (вход через Telegram сам) с нужной страницей сайта — как appUrl в ./bot, но без node:crypto. */
const tgAppUrl = (site: string, to: string) => `${site.replace(/\/$/, "")}/tg?to=${encodeURIComponent(safePath(to))}`;

// ── Кнопки ──

export type MunAction =
  | { op: "list" }
  | { op: "card"; id: string }
  | { op: "remind"; id: string; kind: MunRemindKind; on: boolean; from: "card" | "note" };

const REMIND_OPS: Record<string, { kind: MunRemindKind; on: boolean; from: "card" | "note" }> = {
  d: { kind: "deadline", on: true, from: "card" },
  e: { kind: "deadline", on: false, from: "card" },
  s: { kind: "start", on: true, from: "card" },
  t: { kind: "start", on: false, from: "card" },
  x: { kind: "deadline", on: false, from: "note" },
  y: { kind: "start", on: false, from: "note" },
};

/** callback_data для действия; null — не влезает в 64 байта (тогда кнопку не показываем или даём ссылку). */
export function munCallback(a: MunAction): string | null {
  if (a.op === "list") return "mn:l";
  if (!isMunId(a.id)) return null;
  const op = a.op === "card" ? "c" : Object.entries(REMIND_OPS).find(([, v]) => v.kind === a.kind && v.on === a.on && v.from === a.from)?.[0];
  if (!op) return null;
  const data = `mn:${op}${a.id}`;
  return data.length <= 64 ? data : null; // id — только латиница, цифры и дефис: знак = байт
}

export function parseMunCallback(data: string | null | undefined): MunAction | null {
  if (data === "mn:l") return { op: "list" };
  const m = data?.match(/^mn:([a-z])([a-z0-9-]{1,60})$/);
  if (!m) return null;
  const [, op, id] = m;
  if (op === "c") return { op: "card", id };
  const r = REMIND_OPS[op];
  return r ? { op: "remind", id, ...r } : null;
}

// ── Подписи ──

/** «1 день», «3 дня», «12 дней». */
export function daysRu(n: number): string {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  const w = a > 10 && a < 20 ? "дней" : b === 1 ? "день" : b >= 2 && b <= 4 ? "дня" : "дней";
  return `${n} ${w}`;
}
const leftRu = (n: number) => `${n % 10 === 1 && n % 100 !== 11 ? "остался" : "осталось"} ${daysRu(n)}`;

/** Один день словами: «5 февраля 2027». */
const dayLabel = (iso: string) => munDates({ startDate: iso, endDate: iso });

/** Где: «Ташкент, Lyceum №1», «Онлайн», «Ташкент + онлайн»; пусто — не сообщили. */
export function munPlace(m: Pick<MunItem, "city" | "venue" | "format">): string {
  const place = [m.city, m.venue].map((s) => s.trim()).filter(Boolean).join(", ");
  if (m.format === "online") return "Онлайн";
  if (m.format === "hybrid") return place ? `${place} + онлайн` : "Очно и онлайн";
  return place;
}

/** Строка о регистрации: сколько дней до дедлайна, «сегодня последний день», «прошёл», MUN прошёл. */
export function regLine(m: MunItem, today = tashkentToday()): string {
  const st = regState(m, today);
  if (st.kind === "past") return "MUN уже прошёл";
  const dl = m.regDeadline ? dayLabel(m.regDeadline) : "";
  if (st.kind === "closed") return `Регистрация закрыта: дедлайн ${dl} прошёл`;
  if (st.kind === "open") {
    if (st.daysLeft === null) return "Регистрация открыта, дедлайн уточняется";
    if (st.daysLeft === 0) return `Регистрация: до ${dl} — сегодня последний день`;
    return `Регистрация: до ${dl} — ${leftRu(st.daysLeft)}`;
  }
  return "Регистрация: дедлайн уточняется";
}

/** Кнопка «Подать заявку»: через UniHelper (ивент с формой — в мини-приложении или ссылкой) или на сайте организатора. */
export function applyButton(m: MunItem, site: string, today = tashkentToday(), mode: "webapp" | "url" = "webapp"): InlineButton | null {
  const st = regState(m, today);
  if (st.kind === "closed" || st.kind === "past") return null;
  if (m.eventId) {
    const path = munApplyPath(m.eventId);
    return mode === "webapp" ? { text: "Подать заявку", web_app: { url: tgAppUrl(site, path) } } : { text: "Подать заявку", url: `${site.replace(/\/$/, "")}${path}` };
  }
  return m.regUrl ? { text: "Подать заявку", url: m.regUrl } : null;
}

// ── Список ──

/**
 * Ближайшие MUNы строками «Название — дата — цена» (название — ссылка на страницу MUN), не больше 15.
 * В личке — кнопки с номерами (карточка с напоминаниями), в группе — только ссылки (web_app и карточки там не нужны).
 */
export function munsListMessage(all: MunItem[], base: string, opts: { today?: string; chat?: "private" | "group"; bot?: string } = {}): { text: string; keyboard: Keyboard; count: number } {
  const today = opts.today ?? tashkentToday();
  const group = opts.chat === "group";
  const list = upcomingMuns(all, today);
  const shown = list.slice(0, MUN_LIST_MAX);
  const head = "<b>Ближайшие MUNы — uniMUNs</b>";
  const site = `<a href="${esc(base)}">uniMUNs</a>`;
  const bot = opts.bot?.replace(/^@/, "");
  if (!shown.length) {
    return {
      text: [head, "", `Пока MUNов нет — загляни позже: ${site}.`].join("\n"),
      keyboard: { inline_keyboard: [[{ text: "Открыть uniMUNs", url: base }]] },
      count: 0,
    };
  }
  const more = list.length - shown.length;
  const text = [
    head,
    "",
    ...munListLines(shown, base),
    ...(more > 0 ? [`…и ещё ${more} — на сайте.`] : []),
    "",
    ...(group ? [] : ["Нажми номер — откроется карточка MUN: заявка и напоминания о дедлайне."]),
    `Весь список, комитеты и чеиры — ${site}.`,
  ].join("\n");
  const rows: InlineButton[][] = [];
  if (group) {
    rows.push([{ text: "Все MUNы", url: base }, ...(bot ? [{ text: "Напоминания в боте", url: `https://t.me/${bot}?start=${MUNS_START}` }] : [])]);
  } else {
    const nums: InlineButton[] = shown.map((m, i) => {
      const data = munCallback({ op: "card", id: m.id });
      return data ? { text: String(i + 1), callback_data: data } : { text: String(i + 1), url: munUrl(base, m.id) };
    });
    for (let i = 0; i < nums.length; i += 5) rows.push(nums.slice(i, i + 5));
    rows.push([{ text: "Все MUNы на сайте", url: base }]);
  }
  return { text, keyboard: { inline_keyboard: rows }, count: list.length };
}

// ── Напоминания: когда и что ──

export const reminderDate = (kind: MunRemindKind, m: Pick<MunItem, "regDeadline" | "startDate">) => (kind === "deadline" ? m.regDeadline : m.startDate);

const ended = (m: Pick<MunItem, "startDate" | "endDate">, today: string) => {
  const left = daysUntil(m.endDate ?? m.startDate, today);
  return left !== null && left < 0;
};

/** Можно ли включить напоминание: дата впереди (или ещё не объявлена — напомню, когда появится), MUN не прошёл. */
export function canRemind(kind: MunRemindKind, m: MunItem, today = tashkentToday()): boolean {
  if (ended(m, today)) return false;
  const left = daysUntil(reminderDate(kind, m), today);
  // Внутри последнего этапа напоминать уже не о чем — карточка сама говорит «сегодня последний день» или даты:
  // о дедлайне — с подпиской за день придёт напоминание в день дедлайна; о начале — подписка не позже чем за 2 дня.
  return left === null || left >= (kind === "deadline" ? 1 : 2);
}

/** Этап по числу оставшихся дней: дедлайн — d3 (2–3 дня), d1, d0; начало — s3 (2–3 дня), s1. */
export function remindStage(kind: MunRemindKind, left: number): string | null {
  const p = kind === "deadline" ? "d" : "s";
  if (left === 2 || left === 3) return `${p}3`;
  if (left === 1) return `${p}1`;
  if (left === 0 && kind === "deadline") return "d0";
  return null;
}

const has = (sent: readonly string[], stage: string, date: string) => sent.includes(`${stage}:${date}`) || sent.includes(`~${stage}:${date}`);

/** Какое напоминание пора слать сейчас (ключ для sent) — или null. В день дедлайна — только если за день не приходило. */
export function dueReminder(kind: MunRemindKind, date: string | null, sent: readonly string[], today = tashkentToday()): { key: string; left: number } | null {
  const left = daysUntil(date, today);
  if (left === null || !date) return null;
  const stage = remindStage(kind, left);
  if (!stage || has(sent, stage, date)) return null;
  if (stage === "d0" && sent.includes(`d1:${date}`)) return null;
  return { key: `${stage}:${date}`, left };
}

/** Подписка внутри этапа: этот этап отмечаем пропущенным («~»), следующий придёт в срок. */
export function seenOnSubscribe(kind: MunRemindKind, date: string | null, today = tashkentToday()): string[] {
  const left = daysUntil(date, today);
  const stage = left === null || !date ? null : remindStage(kind, left);
  return stage ? [`~${stage}:${date}`] : [];
}

/** sent после отправки: ключи прежних дат убираем (то же делает mun_reminder_claim в базе). */
export function withSent(sent: readonly string[], key: string, date: string): string[] {
  return [...sent.filter((k) => k.endsWith(`:${date}`) && k !== key), key];
}

export type ReminderPlan = { do: "send"; key: string; date: string; left: number } | { do: "drop" } | null;

/**
 * Что делать с подпиской в тике: слать (ключ), удалить (MUN прошёл) или ждать (null). MUN не найден или скрыт —
 * ждём: при сбое чтения контента список пуст, и подписки нельзя терять.
 */
export function planReminder(kind: MunRemindKind, sent: readonly string[], m: MunItem | undefined, today = tashkentToday()): ReminderPlan {
  if (!m || !m.published) return null;
  if (ended(m, today)) return { do: "drop" };
  const date = reminderDate(kind, m);
  const due = date ? dueReminder(kind, date, sent, today) : null;
  return due && date ? { do: "send", key: due.key, date, left: due.left } : null;
}

/** Напоминания шлём днём по Ташкенту (8:00–22:00), а не ночью после случайного обновления бота. */
export function munRemindHour(now = new Date()): boolean {
  const h = (now.getUTCHours() + 5) % 24;
  return h >= 8 && h < 22;
}

/** Ответ на нажатие «Напомнить…» (всплывающая подсказка, до 200 знаков). */
export function remindOnText(kind: MunRemindKind, m: MunItem, today = tashkentToday()): string {
  const left = daysUntil(reminderDate(kind, m), today);
  if (kind === "deadline") {
    if (left === null) return "Включено. Напомню за 3 дня и за день до дедлайна регистрации, когда организатор его объявит.";
    if (left >= 4) return "Включено. Напомню за 3 дня и за день до дедлайна регистрации.";
    if (left >= 2) return "Включено. Напомню за день до дедлайна регистрации.";
    return "Включено. Напомню в день дедлайна регистрации.";
  }
  if (left === null) return "Включено. Напомню за 3 дня и за день до начала, когда появятся даты.";
  if (left >= 4) return "Включено. Напомню за 3 дня и за день до начала.";
  return "Включено. Напомню за день до начала.";
}

// ── Карточка ──

export type MunSubs = Record<MunRemindKind, boolean>;

/** Карточка MUN в личке: даты, место, цена, регистрация, комитеты; кнопки заявки, сайта и напоминаний. */
export function munCardMessage(m: MunItem, o: { site: string; base: string; subs: MunSubs; today?: string; fromList?: boolean }): { text: string; keyboard: Keyboard } {
  const today = o.today ?? tashkentToday();
  const url = munUrl(o.base, m.id);
  const sub = [m.shortName, m.edition].map((s) => s.trim()).filter(Boolean).join(" · ");
  const place = munPlace(m);
  const comm = m.committees.map((c) => c.name.trim()).filter(Boolean);
  const kinds = MUN_REMIND_KINDS.filter((k) => o.subs[k] || canRemind(k, m, today));
  const state = (k: MunRemindKind) => `${k === "deadline" ? "о дедлайне" : "о начале"} — ${o.subs[k] ? "включено" : "выключено"}`;
  const text = [
    `<b>${esc(m.name)}</b>`,
    ...(sub ? [esc(sub)] : []),
    "",
    `Даты: ${esc(munDates(m))}`,
    ...(place ? [`Место: ${esc(place)}`] : []),
    `Цена: ${esc(priceLabel(m))}`,
    esc(regLine(m, today)),
    ...(comm.length ? [`Комитеты (${comm.length}): ${esc(comm.slice(0, 6).join(", "))}${comm.length > 6 ? "…" : ""}`] : []),
    ...(m.organizer.trim() ? [`Организатор: ${esc(m.organizer.trim())}`] : []),
    ...(m.language.trim() ? [`Язык: ${esc(m.language.trim())}`] : []),
    ...(kinds.length ? ["", `Напоминания: ${kinds.map(state).join(", ")}`] : []),
    "",
    `Подробнее — <a href="${esc(url)}">страница MUN на uniMUNs</a>`,
  ].join("\n");

  const rows: InlineButton[][] = [];
  const apply = applyButton(m, o.site, today, "webapp");
  const top = [...(apply ? [apply] : []), ...(m.website ? [{ text: "Сайт организатора", url: m.website }] : [])];
  if (top.length) rows.push(top);
  rows.push([{ text: "Страница MUN", url }]);
  for (const k of kinds) {
    const on = o.subs[k];
    const data = munCallback({ op: "remind", id: m.id, kind: k, on: !on, from: "card" });
    if (!data) continue;
    const label = k === "deadline" ? (on ? "Не напоминать о дедлайне" : "Напомнить о дедлайне регистрации") : on ? "Не напоминать о начале" : "Напомнить о начале";
    rows.push([{ text: label, callback_data: data }]);
  }
  rows.push([{ text: o.fromList === false ? "Все MUNы" : "Назад к списку", callback_data: "mn:l" }]);
  return { text, keyboard: { inline_keyboard: rows } };
}

// ── Напоминание ──

/** Кнопки напоминания: заявка (о дедлайне), страница MUN и «Отключить напоминание»; отключили — «Карточка MUN». */
export function munReminderKeyboard(m: MunItem, kind: MunRemindKind, o: { site: string; base: string; active?: boolean; today?: string }): Keyboard {
  const rows: InlineButton[][] = [];
  const apply = kind === "deadline" ? applyButton(m, o.site, o.today ?? tashkentToday(), "webapp") : null;
  rows.push([...(apply ? [apply] : []), { text: "Страница MUN", url: munUrl(o.base, m.id) }]);
  const data = o.active === false ? munCallback({ op: "card", id: m.id }) : munCallback({ op: "remind", id: m.id, kind, on: false, from: "note" });
  if (data) rows.push([{ text: o.active === false ? "Карточка MUN" : "Отключить напоминание", callback_data: data }]);
  return { inline_keyboard: rows };
}

/** Напоминание: сколько осталось, название-ссылка, даты, место, цена; кнопки — munReminderKeyboard. */
export function munReminderMessage(m: MunItem, kind: MunRemindKind, left: number, o: { site: string; base: string; today?: string }): { text: string; keyboard: Keyboard } {
  const url = munUrl(o.base, m.id);
  const head =
    kind === "deadline"
      ? left <= 0 ? "Сегодня — последний день регистрации" : left === 1 ? "Завтра — дедлайн регистрации" : `Через ${daysRu(left)} — дедлайн регистрации`
      : left <= 1 ? "Завтра начинается MUN" : `Через ${daysRu(left)} начинается MUN`;
  const place = munPlace(m);
  const text = [
    `<b>${head}</b>`,
    `<a href="${esc(url)}">${esc(m.name)}</a>`,
    ...(kind === "deadline" && m.regDeadline ? [`Регистрация до ${esc(dayLabel(m.regDeadline))}`] : []),
    `${kind === "deadline" ? "Даты MUN" : "Даты"}: ${esc(munDates(m))}`,
    ...(place ? [`Место: ${esc(place)}`] : []),
    `Цена: ${esc(priceLabel(m))}`,
    "",
    "Это напоминание uniMUNs. Отключить — кнопкой ниже.",
  ].join("\n");
  return { text, keyboard: munReminderKeyboard(m, kind, { ...o, active: true }) };
}
