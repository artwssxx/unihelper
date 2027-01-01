"use client";

import { useState } from "react";
import * as I from "@/components/icons";

/** Шаблон, который можно скопировать одной кнопкой (position paper, резолюция, речь). */
export default function CopyBlock({ title, text }: { title: string; text: string }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      setTimeout(() => setDone(false), 1800);
    } catch {
      /* буфер недоступен — текст всё равно можно выделить */
    }
  };
  return (
    <figure className="mt-5 border" style={{ borderColor: "var(--mun-line)", background: "var(--mun-surface)" }}>
      <figcaption className="flex items-center justify-between gap-3 border-b px-4 py-2.5" style={{ borderColor: "var(--mun-line)" }}>
        <span className="mun-code" style={{ color: "var(--mun-faint)" }}>{title}</span>
        <button type="button" onClick={copy} className="mun-btn mun-btn-sec min-h-9 px-3 text-sm">
          {done ? <I.Check size={16} /> : <I.Copy size={16} />} {done ? "Скопировано" : "Скопировать"}
        </button>
      </figcaption>
      <pre className="overflow-x-auto whitespace-pre-wrap p-4 text-[13.5px] leading-relaxed" style={{ fontFamily: "var(--mun-mono)" }} translate="no">
        {text}
      </pre>
    </figure>
  );
}
