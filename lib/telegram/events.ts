// Ивенты в боте для учеников: лента, карточка ивента, подписка на новые по направлениям. Чистые функции — без сети и базы.
// Кнопки: ev:l:<страница>:<a|m> — лента (все или мои направления), ev:o:<id> — карточка, ev:r:<id> / ev:R:<id> — запись
// и подтверждение, ev:t:<id> — билет, ev:c:<id> — отмена записи, ev:s:<тег|any|done|off> — подписка, ev:sub — настроить подписку.

import { EVENT_TAG_LABEL, FORMAT_LABEL, eventDescription, eventFormat, tagName, typeName, whenText, type EventItem } from "@/lib/content/events";
import { eventBotLink, eventJoinPath } from "@/lib/eventLinks";
import { appUrl, escapeHtml, type InlineButton, type Keyboard } from "./bot";

export const PAGE = 5;
export type Feed = "a" | "m";
/** Направления для подписки (без «Для всех» — это кнопка «Все направления»). */
export const SUB_TAGS: [string, string][] = Object.entries(EVENT_TAG_LABEL).filter(([k]) => k !== "any");

const low = (s: string) => s.toLowerCase().replace(/ё/g, "е");
/**
 * Подходит ли ивент подписке: «все направления» — любой; ивент «для всех» — любому подписчику;
 * иначе — общее направление (свои направления сравниваем без регистра).
 */
export function matchesSub(eventTags: string[], sub: string[] | null | undefined): boolean {
  if (!sub?.length) return false;
  if (sub.includes("any") || !eventTags.length || eventTags.includes("any")) return true;
  const s = new Set(sub.map(low));
  return eventTags.some((t) => s.has(low(t)));
}

/** Лента в боте: по направлениям подписки («мои») или все. */
export const feedOf = (events: EventItem[], feed: Feed, sub: string[] | null | undefined) =>
  feed === "m" && sub?.length && !sub.includes("any") ? events.filter((e) => matchesSub(e.tags, sub)) : events;

const line = (e: EventItem, n: number) => {
  const f = eventFormat(e);
  const where = f === "online" ? "онлайн" : f === "hybrid" ? `${e.location} + онлайн` : e.location;
  return `${n}. <b>${escapeHtml(e.title)}</b>\n    ${escapeHtml(whenText(e))} · ${escapeHtml(where)}`;
};

/** Страница ленты: список и кнопки с номерами, листание, переключатель «мои / все», подписка. */
export function listMessage(all: EventItem[], page: number, feed: Feed, sub: string[] | null | undefined, site: string): { text: string; keyboard: Keyboard } {
  const items = feedOf(all, feed, sub);
  const pages = Math.max(1, Math.ceil(items.length / PAGE));
  const p = Math.min(Math.max(0, page), pages - 1);
  const slice = items.slice(p * PAGE, p * PAGE + PAGE);
  const mine = feed === "m" && sub?.length && !sub.includes("any");
  const head = mine ? `<b>Ивенты по твоим направлениям</b> (${items.length})` : `<b>Ближайшие ивенты</b> (${items.length})`;
  const text = slice.length
    ? [head, "", ...slice.map((e, i) => line(e, p * PAGE + i + 1)), "", "Нажми номер — откроется ивент с кнопкой записи."].join("\n")
    : mine
    ? "По твоим направлениям ивентов пока нет. Посмотри все или выбери другие направления."
    : "Предстоящих ивентов пока нет. Подпишись — пришлю, как только появятся.";
  const rows: InlineButton[][] = [];
  if (slice.length) rows.push(slice.map((e, i) => ({ text: String(p * PAGE + i + 1), callback_data: `ev:o:${e.id}` })));
  if (pages > 1) {
    rows.push([
      ...(p > 0 ? [{ text: "Назад", callback_data: `ev:l:${p - 1}:${feed}` }] : []),
      { text: `${p + 1} из ${pages}`, callback_data: "ev:noop" },
      ...(p < pages - 1 ? [{ text: "Дальше", callback_data: `ev:l:${p + 1}:${feed}` }] : []),
    ]);
  }
  if (sub?.length && !sub.includes("any")) rows.push([mine ? { text: "Показать все ивенты", callback_data: "ev:l:0:a" } : { text: "Только мои направления", callback_data: "ev:l:0:m" }]);
  rows.push([{ text: sub?.length ? "Подписка на новые ивенты" : "Присылать новые ивенты", callback_data: "ev:sub" }]);
  rows.push([{ text: "Открыть на сайте", web_app: { url: appUrl(site, "/events") } }]);
  return { text, keyboard: { inline_keyboard: rows } };
}

