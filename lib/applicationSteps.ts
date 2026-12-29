// Заявка на ивент в приложении: форма по шагам (страницы вопросов → оплата → проверка и согласия), начальные ответы,
// тело запроса как у сайта (components/events/ApplicationForm.tsx), черновик на телефоне. Правила проверки — только из
// lib/eventForms.ts (validateApplication, visibleFieldIds): здесь их не переписываем. Чистые функции, с тестами.

import {
  FILE_TYPES, MAX_FILE, sniffType, visibleFieldIds,
  type Answer, type Answers, type ApplicationCfg, type AppStatus, type FieldType, type FormField, type HistoryItem, type Prefill,
} from "./eventForms";

// ── Подстановка из профиля ─────────────────────────────────────────────────

export type PrefillSource = {
  contact?: { fullName?: string | null; phone?: string | null; email?: string | null } | null;
  profile?: { city?: string | null; grade?: number | null } | null;
};

/** Значение «из профиля» — как prefillValue на сайте (школа не подставляется — её нет в профиле). */
export function prefillValue(p: Prefill | null | undefined, src: PrefillSource): string {
  if (!p) return "";
  const c = src.contact ?? {};
  const prof = src.profile ?? {};
  if (p === "name") return c.fullName ?? "";
  if (p === "phone") return c.phone ?? "";
  if (p === "email") return c.email ?? "";
  if (p === "city") return prof.city ?? "";
  if (p === "grade") return prof.grade ? (prof.grade <= 11 ? `${prof.grade} класс` : `${prof.grade - 11} курс`) : "";
  return "";
}

/** Пустой ответ по типу поля. */
export function emptyAnswer(f: FormField): Answer {
  if (f.type === "multiselect" || f.type === "rank") return [];
  if (f.type === "grid") return (f.rows ?? []).map(() => "");
  if (f.type === "checkbox") return false;
  return "";
}

/** Начальные ответы: из прошлой заявки, иначе пусто или из профиля. Пояснения и файлы ответов не имеют. */
export function initialAnswers(cfg: Pick<ApplicationCfg, "fields">, prev: Answers | null | undefined, src: PrefillSource): Answers {
  const out: Answers = {};
  for (const f of cfg.fields) {
    if (f.type === "info" || f.type === "file") continue;
    const was = prev?.[f.id];
    const empty = emptyAnswer(f);
    out[f.id] = was ?? (typeof empty === "string" ? prefillValue(f.prefill, src) : empty);
  }
  return out;
}

// ── Страницы формы ─────────────────────────────────────────────────────────

/** «Вес» поля на экране телефона: страница вмещает 4 (сетка и приоритет — целую страницу). */
const WEIGHT: Record<FieldType, number> = {
  text: 1, number: 1, email: 1, phone: 1, telegram: 1, url: 1, date: 1, checkbox: 1, info: 1, select: 1,
  multiselect: 2, textarea: 2, file: 2, grid: 4, rank: 4,
};
const CAP = 4;
export function fieldWeight(f: FormField): number {
  if (f.type === "select") {
    const n = (f.options ?? []).length;
    return f.display === "buttons" ? (n > 4 ? 3 : 2) : n > 6 ? 1 : Math.min(3, Math.ceil(n / 3));
  }
  if (f.type === "multiselect" && (f.options ?? []).length > 8) return 3;
  return WEIGHT[f.type] ?? 1;
}

/**
 * Группы полей по страницам — по всем полям (не только видимым), чтобы страницы не «прыгали», когда ветвление
 * показывает или прячет вопросы. Пояснение (info) открывает новую страницу — это заголовок раздела. Вопрос,
 * который зависит от поля этой же страницы, остаётся рядом с ним (немного сверх вместимости).
 */
export function fieldGroups(fields: FormField[]): string[][] {
  const groups: string[][] = [];
  let cur: string[] = [];
  let used = 0;
  for (const f of fields) {
    const w = fieldWeight(f);
    const nearControl = Boolean(f.showIf?.field && cur.includes(f.showIf.field));
    const fits = used + w <= CAP || (nearControl && used + w <= CAP + 2);
    if (cur.length && (f.type === "info" ? !nearControl : !fits)) {
      groups.push(cur);
      cur = [];
      used = 0;
    }
    cur.push(f.id);
    used += w;
  }
  if (cur.length) groups.push(cur);
  return groups;
}

export type FormPage =
  | { kind: "intro"; order: number }
  | { kind: "fields"; order: number; fieldIds: string[] }
  | { kind: "payment"; order: number }
  | { kind: "review"; order: number };

const PAY_ORDER = 1_000_000;
const REVIEW_ORDER = 1_000_001;

/**
 * Страницы формы при текущих ответах: вступление → страницы вопросов (только с видимыми полями) → оплата (если есть)
 * → проверка ответов и согласия. order у страницы не меняется от ответов — по нему держим текущую страницу.
 */
