import type { ApplicationCfg } from "@/lib/eventForms";
import { fmtWhen, splitIso } from "@/lib/eventWhen";

// Ивенты. ВНИМАНИЕ: это демонстрационные примеры, а не реальные мероприятия.
// Реальные ивенты добавляют организаторы через «Разместить ивент» (после модерации).

export interface EventItem {
  id: string;
  title: string;
  type: "olympiad" | "volunteering" | "summer_school" | "hackathon" | "webinar" | "club" | "other";
  /** Свой тип (например «Конференция») — показывается вместо стандартного. */
  typeLabel?: string;
  organizer: string;
  location: string;
  /** Можно участвовать онлайн (онлайн или смешанный формат). */
  online: boolean;
  /** Формат: офлайн, онлайн или смешанный (на месте и онлайн). Нет поля — по `online`. */
  format?: EventFormat;
  /** Начало (ISO). Пусто — дата уточняется. Без времени (`noTime`) — полночь по Ташкенту. */
  startsAt: string;
  /** Время не указано: показываем только дату. */
  noTime?: boolean;
  /** Последний день многодневного ивента «ГГГГ-ММ-ДД» (по Ташкенту). */
  endDate?: string;
  /** Время окончания «ЧЧ:ММ». */
  endTime?: string;
  tags: string[]; // направления: ключи из EVENT_TAG_LABEL (cs, business, …) или свои названия
  registrationMode: "external" | "unihelper" | "application";
  /** Заявка с формой, согласиями и оплатой (registrationMode = "application"). */
  application?: ApplicationCfg | null;
  externalUrl?: string;
  capacity: number;
  registered: number;
  questions: string[];
  isPromoted: boolean;
  /** Описание на русском — основное. */
  description: string;
  /** Описание на узбекском и английском (по желанию): показывается на сайте на этом языке. */
  descriptionUz?: string;
  descriptionEn?: string;
  /** Обложка ивента (картинка). */
  cover?: string;
}

const d = (days: number, h = 10) => {
  const x = new Date();
  x.setDate(x.getDate() + days);
  x.setHours(h, 0, 0, 0);
  return x.toISOString();
};

export const EVENTS: EventItem[] = [
  { id: "ev-hack", title: "Хакатон для школьников", type: "hackathon", organizer: "[Пример] IT-клуб школы", location: "Ташкент", online: false, startsAt: d(5), tags: ["cs", "engineering", "design"], registrationMode: "unihelper", capacity: 60, registered: 41, questions: ["Есть ли у тебя команда?", "Какие языки программирования знаешь?"], isPromoted: false, description: "48 часов, команды по 3–4 человека, менторы из IT-компаний. Итог — прототип и защита перед жюри." },
  { id: "ev-gks-webinar", title: "Вебинар: эссе для GKS", type: "webinar", organizer: "[Пример] Менторы UniHelper", location: "Онлайн", online: true, startsAt: d(12, 19), tags: ["any"], registrationMode: "unihelper", capacity: 50, registered: 48, questions: [], isPromoted: false, description: "Разбор структуры эссе для GKS и типичных ошибок. Вопросы в конце." },
  { id: "ev-volunteer", title: "Волонтёрство: уроки английского для младших", type: "volunteering", organizer: "[Пример] НКО «Билим»", location: "Самарканд", online: false, startsAt: d(9, 15), tags: ["any", "ir", "business"], registrationMode: "unihelper", capacity: 20, registered: 20, questions: ["Твой уровень английского?"], isPromoted: false, description: "Два занятия в неделю с учениками 5–7 классов. Подтверждение часов от организатора." },
  { id: "ev-math", title: "Городская олимпиада по математике", type: "olympiad", organizer: "[Пример] Городской отдел образования", location: "Ташкент", online: false, startsAt: d(20, 9), tags: ["cs", "economics", "engineering", "natural_sciences"], registrationMode: "external", externalUrl: "https://example.org", capacity: 0, registered: 0, questions: [], isPromoted: false, description: "Регистрация — на сайте организатора." },
  { id: "ev-bio", title: "Летняя школа по биологии", type: "summer_school", organizer: "[Пример] Университет-партнёр", location: "Онлайн", online: true, startsAt: d(200), tags: ["medicine", "natural_sciences"], registrationMode: "external", externalUrl: "https://example.org", capacity: 0, registered: 0, questions: [], isPromoted: false, description: "Две недели лекций и лабораторных онлайн. Отбор по мотивационному письму." },
  { id: "ev-business", title: "Кейс-чемпионат для старшеклассников", type: "club", organizer: "[Пример] Бизнес-школа", location: "Ташкент", online: false, startsAt: d(30, 11), tags: ["business", "economics"], registrationMode: "unihelper", capacity: 40, registered: 12, questions: ["Название команды"], isPromoted: true, description: "Решение реального бизнес-кейса командами по 4 человека." },
];

export type EventFormat = "offline" | "online" | "hybrid";
export const FORMAT_LABEL: Record<EventFormat, string> = { offline: "Офлайн", online: "Онлайн", hybrid: "Офлайн и онлайн" };
/** Формат ивента: явный или по флагу «онлайн» (старые ивенты). */
export const eventFormat = (e: Pick<EventItem, "format" | "online">): EventFormat => e.format ?? (e.online ? "online" : "offline");

