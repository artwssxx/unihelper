"use client";

import { useState } from "react";
import * as I from "@/components/icons";
import {
  MAJORITY_LABEL, MOTION_KINDS, MOTION_RULES, amendLabel, delName, delegationById, durText, motionOrder, motionProblem, motionTally, motionWarnings, quorumInfo, resLabel,
  type ChairActionBody, type ChairSession, type Motion, type MotionKind, type ProposerPos,
} from "@/lib/munChair";
import { chairUid } from "./useChairSession";
import { Btn, DelegationGrid, Field, Flag, Panel, Seg, Stepper, Tag, fmtTime, inputCls, soft } from "./ui";
import css from "./chair.module.css";

// Моушены: внести все прозвучавшие (вид, кто предложил, время, тема, документ), пульт сам расставит их по порядку
// рассмотрения (таблица MOTION_RULES в lib/munChair.ts) и покажет нужное большинство. Голосуются строго по порядку:
// принятый запускает кокус или действие, остальные снимаются; не прошёл ни один — обратно к GSL.

type D = (a: ChairActionBody) => void;

const TOTAL_QUICK: Partial<Record<MotionKind, number[]>> = { mod: [5, 10, 15, 20], unmod: [5, 10, 15, 20], consult: [5, 10, 15], extend: [2, 5, 10], suspend: [0, 5, 10, 15, 30] };
const SPEAKER_QUICK: Partial<Record<MotionKind, number[]>> = { mod: [30, 45, 60, 90, 120], speakingTime: [30, 45, 60, 90, 120] };

export function details(s: ChairSession, m: Motion): string {
  const p: string[] = [];
  if (m.kind === "mod") p.push(`${durText(m.totalSec)}, по ${durText(m.speakerSec)} на оратора (${Math.floor(m.totalSec / Math.max(1, m.speakerSec))} ораторов)`);
  else if (m.kind === "speakingTime") p.push(durText(m.speakerSec));
  else if (MOTION_RULES[m.kind].fields.total && m.totalSec > 0) p.push(durText(m.totalSec));
  else if (m.kind === "suspend") p.push("без таймера");
  if (m.kind === "mod" && m.proposer && m.proposerPos !== "none") p.push(m.proposerPos === "first" ? "автор первым" : "автор последним");
  return p.join(" · ");
}

function subject(s: ChairSession, m: Motion): string {
  if (m.kind === "draft" && m.refId) {
    const r = s.resolutions.find((x) => x.id === m.refId);
    return r ? resLabel(r) : "";
  }
  if (m.kind === "amendment" && m.refId) {
    const a = s.amendments.find((x) => x.id === m.refId);
    return a ? amendLabel(s, a) : "";
  }
  return m.topic;
}

const thresholdText = (s: ChairSession, kind: MotionKind) => (s.settings.council ? "9 голосов СБ" : MAJORITY_LABEL[MOTION_RULES[kind].majority]);

