"use client";

import { Fragment, useState, type ReactNode } from "react";
import { eventBlocks } from "@/lib/eventText";

// Описание ивента: абзацы, списки и ссылки из простого текста (из бота или админки), без HTML.
// Длинное — свёрнуто до нескольких строк с плавным затуханием и кнопкой «Читать полностью».

const COLLAPSE_CHARS = 320;
const COLLAPSE_LINES = 6;

function linkify(s: string): ReactNode[] {
  return s.split(/(https?:\/\/[^\s<>()«»"]+[^\s<>()«»".,!?;:'])/g).map((part, i) =>
    i % 2 ? (
      <a key={i} href={part} target="_blank" rel="noopener noreferrer nofollow ugc" className="break-all font-semibold text-primary underline underline-offset-2">
        {part.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}
      </a>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  );
}

export default function EventText({ text, defaultOpen = false }: { text: string; defaultOpen?: boolean }) {
  const long = text.length > COLLAPSE_CHARS || text.split("\n").length > COLLAPSE_LINES;
  const [open, setOpen] = useState(defaultOpen);
  const expanded = open || defaultOpen || !long;
  const blocks = eventBlocks(text);
  if (!blocks.length) return null;
  return (
    <div className="mt-3">
      <div
        className={`space-y-2.5 text-sm leading-relaxed text-body ${expanded ? "" : "max-h-[8.75rem] overflow-hidden [mask-image:linear-gradient(to_bottom,#000_55%,transparent)]"}`}
        translate="no"
      >
        {blocks.map((b, i) =>
          b.kind === "list" ? (
            <ul key={i} className="space-y-1 pl-1">
              {b.items.map((it, j) => (
                <li key={j} className="flex gap-2">
                  <span aria-hidden className="mt-[0.6em] h-1.5 w-1.5 flex-none rounded-full bg-primary" />
                  <span className="min-w-0">{linkify(it)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p key={i} className="whitespace-pre-line break-words">{linkify(b.text)}</p>
          ),
        )}
      </div>
      {long && !defaultOpen && (
        <button type="button" className="mt-1 min-h-9 text-sm font-bold text-primary" aria-expanded={expanded} onClick={() => setOpen(!open)}>
          {open ? "Свернуть" : "Читать полностью"}
        </button>
      )}
    </div>
  );
}
