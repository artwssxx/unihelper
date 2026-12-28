// Админка в боте (для администраторов из bot_staff): пользователи, рассылка, группы, розыгрыши, настройки бота.
// Тексты и кнопки — чистые функции (с тестами в adminPanel.test.ts). Кнопки: ad:<действие>[:аргументы].

import { escapeHtml, type InlineButton, type Keyboard } from "./bot";

const TZ = 5 * 3600_000;
const MONTHS = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
/** «7 дек 2026» / «7 дек, 18:05» по Ташкенту. */
export function fmtDate(iso: string | null | undefined, withTime = false): string {
  if (!iso || Number.isNaN(Date.parse(iso))) return "—";
  const t = new Date(Date.parse(iso) + TZ);
  const d = `${t.getUTCDate()} ${MONTHS[t.getUTCMonth()]}`;
  return withTime ? `${d}, ${t.toISOString().slice(11, 16)}` : `${d} ${t.getUTCFullYear()}`;
}

export const btn = (text: string, data: string): InlineButton => ({ text, callback_data: data });

export function adminMenuRows(): InlineButton[][] {
  return [
    [btn("Пользователи", "ad:users"), btn("Рассылка", "ad:bc")],
    [btn("Группы и каналы", "ad:groups"), btn("Розыгрыши", "ad:gws")],
    [btn("Статистика", "st:stats"), btn("Оплаты Pro", "st:pays")],
    [btn("Жалобы", "st:reports"), btn("Команда", "st:team")],
    [btn("Подарки-пожелания", "ad:wish"), btn("Настройки бота", "ad:setup")],
  ];
}

// ── Пользователи ──

export type UserFilter = "new" | "pro" | "tg" | "active";
export const FILTER_LABEL: Record<UserFilter, string> = { new: "Последние", pro: "Pro", tg: "С Telegram", active: "Активные за неделю" };

export interface Overview { total: number | null; withTg: number; pro: number; active7: number; active1: number; contacts: number; groups: number; giveaways: number }
export function usersOverview(o: Overview): { text: string; keyboard: Keyboard } {
  return {
    text: [
      "<b>Пользователи</b>",
      `Аккаунтов: ${o.total ?? "—"} · с Telegram: ${o.withTg} · Pro: ${o.pro}`,
      `Активны за сутки: ${o.active1} · за неделю: ${o.active7}`,
      `Писали боту: ${o.contacts} · групп и каналов: ${o.groups} · идёт розыгрышей: ${o.giveaways}`,
      "",
      "Найти — по @username, имени, Telegram ID или почте.",
    ].join("\n"),
    keyboard: {
      inline_keyboard: [
        [btn(FILTER_LABEL.new, "ad:ul:new:0"), btn(FILTER_LABEL.pro, "ad:ul:pro:0")],
        [btn(FILTER_LABEL.tg, "ad:ul:tg:0"), btn(FILTER_LABEL.active, "ad:ul:active:0")],
        [btn("Найти", "ad:find"), btn("Меню", "ad:menu")],
      ],
    },
  };
}

export interface UserRow {
  user_id: string;
  display_name: string | null;
  telegram_username: string | null;
  telegram_id: number | null;
  plan: string;
  plan_expires_at: string | null;
  updated_at: string;
  grade?: number | null;
  city?: string | null;
}
const isPro = (u: Pick<UserRow, "plan" | "plan_expires_at">, now = Date.now()) => u.plan === "pro" && (!u.plan_expires_at || Date.parse(u.plan_expires_at) > now);
const gradeLabel = (g: number | null | undefined) => (g == null ? null : g <= 11 ? `${g} кл.` : `${g - 11} курс`);
const nameOfUser = (u: Pick<UserRow, "display_name" | "telegram_username" | "user_id">) => escapeHtml((u.display_name || (u.telegram_username ? `@${u.telegram_username}` : "") || `id ${u.user_id.slice(0, 8)}`).slice(0, 40));

