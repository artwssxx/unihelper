"use client";

import { useState } from "react";
import * as I from "@/components/icons";
import {
  MAJORITY_LABEL, MOTION_FIELDS, MOTION_HINT, MOTION_KINDS, MOTION_LABEL, MOTION_MAJORITY, delName, durText, motionOrder, motionTally, quorumInfo,
  type ChairActionBody, type ChairSession, type Motion, type MotionKind,
} from "@/lib/munChair";
import { chairUid } from "./useChairSession";
import { Btn, Field, Panel, Stepper, Tag, fmtTime, inputCls, soft } from "./ui";

// Моушены: внести (вид, кто предложил, время, тема), список на рассмотрении в порядке «разрушительности»,
// голосование «за / против» с нужным большинством. Принятый кокус сразу становится текущим со своим таймером.

type D = (a: ChairActionBody) => void;

const TOTAL_QUICK: Record<string, number[]> = { mod: [5, 10, 15, 20], unmod: [5, 10, 15, 20], extend: [2, 5, 10], suspend: [5, 10, 15, 30] };
const SPEAKER_QUICK = [30, 45, 60, 90];

function details(s: ChairSession, m: Motion): string {
  const p: string[] = [];
  if (m.kind === "mod") p.push(`${durText(m.totalSec)}, по ${durText(m.speakerSec)} на оратора (${Math.floor(m.totalSec / Math.max(1, m.speakerSec))} ораторов)`);
  else if (m.kind === "speakingTime") p.push(durText(m.speakerSec));
  else if (MOTION_FIELDS[m.kind].total && m.totalSec > 0) p.push(durText(m.totalSec));
  if (m.proposer) p.push(delName(s, m.proposer));
  return p.join(" · ");
}

