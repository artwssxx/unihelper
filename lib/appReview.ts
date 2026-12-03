// Разбор всей заявки: оценки разделов считает код из данных UniHelper, ИИ (ведущий рецензент) пишет сводку.
// Идея и правила перенесены из IHT Admission (ihsp-backend: prompts/app_review.py), с разрешения автора.

import type { ActivityItem } from "./activities";
import { skillLabel } from "./languages";
import type { EssayDoc } from "./essayKit";
import type { MatchItem } from "./scoring/match";
import type { Profile, StrengthResult } from "./types";

export const SECTIONS = ["academics", "tests", "activities", "essays", "universities"] as const;
export type Section = (typeof SECTIONS)[number];
export const SECTION_RU: Record<Section, { name: string; href: string }> = {
  academics: { name: "Учёба", href: "/diary" },
  tests: { name: "Тесты", href: "/mocks/report" },
  activities: { name: "Активности и награды", href: "/activities" },
  essays: { name: "Эссе", href: "/essays" },
  universities: { name: "Список вузов", href: "/programs" },
};

export interface SectionScore { section: Section; score: number | null; note: string }
export interface ReviewPoint { section: Section; text: string; evidence: string[] }
export interface ReviewAction { priority: 1 | 2 | 3; section: Section; title: string; why: string }
export interface AppReview {
  headline: string;
  strengths: ReviewPoint[];
  risks: ReviewPoint[];
  spike: string;
  actions: ReviewAction[];
  views: Partial<Record<Section, string>>;
  sections: SectionScore[];
  source: "ai" | "rules";
  at: string;
}

const clamp10 = (n: number) => Math.max(0, Math.min(10, Math.round(n)));
const LETTER_POINTS: Record<string, number> = { A: 10, B: 8, C: 6, D: 4, E: 2 };

/** Оценки разделов 0–10: только из правил и данных, без ИИ. null — данных нет. */
export function sectionScores(p: Profile, strength: StrengthResult, items: ActivityItem[], essays: EssayDoc[], mine: MatchItem[]): SectionScore[] {
  const axis = (k: StrengthResult["axes"][number]["axis"]) => strength.axes.find((a) => a.axis === k);
  const ax10 = (k: StrengthResult["axes"][number]["axis"]) => {
    const a = axis(k);
    return a?.points == null ? null : clamp10(a.points / 10);
  };
  const graded = items.filter((i) => i.grade).map((i) => LETTER_POINTS[i.grade!.overall] ?? 6);
  const actBase = ax10("activities");
  const lead = ax10("leadership");
  const actScore = actBase == null ? null : clamp10((actBase * 2 + (lead ?? actBase) + (graded.length ? graded.reduce((a, b) => a + b, 0) / graded.length : actBase)) / 4);
  const checks = essays.map((e) => e.check?.score).filter((x): x is number => x != null);
  const essayScore = checks.length ? clamp10(Math.max(...checks) / 10) : null;
  const labels = mine.map((m) => m.fit.admission.label);
  const realistic = labels.filter((l) => l === "realistic" || l === "high").length;
  const backup = mine.some((m) => m.fit.isBackup);
  const uniScore = !mine.length ? 0 : clamp10((mine.length >= 3 ? 4 : 2) + (realistic ? 3 : 0) + (backup ? 2 : 0) + (labels.some((l) => l === "ambitious") ? 1 : 0));
  return [
    { section: "academics", score: ax10("academics"), note: axis("academics")?.note ?? "" },
    { section: "tests", score: ax10("tests"), note: axis("tests")?.note ?? "" },
    { section: "activities", score: actScore, note: items.length
        ? `Активностей: ${items.filter((i) => i.kind === "activity").length}, наград: ${items.filter((i) => i.kind === "honor").length}${graded.length ? `, оценено: ${graded.length}` : ""}`
        : "По анкете. Добавь активности списком — оценка станет точнее." },
    { section: "essays", score: essayScore, note: checks.length ? `Лучшая проверка — ${Math.max(...checks)} из 100` : essays.length ? "Эссе ещё не проверены" : "Эссе пока нет" },
    { section: "universities", score: uniScore, note: mine.length ? `В списке: ${mine.length}, реалистичных: ${realistic}${backup ? ", есть запасной" : ", нет запасного"}` : "Список пуст" },
  ];
}