export const PAGE_SIZE = 8;
/** Страница списка: строки и кнопки с номерами (карточка), листание. */
export function userList(rows: UserRow[], filter: UserFilter | "find", page: number, more: boolean, title?: string): { text: string; keyboard: Keyboard } {
  const head = `<b>${title ?? (filter === "find" ? "Найдено" : FILTER_LABEL[filter])}</b>${page ? ` · стр. ${page + 1}` : ""}`;
  const lines = rows.map((u, i) => {
    const bits = [u.telegram_username ? `@${escapeHtml(u.telegram_username)}` : null, isPro(u) ? "Pro" : null, gradeLabel(u.grade), u.city ? escapeHtml(u.city) : null, `был ${fmtDate(u.updated_at)}`].filter(Boolean);
    return `${page * PAGE_SIZE + i + 1}. <b>${nameOfUser(u)}</b> · ${bits.join(" · ")}`;
  });
  const nums: InlineButton[][] = [];
  for (let i = 0; i < rows.length; i += 4) nums.push(rows.slice(i, i + 4).map((u, j) => btn(String(page * PAGE_SIZE + i + j + 1), `ad:u:${u.user_id}`)));
  const navRow: InlineButton[] = [];
  if (filter !== "find" && page > 0) navRow.push(btn("Назад", `ad:ul:${filter}:${page - 1}`));
  if (filter !== "find" && more) navRow.push(btn("Дальше", `ad:ul:${filter}:${page + 1}`));
  return {
    text: [head, "", ...(lines.length ? lines : ["Никого не нашлось."])].join("\n"),
    keyboard: { inline_keyboard: [...nums, ...(navRow.length ? [navRow] : []), [btn("Найти", "ad:find"), btn("Пользователи", "ad:users")]] },
  };
}

export interface UserCard extends UserRow {
  email: string | null;
  created_at: string | null;
  last_sign_in_at: string | null;
  plan_source: string | null;
  tg_notify: boolean;
  tg_diary_remind: boolean;
  coins: number;
  data: Record<string, unknown>;
}
const SOURCE_LABEL: Record<string, string> = { paid: "оплата", coins: "за монеты", admin: "от команды", test: "тест" };
type ProfileLite = { grade?: number; city?: string; major?: string; majors?: string[]; targetCountries?: string[]; gpa?: number | null; gpaScale?: number; ielts?: number | null; sat?: number | null };

