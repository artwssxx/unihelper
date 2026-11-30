// Команда бота (админы и модераторы): пошаговое добавление ивента и тексты меню. Чистые функции — без сети и базы.

import type { EventItem } from "@/lib/content/events";
import { escapeHtml, type Keyboard } from "./bot";

export type StaffRole = "admin" | "moderator";
export type EventType = EventItem["type"];

export const EVENT_TYPES: [EventType, string][] = [
  ["olympiad", "Олимпиада"], ["hackathon", "Хакатон"], ["webinar", "Вебинар"], ["summer_school", "Летняя школа"], ["volunteering", "Волонтёрство"], ["club", "Клуб"],
];
export const EVENT_TAGS: [string, string][] = [
  ["any", "Для всех"], ["cs", "IT"], ["engineering", "Инженерия"], ["business", "Бизнес"], ["economics", "Экономика"],
  ["medicine", "Медицина"], ["natural_sciences", "Науки"], ["ir", "Межд. отношения"], ["design", "Дизайн"],
];

export const STEPS = ["cover", "title", "type", "date", "place", "organizer", "description", "tags", "reg", "url", "capacity", "questions", "preview"] as const;
export type Step = (typeof STEPS)[number];

export interface EventDraft {
  step: Step;
  editing?: boolean;
  cover?: string | null;
  title?: string;
  type?: EventType;
  startsAt?: string;
  online?: boolean;
  location?: string;
  organizer?: string;
  description?: string;
  tags?: string[];
  tagsDone?: boolean;
  registrationMode?: "external" | "unihelper";
  externalUrl?: string;
  capacity?: number;
  questions?: string[];
  questionsDone?: boolean;
}

/** Следующий шаг: первое незаполненное поле; при правке одного поля — сразу предпросмотр. */
export function nextStep(d: EventDraft): Step {
  if (d.cover === undefined) return "cover";
  if (!d.title) return "title";
  if (!d.type) return "type";
  if (!d.startsAt) return "date";
  if (d.online === undefined || !d.location) return "place";
  if (!d.organizer) return "organizer";
  if (!d.description) return "description";
  if (!d.tagsDone) return "tags";
  if (!d.registrationMode) return "reg";
  if (d.registrationMode === "external" && !d.externalUrl) return "url";
  if (d.registrationMode === "unihelper" && !d.capacity) return "capacity";
  if (d.registrationMode === "unihelper" && !d.questionsDone) return "questions";
  return "preview";
}
export const advance = (d: EventDraft): EventDraft => ({ ...d, step: nextStep(d), editing: nextStep(d) === "preview" ? false : d.editing });

const pad = (n: number) => String(n).padStart(2, "0");
/**
 * Дата и время по Ташкенту (UTC+5): «12.12.2026 18:00», «12.12 18:00» (ближайший такой день), «2026-12-12 18:00».
 * Без времени — 10:00. Прошедшие даты не принимаем.
 */
export function parseDate(input: string, now = new Date()): { iso: string } | { error: string } {
  const s = input.trim().replace(/\s+/g, " ");
  let y: number, mo: number, d: number;
  let rest = "";
  let m = s.match(/^(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?(?:\s+(.*))?$/);
  if (m) {
    d = +m[1];
    mo = +m[2];
    y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : NaN;
    rest = m[4] ?? "";
  } else if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](.*))?$/))) {
    y = +m[1];
    mo = +m[2];
    d = +m[3];
    rest = m[4] ?? "";
  } else return { error: "Не понял дату. Напиши так: 12.12.2026 18:00" };
  let hh = 10, mm = 0;
  if (rest) {
    const t = rest.match(/^(\d{1,2})[:.](\d{2})$/);
    if (!t) return { error: "Не понял время. Напиши так: 12.12.2026 18:00" };
    hh = +t[1];
    mm = +t[2];
  }
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || hh > 23 || mm > 59) return { error: "Такой даты нет. Напиши так: 12.12.2026 18:00" };
  const tashNow = new Date(now.getTime() + 5 * 3600_000);
  if (Number.isNaN(y)) {
    y = tashNow.getUTCFullYear();
    if (Date.UTC(y, mo - 1, d, hh, mm) - 5 * 3600_000 < now.getTime()) y += 1;
  }
  const ms = Date.UTC(y, mo - 1, d, hh, mm) - 5 * 3600_000;
  const check = new Date(ms + 5 * 3600_000);
  if (check.getUTCDate() !== d || check.getUTCMonth() !== mo - 1) return { error: "Такой даты нет. Напиши так: 12.12.2026 18:00" };
  if (ms < now.getTime() - 3600_000) return { error: "Эта дата уже прошла. Напиши будущую дату." };
  if (ms > now.getTime() + 730 * 86400_000) return { error: "Слишком далеко — больше двух лет. Проверь год." };
  return { iso: `${y}-${pad(mo)}-${pad(d)}T${pad(hh)}:${pad(mm)}:00+05:00` };
}

