"use client";

import { useEffect, useState } from "react";
import * as I from "@/components/icons";
import {
  MAJORITY_LABEL, activeVoteOf, amendLabel, canVote, delName, delegationById, quorumInfo, resLabel, rollOrder, rollState, vetoedBy, voteTally, votersFor,
  type ChairActionBody, type ChairSession, type VoteChoice, type VoteRec, type VoteType,
} from "@/lib/munChair";
import { P5 } from "@/lib/munNations";
import { chairUid } from "./useChairSession";
import { Btn, Field, Flag, Kbd, Panel, Seg, Stepper, Tag, Toggle, fmtTime, inputCls, soft } from "./ui";
import css from "./chair.module.css";

// Голосование: процедурное (за / против) и по существу (за / против / воздержался; present and voting не
// воздерживается). Быстрый подсчёт — числами; поимённое — по алфавиту, делегация отвечает yes / no / abstain / pass,
// сказавших «pass» спрашивают снова в конце, и тогда только «за» или «против». Итог с порогом — на проектор
// и в историю. В Совете Безопасности — 9 голосов и вето постоянных членов.

type D = (a: ChairActionBody) => void;

const CHOICES: { v: VoteChoice; label: string; key: string; tone: "green" | "red" | "amber" | "blue" }[] = [
  { v: "yes", label: "За", key: "Y", tone: "green" },
  { v: "no", label: "Против", key: "N", tone: "red" },
  { v: "abstain", label: "Воздерж.", key: "A", tone: "amber" },
  { v: "pass", label: "Pass", key: "P", tone: "blue" },
];
const CHOICE_EN: Record<VoteChoice, string> = { yes: "Yes", no: "No", abstain: "Abstain", pass: "Pass" };
const TONE: Record<VoteChoice, "green" | "red" | "amber" | "blue"> = { yes: "green", no: "red", abstain: "amber", pass: "blue" };

function TallyTiles({ s, v }: { s: ChairSession; v: VoteRec }) {
  const t = voteTally(s, v);
  const cells = [
    { label: "За", val: t.yes, tone: "green" },
    { label: "Против", val: t.no, tone: "red" },
    ...(v.type === "substantive" ? [{ label: "Воздерж.", val: t.abstain, tone: "amber" }] : []),
    { label: "Нужно", val: t.needed, tone: "gold" },
  ];
  return (
    <div>
      <div className="grid gap-2 text-center" style={{ gridTemplateColumns: `repeat(${cells.length}, minmax(0, 1fr))` }}>
        {cells.map((c) => (
          <div key={c.label} className="rounded-md px-2 py-2" style={{ background: soft(c.tone, 12), boxShadow: `inset 0 0 0 1px ${soft(c.tone, 35)}` }}>
            <div className="text-2xl font-extrabold tabular-nums">{c.val}</div>
            <div className="text-[11px] font-bold uppercase" style={{ color: "var(--mun-muted)" }}>{c.label}</div>
          </div>
        ))}
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full" style={{ background: "var(--mun-bg)" }}>
        <div className="h-full rounded-full" style={{ width: `${Math.min(100, (t.yes / Math.max(1, t.needed)) * 100)}%`, background: t.passed ? "var(--mun-green)" : "var(--mun-gold)", transition: "width 0.2s" }} />
      </div>
      <p className="mt-1.5 text-xs" style={{ color: "var(--mun-muted)" }}>
        {s.settings.council ? "Правила Совета Безопасности: 9 голосов «за»" : `${MAJORITY_LABEL[v.majority]} ${v.type === "procedural" ? "от присутствующих" : s.settings.base === "voting" ? "от голосовавших «за» и «против»" : "от присутствующих"}`}: база {t.base}.{" "}
        {t.veto ? <b style={{ color: "var(--mun-red)" }}>Вето{vetoedBy(s, v).length ? ` — ${vetoedBy(s, v).map((id) => delName(s, id)).join(", ")}` : ""}.</b> : <b style={{ color: t.passed ? "var(--mun-green)" : "var(--mun-muted)" }}>{t.passed ? "Сейчас — принят." : "Пока не принят."}</b>}
      </p>
    </div>
  );
}

