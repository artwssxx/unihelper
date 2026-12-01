"use client";

// Общие мелочи разборов эссе: шкала 0–5, кольцо 0–100, цитата из текста ученика, пометка «текст изменился».
// Тона оценок — общий порог toneFor (как на всех экранах балла).

import { toneFor, type Tone } from "@/lib/format";

/** Тон для оценки 0–100. */
export const tone100 = (v: number | null | undefined): Tone => toneFor(v == null ? null : v / 100);

/** Пять делений: сколько из 5. */
export function Dots({ score, label }: { score: number; label: string }) {
  return (
    <span className="flex flex-none items-center gap-1" role="img" aria-label={`${label}: ${score} из 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <i key={i} className={`h-2 w-4 rounded-full ${i <= score ? { green: "bg-green", primary: "bg-primary", orange: "bg-orange" }[toneFor(score / 5)] : "bg-line-2"}`} />
      ))}
    </span>
  );
}

/** Кольцо с числом из 100 (не процент шанса — подпись говорит, что это). */
export function Ring({ value, caption, tone = "primary" }: { value: number | null; caption: string; tone?: "primary" | "green" | "orange" }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  const v = value ?? 0;
  const stroke = tone === "green" ? "var(--green)" : tone === "orange" ? "var(--acc)" : "var(--pri)";
  return (
    <div className="flex w-[92px] flex-none flex-col items-center gap-1">
      <div className="relative h-[92px] w-[92px]">
        <svg viewBox="0 0 80 80" className="h-full w-full -rotate-90" aria-hidden>
          <circle cx="40" cy="40" r={r} fill="none" stroke="var(--line-2)" strokeWidth="7" />
          <circle cx="40" cy="40" r={r} fill="none" stroke={stroke} strokeWidth="7" strokeLinecap="round" strokeDasharray={`${(c * v) / 100} ${c}`} />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <b className="text-[26px] leading-none tabular-nums">{value ?? "—"}</b>
          {value != null && <span className="mt-0.5 text-[10px] font-semibold text-muted">из 100</span>}
        </div>
      </div>
      {caption && <span className="text-center text-[11px] font-semibold leading-tight text-muted">{caption}</span>}
    </div>
  );
}

/** Цитата из эссе ученика: не переводится словарём. */
export function Quote({ children }: { children: string }) {
  return (
    <blockquote className="mt-1.5 rounded-lg border-l-[3px] border-primary-mid bg-line-3 px-3 py-1.5 text-[13px] italic leading-relaxed text-ink-2" translate="no">
      «{children}»
    </blockquote>
  );
}

export function StaleNote({ stale, what }: { stale: boolean; what: string }) {
  if (!stale) return null;
  return <p className="rounded-xl bg-orange-soft px-3 py-2 text-xs font-semibold text-orange-ink" role="status">Текст изменился после {what} — запусти заново, чтобы разбор совпадал с текстом.</p>;
}

export function SourceNote({ source, limited }: { source: "ai" | "rules"; limited?: boolean }) {
  if (source === "ai") return null;
  return (
    <p className="rounded-xl bg-line-3 px-3 py-2 text-xs text-muted" role="status">
      {limited ? "Лимит ИИ-разборов на сегодня исчерпан — показана проверка по правилам." : "ИИ сейчас недоступен — показана проверка по правилам, оценки примерные."}
    </p>
  );
}

export const fmtDate = (iso: string) => new Date(iso).toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
