// Заметки к урокам: свой текст ученика, отмеченные («важно») пункты конспекта и сохранённые уроки.
// Хранятся в store.lessonNotes (синхронизируются с аккаунтом), видны только самому ученику.
// Родителю и Юни заметки не передаются.

export interface LessonNote {
  text: string;
  /** Номера отмеченных пунктов конспекта (с нуля). */
  marks?: number[];
  /** Урок в «Сохранённых». */
  saved?: boolean;
  updatedAt: string;
}

export type LessonNotes = Record<string, LessonNote>;

export const NOTE_MAX = 5000;

/** Изменить заметку урока. Пустые поля не храним; очищенная заметка остаётся с датой, чтобы при слиянии устройств не вернулась старая. */
export function patchNote(
  map: LessonNotes | undefined,
  lessonId: string,
  patch: Partial<Omit<LessonNote, "updatedAt">>,
  now = new Date().toISOString(),
): LessonNotes {
  const cur: LessonNote = map?.[lessonId] ?? { text: "", updatedAt: now };
  const next: LessonNote = { ...cur, ...patch, updatedAt: now };
  next.text = (next.text ?? "").slice(0, NOTE_MAX);
  const marks = [...new Set(next.marks ?? [])].filter((n) => Number.isInteger(n) && n >= 0).sort((a, b) => a - b);
  if (marks.length) next.marks = marks;
  else delete next.marks;
  if (!next.saved) delete next.saved;
  return { ...(map ?? {}), [lessonId]: next };
}

/** Отметить пункт конспекта или снять отметку. */
export function toggleMark(note: LessonNote | undefined, i: number): number[] {
  const m = note?.marks ?? [];
  return m.includes(i) ? m.filter((x) => x !== i) : [...m, i];
}

export const hasContent = (n?: LessonNote | null): n is LessonNote => Boolean(n && (n.text.trim() || n.marks?.length || n.saved));

/** Слияние устройств: по каждому уроку — более свежая запись целиком. */
export function mergeNotes(a: LessonNotes = {}, b: LessonNotes = {}): LessonNotes {
  const out: LessonNotes = { ...a };
  for (const [k, v] of Object.entries(b)) if (!out[k] || v.updatedAt > out[k].updatedAt) out[k] = v;
  return out;
}

type LessonLike = { id: string; title: string; courseId: string; summary: string[] };

export interface NoteEntry {
  lessonId: string;
  title: string;
  course: string;
  text: string;
  marked: string[];
  saved: boolean;
  updatedAt: string;
}

/** Заметки для страницы «Мои заметки»: только с содержимым и только существующие уроки, свежие сверху. */
export function noteEntries(map: LessonNotes | undefined, lessons: LessonLike[], courseTitle: (courseId: string) => string): NoteEntry[] {
  const byId = new Map(lessons.map((l) => [l.id, l]));
  return Object.entries(map ?? {})
    .filter(([id, n]) => byId.has(id) && hasContent(n))
    .map(([id, n]) => {
      const l = byId.get(id)!;
      return {
        lessonId: id,
        title: l.title,
        course: courseTitle(l.courseId),
        text: n.text.trim(),
        marked: (n.marks ?? []).map((i) => l.summary[i]).filter(Boolean),
        saved: Boolean(n.saved),
        updatedAt: n.updatedAt,
      };
    })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export type NoteFilter = "all" | "saved" | "text" | "marked";

export function filterNotes(list: NoteEntry[], q: string, filter: NoteFilter = "all"): NoteEntry[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return list.filter((e) => {
    if (filter === "saved" && !e.saved) return false;
    if (filter === "text" && !e.text) return false;
    if (filter === "marked" && !e.marked.length) return false;
    if (!words.length) return true;
    const hay = [e.title, e.course, e.text, ...e.marked].join("\n").toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

/** Текст для копирования. labels — подписи на языке сайта. */
export function noteExport(e: Pick<NoteEntry, "title" | "course" | "text" | "marked">, labels = { important: "Важное", notes: "Заметки" }): string {
  const parts = [`${e.title} — ${e.course}`];
  if (e.marked.length) parts.push(`${labels.important}:\n${e.marked.map((m) => `• ${m}`).join("\n")}`);
  if (e.text) parts.push(`${labels.notes}:\n${e.text}`);
  return parts.join("\n\n");
}
