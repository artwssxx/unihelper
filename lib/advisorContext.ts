// Сводка состояния ученика для ИИ-консультанта (Юни): только итоги, посчитанные кодом, — без текстов эссе,
// имён, контактов и личных данных из дневника. Чистая функция: на входе сохранённые данные ученика.

import type { Stored } from "./clientStore";
import { countryName } from "./countries";
import { dueCards } from "./reviewCards";
import { evaluateProgram, FIT_LABEL_NAMES, FUNDING_LABEL_NAMES } from "./scoring/fit";
import { criteriaLine, speakingStats } from "./speakingHistory";
import { interviewStats } from "./interviewHistory";
import { KIND_LABEL } from "./interviewBank";
import type { Profile, Program } from "./types";
import { freshDeadline } from "./deadlines";
import { hasEnglishTrack, programLangsLabel } from "./languages";
import { dayLessons, gpaLabel, shiftIso, upcomingHomework, type Diary, type DiaryLesson } from "./diary";
import { tashToday } from "./eventWhen";
import { profileGpa100 } from "./scoring/strength";
import { cycleStartYear } from "./roadmap";
import { careerLine } from "./career";

const SECTION: Record<string, string> = { math: "SAT Math", rw: "SAT Reading & Writing", listening: "IELTS Listening", reading: "IELTS Reading", writing: "IELTS Writing" };
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("ru-RU", { day: "numeric", month: "long", timeZone: "Asia/Tashkent" });
const n1 = (x: number) => String(Math.round(x * 10) / 10);

