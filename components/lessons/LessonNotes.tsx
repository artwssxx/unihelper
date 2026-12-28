"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import * as I from "@/components/icons";
import { update, useStore } from "@/lib/clientStore";
import { NOTE_MAX, noteExport, patchNote } from "@/lib/lessonNotes";

// Заметки к уроку: сохраняются сами (через полсекунды после ввода и при уходе со страницы),
// синхронизируются с аккаунтом. Отмеченные звёздочкой пункты конспекта попадают в копию и на страницу «Мои заметки».

/** Перевод строки на язык сайта (ставит components/I18n.tsx), для текста вне страницы — копии и вопроса Юни. */
const tr = (s: string) => (typeof window === "undefined" ? s : ((window as unknown as { __uhTr?: (x: string) => string }).__uhTr?.(s) ?? s));

export default function LessonNotes({ lessonId, title, course, summary }: { lessonId: string; title: string; course: string; summary: string[] }) {
  const store = useStore();
  const note = store?.lessonNotes?.[lessonId];
  const [text, setText] = useState(note?.text ?? "");
  const [status, setStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [copied, setCopied] = useState(false);
  const dirty = useRef(false);
  const latest = useRef(text);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Пока ученик не печатает, показываем то, что в аккаунте (могло прийти с другого устройства).
  useEffect(() => {
    if (!dirty.current) {
      setText(note?.text ?? "");
      latest.current = note?.text ?? "";
    }
  }, [note?.text, lessonId]);

  const save = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (!dirty.current) return;
    const value = latest.current;
    update((s) => (s.lessonNotes?.[lessonId]?.text === value ? {} : { lessonNotes: patchNote(s.lessonNotes, lessonId, { text: value }) }));
    dirty.current = false;
    setStatus("saved");
  };

  // Сохранить при уходе со страницы урока.
  useEffect(() => () => save(), [lessonId]); // eslint-disable-line react-hooks/exhaustive-deps

  function onChange(v: string) {
    const value = v.slice(0, NOTE_MAX);
    setText(value);
    latest.current = value;
    dirty.current = true;
    setStatus("saving");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(save, 600);
  }

  const marked = (note?.marks ?? []).map((i) => summary[i]).filter(Boolean);

  async function copy() {
    try {
      await navigator.clipboard.writeText(noteExport({ title, course, text: text.trim(), marked }, { important: tr("Важное"), notes: tr("Заметки") }));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  }

  const ask = text.trim()
    ? `${tr("Помоги разобраться с уроком")} «${title}». ${tr("Мои заметки и вопросы:")} ${text.trim().slice(0, 400)}`
    : `${tr("Объясни простыми словами тему урока")} «${title}» ${tr("и дай 2 задачи для практики.")}`;

  return (
    <section className="card space-y-3" id="notes" aria-labelledby="notes-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="notes-title" className="m-0 flex items-center gap-2 text-xl font-extrabold">
          <I.Note size={20} className="text-primary" />
          Мои заметки
        </h2>
        <span className="text-xs font-semibold text-muted" aria-live="polite">
          {status === "saving" ? "Сохраняю…" : status === "saved" ? "Сохранено" : ""}
        </span>
      </div>
      <p className="text-sm text-body">Видны только тебе и сохраняются в аккаунте. Важные пункты конспекта отмечай звёздочкой — они попадут в заметки.</p>
      {marked.length > 0 && (
        <ul className="space-y-1.5 rounded-2xl bg-orange-soft p-3">
          {marked.map((m, i) => (
            <li key={i} className="flex gap-2 text-sm leading-relaxed text-ink">
              <I.Star size={15} filled className="mt-0.5 flex-none text-orange" />
              {m}
            </li>
          ))}
        </ul>
      )}
      <textarea
        id={`lesson-note-${lessonId}`}
        className="input min-h-32 text-[16px] leading-relaxed"
        value={text}
        maxLength={NOTE_MAX}
        onChange={(e) => onChange(e.target.value)}
        onBlur={save}
        placeholder="Что понял, что осталось непонятным, свои примеры и формулы…"
        aria-label="Заметки к уроку"
        translate="no"
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-muted">{`${text.length} / ${NOTE_MAX}`}</span>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-secondary min-h-10 px-3.5 py-2 text-sm" onClick={copy} disabled={!text.trim() && !marked.length}>
            <I.Copy size={16} />
            {copied ? "Скопировано" : "Скопировать"}
          </button>
          <Link href={`/assistant?q=${encodeURIComponent(ask)}`} className="btn-secondary min-h-10 px-3.5 py-2 text-sm">
            <I.Spark size={16} />
            Спросить Юни
          </Link>
          <Link href="/lessons/notes" className="btn-secondary min-h-10 px-3.5 py-2 text-sm">
            <I.Note size={16} />
            Все заметки
          </Link>
        </div>
      </div>
    </section>
  );
}
