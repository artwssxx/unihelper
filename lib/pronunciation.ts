// Произношение точнее, чем по одной расшифровке: (1) ИИ слушает саму запись Part 2 (звуки, ударение,
// интонация, разборчивость), (2) чтение вслух известного текста — код сравнивает распознанное с оригиналом
// и считает, какая доля слов понята (чем больше слов распознано неверно, тем ниже разборчивость).
// Итог по произношению считает код из обоих сигналов. Чистые функции.

export type SoundKey = "th" | "wv" | "ed" | "stress" | "other";
export const SOUND_LABEL: Record<SoundKey, string> = {
  th: "Звук th (think, weather)", wv: "W и V (very, west)", ed: "Окончание -ed (walked, decided)", stress: "Ударение в длинных словах", other: "Другие слова",
};

const NUM = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];
// Распознаватели пишут числа цифрами («3»): для сравнения с текстом приводим их к словам.
const words = (s: string) => s.toLowerCase().replace(/[’‘`]/g, "'").replace(/[^a-z0-9' ]+/g, " ").split(/\s+/).filter(Boolean).map((w) => (/^\d+$/.test(w) && +w <= 20 ? NUM[+w] : w));

export interface Mismatch { expected: string; heard: string | null; sound: SoundKey; /** Что не так (от ИИ, который слушал чтение). */ note?: string }
export interface ReadCheck { total: number; correct: number; wer: number; mismatches: Mismatch[]; extra: number }

export function soundOf(w: string): SoundKey {
  if (/th/.test(w)) return "th";
  if (/^(w|wh)|v/.test(w)) return "wv";
  if (/[^e]ed$|ted$|ded$/.test(w) && w.length > 4) return "ed";
  if (w.replace(/[^aeiouy]+/g, " ").trim().split(" ").length >= 3) return "stress";
  return "other";
}

/** Выравнивание слов оригинала и распознанного (расстояние Левенштейна по словам): какие слова не поняты. */
export function checkReading(reference: string, recognized: string): ReadCheck {
  const a = words(reference), b = words(recognized);
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  const mismatches: Mismatch[] = [];
  let i = a.length, j = b.length, extra = 0;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && d[i][j] === d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) {
      if (a[i - 1] !== b[j - 1]) mismatches.push({ expected: a[i - 1], heard: b[j - 1], sound: soundOf(a[i - 1]) });
      i--; j--;
    } else if (i > 0 && d[i][j] === d[i - 1][j] + 1) {
      mismatches.push({ expected: a[i - 1], heard: null, sound: soundOf(a[i - 1]) });
      i--;
    } else {
      extra++;
      j--;
    }
  }
  mismatches.reverse();
  const total = a.length;
  return { total, correct: total - mismatches.length, wer: total ? Math.round((d[a.length][b.length] / total) * 100) / 100 : 1, mismatches, extra };
}

/**
 * Добавить слова, которые ИИ услышал неверно при чтении (распознавание речи могло «исправить» их на правильные).
 * Учитываются только слова из текста и только те, что ещё не отмечены; доля понятых слов пересчитывается.
 */
export function mergeFlags(check: ReadCheck, reference: string, flags: { word: string; heard?: string | null; note?: string | null }[]): ReadCheck {
  const ref = new Set(words(reference));
  const marked = new Set(check.mismatches.map((m) => m.expected));
  const added: Mismatch[] = [];
  for (const f of flags) {
    const w = words(f.word)[0];
    if (!w || !ref.has(w) || marked.has(w)) {
      const m = check.mismatches.find((x) => x.expected === w);
      if (m && f.note && !m.note) m.note = f.note.slice(0, 120);
      continue;
    }
    marked.add(w);
    added.push({ expected: w, heard: f.heard?.trim() ? words(f.heard)[0] ?? null : null, sound: soundOf(w), ...(f.note ? { note: f.note.slice(0, 120) } : {}) });
  }
  if (!added.length) return check;
  const errors = Math.round(check.wer * check.total) + added.length;
  return { ...check, mismatches: [...check.mismatches, ...added], correct: Math.max(0, check.correct - added.length), wer: check.total ? Math.min(1, Math.round((errors / check.total) * 100) / 100) : 1 };
}

/** Какие группы звуков чаще всего мешали пониманию (по несовпавшим словам). */
export function soundSummary(m: Mismatch[]): { sound: SoundKey; words: string[] }[] {
  const by = new Map<SoundKey, string[]>();
  for (const x of m) by.set(x.sound, [...new Set([...(by.get(x.sound) ?? []), x.expected])]);
  return [...by.entries()].map(([sound, w]) => ({ sound, words: w.slice(0, 6) })).sort((x, y) => y.words.length - x.words.length);
}

/** Потолок по разборчивости чтения: чем больше слов не поняты, тем ниже возможная оценка. */
export function readingCap(wer: number): number {
  return wer <= 0.05 ? 9 : wer <= 0.1 ? 7.5 : wer <= 0.2 ? 6.5 : wer <= 0.35 ? 5.5 : 4.5;
}
/** Оценка только по чтению (если запись Part 2 послушать не удалось). */
export function readingBand(wer: number): number {
  return wer <= 0.05 ? 7 : wer <= 0.1 ? 6.5 : wer <= 0.2 ? 6 : wer <= 0.35 ? 5 : 4;
}

/**
 * Итог по произношению: оценка ИИ по звуку (главная), ограниченная разборчивостью чтения; без звука — по чтению;
 * без обоих — null (тогда используется прежняя оценка по тексту). Не выше беглости + 1.5.
 */
export function pronunciationBand(o: { audioBand: number | null; read: ReadCheck | null; fcBand: number | null }): number | null {
  let band: number | null = o.audioBand;
  if (o.read && o.read.total >= 15) band = band === null ? readingBand(o.read.wer) : Math.min(band, readingCap(o.read.wer));
  if (band === null) return null;
  if (o.fcBand !== null) band = Math.min(band, o.fcBand + 1.5);
  return Math.min(9, Math.max(0, Math.round(band * 2) / 2));
}
