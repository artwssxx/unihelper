"use client";

import * as I from "@/components/icons";
import { fmtTime } from "@/lib/mocks/client";
import { timerTone } from "@/lib/mocks/runnerUi";

// Шапка экзамена: что проходим, таймер (можно скрыть — на последних 5 минутах он виден всегда), прогресс и сдача.
export default function ExamBar(props: {
  title: string;
  module?: { n: number; of: number };
  hard: boolean;
  remaining: number;
  hideTimer: boolean;
  onToggleTimer: () => void;
  paused?: boolean;
  onPause?: () => void;
  progress?: { done: number; total: number; label: string };
  submitLabel: string;
  submitting: boolean;
  submittingLabel: string;
  onSubmit: () => void;
}) {
  const tone = timerTone(props.remaining);
  const hidden = props.hideTimer && tone === "calm";
  return (
    <header className="sticky top-0 z-40 bg-inv text-white shadow-[0_8px_24px_-16px_rgba(0,0,0,.6)]">
      {/* Телефон: две строки (название и сдача / таймер); с md — одна строка из трёх колонок. */}
      <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5 sm:px-6 md:grid md:grid-cols-[1fr_auto_1fr]">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
          <span className="truncate font-extrabold">{props.title}</span>
          {props.module && <span className="whitespace-nowrap text-sm text-navy-text">{`Модуль ${props.module.n} из ${props.module.of}`}</span>}
          <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1 text-[12px] font-extrabold ${props.hard ? "bg-orange-strong" : "bg-navy-2"}`}>
            {props.hard && <I.Lock size={13} />}
            {props.hard ? "Хард-режим" : "Лёгкий режим"}
          </span>
        </div>

        <div className="order-last flex w-full items-center justify-center gap-2 md:order-none md:w-auto" aria-live="off">
          <div
            className={`flex min-h-10 items-center gap-2 rounded-xl px-3 tabular-nums transition-colors ${
              tone === "critical" ? "animate-pulse bg-red text-white" : tone === "warn" ? "bg-orange-strong/90 text-white" : ""
            }`}
          >
            <I.Timer size={19} className={tone === "calm" ? "text-peach" : ""} />
            {hidden ? <span className="text-sm font-bold text-navy-text">Время скрыто</span> : <span className="text-[22px] font-extrabold">{fmtTime(props.remaining)}</span>}
          </div>
          {tone === "calm" && (
            <button onClick={props.onToggleTimer} className="min-h-9 rounded-lg border border-navy-line px-2.5 text-[12px] font-bold text-navy-text hover:text-white" aria-pressed={props.hideTimer}>
              {props.hideTimer ? "Показать" : "Скрыть"}
            </button>
          )}
          {props.onPause && (
            <button onClick={props.onPause} className="min-h-9 rounded-lg border border-navy-line px-2.5 text-[12px] font-bold">
              {props.paused ? "Продолжить" : "Пауза"}
            </button>
          )}
        </div>

        <div className="flex flex-none items-center justify-end gap-3">
          {props.progress && (
            <div className="hidden min-w-[120px] md:block" aria-label={`${props.progress.label}: ${props.progress.done} из ${props.progress.total}`}>
              <div className="flex justify-between text-[12px] font-bold text-navy-text">
                <span>{props.progress.label}</span>
                <span className="tabular-nums text-white">{`${props.progress.done}/${props.progress.total}`}</span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/15">
                <div className="h-full rounded-full bg-peach transition-[width] duration-300" style={{ width: `${props.progress.total ? (props.progress.done / props.progress.total) * 100 : 0}%` }} />
              </div>
            </div>
          )}
          <button
            onClick={props.onSubmit}
            disabled={props.submitting}
            className="btn-primary min-h-10 whitespace-nowrap px-3.5 py-0 text-sm"
          >
            {props.submitting ? props.submittingLabel : props.submitLabel}
          </button>
        </div>
      </div>
      {props.hard && (
        <div className="border-t border-white/10 bg-navy-2/60">
          <p className="mx-auto flex max-w-[1400px] items-center gap-2 px-4 py-1.5 text-[12.5px] font-semibold text-navy-text sm:px-6">
            <I.Shield size={14} className="flex-none text-peach" />
            Полный экран. Выход из него, другая вкладка или сворачивание окна завершат попытку без балла.
          </p>
        </div>
      )}
    </header>
  );
}
