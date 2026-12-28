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
  /** Снежные шапки на карточках и зимний лис на первом экране. */
  caps: boolean;
};

export const SEASON_KEY = "site_season";
export const SEASON_LS = "uh-season";
export const DEFAULT_SEASON: Season = { winter: false, snow: true, garland: true, caps: true };

/** Приводит любое сохранённое значение к Season (неизвестное — по умолчанию). */
export function parseSeason(v: unknown): Season {
  const o = v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  const b = (k: keyof Season) => (typeof o[k] === "boolean" ? (o[k] as boolean) : DEFAULT_SEASON[k]);
  return { winter: b("winter"), snow: b("snow"), garland: b("garland"), caps: b("caps") };
}

/** Страницы без украшений: мок-экзамен (ничего не должно отвлекать), админка, бланк сертификата, опубликованное портфолио. */
const QUIET = [/^\/mocks\/run(\/|$)/, /^\/admin(\/|$)/, /^\/cert\//, /^\/p\//];
export function seasonAllowed(path: string): boolean {
  return !QUIET.some((r) => r.test(path));
}

/** Какие части показывать на этой странице. */
export function seasonParts(s: Season, path: string): { snow: boolean; garland: boolean; caps: boolean } {
  const on = s.winter && seasonAllowed(path);
  return { snow: on && s.snow, garland: on && s.garland, caps: on && s.caps };
}

/** Флаги для <html>: data-winter (зима включена) и data-winter-caps — их ставит скрипт в <head> до отрисовки по кешу. */
export function seasonFlags(s: Season): string {
  if (!s.winter) return "";
  return ["w", s.snow ? "s" : "", s.garland ? "g" : "", s.caps ? "c" : ""].join("");
}
