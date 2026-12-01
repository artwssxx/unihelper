import type { ReactNode } from "react";
import { TONE_CLASS, toneFor } from "@/lib/format";

// Экраны балла — один стиль на всех: результат мока, Speaking, Writing, разбор заявки, повторение.
// Тёмная карточка inv-card контрастна в обеих темах; мелкий текст — без прозрачности.

export type ScoreTile = { label: ReactNode; value: ReactNode };

/**
 * Крупный балл: подпись сверху, значение («≈ 590–650», «≈ 6,5»), обязательная подпись «примерная оценка» там,
 * где это оценка, и до трёх плиток. children — дополнительная строка внизу (сравнение с прошлой попыткой и т. п.).
 */
export default function ScoreHero({ label, value, note, tiles = [], children, className = "" }: {
  label: ReactNode;
  value: ReactNode;
  note?: ReactNode;
  tiles?: ScoreTile[];
  children?: ReactNode;
  className?: string;
}) {
  return (
    <section className={`inv-card relative overflow-hidden rounded-[24px] p-6 sm:p-7 ${className}`}>
      <div className="text-xs font-extrabold uppercase tracking-[0.1em] text-navy-text">{label}</div>
      <div className="mt-2 text-[40px] font-extrabold leading-none tracking-tight tabular-nums sm:text-[48px]">{value}</div>
      {note && <p className="mt-2.5 text-sm font-semibold text-navy-text">{note}</p>}
      {tiles.length > 0 && (
        <dl className={`mt-5 grid gap-2.5 ${tiles.length >= 3 ? "grid-cols-3" : "grid-cols-2"}`}>
          {tiles.slice(0, 3).map((t, i) => (
            <div key={i} className="min-w-0 rounded-2xl bg-navy-2 px-3 py-2.5">
              <dt className="text-xs font-semibold leading-snug text-navy-text">{t.label}</dt>
              <dd className="mt-0.5 font-extrabold tabular-nums">{t.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {children}
    </section>
  );
}

/** Строка раздела или темы с полоской: подпись, значение («8 из 14», «6,5»), тон — по доле (toneFor). share = null — данных нет. */
export function ScoreBar({ label, value, share, note, className = "" }: {
  label: ReactNode;
  value: ReactNode;
  share: number | null;
  note?: ReactNode;
  className?: string;
}) {
  const tone = toneFor(share);
  const width = share == null ? 0 : Math.max(0, Math.min(1, share)) * 100;
  return (
    <div className={className}>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="min-w-0 font-semibold">{label}</span>
        <b className={`flex-none whitespace-nowrap tabular-nums ${share == null ? "font-semibold text-muted" : tone === "orange" ? TONE_CLASS.orange.text : ""}`}>{value}</b>
      </div>
      <div className="mt-1.5 h-[7px] rounded-full bg-line-2" aria-hidden>
        {width > 0 && <div className={`h-[7px] rounded-full ${TONE_CLASS[tone].bar}`} style={{ width: `${width}%` }} />}
      </div>
      {note && <p className="mt-1 text-xs text-muted">{note}</p>}
    </div>
  );
}
