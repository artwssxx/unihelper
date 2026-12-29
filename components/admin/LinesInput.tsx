"use client";

import { useState } from "react";

/** Строки списка без пробелов по краям и без пустых. */
export const toLines = (s: string): string[] => s.split("\n").map((x) => x.trim()).filter(Boolean);

/** Список «по строке» в textarea. Пока пишешь — текст как есть (пробел в конце строки, Enter в конце списка),
 *  наружу уходят уже чистые строки. Раньше строки обрезались на каждое нажатие — пробел и новая строка пропадали. */
export default function LinesInput({ value, onChange, className, placeholder, id }: {
  value: string[];
  onChange: (v: string[]) => void;
  className?: string;
  placeholder?: string;
  id?: string;
}) {
  const [draft, setDraft] = useState(() => value.join("\n"));
  // Значение сменили снаружи (открыли другой элемент, сбросили форму) — показываем его. Свои незаконченные
  // правки (пробел в конце, пустая строка) с тем же смыслом не трогаем.
  if (toLines(draft).join("\n") !== toLines(value.join("\n")).join("\n")) setDraft(value.join("\n"));
  return (
    <textarea
      id={id}
      className={className}
      placeholder={placeholder}
      value={draft}
      onChange={(e) => {
        setDraft(e.target.value);
        onChange(toLines(e.target.value));
      }}
    />
  );
}