function NewMotion({ s, dispatch }: { s: ChairSession; dispatch: D }) {
  const [kind, setKind] = useState<MotionKind>("mod");
  const [proposer, setProposer] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [totalMin, setTotalMin] = useState(10);
  const [speakerSec, setSpeakerSec] = useState(60);
  const [topic, setTopic] = useState("");
  const [refId, setRefId] = useState("");
  const [pos, setPos] = useState<ProposerPos>("first");
  const f = MOTION_RULES[kind].fields;
  const drafts = s.resolutions.filter((r) => r.stage === "draft" || r.stage === "wp");
  const pendingAmends = s.amendments.filter((a) => a.stage === "pending");
  const totalSec = Math.round(totalMin * 60);
  const ref = f.ref ? refId || null : null;
  const problem = motionProblem(s, kind, f.total ? totalSec : 0, f.speaker ? speakerSec : 0, ref);
  const warnings = motionWarnings(kind, totalSec, speakerSec);
  const who = delegationById(s, proposer);

  const choose = (k: MotionKind) => {
    setKind(k);
    setRefId("");
    if (k === "consult" && totalMin > 15) setTotalMin(10);
    if (k === "extend") setTotalMin(5);
    if (k === "suspend") setTotalMin(10);
    if ((k === "mod" || k === "unmod") && totalMin < 1) setTotalMin(10);
  };

  const submit = () => {
    if (problem) return;
    dispatch({ t: "motionAdd", id: chairUid(8), kind, proposer, totalSec, speakerSec, topic, refId: ref, proposerPos: pos });
    setTopic("");
    setProposer(null);
    setRefId("");
  };

  return (
    <Panel title="Новый моушен" hint="Внесите все моушены, которые прозвучали, — пульт сам расставит их по порядку рассмотрения.">
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 xl:grid-cols-5">
        {MOTION_KINDS.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => choose(k)}
            aria-pressed={kind === k}
            className={`${css.tile} flex min-h-[4.25rem] flex-col justify-between rounded-md border px-2 py-1.5 text-left`}
            style={kind === k ? { borderColor: "var(--mun-gold)", background: soft("gold", 14) } : { borderColor: "var(--mun-line-2)", background: "var(--mun-bg)" }}
          >
            <span className="block text-[13px] font-bold leading-tight">{MOTION_RULES[k].label}</span>
            <span className="mt-1 flex items-center justify-between gap-1">
              <span className="truncate text-[11px] leading-tight" style={{ color: "var(--mun-muted)" }}>{MOTION_RULES[k].hint}</span>
              {MOTION_RULES[k].majority === "twoThirds" && <span className="shrink-0 text-[10px] font-extrabold" style={{ color: "var(--mun-red)" }}>2/3</span>}
            </span>
          </button>
        ))}
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div>
          <div className="mb-1 text-[13px] font-semibold" style={{ color: "var(--mun-muted)" }}>Кто предложил</div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setPicking((x) => !x)} aria-expanded={picking} className={`${css.tile} flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-md border px-3 text-left`} style={{ borderColor: "var(--mun-line-2)", background: "var(--mun-bg)" }}>
              {who ? <><Flag iso={who.iso} name={who.name} size="sm" /><span className="truncate font-semibold" translate="no">{who.name}</span></> : <span style={{ color: "var(--mun-faint)" }}>Не указано — нажмите, чтобы выбрать</span>}
              <I.ChevronDown size={16} className="ml-auto shrink-0" />
            </button>
            {who && <Btn size="sm" kind="ghost" onClick={() => setProposer(null)} aria-label="Сбросить">Сброс</Btn>}
          </div>
        </div>
        {f.ref === "resolution" && (
          <Field label="Документ" hint={drafts.length ? undefined : "Нет проектов — номер нового проекта укажите в поле «Номер»."}>
            <select value={refId} onChange={(e) => setRefId(e.target.value)} className={inputCls}>
              <option value="">Новый проект (номер ниже)</option>
              {drafts.map((r) => <option key={r.id} value={r.id}>{resLabel(r)}{r.stage === "wp" ? " (рабочий документ)" : ""}</option>)}
            </select>
          </Field>
        )}
        {f.ref === "amendment" && (
          <Field label="Поправка" hint={pendingAmends.length ? undefined : "Недружественных поправок, ждущих моушена, нет — внесите поправку во вкладке «Резолюции»."}>
            <select value={refId} onChange={(e) => setRefId(e.target.value)} className={inputCls}>
              <option value="">Выберите поправку</option>
              {pendingAmends.map((a) => <option key={a.id} value={a.id}>{amendLabel(s, a)}</option>)}
            </select>
          </Field>
        )}
        {picking && (
          <div className="sm:col-span-2">
            <DelegationGrid delegations={s.delegations} isOn={(d) => d.id === proposer} maxH="max-h-52" autoFocus onPick={(d) => { setProposer(d.id); setPicking(false); }} />
          </div>
        )}
        {f.topic && !(f.ref === "resolution" && refId) && (
          <Field label={kind === "draft" ? "Номер или название нового проекта" : "Тема"} hint={kind === "draft" ? "Например, DR 1.1" : kind === "mod" ? undefined : "По желанию"}>
            <input value={topic} onChange={(e) => setTopic(e.target.value)} className={inputCls} maxLength={200} placeholder={kind === "draft" ? "DR 1.1" : "Topic"} translate="no" />
          </Field>
        )}
        {f.total && (
          <Field label={kind === "suspend" ? "Перерыв, мин (0 — без таймера)" : kind === "extend" ? "Продлить на, мин" : kind === "consult" ? "Общее время, мин (до 15)" : "Общее время, мин"}>
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                value={String(totalMin)}
                onChange={(e) => setTotalMin(Math.min(180, Number(e.target.value.replace(/[^\d.]/g, "")) || 0))}
                onFocus={(e) => e.target.select()}
                inputMode="decimal"
                className={`${inputCls} !w-20 text-center font-bold`}
                aria-label="Минут"
              />
              {(TOTAL_QUICK[kind] ?? []).map((v) => (
                <button key={v} type="button" onClick={() => setTotalMin(v)} className={`${css.btn} min-h-10 rounded-md border px-2.5 text-sm font-semibold`} style={v === totalMin ? { background: "var(--mun-blue-soft)", borderColor: "var(--mun-blue)" } : { borderColor: "var(--mun-line-2)", color: "var(--mun-muted)" }}>
                  {v}
                </button>
              ))}
            </div>
          </Field>
        )}
        {f.speaker && (
          <Field label={kind === "speakingTime" ? "Время выступления в GSL, с" : "Время на оратора, с"}>
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                value={String(speakerSec)}
                onChange={(e) => setSpeakerSec(Math.min(900, Number(e.target.value.replace(/\D/g, "")) || 0))}
                onFocus={(e) => e.target.select()}
                inputMode="numeric"
                className={`${inputCls} !w-20 text-center font-bold`}
                aria-label="Секунд"
              />
              {(SPEAKER_QUICK[kind] ?? []).map((v) => (
                <button key={v} type="button" onClick={() => setSpeakerSec(v)} className={`${css.btn} min-h-10 rounded-md border px-2.5 text-sm font-semibold`} style={v === speakerSec ? { background: "var(--mun-blue-soft)", borderColor: "var(--mun-blue)" } : { borderColor: "var(--mun-line-2)", color: "var(--mun-muted)" }}>
                  {v}
                </button>
              ))}
            </div>
          </Field>
        )}
        {f.proposerPos && proposer && (
          <div>
            <div className="mb-1 text-[13px] font-semibold" style={{ color: "var(--mun-muted)" }}>Автор моушена выступает</div>
            <Seg size="sm" label="Когда выступает автор" value={pos} onChange={setPos} options={[{ value: "first", label: "Первым" }, { value: "last", label: "Последним" }, { value: "none", label: "Как все" }]} />
          </div>
        )}
      </div>

      {kind === "mod" && totalSec > 0 && speakerSec > 0 && speakerSec <= totalSec && (
        <p className="mt-3 text-sm" style={{ color: "var(--mun-muted)" }}>Вмещает {Math.floor(totalSec / speakerSec)} ораторов.</p>
      )}
      {warnings.length > 0 && !problem && (
        <ul className="mt-2 space-y-1 text-xs" style={{ color: "var(--mun-amber)" }}>{warnings.map((w) => <li key={w}>{w}</li>)}</ul>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Btn kind="gold" onClick={submit} disabled={Boolean(problem)}>
          <I.Plus size={16} /> Внести моушен
        </Btn>
        <span className="text-xs" style={{ color: problem ? "var(--mun-red)" : "var(--mun-muted)" }}>
          {problem ?? `Нужно: ${thresholdText(s, kind)}, процедурное — воздержаться нельзя`}
        </span>
      </div>
    </Panel>
  );
}

