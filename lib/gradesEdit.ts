// Оценки по предметам вне сайта (приложение): черновик правки, проверка, запись в данные аккаунта и ответ сервера
// на вход в eMaktab/EMIS, фото табеля или вставленную таблицу. Порядок тот же, что у сайта —
// components/grades/GradesCard.tsx (правка и сохранение), components/grades/GradesImport.tsx (ответы импорта),
// lib/schoolImport.ts (оценки из дневника в профиль). Чистые функции без сети и хранилища, с тестами.
// Пароль сюда не попадает: модуль видит только ответ сервера (оценки, дневник), не запрос.

import type { Diary } from "./diary";
import { parseGradesText, SUBJECT_RU, subjectKey, type GradeItem, type Grades, type GradeScale, type GradeSource, type SubjectKey } from "./grades";
import type { Profile } from "./types";

export type SchoolSystem = "emaktab" | "emis";
/** Данные аккаунта (store), как их хранит сервер: профиль, дневник и всё остальное — как есть. */
export type AccountData = Record<string, unknown>;

export type ImportResult = {
  items: GradeItem[];
  scale: GradeScale;
  source: GradeSource;
  period?: string;
  grade?: number | null;
  note?: string;
  diary?: Diary;
  /** Сервер сохранил сессию для автообновления (только с согласия ученика). */
  remembered?: boolean;
};

export type DraftItem = Omit<GradeItem, "grade"> & { grade: number | null };
export type GradesDraft = { items: DraftItem[]; scale: GradeScale; source: GradeSource; period?: string; grade?: number | null; note?: string; diary?: Diary };

/** Предметы пустой формы «Ввести вручную» — как у сайта. */
export const BASIC_SUBJECTS: SubjectKey[] = ["math", "physics", "chemistry", "biology", "informatics", "english", "native", "literature", "history", "geography"];
/** Подсказки названий при ручном вводе. */
export const SUBJECT_CHOICES: string[] = Object.values(SUBJECT_RU).filter((x) => x !== SUBJECT_RU.other);
export const SCALES: GradeScale[] = [5, 10, 100];
export const SOURCE_LABEL: Record<GradeSource, string> = { emaktab: "из eMaktab", emis: "из EMIS", photo: "по фото", text: "из таблицы", manual: "вручную" };

const round2 = (x: number) => Math.round(x * 100) / 100;
const isScale = (x: unknown): x is GradeScale => x === 5 || x === 10 || x === 100;

/** Оценки из ответа сервера: только строки с названием и числом (ответ мог прийти битым). */
export function cleanItems(raw: unknown): GradeItem[] {
  if (!Array.isArray(raw)) return [];
  const out: GradeItem[] = [];
  for (const x of raw.slice(0, 60)) {
    if (!x || typeof x !== "object") continue;
    const r = x as Record<string, unknown>;
    const subject = typeof r.subject === "string" ? r.subject.trim().slice(0, 80) : "";
    const grade = typeof r.grade === "number" && Number.isFinite(r.grade) ? r.grade : null;
    if (!subject || grade == null) continue;
    out.push({
      subject,
      key: typeof r.key === "string" && r.key in SUBJECT_RU ? (r.key as SubjectKey) : subjectKey(subject),
      grade,
      ...(r.special === true ? { special: true } : {}),
      ...(typeof r.count === "number" && Number.isFinite(r.count) ? { count: r.count } : {}),
    });
  }
  return out;
}

/** Черновик из результата импорта: отметки «спецпредмет», поставленные раньше, переносим на те же предметы. */
export function draftFromImport(r: ImportResult, prev?: Grades): GradesDraft {
  const was = new Map((prev?.items ?? []).map((i) => [i.subject.toLowerCase(), i.special]));
  return {
    items: r.items.map((i) => ({ ...i, special: i.special ?? was.get(i.subject.toLowerCase()) })),
    scale: r.scale,
    source: r.source,
    period: r.period,
    grade: r.grade,
    note: r.note,
    diary: r.diary ? { ...r.diary, auto: Boolean(r.remembered) } : undefined,
  };
}

/** Черновик для ручной правки: свои оценки или пустая форма с основными предметами (шкала из 5). */
export function draftFromGrades(g?: Grades | null): GradesDraft {
  if (g?.items?.length) return { items: g.items.map((i) => ({ ...i })), scale: g.scale, source: g.source, period: g.period };
  return { items: BASIC_SUBJECTS.map((k) => ({ subject: SUBJECT_RU[k], key: k, grade: null })), scale: 5, source: "manual" };
}

