/** Бейдж даты «06 ДЕК» — всегда по Ташкенту, чтобы дата не «съезжала» в другом часовом поясе браузера. */
export const TZ = "Asia/Tashkent";

const day = (d: Date) => d.toLocaleDateString("ru-RU", { day: "numeric", timeZone: TZ });
const mon = (d: Date) => d.toLocaleDateString("ru-RU", { month: "short", timeZone: TZ }).replace(".", "");

/**
 * date — начало (нет — «дата уточняется»), end — последний день многодневного ивента: «12–13 ДЕК», «30–2 НОЯ–ДЕК».
 */
export default function DateBadge({ date, end, tone = "primary", className = "" }: { date: Date | null; end?: Date | null; tone?: "primary" | "orange" | "plain"; className?: string }) {
  const cls = tone === "plain" ? "bg-surface-solid text-ink shadow-[var(--shadow)] ring-1 ring-line" : tone === "orange" ? "bg-orange-soft text-orange-ink-2" : "bg-primary-soft text-primary-ink";
  const ok = date && !Number.isNaN(date.getTime());
  const range = ok && end && !Number.isNaN(end.getTime()) && day(end) + mon(end) !== day(date) + mon(date) ? end : null;
  return (
    <div className={`flex h-14 min-w-[52px] flex-none flex-col items-center justify-center rounded-xl px-1.5 ${cls} ${className}`}>
      {!ok ? (
        <>
          <span className="text-lg font-extrabold leading-none">?</span>
          <span className="mt-1 text-[10px] font-bold uppercase leading-none">дата</span>
        </>
      ) : (
        <>
          <span className={`${range ? "text-[15px]" : "text-lg"} font-extrabold leading-none tabular-nums`}>{range ? `${day(date)}–${day(range)}` : day(date).padStart(2, "0")}</span>
          <span className="mt-1 text-[11px] font-bold uppercase leading-none">{range && mon(range) !== mon(date) ? `${mon(date)}–${mon(range)}` : mon(date)}</span>
        </>
      )}
    </div>
  );
}
