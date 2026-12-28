// Заявки на ивенты UniHelper (registrationMode = "application"): форма из полей, согласия, оплата с чеком, статусы.
// Чистые функции без зависимостей — общие для сайта, сервера и бота (с тестами в eventForms.test.ts).

export const FIELD_TYPES = ["text", "textarea", "number", "email", "phone", "telegram", "url", "date", "select", "multiselect", "grid", "rank", "checkbox", "file", "info"] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

export const FIELD_TYPE_LABEL: Record<FieldType, string> = {
  text: "Строка", textarea: "Длинный ответ", number: "Число", email: "Почта", phone: "Телефон", telegram: "Telegram (@username)", url: "Ссылка", date: "Дата",
  select: "Выбор одного (список)", multiselect: "Выбор нескольких (галочки)", grid: "Сетка (выбор в каждой строке)", rank: "Приоритет (расставить по порядку)", checkbox: "Одна галочка (да/нет)", file: "Файл", info: "Пояснение (без ответа)",
};

/** Подставить из профиля ученика (он может поправить). */
export const PREFILL = { name: "Имя и фамилия", phone: "Телефон", email: "Почта", grade: "Класс / курс", city: "Город", school: "Школа / лицей" } as const;
export type Prefill = keyof typeof PREFILL;

/** Файл от организатора (оферта, регламент, положение) — кнопка «Открыть» у вопроса или согласия. */
export interface Attachment {
  url: string;
  /** Подпись кнопки, например «PDF-оферта и регламент». */
  name: string;
}
/** Показывать поле, только если на более ранний вопрос (выбор или галочка) дан один из ответов. */
export interface ShowIf {
  field: string;
  /** Варианты выбора; у галочки — «да» или «нет». */
  values: string[];
}
export interface FormField {
  id: string;
  type: FieldType;
  label: string;
  required?: boolean;
  /** Варианты выбора; у сетки — столбцы. */
  options?: string[];
  /**
   * Сетка (как «Сетка множественного выбора» в Google Формах): строки — например приоритеты «1»…«6», в каждой строке
   * выбирается один из вариантов (столбцов). Ответ — массив выбранных вариантов по строкам ("" — не выбрано).
   */
  rows?: string[];
  /** Сетка: каждый вариант можно выбрать только в одной строке (как «не больше одного ответа в столбце»). */
  oneColumn?: boolean;
  /**
   * Приоритет (type "rank"): варианты нажимают по порядку — 1-й выбор, 2-й… Ответ — массив вариантов в порядке приоритета,
   * каждый вариант не больше одного раза. rankTop — сколько первых мест расставить (нет — все варианты).
   */
  rankTop?: number;
  /** Выбор одного: большими кнопками (как «Есть команда / Участвую один») вместо списка. */
  display?: "list" | "buttons";
  help?: string;
  placeholder?: string;
  prefill?: Prefill | null;
  showIf?: ShowIf | null;
  attachment?: Attachment | null;
}
export interface Consent {
  id: string;
  text: string;
  required: boolean;
  attachment?: Attachment | null;
}
export interface PaymentCfg {
  enabled: boolean;
  amount: number | null;
  currency: string;
  card: string;
  holder: string;
  note: string;
  receiptRequired: boolean;
}
export interface ApplicationCfg {
  /** Владелец ивента — @username или числовой Telegram ID: ему в бот приходят заявки. На сайт не отдаётся. */
  owner?: string;
  /** Приём заявок до (ISO); пусто — до начала ивента. */
  deadline: string | null;
  /** Пояснение над формой. */
  intro: string;
  fields: FormField[];
  consents: Consent[];
  payment: PaymentCfg;
}

export const emptyApplication = (): ApplicationCfg => ({
  owner: "",
  deadline: null,
  intro: "",
  fields: [
    { id: "name", type: "text", label: "Имя и фамилия", required: true, prefill: "name" },
    { id: "phone", type: "phone", label: "Телефон", required: true, prefill: "phone" },
  ],
  consents: [{ id: "data", text: "Согласен(на) передать данные из заявки организатору ивента.", required: true }],
  payment: { enabled: false, amount: null, currency: "UZS", card: "", holder: "", note: "", receiptRequired: true },
});