function RollCall({ s, v, dispatch }: { s: ChairSession; v: VoteRec; dispatch: D }) {
  const st = rollState(s, v);
  const order = rollOrder(s, v);
  const cur = delegationById(s, st.current);
  const round: 1 | 2 = st.round === 2 ? 2 : 1;
  const allowed = (dId: string, c: VoteChoice) => {
    const d = delegationById(s, dId);
    if (c === "pass" && (v.type !== "substantive" || round === 2)) return false;
    return canVote(d, c, { type: v.type, round, passedBefore: v.passed.includes(dId) });
  };
  const cast = (dId: string, c: VoteChoice | null) => dispatch({ t: "voteCast", id: v.id, delegationId: dId, vote: c });

  useEffect(() => {
    if (!cur) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey || t?.closest("input, textarea, select, [contenteditable]") || document.querySelector("[data-chair-modal]")) return;
      const map: Record<string, VoteChoice> = { y: "yes", н: "yes", n: "no", т: "no", a: "abstain", ф: "abstain", p: "pass", з: "pass" };
      const c = map[e.key.toLowerCase()];
      if (!c || !allowed(cur.id, c)) return;
      e.preventDefault();
      e.stopPropagation();
      cast(cur.id, c);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });

  return (
    <div className="space-y-3" data-roll-active={cur ? "" : undefined}>
      {cur ? (
        <div className="rounded-lg border p-4" style={{ borderColor: "var(--mun-gold)", background: soft("gold", 6) }}>
          <div className="flex items-center justify-between gap-2 text-sm" style={{ color: "var(--mun-muted)" }}>
            <span className="font-semibold">{round === 2 ? "Второй круг — сказавшие «pass»: только «за» или «против»" : `Поимённо · ${order.length - st.missing.length + 1} из ${order.length}`}</span>
          </div>
          <div className="mt-3 flex items-center gap-4">
            <Flag iso={cur.iso} name={cur.name} size="xxl" />
            <div className="min-w-0">
              <div className="truncate text-3xl font-extrabold tracking-tight" translate="no">{cur.name}</div>
              <div className="mt-1 flex gap-1.5">
                {cur.attendance === "voting" && <Tag tone="blue">Present and voting</Tag>}
                {s.settings.council && cur.iso && P5.includes(cur.iso) && v.type === "substantive" && <Tag tone="red">P5 · вето</Tag>}
              </div>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {CHOICES.map((c) => (
              <Btn key={c.v} size="lg" kind={c.tone === "blue" ? "soft" : c.tone} disabled={!allowed(cur.id, c.v)} onClick={() => cast(cur.id, c.v)}>
                {c.label} <Kbd>{c.key}</Kbd>
              </Btn>
            ))}
          </div>
        </div>
      ) : (
        <div className="rounded-md border px-3 py-2.5 text-sm" style={{ borderColor: soft("green", 50), background: soft("green", 8) }}>
          Все проголосовали. Проверьте список и подведите итог.
        </div>
      )}

      <ul className="grid gap-1.5 sm:grid-cols-2">
        {order.map((d) => {
          const x = v.votes[d.id];
          const isCur = d.id === st.current;
          return (
            <li key={d.id} className="flex items-center gap-2 rounded-md border px-2 py-1" style={{ borderColor: isCur ? "var(--mun-gold)" : x ? soft(TONE[x], 45) : "var(--mun-line-2)", background: x ? soft(TONE[x], 10) : "var(--mun-bg)" }}>
              <Flag iso={d.iso} name={d.name} size="sm" />
              <span className="min-w-0 flex-1 truncate text-sm font-semibold" translate="no">{d.name}</span>
              <select
                value={x ?? ""}
                aria-label={`Голос: ${d.name}`}
                onChange={(e) => cast(d.id, (e.target.value || null) as VoteChoice | null)}
                className="min-h-10 rounded-md border bg-transparent px-1.5 text-sm font-semibold"
                style={{ borderColor: "var(--mun-line-2)", color: x ? `var(--mun-${TONE[x]})` : "var(--mun-faint)" }}
              >
                <option value="">—</option>
                {CHOICES.map((c) => <option key={c.v} value={c.v} disabled={!allowed(d.id, c.v) && x !== c.v}>{CHOICE_EN[c.v]}</option>)}
              </select>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function ActiveVote({ s, v, dispatch }: { s: ChairSession; v: VoteRec; dispatch: D }) {
  const st = rollState(s, v);
  const voters = votersFor(s, v.type);
  const t = voteTally(s, v);
  const counted = v.counts.yes + v.counts.no + v.counts.abstain;
  const pvAbstainRisk = v.mode === "count" && v.type === "substantive" && v.counts.abstain > voters.filter((d) => d.attendance === "present").length;
  return (
    <Panel
      title={<span className="flex items-center gap-2"><span className={css.live} aria-hidden /> <span translate="no">{v.title}</span></span>}
      hint={`${v.type === "procedural" ? "Процедурное — воздержаться нельзя" : "По существу"} · голосуют ${voters.length} · начато в ${fmtTime(v.at)}`}
    >
      <div className="mb-3 flex flex-wrap gap-2">
        <Seg size="sm" label="Как голосуем" value={v.mode} onChange={(m) => dispatch({ t: "voteMode", id: v.id, mode: m })} options={[{ value: "count", label: "Подсчёт" }, { value: "roll", label: "Поимённо" }]} />
        {!s.settings.council && (
          <Seg size="sm" label="Большинство" value={v.majority} onChange={(m) => dispatch({ t: "voteMajority", id: v.id, majority: m })} options={[{ value: "simple", label: "Простое" }, { value: "twoThirds", label: "2/3" }]} />
        )}
      </div>

      <TallyTiles s={s} v={v} />

      <div className="mt-4">
        {v.mode === "roll" ? (
          voters.length === 0 ? (
            <p className="text-sm" style={{ color: "var(--mun-amber)" }}>Никто не отмечен присутствующим — проведите перекличку или голосуйте подсчётом.</p>
          ) : (
            <RollCall s={s} v={v} dispatch={dispatch} />
          )
        ) : (
          <div className="space-y-2">
            <Stepper label="За" tone="green" value={v.counts.yes} onChange={(x) => dispatch({ t: "voteCounts", id: v.id, ...v.counts, yes: x })} />
            <Stepper label="Против" tone="red" value={v.counts.no} onChange={(x) => dispatch({ t: "voteCounts", id: v.id, ...v.counts, no: x })} />
            {v.type === "substantive" && <Stepper label="Воздерж." tone="amber" value={v.counts.abstain} onChange={(x) => dispatch({ t: "voteCounts", id: v.id, ...v.counts, abstain: x })} />}
            {s.settings.council && v.type === "substantive" && (
              <Toggle checked={v.veto} onChange={(x) => dispatch({ t: "voteVeto", id: v.id, veto: x })} label="Вето" hint="Постоянный член Совета Безопасности проголосовал «против»" />
            )}
            {counted > voters.length && voters.length > 0 && <p className="text-xs" style={{ color: "var(--mun-red)" }}>Голосов больше, чем голосующих ({voters.length}).</p>}
            {pvAbstainRisk && <p className="text-xs" style={{ color: "var(--mun-red)" }}>Воздержавшихся больше, чем делегаций со статусом Present: Present and voting не воздерживаются.</p>}
          </div>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <Btn
          kind="gold"
          disabled={t.yes + t.no + t.abstain === 0}
          onClick={() => {
            if (v.mode === "roll" && (st.missing.length || st.passes.length) && !window.confirm(`Не проголосовали: ${st.missing.length + st.passes.length}. Подвести итог всё равно?`)) return;
            dispatch({ t: "voteClose", id: v.id });
          }}
        >
          <I.Check size={16} /> Подвести итог: {t.passed ? "принят" : "не принят"}
        </Btn>
        <Btn kind="ghost" onClick={() => window.confirm("Отменить голосование? Голоса не сохранятся.") && dispatch({ t: "voteCancel", id: v.id })}>Отменить</Btn>
      </div>
    </Panel>
  );
}

function NewVote({ s, dispatch }: { s: ChairSession; dispatch: D }) {
  const [title, setTitle] = useState("");
  const [type, setType] = useState<VoteType>("substantive");
  const drafts = s.resolutions.filter((r) => r.stage === "introduced" || r.stage === "draft");
  const amends = s.amendments.filter((a) => a.stage === "debate" || a.stage === "pending");
  return (
    <Panel title="Начать голосование" hint="Сначала голосуют поправки, потом проект резолюции целиком.">
      {amends.length > 0 && (
        <div className="mb-4">
          <div className="mb-1.5 text-[13px] font-semibold" style={{ color: "var(--mun-muted)" }}>Поправки</div>
          <ul className="space-y-1.5">
            {amends.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-2 rounded-md border px-3 py-2" style={{ borderColor: "var(--mun-line-2)", background: "var(--mun-bg)" }}>
                <span className="min-w-0 flex-1">
                  <b translate="no">{amendLabel(s, a)}</b>
                  {a.proposer && <span className="text-sm" style={{ color: "var(--mun-muted)" }}> · <span translate="no">{delName(s, a.proposer)}</span></span>}
                  <span className="block truncate text-sm" style={{ color: "var(--mun-muted)" }} translate="no">{a.text}</span>
                </span>
                {a.stage === "pending" && <Tag tone="amber">без моушена</Tag>}
                <Btn size="sm" kind="gold" onClick={() => dispatch({ t: "voteOpen", id: chairUid(8), subject: "amendment", refId: a.id })}>Голосовать</Btn>
              </li>
            ))}
          </ul>
        </div>
      )}
      {drafts.length > 0 && (
        <div className="mb-4">
          <div className="mb-1.5 text-[13px] font-semibold" style={{ color: "var(--mun-muted)" }}>Проекты резолюций</div>
          <ul className="space-y-1.5">
            {drafts.map((r) => {
              const waiting = s.amendments.filter((a) => a.resId === r.id && (a.stage === "pending" || a.stage === "debate")).length;
              return (
                <li key={r.id} className="flex flex-wrap items-center gap-2 rounded-md border px-3 py-2" style={{ borderColor: "var(--mun-line-2)", background: "var(--mun-bg)" }}>
                  <span className="min-w-0 flex-1">
                    <b translate="no">{resLabel(r)}</b>
                    {r.sponsors.length > 0 && <span className="text-sm" style={{ color: "var(--mun-muted)" }}> · <span translate="no">{r.sponsors.map((id) => delName(s, id)).join(", ")}</span></span>}
                  </span>
                  {r.stage === "draft" && <Tag>не внесён</Tag>}
                  {waiting > 0 && <Tag tone="amber">поправок: {waiting}</Tag>}
                  <Btn
                    size="sm"
                    kind="gold"
                    onClick={() => {
                      if (waiting && !window.confirm(`У проекта ${waiting} поправок без голосования. По правилам сначала голосуют поправки. Начать голосование по проекту?`)) return;
                      dispatch({ t: "voteOpen", id: chairUid(8), subject: "resolution", refId: r.id });
                    }}
                  >
                    Голосовать
                  </Btn>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <form
        className="grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim()) return;
          dispatch({ t: "voteOpen", id: chairUid(8), subject: "other", title, type });
          setTitle("");
        }}
      >
        <Field label="Другое голосование">
          <input value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} placeholder="Например, порядок тем повестки" maxLength={160} translate="no" />
        </Field>
        <Seg size="sm" label="Тип" value={type} onChange={setType} options={[{ value: "substantive", label: "По существу" }, { value: "procedural", label: "Процедурное" }]} />
        <Btn kind="soft" type="submit" disabled={!title.trim()}><I.Plus size={16} /> Начать</Btn>
      </form>
    </Panel>
  );
}

export default function VotingTab({ s, dispatch }: { s: ChairSession; dispatch: D }) {
  const v = activeVoteOf(s);
  const q = quorumInfo(s);
  const history = s.votes.filter((x) => x.status === "closed").slice().reverse();
  const shown = s.result?.shown ? s.result : null;
  return (
    <div className="space-y-4">
      {s.mode !== "voting" && !v && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border px-4 py-3 text-sm" style={{ borderColor: soft("blue", 45), background: "var(--mun-blue-soft)" }}>
          <span className="min-w-0 flex-1">По проектам резолюций голосуют после закрытия дебатов (моушен Close debate, 2/3) — или перейдите сами. Поправки можно голосовать и во время дебатов.</span>
          <Btn size="sm" onClick={() => dispatch({ t: "mode", mode: "voting" })}>Voting procedure</Btn>
        </div>
      )}
      {s.result && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border px-4 py-3 text-sm" style={{ borderColor: "var(--mun-line-2)", background: "var(--mun-surface)" }}>
          <span className="min-w-0 flex-1">
            Последний итог: <b translate="no">{s.result.title}</b> — {s.result.passed ? "принят" : "не принят"}. {shown ? "Сейчас на экране проектора." : ""}
          </span>
          <Btn size="sm" kind={shown ? "soft" : "gold"} onClick={() => dispatch({ t: "result", shown: !shown })}>{shown ? "Убрать с экрана" : "Показать на экране"}</Btn>
        </div>
      )}

      {v ? <ActiveVote s={s} v={v} dispatch={dispatch} /> : <NewVote s={s} dispatch={dispatch} />}

      <Panel title="Правило большинства" hint={`Для голосований по существу. Присутствуют ${q.present} членов${q.presentVoting ? `, из них present and voting — ${q.presentVoting}` : ""}.`}>
        <Seg
          label="От кого считать большинство"
          value={s.settings.base}
          onChange={(b) => dispatch({ t: "settings", patch: { base: b } })}
          options={[{ value: "present", label: "От присутствующих" }, { value: "voting", label: "От голосовавших за и против" }]}
        />
      </Panel>

      {history.length > 0 && (
        <Panel title={`История · ${history.length}`}>
          <ul className="divide-y" style={{ borderColor: "var(--mun-line-2)" }}>
            {history.slice(0, 80).map((x) => {
              const t = x.result;
              return (
                <li key={x.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                  <span className="w-11 shrink-0 tabular-nums" style={{ color: "var(--mun-faint)" }}>{fmtTime(x.decidedAt ?? x.at)}</span>
                  <span className="min-w-0 flex-1">
                    <b translate="no">{x.title}</b>
                    {t && <span style={{ color: "var(--mun-muted)" }}> · за {t.yes}, против {t.no}{x.type === "substantive" ? `, возд. ${t.abstain}` : ""} · нужно {t.needed}{x.mode === "roll" ? " · поимённо" : ""}</span>}
                  </span>
                  <Tag tone={t?.passed ? "green" : "red"}>{t?.veto ? "вето" : t?.passed ? "принят" : "не принят"}</Tag>
                  {x.subject !== "motion" && !v && (
                    <Btn size="sm" kind="ghost" onClick={() => window.confirm("Открыть голосование заново?") && dispatch({ t: "voteReopen", id: x.id })}>Переголосовать</Btn>
                  )}
                </li>
              );
            })}
          </ul>
        </Panel>
      )}
    </div>
  );
}