export function studentSnapshot(d: Partial<Stored>, programs: Program[], profile: Profile, now = new Date()): string {
  const out: string[] = [];

  // «Мой список»: метки считают правила, ИИ их не меняет.
  const pool = [...programs, ...(d.customUnis ?? [])];
  const mine = (d.myPrograms ?? []).map((id) => pool.find((p) => p.id === id)).filter((p): p is Program => Boolean(p)).slice(0, 12);
  if (mine.length) {
    out.push("МОЙ СПИСОК ВУЗОВ (ученик выбрал сам; метки посчитаны правилами):");
    for (const p of mine) {
      const f = evaluateProgram(profile, p);
      const deadline = freshDeadline(p.deadlineNote, now);
      // Язык обучения: без английского трека IELTS этой программе не нужен — Юни не должен его советовать.
      out.push(`- ${p.university} — ${p.name} (${countryName(p.country)}): поступление «${FIT_LABEL_NAMES[f.admission.label]}», финансирование «${FUNDING_LABEL_NAMES[f.funding.label]}»${f.isBackup ? ", запасной вариант" : ""}; язык обучения: ${programLangsLabel(p)}${hasEnglishTrack(p) ? "" : " (IELTS не нужен)"}${deadline ? `; сроки по каталогу: ${deadline.slice(0, 80)}` : ""}`);
    }
  } else out.push("МОЙ СПИСОК ВУЗОВ: пока пуст.");

  // Результаты экзаменов, которые ученик внёс сам (официальные или со слов).
  const scores = [...(d.scores ?? [])].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
  if (scores.length) {
    out.push("РЕЗУЛЬТАТЫ ЭКЗАМЕНОВ:");
    for (const s of scores) {
      const kind = s.kind === "official" ? "официальный" : "со слов ученика";
      if (s.exam === "ielts" && s.ielts) {
        const parts = (["listening", "reading", "writing", "speaking"] as const).filter((k) => s.ielts![k] != null).map((k) => `${k[0].toUpperCase()} ${s.ielts![k]}`).join(", ");
        out.push(`- IELTS ${s.ielts.overall ?? "—"}${parts ? ` (${parts})` : ""}, ${s.date}, ${kind}`);
      } else if (s.sat) out.push(`- SAT ${s.sat.total ?? "—"}${s.sat.math != null ? ` (Math ${s.sat.math}, RW ${s.sat.rw ?? "—"})` : ""}, ${s.date}, ${kind}`);
    }
  }

  // Моки UniHelper (примерная оценка), Speaking.
  const mocks = [...(d.mocks ?? [])].filter((m) => m.status === "completed").sort((a, b) => b.finishedAt.localeCompare(a.finishedAt)).slice(0, 5);
  const sp = speakingStats(d.speaking);
  const speaking = sp.last;
  if (mocks.length || speaking) {
    out.push("МОКИ UNIHELPER (примерная оценка, не официальный балл):");
    for (const m of mocks) {
      const res = m.part ? `${m.part}: уровень ≈ ${m.level ?? "—"} из 9` : m.scoreLow ? `≈ ${m.scoreLow}–${m.scoreHigh}` : m.band != null ? `band ≈ ${m.band}` : "сдан";
      out.push(`- ${fmtDate(m.finishedAt)}: ${SECTION[m.section] ?? m.section} ${res}${m.mode === "hard" ? " (хард-режим)" : ""}${m.weakDomains?.length ? `; слабые темы: ${m.weakDomains.slice(0, 3).join(", ")}` : ""}`);
    }
    if (speaking) {
      const c = criteriaLine(speaking, String, ", ");
      const more = sp.count > 1 ? `; попыток ${sp.count}, прошлая ≈ ${sp.prev!.overall}, лучшая ≈ ${sp.best!.overall}` : "";
      out.push(`- ${fmtDate(speaking.finishedAt)}: IELTS Speaking ≈ ${speaking.overall} (${c})${more}`);
    }
  } else out.push("МОКИ: ещё не проходил.");

  // Симулятор интервью: только баллы 1–5 по критериям (без ответов).
  const iv = interviewStats(d.interview);
  if (iv.last) {
    const crit = iv.criteria.filter((c) => c.last != null).map((c) => `${c.name} ${c.last}`).join(", ");
    out.push(`ИНТЕРВЬЮ (тренировка /interview, баллы 1–5, не шанс): ${fmtDate(iv.last.finishedAt)} — ${KIND_LABEL[iv.last.kind]}, итог ${n1(iv.last.overall)} из 5 (${crit}); попыток ${iv.count}.`);
  }

  // Эссе: только баллы проверки, не тексты.
  const essays = d.essayDocs ?? [];
  if (essays.length) {
    const checked = essays.filter((e) => e.check).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    out.push(`ЭССЕ: черновиков ${essays.length}${checked.length ? `; последняя проверка «${checked[0].title.slice(0, 60)}»: ${checked[0].check!.score} из 100` : "; ещё не проверялись"}.`);
  }

  // Активности и награды: количество и итоговые оценки A–E.
  const acts = d.activities ?? [];
  if (acts.length) {
    const grades = acts.map((a) => a.grade?.overall).filter(Boolean) as string[];
    const by = ["A", "B", "C", "D", "E"].map((g) => [g, grades.filter((x) => x === g).length] as const).filter(([, k]) => k).map(([g, k]) => `${g}×${k}`).join(", ");
    out.push(`АКТИВНОСТИ: ${acts.filter((a) => a.kind === "activity").length} активностей, ${acts.filter((a) => a.kind === "honor").length} наград${by ? `; оценки описаний: ${by}` : ""}.`);
  }

  // Профориентация: только код интересов и выбранные направления, без ответов на утверждения.
  const career = careerLine(d.career);
  if (career) out.push(career);

  // Дневник из eMaktab/EMIS: оценки, GPA, расписание, домашка, пропуски (без школы, класса, имён и личных данных).
  if (d.diary) out.push(...diaryLines(d.diary as Diary, profile, now));

  // Учёба на сайте.
  const lessons = Object.values(d.lessons ?? {}).filter((l) => l.watched && (l.quizScore ?? 1) >= 0.6).length;
  const due = dueCards(d.cards ?? [], now).length;
  if (lessons || due) out.push(`УЧЁБА: уроков пройдено ${lessons}; карточек ошибок к повторению сегодня ${due}.`);

  return out.join("\n");
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const lessonText = (l: DiaryLesson) =>
  `${l.n != null ? `${l.n}) ` : ""}${l.start ? `${l.start} ` : ""}${l.subject}${l.kind ? ` (${l.kind})` : ""}${l.homework || l.homeworkUrl ? ` — ДЗ: ${clip(l.homework ?? "по ссылке в дневнике", 140)}` : ""}${l.marks.length ? ` — оценки: ${l.marks.join(", ")}` : ""}`;