/** Карточка пользователя: аккаунт, тариф, анкета, прогресс, монеты и кнопки действий. */
export function userCardMessage(u: UserCard, now = Date.now()): { text: string; keyboard: Keyboard } {
  const d = u.data ?? {};
  const p = (d.profile ?? null) as ProfileLite | null;
  const count = (k: string) => (Array.isArray(d[k]) ? (d[k] as unknown[]).length : 0);
  const events = Object.values((d.events ?? {}) as Record<string, { status?: string }>).filter((r) => r.status && r.status !== "cancelled").length;
  const diary = d.diary as { source?: string; fetchedAt?: string; auto?: boolean } | undefined;
  const pro = isPro(u, now);
  const lines = [
    `<b>${nameOfUser(u)}</b>${d.role === "parent" ? " · родитель" : ""}`,
    `Telegram: ${u.telegram_id ? `${u.telegram_username ? `@${escapeHtml(u.telegram_username)} · ` : ""}ID <code>${u.telegram_id}</code>` : "не подключён"}`,
    ...(u.email ? [`Почта: ${escapeHtml(u.email)}`] : []),
    `Тариф: ${pro ? `<b>Pro</b> до ${fmtDate(u.plan_expires_at)}${u.plan_source ? ` (${SOURCE_LABEL[u.plan_source] ?? u.plan_source})` : ""}` : "Free"}`,
    `Аккаунт создан ${fmtDate(u.created_at)} · вход ${fmtDate(u.last_sign_in_at, true)} · данные ${fmtDate(u.updated_at, true)}`,
    "",
    p
      ? `Анкета: ${[gradeLabel(p.grade), p.city, (p.majors?.length ? p.majors : p.major ? [p.major] : []).join(", "), (p.targetCountries ?? []).join(", ")].filter(Boolean).map((x) => escapeHtml(String(x))).join(" · ")}`
      : "Анкеты нет",
    ...(p ? [`GPA ${p.gpa ?? "—"}${p.gpaScale ? ` из ${p.gpaScale}` : ""} · IELTS ${p.ielts ?? "—"} · SAT ${p.sat ?? "—"}`] : []),
    `Моки: ${count("mocks")} · Speaking: ${count("speaking")} · эссе: ${count("essayDocs")} · активности: ${count("activities")} · ивенты: ${events}`,
    `Дневник: ${diary?.source ? `${diary.source === "emis" ? "EMIS" : "eMaktab"}${diary.auto ? ", автообновление" : ""}, ${fmtDate(diary.fetchedAt)}` : "не подключён"}`,
    `UniCoins: ${u.coins} · уведомления в боте: ${u.tg_notify ? "вкл" : "выкл"} · напоминание об уроках: ${u.tg_diary_remind ? "вкл" : "выкл"}`,
    `<code>${u.user_id}</code>`,
  ];
  const rows: InlineButton[][] = [
    [btn("Pro +7 дней", `ad:pro:${u.user_id}:7`), btn("Pro +30 дней", `ad:pro:${u.user_id}:30`)],
    ...(pro ? [[btn("Снять Pro", `ad:pro:${u.user_id}:0`)]] : []),
    [btn("+100 UniCoins", `ad:coin:${u.user_id}:100`), btn("+500 UniCoins", `ad:coin:${u.user_id}:500`)],
    ...(u.telegram_id ? [[btn("Написать в бот", `ad:msg:${u.user_id}`)]] : []),
    [btn("Обновить", `ad:u:${u.user_id}`), btn("Пользователи", "ad:users")],
  ];
  return { text: lines.join("\n"), keyboard: { inline_keyboard: rows } };
}

// ── Рассылка ──

export type Segment = "contacts" | "linked" | "pro";
export const SEGMENT_LABEL: Record<Segment, string> = { contacts: "Все, кто писал боту", linked: "Аккаунты с уведомлениями", pro: "Только Pro" };
export function broadcastMenu(counts: Record<Segment, number>): { text: string; keyboard: Keyboard } {
  return {
    text: [
      "<b>Рассылка</b>",
      "Кому отправить? Отписавшиеся (/stop, /notify) не получат. Отправка идёт пачками, примерно 25 сообщений в секунду.",
    ].join("\n"),
    keyboard: {
      inline_keyboard: [
        ...(Object.keys(SEGMENT_LABEL) as Segment[]).map((s) => [btn(`${SEGMENT_LABEL[s]} · ${counts[s]}`, `ad:bcs:${s}`)]),
        [btn("Прошлые рассылки", "ad:bcl"), btn("Меню", "ad:menu")],
      ],
    },
  };
}
/** Подпись под рассылкой — как отписаться. */
export const BROADCAST_FOOTER = "\n\n<i>Не хочешь получать новости — /stop</i>";
export function broadcastPreview(text: string, segment: Segment, count: number): { text: string; keyboard: Keyboard } {
  return {
    text: `<b>Предпросмотр</b> · ${SEGMENT_LABEL[segment]} · получателей: ${count}\n\n${escapeHtml(text)}${BROADCAST_FOOTER}`,
    keyboard: { inline_keyboard: [[btn(`Отправить ${count}`, `ad:bcgo:${segment}`)], [btn("Изменить текст", `ad:bcs:${segment}`), btn("Отмена", "ad:bc")]] },
  };
}
export interface BroadcastRow { id: string; segment: string; total: number; sent: number; failed: number; status: string; created_at: string; text: string }
export function broadcastList(rows: BroadcastRow[]): { text: string; keyboard: Keyboard } {
  return {
    text: ["<b>Прошлые рассылки</b>", "", ...(rows.length ? rows.map((b) => `${fmtDate(b.created_at, true)} · ${SEGMENT_LABEL[b.segment as Segment] ?? b.segment} · ${b.status === "sending" ? "идёт" : b.status === "cancelled" ? "остановлена" : "готово"}: ${b.sent} из ${b.total}${b.failed ? `, не дошло ${b.failed}` : ""}\n«${escapeHtml(b.text.slice(0, 60))}${b.text.length > 60 ? "…" : ""}»`) : ["Рассылок ещё не было."])].join("\n"),
    keyboard: { inline_keyboard: [...rows.filter((b) => b.status === "sending").map((b) => [btn(`Остановить от ${fmtDate(b.created_at, true)}`, `ad:bcx:${b.id}`)]), [btn("Рассылка", "ad:bc")]] },
  };
}