/** Дата известна (иначе — «дата уточняется»). */
export const hasDate = (e: Pick<EventItem, "startsAt">) => Boolean(e.startsAt) && !Number.isNaN(Date.parse(e.startsAt));

type WhenFields = Pick<EventItem, "startsAt" | "noTime" | "endDate" | "endTime">;
/** Дата и время ивента по Ташкенту — для подписи и формы правки. */
export function eventWhen(e: WhenFields): { date: string; endDate?: string; time?: string; endTime?: string } {
  const p = hasDate(e) ? splitIso(e.startsAt) : null;
  if (!p) return { date: "" };
  return { date: p.date, ...(e.endDate && e.endDate > p.date ? { endDate: e.endDate } : {}), ...(e.noTime ? {} : { time: p.time, ...(e.endTime ? { endTime: e.endTime } : {}) }) };
}
/** «12 декабря, 18:00», «12–13 декабря», «Дата уточняется» — на языке сайта. */
export const whenText = (e: WhenFields, lang = "ru", now = new Date()) => fmtWhen(eventWhen(e), lang, now);

/** Конец последнего дня по Ташкенту (мс): после него ивент — «прошёл». Без даты — null. */
export function eventEndMs(e: WhenFields): number | null {
  const w = eventWhen(e);
  if (!w.date) return null;
  return Date.parse(`${w.endDate ?? w.date}T23:59:59+05:00`);
}

/** Описание на языке сайта; нет перевода — основное (русское). */
export function eventDescription(e: Pick<EventItem, "description" | "descriptionUz" | "descriptionEn">, lang: string): string {
  const t = lang === "uz" ? e.descriptionUz : lang === "en" ? e.descriptionEn : null;
  return t?.trim() ? t : e.description;
}

export const TYPE_LABEL: Record<EventItem["type"], string> = {
  olympiad: "Олимпиада", volunteering: "Волонтёрство", summer_school: "Летняя школа", hackathon: "Хакатон", webinar: "Вебинар", club: "Клуб / кейс", other: "Другое",
};

/** Название типа: свой вариант важнее стандартного. */
export const typeName = (e: Pick<EventItem, "type" | "typeLabel">) => e.typeLabel?.trim() || TYPE_LABEL[e.type] || "Ивент";

/** Стандартные направления ивентов (ключи совпадают со специальностями анкеты); свои хранятся текстом. */
export const EVENT_TAG_LABEL: Record<string, string> = {
  any: "Для всех", cs: "IT", engineering: "Инженерия", business: "Бизнес", economics: "Экономика",
  medicine: "Медицина", natural_sciences: "Науки", ir: "Межд. отношения", design: "Дизайн",
};
export const tagName = (t: string) => EVENT_TAG_LABEL[t] ?? t;

/** Ивент по направлению ученика (или в его городе) — для пометки «по твоему направлению». */
export const isForYou = (e: Pick<EventItem, "tags">, major: string | undefined) => Boolean(major && e.tags.includes(major));

/**
 * Лента по датам: «Скоро» (начало в ближайшие 14 дней или уже идёт), «Позже», «Дата уточняется» и «Прошли»
 * (последний день закончился). Внутри групп — по дате, чтобы ближайшее было сверху; прошедшие — сначала недавние.
 */
export function eventGroups<T extends WhenFields>(events: T[], now = new Date()): { soon: T[]; later: T[]; tba: T[]; past: T[] } {
  const t = now.getTime();
  const dated = events.filter(hasDate).sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  const ended = (e: T) => (eventEndMs(e) ?? Infinity) < t;
  return {
    soon: dated.filter((e) => !ended(e) && Date.parse(e.startsAt) < t + 14 * 86_400_000),
    later: dated.filter((e) => !ended(e) && Date.parse(e.startsAt) >= t + 14 * 86_400_000),
    tba: events.filter((e) => !hasDate(e)),
    past: dated.filter(ended).reverse(),
  };
}

/** Предстоящие и идущие ивенты (и без даты) — для бота и подборок. */
export const upcoming = <T extends WhenFields>(events: T[], now = new Date()) => {
  const g = eventGroups(events, now);
  return [...g.soon, ...g.later, ...g.tba];
};

/** Релевантность: совпадение тегов со специальностью, близость даты, город. При равенстве — что раньше. */
export function rankEvents(events: EventItem[], major: string | undefined, city: string | undefined, now = new Date()): EventItem[] {
  const score = (e: EventItem) => {
    let s = 0;
    if (major && e.tags.includes(major)) s += 3;
    if (e.tags.includes("any")) s += 1;
    if (city && e.location.toLowerCase() === city.toLowerCase()) s += 2;
    if (e.online) s += 1;
    const days = hasDate(e) ? (Date.parse(e.startsAt) - now.getTime()) / 86_400_000 : 60;
    s += days < 14 ? 2 : days < 45 ? 1 : 0;
    return s;
  };
  return [...events].sort((a, b) => score(b) - score(a) || (a.startsAt || "9").localeCompare(b.startsAt || "9"));
}
