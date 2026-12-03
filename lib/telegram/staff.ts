// Команда бота (админы и модераторы): пошаговое добавление ивента и тексты меню. Чистые функции — без сети и базы.

import type { ApplicationCfg } from "@/lib/eventForms";
import { EVENT_TAG_LABEL, eventFormat, eventWhen, FORMAT_LABEL, tagName, typeName, type EventFormat, type EventItem } from "@/lib/content/events";
import { fmtWhen, parseTime, parseWhen, splitIso, startsAtOf } from "@/lib/eventWhen";
import { escapeHtml, type Keyboard, type TgEntity } from "./bot";

export type StaffRole = "admin" | "moderator";
export type EventType = EventItem["type"];

export const EVENT_TYPES: [EventType, string][] = [
  ["olympiad", "Олимпиада"], ["hackathon", "Хакатон"], ["webinar", "Вебинар"], ["summer_school", "Летняя школа"], ["volunteering", "Волонтёрство"], ["club", "Клуб"],
];
export const EVENT_TAGS: [string, string][] = Object.entries(EVENT_TAG_LABEL);
export const MAX_TAGS = 12;
export const DESC_MAX = 3000;

export const STEPS = ["cover", "title", "type", "date", "time", "place", "organizer", "description", "desc_uz", "desc_en", "tags", "reg", "url", "capacity", "questions", "preview"] as const;
export type Step = (typeof STEPS)[number];

export interface EventDraft {
  step: Step;
  /** Правка одного поля из предпросмотра: «Назад» и «Оставить» возвращают к предпросмотру. */
  editing?: boolean;
  /** Правка опубликованного ивента: его ID и обложка до правки. */
  eventId?: string;
  origCover?: string | null;
  cover?: string | null;
  title?: string;
  type?: EventType;
  typeLabel?: string;
  /** Первый день «ГГГГ-ММ-ДД»; "" — дата уточняется; нет поля — ещё не спрашивали. */
  date?: string;
  /** Последний день, если ивент идёт несколько дней. */
  endDate?: string;
  /** Время «ЧЧ:ММ»; null — без времени; нет поля — ещё не спрашивали. */
  time?: string | null;
  endTime?: string;
  /** Старые черновики: начало одной строкой (ISO). Переводится в date/time при загрузке. */
  startsAt?: string;
  format?: EventFormat;
  /** Старые черновики: только онлайн/офлайн. */
  online?: boolean;
  /** Нажали «Офлайн и онлайн» — следующим сообщением ждём место очной части. */
  awaitHybrid?: boolean;
  location?: string;
  organizer?: string;
  description?: string;
  /** Описание на узбекском и английском; "" — пропущено. */
  descriptionUz?: string;
  descriptionEn?: string;
  tags?: string[];
  tagsDone?: boolean;
  registrationMode?: "external" | "unihelper" | "application";
  /** Заявка с формой (создаётся в админке сайта): при правке из бота сохраняется как есть. */
  application?: ApplicationCfg | null;
  externalUrl?: string;
  capacity?: number;
  questions?: string[];
  questionsDone?: boolean;
}

/** Черновик, сохранённый до разделения даты и времени и до смешанного формата, — в новый вид. */
export function migrateDraft(d: EventDraft): EventDraft {
  const x = { ...d };
  if (x.date === undefined && x.startsAt) {
    const p = splitIso(x.startsAt);
    if (p) {
      x.date = p.date;
      x.time = p.time;
    }
  }
  delete x.startsAt;
  if (!x.format && x.online !== undefined) x.format = x.online ? "online" : "offline";
  delete x.online;
  return x;
}

/** Шаги, которые есть у этого ивента, по порядку (по ним ходит «Назад»). */
export function flow(d: EventDraft): Step[] {
  const out: Step[] = ["cover", "title", "type", "date"];
  if (d.date !== "") out.push("time");
  out.push("place", "organizer", "description", "desc_uz", "desc_en", "tags", "reg");
  if (d.registrationMode === "external") out.push("url");
  if (d.registrationMode === "unihelper") out.push("capacity", "questions");
  out.push("preview");
  return out;
}