/** Ссылка на регистрацию: http(s), без пробелов; t.me без схемы тоже принимаем. */
export function parseUrl(input: string): string | null {
  let s = input.trim();
  if (/^(t\.me|telegram\.me)\//i.test(s)) s = `https://${s}`;
  if (!/^https?:\/\/[^\s]+\.[^\s]+$/i.test(s) || s.length > 500) return null;
  try {
    const u = new URL(s);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

export const fmtWhen = (iso: string) =>
  new Date(iso).toLocaleString("ru-RU", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tashkent" });

/** Вопрос для шага мастера. */
export function prompt(step: Step): { text: string; keyboard?: Keyboard } {
  const kb = (rows: [string, string][][]): Keyboard => ({ inline_keyboard: rows.map((r) => r.map(([text, callback_data]) => ({ text, callback_data }))) });
  switch (step) {
    case "cover": return { text: "<b>Новый ивент.</b> Пришли обложку — фото (лучше горизонтальное). Или пропусти.", keyboard: kb([[["Без обложки", "st:skip"], ["Отмена", "st:cancel"]]]) };
    case "title": return { text: "Название ивента (до 160 символов)." };
    case "type": return { text: "Какой это ивент?", keyboard: kb([EVENT_TYPES.slice(0, 3).map(([k, l]) => [l, `st:type:${k}`]), EVENT_TYPES.slice(3).map(([k, l]) => [l, `st:type:${k}`])]) };
    case "date": return { text: "Когда начало? По Ташкенту, например: <code>12.12.2026 18:00</code>" };
    case "place": return { text: "Где проходит? Напиши город (и место) или нажми «Онлайн».", keyboard: kb([[["Онлайн", "st:online"]]]) };
    case "organizer": return { text: "Кто организатор?" };
    case "description": return { text: "Описание: что будет, для кого, что нужно знать (до 1000 символов)." };
    case "tags": return { text: "Для каких направлений? Отметь и нажми «Готово»." };
    case "reg": return { text: "Как записываться?", keyboard: kb([[["Ссылка организатора", "st:reg:ext"]], [["Запись через UniHelper", "st:reg:uh"]]]) };
    case "url": return { text: "Пришли ссылку на регистрацию (https://…)." };
    case "capacity": return { text: "Сколько мест? Напиши число, например 50." };
    case "questions": return { text: "Вопросы участникам при записи — каждый с новой строки (до 10). Или пропусти.", keyboard: kb([[["Без вопросов", "st:skip"]]]) };
    case "preview": return { text: "" };
  }
}

export function tagsKeyboard(selected: string[]): Keyboard {
  const btn = ([k, l]: [string, string]) => ({ text: `${selected.includes(k) ? "✓ " : ""}${l}`, callback_data: `st:tag:${k}` });
  const rows: { text: string; callback_data: string }[][] = [];
  for (let i = 0; i < EVENT_TAGS.length; i += 3) rows.push(EVENT_TAGS.slice(i, i + 3).map(btn));
  rows.push([{ text: "Готово", callback_data: "st:tags:done" }]);
  return { inline_keyboard: rows };
}

/** Ввод текста на шаге: новое состояние черновика или ошибка для ответа. */
export function applyText(d: EventDraft, text: string, now = new Date()): { draft: EventDraft } | { error: string } {
  const t = text.trim();
  switch (d.step) {
    case "title": return t.length < 3 || t.length > 160 ? { error: "Название — от 3 до 160 символов." } : { draft: advance({ ...d, title: t }) };
    case "date": {
      const r = parseDate(t, now);
      return "error" in r ? r : { draft: advance({ ...d, startsAt: r.iso }) };
    }
    case "place": return t.length < 2 || t.length > 80 ? { error: "Место — от 2 до 80 символов." } : { draft: advance({ ...d, online: /^онлайн|^online$/i.test(t), location: /^онлайн|^online$/i.test(t) ? "Онлайн" : t }) };
    case "organizer": return t.length < 2 || t.length > 120 ? { error: "Организатор — от 2 до 120 символов." } : { draft: advance({ ...d, organizer: t }) };
    case "description": return t.length < 20 ? { error: "Опиши подробнее — хотя бы пару предложений." } : { draft: advance({ ...d, description: t.slice(0, 1000) }) };
    case "url": {
      const u = parseUrl(t);
      return u ? { draft: advance({ ...d, externalUrl: u }) } : { error: "Это не похоже на ссылку. Пришли адрес вида https://…" };
    }
    case "capacity": {
      const n = Number(t.replace(/\s/g, ""));
      return Number.isInteger(n) && n >= 1 && n <= 100000 ? { draft: advance({ ...d, capacity: n }) } : { error: "Напиши число мест от 1, например 50." };
    }
    case "questions": {
      const qs = t.split("\n").map((q) => q.trim()).filter(Boolean).slice(0, 10).map((q) => q.slice(0, 200));
      return { draft: advance({ ...d, questions: qs, questionsDone: true }) };
    }
    default: return { error: "Здесь нужно нажать кнопку или прислать фото." };
  }
}

/** Ивент для ленты из готового черновика. */
export function buildEvent(d: EventDraft, id: string): EventItem {
  return {
    id, title: d.title!, type: d.type!, organizer: d.organizer!, location: d.location!, online: Boolean(d.online), startsAt: new Date(d.startsAt!).toISOString(),
    tags: d.tags?.length ? d.tags : ["any"], registrationMode: d.registrationMode!, ...(d.registrationMode === "external" ? { externalUrl: d.externalUrl } : {}),
    capacity: d.registrationMode === "unihelper" ? d.capacity ?? 0 : 0, registered: 0, questions: d.registrationMode === "unihelper" ? d.questions ?? [] : [],
    isPromoted: false, description: d.description!, ...(d.cover ? { cover: d.cover } : {}),
  };
}

export function previewText(d: EventDraft): string {
  const type = EVENT_TYPES.find(([k]) => k === d.type)?.[1] ?? "";
  const tags = (d.tags?.length ? d.tags : ["any"]).map((k) => EVENT_TAGS.find(([t]) => t === k)?.[1] ?? k).join(", ");
  const reg = d.registrationMode === "external" ? `по ссылке: ${escapeHtml(d.externalUrl ?? "")}` : `через UniHelper, мест: ${d.capacity}${d.questions?.length ? `, вопросов: ${d.questions.length}` : ""}`;
  return [
    `<b>${escapeHtml(d.title ?? "")}</b>`,
    `${type} · ${d.startsAt ? fmtWhen(d.startsAt) : "—"} · ${escapeHtml(d.location ?? "")}`,
    `Организатор: ${escapeHtml(d.organizer ?? "")}`,
    `Направления: ${tags}`,
    `Запись: ${reg}`,
    "",
    escapeHtml((d.description ?? "").slice(0, 600)),
  ].join("\n");
}

export const PREVIEW_KB: Keyboard = { inline_keyboard: [[{ text: "Опубликовать", callback_data: "st:pub" }], [{ text: "Изменить", callback_data: "st:edit" }, { text: "Отмена", callback_data: "st:cancel" }]] };
export const EDIT_FIELDS: [string, string][] = [
  ["cover", "Обложка"], ["title", "Название"], ["type", "Тип"], ["date", "Дата"], ["place", "Место"], ["organizer", "Организатор"], ["description", "Описание"], ["tags", "Направления"], ["reg", "Запись"],
];
export function editKeyboard(): Keyboard {
  const rows: { text: string; callback_data: string }[][] = [];
  for (let i = 0; i < EDIT_FIELDS.length; i += 3) rows.push(EDIT_FIELDS.slice(i, i + 3).map(([k, l]) => ({ text: l, callback_data: `st:edit:${k}` })));
  rows.push([{ text: "← К предпросмотру", callback_data: "st:preview" }]);
  return { inline_keyboard: rows };
}
/** Сбросить поле для правки: мастер спросит его заново и вернётся к предпросмотру. */
export function clearField(d: EventDraft, field: string): EventDraft {
  const x: EventDraft = { ...d, editing: true };
  if (field === "cover") delete x.cover;
  if (field === "title") delete x.title;
  if (field === "type") delete x.type;
  if (field === "date") delete x.startsAt;
  if (field === "place") { delete x.online; delete x.location; }
  if (field === "organizer") delete x.organizer;
  if (field === "description") delete x.description;
  if (field === "tags") { delete x.tagsDone; }
  if (field === "reg") { delete x.registrationMode; delete x.externalUrl; delete x.capacity; delete x.questions; delete x.questionsDone; }
  return { ...x, step: nextStep(x) };
}

export function staffMenu(role: StaffRole): { text: string; keyboard: Keyboard } {
  const rows: { text: string; callback_data: string }[][] = [
    [{ text: "Добавить ивент", callback_data: "st:new" }, { text: "Ивенты", callback_data: "st:events" }],
  ];
  if (role === "admin") {
    rows.push([{ text: "Статистика", callback_data: "st:stats" }, { text: "Оплаты Pro", callback_data: "st:pays" }]);
    rows.push([{ text: "Жалобы", callback_data: "st:reports" }, { text: "Команда", callback_data: "st:team" }]);
  }
  return {
    text: role === "admin"
      ? "<b>Панель администратора.</b>\nИвенты, статистика, оплаты Pro, жалобы комьюнити и команда бота. Модератора добавить: <code>/mod @username</code> или <code>/mod 123456789</code>, убрать: <code>/unmod …</code>."
      : "<b>Панель модератора.</b>\nДобавляй ивенты: обложка, описание, дата и ссылка на регистрацию — после предпросмотра ивент появится на сайте.",
    keyboard: { inline_keyboard: rows },
  };
}

/** @username или числовой ID из аргумента команды. */
export function parseWho(arg: string): { telegramId: number } | { username: string } | null {
  const s = arg.trim();
  if (/^\d{5,15}$/.test(s)) return { telegramId: Number(s) };
  const u = s.replace(/^@/, "").toLowerCase();
  return /^[a-z][a-z0-9_]{4,31}$/.test(u) ? { username: u } : null;
}
