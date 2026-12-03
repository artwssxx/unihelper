// Сводка состояния ученика для ИИ-консультанта (Юни): только итоги, посчитанные кодом, — без текстов эссе,
// имён, контактов и личных данных из дневника. Чистая функция: на входе сохранённые данные ученика.

import type { Stored } from "./clientStore";
import { countryName } from "./countries";
import { dueCards } from "./reviewCards";
import { evaluateProgram, FIT_LABEL_NAMES, FUNDING_LABEL_NAMES } from "./scoring/fit";
import { criteriaLine, speakingStats } from "./speakingHistory";
import type { Profile, Program } from "./types";
import { freshDeadline } from "./deadlines";
import { hasEnglishTrack, programLangsLabel } from "./languages";

const SECTION: Record<string, string> = { math: "SAT Math", rw: "SAT Reading & Writing", reading: "IELTS Reading", writing: "IELTS Writing" };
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

  // Дневник: средняя и слабые предметы (без имён учителей и личных данных).
  const subj = (d.diary?.subjects ?? []).filter((s) => typeof s.grade === "number");
  if (subj.length) {
    const avg = subj.reduce((a, s) => a + (s.grade as number), 0) / subj.length;
    const weak = subj.filter((s) => (s.grade as number) < 4).map((s) => s.subject).slice(0, 4);
    out.push(`ДНЕВНИК: средняя оценка ${n1(avg)} по ${subj.length} предметам${weak.length ? `; ниже 4: ${weak.join(", ")}` : ""}.`);
  }

  // Учёба на сайте.
  const lessons = Object.values(d.lessons ?? {}).filter((l) => l.watched && (l.quizScore ?? 1) >= 0.6).length;
  const due = dueCards(d.cards ?? [], now).length;
  if (lessons || due) out.push(`УЧЁБА: уроков пройдено ${lessons}; карточек ошибок к повторению сегодня ${due}.`);

  return out.join("\n");
}
