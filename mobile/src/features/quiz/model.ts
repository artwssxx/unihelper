import { isCountry } from "@/lib/countries";
import { CEFR, LANG_CODES, type LangSkill } from "@/lib/languages";
import { MAJORS, MAX_MAJORS, profileMajors } from "@/lib/profileConst";
import type { AchievementLevel, AssessmentState, Profile } from "@/lib/types";

// Анкета приложения — те же вопросы, наборы значений и проверки, что у сайта (app/(site)/quiz, lib/profileSchema.ts).
// zod в приложение не тянем: ограничения схемы повторены здесь вручную.

export type Contact = { fullName: string; phone: string; email: string };

export const EMPTY: Profile = {
  grade: 10,
  city: "",
  gpa: null,
  gpaScale: 5,
  ielts: null,
  sat: null,
  achievementsText: "",
  bestAchievementLevel: "none",
  activitiesCount: 0,
  ledSomething: false,
  targetCountries: [],
  major: "cs",
  budgetUsd: 3000,
  essays: "not_assessed",
  recommendations: "not_assessed",
};

export const GRADES = [8, 9, 10, 11, 12, 13] as const;
export const gradeLabel = (g: number) => (g <= 11 ? `${g} класс` : `${g - 11} курс`);

export const LEVELS: { v: AchievementLevel; label: string; sub: string }[] = [
  { v: "none", label: "Пока нет", sub: "Олимпиад и конкурсов пока не было" },
  { v: "school", label: "Школа", sub: "Школьная олимпиада, конкурс или проект" },
  { v: "city", label: "Город / область", sub: "Городской или областной этап" },
  { v: "national", label: "Республика", sub: "Республиканский этап или конкурс" },
  { v: "international", label: "Международный", sub: "Международная олимпиада или конкурс" },
];

export const CITIES = ["Ташкент", "Самарканд", "Бухара", "Андижан", "Наманган", "Фергана", "Нукус", "Карши"];
export const IELTS_QUICK = [5.5, 6, 6.5, 7, 7.5, 8];
export const SAT_QUICK = [1200, 1300, 1400, 1500];
export const BUDGET_MAX = 60000;
export const BUDGET_STEP = 500;
export const BUDGET_PRESETS = [0, 3000, 10000, 25000, 60000];
export const MAX_COUNTRIES = 12;
export const MAX_LANGS = 8;
export const MAX_ACTIVITIES = 30;
export { MAJORS, MAX_MAJORS, profileMajors };

const PHONE_RE = /^\+?[0-9 ()-]{7,20}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ASSESS: AssessmentState[] = ["not_assessed", "weak", "ok", "strong"];
const LEVEL_KEYS = LEVELS.map((l) => l.v);

/** 4.5 → «4,5» (на телефоне пишут через запятую). */
export const comma = (n: number) => String(n).replace(".", ",");
const groups = (n: number) => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");
export const money = (n: number) => `$${groups(n)}`;
export const budgetText = (n: number) => (n >= BUDGET_MAX ? `${money(BUDGET_MAX)}+` : money(n));

/** Телефон: +998 90 123 45 67 по мере ввода; другие страны — как ввёл ученик. */
export function fmtPhone(raw: string, prev: string): string {
  let digits = raw.replace(/\D/g, "");
  if (!digits.startsWith("998")) return raw;
  // Стёрли пробел-разделитель — убираем последнюю цифру, иначе пробел вернётся и стирание «застрянет».
  if (raw.length < prev.length && digits === prev.replace(/\D/g, "")) digits = digits.slice(0, -1);
  if (!digits.startsWith("998")) return raw;
  const d = digits.slice(3, 12);
  const parts = [d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean);
  return `+998 ${parts.join(" ")}`.trimEnd() + (parts.length === 0 ? " " : "");
}

export type StepKey =
  | "grade" | "city" | "gpa" | "ielts" | "langs" | "sat" | "achievements" | "activities" | "countries" | "majors" | "budget" | "contact";

export const STEPS: { key: StepKey; section: string; label: string; optional?: boolean }[] = [
  { key: "grade", section: "Знакомство", label: "Класс" },
  { key: "city", section: "Знакомство", label: "Город" },
  { key: "gpa", section: "Учёба", label: "Средний балл" },
  { key: "ielts", section: "Тесты", label: "IELTS" },
  { key: "langs", section: "Языки", label: "Другие языки", optional: true },
  { key: "sat", section: "Тесты", label: "SAT" },
  { key: "achievements", section: "Активности", label: "Достижения" },
  { key: "activities", section: "Активности", label: "Активности" },
  { key: "countries", section: "Цели", label: "Страны" },
  { key: "majors", section: "Цели", label: "Направления" },
  { key: "budget", section: "Финансы", label: "Бюджет" },
  { key: "contact", section: "Контакты", label: "Контакты" },
];

/** Можно ли идти дальше — как stepValid на сайте (+ контакты и согласие с последнего шага). */
export function stepError(key: StepKey, p: Profile, c: Contact, consent: boolean): string | null {
  switch (key) {
    case "city":
      return p.city.trim().length > 0 ? null : "Напиши город — можно область.";
    case "gpa":
      if (p.gpa == null) return "Укажи средний балл.";
      return p.gpa > 0 && p.gpa <= p.gpaScale ? null : `Средний балл — от 1 до ${p.gpaScale}.`;
    case "ielts":
      return p.ielts == null || (p.ielts >= 1 && p.ielts <= 9) ? null : "IELTS — от 1 до 9.";
    case "sat":
      return p.sat == null || (p.sat >= 400 && p.sat <= 1600) ? null : "SAT — от 400 до 1600.";
    case "countries":
      return p.targetCountries.length > 0 ? null : "Выбери хотя бы одну страну.";
    case "contact":
      return contactError(c) ?? (consent ? null : "Нужно согласие на обработку данных.");
    default:
      return null;
  }
}