// ── Статусы ────────────────────────────────────────────────────────────────

export const APP_STATUSES = ["submitted", "in_review", "needs_info", "accepted", "waitlist", "rejected", "cancelled"] as const;
export type AppStatus = (typeof APP_STATUSES)[number];
export const STATUS_LABEL: Record<AppStatus, string> = {
  submitted: "Отправлена", in_review: "На рассмотрении", needs_info: "Нужно уточнить", accepted: "Принята",
  waitlist: "Лист ожидания", rejected: "Отклонена", cancelled: "Отозвана",
};
/** Тон плашки статуса (классы из токенов дизайна). */
export const STATUS_TONE: Record<AppStatus, string> = {
  submitted: "bg-line-3 text-body", in_review: "bg-primary-soft text-primary-ink", needs_info: "bg-orange-soft text-orange-ink-2",
  accepted: "bg-green-soft text-green", waitlist: "bg-orange-soft text-orange-ink-2", rejected: "bg-red-soft text-red", cancelled: "bg-line-3 text-muted",
};
/** Статусы, которые ставит рассматривающий. */
export const REVIEW_STATUSES = ["in_review", "needs_info", "accepted", "waitlist", "rejected"] as const satisfies readonly AppStatus[];
/** Ученик может изменить заявку (и отозвать) только пока решение не принято. */
export const canEdit = (s: AppStatus) => s === "submitted" || s === "in_review" || s === "needs_info";
export const canWithdraw = (s: AppStatus) => s !== "cancelled" && s !== "rejected";

export interface HistoryItem {
  at: string;
  status: AppStatus;
  by: "student" | "owner" | "admin";
  reply?: string | null;
}

// ── Ответы ──────────────────────────────────────────────────────────────────

export type Answer = string | string[] | boolean;
export type Answers = Record<string, Answer>;
export type FileMeta = { field: string; path: string; name: string; type: string; size: number };

/** Файл заявки — до 4 МБ: каждый грузится отдельным запросом (лимит тела запроса на Vercel — 4,5 МБ). */
export const MAX_FILE = 4 * 1024 * 1024;
export const FILE_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"] as const;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?[\d\s()-]{7,20}$/;
const URL_RE = /^https?:\/\/[^\s]+\.[^\s]+$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

// ── Ветвления: поле видно, только если на управляющий вопрос дан нужный ответ ──

/** Поля, от которых может зависеть другое поле: выбор одного, нескольких и галочка. */
export const CONTROL_TYPES: FieldType[] = ["select", "multiselect", "checkbox"];
/** Варианты ответа управляющего поля (у галочки — «да» и «нет»). */
export const controlValues = (f: FormField): string[] => (f.type === "checkbox" ? ["да", "нет"] : f.options ?? []);

/** Видимые поля при этих ответах. Управляющее поле стоит выше и само должно быть видно. */
export function visibleFieldIds(cfg: Pick<ApplicationCfg, "fields">, answers: Answers): Set<string> {
  const vis = new Set<string>();
  const byId = new Map(cfg.fields.map((f) => [f.id, f]));
  for (const f of cfg.fields) {
    const cond = f.showIf;
    if (!cond?.field) {
      vis.add(f.id);
      continue;
    }
    const ctl = byId.get(cond.field);
    if (!ctl || !vis.has(ctl.id)) continue;
    const v = answers[ctl.id];
    const given = ctl.type === "checkbox" ? [v === true ? "да" : "нет"] : Array.isArray(v) ? v : typeof v === "string" && v ? [v] : [];
    if (given.some((x) => cond.values.includes(x))) vis.add(f.id);
  }
  return vis;
}