function NewMotion({ s, dispatch }: { s: ChairSession; dispatch: D }) {
  const [kind, setKind] = useState<MotionKind>("mod");
  const [proposer, setProposer] = useState("");
  const [totalMin, setTotalMin] = useState(10);
  const [speakerSec, setSpeakerSec] = useState(60);
  const [topic, setTopic] = useState("");
  const f = MOTION_FIELDS[kind];
  const present = s.delegations.filter((d) => d.attendance !== "absent");
  const others = s.delegations.filter((d) => d.attendance === "absent");
  const bad = kind === "mod" && speakerSec > totalMin * 60 ? "Время на оратора больше общего времени." : (f.total && kind !== "suspend" && totalMin <= 0) ? "Укажите время." : null;

  const submit = () => {
    if (bad) return;
    dispatch({ t: "motionAdd", id: chairUid(8), kind, proposer: proposer || null, totalSec: Math.round(totalMin * 60), speakerSec, topic });
    setTopic("");
    setProposer("");
  };

  return (
    <Panel title="Новый моушен" hint="Внесите все моушены, которые прозвучали, — пульт сам расставит их по порядку рассмотрения.">
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {MOTION_KINDS.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setKind(k)}
            aria-pressed={kind === k}
            className="min-h-12 rounded-md border px-2 py-1.5 text-left"
            style={kind === k ? { borderColor: "var(--mun-gold)", background: soft("gold", 14) } : { borderColor: "var(--mun-line-2)", background: "var(--mun-bg)" }}
          >
            <span className="block text-[13px] font-bold leading-tight">{MOTION_LABEL[k]}</span>
            <span className="block text-[11px] leading-tight" style={{ color: "var(--mun-muted)" }}>{MOTION_HINT[k]}</span>
          </button>
        ))}
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Field label="Кто предложил">
          <select value={proposer} onChange={(e) => setProposer(e.target.value)} className={inputCls}>
            <option value="">Не указано</option>
            {present.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            {others.length > 0 && (
              <optgroup label="Отсутствуют">
                {others.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </optgroup>
            )}
          </select>
        </Field>
        {f.topic && (
          <Field label={kind === "draft" ? "Название проекта" : "Тема"} hint={kind === "draft" ? "Например, DR 1.1" : kind === "unmod" ? "По желанию" : undefined}>
            <input value={topic} onChange={(e) => setTopic(e.target.value)} className={inputCls} maxLength={200} placeholder={kind === "draft" ? "Draft Resolution 1.1" : "Topic"} translate="no" />
          </Field>
        )}
        {f.total && (
          <Field label={kind === "suspend" ? "Длительность перерыва, мин (0 — без таймера)" : kind === "extend" ? "Продлить на, мин" : "Общее время, мин"}>
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                value={String(totalMin)}
                onChange={(e) => setTotalMin(Math.min(180, Number(e.target.value.replace(/\D/g, "")) || 0))}
                inputMode="numeric"
                className={`${inputCls} !w-20 text-center font-bold`}
                aria-label="Минут"
              />
              {(TOTAL_QUICK[kind] ?? []).map((v) => (
                <button key={v} type="button" onClick={() => setTotalMin(v)} className="min-h-10 rounded-md border px-2.5 text-sm font-semibold" style={v === totalMin ? { background: "var(--mun-blue-soft)", borderColor: "var(--mun-blue)" } : { borderColor: "var(--mun-line-2)", color: "var(--mun-muted)" }}>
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
                inputMode="numeric"
                className={`${inputCls} !w-20 text-center font-bold`}
                aria-label="Секунд"
              />
              {SPEAKER_QUICK.map((v) => (
                <button key={v} type="button" onClick={() => setSpeakerSec(v)} className="min-h-10 rounded-md border px-2.5 text-sm font-semibold" style={v === speakerSec ? { background: "var(--mun-blue-soft)", borderColor: "var(--mun-blue)" } : { borderColor: "var(--mun-line-2)", color: "var(--mun-muted)" }}>
                  {v}
                </button>
              ))}
            </div>
          </Field>
        )}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Btn kind="gold" onClick={submit} disabled={Boolean(bad)}>
          <I.Plus size={16} /> Внести моушен
        </Btn>
        <span className="text-xs" style={{ color: bad ? "var(--mun-red)" : "var(--mun-muted)" }}>
          {bad ?? `Нужно: ${MAJORITY_LABEL[MOTION_MAJORITY[kind]]}`}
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
      <Stepper label="За" value={yes} onChange={setYes} tone="green" />
      <Stepper label="Против" value={no} onChange={setNo} tone="red" />
      <p className="text-xs" style={{ color: over ? "var(--mun-red)" : "var(--mun-muted)" }}>
        {q.procedural > 0
          ? `Голосуют присутствующие: ${q.procedural}. Нужно ${t.needed} «за» (${MAJORITY_LABEL[MOTION_MAJORITY[m.kind]]}), воздержаться нельзя.${over ? " Голосов больше, чем присутствующих." : ""}`
          : `Перекличка не отмечена — большинство считается от проголосовавших: нужно ${t.needed}.`}
      </p>
      <div className="flex flex-wrap gap-2">
        {q.procedural > 0 && <Btn size="sm" kind="ghost" onClick={() => { setYes(q.procedural); setNo(0); }}>Все «за»</Btn>}
        <Btn
          kind={t.passed ? "green" : "red"}
          disabled={yes + no === 0}
          onClick={() => {
            dispatch({ t: "motionVote", id: m.id, yes, no, caucusId: chairUid(8) });
            onDone();
          }}
        >
          {t.passed ? "Принят" : "Отклонён"} — подтвердить
        </Btn>
      </div>
    </div>
  );
}

const STATUS: Record<Motion["status"], { label: string; tone: "green" | "red" | "muted" }> = {
  pending: { label: "ждёт", tone: "muted" },
  passed: { label: "принят", tone: "green" },
  failed: { label: "отклонён", tone: "red" },
  dropped: { label: "снят (принят другой)", tone: "muted" },
  withdrawn: { label: "отозван", tone: "muted" },
};

export default function MotionsTab({ s, dispatch }: { s: ChairSession; dispatch: D }) {
  const [voting, setVoting] = useState<string | null>(null);
  const pending = motionOrder(s.motions);
  const decided = s.motions.filter((m) => m.status !== "pending").slice().reverse();
  return (
    <div className="space-y-4">
      <NewMotion s={s} dispatch={dispatch} />

      <Panel title={`На рассмотрении (${pending.length})`} hint="Голосуются по порядку: сначала самые разрушительные (закрыть заседание, перерыв, закрыть дебаты…), у кокусов — сначала дольше.">
        {pending.length === 0 ? (
          <p className="text-sm" style={{ color: "var(--mun-muted)" }}>Нет моушенов на рассмотрении.</p>
        ) : (
          <ol className="space-y-2">
            {pending.map((m, i) => {
              const t = motionTally(s, m.kind, 0, 0);
              return (
                <li key={m.id} className="rounded-md border p-3" style={{ borderColor: i === 0 ? "var(--mun-gold)" : "var(--mun-line-2)" }}>
                  <div className="flex flex-wrap items-start gap-2">
                    <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-xs font-bold" style={{ background: i === 0 ? "var(--mun-gold)" : "var(--mun-surface-2)", color: i === 0 ? "var(--mun-on-gold)" : "var(--mun-ink)" }}>{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <div className="font-bold">{MOTION_LABEL[m.kind]}{m.topic ? <>: <span translate="no">{m.topic}</span></> : null}</div>
                      <div className="text-sm" style={{ color: "var(--mun-muted)" }}><span translate="no">{details(s, m)}</span></div>
                      <div className="mt-1 text-xs" style={{ color: "var(--mun-faint)" }}>
                        {MAJORITY_LABEL[MOTION_MAJORITY[m.kind]]}{t.base ? ` — нужно ${t.needed} из ${t.base}` : ""}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Btn size="sm" kind={voting === m.id ? "soft" : "gold"} onClick={() => setVoting(voting === m.id ? null : m.id)} aria-expanded={voting === m.id}>
                        {voting === m.id ? "Отмена" : "Голосовать"}
                      </Btn>
                      <Btn size="sm" kind="ghost" onClick={() => dispatch({ t: "motionWithdraw", id: m.id })}>Отозвать</Btn>
                    </div>
                  </div>
                  {voting === m.id && <VoteBox s={s} m={m} dispatch={dispatch} onDone={() => setVoting(null)} />}
                </li>
              );
            })}
          </ol>
        )}
      </Panel>

      {decided.length > 0 && (
        <Panel title="Решённые">
          <ul className="divide-y" style={{ borderColor: "var(--mun-line-2)" }}>
            {decided.slice(0, 40).map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-2 py-2 text-sm" style={{ borderColor: "var(--mun-line-2)" }}>
                <span className="w-11 shrink-0 tabular-nums" style={{ color: "var(--mun-faint)" }}>{fmtTime(m.decidedAt ?? m.at)}</span>
                <span className="min-w-0 flex-1">
                  <b>{MOTION_LABEL[m.kind]}</b>{m.topic ? <>: <span translate="no">{m.topic}</span></> : null}
                  <span style={{ color: "var(--mun-muted)" }}> · <span translate="no">{details(s, m)}</span></span>
                  {m.yes != null && <span style={{ color: "var(--mun-muted)" }}> · за {m.yes}, против {m.no}</span>}
                </span>
                <Tag tone={STATUS[m.status].tone}>{STATUS[m.status].label}</Tag>
                <button type="button" className="inline-flex h-10 w-10 items-center justify-center rounded-md" style={{ color: "var(--mun-faint)" }} aria-label="Удалить из списка" onClick={() => dispatch({ t: "motionRemove", id: m.id })}>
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