export function contactError(c: Contact): string | null {
  const name = c.fullName.trim();
  if (name.length < 2 || name.length > 80) return "Укажи имя и фамилию.";
  if (!PHONE_RE.test(c.phone.trim())) return "Укажи телефон в формате +998 90 123 45 67.";
  const email = c.email.trim();
  if (email && (email.length > 120 || !EMAIL_RE.test(email))) return "Проверь email — или оставь поле пустым.";
  return null;
}

/** Ограничения profileSchema (lib/profileSchema.ts), повторённые без zod. */
export function profileError(p: Profile): string | null {
  const int = (n: number) => Number.isInteger(n);
  if (!int(p.grade) || p.grade < 8 || p.grade > 13) return "Выбери класс или курс.";
  if (!p.city.trim() || p.city.trim().length > 60) return "Проверь город.";
  if (p.gpa != null && (p.gpa < 0 || p.gpa > 100)) return "Проверь средний балл.";
  if (p.gpaScale !== 5 && p.gpaScale !== 100) return "Проверь шкалу среднего балла.";
  if (p.ielts != null && (p.ielts < 0 || p.ielts > 9)) return "Проверь IELTS.";
  if (p.sat != null && (!int(p.sat) || p.sat < 400 || p.sat > 1600)) return "Проверь SAT.";
  if (p.achievementsText.length > 2000) return "Достижения — до 2000 символов.";
  if (!LEVEL_KEYS.includes(p.bestAchievementLevel)) return "Выбери уровень достижений.";
  if (!int(p.activitiesCount) || p.activitiesCount < 0 || p.activitiesCount > MAX_ACTIVITIES) return "Проверь число активностей.";
  if (p.targetCountries.length > MAX_COUNTRIES || p.targetCountries.some((c) => !isCountry(c))) return "Проверь страны.";
  if (!MAJORS.includes(p.major)) return "Выбери направление.";
  if (p.majors && (p.majors.length > MAX_MAJORS || p.majors.some((m) => !MAJORS.includes(m)))) return "Проверь направления.";
  if ((p.majorOther ?? "").trim().length > 60 || (p.minor ?? "").trim().length > 60) return "Своё направление и минор — до 60 символов.";
  if (!(p.budgetUsd >= 0 && p.budgetUsd <= 200000)) return "Проверь бюджет.";
  if (!ASSESS.includes(p.essays) || !ASSESS.includes(p.recommendations)) return "Проверь анкету.";
  const langs = p.languages ?? [];
  if (langs.length > MAX_LANGS || langs.some((s) => !(LANG_CODES as readonly string[]).includes(s.lang) || !([...CEFR, "native"] as string[]).includes(s.level)))
    return "Проверь языки.";
  return null;
}

/** Анкета из сохранённого профиля (правка) или пустая. */
export function fromProfile(p: Profile | undefined): Profile {
  if (!p) return { ...EMPTY };
  const base: Profile = { ...EMPTY, ...p };
  return {
    ...base,
    gpaScale: base.gpaScale === 100 ? 100 : 5,
    targetCountries: (base.targetCountries ?? []).filter(isCountry).slice(0, MAX_COUNTRIES),
    majors: profileMajors(base).filter((m) => MAJORS.includes(m)).slice(0, MAX_MAJORS),
    languages: base.languages ?? [],
  };
}

/** Поля, которые спрашивает анкета; всё остальное (оценки, сертификаты, моки, эссе) остаётся из аккаунта. */
const ASKED = [
  "grade", "city", "gpa", "gpaScale", "ielts", "sat", "achievementsText", "bestAchievementLevel", "activitiesCount", "ledSomething",
  "targetCountries", "major", "majors", "majorOther", "minor", "budgetUsd", "languages",
] as const;

/**
 * Итоговый профиль: ответы анкеты поверх свежего профиля из аккаунта (сайт мог за это время подтянуть оценки
 * или сертификат). Подтверждение сертификатом остаётся, только если балл не меняли.
 */
export function mergeAnswers(answers: Profile, fresh: Profile | undefined): Profile {
  const base: Profile = { ...EMPTY, ...(fresh ?? {}) };
  const out: Profile = { ...base };
  for (const k of ASKED) (out as unknown as Record<string, unknown>)[k] = answers[k];
  out.city = answers.city.trim();
  const other = answers.majorOther?.trim();
  const minor = answers.minor?.trim();
  if (other) out.majorOther = other; else delete out.majorOther;
  if (minor) out.minor = minor; else delete out.minor;
  const majors = profileMajors(answers);
  out.major = majors[0];
  out.majors = majors;
  const proof = { ...(base.testProof ?? {}) };
  if (proof.ielts && answers.ielts !== base.ielts) delete proof.ielts;
  if (proof.sat && answers.sat !== base.sat) delete proof.sat;
  if (proof.ielts || proof.sat) out.testProof = proof; else delete out.testProof;
  return out;
}

export type LangList = LangSkill[];