export function formPages(cfg: ApplicationCfg, answers: Answers): FormPage[] {
  const vis = visibleFieldIds(cfg, answers);
  const pages: FormPage[] = [{ kind: "intro", order: -1 }];
  fieldGroups(cfg.fields).forEach((g, i) => {
    const ids = g.filter((id) => vis.has(id));
    if (ids.length) pages.push({ kind: "fields", order: i, fieldIds: ids });
  });
  if (cfg.payment.enabled) pages.push({ kind: "payment", order: PAY_ORDER });
  pages.push({ kind: "review", order: REVIEW_ORDER });
  return pages;
}

/** Номер страницы с этим order; если её не стало (все вопросы скрыты) — следующая за ней. */
export function pageIndex(pages: FormPage[], order: number): number {
  const exact = pages.findIndex((p) => p.order === order);
  if (exact >= 0) return exact;
  const next = pages.findIndex((p) => p.order > order);
  return next >= 0 ? next : pages.length - 1;
}

/** Ключи ошибок (из validateApplication), которые относятся к странице. */
export function pageErrorKeys(page: FormPage, errors: Record<string, string>): string[] {
  const keys = Object.keys(errors).filter((k) => errors[k]);
  if (page.kind === "fields") return page.fieldIds.filter((id) => errors[id]);
  if (page.kind === "payment") return keys.filter((k) => k === "receipt");
  if (page.kind === "review") return keys.filter((k) => k.startsWith("consent:"));
  return [];
}

/** Первая страница, где есть ошибка; −1 — ошибок нет. Ошибка поля, которого нет на страницах, — на проверке. */
export function firstErrorPage(pages: FormPage[], errors: Record<string, string>): number {
  const keys = Object.keys(errors).filter((k) => errors[k]);
  if (!keys.length) return -1;
  const i = pages.findIndex((p) => pageErrorKeys(p, errors).length > 0);
  return i >= 0 ? i : pages.length - 1;
}

/** Сколько вопросов с ответом (без пояснений) — для подписи «Вопросов: 12 · примерно 5 минут». */
export function formSize(cfg: ApplicationCfg, answers: Answers): { questions: number; minutes: number } {
  const vis = visibleFieldIds(cfg, answers);
  const fields = cfg.fields.filter((f) => f.type !== "info" && vis.has(f.id));
  const sec = fields.reduce((s, f) => s + (f.type === "textarea" ? 90 : f.type === "grid" || f.type === "rank" ? 45 : f.type === "file" ? 40 : 15), 0) + (cfg.payment.enabled ? 120 : 0);
  return { questions: fields.length, minutes: Math.max(1, Math.round(sec / 60)) };
}

// ── Файлы ──────────────────────────────────────────────────────────────────

export type UploadedFile = { field: string; path: string; name: string; size: number };

/** Поля, куда можно прикрепить файл: поля «Файл» и чек, если включена оплата (как на сервере). */
export function fileFields(cfg: ApplicationCfg): Set<string> {
  return new Set([...cfg.fields.filter((f) => f.type === "file").map((f) => f.id), ...(cfg.payment.enabled ? ["receipt"] : [])]);
}

/** Проверка файла на телефоне до загрузки — так же, как сервер: тип по первым байтам, не больше 4 МБ. */
export function checkFile(bytes: Uint8Array): { ok: true; type: (typeof FILE_TYPES)[number] } | { ok: false; error: "type" | "too_big" } {
  if (bytes.byteLength > MAX_FILE) return { ok: false, error: "too_big" };
  const type = bytes.byteLength ? sniffType(bytes) : null;
  return type ? { ok: true, type } : { ok: false, error: "type" };
}

/** Файлы прошлой версии заявки, которые остаются: не отозванной, не заменённые и не убранные учеником. */
export function keptFields(prev: { status: AppStatus; files: { field: string }[] } | null | undefined, uploaded: { field: string }[], dropped: string[]): string[] {
  if (!prev || prev.status === "cancelled") return [];
  return [...new Set(prev.files.map((f) => f.field))].filter((f) => !uploaded.some((x) => x.field === f) && !dropped.includes(f));
}

/** Файлы для проверки формы: новые и оставленные, только видимых полей и чек. */
export function filesForCheck(cfg: ApplicationCfg, answers: Answers, uploaded: { field: string }[], kept: string[]): { field: string }[] {
  const vis = visibleFieldIds(cfg, answers);
  return [...kept.map((field) => ({ field })), ...uploaded.map((f) => ({ field: f.field }))].filter((f) => f.field === "receipt" || vis.has(f.field));
}

export type ApplyBody = {
  eventId: string;
  answers: Answers;
  consents: Record<string, boolean>;
  files: { field: string; path: string; name: string }[];
};

/**
 * Тело POST /api/events/apply — как у сайта: ответы только видимых полей, файлы — новые (путь из загрузки) и прежние
 * пометкой «keep:<поле>» (пути старых файлов клиенту не отдаются), только видимых полей и чек.
 */
