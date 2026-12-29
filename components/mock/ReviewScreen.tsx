"use client";

import * as I from "@/components/icons";
import type { QState } from "@/lib/mocks/runnerUi";

// Страница «Проверь ответы» перед сдачей модуля (как экран проверки на компьютерном SAT): все вопросы,
// пропущенные и с флажком видны сразу, по нажатию — к вопросу. Таймер в шапке продолжает идти.
export default function ReviewScreen(props: {
  title: string;
  list: QState[];
  cur: number;
  unanswered: number;
  flagged: number;
  firstOpen: number | null;
  /** Предупреждение о необратимости: «к модулю вернуться нельзя» и т. п. */
  note: string;
  finishLabel: string;
  busy: boolean;
  onGo: (i: number) => void;
  onBack: () => void;
  onFinish: () => void;
  /** Номера групп для IELTS Reading: «Часть 1» — с какого вопроса начинается. */
  groups?: { label: string; from: number }[];
}) {
  const answered = props.list.length - props.unanswered;
  const groupAt = new Map((props.groups ?? []).map((g) => [g.from, g.label]));
  return (
    <main className="mx-auto max-w-[980px] px-4 pb-16 pt-8 sm:px-6">
      <div className="rounded-[28px] border border-line bg-surface p-6 sm:p-9">
        <div className="eyebrow">Проверка перед сдачей</div>
        <h1 className="mt-2 text-[28px] font-extrabold tracking-tight sm:text-[32px]">{props.title}</h1>

        <div className="mt-5 flex flex-wrap gap-2.5">
          <Stat tone="primary" value={answered} label="отвечено" />
          <Stat tone={props.unanswered ? "orange" : "muted"} value={props.unanswered} label="без ответа" />
          <Stat tone={props.flagged ? "orange" : "muted"} value={props.flagged} label="с флажком" icon={<I.Flag size={14} />} />
        </div>

        <div className="mt-7 flex flex-wrap gap-2" role="list" aria-label="Вопросы">
          {props.list.map((q) => (
            <span key={q.id} role="listitem" className="contents">
              {groupAt.has(q.index) && <span className="mt-2 w-full text-[13px] font-extrabold uppercase tracking-[0.08em] text-muted first:mt-0">{groupAt.get(q.index)}</span>}
              <button
                onClick={() => props.onGo(q.index)}
                aria-label={`Вопрос ${q.index + 1}${q.answered ? ", отвечено" : ", без ответа"}${q.flagged ? ", с флажком" : ""}`}
                className={`relative flex h-12 w-12 items-center justify-center rounded-xl border-[1.5px] text-[15px] font-extrabold transition-colors ${
                  q.answered ? "border-primary-soft-2 bg-primary-soft text-primary-ink hover:border-primary" : "border-dashed border-orange bg-surface text-ink hover:bg-orange-soft"
                } ${q.index === props.cur ? "ring-2 ring-primary ring-offset-2 ring-offset-[var(--surface)]" : ""}`}
              >
                {q.index + 1}
                {q.flagged && <FlagDot />}
              </button>
            </span>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-muted">
          <span className="flex items-center gap-2"><span className="h-3.5 w-3.5 rounded border-[1.5px] border-primary-soft-2 bg-primary-soft" />Отвечено</span>
          <span className="flex items-center gap-2"><span className="h-3.5 w-3.5 rounded border-[1.5px] border-dashed border-orange" />Без ответа</span>
          <span className="flex items-center gap-2"><span className="relative mr-1 h-3.5 w-3.5 rounded border-[1.5px] border-line"><FlagDot small /></span>С флажком</span>
        </div>

        <p className="mt-7 flex items-start gap-2.5 rounded-2xl bg-line-3 px-4 py-3 text-sm leading-relaxed text-body">
          <I.Warn size={18} className="mt-0.5 flex-none text-orange-ink" />
          {props.unanswered > 0 ? `Без ответа — ${props.unanswered}. За неверный ответ баллы не снимаются: лучше выбрать наугад, чем оставить пустым. ` : ""}
          {props.note}
        </p>

        <div className="mt-7 flex flex-wrap items-center gap-2.5">
          <button className="btn-secondary" onClick={props.onBack} disabled={props.busy}>
            <I.ChevronLeft size={18} /> Вернуться к вопросам
          </button>
          {props.firstOpen != null && (
            <button className="btn-secondary" onClick={() => props.onGo(props.firstOpen!)} disabled={props.busy}>
              {props.unanswered > 0 ? "К первому пропущенному" : "К вопросу с флажком"}
            </button>
          )}
          <button className="btn-primary sm:ml-auto" onClick={props.onFinish} disabled={props.busy}>
            {props.busy ? "Отправляем…" : props.finishLabel}
          </button>
        </div>
      </div>
    </main>
  );
}

function Stat({ value, label, tone, icon }: { value: number; label: string; tone: "primary" | "orange" | "muted"; icon?: React.ReactNode }) {
  const cls = tone === "primary" ? "bg-primary-soft text-primary-ink" : tone === "orange" ? "bg-orange-soft text-orange-ink-2" : "bg-line-3 text-muted";
  return (
    <span className={`inline-flex items-baseline gap-1.5 rounded-xl px-3.5 py-2 ${cls}`}>
      {icon && <span className="self-center">{icon}</span>}
      <b className="text-[20px] font-extrabold tabular-nums">{value}</b>
      <span className="text-sm font-semibold">{label}</span>
    </span>
  );
}

/** Флажок в углу клетки вопроса — заметнее полоски снизу. */
export function FlagDot({ small }: { small?: boolean }) {
  return (
    <span className={`absolute flex items-center justify-center rounded-full bg-orange text-white shadow ${small ? "-right-1.5 -top-1.5 h-2.5 w-2.5" : "-right-1.5 -top-1.5 h-[18px] w-[18px]"}`} aria-hidden="true">
      {!small && <I.Flag size={10} />}
    </span>
  );
}