/**
 * Дневник для Юни: GPA, оценки по предметам (сначала слабые), расписание на сегодня и завтра (по Ташкенту), ближайшая
 * домашка и пропуски. Только учёба — без школы, класса, имён учителей и личных данных.
 */
export function diaryLines(diary: Diary, profile: Profile | null, now = new Date()): string[] {
  const out: string[] = [];
  const fetched = new Date(Date.parse(diary.fetchedAt) + 5 * 3600_000).toISOString();
  out.push(`ДНЕВНИК (${diary.source === "emis" ? "EMIS" : "eMaktab"}, данные на ${+fetched.slice(8, 10)}.${fetched.slice(5, 7)} ${fetched.slice(11, 16)} по Ташкенту${diary.period ? `, период: ${diary.period}` : ""}):`);
  const gpa = profile ? profileGpa100(profile) : null;
  if (gpa != null) out.push(`- GPA по оценкам: ${Math.round(gpa)} из 100 — ${gpaLabel(gpa).label}.`);
  const subj = (diary.subjects ?? []).filter((s) => typeof s.grade === "number").sort((a, b) => (a.grade as number) - (b.grade as number));
  if (subj.length) {
    const avg = subj.reduce((a, s) => a + (s.grade as number), 0) / subj.length;
    out.push(`- Средняя ${n1(avg)} из 5 по ${subj.length} предметам. Оценки (от слабых): ${subj.slice(0, 18).map((s) => `${s.subject} ${n1(s.grade as number)}${s.special ? " (углублённый)" : ""}`).join("; ")}.`);
  }
  const today = tashToday(now);
  for (const [label, date] of [["Сегодня", today], ["Завтра", shiftIso(today, 1)]] as const) {
    const { lessons, projected } = dayLessons(diary, date);
    out.push(`- ${label} (${date}): ${lessons.length ? lessons.slice(0, 10).map(lessonText).join("; ") : "уроков нет"}${projected ? " [по обычному расписанию дня недели, без домашки]" : ""}.`);
  }
  const hw = upcomingHomework(diary, today, 10).filter((h) => h.date > shiftIso(today, 1));
  if (hw.length) out.push(`- Домашка дальше: ${hw.map((h) => `${h.date} ${h.subject}: ${clip(h.text ?? "по ссылке", 120)}`).join("; ")}.`);
  if (diary.absences?.total) out.push(`- Пропусков: ${diary.absences.total}.`);
  return out;
}

const MONTHS = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"];

/**
 * Где ученик во времени: класс, когда выпуск и когда его основной сезон подачи (сентябрь — весна следующего года).
 * Юни опирается на это, чтобы не советовать «подай в январе» девятикласснику и не откладывать дела одиннадцатикласснику.
 */
export function timelineLine(grade: number, now = new Date()): string {
  const start = cycleStartYear(grade, now);
  const nowIdx = now.getFullYear() * 12 + now.getMonth();
  const seasonFrom = start * 12 + 8; // сентябрь года начала сезона
  const seasonTo = (start + 1) * 12 + 4; // май следующего года
  const who = grade <= 11 ? `${grade} класс` : `${grade - 11} курс вуза`;
  const grad = grade <= 11 ? `школа заканчивается летом ${start + 1}` : "уже окончил школу";
  const where =
    nowIdx < seasonFrom
      ? `до начала его сезона подачи ${Math.max(1, seasonFrom - nowIdx)} мес. — время на экзамены, активности и оценки`
      : nowIdx <= seasonTo
        ? "сейчас идёт его сезон подачи — приоритет: сроки, документы, эссе, экзамены"
        : "основной сезон подачи этого года прошёл — ближайший вариант: следующий набор или весенние/поздние наборы";
  return `СРОКИ УЧЕНИКА: ${who}; ${grad}; сезон подачи — ${MONTHS[8]} ${start} – ${MONTHS[4]} ${start + 1} (учёба с осени ${start + 1}); ${where}. Сегодня ${MONTHS[now.getMonth()]} ${now.getFullYear()}.`;
}
