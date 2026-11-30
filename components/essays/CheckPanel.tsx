"use client";

import { Check as CheckIcon, Warn } from "@/components/icons";
import { BAND_RU, CHECK_DIM_RU, FIT_RU, type EssayCheck } from "@/lib/essayKit";
import { Dots, Quote, Ring, SourceNote, StaleNote } from "./parts";

const FIT_TONE = { yes: "bg-green-soft text-green", partial: "bg-orange-soft text-orange-ink", no: "bg-red-soft text-red", unknown: "bg-line-3 text-muted" } as const;

/** Проверка по 6 критериям: балл и уровень посчитаны кодом, цитаты сверены с текстом. */
export default function CheckPanel({ check, stale, limited }: { check: EssayCheck; stale: boolean; limited?: boolean }) {
  const tone = check.score >= 60 ? "green" : check.score >= 35 ? "primary" : "orange";
  return (
    <div className="space-y-4">
      <StaleNote stale={stale} what="проверки" />
      <SourceNote source={check.source} limited={limited} />
      <div className="flex items-center gap-4">
        <Ring value={check.score} caption="" tone={tone} />
        <div className="min-w-0 space-y-1.5">
          <div className="text-xl font-extrabold">{BAND_RU[check.band]}</div>
          <span className={`pill ${FIT_TONE[check.promptFit]}`}>{FIT_RU[check.promptFit]}</span>
          <p className="text-xs text-muted">Оценка текста, а не шанс поступления. 3 из 5 по критерию — уже хорошее эссе.</p>
        </div>
      </div>
      {check.promptFitReason && <p className="text-sm text-body" translate="no">{check.promptFitReason}</p>}
      {(check.generic || check.overLimit) && (
        <div className="space-y-1.5">
          {check.generic && <p className="flex items-start gap-2 rounded-xl bg-red-soft px-3 py-2 text-sm font-semibold text-red"><Warn size={16} color="currentColor" className="mt-0.5 flex-none" /> Звучит шаблонно: три и больше критериев почти на нуле.</p>}
          {check.overLimit && <p className="flex items-start gap-2 rounded-xl bg-red-soft px-3 py-2 text-sm font-semibold text-red"><Warn size={16} color="currentColor" className="mt-0.5 flex-none" /> Больше лимита: {check.wordCount} слов при лимите {check.wordLimit}.</p>}
        </div>
      )}

      <ul className="space-y-3">
        {check.dimensions.map((d) => (
          <li key={d.dim} className="rounded-2xl border border-line p-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <b className="text-[15px]">{CHECK_DIM_RU[d.dim].name}</b>
                {check.strongest === d.dim && <span className="pill ml-2 bg-green-soft text-green">сильнее всего</span>}
                <span className="block text-xs text-muted">{CHECK_DIM_RU[d.dim].what}</span>
              </div>
              <Dots score={d.score} label={CHECK_DIM_RU[d.dim].name} />
            </div>
            {d.comment && <p className="mt-2 text-sm text-body" translate="no">{d.comment}</p>}
            {d.quote && <Quote>{d.quote}</Quote>}
          </li>
        ))}
      </ul>

      {check.firstFix && (
        <div className="rounded-2xl bg-primary-soft p-4">
          <div className="eyebrow">С ЧЕГО НАЧАТЬ</div>
          <p className="mt-1.5 text-[15px] font-semibold" translate="no">{check.firstFix}</p>
        </div>
      )}
      {check.flaggedText && (
        <div className="rounded-2xl border border-line p-4">
          <b className="text-sm">Абзац {(check.flaggedParagraph ?? 0) + 1} стоит переработать</b>
          {check.flaggedReason && <p className="mt-1 text-sm text-body" translate="no">{check.flaggedReason}</p>}
          <Quote>{check.flaggedText.length > 280 ? `${check.flaggedText.slice(0, 280)}…` : check.flaggedText}</Quote>
        </div>
      )}
      {check.summary && <p className="text-sm leading-relaxed text-body" translate="no">{check.summary}</p>}
      <p className="flex items-center gap-1.5 text-xs text-muted"><CheckIcon size={14} /> Цитаты сверены с твоим текстом. ИИ не пишет эссе за тебя — только показывает, что усилить.</p>
    </div>
  );
}
