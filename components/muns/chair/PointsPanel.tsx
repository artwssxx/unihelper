"use client";

import { useState } from "react";
import * as I from "@/components/icons";
import { LOG_LABEL, delName, delegationById, poiAllowed, replyOutOfOrder, type ChairActionBody, type ChairSession, type LogKind } from "@/lib/munChair";
import { chairUid } from "./useChairSession";
import { Btn, DelegationGrid, Flag, Panel, inputCls, quickLabel, soft } from "./ui";
import css from "./chair.module.css";

// Points и right of reply одним нажатием: кто поднял point of order / personal privilege / parliamentary inquiry
// (в журнал и статистику), вопрос оратору (только когда можно — после уступки времени на вопросы или в moderated
// caucus) и right of reply: кто просит, на чьё выступление, сколько времени, предоставить или отклонить.
// Ответ на right of reply — не по порядку: пульт предупредит и не даст слово.

type D = (a: ChairActionBody) => void;
type Mode = null | "order" | "privilege" | "inquiry" | "information" | "reply";

const POINTS: { kind: Exclude<Mode, null | "reply">; short: string; hint: string }[] = [
  { kind: "order", short: "Point of order", hint: "нарушение процедуры" },
  { kind: "privilege", short: "Personal privilege", hint: "не слышно, душно, личный дискомфорт" },
  { kind: "inquiry", short: "Parliamentary inquiry", hint: "вопрос председателю о процедуре" },
  { kind: "information", short: "Information (POI)", hint: "вопрос оратору" },
];

/** Последний выступавший (кроме ответа на ответ) — по умолчанию «на чьё выступление» right of reply. */
function lastSpeaker(s: ChairSession): string | null {
  const x = s.speeches.at(-1);
  return x ? x.delegationId : null;
}

