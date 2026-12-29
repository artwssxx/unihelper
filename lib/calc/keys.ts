// Правка строки калькулятора с экранной клавиатуры: вставка у курсора (с заменой выделения),
// стирание, курсор влево/вправо, дробь. Чистая функция: текст и курсор → новый текст и курсор.

export type KeyAction =
  | { insert: string; caret?: number }
  | { cmd: "left" | "right" | "back" | "frac" };

export type Edit = { text: string; caret: number };

const MAX = 200;

/** Применить клавишу к строке: start/end — выделение (курсор, если равны). Длина строки — не больше 200 символов. */
export function applyKey(text: string, start: number, end: number, a: KeyAction): Edit {
  const s = Math.max(0, Math.min(start, text.length));
  const e = Math.max(s, Math.min(end, text.length));
  if ("insert" in a) {
    const next = text.slice(0, s) + a.insert + text.slice(e);
    if (next.length > MAX) return { text, caret: s };
    return { text: next, caret: s + a.insert.length + (a.caret ?? 0) };
  }
  switch (a.cmd) {
    case "back":
      if (s !== e) return { text: text.slice(0, s) + text.slice(e), caret: s };
      if (s === 0) return { text, caret: 0 };
      return { text: text.slice(0, s - 1) + text.slice(s), caret: s - 1 };
    case "left":
      return { text, caret: Math.max(0, s - 1) };
    case "right":
      return { text, caret: Math.min(text.length, e + 1) };
    case "frac": {
      // Выделение → (выделение)/(); после числа, буквы или скобки — «/()», курсор в знаменателе; иначе ()/().
      if (s !== e) return applyKey(text, s, e, { insert: `(${text.slice(s, e)})/()`, caret: -1 });
      const before = text.slice(0, s).trimEnd();
      if (/[0-9a-zA-Zπ.)\]|!]$/.test(before)) return applyKey(text, s, e, { insert: "/()", caret: -1 });
      return applyKey(text, s, e, { insert: "()/()", caret: -4 });
    }
  }
}
