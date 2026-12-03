// «Что изменилось с прошлого входа» на главной: чистый расчёт по данным, которые уже есть в аккаунте
// (история силы профиля, моки, отметки дневника, сдвиги подбора). Ничего не выдумываем — только факты с датами.

import type { DiarySubject } from "./diary";
import type { MatchChange } from "./matchDiff";

export type Change =
  | { kind: "strength"; from: number; to: number }
  | { kind: "mocks"; count: number }
  | { kind: "marks"; count: number; subjects: string[] }
  | { kind: "match"; up: MatchChange[]; down: MatchChange[] };

export interface ChangeInput {
  /** Когда ученик в прошлый раз видел главную (ISO); нет — первый визит, показывать нечего. */
  since: string | null;
  strengthHistory?: { score: number; at: string }[];
  currentScore?: number | null;
  mocks?: { finishedAt: string; status: string }[];
  /** Попытки IELTS Speaking (store.speaking): считаются вместе с моками. */
  speaking?: { finishedAt: string }[];
  diarySubjects?: Pick<DiarySubject, "subject" | "parts">[];
  match?: { up: MatchChange[]; down: MatchChange[] } | null;
}

export function whatChanged(x: ChangeInput): Change[] {
  if (!x.since) return [];
  const since = Date.parse(x.since);
  if (!Number.isFinite(since)) return [];
  const out: Change[] = [];

  // Сила профиля: значение на момент прошлого визита (последняя запись не позже него) → сейчас.
  const hist = [...(x.strengthHistory ?? [])].sort((a, b) => a.at.localeCompare(b.at));
  const before = [...hist].reverse().find((h) => Date.parse(h.at) <= since);
  const now = x.currentScore ?? hist.at(-1)?.score ?? null;
  if (before && now != null && Math.round(now) !== Math.round(before.score)) out.push({ kind: "strength", from: Math.round(before.score), to: Math.round(now) });

  const mocks = (x.mocks ?? []).filter((m) => m.status === "completed" && Date.parse(m.finishedAt) > since).length
    + (Array.isArray(x.speaking) ? x.speaking : []).filter((s) => Date.parse(s.finishedAt) > since).length;
  if (mocks) out.push({ kind: "mocks", count: mocks });

  // Новые отметки в дневнике: по дате отметки (а не по дате загрузки).
  const subjects = new Set<string>();
  let marks = 0;
  for (const s of x.diarySubjects ?? []) {
    for (const p of s.parts) {
      for (const m of p.marks) {
        if (Date.parse(m.date) > since) {
          marks++;
          subjects.add(s.subject);
        }
      }
    }
  }
  if (marks) out.push({ kind: "marks", count: marks, subjects: [...subjects].slice(0, 3) });

  if (x.match && (x.match.up.length || x.match.down.length)) out.push({ kind: "match", up: x.match.up, down: x.match.down });
  return out;
}