/** Ответ на шаг уже есть (показываем «Сейчас: …» и «Оставить как есть»). */
export function filled(d: EventDraft, step: Step): boolean {
  switch (step) {
    case "cover": return d.cover !== undefined;
    case "title": return Boolean(d.title);
    case "type": return Boolean(d.type);
    case "date": return d.date !== undefined;
    case "time": return d.time !== undefined;
    case "place": return Boolean(d.format) && (d.format === "online" || Boolean(d.location));
    case "organizer": return Boolean(d.organizer);
    case "description": return Boolean(d.description);
    case "desc_uz": return d.descriptionUz !== undefined;
    case "desc_en": return d.descriptionEn !== undefined;
    case "tags": return Boolean(d.tagsDone);
    case "reg": return Boolean(d.registrationMode);
    case "url": return Boolean(d.externalUrl);
    case "capacity": return Boolean(d.capacity);
    case "questions": return Boolean(d.questionsDone);
    case "preview": return true;
  }
}

/** Следующий шаг: первое незаполненное поле; всё заполнено — предпросмотр. */
export function nextStep(d: EventDraft): Step {
  return flow(d).find((s) => !filled(d, s)) ?? "preview";
}
export const advance = (d: EventDraft): EventDraft => {
  const step = nextStep(d);
  return { ...d, step, editing: step === "preview" ? false : d.editing };
};

/** «Назад»: при правке поля — к предпросмотру, иначе — к предыдущему шагу (ответ на нём остаётся, его можно оставить). */
export function back(d: EventDraft): EventDraft {
  if (d.editing) return { ...d, step: "preview", editing: false, awaitHybrid: false };
  const f = flow(d);
  const i = f.indexOf(d.step);
  return i > 0 ? { ...d, step: f[i - 1], awaitHybrid: false } : d;
}
export const canGoBack = (d: EventDraft) => Boolean(d.editing) || flow(d).indexOf(d.step) > 0;