/** Что не так с черновиком: оценка вне шкалы и сколько строк заполнено (сохранить можно, если ошибок нет и есть хоть одна). */
export function draftCheck(d: GradesDraft): { bad: boolean; filled: number; ok: boolean } {
  const bad = d.items.some((i) => i.grade != null && (i.grade <= 0 || i.grade > d.scale));
  const filled = d.items.filter((i) => i.subject.trim() && i.grade != null).length;
  return { bad, filled, ok: !bad && filled > 0 };
}

/** Оценки для профиля из черновика; пусто — undefined (оценки удаляются, GPA снова из анкеты). */
export function gradesFromDraft(d: GradesDraft, prev?: Grades | null, now = new Date()): Grades | undefined {
  const items: GradeItem[] = d.items
    .filter((i) => i.subject.trim() && i.grade != null && i.grade > 0 && i.grade <= d.scale)
    .map((i) => {
      const subject = i.subject.trim();
      const out: GradeItem = { subject, key: subjectKey(subject), grade: round2(i.grade as number) };
      if (i.special) out.special = true;
      if (typeof i.count === "number") out.count = i.count;
      return out;
    });
  if (!items.length) return undefined;
  return { items, scale: d.scale, source: d.source, updatedAt: now.toISOString(), ...(d.period ? { period: d.period } : {}), useForGpa: prev?.useForGpa ?? true };
}

/** Класс/курс из системы отличается от профиля — предложить обновить. */
export const gradeChange = (d: GradesDraft, profile: Pick<Profile, "grade"> | null | undefined): number | null =>
  d.grade && profile && d.grade >= 8 && d.grade <= 13 && d.grade !== profile.grade ? d.grade : null;

const profileOf = (data: AccountData): Profile | null => (data.profile && typeof data.profile === "object" ? (data.profile as Profile) : null);

/** Сохранить черновик в данные аккаунта: оценки в профиль, при желании — класс, вошёл через eMaktab/EMIS — ещё и дневник. */
export function saveGradesDraft(data: AccountData, d: GradesDraft, opts: { updateGrade?: boolean } = {}, now = new Date()): AccountData {
  const p = profileOf(data);
  const out: AccountData = { ...data, ...(d.diary ? { diary: d.diary } : {}) };
  if (!p) return out;
  const grades = gradesFromDraft(d, p.grades, now);
  const nextGrade = opts.updateGrade ? gradeChange(d, p) : null;
  const profile: Profile = { ...p, ...(nextGrade ? { grade: nextGrade } : {}) };
  if (grades) profile.grades = grades;
  else delete profile.grades;
  out.profile = profile;
  return out;
}

/** Как gradesFrom в lib/schoolImport.ts: оценки из дневника, ручные отметки «спецпредмет» сохраняем. */
export function gradesFrom(r: Pick<ImportResult, "items" | "scale" | "source" | "period">, prev?: Grades | null, now = new Date()): Grades {
  const was = new Map((prev?.items ?? []).map((i) => [i.subject.toLowerCase(), i.special]));
  return {
    items: r.items.map((i) => ({ ...i, ...(i.special || was.get(i.subject.toLowerCase()) ? { special: true } : {}) })),
    scale: r.scale,
    source: r.source,
    updatedAt: now.toISOString(),
    ...(r.period ? { period: r.period } : {}),
    useForGpa: prev?.useForGpa ?? true,
  };
}

/** Как applySchoolImport у сайта: дневник целиком (auto — только если сервер сохранил сессию), оценки — в профиль, если анкета есть. */
export function applySchoolImport(data: AccountData, r: ImportResult, opts: { updateGrade?: boolean } = {}, now = new Date()): AccountData {
  const p = profileOf(data);
  return {
    ...data,
    ...(r.diary ? { diary: { ...r.diary, auto: Boolean(r.remembered) } } : {}),
    ...(p && r.items.length
      ? { profile: { ...p, grades: gradesFrom(r, p.grades, now), ...(opts.updateGrade && r.grade && r.grade >= 8 && r.grade <= 13 ? { grade: r.grade } : {}) } }
      : {}),
  };
}

