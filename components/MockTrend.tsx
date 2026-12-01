"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import * as I from "@/components/icons";
import EmptyState from "@/components/ui/EmptyState";
import type { MockHistoryItem } from "@/lib/clientStore";

/** Динамика SAT по мокам. Сумма секций, если есть обе; full = false — пока пройдена только одна секция. */
export function satTotals(history: MockHistoryItem[]) {
  const done = history
    .filter((h) => h.exam === "sat" && h.status === "completed" && h.scoreLow)
    .sort((a, b) => a.finishedAt.localeCompare(b.finishedAt));
  const points: { label: string; low: number; high: number; full: boolean }[] = [];
  let math: MockHistoryItem | null = null, rw: MockHistoryItem | null = null;
  for (const h of done) {
    if (h.section === "math") math = h;
    else rw = h;
    const full = Boolean(math && rw);
    const low = (math?.scoreLow ?? 0) + (rw?.scoreLow ?? 0);
    const high = (math?.scoreHigh ?? 0) + (rw?.scoreHigh ?? 0);
    points.push({ label: new Date(h.finishedAt).toLocaleDateString("ru-RU", { day: "numeric", month: "short" }).replace(".", ""), low, high, full });
  }
  return points;
}

// Неполный столбик (одна секция) — штриховкой: его высота не сравнима с суммой двух секций.
const STRIPES = { backgroundImage: "repeating-linear-gradient(135deg, var(--primary-mid) 0 4px, var(--pri-tint) 4px 8px)" };

export default function MockTrend({ history, compact = false, emptyAction }: { history: MockHistoryItem[]; compact?: boolean; emptyAction?: ReactNode }) {
  const pts = satTotals(history).slice(-6);
  if (!pts.length) {
    return (
      <EmptyState
        className="mt-4"
        icon={<I.Chart size={20} />}
        title="Пока нет SAT-моков"
        text="Пройди SAT-мок, чтобы увидеть примерный балл и динамику."
        action={emptyAction ?? <Link href="/mocks#mocks" className="btn-secondary px-4 py-2 text-sm">Пройти мок</Link>}
      />
    );
  }
  const last = pts[pts.length - 1];
  const max = Math.max(...pts.map((p) => p.high), 1);
  const partial = pts.some((p) => !p.full);
  return (
    <div>
      <div className={`${compact ? "text-[36px]" : "text-[40px]"} mt-3 font-extrabold tracking-tight tabular-nums`}>
        ≈ {last.low}–{last.high}
      </div>
      {!last.full && <p className="text-xs text-muted">Только одна секция — пройди обе, чтобы увидеть итог 400–1600.</p>}
      <div className="mt-4 flex h-[150px] items-end gap-2 sm:gap-3" role="img" aria-label={`Мок-баллы SAT: ${pts.map((p) => `${p.label} — ${p.low}–${p.high}${p.full ? "" : ", одна секция"}`).join("; ")}`}>
        {pts.map((p, i) => {
          const isLast = i === pts.length - 1;
          return (
            <div key={i} className="flex min-w-0 flex-1 flex-col items-center gap-1">
              <span className={`text-center text-[11px] leading-tight tabular-nums ${isLast ? "font-extrabold text-ink" : "font-semibold text-muted"}`} aria-hidden>
                {p.low}<br />–{p.high}
              </span>
              <div
                className={`w-full rounded-[10px] ${p.full ? (isLast ? "bg-primary" : "bg-primary-mid") : "border border-primary-mid"}`}
                style={{ height: `${Math.max(10, (p.high / max) * 84)}px`, ...(p.full ? {} : STRIPES) }}
              />
              <span className={`whitespace-nowrap text-xs ${isLast ? "font-bold text-ink" : "text-muted"}`} aria-hidden>{p.label}</span>
            </div>
          );
        })}
      </div>
      {partial && (
        <p className="mt-2 flex items-center gap-2 text-xs text-muted">
          <span className="inline-block h-3 w-3 flex-none rounded-[3px] border border-primary-mid" style={STRIPES} aria-hidden />
          Штриховка — одна секция, а не сумма Math и Reading & Writing.
        </p>
      )}
    </div>
  );
}
