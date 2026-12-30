"use client";

import Link from "next/link";
import * as I from "@/components/icons";
import { useStore } from "@/lib/clientStore";
import { clock, elapsedMs, fmtMinutes, isWaiting, liveMinutes, remainingMs, studyStats } from "@/lib/studyTimer";
import { useStudyTimer } from "@/lib/useStudyTimer";

/** Строка на главной: сколько сегодня учился по таймеру (и идущий таймер) — ссылка на /timer. */
export default function TodayStudy({ className = "" }: { className?: string }) {
  const store = useStore();
  const { state, now } = useStudyTimer();
  if (!store || !now) return null;
  const st = studyStats(store.studySessions ?? [], now, state ? { subject: state.subject, min: liveMinutes(state, now) } : null);
  const running = state && !isWaiting(state);
  const text = running
    ? `${state.phase === "break" ? "Перерыв" : "Таймер идёт"} · ${clock(state.mode === "pomodoro" ? remainingMs(state, now) : elapsedMs(state, now))}${state.runningSince == null ? " · пауза" : ""}`
    : st.today
      ? `Сегодня учёба: ${fmtMinutes(st.today)}${st.streak > 1 ? ` · серия ${st.streak} дн.` : ""}`
      : "Засеки, сколько учишься сегодня";
  return (
    <Link href="/timer" className={`inline-flex min-h-10 items-center gap-2 rounded-full border border-line bg-surface px-3.5 text-sm font-bold ${className}`}>
      <I.Clock size={18} className={running ? "text-primary" : "text-muted"} />
      <span className="tabular-nums">{text}</span>
      <I.ChevronRight size={16} className="text-muted" />
    </Link>
  );
}
