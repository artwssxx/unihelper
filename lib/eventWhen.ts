// Когда проходит ивент: разбор даты и времени из текста (бот, админка) и подпись для сайта и бота.
// Дата и время — по отдельности: время можно не указывать, дату — тоже («дата уточняется»).
// Несколько дней подряд: «12–13.12», «15-16-17 декабря», «30.11–2.12». Всё по Ташкенту (UTC+5). Чистые функции.

export interface When {
  /** Первый день «ГГГГ-ММ-ДД»; пусто — дата уточняется. */
  date: string;
  /** Последний день многодневного ивента. */
  endDate?: string;
  /** Время начала «ЧЧ:ММ»; нет — без времени. */
  time?: string;
  /** Время окончания «ЧЧ:ММ». */
  endTime?: string;
}

const TZ_MS = 5 * 3600_000;
const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
/** Сегодня по Ташкенту. */
export const tashToday = (now = new Date()) => new Date(now.getTime() + TZ_MS).toISOString().slice(0, 10);
const dayMs = (s: string) => Date.parse(`${s}T00:00:00Z`);
const addDays = (s: string, n: number) => new Date(dayMs(s) + n * 86400_000).toISOString().slice(0, 10);

// Месяцы: русский, узбекский (латиница и кириллица), английский. Ключ — начало слова.
const MONTHS: [RegExp, number][] = [
  [/^(январ|yanvar|jan)/, 1], [/^(феврал|fevral|feb)/, 2], [/^(март|mart|mar)/, 3], [/^(апрел|aprel|apr)/, 4], [/^(ма[йя]|may)/, 5],
  [/^(июн|iyun|jun)/, 6], [/^(июл|iyul|jul)/, 7], [/^(август|avgust|aug)/, 8], [/^(сентябр|sentabr|sentyabr|sep)/, 9],
  [/^(октябр|oktabr|oktyabr|oct)/, 10], [/^(ноябр|noyabr|nov)/, 11], [/^(декабр|dekabr|dec)/, 12],
];
const monthOf = (w: string) => MONTHS.find(([re]) => re.test(w))?.[1] ?? null;

const HELP = "Напиши дату так: 12.12.2026, несколько дней — 12–13.12, со временем — 12.12 18:00.";

/** Время «18:00», «18.00», «18», «в 18:00», «с 10 до 18», «10:00–18:00». */
export function parseTime(input: string): { time: string; endTime?: string } | { error: string } {
  const s = norm(input).replace(/^(в|с|c|at|soat|from)\s+/, "").replace(/\s*(ч|час(ов|а)?|h)\.?$/, "");
  const one = String.raw`(\d{1,2})(?:[:.\s](\d{2}))?`;
  const m = s.match(new RegExp(`^${one}(?:\\s*(?:-|до|to|gacha)\\s*${one})?$`));
  if (!m) return { error: "Не понял время. Напиши так: 18:00 или 10:00–17:00." };
  const t = (h?: string, mm?: string) => (h == null ? null : +h <= 23 && +(mm ?? 0) <= 59 ? `${pad(+h)}:${pad(+(mm ?? 0))}` : "bad");
  const a = t(m[1], m[2]);
  const b = t(m[3], m[4]);
  if (a === "bad" || b === "bad" || !a) return { error: "Такого времени нет. Напиши так: 18:00." };
  if (b && b <= a) return { error: "Конец раньше начала. Напиши так: 10:00–17:00." };
  return b ? { time: a, endTime: b } : { time: a };
}

function norm(input: string) {
  return input.trim().toLowerCase().replace(/ё/g, "е").replace(/[–—−]/g, "-").replace(/\s+/g, " ");
}

/** Дни «12-13», «15, 16, 17», «12 и 13» → первый и последний; через запятую — только подряд. */
function dayRange(s: string): [number, number] | null {
  const parts = s.split(/\s*(?:-|,|\sи\s|\sva\s|\sand\s)\s*/).map(Number);
  if (parts.some((n) => !Number.isInteger(n) || n < 1 || n > 31)) return null;
  if (parts.length === 1) return [parts[0], parts[0]];
  // Два числа через дефис — диапазон («12–20»), иначе дни должны идти подряд.
  if (parts.length === 2 && /-/.test(s)) return parts[1] > parts[0] ? [parts[0], parts[1]] : null;
  for (let i = 1; i < parts.length; i++) if (parts[i] !== parts[i - 1] + 1) return null;
  return [parts[0], parts[parts.length - 1]];
}

