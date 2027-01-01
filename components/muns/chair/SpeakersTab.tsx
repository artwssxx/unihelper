"use client";

import { useMemo, useState } from "react";
import * as I from "@/components/icons";
import { caucusSpeakers, delegationById, durText, type ChairActionBody, type ChairSession, type ListName, type SpeakersList } from "@/lib/munChair";
import { Btn, DelegationGrid, Flag, IconBtn, Panel, Toggle, quickLabel } from "./ui";
import css from "./chair.module.css";

// Списки выступающих: General Speakers' List и (во время moderated caucus) его собственный список. Делегации —
// плитками с флагами: нажал — в очередь, ещё раз — из очереди. Порядок — перетаскиванием на компьютере и кнопками
// «выше/ниже» на телефоне и планшете.

type D = (a: ChairActionBody) => void;

function Queue({ s, list, name, dispatch }: { s: ChairSession; list: SpeakersList; name: ListName; dispatch: D }) {
  const [drag, setDrag] = useState<number | null>(null);
  const [over, setOver] = useState<{ i: number; after: boolean } | null>(null);
  const reset = () => {
    setDrag(null);
    setOver(null);
  };
  if (list.queue.length === 0) {
    return (
      <p className="rounded-md border border-dashed px-3 py-5 text-center text-sm" style={{ borderColor: "var(--mun-line)", color: "var(--mun-muted)" }}>
        Очередь пуста — нажимайте на флаги выше, чтобы добавить делегации.
      </p>
    );
  }
  return (
    <ol className="space-y-1.5" onDragLeave={(e) => e.currentTarget === e.target && setOver(null)}>
      {list.queue.map((id, i) => {
        const d = delegationById(s, id);
        if (!d) return null;
        const cls = [css.dragRow, drag === i ? css.dragging : "", over?.i === i ? (over.after ? css.dropAfter : css.dropBefore) : ""].join(" ");
        return (
          <li
            key={`${id}-${i}`}
            draggable
            onDragStart={(e) => {
              setDrag(i);
              e.dataTransfer.effectAllowed = "move";
              e.dataTransfer.setData("text/plain", String(i));
            }}
            onDragOver={(e) => {
              if (drag === null) return;
              e.preventDefault();
              const r = e.currentTarget.getBoundingClientRect();
              const after = e.clientY > r.top + r.height / 2;
              if (over?.i !== i || over.after !== after) setOver({ i, after });
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (drag !== null && over) {
                let to = over.after ? over.i + 1 : over.i;
                if (drag < to) to -= 1;
                if (to !== drag) dispatch({ t: "queueMoveTo", list: name, from: drag, to });
              }
              reset();
            }}
            onDragEnd={reset}
            className={`flex items-center gap-2 rounded-md border px-2 py-1 ${cls}`}
            style={{ borderColor: "var(--mun-line-2)", background: i === 0 ? "var(--mun-blue-soft)" : "var(--mun-bg)" }}
          >
            <I.Menu size={16} className={css.grip} />
            <span className="w-6 text-center text-sm font-bold tabular-nums" style={{ color: "var(--mun-muted)" }}>{i + 1}</span>
            <Flag iso={d.iso} name={d.name} size="md" />
            <span className="min-w-0 flex-1 truncate font-semibold" translate="no">{d.name}</span>
            {name === "caucus" && s.caucus?.proposer === d.id && s.caucus.proposerPos !== "none" && (
              <span className="hidden text-[11px] font-bold uppercase sm:inline" style={{ color: "var(--mun-faint)" }}>автор</span>
            )}
            <IconBtn label="Выше" onClick={() => dispatch({ t: "queueMove", list: name, index: i, dir: -1 })} disabled={i === 0}><I.ChevronUp size={16} /></IconBtn>
            <IconBtn label="Ниже" onClick={() => dispatch({ t: "queueMove", list: name, index: i, dir: 1 })} disabled={i === list.queue.length - 1}><I.ChevronDown size={16} /></IconBtn>
            <IconBtn label={`Убрать ${d.name} из очереди`} onClick={() => dispatch({ t: "queueRemove", list: name, index: i })}><I.Close size={16} /></IconBtn>
          </li>
        );
      })}
    </ol>
  );
}