/** Telegram @username: 5–32 символа, латиница, цифры и «_», первая — буква. Храним с «@». */
export function normTelegram(v: string): string | null {
  const u = v.trim().replace(/^(https?:\/\/)?(t|telegram)\.me\//i, "").replace(/^@/, "");
  return /^[a-zA-Z][a-zA-Z0-9_]{4,31}$/.test(u) ? `@${u}` : null;
}

/** Ошибки заявки: { id поля или consent:<id> или receipt → текст }. Пустой объект — всё верно. Скрытые поля не проверяем. */
export function validateApplication(cfg: ApplicationCfg, answers: Answers, consents: Record<string, boolean>, files: { field: string }[]): Record<string, string> {
  const err: Record<string, string> = {};
  const vis = visibleFieldIds(cfg, answers);
  for (const f of cfg.fields) {
    if (f.type === "info" || !vis.has(f.id)) continue;
    const v = answers[f.id];
    if (f.type === "grid" || f.type === "rank") {
      const e = f.type === "grid" ? gridError(f, v) : rankError(f, v);
      if (e) err[f.id] = e;
      continue;
    }
    const empty = v == null || v === "" || v === false || (Array.isArray(v) && v.length === 0);
    if (f.type === "file") {
      if (f.required && !files.some((x) => x.field === f.id)) err[f.id] = "Прикрепи файл";
      continue;
    }
    if (empty) {
      if (f.required) err[f.id] = f.type === "checkbox" ? "Нужно отметить" : "Обязательное поле";
      continue;
    }
    const s = typeof v === "string" ? v.trim() : "";
    if (["text", "textarea", "number", "email", "phone", "telegram", "url", "date", "select"].includes(f.type) && typeof v !== "string") err[f.id] = "Неверное значение";
    else if (f.type === "text" && s.length > 300) err[f.id] = "Слишком длинно";
    else if (f.type === "textarea" && s.length > 4000) err[f.id] = "Слишком длинно";
    else if (f.type === "number" && !/^-?\d+([.,]\d+)?$/.test(s)) err[f.id] = "Нужно число";
    else if (f.type === "email" && !EMAIL.test(s)) err[f.id] = "Проверь почту";
    else if (f.type === "phone" && !PHONE.test(s)) err[f.id] = "Проверь номер";
    else if (f.type === "telegram" && !normTelegram(s)) err[f.id] = "Нужен @username: латиница, цифры и «_», от 5 символов";
    else if (f.type === "url" && !URL_RE.test(s)) err[f.id] = "Нужна ссылка https://…";
    else if (f.type === "date" && !DATE.test(s)) err[f.id] = "Нужна дата";
    else if (f.type === "select" && !(f.options ?? []).includes(s)) err[f.id] = "Выбери вариант из списка";
    else if (f.type === "multiselect" && !(Array.isArray(v) && v.every((x) => (f.options ?? []).includes(x)))) err[f.id] = "Выбери варианты из списка";
    else if (f.type === "checkbox" && typeof v !== "boolean") err[f.id] = "Неверное значение";
  }
  for (const c of cfg.consents) if (c.required && !consents[c.id]) err[`consent:${c.id}`] = "Нужно согласие";
  if (cfg.payment.enabled && cfg.payment.receiptRequired && !files.some((x) => x.field === "receipt")) err.receipt = "Прикрепи чек об оплате";
  return err;
}

/** Ошибка ответа на сетку: вариант из столбцов, в каждой строке (если обязательна), без повторов (если «один в столбце»). */
export function gridError(f: FormField, v: Answer | undefined): string | null {
  const rows = f.rows ?? [];
  const opts = f.options ?? [];
  const vals = Array.isArray(v) ? v : [];
  if (v != null && !Array.isArray(v)) return "Неверное значение";
  if (vals.length > rows.length || vals.some((x) => x !== "" && !opts.includes(x))) return "Выбери варианты из списка";
  const filled = rows.map((_, i) => vals[i] ?? "").filter(Boolean);
  if (f.required && filled.length < rows.length) return "Выбери вариант в каждой строке";
  if (f.oneColumn && new Set(filled).size !== filled.length) return "Каждый вариант — только в одной строке";
  return null;
}

/** Сколько мест расставить в поле «Приоритет»: rankTop, но не больше числа вариантов. */
export const rankNeed = (f: Pick<FormField, "options" | "rankTop">): number => {
  const n = (f.options ?? []).length;
  return f.rankTop && f.rankTop > 0 ? Math.min(f.rankTop, n) : n;
};

/** Ошибка ответа «Приоритет»: варианты из списка, без повторов, не больше нужного; обязательное — расставлены все места. */
export function rankError(f: FormField, v: Answer | undefined): string | null {
  if (v != null && !Array.isArray(v)) return "Неверное значение";
  const vals = Array.isArray(v) ? v : [];
  const need = rankNeed(f);
  if (vals.some((x) => !(f.options ?? []).includes(x)) || new Set(vals).size !== vals.length || vals.length > need) return "Выбери варианты из списка";
  if (f.required && vals.length < need) return need === (f.options ?? []).length ? "Расставь все варианты по порядку" : `Выбери ${need} по порядку`;
  return null;
}

/** Только видимые поля формы (лишнее и ответы скрытых веток отбрасываем), строки обрезаны, @username — с «@». */
export function cleanAnswers(cfg: ApplicationCfg, answers: Answers): Answers {
  const out: Answers = {};
  for (const f of cfg.fields) {
    if (f.type === "info" || f.type === "file") continue;
    const v = answers[f.id];
    if (v == null) continue;
    if (typeof v === "string") out[f.id] = f.type === "telegram" ? normTelegram(v) ?? v.trim().slice(0, 40) : v.trim().slice(0, f.type === "textarea" ? 4000 : 300);
    else if (typeof v === "boolean") out[f.id] = v;
    else if (Array.isArray(v) && f.type === "grid") out[f.id] = (f.rows ?? []).map((_, i) => (typeof v[i] === "string" ? (v[i] as string).slice(0, 200) : ""));
    else if (Array.isArray(v)) out[f.id] = v.filter((x) => typeof x === "string").slice(0, 30).map((x) => x.slice(0, 200));
  }
  const vis = visibleFieldIds(cfg, out);
  for (const id of Object.keys(out)) if (!vis.has(id)) delete out[id];
  return out;
}

/** Ответ для показа: галочка — «да/нет», список — через запятую. */
export function answerText(f: FormField, v: Answer | undefined): string {
  if (v == null || v === "") return "—";
  if (f.type === "grid") {
    const vals = Array.isArray(v) ? v : [];
    return (f.rows ?? []).map((r, i) => `${r} — ${vals[i] || "—"}`).join("; ") || "—";
  }
  if (f.type === "rank") {
    const vals = Array.isArray(v) ? v : [];
    return vals.length ? vals.map((x, i) => `${i + 1}. ${x}`).join("; ") : "—";
  }
  if (typeof v === "boolean") return v ? "да" : "нет";
  if (Array.isArray(v)) return v.length ? v.join(", ") : "—";
  return v;
}

/** Файл: тип по первым байтам (не по имени и не по заявленному MIME). */
export function sniffType(bytes: Uint8Array): (typeof FILE_TYPES)[number] | null {
  const b = (i: number) => bytes[i] ?? -1;
  if (b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff) return "image/jpeg";
  if (b(0) === 0x89 && b(1) === 0x50 && b(2) === 0x4e && b(3) === 0x47) return "image/png";
  if (b(0) === 0x52 && b(1) === 0x49 && b(2) === 0x46 && b(3) === 0x46 && b(8) === 0x57 && b(9) === 0x45 && b(10) === 0x42 && b(11) === 0x50) return "image/webp";
  if (b(0) === 0x25 && b(1) === 0x50 && b(2) === 0x44 && b(3) === 0x46) return "application/pdf";
  return null;
}

/** Приём заявок открыт: до дедлайна (или до начала ивента). */
export function applicationsOpen(cfg: Pick<ApplicationCfg, "deadline">, startsAt: string, now = new Date()): boolean {
  const until = cfg.deadline ? new Date(cfg.deadline) : new Date(startsAt);
  return Number.isNaN(until.getTime()) || now <= until;
}

// ── Telegram ────────────────────────────────────────────────────────────────

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const money = (n: number, cur: string) => `${Math.round(n).toLocaleString("ru-RU")} ${cur}`;

/** Карточка заявки для владельца ивента в боте (HTML Telegram, до 4000 символов). */
export function applicationCard(p: {
  eventTitle: string; status: AppStatus; cfg: ApplicationCfg; answers: Answers; consents: Record<string, boolean>; files: FileMeta[];
  createdAt: string; shortId: string; reply?: string | null; updated?: boolean;
  /** Заявку внесла команда UniHelper со слов участника (у него нет аккаунта) — организатору это видно. */
  byTeam?: boolean;
}): string {
  const lines = [
    `<b>${p.updated ? "Заявка обновлена" : "Новая заявка"}</b> · «${esc(p.eventTitle)}»`,
    `Статус: <b>${STATUS_LABEL[p.status]}</b> · №${esc(p.shortId)} · ${new Date(p.createdAt).toLocaleString("ru-RU", { timeZone: "Asia/Tashkent", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`,
    ...(p.byTeam ? ["Заявку внесла команда UniHelper со слов участника — связаться с ним можно по Telegram из заявки."] : []),
    "",
  ];
  const vis = visibleFieldIds(p.cfg, p.answers);
  for (const f of p.cfg.fields) {
    if (f.type === "info" || !vis.has(f.id)) continue;
    if (f.type === "file") {
      const n = p.files.filter((x) => x.field === f.id).length;
      lines.push(`<b>${esc(f.label)}:</b> ${n ? "файл ниже" : "—"}`);
      continue;
    }
    lines.push(`<b>${esc(f.label)}:</b> ${esc(answerText(f, p.answers[f.id]))}`);
  }
  if (p.cfg.consents.length) {
    lines.push("", "<b>Согласия:</b>");
    for (const c of p.cfg.consents) lines.push(`${p.consents[c.id] ? "[да]" : "[нет]"} ${esc(c.text)}`);
  }
  if (p.cfg.payment.enabled) {
    const amount = p.cfg.payment.amount ? money(p.cfg.payment.amount, p.cfg.payment.currency) : "сумма не указана";
    lines.push("", `<b>Оплата:</b> ${amount} · чек ${p.files.some((x) => x.field === "receipt") ? "приложен ниже" : "не приложен"}`);
  }
  if (p.reply) lines.push("", `<b>Ваш ответ:</b> ${esc(p.reply)}`);
  const text = lines.join("\n");
  return text.length > 4000 ? `${text.slice(0, 3990)}…` : text;
}

/** Кнопки решения по заявке (callback до 64 байт: «ap:<действие>:<uuid>»). */
export function reviewKeyboard(appId: string) {
  return {
    inline_keyboard: [
      [{ text: "Принять", callback_data: `ap:accepted:${appId}` }, { text: "Отклонить", callback_data: `ap:rejected:${appId}` }],
      [{ text: "Нужно уточнить", callback_data: `ap:needs_info:${appId}` }, { text: "Лист ожидания", callback_data: `ap:waitlist:${appId}` }],
      [{ text: "На рассмотрении", callback_data: `ap:in_review:${appId}` }, { text: "Ответить ученику", callback_data: `ap:reply:${appId}` }],
    ],
  };
}

/** Разбор нажатия кнопки заявки. */
export function parseReviewCallback(data: string | undefined): { action: (typeof REVIEW_STATUSES)[number] | "reply" | "show"; id: string } | null {
  const m = data?.match(/^ap:(in_review|needs_info|accepted|waitlist|rejected|reply|show):([0-9a-f-]{36})$/);
  return m ? { action: m[1] as (typeof REVIEW_STATUSES)[number] | "reply" | "show", id: m[2] } : null;
}

/** Владелец ивента: числовой Telegram ID или @username (без @, в нижнем регистре). */
export function parseOwner(s: string | undefined | null): { id: number } | { username: string } | null {
  const v = (s ?? "").trim();
  if (/^\d{5,15}$/.test(v)) return { id: Number(v) };
  const u = v.replace(/^@/, "").replace(/^https?:\/\/t\.me\//i, "");
  return /^[a-zA-Z][a-zA-Z0-9_]{3,31}$/.test(u) ? { username: u.toLowerCase() } : null;
}
