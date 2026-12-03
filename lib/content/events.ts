import type { ApplicationCfg } from "@/lib/eventForms";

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
  online: boolean;
  startsAt: string; // ISO
  tags: string[]; // направления: ключи из EVENT_TAG_LABEL (cs, business, …) или свои названия
  registrationMode: "external" | "unihelper" | "application";
  /** Заявка с формой, согласиями и оплатой (registrationMode = "application"). */
  application?: ApplicationCfg | null;
  externalUrl?: string;
  capacity: number;
  registered: number;
  questions: string[];
  isPromoted: boolean;
  description: string;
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
 * Лента по датам: «Скоро» (ближайшие 14 дней), «Позже» и «Прошли» (закончились больше суток назад).
 * Внутри групп — по дате, чтобы ближайшее было сверху; прошедшие — сначала недавние.
 */
export function eventGroups<T extends Pick<EventItem, "startsAt">>(events: T[], now = new Date()): { soon: T[]; later: T[]; past: T[] } {
  const t = now.getTime();
  const at = (e: T) => new Date(e.startsAt).getTime();
  const byDate = [...events].sort((a, b) => at(a) - at(b));
  return {
    soon: byDate.filter((e) => at(e) >= t - 86_400_000 && at(e) < t + 14 * 86_400_000),
    later: byDate.filter((e) => at(e) >= t + 14 * 86_400_000),
    past: byDate.filter((e) => at(e) < t - 86_400_000).reverse(),
  };
}

/** Релевантность: совпадение тегов со специальностью, близость даты, город. При равенстве — что раньше. */
export function rankEvents(events: EventItem[], major: string | undefined, city: string | undefined, now = new Date()): EventItem[] {
  const score = (e: EventItem) => {
    let s = 0;
    if (major && e.tags.includes(major)) s += 3;
    if (e.tags.includes("any")) s += 1;
    if (city && e.location.toLowerCase() === city.toLowerCase()) s += 2;
    if (e.online) s += 1;
    const days = (new Date(e.startsAt).getTime() - now.getTime()) / 86_400_000;
    s += days < 14 ? 2 : days < 45 ? 1 : 0;
    return s;
  };
  return [...events].sort((a, b) => score(b) - score(a) || a.startsAt.localeCompare(b.startsAt));
}