function VoteBox({ s, m, dispatch, onDone }: { s: ChairSession; m: Motion; dispatch: D; onDone: () => void }) {
  const q = quorumInfo(s);
  const [yes, setYes] = useState(0);
  const [no, setNo] = useState(0);
  const t = motionTally(s, m.kind, yes, no);
  const over = q.procedural > 0 && yes + no > q.procedural;
  return (
    <div className="mt-3 space-y-2 rounded-md border p-3" style={{ borderColor: "var(--mun-line-2)", background: "var(--mun-bg)" }}>
      <p className="text-sm font-semibold">«Кто за?» — «Кто против?» Процедурное голосование: воздержаться нельзя.</p>
      <Stepper label="За" value={yes} onChange={setYes} tone="green" />
      <Stepper label="Против" value={no} onChange={setNo} tone="red" />
      <p className="text-xs" style={{ color: over ? "var(--mun-red)" : "var(--mun-muted)" }}>
        {q.procedural > 0
          ? `Голосуют присутствующие: ${q.procedural}. Нужно ${t.needed} «за» (${thresholdText(s, m.kind)}).${over ? " Голосов больше, чем присутствующих." : ""}`
          : `Перекличка не отмечена — большинство считается от проголосовавших: нужно ${t.needed}.`}
      </p>
      <div className="flex flex-wrap gap-2">
        {q.procedural > 0 && <Btn size="sm" kind="ghost" onClick={() => { setYes(q.procedural); setNo(0); }}>Все «за»</Btn>}
        <Btn
          kind={t.passed ? "green" : "red"}
          disabled={yes + no === 0}
          onClick={() => {
            dispatch({ t: "motionVote", id: m.id, yes, no, caucusId: chairUid(8), voteId: chairUid(8) });
            onDone();
          }}
        >
          {t.passed ? "Принят" : "Отклонён"} — подтвердить
        </Btn>
        <Btn size="sm" kind="ghost" onClick={() => { dispatch({ t: "motionFloor", id: null }); onDone(); }}>Отмена</Btn>
      </div>
    </div>
  );
}

