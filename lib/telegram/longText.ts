// Длинный ответ Юни в Telegram: лимит сообщения — 4096 знаков, поэтому делим на 2–4 сообщения по границам
// абзацев, строк и предложений (ссылки и слова не режем). Чистые функции, с тестами.

export const TG_TEXT_LIMIT = 4096;

const SEPARATORS: [RegExp, string][] = [
  [/\n{2,}/, "\n\n"],
  [/\n/, "\n"],
  [/(?<=[.!?…»)])\s+/, " "],
  [/\s+/, " "],
];

/** Кусок длиннее лимита — режем мельче: абзацы → строки → предложения → слова → по знакам. */
function pieces(text: string, limit: number, level = 0): string[] {
  if (text.length <= limit) return [text];
  if (level >= SEPARATORS.length) {
    const out: string[] = [];
    for (let i = 0; i < text.length; i += limit) out.push(text.slice(i, i + limit));
    return out;
  }
  const [re, glue] = SEPARATORS[level]!;
  const parts = text.split(re).filter((p) => p.length > 0);
  if (parts.length < 2) return pieces(text, limit, level + 1);
  const out: string[] = [];
  let cur = "";
  for (const p of parts) {
    const small = p.length > limit ? pieces(p, limit, level + 1) : [p];
    for (const s of small) {
      if (!cur) cur = s;
      else if (cur.length + glue.length + s.length <= limit) cur += glue + s;
      else {
        out.push(cur);
        cur = s;
      }
    }
  }
  if (cur) out.push(cur);
  return out;
}

/** Обрезать по последнему предложению или слову, чтобы влезло с «…». */
function cutTo(text: string, limit: number): string {
  if (text.length <= limit) return text;
  const room = text.slice(0, limit - 1);
  const sentence = Math.max(room.lastIndexOf(". "), room.lastIndexOf("\n"));
  const space = room.lastIndexOf(" ");
  const at = sentence > limit * 0.6 ? sentence + 1 : space > limit * 0.6 ? space : room.length;
  return `${room.slice(0, at).trimEnd()}…`;
}

/**
 * Разбить текст на сообщения не длиннее `limit` (запас под нумерацию и HTML-экранирование), не больше `maxParts`.
 * Если частей несколько — в конце каждой «1/3», «2/3»…; не влезло в maxParts — последняя часть обрезана с «…».
 */
export function splitMessage(text: string, opts: { limit?: number; maxParts?: number } = {}): string[] {
  const limit = Math.min(opts.limit ?? 3800, TG_TEXT_LIMIT - 16);
  const maxParts = Math.max(1, opts.maxParts ?? 4);
  const clean = text.trim();
  if (!clean) return [];
  if (clean.length <= limit) return [clean];
  let parts = pieces(clean, limit).map((p) => p.trim()).filter(Boolean);
  if (parts.length > maxParts) {
    const head = parts.slice(0, maxParts - 1);
    const rest = parts.slice(maxParts - 1).join("\n\n");
    parts = [...head, cutTo(rest, limit)];
  }
  if (parts.length === 1) return parts;
  return parts.map((p, i) => `${p}\n\n${i + 1}/${parts.length}`);
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Ответ ИИ (markdown) → HTML Telegram: ссылки [текст](https://…) — кликабельные, **жирный** — <b>, остальное экранировано. */
export function mdToTgHtml(text: string): string {
  let out = esc(text)
    .replace(/^#{1,6}\s*/gm, "")
    .replace(/\[([^\]\n]{1,200})\]\((https?:\/\/[^)\s]+)\)/g, (_, label: string, url: string) => `<a href="${url.replace(/"/g, "&quot;")}">${label}</a>`)
    .replace(/\*\*([^*\n]{1,300})\*\*/g, "<b>$1</b>");
  // Непарные ** — просто убираем.
  out = out.replace(/\*\*/g, "");
  return out;
}
