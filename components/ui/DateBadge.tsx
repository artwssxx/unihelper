/** Бейдж даты «06 ДЕК» — всегда по Ташкенту, чтобы дата не «съезжала» в другом часовом поясе браузера. */
export const TZ = "Asia/Tashkent";

export default function DateBadge({ date, tone = "primary", className = "" }: { date: Date; tone?: "primary" | "orange" | "plain"; className?: string }) {
  const cls = tone === "plain" ? "bg-surface-solid text-ink shadow-[var(--shadow)] ring-1 ring-line" : tone === "orange" ? "bg-orange-soft text-orange-ink-2" : "bg-primary-soft text-primary-ink";
  return (
    <div className={`flex h-14 w-[52px] flex-none flex-col items-center justify-center rounded-xl ${cls} ${className}`}>
      <span className="text-lg font-extrabold leading-none">{date.toLocaleDateString("ru-RU", { day: "numeric", timeZone: TZ }).padStart(2, "0")}</span>
      <span className="mt-1 text-[11px] font-bold uppercase leading-none">{date.toLocaleDateString("ru-RU", { month: "short", timeZone: TZ }).replace(".", "")}</span>
    </div>
  );
}
