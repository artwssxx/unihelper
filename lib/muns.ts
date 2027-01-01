// uniMUNs — модуль Model UN (unihelper.net/muns, позже mun.unihelper.net): типы MUN, комитетов и чеиров,
// даты и цена подписью, ближайшие MUNы, список для бота, календарь .ics. Чистые функции, с тестами.
// Все поля, кроме названия, необязательные: что организатор сообщил — то и показываем.

export const MUN_FORMATS = ["offline", "online", "hybrid"] as const;
export type MunFormat = (typeof MUN_FORMATS)[number];
export const MUN_LEVELS = ["school", "university", "open"] as const;
export type MunLevel = (typeof MUN_LEVELS)[number];
export const COMMITTEE_LEVELS = ["beginner", "intermediate", "advanced"] as const;
export type CommitteeLevel = (typeof COMMITTEE_LEVELS)[number];

export interface MunPerson {
  name: string;
  /** Chair, Co-chair, Rapporteur, Secretary-General… */
  role: string;
  /** Фото (только с согласия человека; загрузка из админки). */
  photo: string | null;
  bio: string;
}

export interface MunCommittee {
  id: string;
  /** Короткое название: UNSC, UNHRC, DISEC… */
  name: string;
  /** Полное название: Security Council… */
  fullName: string;
  /** Повестки (agenda), по строке на тему. */
  agenda: string[];
  level: CommitteeLevel | null;
  language: string;
  /** Сколько делегатов (мест). */
  seats: number | null;
  chairs: MunPerson[];
  /** Study guide — ссылка. */
  studyGuide: string | null;
  description: string;
  /** Набор в комитет закрыт — печать «Officially Closed». */
  closed?: boolean;
}

export interface MunScheduleItem {
  date: string;
  time: string;
  title: string;
}

export interface MunItem {
  id: string;
  name: string;
  /** Сокращение: TTMUN, SMUN… */
  shortName: string;
  /** Выпуск: «2027», «V сессия». */
  edition: string;
  /** Даты проведения, ГГГГ-ММ-ДД. Нет — «дата уточняется». */
  startDate: string | null;
  endDate: string | null;
  city: string;
  /** Место проведения (площадка, адрес). */
  venue: string;
  format: MunFormat;
  /** Цена как у организатора («150 000 сум», «$20»); пусто — уточняется. */
  price: string;
  free: boolean;
  /** Председатели объявлены не все — табличка «Информация о председателях уточняется». */
  chairsTba?: boolean;
  /** Дедлайн регистрации, ГГГГ-ММ-ДД. */
  regDeadline: string | null;
  /** Регистрация на сайте организатора (форма, сайт). */
  regUrl: string | null;
  /** Регистрация через UniHelper: ивент с формой заявки (поля заполняются из аккаунта). */
  eventId: string | null;
  organizer: string;
  website: string | null;
  telegram: string | null;
  instagram: string | null;
  /** Язык работы: English, русский… */
  language: string;
  level: MunLevel | null;
  description: string;
  descriptionUz: string;
  descriptionEn: string;
  cover: string | null;
  /** Логотип MUN (квадрат): в повестке, на странице MUN и в ленте логотипов. */
  logo: string | null;
  /** Цвет логотипа (#rrggbb) — лёгкий оттенок шапки страницы MUN. */
  brandColor: string | null;
  committees: MunCommittee[];
  /** Секретариат и организаторы. */
  team: MunPerson[];
  schedule: MunScheduleItem[];
  /** Награды: Best Delegate, Outstanding… */
  awards: string;
  published: boolean;
}

export type MunLang = "ru" | "uz" | "en";

// ── Даты ──

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const asDate = (s: string | null | undefined): Date | null => (s && ISO.test(s) ? new Date(`${s}T12:00:00Z`) : null);
const LOCALE: Record<MunLang, string> = { ru: "ru-RU", uz: "uz-Latn-UZ", en: "en-GB" };

/** Сегодня по Ташкенту, ГГГГ-ММ-ДД. */
export function tashkentToday(now = new Date()): string {
  return new Date(now.getTime() + 5 * 3600_000).toISOString().slice(0, 10);
}