/** linked — аккаунт UniHelper привязан к Telegram, profile — анкета заполнена (без неё запись недоступна, как на сайте). */
export type RegState = { linked: boolean; profile?: boolean; status: "registered" | "waitlist" | "cancelled" | "attended" | null; full: boolean };

/** Карточка ивента: описание на языке пользователя, кнопки по способу записи. */
export function cardMessage(e: EventItem, reg: RegState, site: string, lang = "ru", back?: { page: number; feed: Feed }, bot?: string): { text: string; keyboard: Keyboard; cover: string | null } {
  const ready = reg.linked && reg.profile !== false;
  // Без аккаунта или анкеты: сначала регистрация в мини-приложении (вход через Telegram + анкета), потом сразу запись.
  const needSignup = e.registrationMode !== "external" && !ready && reg.status == null;
  const f = eventFormat(e);
  const tags = e.tags.filter((t) => t !== "any").map(tagName);
  const desc = eventDescription(e, lang).trim();
  const text = [
    `<b>${escapeHtml(e.title)}</b>`,
    `${escapeHtml(typeName(e))} · ${escapeHtml(whenText(e))}`,
    `${FORMAT_LABEL[f]}${f !== "online" ? ` · ${escapeHtml(e.location)}` : ""}`,
    `Организатор: ${escapeHtml(e.organizer)}`,
    ...(tags.length ? [`Направления: ${escapeHtml(tags.join(", "))}`] : []),
    ...(reg.status === "registered" ? ["", "<b>Ты записан(а).</b> Билет с QR — кнопкой ниже."] : reg.status === "waitlist" ? ["", "<b>Ты в листе ожидания.</b>"] : reg.status === "attended" ? ["", "<b>Участие подтверждено организатором.</b>"] : []),
    ...(needSignup
      ? ["", reg.linked
        ? "Чтобы записаться, осталась короткая анкета (3 минуты) — после неё сразу откроется запись."
        : "Чтобы записаться, нужен аккаунт UniHelper: вход через Telegram в одно касание и короткая анкета — после неё сразу откроется запись."]
      : []),
    "",
    escapeHtml(desc.length > 700 ? `${desc.slice(0, 700)}…` : desc),
  ].join("\n");
  const rows: InlineButton[][] = [];
  const onSite = { text: "Подробнее на сайте", web_app: { url: appUrl(site, `/events#${e.id}`) } };
  const join = { web_app: { url: appUrl(site, eventJoinPath(e.id)) } };
  if (e.registrationMode === "external" && e.externalUrl) rows.push([{ text: "Регистрация у организатора", url: e.externalUrl }]);
  else if (needSignup) rows.push([{ text: reg.linked ? "Заполнить анкету и записаться" : "Зарегистрироваться и записаться", ...join }]);
  else if (e.registrationMode === "application") rows.push([{ text: "Подать заявку", ...join }]);
  else if (e.registrationMode === "unihelper") {
    if (reg.status === "registered" || reg.status === "waitlist") rows.push([{ text: "Мой билет", callback_data: `ev:t:${e.id}` }, { text: "Отменить запись", callback_data: `ev:c:${e.id}` }]);
    else if (reg.status !== "attended") rows.push([{ text: reg.full ? "В лист ожидания" : "Записаться", callback_data: `ev:r:${e.id}` }]);
  }
  rows.push([onSite]);
  if (bot) rows.push([{ text: "Поделиться ивентом", url: `https://t.me/share/url?url=${encodeURIComponent(eventBotLink(bot, e.id))}&text=${encodeURIComponent(e.title)}` }]);
  if (back) rows.push([{ text: "К списку", callback_data: `ev:l:${back.page}:${back.feed}` }]);
  return { text, keyboard: { inline_keyboard: rows }, cover: e.cover ?? null };
}

