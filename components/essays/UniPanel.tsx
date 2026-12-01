"use client";

import { useState } from "react";
import Link from "next/link";
import { ListIcon } from "@/components/icons";
import EmptyState from "@/components/ui/EmptyState";
import { ALIGN_RU, GOALS, goalFamily, type UniEssayReview } from "@/lib/essayKit";
import { Quote, Ring, SourceNote, StaleNote, tone100 } from "./parts";

export type ProgramLite = { id: string; name: string; university: string; country: string };
const ALIGN_TONE = { strong: "bg-green-soft text-green", partial: "bg-orange-soft text-orange-ink", missing: "bg-red-soft text-red" } as const;

/** Эссе под программы из «Моего списка»: цели программы, что из них видно в тексте, взгляд приёмной комиссии. */
export default function UniPanel({ programs, reviews, hash, busy, limited, onRun }: {
  programs: ProgramLite[];
  reviews: Record<string, UniEssayReview>;
  hash: string;
  busy: boolean;
  limited?: boolean;
  onRun: (ids: string[]) => void;
}) {
  const [pick, setPick] = useState<string[]>(() => programs.slice(0, 2).map((p) => p.id));
  const [open, setOpen] = useState<string | null>(null);
  const done = programs.filter((p) => reviews[p.id]);
  const cur = reviews[open ?? done[0]?.id ?? ""];

  if (!programs.length) {
    return (
      <EmptyState
        icon={<ListIcon size={20} />}
        title="В «Моём списке» пока нет программ"
        text="Добавь программы — и здесь можно будет проверить, отвечает ли эссе на то, что каждая из них ждёт от мотивационного письма."
        action={<Link href="/programs" className="btn-secondary px-4 py-2 text-sm">Открыть подбор</Link>}
      />
    );
  }
  return (
    <div className="space-y-4">
      <div>
        <b className="text-sm">Для каких программ проверить (до 3)</b>
        <div className="mt-2 flex flex-wrap gap-2">
          {programs.map((p) => {
            const on = pick.includes(p.id);
            return (
              <button key={p.id} type="button" className="chip px-3 py-2 text-sm" data-on={on} aria-pressed={on}
                onClick={() => setPick((x) => (on ? x.filter((i) => i !== p.id) : [...x, p.id].slice(-3)))}>
                <span translate="no">{p.university || p.name}</span>
              </button>
            );
          })}
        </div>
        <button className="btn-primary mt-3 py-2.5 text-sm" disabled={busy || !pick.length} onClick={() => onRun(pick)}>{busy ? "Сверяем с целями программ…" : "Проверить под программы"}</button>
        <p className="mt-2 text-xs text-muted">Цели взяты из официальных требований к мотивационному письму программы (GKS, Stipendium Hungaricum, Türkiye Bursları, DAAD, Common App, UCAS). Свои цели ИИ не добавляет. Детали сверяй на сайте программы.</p>
      </div>

      {done.length > 0 && (
        <div className="tabs-row" role="tablist">
          {done.map((p) => (
            <button key={p.id} role="tab" aria-selected={cur?.programId === p.id} className="chip px-3 py-2 text-sm" data-on={cur?.programId === p.id} onClick={() => setOpen(p.id)}>
              <span translate="no">{p.university || p.name}</span>{reviews[p.id].source === "ai" ? ` · ${reviews[p.id].alignment} из 100` : ""}
            </button>
          ))}
        </div>
      )}

      {cur && (
        <div className="space-y-4">
          <StaleNote stale={cur.textHash !== hash} what="проверки под программу" />
          <SourceNote source={cur.source} limited={limited} />
          <div className="flex items-center gap-4">
            <Ring value={cur.source === "ai" ? cur.alignment : null} caption="соответствие" tone={tone100(cur.alignment)} />
            <div className="min-w-0 text-sm">
              <b className="block" translate="no">{cur.name}</b>
              <span className="text-xs text-muted">{GOALS[cur.family].label}</span>
              {cur.fitSummary && <p className="mt-1 text-body" translate="no">{cur.fitSummary}</p>}
            </div>
          </div>
          <ul className="space-y-2.5">
            {cur.goals.map((g) => (
              <li key={g.key} className="rounded-2xl border border-line p-3">
                <div className="flex items-start justify-between gap-2">
                  <b className="text-sm">{g.goal}</b>
                  <span className={`pill flex-none ${ALIGN_TONE[g.alignment]}`}>{ALIGN_RU[g.alignment]}</span>
                </div>
                {g.evidence && <Quote>{g.evidence}</Quote>}
                {g.suggestion && <p className="mt-1.5 text-sm text-body" translate="no">{g.suggestion}</p>}
              </li>
            ))}
          </ul>
          {cur.reaction && (
            <div className="rounded-2xl bg-line-3 p-4">
              <div className="eyebrow">КАК МОЖЕТ ПРОЧИТАТЬ ПРИЁМНАЯ КОМИССИЯ</div>
              {cur.reaction.summary && <p className="mt-1.5 text-sm text-body" translate="no">{cur.reaction.summary}</p>}
              <div className="mt-2 grid gap-3 sm:grid-cols-2">
                {cur.reaction.positive.length > 0 && <div><b className="text-xs text-green">Скорее понравится</b><ul className="mt-1 list-disc space-y-1 pl-4 text-sm" translate="no">{cur.reaction.positive.map((x) => <li key={x}>{x}</li>)}</ul></div>}
                {cur.reaction.concerns.length > 0 && <div><b className="text-xs text-red">Может насторожить</b><ul className="mt-1 list-disc space-y-1 pl-4 text-sm" translate="no">{cur.reaction.concerns.map((x) => <li key={x}>{x}</li>)}</ul></div>}
              </div>
            </div>
          )}
          {cur.risks.length > 0 && <div><b className="text-sm">Риски для этой программы</b><ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-body" translate="no">{cur.risks.map((x) => <li key={x}>{x}</li>)}</ul></div>}
          {cur.supplementTips.length > 0 && <div><b className="text-sm">Что ещё обычно просят в заявке</b><ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-body" translate="no">{cur.supplementTips.map((x) => <li key={x}>{x}</li>)}</ul></div>}
          <p className="text-xs text-muted">Соответствие считает код по целям: «видно» — полностью, «частично» — наполовину. Это оценка текста, а не шанс поступления.</p>
        </div>
      )}
      {!done.length && programs.length > 0 && <p className="text-xs text-muted">Семейства целей: {[...new Set(programs.map((p) => GOALS[goalFamily(p)].label))].join("; ")}.</p>}
    </div>
  );
}
