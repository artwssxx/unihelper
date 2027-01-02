import { CONTROL_TYPES, controlValues, FIELD_TYPES } from "@/lib/eventForms";
import { z } from "zod";
import { MAJORS, programLangSchema } from "@/lib/profileSchema";
import { QUIZ_TYPES, quizProblems } from "@/lib/quiz";

// Схемы контента, который редактируется в админке. Совпадают с типами в коде.

const nn = z.number().nullable();

export const programSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{2,40}$/, "id: латиница, цифры, дефис"),
  name: z.string().min(1).max(200),
  university: z.string().min(1).max(200),
  country: z.string().regex(/^[A-Z]{2}$/, "код страны ISO2"),
  city: z.string().max(80),
  isLocal: z.boolean(),
  isPartner: z.boolean(),
  isCustom: z.boolean().optional(),
  aiDraft: z.boolean().optional(),
  majors: z.union([z.literal("any"), z.array(z.enum(MAJORS))]),
  url: z.string().url().nullable(),
  qsRank: nn,
  acceptanceRate: z.number().min(0).max(1).nullable(),
  typical: z.object({ gpa100: nn, ielts: nn, sat: nn }),
  requirements: z.object({ minIelts: nn, minGpa100: nn, satRequired: z.boolean() }),
  /** Языки обучения (любой из треков). Нет — только английский. */
  languages: z.array(programLangSchema).max(6).nullish(),
  tuitionUsd: z.number().min(0),
  livingUsd: z.number().min(0),
  funding: z.object({
    type: z.enum(["none", "partial", "full"]),
    basis: z.enum(["need", "merit", "government", "none"]),
    needBlindIntl: z.boolean().nullable(),
    availableToUz: z.boolean(),
    note: z.string().max(400),
  }),
  weights: z.object({ essay: z.number().min(0).max(1), recommendations: z.number().min(0).max(1), interview: z.number().min(0).max(1) }),
  isFullGrant: z.boolean(),
  deadlineNote: z.string().max(300),
  verifiedAt: z.string().nullable(),
});

/** Заявка на ивент UniHelper: поля формы, согласия, оплата (см. lib/eventForms.ts). */
/** Файл организатора (оферта, регламент) — только по https. */
const attachmentSchema = z.object({ url: z.string().url().max(500).refine((u) => u.startsWith("https://"), "Нужна ссылка https://"), name: z.string().min(1).max(120) });
const formFieldSchema = z.object({
  id: z.string().regex(/^[a-z0-9_-]{1,40}$/),
  type: z.enum(FIELD_TYPES),
  label: z.string().min(1).max(300),
  required: z.boolean().optional(),
  options: z.array(z.string().min(1).max(200)).max(40).optional(),
  rows: z.array(z.string().min(1).max(200)).max(20).optional(),
  oneColumn: z.boolean().optional(),
  rankTop: z.number().int().min(1).max(40).optional(),
  display: z.enum(["list", "buttons"]).optional(),
  help: z.string().max(1000).optional(),
  placeholder: z.string().max(120).optional(),
  prefill: z.enum(["name", "phone", "email", "grade", "city", "school"]).nullish(),
  showIf: z.object({ field: z.string().max(40), values: z.array(z.string().max(200)).min(1).max(40) }).nullish(),
  attachment: attachmentSchema.nullish(),
});
export const applicationCfgSchema = z
  .object({
    owner: z.string().max(80).optional(),
    deadline: z.string().max(40).nullable(),
    intro: z.string().max(2000),
    fields: z.array(formFieldSchema).max(40),
    consents: z.array(z.object({ id: z.string().regex(/^[a-z0-9_-]{1,40}$/), text: z.string().min(1).max(1000), required: z.boolean(), attachment: attachmentSchema.nullish() })).max(10),
    payment: z.object({
      enabled: z.boolean(),
      amount: z.number().min(0).max(1e12).nullable(),
      currency: z.string().max(8),
      card: z.string().max(60),
      holder: z.string().max(120),
      note: z.string().max(500),
      receiptRequired: z.boolean(),
    }),
  })
  .superRefine((a, ctx) => {
    const ids = a.fields.map((f) => f.id);
    if (new Set(ids).size !== ids.length) ctx.addIssue({ code: "custom", message: "id полей формы должны быть разными" });
    if (a.fields.filter((f) => f.type === "file").length > 3) ctx.addIssue({ code: "custom", message: "не больше 3 полей «Файл»" });
    for (const f of a.fields) if ((f.type === "select" || f.type === "multiselect" || f.type === "grid" || f.type === "rank") && !(f.options ?? []).length) ctx.addIssue({ code: "custom", message: `у поля «${f.label}» нет вариантов` });
    for (const f of a.fields) if (f.type === "grid" && !(f.rows ?? []).length) ctx.addIssue({ code: "custom", message: `у сетки «${f.label}» нет строк` });
    // Условие показа — только по вопросу выше (выбор или галочка) и только его вариантами.
    a.fields.forEach((f, i) => {
      if (!f.showIf?.field) return;
      const ctl = a.fields.slice(0, i).find((x) => x.id === f.showIf!.field);
      if (!ctl || !CONTROL_TYPES.includes(ctl.type)) return ctx.addIssue({ code: "custom", message: `поле «${f.label}» зависит от вопроса, которого нет выше (нужен выбор или галочка)` });
      const allowed = controlValues(ctl);
      if (f.showIf.values.some((v) => !allowed.includes(v))) ctx.addIssue({ code: "custom", message: `у поля «${f.label}» в условии есть ответ, которого нет у вопроса «${ctl.label}»` });
    });
    if (a.payment.enabled && !a.payment.card.trim()) ctx.addIssue({ code: "custom", message: "оплата включена, но нет номера карты" });
  });