/** Подтверждение записи: что увидит организатор. */
export function confirmMessage(e: EventItem, full: boolean): { text: string; keyboard: Keyboard } {
  return {
    text: [
      `${full ? "Мест нет — встать в лист ожидания" : "Записаться"} на «<b>${escapeHtml(e.title)}</b>»?`,
      "",
      `Организатор «${escapeHtml(e.organizer)}» увидит твоё имя из профиля UniHelper. Отменить запись можно в любой момент.`,
    ].join("\n"),
    keyboard: { inline_keyboard: [[{ text: full ? "Да, в лист ожидания" : "Да, записаться", callback_data: `ev:R:${e.id}` }, { text: "Нет", callback_data: "ev:noop" }]] },
  };
}

/** Подписка: направления с отметками, «все», «готово», «не присылать». */
export function subMessage(sub: string[] | null | undefined, custom: string[] = []): { text: string; keyboard: Keyboard } {
  const sel = sub ?? [];
  const all = sel.includes("any");
  const btn = ([k, l]: [string, string]): InlineButton => ({ text: `${!all && sel.includes(k) ? "✓ " : ""}${l}`, callback_data: `ev:s:${k}` });
  const rows: InlineButton[][] = [];
  for (let i = 0; i < SUB_TAGS.length; i += 3) rows.push(SUB_TAGS.slice(i, i + 3).map(btn));
  rows.push([{ text: `${all ? "✓ " : ""}Все направления`, callback_data: "ev:s:any" }]);
  rows.push([{ text: "Готово", callback_data: "ev:s:done" }, ...(sel.length ? [{ text: "Не присылать", callback_data: "ev:s:off" }] : [])]);
  const chosen = all ? "все направления" : sel.map(tagName).join(", ");
  return {
    text: [
      "<b>Новые ивенты в Telegram</b>",
      "Отметь направления — пришлю ивент, как только его опубликуют. Ивенты «для всех» приходят при любой подписке.",
      "",
      sel.length ? `Сейчас: <b>${escapeHtml(chosen)}</b>` : "Сейчас: <b>не присылаю</b>",
      ...(custom.length ? ["", `По анкете тебе подходят: ${escapeHtml(custom.map(tagName).join(", "))}.`] : []),
    ].join("\n"),
    keyboard: { inline_keyboard: rows },
  };
}

/** Нажатие на направление: «все» и отдельные направления взаимоисключают друг друга. */
export function toggleSub(sub: string[] | null | undefined, tag: string): string[] {
  const cur = (sub ?? []).filter((t) => t !== "any");
  if (tag === "any") return (sub ?? []).includes("any") ? [] : ["any"];
  return cur.includes(tag) ? cur.filter((t) => t !== tag) : [...cur, tag];
}

/** Уведомление о новом ивенте подписчику. */
export function announceMessage(e: EventItem, site: string, lang = "ru", bot?: string): { text: string; keyboard: Keyboard; cover: string | null } {
  const card = cardMessage(e, { linked: true, status: null, full: false }, site, lang, undefined, bot);
  return {
    text: `<b>Новый ивент</b> по твоей подписке\n\n${card.text}`,
    keyboard: { inline_keyboard: [...card.keyboard.inline_keyboard, [{ text: "Настроить подписку", callback_data: "ev:sub" }]] },
    cover: card.cover,
  };
}

/** Язык описания по языку Telegram пользователя. */
export const tgLang = (code: string | undefined) => (code?.startsWith("uz") ? "uz" : code?.startsWith("en") ? "en" : "ru");
