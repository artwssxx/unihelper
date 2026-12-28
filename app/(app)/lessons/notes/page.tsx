"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import * as I from "@/components/icons";
import EmptyState from "@/components/ui/EmptyState";
import PageHeader from "@/components/ui/PageHeader";
import { TZ } from "@/components/ui/DateBadge";
import { update, useStore } from "@/lib/clientStore";
import { COURSES } from "@/lib/content/lessons";
import { filterNotes, noteEntries, noteExport, patchNote, type NoteEntry, type NoteFilter } from "@/lib/lessonNotes";
import { useContent } from "@/lib/useContent";

const FILTERS: { id: NoteFilter; label: string }[] = [
  { id: "all", label: "Все" },
  { id: "text", label: "С заметками" },
  { id: "marked", label: "Важное" },
  { id: "saved", label: "Сохранённые" },
];

const tr = (s: string) => (typeof window === "undefined" ? s : ((window as unknown as { __uhTr?: (x: string) => string }).__uhTr?.(s) ?? s));
const labels = () => ({ important: tr("Важное"), notes: tr("Заметки") });
const when = (iso: string) => new Date(iso).toLocaleDateString("ru-RU", { day: "numeric", month: "long", timeZone: TZ });

/** Все заметки к урокам: поиск, фильтры, копирование. */
export default function LessonNotesPage() {
  const store = useStore();
  const { lessons } = useContent();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<NoteFilter>("all");
  const [copied, setCopied] = useState<string | null>(null);

  const all = useMemo(
    () => noteEntries(store?.lessonNotes, lessons, (id) => COURSES.find((c) => c.id === id)?.title ?? ""),
    [store?.lessonNotes, lessons],
  );
  const list = filterNotes(all, q, filter);

  async function copy(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied((c) => (c === key ? null : c)), 1800);
    } catch {}
  }
  const unsave = (e: NoteEntry) => update((s) => ({ lessonNotes: patchNote(s.lessonNotes, e.lessonId, { saved: false }) }));

  return (
    <div className="mx-auto max-w-[820px] space-y-5">
      <PageHeader
        back={{ href: "/lessons", label: "Уроки" }}
        title="Мои заметки"
        lead="Заметки к урокам, отмеченные пункты конспектов и сохранённые уроки. Видны только тебе."
        actions={
          list.length > 0 ? (
            <button type="button" className="btn-secondary min-h-10 px-3.5 py-2 text-sm" onClick={() => copy("all", list.map((e) => noteExport(e, labels())).join("\n\n———\n\n"))}>
              <I.Copy size={16} />
              {copied === "all" ? "Скопировано" : "Скопировать всё"}
            </button>
          ) : undefined
        }
      />

      {store && all.length === 0 ? (
        <EmptyState
          icon={<I.Note size={20} />}
          title="Заметок пока нет"
          text="Открой любой урок: внизу конспекта — поле для заметок, звёздочка отмечает важный пункт, кнопка «Сохранить» добавляет урок сюда."
          action={<Link href="/lessons" className="btn-primary px-4 py-2.5 text-sm">К урокам</Link>}
        />
      ) : (
        <>
          <div className="space-y-3">
            <input
              id="notes-search"
              type="search"
              className="input text-[16px]"
              placeholder="Поиск по заметкам и урокам"
              aria-label="Поиск по заметкам"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <div className="tabs-row" role="radiogroup" aria-label="Показать">
              {FILTERS.map((f) => (
                <button key={f.id} role="radio" aria-checked={filter === f.id} className="chip whitespace-nowrap px-4 py-2 text-sm" data-on={filter === f.id} onClick={() => setFilter(f.id)}>
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {list.length === 0 && all.length > 0 && <p className="text-sm text-body">Ничего не нашлось. Попробуй другое слово или фильтр.</p>}

          <div className="space-y-3">
            {list.map((e) => (
              <article key={e.lessonId} className="card space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="block text-xs font-bold uppercase tracking-[0.08em] text-muted">{e.course}</span>
                    <Link href={`/lessons/${e.lessonId}`} className="mt-0.5 block text-[17px] font-extrabold hover:text-primary">{e.title}</Link>
                    <span className="mt-0.5 flex gap-1 text-xs text-muted"><span>Изменено</span><span>{when(e.updatedAt)}</span></span>
                  </div>
                  {e.saved && (
                    <button type="button" onClick={() => unsave(e)} className="pill gap-1 bg-primary-soft text-primary-ink" aria-label="Убрать из сохранённых">
                      <I.Bookmark size={13} filled />
                      Сохранён
                    </button>
                  )}
                </div>
                {e.marked.length > 0 && (
                  <ul className="space-y-1.5 rounded-2xl bg-orange-soft p-3">
                    {e.marked.map((m, i) => (
                      <li key={i} className="flex gap-2 text-sm leading-relaxed text-ink">
                        <I.Star size={15} filled className="mt-0.5 flex-none text-orange" />
                        {m}
                      </li>
                    ))}
                  </ul>
                )}
                {e.text && <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-ink" translate="no">{e.text}</p>}
                <div className="flex flex-wrap gap-2">
                  <Link href={`/lessons/${e.lessonId}#notes`} className="btn-secondary min-h-10 px-3.5 py-2 text-sm">
                    <I.Pen size={16} />
                    Открыть и дописать
                  </Link>
                  {(e.text || e.marked.length > 0) && (
                    <button type="button" className="btn-secondary min-h-10 px-3.5 py-2 text-sm" onClick={() => copy(e.lessonId, noteExport(e, labels()))}>
                      <I.Copy size={16} />
                      {copied === e.lessonId ? "Скопировано" : "Скопировать"}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