export function applyBody(eventId: string, cfg: ApplicationCfg, answers: Answers, consents: Record<string, boolean>, uploaded: UploadedFile[], kept: string[]): ApplyBody {
  const vis = visibleFieldIds(cfg, answers);
  return {
    eventId,
    answers: Object.fromEntries(Object.entries(answers).filter(([id]) => vis.has(id))),
    consents,
    files: [
      ...uploaded.map((f) => ({ field: f.field, path: f.path, name: f.name })),
      ...kept.map((field) => ({ field, path: `keep:${field}`, name: "" })),
    ].filter((f) => f.field === "receipt" || vis.has(f.field)),
  };
}

// ── Тексты ошибок (те же, что у сайта) ─────────────────────────────────────

export function uploadErrorText(code: string | null | undefined): string {
  if (code === "too_big") return "Файл больше 4 МБ — сожми фото или сохрани PDF меньше";
  if (code === "type") return "Нужен JPG, PNG, WEBP или PDF до 4 МБ";
  if (code === "read") return "Не получилось прочитать файл — выбери его ещё раз";
  return "Не получилось загрузить, попробуй ещё раз";
}

export function submitErrorText(code: string | null | undefined): string {
  if (code === "closed") return "Приём заявок закрыт.";
  if (code === "decided") return "По заявке уже есть решение — изменить её нельзя.";
  if (code === "unauthorized") return "Войди в аккаунт, чтобы подать заявку.";
  if (code === "rate_limited") return "Слишком много попыток. Подожди минуту и попробуй ещё раз.";
  if (code === "network") return "Нет связи с сервером. Проверь интернет — черновик сохранён на телефоне.";
  return "Проверь поля, отмеченные красным, и попробуй ещё раз.";
}

// ── Черновик на телефоне ───────────────────────────────────────────────────

export type ApplyDraft = {
  v: 1;
  eventId: string;
  /** Когда сохранён (ISO). */
  at: string;
  answers: Answers;
  consents: Record<string, boolean>;
  /** Уже загруженные файлы (лежат в закрытом хранилище до отправки). */
  files: UploadedFile[];
  /** Поля, у которых ученик убрал файл прошлой версии заявки. */
  dropped: string[];
  /** order страницы, где остановились. */
  page: number;
};

/** Черновик хранится 30 дней. */
export const DRAFT_DAYS = 30;

const isStrArr = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string");

/** Ответ подходит полю по типу (черновик мог остаться от старой версии формы). */
function fitsField(f: FormField, v: unknown): v is Answer {
  if (f.type === "checkbox") return typeof v === "boolean";
  if (f.type === "multiselect" || f.type === "rank" || f.type === "grid") return isStrArr(v);
  return typeof v === "string";
}

/**
 * Черновик из хранилища телефона: только поля нынешней формы и подходящих типов, файлы — только разрешённых полей.
 * null — черновика нет, он устарел, или ученик после него уже отправил заявку (например, на сайте).
 */
export function restoreDraft(cfg: ApplicationCfg, eventId: string, raw: unknown, prev: { history?: HistoryItem[] } | null | undefined, now = Date.now()): ApplyDraft | null {
  if (!raw || typeof raw !== "object") return null;
  const d = raw as Partial<ApplyDraft>;
  if (d.v !== 1 || d.eventId !== eventId || typeof d.at !== "string") return null;
  const at = Date.parse(d.at);
  if (Number.isNaN(at) || now - at > DRAFT_DAYS * 86_400_000) return null;
  if ((prev?.history ?? []).some((h) => h.by === "student" && Date.parse(h.at) > at)) return null;
  const byId = new Map(cfg.fields.map((f) => [f.id, f]));
  const answers: Answers = {};
  for (const [id, v] of Object.entries(d.answers && typeof d.answers === "object" ? d.answers : {})) {
    const f = byId.get(id);
    if (f && f.type !== "info" && f.type !== "file" && fitsField(f, v)) answers[id] = v;
  }
  const consentIds = new Set(cfg.consents.map((c) => c.id));
  const consents: Record<string, boolean> = {};
  for (const [id, v] of Object.entries(d.consents && typeof d.consents === "object" ? d.consents : {})) if (consentIds.has(id) && typeof v === "boolean") consents[id] = v;
  const allowed = fileFields(cfg);
  const files = (Array.isArray(d.files) ? d.files : []).filter(
    (f): f is UploadedFile => Boolean(f) && typeof f.field === "string" && allowed.has(f.field) && typeof f.path === "string" && typeof f.name === "string" && typeof f.size === "number",
  );
  const dropped = isStrArr(d.dropped) ? d.dropped.filter((x) => allowed.has(x)) : [];
  return { v: 1, eventId, at: d.at, answers, consents, files, dropped, page: typeof d.page === "number" ? d.page : -1 };
}

/** В черновике есть что-то кроме пустых ответов. */
export function draftHasContent(d: Pick<ApplyDraft, "answers" | "files" | "consents">, base: Answers): boolean {
  if (d.files.length || Object.values(d.consents).some(Boolean)) return true;
  return Object.entries(d.answers).some(([id, v]) => JSON.stringify(v) !== JSON.stringify(base[id]));
}
