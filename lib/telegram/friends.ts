// Друзья в боте: ссылка «добавь меня в друзья» (/start fr_<код>) и приглашение друга на ивент.
// Тексты и кнопки — чистые функции с тестами; отправка — lib/server/tgFriends.ts и lib/server/friends.ts.

import { eventJoinPath } from "@/lib/eventLinks";
import { friendsPath } from "@/lib/friends";
import { appUrl, escapeHtml, type Keyboard } from "./bot";

/** Кто-то открыл ссылку друга: имя (как в карточке комьюнити) и кнопка в мини-приложение — вход, анкета, «Добавить». */
export function friendInviteMessage(name: string | null, code: string, site: string): { text: string; keyboard: Keyboard } {
  const who = name ? `<b>${escapeHtml(name)}</b> зовёт тебя в друзья` : "Тебя зовут в друзья";
  return {
    text: `${who} в UniHelper.\n\nДрузья видят, на какие ивенты вы идёте, и могут звать друг друга на олимпиады, MUN и хакатоны. Переписка — внутри UniHelper, телефоны и адреса не показываются.`,
    keyboard: { inline_keyboard: [[{ text: "Открыть и добавить в друзья", web_app: { url: appUrl(site, friendsPath(code)) } }]] },
  };
}

export const FRIEND_LINK_GONE = "Эта ссылка больше не работает: её сменили или удалили. Попроси друга прислать новую — она в разделе «Друзья».";
export const FRIEND_LINK_SELF = "Это твоя ссылка для друзей. Отправь её однокласснику — он откроет её и добавит тебя в друзья.";

/** Приглашение на ивент от друга: кто зовёт, название и когда; кнопка — запись на ивент в мини-приложении. */
export function eventInviteMessage(from: string, e: { id: string; title: string }, when: string, site: string): { text: string; keyboard: Keyboard } {
  return {
    text: `<b>${escapeHtml(from)}</b> зовёт тебя на ивент «${escapeHtml(e.title)}»${when ? `\n${escapeHtml(when)}` : ""}\n\nОткрой карточку — там описание и запись.`,
    keyboard: { inline_keyboard: [[{ text: "Открыть ивент", web_app: { url: appUrl(site, eventJoinPath(e.id)) } }]] },
  };
}
