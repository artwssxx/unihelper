import { Source_Serif_4 } from "next/font/google";

// Шрифт журнала (блог): заголовки и текст статей. Instrument Serif (фирменный) без кириллицы, поэтому для русского
// текста — Source Serif 4. Только прямое начертание с переменной насыщенностью (латиница + кириллица ≈ 90 КБ):
// оптические размеры и курсив весят ещё ~350 КБ, курсив в журнале — фирменный Instrument Serif у слова UniHelper.
// Подключается только на страницах блога (класс .variable на корне журнала), остальной сайт его не грузит.
export const magSerif = Source_Serif_4({
  variable: "--font-mag",
  subsets: ["latin", "cyrillic"],
  display: "swap",
});