export const eventSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{2,40}$/),
  title: z.string().min(1).max(160),
  type: z.enum(["olympiad", "volunteering", "summer_school", "hackathon", "webinar", "club", "other"]),
  /** Свой тип ивента (показывается вместо стандартного, например «Конференция»). */
  typeLabel: z.string().max(40).optional(),
  organizer: z.string().max(120),
  location: z.string().max(80),
  online: z.boolean(),
  /** Формат: офлайн, онлайн или смешанный. */
  format: z.enum(["offline", "online", "hybrid"]).optional(),
  /** Начало (ISO); пусто — дата уточняется. */
  startsAt: z.string().refine((s) => s === "" || !Number.isNaN(Date.parse(s)), "Дата начала — ISO или пусто"),
  /** Без времени — показываем только дату. */
  noTime: z.boolean().optional(),
  /** Последний день многодневного ивента. */
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
  tags: z.array(z.string().max(40)).max(12),
  registrationMode: z.enum(["external", "unihelper", "application"]),
  /** Заявка (registrationMode = "application"): форма, согласия, оплата, владелец в боте. */
  application: applicationCfgSchema.nullish(),
  externalUrl: z.string().url().optional(),
  capacity: z.number().int().min(0),
  registered: z.number().int().min(0),
  questions: z.array(z.string().max(200)).max(10),
  isPromoted: z.boolean(),
  description: z.string().max(3000),
  /** Описание на узбекском и английском (по желанию). */
  descriptionUz: z.string().max(3000).optional(),
  descriptionEn: z.string().max(3000).optional(),
  /** Обложка (публичная картинка; из бота — хранилище event-covers). */
  cover: z.string().url().max(500).optional(),
});

/** Вопрос урока одного из типов IHT LMS (см. lib/quiz.ts); содержательные ошибки ловит quizProblems. */
export const quizQuestionSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9-]{1,40}$/),
    type: z.enum(QUIZ_TYPES),
    prompt: z.string().min(1).max(2000),
    explanation: z.string().max(1500).optional(),
    domain: z.string().max(80).optional(),
    options: z.array(z.object({ id: z.string().max(20), text: z.string().min(1).max(300), correct: z.boolean().optional() })).max(10).optional(),
    accepted: z.array(z.string().max(120)).max(20).optional(),
    value: z.number().optional(),
    tolerance: z.number().min(0).optional(),
    pairs: z.array(z.object({ id: z.string().max(20), left: z.string().min(1).max(200), right: z.string().min(1).max(200) })).max(12).optional(),
    table: z.object({ rows: z.array(z.string().max(120)).max(12), columns: z.array(z.string().max(60)).max(6), correct: z.array(z.array(z.boolean())) }).optional(),
    blanks: z.array(z.object({ accepted: z.array(z.string().max(80)).min(1).max(10) })).max(10).optional(),
    random: z.object({ variables: z.array(z.object({ name: z.string().regex(/^[a-z]$/), min: z.number(), max: z.number(), integer: z.boolean().optional() })).max(6), formula: z.string().max(200), tolerance: z.number().min(0).optional() }).optional(),
    formula: z.object({ expression: z.string().max(200), variables: z.array(z.string().regex(/^[a-z]$/)).max(4).optional() }).optional(),
  })
  .superRefine((q, ctx) => {
    for (const problem of quizProblems(q)) ctx.addIssue({ code: "custom", message: `вопрос ${q.id}: ${problem}` });
  });

