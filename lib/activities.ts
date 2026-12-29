// Активности и награды в формате Common App: до 10 активностей и 5 наград, оценка названия и описания A–E.
// Шкала и лимиты перенесены из IHT Admission (ihsp-backend: domain/items.py, prompts/item_grade.py), с разрешения автора.

import type { AchievementLevel, Profile } from "./types";

export type ItemKind = "activity" | "honor";
export type Letter = "A" | "B" | "C" | "D" | "E";
export type Level = "school" | "city" | "region" | "national" | "international";

// Лимиты формы Common App (commonapp.org, Approaching Activities): должность — 50 символов, организация — 100,
// описание — 150. Храним чуть больше (черновик), предупреждаем и при экспорте отмечаем превышение.
export const TITLE_MAX = 60;
export const TITLE_WARN = 50;
export const ORG_WARN = 100;
export const DESC_MAX = 600;
export const DESC_WARN = 150;
/** Уровни признания наград в форме Common App: School, State/Regional, National, International. */
export const COMMON_APP_LEVEL: Record<Level, string> = { school: "School", city: "State/Regional", region: "State/Regional", national: "National", international: "International" };
export const MAX_ITEMS: Record<ItemKind, number> = { activity: 10, honor: 5 };
export const LETTERS: Letter[] = ["A", "B", "C", "D", "E"];

export const ACTIVITY_CATEGORIES: [string, string][] = [
  ["academic", "Учёба и олимпиады"], ["stem_research", "Наука, IT и исследования"], ["leadership_service", "Лидерство и волонтёрство"],
  ["arts", "Искусство"], ["athletics", "Спорт"], ["cultural_global", "Культура и языки"], ["work", "Работа и стажировки"], ["family", "Помощь семье"], ["other", "Другое"],
];
export const HONOR_CATEGORIES: [string, string][] = [
  ["olympiad", "Олимпиада или конкурс"], ["award", "Премия или медаль"], ["scholarship", "Стипендия или грант"], ["research", "Исследование или публикация"],
  ["leadership", "Лидерство и служение"], ["arts", "Искусство"], ["sports", "Спорт"], ["academic", "Учёба и сертификаты"], ["other", "Другое"],
];
export const LEVELS: [Level, string][] = [["school", "Школа"], ["city", "Город"], ["region", "Область"], ["national", "Страна"], ["international", "Международный"]];
export const GRADE_RU: Record<Letter, string> = {
  A: "Отлично и хорошо написано", B: "Хорошо, понятно, есть небольшие пробелы", C: "Базово и не до конца понятно", D: "Слабо, расплывчато или не хватает ключевых фактов", E: "Нужно переписать",
};

export interface ItemGrade { title: Letter; titleTip: string; description: Letter; descriptionTip: string; overall: Letter; source: "ai" | "rules"; hash: string; at: string }
export interface ActivityItem {
  id: string;
  kind: ItemKind;
  category: string;
  title: string; // роль или название награды
  organization: string;
  description: string;
  grades: number[]; // классы: 9–12
  hoursPerWeek: number | null;
  weeksPerYear: number | null;
  level: Level | null;
  intendInCollege?: boolean;
  updatedAt: string;
  grade?: ItemGrade;
}

/** Отпечаток содержимого: оценка устаревает, если название или описание изменились. */
export function itemHash(i: Pick<ActivityItem, "kind" | "title" | "organization" | "description">): string {
  let h = 2166136261;
  for (const ch of `${i.kind}|${i.title}|${i.organization}|${i.description}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h.toString(36);
}

const POINTS: Record<Letter, number> = { A: 5, B: 4, C: 3, D: 2, E: 1 };
const BY_POINTS: Letter[] = ["E", "D", "C", "B", "A"];
/** Итог: среднее названия и описания (описание весит больше), половину округляем вниз; E где-то → не выше D. */
export function overallGrade(title: Letter, description: Letter): Letter {
  const score = 0.4 * POINTS[title] + 0.6 * POINTS[description];
  const g = BY_POINTS[Math.min(5, Math.max(1, Math.ceil(score - 0.5))) - 1];
  return (title === "E" || description === "E") && POINTS[g] > POINTS.D ? "D" : g;
}

const letter = (v: unknown): Letter => (LETTERS.includes(String(v).trim().toUpperCase() as Letter) ? (String(v).trim().toUpperCase() as Letter) : "C");
const tip = (v: unknown) => String(v ?? "").replace(/[*_#`]/g, "").trim().slice(0, 160);

export function gradeFrom(raw: Record<string, unknown>, item: ActivityItem, now = new Date()): ItemGrade {
  const t = letter(raw.title_grade ?? raw.titleGrade);
  const d = letter(raw.description_grade ?? raw.descriptionGrade);
  return { title: t, titleTip: tip(raw.title_tip ?? raw.titleTip), description: d, descriptionTip: tip(raw.description_tip ?? raw.descriptionTip), overall: overallGrade(t, d), source: "ai", hash: itemHash(item), at: now.toISOString() };
}

