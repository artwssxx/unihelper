// Сроки подачи из черновиков ИИ и своих вузов: прошедшие наборы («Winter 2025») и пустые «сверить» без даты
// не показываем как действующие — вместо них «уточни сроки на сайте вуза». ИИ сроки не придумывает, мы их не дописываем.

export const CHECK_DEADLINES = "уточни сроки на сайте вуза";

// Месяцы на английском, немецком, русском и узбекском (как пишут карточки ИИ и ученики).
const MONTHS = [
  "jan(?:uary|uar)?|январ\\p{L}*|yanvar\\p{L}*",
  "feb(?:ruary|ruar)?|феврал\\p{L}*|fevral\\p{L}*",
  "mar(?:ch)?|märz|март\\p{L}*|mart",
  "apr(?:il)?|апрел\\p{L}*|aprel\\p{L}*",
  "may|mai|ма[йяе]",
  "june?|juni|июн\\p{L}*|iyun\\p{L}*",
  "july?|juli|июл\\p{L}*|iyul\\p{L}*",
  "aug(?:ust)?|август\\p{L}*|avgust\\p{L}*",
  "sep(?:t(?:ember)?)?|сентябр\\p{L}*|sentabr\\p{L}*|sentyabr\\p{L}*",
  "oct(?:ober)?|okt(?:ober)?|октябр\\p{L}*|oktabr\\p{L}*|oktyabr\\p{L}*",
  "nov(?:ember)?|ноябр\\p{L}*|noyabr\\p{L}*",
  "dec(?:ember)?|dez(?:ember)?|декабр\\p{L}*|dekabr\\p{L}*",
  // Граница слова без lookbehind: его нет в старых Safari.
].map((s) => new RegExp(`(?:^|[^\\p{L}])(?:${s})(?!\\p{L})`, "iu"));

const monthOf = (s: string): number | null => {
  const i = MONTHS.findIndex((re) => re.test(s));
  return i < 0 ? null : i;
};
const YEAR = /\b(?:19|20)\d{2}\b/g;
const yearsOf = (s: string) => [...s.matchAll(YEAR)].map((m) => Number(m[0]));

/**
 * Срок ещё может быть действующим: нет прошедшего года; если самый поздний год — текущий и указан месяц,
 * месяц ещё не прошёл. Сроки без года («Fall: 15 July») — ежегодные, их оставляем.
 */
export function isFreshDeadline(text: string, now: Date): boolean {
  const years = yearsOf(text);
  if (!years.length) return true;
  const last = Math.max(...years);
  const y = now.getFullYear();
  if (last !== y) return last > y;
  const m = monthOf(text);
  return m == null || m >= now.getMonth();
}

/** В записи есть сама дата (число или месяц), а не только «сверить». */
const hasDate = (s: string) => /\d/.test(s.replace(YEAR, "")) || monthOf(s) != null;

/** Структурные сроки из карточки вуза: только действующие и с датой. */
export function freshDeadlines<T extends { round: string; date: string }>(list: T[], now = new Date()): T[] {
  return list.filter((d) => hasDate(d.date) && isFreshDeadline(`${d.round} ${d.date}`, now));
}

/**
 * Текст сроков программы для показа: убираем прошедшие наборы и записи «раунд: сверить» без даты.
 * null — показывать нечего (тогда — CHECK_DEADLINES).
 */
export function freshDeadline(note: string | null | undefined, now = new Date()): string | null {
  const parts = (note ?? "")
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean)
    .filter((s) => {
      if (!isFreshDeadline(s, now)) return false;
      const m = /^([^:]{1,60}):\s*(.+)$/.exec(s);
      return m ? hasDate(m[2]) : true;
    });
  const out = parts.join("; ");
  // Остался только «сверить на сайте» — это не срок.
  return out && !/^(сверить|уточни)[^;]*$/i.test(out) ? out : null;
}