export const lessonSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{2,40}$/),
  courseId: z.string().max(40),
  title: z.string().min(1).max(160),
  minutes: z.number().int().min(1).max(120),
  domains: z.array(z.string().max(80)).max(10),
  summary: z.array(z.string().max(500)).max(10),
  quiz: z.array(z.string().max(40)).max(10),
  /** Вопросы разных типов прямо в уроке (сортировка, сопоставление, пропуски…). */
  questions: z.array(quizQuestionSchema).max(15).optional(),
  /** Флеш-карточки урока: термин — значение (учатся в разделе «Карточки» с расписанием FSRS). */
  cards: z.array(z.object({ front: z.string().min(1).max(200), back: z.string().min(1).max(600) })).max(60).optional(),
  isPro: z.boolean(),
  videoId: z.string().max(80).nullable(),
});

export const postSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{3,60}$/),
  title: z.string().min(3).max(160),
  excerpt: z.string().min(10).max(400),
  category: z.enum(["Гранты", "Тесты", "Эссе", "Стратегия", "Новости UniHelper"]),
  body: z.string().min(20).max(30000),
  readMinutes: z.number().int().min(1).max(60),
  publishedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  author: z.string().min(2).max(80),
  published: z.boolean(),
});

/** Участник команды для страницы /team. Роль и текст о себе — по-русски; uz/en — по желанию (пусто — показываем русский).
 *  Сообщения об ошибках — для админки, по-человечески. Пустые строки в ссылках и достижениях не мешают сохранению. */
const handle = z.preprocess((v) => (typeof v === "string" && !v.trim() ? null : v), z.string().trim().max(120, "Ссылка — до 120 символов").nullable());
export const teamMemberSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{2,60}$/, "ID — латиница в нижнем регистре, цифры и дефис, 2–60 символов (например aziz-karimov)"),
  name: z.string().trim().min(2, "Имя — минимум 2 символа").max(80, "Имя — до 80 символов"),
  role: z.string().trim().min(2, "Роль — минимум 2 символа").max(80, "Роль — до 80 символов"),
  bio: z.string().trim().min(10, "«О человеке» — минимум 10 символов").max(1200, "«О человеке» — до 1200 символов"),
  photo: z.preprocess((v) => (typeof v === "string" && !v.trim() ? null : v), z.string().trim().url("Фото — ссылка на картинку (https://…) или загрузи файл").max(500).nullable()),
  highlights: z.preprocess(
    (v) => (Array.isArray(v) ? v.map((x) => (typeof x === "string" ? x.trim() : x)).filter((x) => x !== "") : v),
    z.array(z.string().max(80, "Достижение — до 80 символов")).max(6, "Достижений — не больше 6"),
  ),
  links: z.object({ telegram: handle, linkedin: handle, instagram: handle, email: handle }),
  uz: z.object({ role: z.string().max(80), bio: z.string().max(1200) }),
  en: z.object({ role: z.string().max(80), bio: z.string().max(1200) }),
  order: z.number().int().min(0).max(99),
  published: z.boolean(),
});

// ── uniMUNs: MUN, комитеты, чеиры (всё, кроме названия, — по желанию) ──

