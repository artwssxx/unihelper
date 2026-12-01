"use client";

// Экранная клавиатура (на телефоне без неё не набрать ^, √, |x|, ≤). Кнопки не забирают фокус у строки.

import type { ReactNode } from "react";
import * as I from "@/components/icons";

export type KeyAction = { insert: string; caret?: number } | { cmd: "left" | "right" | "back" | "enter" };

const KEYS: { label: string; a: KeyAction; wide?: boolean; tone?: "num" | "op" | "fn"; name?: string; icon?: ReactNode; text?: string }[][] = [
  [
    { label: "x", a: { insert: "x" } }, { label: "y", a: { insert: "y" } }, { label: "a²", a: { insert: "^2" } }, { label: "aᵇ", a: { insert: "^" } },
    { label: "√", a: { insert: "sqrt()", caret: -1 } }, { label: "π", a: { insert: "π" } }, { label: "(", a: { insert: "(" } }, { label: ")", a: { insert: ")" } },
  ],
  [
    { label: "7", a: { insert: "7" }, tone: "num" }, { label: "8", a: { insert: "8" }, tone: "num" }, { label: "9", a: { insert: "9" }, tone: "num" }, { label: "÷", a: { insert: "/" }, tone: "op" },
    { label: "|a|", a: { insert: "||", caret: -1 } }, { label: "sin", a: { insert: "sin()", caret: -1 }, tone: "fn" }, { label: "cos", a: { insert: "cos()", caret: -1 }, tone: "fn" }, { label: "tan", a: { insert: "tan()", caret: -1 }, tone: "fn" },
  ],
  [
    { label: "4", a: { insert: "4" }, tone: "num" }, { label: "5", a: { insert: "5" }, tone: "num" }, { label: "6", a: { insert: "6" }, tone: "num" }, { label: "×", a: { insert: "*" }, tone: "op" },
    { label: "<", a: { insert: "<" } }, { label: ">", a: { insert: ">" } }, { label: "≤", a: { insert: "<=" } }, { label: "≥", a: { insert: ">=" } },
  ],
  [
    { label: "1", a: { insert: "1" }, tone: "num" }, { label: "2", a: { insert: "2" }, tone: "num" }, { label: "3", a: { insert: "3" }, tone: "num" }, { label: "−", a: { insert: "-" }, tone: "op" },
    { label: "ln", a: { insert: "ln()", caret: -1 }, tone: "fn" }, { label: "log", a: { insert: "log()", caret: -1 }, tone: "fn" }, { label: "e", a: { insert: "e" } }, { label: "=", a: { insert: "=" } },
  ],
  [
    { label: "0", a: { insert: "0" }, tone: "num" }, { label: ".", a: { insert: "." }, tone: "num" }, { label: ",", a: { insert: ", " } }, { label: "+", a: { insert: "+" }, tone: "op" },
    { label: "left", a: { cmd: "left" }, name: "Курсор влево", icon: <I.ChevronLeft size={18} /> }, { label: "right", a: { cmd: "right" }, name: "Курсор вправо", icon: <I.ChevronRight size={18} /> },
    { label: "back", a: { cmd: "back" }, name: "Стереть", icon: <I.Backspace size={20} /> }, { label: "enter", a: { cmd: "enter" }, name: "Новая строка", text: "Ввод" },
  ],
];

export default function Keypad({ onKey }: { onKey: (a: KeyAction) => void }) {
  return (
    <div className="grid grid-cols-8 gap-1 border-t border-line bg-line-3 p-2" role="group" aria-label="Клавиатура калькулятора">
      {KEYS.flat().map((k) => (
        <button
          key={k.label}
          className={`flex h-10 items-center justify-center rounded-lg border border-line text-[15px] font-bold active:scale-95 ${k.tone === "op" ? "bg-line-2" : k.tone === "fn" || k.text ? "bg-surface-solid text-[13px]" : "bg-surface-solid"}`}
          translate={k.text ? undefined : "no"}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onKey(k.a)}
          aria-label={k.name ?? k.label}
        >
          {k.icon ?? k.text ?? k.label}
        </button>
      ))}
    </div>
  );
}
