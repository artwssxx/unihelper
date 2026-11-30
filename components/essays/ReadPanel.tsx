"use client";

import { Fragment } from "react";
import { findQuote, MOMENT_RU, paragraphSpans, READ_DIM_RU, ROLE_RU, STRENGTH_RU, type DeepRead } from "@/lib/essayKit";
import { Quote, Ring, SourceNote, StaleNote } from "./parts";

const STRENGTH_BAR = { strong: "bg-green", ok: "bg-primary-mid", weak: "bg-orange" } as const;
const MOMENT_TONE = { surprising: "bg-primary-soft", fresh: "bg-green-soft", earned: "bg-orange-soft" } as const;

/** Абзац с подсвеченными сильными строками. */
function Marked({ text, marks }: { text: string; marks: { start: number; end: number; kind: keyof typeof MOMENT_TONE }[] }) {
  const out: React.ReactNode[] = [];
  let at = 0;
  for (const m of [...marks].sort((a, b) => a.start - b.start)) {
    if (m.start < at) continue;
    out.push(text.slice(at, m.start));
    out.push(<mark key={m.start} className={`rounded px-0.5 text-ink ${MOMENT_TONE[m.kind]}`} title={MOMENT_RU[m.kind]}>{text.slice(m.start, m.end)}</mark>);
    at = m.end;
  }
  out.push(text.slice(at));
  return <>{out.map((x, i) => <Fragment key={i}>{x}</Fragment>)}</>;
}

/** Глубокое чтение: что делает и что раскрывает каждый абзац, уникальность, сильные строки и одно исправление. */
export default function ReadPanel({ read, text, stale, limited }: { read: DeepRead; text: string; stale: boolean; limited?: boolean }) {
  const spans = paragraphSpans(text);
  return (
    <div className="space-y-4">
      <StaleNote stale={stale} what="чтения" />
      <SourceNote source={read.source} limited={limited} />
      <div className="flex items-center gap-4">
        <Ring value={read.uniqueness} caption="уникальность" tone={(read.uniqueness ?? 0) >= 60 ? "green" : (read.uniqueness ?? 0) >= 35 ? "primary" : "orange"} />
        <div className="min-w-0 text-sm text-body">
          <b className="block text-ink">Насколько это эссе мог написать только ты</b>
          <span translate="no">{read.uniquenessNote}</span>
        </div>
      </div>
      {read.tropes.length > 0 && (
        <div>
          <b className="text-sm">Заезженные сюжеты</b>
          <div className="mt-1.5 flex flex-wrap gap-1.5">{read.tropes.map((t) => <span key={t} className="pill bg-orange-soft text-orange-ink" translate="no">{t}</span>)}</div>
        </div>
      )}
      {read.fix && (
        <div className="rounded-2xl bg-primary-soft p-4">
          <div className="eyebrow">ОДНО ГЛАВНОЕ ИСПРАВЛЕНИЕ</div>
          <p className="mt-1.5 text-sm font-semibold">Абзац {read.fix.paragraph} · {READ_DIM_RU[read.fix.dimension]}</p>
          <p className="mt-1 text-sm text-body" translate="no">{read.fix.problem}</p>
          {read.fix.try && <p className="mt-1.5 text-sm" translate="no"><b>Попробуй: </b>{read.fix.try}</p>}
        </div>
      )}
      <div className="flex flex-wrap gap-1.5 text-xs">
        {(Object.keys(MOMENT_TONE) as (keyof typeof MOMENT_TONE)[]).map((k) => <span key={k} className={`rounded px-1.5 py-0.5 ${MOMENT_TONE[k]}`}>{MOMENT_RU[k]}</span>)}
        <span className="text-muted">— сильные строки в тексте</span>
      </div>
      <ol className="space-y-3">
        {spans.map((s) => {
          const p = read.paragraphs.find((x) => x.paragraph === s.n);
          const marks = read.moments.filter((m) => m.paragraph === s.n || !spans[m.paragraph - 1]).map((m) => {
            const at = findQuote(text, m.quote, s);
            return at && at[0] >= s.start && at[1] <= s.end ? { start: at[0] - s.start, end: at[1] - s.start, kind: m.kind } : null;
          }).filter(Boolean) as { start: number; end: number; kind: keyof typeof MOMENT_TONE }[];
          return (
            <li key={s.n} className="flex gap-3">
              <span className={`w-1 flex-none rounded-full ${p ? STRENGTH_BAR[p.strength] : "bg-line-2"}`} aria-hidden />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <b>Абзац {s.n}</b>
                  {p && <span className="pill bg-line-3 text-ink-2">{ROLE_RU[p.role]}</span>}
                  {p && <span className="text-muted">{STRENGTH_RU[p.strength]}</span>}
                </div>
                <p className="mt-1 whitespace-pre-line text-[14px] leading-relaxed text-ink-2" translate="no"><Marked text={s.text} marks={marks} /></p>
                {p?.reveals && <p className="mt-1 text-xs text-body"><b>Раскрывает: </b><span translate="no">{p.reveals}</span></p>}
              </div>
            </li>
          );
        })}
      </ol>
      {read.moments.length > 0 && (
        <div>
          <b className="text-sm">Строки, которые работают</b>
          <ul className="mt-1.5 space-y-2">{read.moments.map((m) => <li key={m.quote}><span className="text-xs text-muted">Абзац {m.paragraph} · {MOMENT_RU[m.kind]}</span><Quote>{m.quote}</Quote></li>)}</ul>
        </div>
      )}
    </div>
  );
}