/** «12–13 февраля 2027», «30 ноября – 2 декабря 2026», «Дата уточняется». */
export function munDates(m: Pick<MunItem, "startDate" | "endDate">, lang: MunLang = "ru", withYear = true): string {
  const a = asDate(m.startDate);
  const b = asDate(m.endDate) ?? a;
  if (!a || !b) return lang === "en" ? "Date to be announced" : lang === "uz" ? "Sana aniqlanmoqda" : "Дата уточняется";
  const fmt = (d: Date, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(LOCALE[lang], { timeZone: "UTC", ...o }).format(d);
  const year = withYear ? { year: "numeric" as const } : {};
  if (a.getTime() === b.getTime()) return fmt(a, { day: "numeric", month: "long", ...year });
  if (a.getUTCMonth() === b.getUTCMonth() && a.getUTCFullYear() === b.getUTCFullYear()) {
    return `${a.getUTCDate()}–${fmt(b, { day: "numeric", month: "long", ...year })}`;
  }
  return `${fmt(a, { day: "numeric", month: "long" })} – ${fmt(b, { day: "numeric", month: "long", ...year })}`;
}

/** Короткая дата: «15 янв». */
export function shortDate(iso: string | null, lang: MunLang = "ru"): string {
  const d = asDate(iso);
  return d ? new Intl.DateTimeFormat(LOCALE[lang], { timeZone: "UTC", day: "numeric", month: "short" }).format(d).replace(/\.$/, "") : "";
}

/** Дней от сегодня до даты (по Ташкенту); null — даты нет. */
export function daysUntil(iso: string | null, today = tashkentToday()): number | null {
  const d = asDate(iso);
  const t = asDate(today);
  return d && t ? Math.round((d.getTime() - t.getTime()) / 86_400_000) : null;
}

// ── Цена, регистрация, статус ──

export function priceLabel(m: Pick<MunItem, "price" | "free">, lang: MunLang = "ru"): string {
  if (m.free) return lang === "en" ? "Free" : lang === "uz" ? "Bepul" : "Бесплатно";
  const p = m.price.trim();
  return p || (lang === "en" ? "Price TBA" : lang === "uz" ? "Narx aniqlanmoqda" : "Цена уточняется");
}

export type RegState = { kind: "open"; daysLeft: number | null } | { kind: "closed" } | { kind: "past" } | { kind: "unknown" };

/** Регистрация: открыта (сколько дней до дедлайна), закрыта (дедлайн прошёл), MUN прошёл, неизвестно. */
export function regState(m: Pick<MunItem, "regDeadline" | "startDate" | "endDate" | "regUrl" | "eventId">, today = tashkentToday()): RegState {
  const endLeft = daysUntil(m.endDate ?? m.startDate, today);
  if (endLeft !== null && endLeft < 0) return { kind: "past" };
  const left = daysUntil(m.regDeadline, today);
  if (left !== null) return left < 0 ? { kind: "closed" } : { kind: "open", daysLeft: left };
  return m.regUrl || m.eventId ? { kind: "open", daysLeft: null } : { kind: "unknown" };
}

/** Опубликованные и ещё не прошедшие; по дате начала (без даты — в конце), затем по названию. */
export function upcomingMuns<T extends MunItem>(list: T[], today = tashkentToday()): T[] {
  return list
    .filter((m) => m.published)
    .filter((m) => {
      const end = daysUntil(m.endDate ?? m.startDate, today);
      return end === null || end >= 0;
    })
    .sort((a, b) => (a.startDate ?? "9999").localeCompare(b.startDate ?? "9999") || a.name.localeCompare(b.name));
}

/** Прошедшие — для архива, свежие сначала. */
export function pastMuns<T extends MunItem>(list: T[], today = tashkentToday()): T[] {
  return list
    .filter((m) => m.published)
    .filter((m) => {
      const end = daysUntil(m.endDate ?? m.startDate, today);
      return end !== null && end < 0;
    })
    .sort((a, b) => (b.startDate ?? "").localeCompare(a.startDate ?? ""));
}

/** Заглушка «Will announce soon» — место председателя, которого ещё не объявили. */
export const TBA_PHOTO = "/muns/people/tba.svg";
export const isTbaPerson = (p: Pick<MunPerson, "photo">) => p.photo === TBA_PHOTO;
/** Настоящие председатели MUN (без заглушек). */
export const chairsOf = (m: Pick<MunItem, "committees">) => m.committees.flatMap((c) => c.chairs).filter((p) => !isTbaPerson(p));

// ── Ссылки ──

/** Основа адресов uniMUNs: /muns на основном сайте, позже — свой поддомен (NEXT_PUBLIC_MUN_BASE). */
export function munBase(site: string, env = typeof process !== "undefined" ? process.env.NEXT_PUBLIC_MUN_BASE : undefined): string {
  return (env || `${site.replace(/\/$/, "")}/muns`).replace(/\/$/, "");
}
export const munPath = (id: string) => `/muns/${encodeURIComponent(id)}`;
export const munUrl = (base: string, id: string) => `${base}/${encodeURIComponent(id)}`;

/** Регистрация через UniHelper: заявка ивента откроется сама (форма заполнится из аккаунта). */
export const munApplyPath = (eventId: string) => `/events?ev=${encodeURIComponent(eventId)}&join=1`;

/** Ссылка на Telegram из «@name», «name» или t.me-ссылки. */
export function tgLink(handle: string | null | undefined): string | null {
  const h = (handle ?? "").trim().replace(/^https?:\/\/t\.me\//i, "").replace(/^@/, "").replace(/\/.*$/, "");
  return /^[a-zA-Z0-9_]{4,32}$/.test(h) ? `https://t.me/${h}` : null;
}
export function igLink(handle: string | null | undefined): string | null {
  const h = (handle ?? "").trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/^@/, "").replace(/\/.*$/, "");
  return /^[a-zA-Z0-9_.]{2,30}$/.test(h) ? `https://instagram.com/${h}` : null;
}

// ── Список для бота: «Название — дата — цена», название кликабельное ──

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function munListLines(list: MunItem[], base: string, lang: MunLang = "ru"): string[] {
  return list.map((m, i) => `${i + 1}. <a href="${esc(munUrl(base, m.id))}">${esc(m.name)}</a> — ${esc(munDates(m, lang))} — ${esc(priceLabel(m, lang))}`);
}

// ── Календарь (.ics) ──

const icsText = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const icsDate = (iso: string) => iso.replace(/-/g, "");
const nextDay = (iso: string) => new Date(new Date(`${iso}T00:00:00Z`).getTime() + 86_400_000).toISOString().slice(0, 10);

/** Календарь: сам MUN (весь день) и дедлайн регистрации, если есть. Пусто — дат нет. */
export function munIcs(m: MunItem, base: string, stamp = new Date()): string {
  const events: string[] = [];
  const dt = stamp.toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  const url = munUrl(base, m.id);
  const where = [m.venue, m.city].filter(Boolean).join(", ");
  if (m.startDate && ISO.test(m.startDate)) {
    events.push(["BEGIN:VEVENT", `UID:mun-${m.id}@unihelper.net`, `DTSTAMP:${dt}`, `DTSTART;VALUE=DATE:${icsDate(m.startDate)}`, `DTEND;VALUE=DATE:${icsDate(nextDay(m.endDate && ISO.test(m.endDate) ? m.endDate : m.startDate))}`, `SUMMARY:${icsText(m.name)}`, ...(where ? [`LOCATION:${icsText(where)}`] : []), `URL:${url}`, `DESCRIPTION:${icsText(`${priceLabel(m)} · ${url}`)}`, "END:VEVENT"].join("\r\n"));
  }
  if (m.regDeadline && ISO.test(m.regDeadline)) {
    events.push(["BEGIN:VEVENT", `UID:mun-${m.id}-deadline@unihelper.net`, `DTSTAMP:${dt}`, `DTSTART;VALUE=DATE:${icsDate(m.regDeadline)}`, `DTEND;VALUE=DATE:${icsDate(nextDay(m.regDeadline))}`, `SUMMARY:${icsText(`Дедлайн регистрации: ${m.name}`)}`, `URL:${url}`, "END:VEVENT"].join("\r\n"));
  }
  if (!events.length) return "";
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//UniHelper//uniMUNs//RU", "CALSCALE:GREGORIAN", ...events, "END:VCALENDAR", ""].join("\r\n");
}

// ── «Добавить свой MUN» ──

/** Человек в Telegram для «Написать в Telegram» на странице «Добавить свой MUN» (меняется переменной NEXT_PUBLIC_MUN_CONTACT_TG). */
export const MUN_CONTACT_TG = (typeof process !== "undefined" ? process.env.NEXT_PUBLIC_MUN_CONTACT_TG : "") || "artalafif";

// ── Подписи ──

export const FORMAT_LABEL: Record<MunFormat, string> = { offline: "Очно", online: "Онлайн", hybrid: "Очно и онлайн" };
export const LEVEL_LABEL: Record<MunLevel, string> = { school: "Для школьников", university: "Для студентов", open: "Для всех" };
export const COMMITTEE_LEVEL_LABEL: Record<CommitteeLevel, string> = { beginner: "Для новичков", intermediate: "Средний уровень", advanced: "Для опытных" };

/** Пустой MUN — шаблон для админки. */
export function emptyMun(id = "new-mun"): MunItem {
  return {
    id, name: "", shortName: "", edition: "", startDate: null, endDate: null, city: "", venue: "", format: "offline", price: "", free: false, chairsTba: false,
    regDeadline: null, regUrl: null, eventId: null, organizer: "", website: null, telegram: null, instagram: null, language: "", level: null,
    description: "", descriptionUz: "", descriptionEn: "", cover: null, logo: null, brandColor: null, committees: [], team: [], schedule: [], awards: "", published: true,
  };
}

/** Описание на языке сайта (нет перевода — русское). */
export function munDescription(m: Pick<MunItem, "description" | "descriptionUz" | "descriptionEn">, lang: MunLang): string {
  return (lang === "uz" ? m.descriptionUz : lang === "en" ? m.descriptionEn : "").trim() || m.description;
}

// ── Юни: MUNы в ответе ──

/** Вопрос о Model UN (MUN, МУН, Model United Nations, «модель ООН»). */
export function asksAboutMun(text: string): boolean {
  return /(?<![\p{L}\d])(MUN(s|ы|ов|ах|е|у|а|ом|lar|ga|da)?|МУН(ы|ов|ах|е|у|а|ом)?|чеир\p{L}*|делегат\p{L}*)(?![\p{L}\d])|model\s+(un|united\s+nations)|модел\p{L}*\s+оон|study\s*guide|position\s*paper/iu.test(text);
}

/** Блок для промпта Юни: ближайшие MUNы с датами, ценой, дедлайном и ссылкой (данные — от организаторов через админку). */
export function munPromptBlock(list: MunItem[], base: string, today = tashkentToday(), max = 8): string {
  const up = upcomingMuns(list, today).slice(0, max);
  if (!up.length) return `Ближайших MUNов в базе uniMUNs сейчас нет. Весь список и «Добавить свой MUN»: ${base}`;
  const rows = up.map((m) => {
    const r = regState(m, today);
    const reg = m.regDeadline ? `регистрация до ${munDates({ startDate: m.regDeadline, endDate: null }, "ru", false)}${r.kind === "closed" ? " (закрыта)" : ""}` : r.kind === "open" ? "регистрация открыта" : "";
    const coms = m.committees.length ? `комитеты: ${m.committees.map((c) => c.name).slice(0, 8).join(", ")}` : "";
    return `- ${m.name} — ${munDates(m)} — ${[m.city, m.venue].filter(Boolean).join(", ") || FORMAT_LABEL[m.format]} — ${priceLabel(m)}${reg ? ` — ${reg}` : ""}${coms ? ` — ${coms}` : ""} — ${munUrl(base, m.id)}`;
  });
  return `${rows.join("\n")}\nВесь список, комитеты и чеиры: ${base}; гайд для новичков: ${base}/guide; инструмент для чеиров: ${base}/chair`;
}

// ── Цена: бесплатно / платно и сумма в сумах для фильтра ──

/** Сумов за доллар — по курсу из lib/costs (FX_USD.UZS = долларов за сум). */
const UZS_PER_USD = 12_500;

export type MunPrice = { kind: "free" | "paid" | "unknown"; uzs: number | null };

/** Разбор цены из текста организатора: «150 000 сум», «150k», «$10», «бесплатно». Неизвестно — unknown. */
export function munPrice(m: Pick<MunItem, "free" | "price">): MunPrice {
  const t = (m.price ?? "").trim();
  if (m.free || /бесплат|free|bepul|tekin/i.test(t)) return { kind: "free", uzs: 0 };
  const num = t.match(/(\d[\d\s\u00a0.,]*)\s*(k|к|тыс|ming)?/i);
  if (!num) return { kind: t ? "paid" : "unknown", uzs: null };
  const raw = num[1].replace(/[\s\u00a0]/g, "");
  // «150.000» и «150,000» — разделители тысяч; «10.5» — дробь.
  const n = /^\d{1,3}([.,]\d{3})+$/.test(raw) ? Number(raw.replace(/[.,]/g, "")) : Number(raw.replace(",", "."));
  if (!Number.isFinite(n) || n <= 0) return { kind: "paid", uzs: null };
  const amount = num[2] ? n * 1000 : n;
  const usd = /\$|usd|доллар/i.test(t);
  const eur = /€|eur|евро/i.test(t);
  const uzs = usd ? amount * UZS_PER_USD : eur ? amount * UZS_PER_USD * 1.16 : amount;
  return { kind: "paid", uzs: Math.round(uzs) };
}

export type MunFilter = { q: string; open: boolean; cost: "all" | "free" | "paid"; maxPrice: number | null; city: string; format: "" | MunFormat };
export const EMPTY_FILTER: MunFilter = { q: "", open: false, cost: "all", maxPrice: null, city: "", format: "" };

/** Фильтр списка MUN: поиск по названию, комитетам, организатору и городу; открытая регистрация; бесплатные/платные; цена до…; город; формат. */
export function filterMuns(list: MunItem[], f: MunFilter, today = tashkentToday()): MunItem[] {
  const q = f.q.trim().toLowerCase();
  return list.filter((m) => {
    if (q && !`${m.name} ${m.shortName} ${m.organizer} ${m.city} ${m.committees.map((c) => `${c.name} ${c.fullName} ${c.agenda.join(" ")}`).join(" ")}`.toLowerCase().includes(q)) return false;
    if (f.open && regState(m, today).kind !== "open") return false;
    const p = munPrice(m);
    if (f.cost === "free" && p.kind !== "free") return false;
    if (f.cost === "paid" && p.kind !== "paid") return false;
    if (f.maxPrice !== null && !(p.kind === "free" || (p.uzs !== null && p.uzs <= f.maxPrice))) return false;
    if (f.city && m.city.trim() !== f.city) return false;
    if (f.format && !(m.format === f.format || (m.format === "hybrid" && f.format !== "hybrid"))) return false;
    return true;
  });
}

/** Ближайшие по месяцам: [«январь 2027», MUNы]; без даты — в конце отдельной группой (ключ null). */
export function munsByMonth(list: MunItem[], lang: MunLang = "ru"): { key: string | null; label: string; items: MunItem[] }[] {
  const groups = new Map<string | null, MunItem[]>();
  for (const m of list) {
    const k = m.startDate ? m.startDate.slice(0, 7) : null;
    groups.set(k, [...(groups.get(k) ?? []), m]);
  }
  const tba = lang === "en" ? "Date to be announced" : lang === "uz" ? "Sana aniqlanmoqda" : "Дата уточняется";
  return [...groups.entries()]
    .sort(([a], [b]) => (a === null ? 1 : b === null ? -1 : a.localeCompare(b)))
    .map(([k, items]) => ({
      key: k,
      label: k ? new Intl.DateTimeFormat(LOCALE[lang], { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${k}-01T00:00:00Z`)) : tba,
      items,
    }));
}
