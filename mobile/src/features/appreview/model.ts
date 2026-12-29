import type { ActivityItem } from "@/lib/activities";
import { reviewInput, sectionScores, type Section, type SectionScore } from "@/lib/appReview";
import { migrateEssays, type EssayDoc } from "@/lib/essayKit";
import { withMocks } from "@/lib/mocks/profileLink";
import { matchPrograms, type MatchItem } from "@/lib/scoring/match";
import { scoreProfile } from "@/lib/scoring/strength";
import type { Profile, Program } from "@/lib/types";
import type { GlyphName } from "~/features/activities/glyphs";

// Разбор заявки: данные и оценки разделов собирает код (lib/appReview.ts) — так же, как страница /review сайта;
// ИИ на сервере пишет только сводку. Здесь — сбор данных и куда ведут ссылки-доказательства в приложении.

const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

/** Эссе из данных аккаунта: новый формат или старый список (как fromData в разделе «Эссе»), без удалённых. */
function essaysOf(d: Record<string, unknown>): EssayDoc[] {
  const gone = new Set(arr<string>(d.removed));
  const docs = Array.isArray(d.essayDocs) ? arr<EssayDoc>(d.essayDocs) : migrateEssays(arr(d.essays));
  return docs.filter((e) => e && !gone.has(e.id));
}

export type ReviewData = {
  sections: SectionScore[];
  input: { text: string; refs: string[] };
  names: Map<string, string>;
  counts: { items: number; essays: number; checked: number; mine: number };
  routes: { items: Set<string>; essays: Set<string>; catalog: Set<string> };
};

/** Всё для разбора: оценки разделов 0–10 (код), текст с метками [item:…], [essay:…], [entry:…] и подписи ссылок. */
export function buildReview(profile: Profile, data: Record<string, unknown>, programs: Program[], items: ActivityItem[]): ReviewData {
  const p = withMocks(profile, arr(data.mocks));
  const strength = scoreProfile(p);
  const essays = essaysOf(data);
  const match = matchPrograms(p, [...programs, ...arr<Program>(data.customUnis)]);
  const all = [...match.abroad, ...match.local];
  const mine = arr<string>(data.myPrograms).map((id) => all.find((i) => i.program.id === id)).filter(Boolean) as MatchItem[];
  const sections = sectionScores(p, strength, items, essays, mine);
  const input = reviewInput(p, sections, items, essays, mine);
  const names = new Map<string, string>([
    ...items.map((i) => [`item:${i.id}`, i.title] as [string, string]),
    ...essays.map((e) => [`essay:${e.id}`, e.title] as [string, string]),
    ...mine.map((m) => [`entry:${m.program.id}`, m.program.university] as [string, string]),
  ]);
  return {
    sections, input, names,
    counts: { items: items.length, essays: essays.length, checked: essays.filter((e) => e.check?.score != null).length, mine: mine.length },
    routes: { items: new Set(items.map((i) => i.id)), essays: new Set(essays.map((e) => e.id)), catalog: new Set(programs.map((x) => x.id)) },
  };
}

/** Тело запроса /api/ai/review — в пределах проверки сервера (текст до 20 000, до 60 ссылок, подписи до 300). */
export function requestBody(d: ReviewData) {
  return {
    text: d.input.text.slice(0, 20000),
    refs: d.input.refs.filter((r) => r.length <= 80).slice(0, 60),
    sections: d.sections.map((s) => ({ section: s.section, score: s.score == null ? null : Math.max(0, Math.min(10, s.score)), note: s.note.slice(0, 300) })),
  };
}

/** Раздел — нативный экран приложения (на сайте — SECTION_RU[…].href). */
export const SECTION_ROUTE: Record<Section, string> = { academics: "/diary", tests: "/mocks", activities: "/activities", essays: "/essays", universities: "/programs" };
export const SECTION_GLYPH: Record<Section, GlyphName> = { academics: "book", tests: "timer", activities: "target", essays: "pen", universities: "grad" };

/** Куда ведёт ссылка-доказательство (на сайте — refHref): запись, эссе, программа — прямо на свой экран. */
export function refRoute(ref: string, r: ReviewData["routes"]): string {
  const id = ref.slice(ref.indexOf(":") + 1);
  if (ref.startsWith("item:")) return r.items.has(id) ? `/activities/${encodeURIComponent(id)}` : "/activities";
  if (ref.startsWith("essay:")) return r.essays.has(id) ? `/essays/${encodeURIComponent(id)}` : "/essays";
  if (ref.startsWith("entry:")) return r.catalog.has(id) ? `/program/${encodeURIComponent(id)}` : "/programs";
  if (ref === "grades") return "/diary";
  if (ref === "tests") return "/mocks";
  return "/quiz";
}

/** Подпись ссылки: название записи, эссе или вуза — текст ученика (user: true), иначе общая подпись. */
export function refLabel(ref: string, names: Map<string, string>): { text: string; user: boolean } {
  const name = names.get(ref);
  if (name) return { text: name, user: true };
  if (ref === "grades") return { text: "оценки", user: false };
  if (ref === "tests") return { text: "тесты", user: false };
  if (ref === "profile") return { text: "анкета", user: false };
  if (ref.startsWith("item:")) return { text: "активность", user: false };
  if (ref.startsWith("essay:")) return { text: "эссе", user: false };
  if (ref.startsWith("entry:")) return { text: "вуз из списка", user: false };
  return { text: ref, user: true };
}

/** Подписи разделов приходят из силы профиля с точкой и «94/100» — по правилам интерфейса: запятая и «X из Y». */
export const fmtNote = (s: string) => s.replace(/(\d)\.(\d)/g, "$1,$2").replace(/(\d+)\s?\/\s?(\d+)/g, "$1 из $2");

/** Оценки разделов разбора отличаются от того, что код считает сейчас (данные поменялись после разбора). */
export const changedSince = (saved: SectionScore[], live: SectionScore[]) => live.some((l) => (saved.find((s) => s.section === l.section)?.score ?? null) !== l.score);