// ── Группы ──

export interface GroupRow { chat_id: number; title: string | null; type: string; username: string | null; bot_status: string | null; can_delete: boolean; can_restrict: boolean; can_invite: boolean; members?: number }
const TYPE_LABEL: Record<string, string> = { group: "группа", supergroup: "группа", channel: "канал" };
export function groupList(rows: GroupRow[]): { text: string; keyboard: Keyboard } {
  return {
    text: [
      "<b>Группы и каналы с ботом</b>",
      "",
      ...(rows.length
        ? rows.map((g, i) => `${i + 1}. <b>${escapeHtml(g.title ?? String(g.chat_id))}</b> · ${TYPE_LABEL[g.type] ?? g.type}${g.username ? ` · @${escapeHtml(g.username)}` : ""} · ${g.bot_status === "administrator" ? "бот — админ" : "бот без прав админа"}${g.members != null ? ` · участников в рейтинге: ${g.members}` : ""}`)
        : ["Бота пока не добавили ни в одну группу. Добавь его в группу или канал и сделай администратором."]),
    ].join("\n"),
    keyboard: { inline_keyboard: [...rows.slice(0, 20).map((g, i) => [btn(`${i + 1}. ${(g.title ?? String(g.chat_id)).slice(0, 40)}`, `ad:g:${g.chat_id}`)]), [btn("Меню", "ad:menu")]] },
  };
}
export function groupCard(g: GroupRow, o: { week: { user_id: number; points: number; name: string }[]; messagesWeek: number; activeWeek: number; invitedWeek: number; giveaways: number }): { text: string; keyboard: Keyboard } {
  const rights = g.bot_status === "administrator" ? [g.can_delete ? "удаляет спам" : "не может удалять", g.can_restrict ? "может мутить" : "не может мутить", g.can_invite ? "делает ссылки" : "не делает ссылки"].join(", ") : "бот не администратор";
  return {
    text: [
      `<b>${escapeHtml(g.title ?? String(g.chat_id))}</b> · ${TYPE_LABEL[g.type] ?? g.type}`,
      `Права бота: ${rights}`,
      `За 7 дней: сообщений ${o.messagesWeek}, активных ${o.activeWeek}, приглашено ${o.invitedWeek}`,
      ...(o.week.length ? ["", "Топ недели:", ...o.week.slice(0, 5).map((w, i) => `${i + 1}. ${escapeHtml(w.name)} — ${w.points}`)] : []),
      ...(o.giveaways ? [`Идёт розыгрышей: ${o.giveaways}`] : []),
    ].join("\n"),
    keyboard: {
      inline_keyboard: [
        [btn("Настройки", `ad:gs:${g.chat_id}`), btn("Новый розыгрыш", `gw:new:${g.chat_id}`)],
        [btn("Рейтинг в чат", `ad:gtop:${g.chat_id}`), btn("Группы", "ad:groups")],
      ],
    },
  };
}
