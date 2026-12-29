import type { Course } from "@/lib/content/lessons";
import type { Render } from "./Sky";
import s from "./sky.module.css";

// Вид курсов на публичных страницах (/courses и урок): эмаль и рендер у каждого курса, подпись «N мин · M вопросов».

export const COURSE_LOOK: Record<Course["topic"], { tone: string; art: Render; w: string }> = {
  "SAT Math": { tone: s.tNavy, art: "triangle", w: "34%" },
  "SAT Reading & Writing": { tone: s.tBlue, art: "magnifier", w: "32%" },
  IELTS: { tone: s.tDusk, art: "headphones", w: "32%" },
  "Эссе и гранты": { tone: s.tNight, art: "bulb", w: "22%" },
};

export const quizCount = (l: { quiz: string[]; questions?: unknown[] }) => l.quiz.length + (l.questions?.length ?? 0);

/** «8 мин · 5 вопросов» — целой фразой (число внутри), так словарь находит перевод. */
export function lessonMeta(minutes: number, q: number): string {
  if (!q) return `${minutes} мин · конспект`;
  const m10 = q % 10, m100 = q % 100;
  if (m10 === 1 && m100 !== 11) return `${minutes} мин · ${q} вопрос`;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return `${minutes} мин · ${q} вопроса`;
  return `${minutes} мин · ${q} вопросов`;
}