const STATUS: Record<Motion["status"], { label: string; tone: "green" | "red" | "muted" | "amber" }> = {
  pending: { label: "ждёт", tone: "muted" },
  passed: { label: "принят", tone: "green" },
  failed: { label: "отклонён", tone: "red" },
  dropped: { label: "снят", tone: "muted" },
  withdrawn: { label: "отозван", tone: "muted" },
  ruled: { label: "не по порядку", tone: "amber" },
};

function RulesTable({ s }: { s: ChairSession }) {
  const rows = MOTION_KINDS.slice().sort((a, b) => MOTION_RULES[a].rank - MOTION_RULES[b].rank);
  return (
    <div className="-mx-4 overflow-x-auto px-4">
      <table className="w-full min-w-[480px] text-sm">
        <thead>
          <tr className="text-left text-[11px] uppercase tracking-wide" style={{ color: "var(--mun-muted)" }}>
            <th className="py-1.5 pr-2 font-semibold">#</th>
            <th className="py-1.5 pr-2 font-semibold">Моушен</th>
            <th className="py-1.5 pr-2 font-semibold">Что делает</th>
            <th className="py-1.5 text-right font-semibold">Нужно</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((k) => (
            <tr key={k} className="border-t" style={{ borderColor: "var(--mun-line-2)" }}>
              <td className="py-2 pr-2 font-bold tabular-nums" style={{ color: "var(--mun-faint)" }}>{MOTION_RULES[k].rank}</td>
              <td className="py-2 pr-2 font-semibold">{MOTION_RULES[k].label}</td>
              <td className="py-2 pr-2" style={{ color: "var(--mun-muted)" }}>{MOTION_RULES[k].hint}</td>
              <td className="py-2 text-right font-bold" style={{ color: MOTION_RULES[k].majority === "twoThirds" ? "var(--mun-red)" : undefined }}>{thresholdText(s, k)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs" style={{ color: "var(--mun-muted)" }}>Кокусы одного вида: сначала дольше общее время, у moderated при равном — дольше на оратора. Все моушены процедурные.</p>
    </div>
  );
}

export default function MotionsTab({ s, dispatch }: { s: ChairSession; dispatch: D }) {
  const [voting, setVoting] = useState<string | null>(null);
  const [rules, setRules] = useState(false);
  const pending = motionOrder(s.motions);
  const decided = s.motions.filter((m) => m.status !== "pending").slice().reverse();
  const open = voting ?? s.floorMotion;
  return (
    <div className="space-y-4">
      <Panel
        title={`На рассмотрении · ${pending.length}`}
        hint="Голосуются по порядку: сначала самые разрушительные. Принятый запускает кокус или действие, остальные снимаются."
        actions={<Btn size="sm" kind={rules ? "gold" : "ghost"} onClick={() => setRules((x) => !x)} aria-expanded={rules}>Порядок и большинство</Btn>}
      >
        {rules && <div className="mb-4"><RulesTable s={s} /></div>}
        {pending.length === 0 ? (
          <p className="text-sm" style={{ color: "var(--mun-muted)" }}>Нет моушенов на рассмотрении. «Are there any points or motions on the floor?»</p>
        ) : (
          <ol className="space-y-2">
            {pending.map((m, i) => {
              const t = motionTally(s, m.kind, 0, 0);
              const subj = subject(s, m);
              const who = delegationById(s, m.proposer);
              return (
                <li key={m.id} className="rounded-md border p-3" style={{ borderColor: i === 0 ? "var(--mun-gold)" : "var(--mun-line-2)", background: i === 0 ? soft("gold", 5) : undefined }}>
                  <div className="flex flex-wrap items-start gap-2">
                    <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-sm font-extrabold" style={{ background: i === 0 ? "var(--mun-gold)" : "var(--mun-surface-2)", color: i === 0 ? "var(--mun-on-gold)" : "var(--mun-ink)" }}>{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <div className="font-bold">{MOTION_RULES[m.kind].label}{subj ? <>: <span translate="no">{subj}</span></> : null}</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm" style={{ color: "var(--mun-muted)" }}>
                        {details(s, m) && <span>{details(s, m)}</span>}
                        {who && <span className="inline-flex items-center gap-1.5"><Flag iso={who.iso} name={who.name} size="xs" /><span translate="no">{who.name}</span></span>}
                      </div>
                      <div className="mt-1 text-xs font-semibold" style={{ color: MOTION_RULES[m.kind].majority === "twoThirds" ? "var(--mun-red)" : "var(--mun-faint)" }}>
                        {thresholdText(s, m.kind)}{t.base ? ` — нужно ${t.needed} из ${t.base}` : ""}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {i === 0 ? (
                        <Btn
                          size="sm"
                          kind={open === m.id ? "soft" : "gold"}
                          onClick={() => {
                            if (open === m.id) {
                              setVoting(null);
                              dispatch({ t: "motionFloor", id: null });
                            } else {
                              setVoting(m.id);
                              dispatch({ t: "motionFloor", id: m.id });
                            }
                          }}
                          aria-expanded={open === m.id}
                        >
                          {open === m.id ? "Свернуть" : "На голосование"}
                        </Btn>
                      ) : (
                        <Tag>после №{i}</Tag>
                      )}
                      <Btn size="sm" kind="ghost" onClick={() => dispatch({ t: "motionRule", id: m.id })} title="Dilatory / out of order">Не по порядку</Btn>
                      <Btn size="sm" kind="ghost" onClick={() => dispatch({ t: "motionWithdraw", id: m.id })}>Отозван</Btn>
                    </div>
                  </div>
                  {i === 0 && open === m.id && <VoteBox s={s} m={m} dispatch={dispatch} onDone={() => setVoting(null)} />}
                </li>
              );
            })}
          </ol>
        )}
      </Panel>

      <NewMotion s={s} dispatch={dispatch} />

      {decided.length > 0 && (
        <Panel title="Решённые">
          <ul className="divide-y" style={{ borderColor: "var(--mun-line-2)" }}>
            {decided.slice(0, 60).map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                <span className="w-11 shrink-0 tabular-nums" style={{ color: "var(--mun-faint)" }}>{fmtTime(m.decidedAt ?? m.at)}</span>
                <span className="min-w-0 flex-1">
                  <b>{MOTION_RULES[m.kind].label}</b>{subject(s, m) ? <>: <span translate="no">{subject(s, m)}</span></> : null}
                  {details(s, m) && <span style={{ color: "var(--mun-muted)" }}> · {details(s, m)}</span>}
                  {m.proposer && <span style={{ color: "var(--mun-muted)" }}> · <span translate="no">{delName(s, m.proposer)}</span></span>}
                  {m.yes != null && <span style={{ color: "var(--mun-muted)" }}> · за {m.yes}, против {m.no}</span>}
                </span>
                <Tag tone={STATUS[m.status].tone}>{STATUS[m.status].label}</Tag>
                <button type="button" className="inline-flex h-11 w-11 items-center justify-center rounded-md" style={{ color: "var(--mun-faint)" }} aria-label="Удалить из списка" onClick={() => dispatch({ t: "motionRemove", id: m.id })}>
                  <I.Trash size={15} />
                </button>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}
