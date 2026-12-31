"use client";

import { useState } from "react";
import * as I from "@/components/icons";
import {
  MAJORITY_LABEL, canVote, notVoted, resolutionTally, resolutionVoters,
  type ChairActionBody, type ChairSession, type Resolution, type Vote,
} from "@/lib/munChair";
import { chairUid } from "./useChairSession";
import { Btn, Field, IsoBadge, Panel, Seg, Stepper, Tag, inputCls, soft } from "./ui";

// Голосование по проектам резолюций: поимённо (roll call: за / против / воздержался по каждой делегации)
// или просто числами; итог с нужным большинством считает lib/munChair.ts и показывает на экране проектора.

type D = (a: ChairActionBody) => void;

const VOTE_BTN: { v: Vote; label: string; tone: "green" | "red" | "amber" }[] = [
  { v: "yes", label: "За", tone: "green" },
  { v: "no", label: "Против", tone: "red" },
  { v: "abstain", label: "Возд.", tone: "amber" },
];

function TallyLine({ s, r }: { s: ChairSession; r: Resolution }) {
  const t = r.result ?? resolutionTally(s, r);
  return (
    <div className="grid grid-cols-4 gap-2 text-center">
      {[
        { label: "За", v: t.yes, tone: "green" },
        { label: "Против", v: t.no, tone: "red" },
        { label: "Воздерж.", v: t.abstain, tone: "amber" },
        { label: "Нужно", v: t.needed, tone: "gold" },
      ].map((c) => (
        <div key={c.label} className="rounded-md px-2 py-1.5" style={{ background: soft(c.tone, 12) }}>
          <div className="text-xl font-bold tabular-nums">{c.v}</div>
          <div className="text-[11px] font-semibold uppercase" style={{ color: "var(--mun-muted)" }}>{c.label}</div>
        </div>
      ))}
    </div>
  );
}