const VERBS = /(организ|основал|создал|запустил|провёл|провел|руковод|возглав|разработ|написал|собрал|обучил|научил|помог|выиграл|занял|получил|led|founded|created|built|organized|organised|developed|taught|raised|won|launched|tashkil|yaratdim|o‘qitdim|o'qitdim)/i;
const ROLES = /(президент|капитан|основатель|лидер|руководитель|организатор|волонт|участник|член|редактор|ментор|репетитор|стажёр|стажер|president|captain|founder|leader|head|organizer|volunteer|member|editor|mentor|tutor|intern|sardor|a'zo|a‘zo)/i;

/** Без ИИ: грубая оценка по правилам — длина, глаголы действия, цифры, роль. */
export function ruleGrade(item: ActivityItem, now = new Date()): ItemGrade {
  const t = item.title.trim();
  const d = item.description.trim();
  const tScore = !t ? 1 : (ROLES.test(t) || item.kind === "honor" ? 2 : 1) + (item.organization.trim() ? 1 : 0) + (t.length <= TITLE_WARN ? 1 : 0) + (t.length >= 8 ? 1 : 0);
  const nums = (d.match(/\d+/g) ?? []).length;
  const dScore = !d ? 1 : 1 + (VERBS.test(d) ? 1 : 0) + (nums ? 1 : 0) + (nums >= 2 ? 1 : 0) + (d.length <= DESC_WARN && d.length >= 40 ? 1 : 0);
  const tl = BY_POINTS[Math.min(5, Math.max(1, tScore)) - 1];
  const dl = BY_POINTS[Math.min(5, Math.max(1, dScore)) - 1];
  return {
    title: tl, titleTip: !ROLES.test(t) && item.kind === "activity" ? "Назови свою роль: капитан, основатель, волонтёр, редактор…" : t.length > TITLE_WARN ? `Сократи до ${TITLE_WARN} символов.` : "Оценено по правилам.",
    description: dl, descriptionTip: !nums ? "Добавь цифры: сколько людей, часов, мест, результатов." : !VERBS.test(d) ? "Начни с глагола действия: организовал, создал, научил…" : d.length > DESC_WARN ? `В Common App лимит 150 символов — сейчас ${d.length}.` : "Оценено по правилам.",
    overall: overallGrade(tl, dl), source: "rules", hash: itemHash(item), at: now.toISOString(),
  };
}

const LEVEL_RANK: Record<Level, number> = { school: 1, city: 2, region: 3, national: 4, international: 5 };
const TO_PROFILE: Record<Level, AchievementLevel> = { school: "school", city: "city", region: "city", national: "national", international: "international" };
const LED = /(президент|капитан|основатель|лидер|руководитель|организатор|председатель|founder|president|captain|leader|head|organizer|organiser|chair|sardor|rahbar|asoschi)/i;

/**
 * Профиль из списка: число активностей, высший уровень наград и руководящая роль. Только повышаем то, что ученик
 * указал в анкете, — список может быть ещё неполным.
 */
export function profilePatch(items: ActivityItem[], p: Pick<Profile, "activitiesCount" | "bestAchievementLevel" | "ledSomething">): Partial<Profile> {
  const acts = items.filter((i) => i.kind === "activity" && i.title.trim());
  const levels = items.map((i) => i.level).filter(Boolean) as Level[];
  const best = levels.sort((a, b) => LEVEL_RANK[b] - LEVEL_RANK[a])[0];
  const order: AchievementLevel[] = ["none", "school", "city", "national", "international"];
  const patch: Partial<Profile> = {};
  if (acts.length > p.activitiesCount) patch.activitiesCount = Math.min(30, acts.length);
  if (best && order.indexOf(TO_PROFILE[best]) > order.indexOf(p.bestAchievementLevel)) patch.bestAchievementLevel = TO_PROFILE[best];
  if (!p.ledSomething && acts.some((i) => LED.test(i.title))) patch.ledSomething = true;
  return patch;
}

/** Текст в формате Common App для копирования. */
export function commonAppText(items: ActivityItem[]): string {
  const cat = (i: ActivityItem) => (i.kind === "activity" ? ACTIVITY_CATEGORIES : HONOR_CATEGORIES).find(([k]) => k === i.category)?.[1] ?? "";
  const acts = items.filter((i) => i.kind === "activity");
  const honors = items.filter((i) => i.kind === "honor");
  const out: string[] = [];
  if (acts.length) {
    out.push("ACTIVITIES");
    const over = (t: string, max: number) => (t.length > max ? ` [${t.length}/${max} — сократи для Common App]` : "");
    acts.forEach((i, n) =>
      out.push(
        `${n + 1}. ${i.title}${over(i.title, TITLE_WARN)}${i.organization ? ` — ${i.organization}${over(i.organization, ORG_WARN)}` : ""} (${cat(i)})`,
        `   ${i.description}${over(i.description, DESC_WARN)}`,
        `   Классы: ${i.grades.join(", ") || "—"} · ${i.hoursPerWeek ?? "—"} ч/нед · ${i.weeksPerYear ?? "—"} нед/год`,
      ),
    );
  }
  if (honors.length) {
    out.push("", "HONORS");
    honors.forEach((i, n) => out.push(`${n + 1}. ${i.title}${i.level ? ` — ${COMMON_APP_LEVEL[i.level]}` : ""} · классы: ${i.grades.join(", ") || "—"}`));
  }
  return out.join("\n");
}

/** Для портфолио: награды и активности строками. */
export function portfolioLines(items: ActivityItem[]): { honors: string[]; activities: string[] } {
  return {
    honors: items.filter((i) => i.kind === "honor" && i.title.trim()).map((i) => `${i.title}${i.level ? ` (${LEVELS.find(([k]) => k === i.level)?.[1].toLowerCase()})` : ""}`),
    activities: items.filter((i) => i.kind === "activity" && i.title.trim()).map((i) => `${i.title}${i.organization ? `, ${i.organization}` : ""}`),
  };
}

export function emptyItem(kind: ItemKind): ActivityItem {
  return { id: `a-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, kind, category: kind === "activity" ? "academic" : "olympiad", title: "", organization: "", description: "", grades: [], hoursPerWeek: null, weeksPerYear: null, level: null, updatedAt: new Date().toISOString() };
}
