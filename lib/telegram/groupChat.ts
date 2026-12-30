// Юни в групповом чате: к ней ли обращаются, о поступлении вопрос или просто разговор, память об участниках
// и короткая история разговора. Чистые функции, с тестами. Экономия: разговор «за жизнь» идёт коротким промптом
// без базы знаний, заметку об участнике Юни обновляет в том же ответе скрытой меткой (без второго запроса к ИИ).

// ── Обращение к Юни ──

/** «Юни, …», «Yuni …», «Юня!» в начале сообщения — обращение по имени. */
const NAME_CALL = /^\s*(юни|юня|yuni|yuniy|юнечка)(?=[\s,.!?:;—-]|$)/i;

export function calledByName(text: string): boolean {
  return NAME_CALL.test(text);
}

/** Текст без обращения по имени и упоминания бота. */
export function stripAddress(text: string, bot: string): string {
  let t = text.replace(NAME_CALL, "");
  if (bot) t = t.replace(new RegExp(`@${bot}\\b`, "ig"), "");
  return t.replace(/^[\s,.!:;—-]+/, "").trim();
}

// ── О поступлении или просто разговор ──

const ADMISSIONS =
  /(вуз|универ|институт|колледж|лице|поступ|абитур|грант|стипенд|скидк|обучени|учёб|учеб|бакалавр|магистр|foundation|studienkolleg|ielts|toefl|duolingo|sat\b|act\b|gpa|балл|экзамен|тест|олимпиад|эссе|мотивацион|рекомендац|портфолио|документ|аттестат|апостил|нострифик|виза|дедлайн|срок|заявк|common app|ucas|gks|daad|mext|csc|türkiye|turkiye|hungaricum|эл-юрт|el-yurt|university|college|admission|apply|scholarship|tuition|essay|deadline|visa|exam|degree|major|oliy|universitet|kirish|qabul|imtihon|grant|stipendiya|o['ʻ’]qish|hujjat|insho|chet\s?el|за рубеж|за границ|abroad|study)/i;

/**
 * Режим ответа: admissions — полный промпт с базой знаний и требованиями вузов; chat — короткий разговор.
 * Названная страна или вуз (`topical`) — всегда admissions.
 */
export function chatMode(text: string, topical = false): "admissions" | "chat" {
  return topical || ADMISSIONS.test(text) ? "admissions" : "chat";
}

// ── Память об участнике ──

export const NOTE_MAX = 300;

/** Заметка без контактов: телефоны, почта, ссылки, @ники, длинные числа — убираем; до 300 знаков. */
export function cleanNote(raw: string | null | undefined): string | null {
  const t = (raw ?? "")
    .replace(/https?:\/\/\S+|www\.\S+|t\.me\/\S+/gi, "")
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "")
    .replace(/@\w{3,}/g, "")
    .replace(/\+?\d[\d\s()-]{7,}\d/g, "")
    .replace(/[<>]/g, "")
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;:])/g, "$1")
    .replace(/([,;:])(?:\s*[,;:])+/g, "$1")
    .replace(/[\s,;:—-]+$/, "")
    .trim();
  if (t.length < 3 || /^(нет|ничего|none|-|—)$/i.test(t)) return null;
  return t.length > NOTE_MAX ? `${t.slice(0, NOTE_MAX - 1).trimEnd()}…` : t;
}

/** Заметка без имени в начале («Аня, 10 класс…» → «10 класс…»): имя и так видно в чате, в заметке оно лишнее. */
export function noteWithoutName(note: string, name: string): string {
  const first = name.trim().split(/\s+/)[0] ?? "";
  if (first.length < 2) return note;
  const esc = first.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const t = note.replace(new RegExp(`^${esc}[,:;—\\s-]+`, "i"), "").trim();
  return t.length >= 3 ? t.charAt(0).toUpperCase() + t.slice(1) : note;
}

/** Скрытая метка в конце ответа: [[память: …]] (или [[memory: …]], [[xotira: …]]) — новая заметка об этом человеке. */
const MEMORY_TAG = /\[\[\s*(?:память|memory|xotira)\s*:\s*([\s\S]*?)\]\]/gi;

/** Отделить заметку от ответа: текст без меток и последняя заметка (null — метки нет). */
export function extractMemory(answer: string): { text: string; note: string | null } {
  let note: string | null = null;
  for (const m of answer.matchAll(MEMORY_TAG)) note = m[1] ?? null;
  const text = answer
    .replace(MEMORY_TAG, "")
    .replace(/\[\[[^\]]{0,400}\]\]/g, "")
    .replace(/ {2,}/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  // Пустая или негодная метка заметку не стирает (стереть — /forget).
  return { text, note: note === null ? null : cleanNote(note) };
}

// ── История разговора в чате ──

export interface Turn {
  /** Telegram id спросившего. */
  u: number;
  /** Имя спросившего (для промпта). */
  n: string;
  q: string;
  a: string;
  /** id сообщений Юни в чате — ответ на любое из них продолжает разговор. */
  mids: number[];
  t: number;
}

export const TURNS_KEEP = 8;
const TURNS_TTL = 6 * 3600_000;
const TURNS_PROMPT_TTL = 3 * 3600_000;

export function parseTurns(raw: unknown, now: number): Turn[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((x): x is Turn => Boolean(x) && typeof x === "object" && typeof (x as Turn).t === "number" && Array.isArray((x as Turn).mids))
    .filter((x) => now - x.t < TURNS_TTL)
    .slice(-TURNS_KEEP);
}

/** Добавить реплику: короткие вопрос и ответ, только свежие, не больше 8. */
export function pushTurn(turns: Turn[], turn: Turn, now: number): Turn[] {
  const short: Turn = { ...turn, n: turn.n.slice(0, 40), q: turn.q.slice(0, 300), a: turn.a.slice(0, 600), mids: turn.mids.slice(0, 4) };
  return [...parseTurns(turns, now), short].slice(-TURNS_KEEP);
}

/** Ответили на сообщение Юни из недавнего разговора. */
export function isYuniMessage(turns: Turn[], messageId: number | undefined): Turn | null {
  if (!messageId) return null;
  return turns.find((t) => t.mids.includes(messageId)) ?? null;
}

/** Последние реплики для промпта (не старше 3 ч, до 4): кто спросил, что ответила Юни — коротко. */
export function turnsBlock(turns: Turn[], now: number, max = 4): string {
  return turns
    .filter((t) => now - t.t < TURNS_PROMPT_TTL)
    .slice(-max)
    .map((t) => `${t.n}: ${t.q.slice(0, 200)}\nЮни: ${t.a.slice(0, 300)}`)
    .join("\n\n");
}

// ── Лимиты (экономия ИИ) ──

/** В день на чат и на человека; пауза между ответами одному человеку. */
export const CHAT_LIMITS = { perChat: 80, perUser: 15, cooldownMs: 6000 };

// ── Ответ на ответ Юни: вопрос это или «спасибо» ──

/** Ответ на сообщение Юни продолжает разговор, если это не просто «спасибо/ок/ахах». */
export function continuesTalk(text: string): boolean {
  const t = text.trim();
  if (/\?/.test(t)) return true;
  if (/^(спасибо|спс|пасиб|благодарю|ок|окей|ok|okay|ага|понял|поняла|ясно|хорошо|круто|класс|супер|rahmat|raxmat|tushundim|xo['ʻ’]p|thanks|thank you|thx|lol|ахах\S*|хаха\S*|\)+)[!.)\s]*$/i.test(t)) return false;
  return t.split(/\s+/).length >= 2;
}