/** Данные для ИИ со ссылками в квадратных скобках — на них можно сослаться как на доказательства. */
export function reviewInput(p: Profile, scores: SectionScore[], items: ActivityItem[], essays: EssayDoc[], mine: MatchItem[]): { text: string; refs: string[] } {
  const refs: string[] = ["profile", "grades", "tests"];
  const lines: string[] = [];
  lines.push(`[profile] Класс ${p.grade}, город ${p.city}, направления: ${(p.majors ?? [p.major]).join(", ")}; страны: ${p.targetCountries.join(", ")}; бюджет семьи $${p.budgetUsd}/год.`);
  lines.push(`[grades] GPA ${p.gpa ?? "—"} из ${p.gpaScale}${p.grades?.items?.length ? `; предметы: ${p.grades.items.slice(0, 14).map((g) => `${g.subject} ${g.grade}${g.special ? " (спец)" : ""}`).join(", ")}` : ""}`);
  lines.push(`[tests] IELTS ${p.ielts ?? "нет"}, SAT ${p.sat ?? "нет"}${p.languages?.length ? `; другие языки: ${p.languages.map(skillLabel).join("; ")}` : ""}`);
  lines.push("", "ОЦЕНКИ РАЗДЕЛОВ (считает код, не меняй их):", ...scores.map((s) => `- ${s.section}: ${s.score ?? "нет данных"}/10 — ${s.note}`));
  lines.push("", "АКТИВНОСТИ И НАГРАДЫ:");
  if (!items.length) lines.push(`- списка нет; из анкеты: ${p.achievementsText || "—"}, активностей ${p.activitiesCount}, лучший уровень ${p.bestAchievementLevel}`);
  for (const i of items.slice(0, 15)) {
    refs.push(`item:${i.id}`);
    lines.push(`[item:${i.id}] ${i.kind === "honor" ? "Награда" : "Активность"}: ${i.title}${i.organization ? ` — ${i.organization}` : ""}${i.level ? ` (${i.level})` : ""}. ${i.description}${i.grade ? ` Оценка ${i.grade.overall}.` : ""}`);
  }
  lines.push("", "ЭССЕ:");
  if (!essays.length) lines.push("- эссе пока нет");
  for (const e of essays.slice(0, 4)) {
    refs.push(`essay:${e.id}`);
    lines.push(`[essay:${e.id}] «${e.title}». Тема: ${e.prompt || "—"}. ${e.check ? `Проверка: ${e.check.score} из 100 (${e.check.band}), ${e.check.summary}` : "Не проверено."}\nНачало текста: ${e.text.slice(0, 900)}`);
  }
  lines.push("", "СПИСОК ВУЗОВ:");
  if (!mine.length) lines.push("- список пуст");
  for (const m of mine.slice(0, 10)) {
    refs.push(`entry:${m.program.id}`);
    lines.push(`[entry:${m.program.id}] ${m.program.university} — ${m.program.name} (${m.program.country}). Поступление: ${m.fit.admission.label}; финансирование: ${m.fit.funding.label}${m.fit.isBackup ? "; запасной вариант" : ""}.`);
  }
  return { text: lines.join("\n"), refs };
}

const asSection = (v: unknown): Section => ((SECTIONS as readonly string[]).includes(String(v)) ? (v as Section) : "activities");
const line = (v: unknown, max = 400) => String(v ?? "").replace(/[*_#`]/g, "").trim().slice(0, max);

/** Ответ ИИ → разбор: ссылки только из данных, оценки разделов — из кода. */
export function reviewFrom(raw: Record<string, unknown>, refs: string[], sections: SectionScore[], now = new Date()): AppReview {
  const known = new Set(refs);
  const points = (v: unknown) =>
    (Array.isArray(v) ? (v as Record<string, unknown>[]) : [])
      .map((x) => ({ section: asSection(x.section), text: line(x.text), evidence: (Array.isArray(x.evidence) ? x.evidence : []).map((r) => String(r).replace(/^\[|\]$/g, "")).filter((r) => known.has(r)).slice(0, 4) }))
      .filter((x) => x.text)
      .slice(0, 6);
  const actions = (Array.isArray(raw.next_actions) ? (raw.next_actions as Record<string, unknown>[]) : [])
    .map((a) => ({ priority: Math.min(3, Math.max(1, Math.round(Number(a.priority)) || 2)) as 1 | 2 | 3, section: asSection(a.section), title: line(a.title, 160), why: line(a.why, 300) }))
    .filter((a) => a.title)
    .sort((a, b) => a.priority - b.priority)
    .slice(0, 6);
  const views: Partial<Record<Section, string>> = {};
  for (const v of Array.isArray(raw.section_views) ? (raw.section_views as Record<string, unknown>[]) : []) {
    const s = asSection(v.section);
    if (!views[s] && line(v.view)) views[s] = line(v.view, 600);
  }
  return { headline: line(raw.headline, 200), strengths: points(raw.strengths), risks: points(raw.risks), spike: line(raw.spike, 600), actions, views, sections, source: "ai", at: now.toISOString() };
}

/** Без ИИ: сводка из оценок разделов. */
export function ruleReview(sections: SectionScore[], now = new Date()): AppReview {
  const known = sections.filter((s) => s.score != null) as (SectionScore & { score: number })[];
  const weak = [...known].sort((a, b) => a.score - b.score).slice(0, 3);
  const strong = known.filter((s) => s.score >= 7);
  return {
    headline: "ИИ сейчас недоступен — ниже сводка по оценкам разделов.",
    strengths: strong.map((s) => ({ section: s.section, text: `${SECTION_RU[s.section].name}: ${s.score} из 10 — ${s.note}`, evidence: [] })),
    risks: weak.filter((s) => s.score < 6).map((s) => ({ section: s.section, text: `${SECTION_RU[s.section].name}: ${s.score} из 10 — ${s.note}`, evidence: [] })),
    spike: "",
    actions: weak.map((s, i) => ({ priority: (i + 1) as 1 | 2 | 3, section: s.section, title: `Подтянуть раздел «${SECTION_RU[s.section].name}»`, why: s.note })),
    views: {}, sections, source: "rules", at: now.toISOString(),
  };
}

/** Куда ведёт ссылка-доказательство. */
export function refHref(ref: string): string {
  if (ref.startsWith("item:")) return "/activities";
  if (ref.startsWith("essay:")) return `/essays?id=${encodeURIComponent(ref.slice(6))}`;
  if (ref.startsWith("entry:")) return "/programs";
  if (ref === "grades") return "/diary";
  if (ref === "tests") return "/mocks/report";
  return "/profile";
}
