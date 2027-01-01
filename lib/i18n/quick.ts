// Быстрый перевод при смене языка: вместо загрузки всего словаря (≈ 380 КБ сжатого) страница отправляет
// на сервер только строки, которые видит сейчас (несколько КБ), и сразу применяет ответ. Полный словарь
// грузится параллельно и заменяет быстрый перевод, когда придёт (он нужен для текста, что появится позже).
// Пользовательский текст (translate="no"), поля ввода и код не собираются — их обходит тот же translateDom.

import { translateText, type Dict } from "./translate";

export const QUICK_LIMITS = { items: 1500, chars: 1200, total: 400_000 } as const;

/** Строки, которые переводчик запросит на этой странице: «сухой» проход без изменений в DOM. */
export function collectQueries(translate: (look: (s: string) => string | null) => { stop(): void }): string[] {
  const seen = new Set<string>();
  let total = 0;
  const t = translate((s) => {
    if (seen.size >= QUICK_LIMITS.items || s.length > QUICK_LIMITS.chars || !/[А-Яа-яЁё]/.test(s) || seen.has(s)) return null;
    if (total + s.length > QUICK_LIMITS.total) return null;
    seen.add(s);
    total += s.length;
    return null; // ничего не переводим — только запоминаем, что спросили
  });
  t.stop();
  return [...seen];
}

/** Сервер: перевод пачки строк по словарю. В ответ — только найденные переводы. */
export function translateMany(dict: Dict, texts: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!Array.isArray(texts)) return out;
  let total = 0;
  for (const t of texts.slice(0, QUICK_LIMITS.items)) {
    if (typeof t !== "string" || t.length > QUICK_LIMITS.chars) continue;
    total += t.length;
    if (total > QUICK_LIMITS.total) break;
    const tr = translateText(dict, t);
    if (tr != null && tr !== t) out[t] = tr;
  }
  return out;
}
