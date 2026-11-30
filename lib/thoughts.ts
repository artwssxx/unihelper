// Некоторые бесплатные модели (Gemma 4 через Gemini API) пишут ход рассуждений прямо в ответ: <thought>…</thought>.
// Ученику и парсеру JSON он не нужен — вырезаем и в целом ответе, и в потоке (теги могут прийти по кускам).

const OPEN = "<thought>";
const CLOSE = "</thought>";

/** Убрать все блоки рассуждений; незакрытый блок в начале — весь ответ ещё рассуждение. */
export function stripThoughts(text: string): string {
  let out = text.replace(/<thought>[\s\S]*?<\/thought>/g, "");
  const open = out.indexOf(OPEN);
  if (open >= 0) out = out.slice(0, open);
  return out.replace(/^\s+/, "");
}

/** Фильтр для потока: feed(кусок) → текст, который можно показать. */
export function thoughtFilter() {
  let buf = "";
  let inside = false;
  let started = false; // уже выдали текст ответа (после него рассуждений не ждём)
  return {
    feed(chunk: string): string {
      buf += chunk;
      let out = "";
      for (;;) {
        if (inside) {
          const end = buf.indexOf(CLOSE);
          if (end < 0) {
            buf = buf.slice(-CLOSE.length); // ждём закрывающий тег
            return out;
          }
          buf = buf.slice(end + CLOSE.length).replace(/^\s+/, "");
          inside = false;
          continue;
        }
        const at = buf.indexOf(OPEN);
        if (at >= 0) {
          out += buf.slice(0, at);
          buf = buf.slice(at + OPEN.length);
          inside = true;
          continue;
        }
        // Хвост может быть началом тега «<thou…» — придержим его.
        const keep = started ? 0 : partialTail(buf);
        out += buf.slice(0, buf.length - keep);
        buf = buf.slice(buf.length - keep);
        if (out.trim()) started = true;
        return out;
      }
    },
    /** Остаток после конца потока (незакрытое рассуждение не выдаём). */
    flush(): string {
      const rest = inside ? "" : buf;
      buf = "";
      return rest;
    },
  };
}

function partialTail(s: string): number {
  for (let n = Math.min(OPEN.length - 1, s.length); n > 0; n--) if (OPEN.startsWith(s.slice(-n))) return n;
  return 0;
}