function QueueEditor({ s, list, name, dispatch }: { s: ChairSession; list: SpeakersList; name: ListName; dispatch: D }) {
  const inQueue = useMemo(() => new Set(list.queue), [list.queue]);
  const onFloor = list.floor?.delegationId;
  return (
    <div className="space-y-4">
      <div>
        <div className="mb-1.5 text-[13px] font-semibold" style={{ color: "var(--mun-muted)" }}>Нажмите на делегацию — в очередь или из очереди</div>
        <DelegationGrid
          delegations={s.delegations}
          empty="Сначала добавьте делегации во вкладке «Перекличка»."
          cols="grid-cols-2 sm:grid-cols-3 xl:grid-cols-4"
          isOn={(d) => inQueue.has(d.id)}
          note={(d) => (inQueue.has(d.id) ? <span className="text-xs font-bold tabular-nums" style={{ color: "var(--mun-gold)" }}>{list.queue.indexOf(d.id) + 1}</span> : d.id === onFloor ? <I.Mic size={14} color="var(--mun-gold)" /> : null)}
          onPick={(d) => (inQueue.has(d.id) ? dispatch({ t: "queueRemove", list: name, index: list.queue.indexOf(d.id) }) : dispatch({ t: "queueAdd", list: name, delegationId: d.id }))}
        />
      </div>
      <div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className="text-[13px] font-semibold" style={{ color: "var(--mun-muted)" }}>
            Очередь · {list.queue.length}
            <span className="hidden lg:inline"> — перетаскивайте строки, чтобы поменять порядок</span>
          </span>
          {list.queue.length > 0 && (
            <Btn size="sm" kind="ghost" onClick={() => window.confirm("Очистить очередь?") && dispatch({ t: "queueClear", list: name })}>
              Очистить
            </Btn>
          )}
        </div>
        <Queue s={s} list={list} name={name} dispatch={dispatch} />
      </div>
    </div>
  );
}

const SPEECH_QUICK = [30, 45, 60, 90, 120];

export default function SpeakersTab({ s, dispatch }: { s: ChairSession; dispatch: D }) {
  const caucus = s.caucus && !s.caucus.ended && s.caucus.kind === "mod" && s.mode === "caucus" ? s.caucus : null;
  const sec = s.settings.speechSec;
  const c = caucus ? caucusSpeakers(s, caucus) : null;
  return (
    <div className="space-y-4">
      {caucus && c && (
        <Panel
          title={<span>Moderated caucus{caucus.topic ? <>: <span translate="no">{caucus.topic}</span></> : null}</span>}
          hint={`${durText(caucus.totalMs / 1000)}, по ${durText(caucus.speakerMs / 1000)} на оратора · выступили ${c.spoke} из ${c.max}${caucus.proposerPos === "last" ? " · автор выступает последним" : ""}`}
        >
          {listFull(caucus.list.queue.length + c.spoke, c.max) && (
            <p className="mb-3 rounded-md px-3 py-2 text-sm" style={{ background: "var(--mun-blue-soft)" }}>
              В очереди уже столько, сколько вмещает кокус ({c.max} ораторов). Остальные не успеют — или продлите кокус.
            </p>
          )}
          <QueueEditor s={s} list={caucus.list} name="caucus" dispatch={dispatch} />
        </Panel>
      )}
      <Panel
        title="General Speakers' List"
        hint={caucus ? "Продолжится после кокуса. Очередь можно готовить уже сейчас." : "Общий список выступающих. Слово — кнопкой «Следующий» на панели таймера или клавишей N."}
      >
        <div className="mb-4 space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[13px] font-semibold" style={{ color: "var(--mun-muted)" }}>Время выступления</span>
            {SPEECH_QUICK.map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => dispatch({ t: "settings", patch: { speechSec: v } })}
                className={`${css.btn} min-h-10 rounded-md border px-3 text-sm font-semibold`}
                style={v === sec ? { background: "var(--mun-gold)", color: "var(--mun-on-gold)", borderColor: "var(--mun-gold)" } : { borderColor: "var(--mun-line-2)", color: "var(--mun-muted)" }}
              >
                {quickLabel(v)}
              </button>
            ))}
            <label className="inline-flex min-h-10 items-center gap-1 rounded-md border px-2 text-sm" style={{ borderColor: "var(--mun-line-2)", color: "var(--mun-muted)" }}>
              <span className="sr-only">Своё время выступления, секунд</span>
              <input
                key={sec}
                defaultValue={sec}
                inputMode="numeric"
                className="w-12 bg-transparent text-center font-semibold outline-none"
                style={{ color: "var(--mun-ink)" }}
                onBlur={(e) => {
                  const v = Number(e.target.value.replace(/\D/g, ""));
                  if (v > 0 && v !== sec) dispatch({ t: "settings", patch: { speechSec: v } });
                }}
                onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
              />
              с
            </label>
          </div>
          <div className="grid gap-x-4 sm:grid-cols-2">
            <Toggle checked={s.settings.autoStart} onChange={(v) => dispatch({ t: "settings", patch: { autoStart: v } })} label="Таймер стартует сам" hint="«Следующий» сразу запускает время оратора" />
            <Toggle checked={s.settings.autoNext} onChange={(v) => dispatch({ t: "settings", patch: { autoNext: v } })} label="Автопереход" hint="время вышло — через 2 секунды слово следующему" />
          </div>
        </div>
        <QueueEditor s={s} list={s.gsl} name="gsl" dispatch={dispatch} />
      </Panel>
    </div>
  );
}

const listFull = (planned: number, max: number) => max > 0 && planned >= max;