const blankNull = (schema: z.ZodTypeAny) => z.preprocess((v) => (v === undefined || (typeof v === "string" && !v.trim()) ? null : v), schema);
const isoDate = blankNull(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Дата — ГГГГ-ММ-ДД (например 2027-02-12)").nullable());
const httpsUrl = blankNull(z.string().trim().url("Ссылка — https://…").max(500).nullable());
const lines = (max: number, each: number) =>
  z.preprocess((v) => (Array.isArray(v) ? v.map((x) => (typeof x === "string" ? x.trim() : x)).filter((x) => x !== "") : v), z.array(z.string().max(each)).max(max));
const munPersonSchema = z.object({
  name: z.string().trim().min(2, "Имя — минимум 2 символа").max(80),
  role: z.string().trim().max(60),
  // Фото — только опубликованное организатором или с согласия; загрузка из админки (https) или вырезанный портрет в public/muns/people.
  photo: blankNull(z.string().trim().max(500).regex(/^(https:\/\/|\/muns\/people\/)/, "Фото — загрузите файл или ссылка https://…").nullable()),
  bio: z.string().trim().max(400),
  /** Человек из базы чеиров: пустые фото и «о человеке» берутся из базы. */
  personId: blankNull(z.string().regex(/^[a-z0-9-]{2,60}$/, "ID из базы чеиров").nullable()).optional(),
});
/** База чеиров uniMUNs: один человек на все MUNы. Telegram — служебное поле, на сайт не отдаётся. */
export const munPersonRecordSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{2,60}$/, "ID — латиница в нижнем регистре, цифры и дефис (например eldor-sultonov)"),
  name: z.string().trim().min(2, "Имя — минимум 2 символа").max(80),
  aliases: lines(12, 80),
  photo: blankNull(z.string().trim().max(500).regex(/^(https:\/\/|\/muns\/people\/)/, "Фото — загрузите файл или ссылка https://…").nullable()),
  bio: z.string().trim().max(400),
  telegram: handle,
});
/** Документ MUN (Rules of Procedure, handbook…): «Открыть» — url (PDF открывается в браузере), «Скачать» — file (например, PPTX). */
const munDocLink = blankNull(z.string().trim().max(500).regex(/^(https:\/\/|\/muns\/docs\/)/, "Ссылка — https://… или файл в /muns/docs/").nullable());
const munDocSchema = z.object({
  title: z.string().trim().min(2, "Название документа").max(80),
  note: z.string().trim().max(160),
  url: munDocLink,
  file: munDocLink,
});
const munCommitteeSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,40}$/, "ID комитета — латиница, цифры, дефис (например unsc)"),
  name: z.string().trim().min(1, "Название комитета").max(60),
  fullName: z.string().trim().max(160),
  agenda: lines(6, 300),
  level: blankNull(z.enum(["beginner", "intermediate", "advanced"]).nullable()),
  language: z.string().trim().max(40),
  seats: blankNull(z.number().int().min(1).max(500).nullable()),
  chairs: z.array(munPersonSchema).max(6),
  studyGuide: httpsUrl,
  description: z.string().trim().max(1000),
  /** Набор в комитет закрыт — печать «Officially Closed» на карточке. */
  closed: z.boolean().optional(),
});
export const munSchema = z.object({
  id: z
    .string()
    .regex(/^[a-z0-9-]{2,60}$/, "ID — латиница в нижнем регистре, цифры и дефис (например ttmun-2027)")
    .refine((v) => !["chair", "guide", "add", "calendar"].includes(v), "Этот ID занят страницей сайта — выбери другой"),
  name: z.string().trim().min(2, "Название — минимум 2 символа").max(120),
  shortName: z.string().trim().max(24),
  edition: z.string().trim().max(40),
  startDate: isoDate,
  endDate: isoDate,
  city: z.string().trim().max(60),
  venue: z.string().trim().max(200),
  format: z.enum(["offline", "online", "hybrid"]),
  price: z.string().trim().max(80),
  free: z.boolean(),
  /** Председатели ещё не все объявлены — табличка «Информация о председателях уточняется». */
  chairsTba: z.boolean().optional(),
  regDeadline: isoDate,
  regUrl: httpsUrl,
  eventId: blankNull(z.string().regex(/^[a-z0-9-]{2,60}$/, "ID ивента с формой заявки (из «Ивентов»)").nullable()),
  organizer: z.string().trim().max(120),
  website: httpsUrl,
  telegram: handle,
  instagram: handle,
  language: z.string().trim().max(40),
  level: blankNull(z.enum(["school", "university", "open"]).nullable()),
  description: z.string().trim().max(3000),
  descriptionUz: z.string().trim().max(3000),
  descriptionEn: z.string().trim().max(3000),
  cover: httpsUrl,
  logo: blankNull(z.string().trim().max(500).regex(/^(https:\/\/|\/muns\/logos\/)/, "Логотип — загрузите файл или ссылка https://…").nullable()),
  brandColor: blankNull(z.string().regex(/^#[0-9a-fA-F]{6}$/, "Цвет — в виде #0f3d2e").nullable()),
  committees: z.array(munCommitteeSchema).max(30),
  team: z.array(munPersonSchema).max(20),
  schedule: z.array(z.object({ date: z.string().trim().max(20), time: z.string().trim().max(20), title: z.string().trim().min(1).max(160) })).max(40),
  awards: z.string().trim().max(300),
  /** Документы: Rules of Procedure, handbook, study guide всего MUN. */
  docs: z.array(munDocSchema).max(10).optional(),
  published: z.boolean(),
});

export const CONTENT_KINDS = { programs: programSchema, events: eventSchema, lessons: lessonSchema, posts: postSchema, team: teamMemberSchema, muns: munSchema, munPeople: munPersonRecordSchema } as const;
export type ContentKind = keyof typeof CONTENT_KINDS;
