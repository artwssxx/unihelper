"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import * as I from "@/components/icons";

// Графический калькулятор уровня Desmos (тот же, что в моке SAT) — плавающей панелью поверх урока.
// Грузится только по нажатию; строки и график сохраняются на время сессии (общие с моком).
const Calculator = dynamic(() => import("@/components/calc/Calculator"), { ssr: false, loading: () => null });

export default function LessonCalc() {
  const [open, setOpen] = useState(false);
  // На широком экране урок отодвигается влево, чтобы панель не закрывала конспект (.calc-shift в globals.css).
  useEffect(() => {
    document.body.classList.toggle("calc-open", open);
    return () => document.body.classList.remove("calc-open");
  }, [open]);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-pressed={open}
        className={`flex min-h-10 items-center gap-2 rounded-[12px] border px-3.5 py-2 text-sm font-bold ${open ? "border-primary bg-primary-soft text-primary-ink" : "border-line bg-surface text-ink hover:border-primary-mid"}`}
      >
        <I.Calc size={17} />
        Калькулятор
      </button>
      {open && <Calculator onClose={() => setOpen(false)} />}
    </>
  );
}