function ResolutionCard({ s, r, dispatch }: { s: ChairSession; r: Resolution; dispatch: D }) {
  const open = r.status === "open";
  const voters = resolutionVoters(s);
  const missing = notVoted(s, r);
  const t = resolutionTally(s, r);
  const shown = s.result?.refId === r.id && s.result.shown;
  return (
    <Panel
      title={<span translate="no">{r.title}</span>}
      hint={r.sponsors ? <>Авторы: <span translate="no">{r.sponsors}</span></> : undefined}
      actions={
        open ? (
          <Btn size="sm" kind="ghost" onClick={() => window.confirm(`Удалить «${r.title}»?`) && dispatch({ t: "resRemove", id: r.id })} aria-label="Удалить проект">
            <I.Trash size={15} />
          </Btn>
        ) : (
          <Tag tone={r.status === "passed" ? "green" : "red"}>{r.status === "passed" ? "принят" : "не принят"}</Tag>
        )
      }
    >
      {open && (
        <div className="mb-3 flex flex-wrap gap-2">
          <Seg size="sm" label="Как голосуем" value={r.mode} onChange={(v) => dispatch({ t: "resMode", id: r.id, mode: v })} options={[{ value: "roll", label: "Поимённо" }, { value: "count", label: "Числами" }]} />
          <Seg size="sm" label="Большинство" value={r.majority} onChange={(v) => dispatch({ t: "resMajority", id: r.id, majority: v })} options={[{ value: "simple", label: "Простое" }, { value: "twoThirds", label: "2/3" }]} />
        </div>
      )}

      <TallyLine s={s} r={r} />
      <p className="mt-2 text-xs" style={{ color: "var(--mun-muted)" }}>
        {MAJORITY_LABEL[r.majority]} {s.settings.base === "voting" ? "от голосовавших «за» и «против»" : "от присутствующих"}: база {(r.result ?? t).base}.
        {open && r.mode === "roll" && missing.length > 0 && ` Не проголосовали: ${missing.length}.`}
      </p>

      {open && r.mode === "roll" && (
        voters.length === 0 ? (
          <p className="mt-3 text-sm" style={{ color: "var(--mun-amber)" }}>Никто не отмечен присутствующим — проведите перекличку или голосуйте числами.</p>
        ) : (
          <ul className="mt-3 divide-y" style={{ borderColor: "var(--mun-line-2)" }}>
            {voters.map((d) => {
              const cur = r.votes[d.id];
              return (
                <li key={d.id} className="flex flex-wrap items-center gap-2 py-1.5" style={{ borderColor: "var(--mun-line-2)" }}>
                  <div className="flex min-w-0 flex-1 basis-36 items-center gap-2">
                    <IsoBadge iso={d.iso} name={d.name} size="sm" />
                    <span className="truncate text-sm font-semibold" translate="no">{d.name}</span>
                    {d.attendance === "voting" && <span className="text-[10px] font-bold" style={{ color: "var(--mun-muted)" }} title="Present and voting">P&V</span>}
                  </div>
                  <div className="flex gap-1">
                    {VOTE_BTN.map((b) => {
                      const ok = canVote(d, b.v);
                      const on = cur === b.v;
                      return (
                        <button
                          key={b.v}
                          type="button"
                          disabled={!ok}
                          title={!ok ? "Present and voting не может воздержаться" : undefined}
                          onClick={() => dispatch({ t: "resVote", id: r.id, delegationId: d.id, vote: on ? null : b.v })}
                          aria-pressed={on}
                          className="min-h-10 min-w-[4.25rem] rounded-md border px-2 text-sm font-semibold disabled:opacity-25"
                          style={on ? { background: `var(--mun-${b.tone})`, borderColor: `var(--mun-${b.tone})`, color: "var(--mun-bg)" } : { borderColor: "var(--mun-line-2)", color: "var(--mun-muted)" }}
                        >
                          {b.label}
                        </button>
                      );
                    })}
                  </div>
                </li>
              );
            })}
          </ul>
        )
      )}

      {open && r.mode === "count" && (
        <div className="mt-3 space-y-2">
          <Stepper label="За" tone="green" value={r.counts.yes} onChange={(v) => dispatch({ t: "resCounts", id: r.id, ...r.counts, yes: v })} />
          <Stepper label="Против" tone="red" value={r.counts.no} onChange={(v) => dispatch({ t: "resCounts", id: r.id, ...r.counts, no: v })} />
          <Stepper label="Воздерж." tone="amber" value={r.counts.abstain} onChange={(v) => dispatch({ t: "resCounts", id: r.id, ...r.counts, abstain: v })} />
        </div>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        {open ? (
          <Btn kind="gold" onClick={() => dispatch({ t: "resClose", id: r.id })} disabled={t.yes + t.no + t.abstain === 0}>
            <I.Check size={16} /> Подвести итог: {t.passed ? "принят" : "не принят"}
          </Btn>
        ) : (
          <>
            {s.result?.refId === r.id && (
              <Btn size="sm" kind={shown ? "soft" : "gold"} onClick={() => dispatch({ t: "result", shown: !shown })}>
                {shown ? "Убрать итог с экрана" : "Показать итог на экране"}
              </Btn>
            )}
            <Btn size="sm" kind="ghost" onClick={() => window.confirm("Открыть голосование заново?") && dispatch({ t: "resReopen", id: r.id })}>
              Переголосовать
            </Btn>
          </>
        )}
      </div>
    </Panel>
  );
}

export default function VotingTab({ s, dispatch }: { s: ChairSession; dispatch: D }) {
  const [title, setTitle] = useState("");
  const [sponsors, setSponsors] = useState("");
  const shownMotion = s.result?.shown && s.result.kind === "motion" ? s.result : null;
  return (
    <div className="space-y-4">
      {s.mode !== "voting" && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border px-4 py-3 text-sm" style={{ borderColor: soft("blue", 45), background: "var(--mun-blue-soft)" }}>
          <span className="min-w-0 flex-1">По проектам резолюций голосуют после закрытия дебатов (моушен Close debate) — или перейдите сами.</span>
          <Btn size="sm" onClick={() => dispatch({ t: "mode", mode: "voting" })}>Перейти к голосованию</Btn>
        </div>
      )}
      {shownMotion && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border px-4 py-3 text-sm" style={{ borderColor: "var(--mun-line-2)", background: "var(--mun-surface)" }}>
          <span className="min-w-0 flex-1">На экране — итог моушена «{shownMotion.title}».</span>
          <Btn size="sm" onClick={() => dispatch({ t: "result", shown: false })}>Убрать с экрана</Btn>
        </div>
      )}

      <Panel title="Правило большинства" hint="Для всех проектов резолюций этого заседания.">
        <Seg
          label="От кого считать большинство"
          value={s.settings.base}
          onChange={(v) => dispatch({ t: "settings", patch: { base: v } })}
          options={[{ value: "present", label: "От присутствующих" }, { value: "voting", label: "От голосовавших за и против" }]}
        />
      </Panel>

      {s.resolutions.map((r) => <ResolutionCard key={r.id} s={s} r={r} dispatch={dispatch} />)}

      <Panel title="Добавить проект резолюции" hint="Проект, внесённый моушеном Introduce draft resolution, появляется здесь сам.">
        <form
          className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            dispatch({ t: "resAdd", id: chairUid(8), title: title.trim() || `Draft Resolution ${s.resolutions.length + 1}`, sponsors });
            setTitle("");
            setSponsors("");
          }}
        >
          <Field label="Название">
            <input value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} placeholder={`Draft Resolution ${s.resolutions.length + 1}`} maxLength={160} translate="no" />
          </Field>
          <Field label="Авторы (sponsors)">
            <input value={sponsors} onChange={(e) => setSponsors(e.target.value)} className={inputCls} placeholder="France, Kenya" maxLength={300} translate="no" />
          </Field>
          <Btn kind="gold" type="submit"><I.Plus size={16} /> Добавить</Btn>
        </form>
      </Panel>
    </div>
  );
}
