import type { Grades } from "./grades";
import type { LangSkill, ProgramLang } from "./languages";

// Общие типы Unihelper. Логика оценки живёт в lib/scoring, данные программ — в data/programs.ts.

export type Major =
  | "cs"
  | "engineering"
  | "business"
  | "economics"
  | "medicine"
  | "ir"
  | "design"
  | "natural_sciences";

/** Код страны ISO 3166-1 alpha-2: ученик может выбрать любую страну мира (см. ALL_COUNTRIES в lib/countries). */
export type CountryCode = string;

export type AchievementLevel = "none" | "school" | "city" | "national" | "international";

export type AssessmentState = "not_assessed" | "weak" | "ok" | "strong";

/** Профиль ученика — ответы анкеты из 8 шагов. */
export interface Profile {
  grade: number; // 8–11 класс, 12 = 1 курс, 13 = 2 курс
  city: string;
  gpa: number | null;
  gpaScale: 5 | 100;
  ielts: number | null;
  sat: number | null;
  achievementsText: string;
  bestAchievementLevel: AchievementLevel;
  activitiesCount: number;
  ledSomething: boolean; // инициировал/руководил проектом, клубом, командой
  targetCountries: CountryCode[];
  /** Основное направление (по нему подпись и ключевые слова); все выбранные — в majors. */
  major: Major;
  /** Все выбранные направления, первое — основное. Нет поля — только major. */
  majors?: Major[];
  /** Своё направление, если его нет в списке (например, «Кибербезопасность»). */
  majorOther?: string;
  /** Минор (дополнительное направление), по желанию. */
  minor?: string;
  budgetUsd: number; // сколько семья может платить в год за учёбу и жизнь, без гранта
  // Пока не оцениваются в анкете — так и показываем «не оценено».
  essays: AssessmentState;
  recommendations: AssessmentState;
  /** Баллы хард-моков (середина диапазона). Только для Profile Strength, НЕ для требований вузов. */
  mockSat?: number | null;
  mockIelts?: number | null;
  /** IELTS / SAT подтверждены загруженным сертификатом (официальный отчёт, дата экзамена). */
  testProof?: { ielts?: { official: boolean; date: string | null }; sat?: { official: boolean; date: string | null } };
  /** Оценки по предметам (eMaktab, EMIS, фото табеля или вручную). Если их достаточно — GPA считается по ним. */
  grades?: Grades;
  /** Другие языки (кроме английского — он через IELTS): уровень CEFR, по желанию сертификат. */
  languages?: LangSkill[];
  /** TOEFL iBT: новая шкала 1–6 (с 21.01.2026) или старая 0–120 — пересчёт по таблице ETS (lib/englishTests). */
  toefl?: number | null;
  /** Duolingo English Test, 10–160. */
  det?: number | null;
  /** Школьный документ: аттестат (11 классов), диплом академического лицея или колледжа/техникума. Нет — аттестат. */
  schoolDoc?: "attestat" | "lyceum" | "college";
  /** Законченных курсов вуза (для студентов). Нет поля — считаем по классу (lib/entryRoutes). */
  uniYearsDone?: number;
  /** Год рождения — по желанию, только для возрастных условий грантов (SH, Türkiye Bursları, GKS, CGS, «Эл-юрт умиди»). */
  birthYear?: number | null;
}

/**
 * Источник цифры стоимости: catalog — каталог эксперта, official — официальные данные (вуз или страна),
 * ai — черновик ИИ, user — ввёл ученик, unknown — данных нет (сумма в tuitionUsd/livingUsd тогда не используется).
 */
export type CostOrigin = "catalog" | "official" | "ai" | "user" | "unknown";
export interface CostMeta {
  tuition: CostOrigin;
  living: CostOrigin;
  /** Подпись официального источника платы за обучение: «Study in Austria (OeAD), 2026: 726,72 EUR за семестр × 2». */
  tuitionSource?: string | null;
}

export type FundingType = "none" | "partial" | "full";
export type FundingBasis = "need" | "merit" | "government" | "none";

/** Конфиг программы/гранта. Заполняет и раз в сезон пересматривает эксперт. */
export interface Program {
  id: string;
  name: string; // программа или грант
  university: string;
  /** ISO 3166-1 alpha-2. Каталог — 9 стран, свои вузы — любая страна. */
  country: CountryCode | (string & {});
  city: string;
  isLocal: boolean;
  isPartner: boolean;
  /** Свой вуз ученика (не из каталога): данные ученика или черновик ИИ, не проверены. */
  isCustom?: boolean;
  /** Требования заполнены ИИ (черновик). */
  aiDraft?: boolean;
  /** Из общей базы вузов (карточка собрана ИИ один раз для всех), а не добавлен учеником. */
  pooled?: boolean;
  majors: Major[] | "any";
  url: string | null;
  qsRank: number | null;
  acceptanceRate: number | null; // 0..1, общий
  /** Типичный профиль поступивших (если неизвестно — null → «мало данных»). */
  typical: { gpa100: number | null; ielts: number | null; sat: number | null };
  /** Формальные требования. */
  requirements: { minIelts: number | null; minGpa100: number | null; satRequired: boolean };
  /** Языки обучения: можно учиться на любом из них. Нет поля — только английский (требование — minIelts). */
  languages?: ProgramLang[] | null;
  tuitionUsd: number; // в год, без гранта
  livingUsd: number; // в год, ориентировочно
  /** Откуда цифры стоимости (свои вузы и общая база). Нет поля — каталог эксперта или старая запись. См. lib/costs.ts. */
  costMeta?: CostMeta;
  funding: {
    type: FundingType;
    basis: FundingBasis;
    /** need-blind для иностранцев (только для need-based). */
    needBlindIntl: boolean | null;
    /** Доступно ли гражданам Узбекистана. */
    availableToUz: boolean;
    note: string;
  };
  /** Вес качественных компонентов в решении, 0..1. */
  weights: { essay: number; recommendations: number; interview: number };
  /** Полный грант (GKS, Türkiye Bursları, SH, full need-based aid) — для жёстких правил. */
  isFullGrant: boolean;
  deadlineNote: string;
  /** Дата проверки экспертом. null — данные ориентировочные, не проверены. */
  verifiedAt: string | null;
}

export type FitLabel = "not_eligible" | "ambitious" | "realistic" | "high";
export type FundingLabel = "none" | "low" | "medium" | "high" | "self_funded";
export type Confidence = "low" | "medium" | "high";
export type StrengthLevel = 0 | 1 | 2 | 3; // начальный / развивающийся / сильный / очень сильный

export interface AxisResult {
  axis: "academics" | "tests" | "activities" | "leadership" | "essays";
  level: StrengthLevel | null; // null — не оценено
  /** Очки оси 0–100 (плавная шкала внутри уровней). null — не оценено. */
  points: number | null;
  note: string;
}

export interface StrengthResult {
  axes: AxisResult[];
  overall: StrengthLevel;
  /** Сила профиля 1–100. Это не шанс поступления. */
  score: number;
  tips: string[];
}

export interface FitResult {
  programId: string;
  admission: { label: FitLabel; reasons: string[]; unknown: string[]; confidence: Confidence };
  funding: { label: FundingLabel; reasons: string[] };
  isBackup: boolean;
}