/** Удалить оценки по предметам (GPA снова берётся из анкеты). */
export function removeGrades(data: AccountData): AccountData {
  const p = profileOf(data);
  if (!p?.grades) return data;
  const profile = { ...p };
  delete profile.grades;
  return { ...data, profile };
}

/** «Считать GPA по этим оценкам». */
export function setUseForGpa(data: AccountData, on: boolean): AccountData {
  const p = profileOf(data);
  return p?.grades ? { ...data, profile: { ...p, grades: { ...p.grades, useForGpa: on } } } : data;
}

// ── Ответ сервера на импорт ──

export type ImportReply =
  | { kind: "ok"; result: ImportResult }
  | { kind: "captcha"; image: string | null; state: string; message: string }
  | { kind: "error"; message: string };

export const NO_NETWORK = "Нет связи с сервером. Проверь интернет и попробуй ещё раз.";
const str = (x: unknown) => (typeof x === "string" && x.trim() ? x.trim() : undefined);
const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : null);
/** Картинка капчи — только data:image/… (её отдаёт наш сервер), не ссылка наружу. */
const captchaImage = (x: unknown) => (typeof x === "string" && /^data:image\/(png|jpe?g|gif|webp|bmp);base64,[a-z0-9+/=]+$/i.test(x) ? x : null);

/** Ответ POST /api/grades/import на вход в eMaktab или EMIS (как SystemLogin сайта). null — нет связи. */
export function readSchoolReply(system: SchoolSystem, j: unknown): ImportReply {
  if (!j || typeof j !== "object") return { kind: "error", message: NO_NETWORK };
  const r = j as Record<string, unknown>;
  if (r.status === "ok") {
    const items = cleanItems(r.items);
    const scale = isScale(r.scale) ? r.scale : 5;
    const period = str(r.period);
    const remembered = r.remembered === true;
    const diary = r.diary && typeof r.diary === "object" ? ({ ...(r.diary as Diary), auto: remembered }) : undefined;
    const marks = num(r.marks);
    const note = system === "emaktab" ? `Из eMaktab: ${marks ?? items.length} отметок за ${period ?? "учебный год"}.` : `Из EMIS: ${items.length} предметов (${period ?? "учебный год"}).`;
    return { kind: "ok", result: { items, scale, source: system, period, grade: num(r.grade), diary, remembered, note } };
  }
  if (r.status === "captcha" && typeof r.state === "string") {
    return { kind: "captcha", image: captchaImage(r.image), state: r.state, message: str(r.message) ?? "Введи код с картинки." };
  }
  const diag = str(r.diag);
  return { kind: "error", message: `${str(r.message) ?? "Не получилось загрузить оценки."}${diag ? ` [${diag}]` : ""}` };
}

/** Ответ на фото/PDF табеля (или скриншот EMIS): оценки ИИ просим проверить перед сохранением. */
export function readFileReply(source: "photo" | "emis", j: unknown): ImportReply {
  if (!j || typeof j !== "object") return { kind: "error", message: NO_NETWORK };
  const r = j as Record<string, unknown>;
  if (r.status === "ok") {
    const items = cleanItems(r.items);
    if (!items.length) return { kind: "error", message: "Не получилось распознать оценки." };
    return {
      kind: "ok",
      result: { items, scale: isScale(r.scale) ? r.scale : 5, source, period: str(r.period), grade: num(r.grade), note: r.via === "ai" ? "Распознано ИИ — проверь оценки перед сохранением." : undefined },
    };
  }
  return { kind: "error", message: str(r.message) ?? "Не получилось распознать оценки." };
}

/** Вставленная таблица «предмет — оценки» (без сервера). */
export function readTextImport(text: string, source: "text" | "emis" = "text"): ImportReply {
  const r = parseGradesText(text);
  if (!r) return { kind: "error", message: "Не нашли строк вида «предмет — оценка». Скопируй таблицу целиком вместе с названиями предметов." };
  return { kind: "ok", result: { items: r.items, scale: r.scale, source, note: `Нашли предметов: ${r.items.length}.` } };
}

/** Логин для входа в систему: без пробелов по краям, 2–80 символов (как проверяет сервер). */
export const loginReady = (login: string, password: string, captcha?: { needed: boolean; answer: string }) =>
  login.trim().length >= 2 && login.trim().length <= 80 && password.length > 0 && password.length <= 128 && (!captcha?.needed || captcha.answer.trim().length > 0);