/** Ссылка на регистрацию: http(s), t.me/… и @бот (→ t.me), адрес сайта без схемы. */
export function parseUrl(input: string): string | null {
  let s = input.trim();
  const at = s.match(/^@([a-zA-Z][a-zA-Z0-9_]{3,31})$/);
  if (at) return `https://t.me/${at[1]}`;
  if (/^(t\.me|telegram\.me)\//i.test(s)) s = `https://${s}`;
  else if (!/^https?:\/\//i.test(s) && /^(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(\/\S*)?$/i.test(s)) s = `https://${s}`;
  if (!/^https?:\/\/[^\s]+\.[^\s]+$/i.test(s) || s.length > 500) return null;
  try {
    const u = new URL(s);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

/** Подпись «когда» для черновика и сообщений бота (русский). */
export const draftWhen = (d: EventDraft) => (d.date === undefined ? "—" : fmtWhen({ date: d.date, endDate: d.endDate, ...(d.time ? { time: d.time, endTime: d.endTime } : {}) }));
const placeText = (d: EventDraft) => (d.format === "online" ? "Онлайн" : d.format === "hybrid" ? `Офлайн и онлайн · ${d.location ?? "—"}` : d.location ?? "—");

type Btn = { text: string; callback_data: string };
const row = (...b: [string, string][]): Btn[] => b.map(([text, callback_data]) => ({ text, callback_data }));

/** Ряд «Назад · Отмена» внизу каждого шага. */
export function navRow(d: EventDraft): Btn[] {
  return row(...(canGoBack(d) ? [["Назад", "st:back"] as [string, string]] : []), ["Отмена", "st:cancel"]);
}

const BASE: Record<Exclude<Step, "preview">, string> = {
  cover: "<b>Новый ивент.</b> Пришли обложку — фото (лучше горизонтальное). Или пропусти.",
  title: "Название ивента (до 160 символов).",
  type: "Какой это ивент? Нажми кнопку или напиши свой вариант текстом — например «Конференция».",
  date: "Когда? Дата по Ташкенту, например <code>12.12.2026</code> или <code>12 декабря</code>.\nНесколько дней — <code>12–13.12</code> или <code>15-16-17.12</code>. Можно сразу со временем: <code>12.12 18:00</code>.\nДаты ещё нет — нажми «Дата уточняется».",
  time: "Во сколько? Например <code>18:00</code> или <code>10:00–17:00</code>. Время не важно или пока неизвестно — нажми «Без времени».",
  place: "Где проходит? Напиши город и место (например «Ташкент, IT Park»).\nТолько онлайн — нажми «Онлайн». И на месте, и онлайн — нажми «Офлайн и онлайн».",
  organizer: "Кто организатор?",
  description: `Описание на русском: что будет, для кого, что нужно знать (до ${DESC_MAX} символов). Абзацы и списки сохранятся как есть.`,
  desc_uz: "Описание на <b>узбекском</b> — для узбекской версии сайта. Пришли текст или нажми «Пропустить» (тогда покажем русское).",
  desc_en: "Описание на <b>английском</b> — для английской версии сайта. Пришли текст или нажми «Пропустить».",
  tags: "Для каких направлений? Отметь и нажми «Готово». Своё направление напиши текстом — можно несколько через запятую.",
  reg: "Как записываться?",
  url: "Пришли ссылку на регистрацию: <code>https://…</code>, <code>t.me/…</code> или <code>@бот</code>.",
  capacity: "Сколько мест? Напиши число, например 50.",
  questions: "Вопросы участникам при записи — каждый с новой строки (до 10). Или пропусти.",
};

const short = (s: string, n = 120) => (s.length > n ? `${s.slice(0, n)}…` : s);
/** Текущий ответ на шаг — для «Сейчас: …». */
function current(d: EventDraft, step: Step): string {
  switch (step) {
    case "cover": return d.cover ? "есть обложка" : "без обложки";
    case "title": return escapeHtml(d.title ?? "");
    case "type": return d.type ? typeName({ type: d.type, typeLabel: d.type === "other" ? d.typeLabel : undefined }) : "";
    case "date": case "time": return draftWhen(d);
    case "place": return escapeHtml(placeText(d));
    case "organizer": return escapeHtml(d.organizer ?? "");
    case "description": return escapeHtml(short(d.description ?? ""));
    case "desc_uz": return d.descriptionUz ? escapeHtml(short(d.descriptionUz)) : "пропущено";
    case "desc_en": return d.descriptionEn ? escapeHtml(short(d.descriptionEn)) : "пропущено";
    case "tags": return (d.tags?.length ? d.tags : ["any"]).map(tagName).map(escapeHtml).join(", ");
    case "reg": return d.registrationMode === "external" ? "ссылка организатора" : d.registrationMode === "application" ? "по заявке" : "через UniHelper";
    case "url": return escapeHtml(d.externalUrl ?? "");
    case "capacity": return String(d.capacity ?? "");
    case "questions": return d.questions?.length ? `${d.questions.length} вопр.` : "без вопросов";
    default: return "";
  }
}

/** Вопрос текущего шага: текст, «Сейчас: …» (если ответ уже есть) и кнопки, внизу — «Назад» и «Отмена». */
export function promptFor(d: EventDraft): { text: string; keyboard: Keyboard } {
  const step = d.step;
  if (step === "preview") return { text: "", keyboard: previewKeyboard(d) };
  let text = BASE[step];
  if (step === "place" && d.awaitHybrid) text = "Формат: <b>офлайн и онлайн</b>. Где проходит очная часть? Напиши город и место.";
  const has = filled(d, step) && !(step === "place" && d.awaitHybrid);
  if (has) text += `\n\nСейчас: <b>${current(d, step)}</b>`;
  const keep: Btn[][] = has ? [row(["Оставить как есть", "st:keep"])] : [];
  const nav = navRow(d);
  let rows: Btn[][];
  switch (step) {
    case "cover": rows = [row(["Без обложки", "st:skip:cover"]), ...keep, nav]; break;
    case "type": rows = [EVENT_TYPES.slice(0, 3).map(([k, l]) => ({ text: l, callback_data: `st:type:${k}` })), EVENT_TYPES.slice(3).map(([k, l]) => ({ text: l, callback_data: `st:type:${k}` })), ...keep, nav]; break;
    case "date": rows = [row(["Дата уточняется", "st:nodate"]), ...keep, nav]; break;
    case "time": rows = [row(["Без времени", "st:notime"]), ...keep, nav]; break;
    case "place": rows = d.awaitHybrid ? [nav] : [row(["Онлайн", "st:fmt:online"], ["Офлайн и онлайн", "st:fmt:hybrid"]), ...keep, nav]; break;
    case "desc_uz": rows = [row(["Пропустить", "st:skip:uz"]), ...keep, nav]; break;
    case "desc_en": rows = [row(["Пропустить", "st:skip:en"]), ...keep, nav]; break;
    case "tags": return { text, keyboard: tagsKeyboard(d.tags ?? [], nav) };
    case "reg": rows = [row(["Ссылка организатора", "st:reg:ext"]), row(["Запись через UniHelper", "st:reg:uh"]), ...keep, nav]; break;
    case "questions": rows = [row(["Без вопросов", "st:skip:questions"]), ...keep, nav]; break;
    default: rows = [...keep, nav];
  }
  return { text, keyboard: { inline_keyboard: rows } };
}

export function tagsKeyboard(selected: string[], nav: Btn[] = []): Keyboard {
  const btn = ([k, l]: [string, string]) => ({ text: `${selected.includes(k) ? "✓ " : ""}${l}`, callback_data: `st:tag:${k}` });
  const rows: { text: string; callback_data: string }[][] = [];
  for (let i = 0; i < EVENT_TAGS.length; i += 3) rows.push(EVENT_TAGS.slice(i, i + 3).map(btn));
  // Свои направления: нажатие убирает (в кнопке — номер, текст в callback_data не помещается).
  const own = selected.map((t, i) => [t, i] as const).filter(([t]) => !(t in EVENT_TAG_LABEL));
  for (let i = 0; i < own.length; i += 3) rows.push(own.slice(i, i + 3).map(([t, j]) => ({ text: `✓ ${t}`, callback_data: `st:tagx:${j}` })));
  rows.push([{ text: "Готово", callback_data: "st:tags:done" }]);
  if (nav.length) rows.push(nav);
  return { inline_keyboard: rows };
}

const low = (s: string) => s.toLowerCase().replace(/ё/g, "е");
/** Свой тип: стандартный, если совпал с названием кнопки, иначе «другое» с этим названием. */
export function parseType(input: string): { type: EventType; typeLabel?: string } | null {
  const t = input.trim().replace(/\s+/g, " ");
  if (t.length < 2 || t.length > 40) return null;
  const known = EVENT_TYPES.find(([, l]) => low(l) === low(t));
  return known ? { type: known[0] } : { type: "other", typeLabel: t[0].toUpperCase() + t.slice(1) };
}
/** Свои направления текстом: «Робототехника, #экология» → добавить к выбранным (стандартные — по ключу). */
export function addTags(selected: string[], input: string): string[] | null {
  const parts = input.split(/[,;\n]/).map((x) => x.trim().replace(/^#/, "").replace(/\s+/g, " ")).filter((x) => x.length >= 2 && x.length <= 40);
  if (!parts.length) return null;
  const out = selected.filter((t) => t !== "any");
  for (const p of parts) {
    const key = EVENT_TAGS.find(([, l]) => low(l) === low(p))?.[0];
    const v = key ?? p[0].toUpperCase() + p.slice(1);
    if (v === "any") return ["any"];
    if (!out.some((t) => low(t) === low(v))) out.push(v);
  }
  return out.slice(0, MAX_TAGS);
}

/**
 * Текст сообщения с учётом разметки Telegram: у скрытых ссылок («текст» со ссылкой) адрес дописываем в скобках,
 * чтобы он не потерялся на сайте. Переносы строк и списки остаются как есть.
 */
export function withLinks(text: string, entities: TgEntity[] | undefined): string {
  const links = (entities ?? []).filter((e) => e.type === "text_link" && e.url && /^https?:\/\//i.test(e.url)).sort((a, b) => b.offset - a.offset);
  let out = text;
  for (const e of links) {
    const end = e.offset + e.length;
    const label = out.slice(e.offset, end);
    if (label.includes(e.url!)) continue;
    out = `${out.slice(0, end)} (${e.url})${out.slice(end)}`;
  }
  return out;
}

/** Слова вместо кнопок: «назад», «пропустить». */
export const isBackWord = (t: string) => /^(назад|back|orqaga|ortga)$/i.test(t.trim());
const SKIP_WORD = /^(пропустить|пропуск|skip|o['ʻ‘’]?tkazish|нет|без)$/i;

/** Ввод текста на шаге: новое состояние черновика или ошибка для ответа. */
export function applyText(d: EventDraft, text: string, now = new Date()): { draft: EventDraft } | { error: string } {
  const t = text.trim();
  switch (d.step) {
    case "type": {
      const r = parseType(t);
      return r ? { draft: advance({ ...d, type: r.type, typeLabel: r.typeLabel }) } : { error: "Тип — от 2 до 40 символов, например «Конференция»." };
    }
    case "tags": {
      const tags = addTags(d.tags ?? [], t);
      return tags ? { draft: { ...d, tags } } : { error: "Направление — от 2 до 40 символов. Несколько — через запятую." };
    }
    case "title": return t.length < 3 || t.length > 160 ? { error: "Название — от 3 до 160 символов." } : { draft: advance({ ...d, title: t }) };
    case "date": {
      const r = parseWhen(t, now);
      if ("error" in r) return r;
      // Без времени в сообщении — спросим его отдельным шагом.
      const x: EventDraft = { ...d, date: r.date, endDate: r.endDate, time: r.time, endTime: r.endTime };
      return { draft: advance(x) };
    }
    case "time": {
      if (SKIP_WORD.test(t)) return { draft: advance({ ...d, time: null, endTime: undefined }) };
      const r = parseTime(t);
      if (!("error" in r)) return { draft: advance({ ...d, time: r.time, endTime: r.endTime }) };
      // Прислали дату со временем — тоже годится.
      const w = parseWhen(t, now);
      if (!("error" in w) && w.time) return { draft: advance({ ...d, date: w.date, endDate: w.endDate, time: w.time, endTime: w.endTime }) };
      return r;
    }
    case "place": {
      if (/^(онлайн|online|onlayn)$/i.test(t)) return { draft: advance({ ...d, format: "online", location: "Онлайн", awaitHybrid: false }) };
      if (t.length < 2 || t.length > 80) return { error: "Место — от 2 до 80 символов." };
      return { draft: advance({ ...d, format: d.awaitHybrid ? "hybrid" : "offline", location: t, awaitHybrid: false }) };
    }
    case "organizer": return t.length < 2 || t.length > 120 ? { error: "Организатор — от 2 до 120 символов." } : { draft: advance({ ...d, organizer: t }) };
    case "description": return t.length < 20 ? { error: "Опиши подробнее — хотя бы пару предложений." } : { draft: advance({ ...d, description: clean(t) }) };
    case "desc_uz": case "desc_en": {
      const key = d.step === "desc_uz" ? "descriptionUz" : "descriptionEn";
      if (SKIP_WORD.test(t)) return { draft: advance({ ...d, [key]: "" }) };
      return t.length < 10 ? { error: "Слишком коротко. Пришли описание или нажми «Пропустить»." } : { draft: advance({ ...d, [key]: clean(t) }) };
    }
    case "url": {
      const u = parseUrl(t);
      return u ? { draft: advance({ ...d, externalUrl: u }) } : { error: "Это не похоже на ссылку. Пришли адрес: https://…, t.me/… или @бот. Своей регистрации нет — нажми «Назад» и выбери «Запись через UniHelper»." };
    }
    case "capacity": {
      const n = Number(t.replace(/\s/g, ""));
      return Number.isInteger(n) && n >= 1 && n <= 100000 ? { draft: advance({ ...d, capacity: n }) } : { error: "Напиши число мест от 1, например 50." };
    }
    case "questions": {
      if (SKIP_WORD.test(t)) return { draft: advance({ ...d, questions: [], questionsDone: true }) };
      const qs = t.split("\n").map((q) => q.trim()).filter(Boolean).slice(0, 10).map((q) => q.slice(0, 200));
      return { draft: advance({ ...d, questions: qs, questionsDone: true }) };
    }
    default: return { error: "Здесь нужно нажать кнопку или прислать фото." };
  }
}
const clean = (t: string) => t.replace(/\n{3,}/g, "\n\n").slice(0, DESC_MAX);

/** Ивент для ленты из готового черновика. */
export function buildEvent(d: EventDraft, id: string): EventItem {
  const format: EventFormat = d.format ?? "offline";
  const date = d.date ?? "";
  const time = date && d.time ? d.time : undefined;
  return {
    id, title: d.title!, type: d.type!, ...(d.type === "other" && d.typeLabel ? { typeLabel: d.typeLabel } : {}), organizer: d.organizer!,
    location: format === "online" ? "Онлайн" : d.location!, online: format !== "offline", format,
    startsAt: startsAtOf({ date, time }),
    ...(date && !time ? { noTime: true } : {}),
    ...(date && d.endDate && d.endDate > date ? { endDate: d.endDate } : {}),
    ...(time && d.endTime ? { endTime: d.endTime } : {}),
    tags: d.tags?.length ? d.tags : ["any"], registrationMode: d.registrationMode!, ...(d.registrationMode === "external" ? { externalUrl: d.externalUrl } : {}),
    ...(d.registrationMode === "application" && d.application ? { application: d.application } : {}),
    capacity: d.registrationMode === "unihelper" || d.registrationMode === "application" ? d.capacity ?? 0 : 0, registered: 0, questions: d.registrationMode === "unihelper" ? d.questions ?? [] : [],
    isPromoted: false, description: d.description!,
    ...(d.descriptionUz ? { descriptionUz: d.descriptionUz } : {}), ...(d.descriptionEn ? { descriptionEn: d.descriptionEn } : {}),
    ...(d.cover ? { cover: d.cover } : {}),
  };
}

/** Черновик из опубликованного ивента — для правки. */
export function eventToDraft(e: EventItem): EventDraft {
  const w = eventWhen(e);
  return {
    step: "preview", eventId: e.id, origCover: e.cover ?? null, cover: e.cover ?? null, title: e.title, type: e.type, typeLabel: e.typeLabel,
    date: w.date, endDate: w.endDate, ...(w.date ? { time: w.time ?? null, endTime: w.endTime } : {}),
    format: eventFormat(e), location: e.location, organizer: e.organizer, description: e.description,
    descriptionUz: e.descriptionUz ?? "", descriptionEn: e.descriptionEn ?? "", tags: e.tags, tagsDone: true,
    registrationMode: e.registrationMode, externalUrl: e.externalUrl, capacity: e.capacity || undefined, questions: e.questions, questionsDone: true,
    ...(e.registrationMode === "application" ? { application: e.application ?? null } : {}),
  };
}

export function previewText(d: EventDraft): string {
  const type = d.type ? typeName({ type: d.type, typeLabel: d.type === "other" ? d.typeLabel : undefined }) : "";
  const tags = (d.tags?.length ? d.tags : ["any"]).map(tagName).join(", ");
  const reg = d.registrationMode === "application" ? "по заявке с формой (настраивается в админке сайта)" : d.registrationMode === "external" ? `по ссылке: ${escapeHtml(d.externalUrl ?? "")}` : `через UniHelper, мест: ${d.capacity}${d.questions?.length ? `, вопросов: ${d.questions.length}` : ""}`;
  const langs = [d.descriptionUz ? "узбекский" : null, d.descriptionEn ? "английский" : null].filter(Boolean);
  return [
    `<b>${escapeHtml(d.title ?? "")}</b>`,
    `${type} · ${draftWhen(d)}`,
    `${FORMAT_LABEL[d.format ?? "offline"]}${d.format !== "online" ? ` · ${escapeHtml(d.location ?? "")}` : ""}`,
    `Организатор: ${escapeHtml(d.organizer ?? "")}`,
    `Направления: ${escapeHtml(tags)}`,
    `Запись: ${reg}`,
    `Описание: русский${langs.length ? `, ${langs.join(", ")}` : " (переводов нет — на uz и en покажем русское)"}`,
    "",
    escapeHtml((d.description ?? "").slice(0, 500)),
  ].join("\n");
}

export const previewKeyboard = (d: EventDraft): Keyboard => ({
  inline_keyboard: [[{ text: d.eventId ? "Сохранить изменения" : "Опубликовать", callback_data: "st:pub" }], [{ text: "Изменить", callback_data: "st:edit" }, { text: "Отмена", callback_data: "st:cancel" }]],
});
export const EDIT_FIELDS: [string, string][] = [
  ["cover", "Обложка"], ["title", "Название"], ["type", "Тип"], ["date", "Дата"], ["time", "Время"], ["place", "Формат и место"],
  ["organizer", "Организатор"], ["description", "Описание"], ["uz", "Описание uz"], ["en", "Описание en"], ["tags", "Направления"], ["reg", "Запись"],
];
const EDIT_STEP: Record<string, Step> = { cover: "cover", title: "title", type: "type", date: "date", time: "time", place: "place", organizer: "organizer", description: "description", uz: "desc_uz", en: "desc_en", tags: "tags", reg: "reg" };
export function editKeyboard(d?: EventDraft): Keyboard {
  const fields = EDIT_FIELDS.filter(([k]) => !(k === "time" && d?.date === ""));
  const rows: { text: string; callback_data: string }[][] = [];
  for (let i = 0; i < fields.length; i += 3) rows.push(fields.slice(i, i + 3).map(([k, l]) => ({ text: l, callback_data: `st:edit:${k}` })));
  rows.push([{ text: "К предпросмотру", callback_data: "st:preview" }]);
  return { inline_keyboard: rows };
}
/** Правка поля из предпросмотра: мастер показывает текущий ответ, «Оставить» и «Назад» возвращают к предпросмотру. */
export function editField(d: EventDraft, field: string): EventDraft {
  const step = EDIT_STEP[field];
  if (!step || !flow(d).includes(step)) return { ...d, step: "preview" };
  return { ...d, step, editing: true, awaitHybrid: false };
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

// Отметка присутствия: функции в lib/telegram/checkin.ts (без серверных зависимостей — нужны и в браузере).
export { checkinLink, checkinTicket } from "./checkin";