export default function PointsPanel({ s, dispatch }: { s: ChairSession; dispatch: D }) {
  const [mode, setMode] = useState<Mode>(null);
  const [text, setText] = useState("");
  const [who, setWho] = useState<string | null>(null);
  const [against, setAgainst] = useState<string>("");
  const [sec, setSec] = useState(s.settings.replySec);
  const present = s.delegations.filter((d) => d.attendance !== "absent");
  const poiOk = poiAllowed(s);
  const lastLog = [...s.log].reverse().find((l) => ["order", "privilege", "inquiry", "information", "reply"].includes(l.kind));

  const close = () => {
    setMode(null);
    setText("");
    setWho(null);
  };
  const pick = (m: Mode) => {
    if (mode === m) return close();
    setMode(m);
    setText("");
    setWho(null);
    if (m === "reply") {
      setAgainst(lastSpeaker(s) ?? "");
      setSec(s.settings.replySec);
    }
  };
  const outOfOrder = mode === "reply" && against ? replyOutOfOrder(s, against) : false;

  return (
    <Panel title="Points и right of reply" hint={lastLog ? <>Последнее: {LOG_LABEL[lastLog.kind as LogKind]}{lastLog.delegationId ? <> — <span translate="no">{delName(s, lastLog.delegationId)}</span></> : null}</> : "Отметьте, кто поднял point, — он попадёт в журнал и статистику."}>
      <div className="grid grid-cols-2 gap-1.5">
        {POINTS.map((p) => {
          const disabled = p.kind === "information" && !poiOk;
          return (
            <button
              key={p.kind}
              type="button"
              disabled={disabled}
              onClick={() => pick(p.kind)}
              aria-pressed={mode === p.kind}
              title={disabled ? "Вопросы оратору — только после уступки времени на вопросы или в moderated caucus" : undefined}
              className={`${css.tile} flex min-h-12 flex-col justify-center rounded-md border px-2.5 py-1 text-left disabled:opacity-35`}
              style={mode === p.kind ? { borderColor: "var(--mun-gold)", background: soft("gold", 12) } : { borderColor: "var(--mun-line-2)", background: "var(--mun-bg)" }}
            >
              <span className="text-[13px] font-bold leading-tight">{p.short}</span>
              <span className="text-[11px] leading-tight" style={{ color: "var(--mun-muted)" }}>{p.hint}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => pick("reply")}
          aria-pressed={mode === "reply"}
          className={`${css.tile} col-span-2 flex min-h-12 items-center justify-between gap-2 rounded-md border px-2.5 py-1 text-left`}
          style={mode === "reply" ? { borderColor: "var(--mun-gold)", background: soft("gold", 12) } : { borderColor: "var(--mun-line-2)", background: "var(--mun-bg)" }}
        >
          <span>
            <span className="block text-[13px] font-bold leading-tight">Right of reply</span>
            <span className="block text-[11px] leading-tight" style={{ color: "var(--mun-muted)" }}>задели честь делегации — ответ по решению председателя</span>
          </span>
          <I.ChevronDown size={16} />
        </button>
      </div>

      {mode && mode !== "reply" && (
        <div className="mt-3 space-y-2">
          {mode !== "information" && (
            <input value={text} onChange={(e) => setText(e.target.value)} className={inputCls} maxLength={400} placeholder="Суть — по желанию (well taken, not well taken…)" translate="no" aria-label="Суть" />
          )}
          <div className="text-[13px] font-semibold" style={{ color: "var(--mun-muted)" }}>{mode === "information" ? "Кто задаёт вопрос" : "Кто поднял"} — нажмите, и запись появится в журнале</div>
          <DelegationGrid
            delegations={mode === "information" ? present.filter((d) => d.id !== (s.mode === "caucus" ? s.caucus?.list.floor?.delegationId : s.gsl.floor?.delegationId)) : present}
            maxH="max-h-56"
            onPick={(d) => {
              if (mode === "information") dispatch({ t: "poiAsk", id: chairUid(8), delegationId: d.id });
              else dispatch({ t: "log", id: chairUid(8), kind: mode, delegationId: d.id, text });
              close();
            }}
          />
        </div>
      )}

      {mode === "reply" && (
        <div className="mt-3 space-y-3">
          <div>
            <div className="mb-1.5 text-[13px] font-semibold" style={{ color: "var(--mun-muted)" }}>Кто просит</div>
            {who ? (
              <div className="flex items-center gap-2">
                <Flag iso={delegationById(s, who)?.iso ?? null} name={delName(s, who)} size="md" />
                <b className="min-w-0 flex-1 truncate" translate="no">{delName(s, who)}</b>
                <Btn size="sm" kind="ghost" onClick={() => setWho(null)}>Другая</Btn>
              </div>
            ) : (
              <DelegationGrid delegations={present} maxH="max-h-48" onPick={(d) => { setWho(d.id); if (d.id === against) setAgainst(""); }} />
            )}
          </div>
          {who && (
            <>
              <label className="block">
                <span className="mb-1 block text-[13px] font-semibold" style={{ color: "var(--mun-muted)" }}>На чьё выступление</span>
                <select value={against} onChange={(e) => setAgainst(e.target.value)} className={inputCls}>
                  <option value="">Не указано</option>
                  {s.delegations.filter((d) => d.id !== who).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[13px] font-semibold" style={{ color: "var(--mun-muted)" }}>Время:</span>
                {[15, 30, 45, 60].map((v) => (
                  <button key={v} type="button" onClick={() => setSec(v)} className={`${css.btn} min-h-10 rounded-md border px-3 text-sm font-semibold`} style={v === sec ? { background: "var(--mun-blue-soft)", borderColor: "var(--mun-blue)" } : { borderColor: "var(--mun-line-2)", color: "var(--mun-muted)" }}>
                    {quickLabel(v)}
                  </button>
                ))}
              </div>
              {outOfOrder && (
                <p className="rounded-md border px-3 py-2 text-sm" style={{ borderColor: soft("red", 50), background: soft("red", 10) }}>
                  <b>Не по порядку.</b> Последнее выступление <span translate="no">{delName(s, against)}</span> — само right of reply, а ответ на ответ не допускается.
                </p>
              )}
              {s.reply && <p className="text-sm" style={{ color: "var(--mun-amber)" }}>Сейчас уже идёт right of reply — дождитесь конца.</p>}
              <div className="flex flex-wrap gap-2">
                <Btn
                  kind="gold"
                  disabled={Boolean(s.reply) || outOfOrder}
                  onClick={() => {
                    dispatch({ t: "reply", id: chairUid(8), delegationId: who, against: against || null, grant: true, sec });
                    close();
                  }}
                >
                  Предоставить
                </Btn>
                <Btn
                  kind="danger"
                  onClick={() => {
                    dispatch({ t: "reply", id: chairUid(8), delegationId: who, against: against || null, grant: false });
                    close();
                  }}
                >
                  Отклонить
                </Btn>
                {outOfOrder && (
                  <Btn kind="ghost" onClick={() => { dispatch({ t: "reply", id: chairUid(8), delegationId: who, against: against || null, grant: true, sec }); close(); }}>
                    Записать как не по порядку
                  </Btn>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </Panel>
  );
}
