"use client";

import { useMemo, useState } from "react";
import { wordCount, wordDiff, type EssayDoc } from "@/lib/essayKit";
import { fmtDate } from "./parts";

/** История версий: сравнение любой версии с текущим текстом и откат. */
export default function VersionsPanel({ doc, onRestore, onSave }: { doc: EssayDoc; onRestore: (text: string) => void; onSave: () => void }) {
  const list = [...doc.versions].reverse();
  const [sel, setSel] = useState<number | null>(list[0]?.v ?? null);
  const v = doc.versions.find((x) => x.v === sel);
  const diff = useMemo(() => (v ? wordDiff(v.text, doc.text) : null), [v, doc.text]);
  const changed = diff?.some((p) => p.op !== "same");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-body">Версия сохраняется при каждой проверке и по кнопке. Хранятся последние 15.</p>
        <button className="btn-secondary px-4 py-2 text-sm" onClick={onSave}>Сохранить версию</button>
      </div>
      {!list.length ? <p className="text-sm text-muted">Версий пока нет — первая сохранится при проверке или по кнопке «Сохранить версию».</p> : (
        <ul className="divide-y divide-line-3 rounded-2xl border border-line">
          {list.map((x) => (
            <li key={x.v}>
              <button type="button" className={`flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm ${sel === x.v ? "bg-primary-soft" : ""}`} onClick={() => setSel(x.v)} aria-pressed={sel === x.v}>
                <span><b>{`Версия ${x.v}`}</b> <span className="text-muted">{`· ${fmtDate(x.at)} · ${wordCount(x.text)} слов`}</span></span>
                {x.score != null && <span className="pill bg-line-3 text-ink-2">{`${x.score} из 100`}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {v && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <b className="text-sm">{`Версия ${v.v} и текущий текст`}</b>
            <button className="btn-secondary px-3 py-1.5 text-sm" disabled={!changed} onClick={() => onRestore(v.text)}>Вернуть эту версию</button>
          </div>
          <div className="flex flex-wrap gap-3 text-xs"><span className="rounded bg-green-soft px-1.5 text-green">добавлено</span><span className="rounded bg-red-soft px-1.5 text-red line-through">удалено</span></div>
          <div className="max-h-[420px] overflow-y-auto whitespace-pre-wrap rounded-2xl border border-line p-3 text-[14px] leading-relaxed" translate="no">
            {!diff ? <span className="text-muted">Текст слишком длинный для сравнения.</span> : !changed ? <span className="text-muted">Без изменений.</span> : diff.map((p, i) =>
              p.op === "same" ? <span key={i}>{p.text}</span> : p.op === "add" ? <ins key={i} className="rounded bg-green-soft text-green no-underline">{p.text}</ins> : <del key={i} className="rounded bg-red-soft text-red">{p.text}</del>,
            )}
          </div>
        </div>
      )}
    </div>
  );
}
