// Сезонное оформление сайта (зима): включается и выключается в админке («Оформление»), хранится в bot_settings
// под ключом SEASON_KEY. Это только дополнительный слой поверх обычного стиля: снег, гирлянда, снежные шапки.
// Чистые функции — без зависимостей от сервера и браузера (с тестами).

export type Season = {
  /** Главный переключатель: без него ничего зимнего не показывается. */
  winter: boolean;
  /** Снегопад поверх страницы. */
  snow: boolean;
  /** Гирлянда под меню главной и под шапкой кабинета. */
  garland: boolean;
  /** Снежные шапки на карточках. */
  caps: boolean;
  /** Ёлочные шары на нитях, лис со снегом на шапочке, письмо-подарок с лентой. */
  decor: boolean;
  /** Поздравление на первом экране главной (декабрь — «С наступающим», 1–14 января — «С Новым годом»). */
  greeting: boolean;
};

export const SEASON_KEY = "site_season";
export const SEASON_LS = "uh-season";
export const DEFAULT_SEASON: Season = { winter: false, snow: true, garland: true, caps: true, decor: true, greeting: true };

/** Приводит любое сохранённое значение к Season (неизвестное — по умолчанию). */
export function parseSeason(v: unknown): Season {
  const o = v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  const b = (k: keyof Season) => (typeof o[k] === "boolean" ? (o[k] as boolean) : DEFAULT_SEASON[k]);
  return { winter: b("winter"), snow: b("snow"), garland: b("garland"), caps: b("caps"), decor: b("decor"), greeting: b("greeting") };
}

/** Страницы без украшений: мок-экзамен (ничего не должно отвлекать), админка, бланк сертификата, опубликованное портфолио,
 * пульт чеира uniMUNs и экран проектора. */
const QUIET = [/^\/mocks\/run(\/|$)/, /^\/admin(\/|$)/, /^\/cert\//, /^\/p\//, /^\/muns\/chair\/[^/]+/];
export function seasonAllowed(path: string): boolean {
  return !QUIET.some((r) => r.test(path));
}

/** Какие части показывать на этой странице. */
export type SeasonParts = { snow: boolean; garland: boolean; caps: boolean; decor: boolean; greeting: boolean };
export function seasonParts(s: Season, path: string): SeasonParts {
  const on = s.winter && seasonAllowed(path);
  return { snow: on && s.snow, garland: on && s.garland, caps: on && s.caps, decor: on && s.decor, greeting: on && s.greeting };
}

/** Какое поздравление сейчас уместно (по дате в Ташкенте): декабрь — «скоро», 1–14 января — «наступил», иначе нет. */
export function greetingKind(now: Date): { kind: "soon" | "ny"; year: number } | null {
  const t = new Date(now.getTime() + 5 * 3600 * 1000); // UTC+5
  const m = t.getUTCMonth(), d = t.getUTCDate(), y = t.getUTCFullYear();
  if (m === 11) return { kind: "soon", year: y + 1 };
  if (m === 0 && d <= 14) return { kind: "ny", year: y };
  return null;
}