const validDay = (y: number, m: number, d: number) => {
  const x = new Date(Date.UTC(y, m - 1, d));
  return x.getUTCFullYear() === y && x.getUTCMonth() === m - 1 && x.getUTCDate() === d;
};
const fullYear = (y: string | undefined) => (y ? (y.length === 2 ? 2000 + +y : +y) : NaN);

/**
 * Дата (и, если есть, время) из текста. Без года — ближайший такой день. Прошедшие даты не принимаем.
 * Примеры: «12.12.2026», «12.12 18:00», «12-13.12», «15-16-17 декабря», «30.11-2.12», «2026-12-12», «завтра в 18:00».
 */
export function parseWhen(input: string, now = new Date()): When | { error: string } {
  const s = norm(input).replace(/^(с|c|от|from)\s+/, "");
  const today = tashToday(now);
  let start: [number, number, number] | null = null; // [год|NaN, месяц, день]
  let end: [number, number, number] | null = null;
  let rest = "";
  let m: RegExpMatchArray | null;
  const num = String.raw`(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?`;
  if ((m = s.match(/^(сегодня|bugun|today|завтра|ertaga|tomorrow|послезавтра|indinga)(?:\s+(.*))?$/))) {
    const shift = /^(сегодня|bugun|today)$/.test(m[1]) ? 0 : /^(завтра|ertaga|tomorrow)$/.test(m[1]) ? 1 : 2;
    const [y, mo, d] = addDays(today, shift).split("-").map(Number);
    start = [y, mo, d];
    rest = m[2] ?? "";
  } else if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:\s*-\s*(\d{4})-(\d{1,2})-(\d{1,2}))?(?:[ t](.*))?$/))) {
    start = [+m[1], +m[2], +m[3]];
    if (m[4]) end = [+m[4], +m[5], +m[6]];
    rest = m[7] ?? "";
  } else if ((m = s.match(new RegExp(`^${num}\\s*-\\s*${num}(?:\\s+(.*))?$`)))) {
    // Через границу месяцев: «30.11-2.12».
    start = [fullYear(m[3]), +m[2], +m[1]];
    end = [fullYear(m[6]), +m[5], +m[4]];
    rest = m[7] ?? "";
  } else if ((m = s.match(/^(\d{1,2}(?:\s*(?:-|,|\sи\s|\sva\s|\sand\s)\s*\d{1,2})*)\s*[./]\s*(\d{1,2})(?:[./](\d{2,4}))?(?:\s+(.*))?$/))) {
    const r = dayRange(m[1]);
    if (!r) return { error: `Дни ивента — подряд. ${HELP}` };
    start = [fullYear(m[3]), +m[2], r[0]];
    end = [fullYear(m[3]), +m[2], r[1]];
    rest = m[4] ?? "";
  } else if ((m = s.match(/^(\d{1,2})\s*-?\s*([a-zа-яʻ'ʼ‘]+)\.?(?:\s+(\d{4}))?\s*-\s*(\d{1,2})\s*-?\s*([a-zа-яʻ'ʼ‘]+)\.?(?:\s+(\d{4}))?(?:\s+(.*))?$/)) && monthOf(m[2]) && monthOf(m[5])) {
    // «30 ноября - 2 декабря».
    start = [fullYear(m[3] ?? m[6]), monthOf(m[2])!, +m[1]];
    end = [fullYear(m[6]), monthOf(m[5])!, +m[4]];
    rest = m[7] ?? "";
  } else if ((m = s.match(/^(\d{1,2}(?:\s*(?:-|,|\sи\s|\sva\s|\sand\s)\s*\d{1,2})*)\s*-?\s*([a-zа-яʻ'ʼ‘]+)\.?(?:,?\s+(\d{4}))?(?:,?\s+(.*))?$/)) && monthOf(m[2])) {
    const r = dayRange(m[1]);
    if (!r) return { error: `Дни ивента — подряд. ${HELP}` };
    start = [fullYear(m[3]), monthOf(m[2])!, r[0]];
    end = [fullYear(m[3]), monthOf(m[2])!, r[1]];
    rest = m[4] ?? "";
  } else return { error: `Не понял дату. ${HELP}` };

  // Год не указан — ближайший такой день (если последний день уже прошёл в этом году — следующий год).
  const thisYear = +today.slice(0, 4);
  const yearGiven = !Number.isNaN(start[0]) || (end != null && !Number.isNaN(end[0]));
  let y1 = start[0];
  const [, mo1, d1] = start;
  let y2 = (end ?? start)[0];
  const [, mo2, d2] = end ?? start;
  if (Number.isNaN(y2)) y2 = Number.isNaN(y1) ? thisYear : mo2 < mo1 ? y1 + 1 : y1;
  if (Number.isNaN(y1)) y1 = mo1 > mo2 ? y2 - 1 : y2;
  if (!yearGiven && validDay(y2, mo2, d2) && ymd(y2, mo2, d2) < today) {
    y1 += 1;
    y2 += 1;
  }
  if (!validDay(y1, mo1, d1) || !validDay(y2, mo2, d2)) return { error: `Такой даты нет. ${HELP}` };
  const date = ymd(y1, mo1, d1);
  const endDate = ymd(y2, mo2, d2);
  if (endDate < date) return { error: "Последний день раньше первого. Проверь даты." };
  if ((dayMs(endDate) - dayMs(date)) / 86400_000 > 92) return { error: "Слишком долгий ивент — больше трёх месяцев. Проверь даты." };
  if (endDate < today) return { error: "Эта дата уже прошла. Напиши будущую дату." };
  if (dayMs(date) - dayMs(today) > 730 * 86400_000) return { error: "Слишком далеко — больше двух лет. Проверь год." };
  const out: When = { date, ...(endDate !== date ? { endDate } : {}) };
  const r = rest.trim();
  if (r) {
    const t = parseTime(r);
    if ("error" in t) return t;
    Object.assign(out, t);
  }
  return out;
}

/** Начало для сортировки (ISO): дата + время по Ташкенту; без времени — полночь; без даты — пусто. */
export function startsAtOf(w: Pick<When, "date" | "time">): string {
  if (!w.date) return "";
  return new Date(`${w.date}T${w.time ?? "00:00"}:00+05:00`).toISOString();
}

/** Дата и время по Ташкенту из ISO: «2026-12-12», «18:00». */
export function splitIso(iso: string): { date: string; time: string } | null {
  const ms = Date.parse(iso);
  if (!iso || Number.isNaN(ms)) return null;
  const t = new Date(ms + TZ_MS).toISOString();
  return { date: t.slice(0, 10), time: t.slice(11, 16) };
}

const TBA: Record<string, string> = { ru: "Дата уточняется", uz: "Sana aniqlanmoqda", en: "Date to be announced" };
// Названия месяцев — своими таблицами: в браузерах бывает без узбекских данных Intl («M12» вместо «dekabr»).
const MONTH: Record<string, string[]> = {
  ru: ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"],
  uz: ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
};

/** «12 декабря», «12-dekabr», «12 December»; с годом — «5 января 2027», «5-yanvar, 2027». dayText — вместо числа («12–13»). */
function dayLabel(date: string, lang: string, withYear: boolean, dayText?: string) {
  const [y, m, d] = date.split("-").map(Number);
  const l = MONTH[lang] ? lang : "ru";
  const day = dayText ?? String(d);
  const base = l === "uz" ? `${day}-${MONTH.uz[m - 1]}` : `${day} ${MONTH[l][m - 1]}`;
  return withYear ? (l === "uz" ? `${base}, ${y}` : `${base} ${y}`) : base;
}

/**
 * Подпись «когда»: «12 декабря, 18:00», «12–13 декабря», «30 ноября – 2 декабря, 10:00–17:00», «Дата уточняется».
 * lang — язык сайта (ru, uz, en); год показываем, только если он не текущий.
 */
export function fmtWhen(w: Partial<When> & { date?: string }, lang = "ru", now = new Date()): string {
  if (!w.date) return TBA[lang] ?? TBA.ru;
  const year = tashToday(now).slice(0, 4);
  const last = w.endDate && w.endDate !== w.date ? w.endDate : null;
  const withYear = (last ?? w.date).slice(0, 4) !== year;
  let days: string;
  if (!last) days = dayLabel(w.date, lang, withYear);
  else if (last.slice(0, 7) === w.date.slice(0, 7)) days = dayLabel(last, lang, withYear, `${+w.date.slice(8)}–${+last.slice(8)}`);
  else days = `${dayLabel(w.date, lang, withYear && w.date.slice(0, 4) !== last.slice(0, 4))} – ${dayLabel(last, lang, withYear)}`;
  const time = w.time ? (w.endTime ? `${w.time}–${w.endTime}` : w.time) : "";
  return time ? `${days}, ${time}` : days;
}
