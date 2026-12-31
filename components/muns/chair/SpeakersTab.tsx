"use client";

import { useMemo, useState } from "react";
import * as I from "@/components/icons";
import { caucusSpeakers, delegationById, durText, type ChairActionBody, type ChairSession, type ListName, type SpeakersList } from "@/lib/munChair";
import { Btn, IconBtn, IsoBadge, Panel, inputCls } from "./ui";

// Списки выступающих: General Speakers' List и (во время moderated caucus) его собственный список.
// Делегации — плитками: нажал — в очередь, ещё раз — из очереди. Порядок — стрелками.

type D = (a: ChairActionBody) => void;

function QueueEditor({ s, list, name, dispatch }: { s: ChairSession; list: SpeakersList; name: ListName; dispatch: D }) {
  const [q, setQ] = useState("");
  const inQueue = useMemo(() => new Set(list.queue), [list.queue]);
  const tiles = useMemo(() => {
    const k = q.trim().toLowerCase();
    return s.delegations
      .filter((d) => !k || d.name.toLowerCase().includes(k) || (d.iso ?? "").toLowerCase() === k)
      .sort((a, b) => Number(a.attendance === "absent") - Number(b.attendance === "absent"));
  }, [s.delegations, q]);

  return (
    <div className="space-y-3">
      <div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className="text-[13px] font-semibold" style={{ color: "var(--mun-muted)" }}>Добавить в очередь — нажмите на делегацию</span>
        </div>
        {s.delegations.length > 12 && (
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Найти делегацию" aria-label="Найти делегацию" className={`${inputCls} mb-2`} translate="no" />
        )}
        {s.delegations.length === 0 ? (
          <p className="text-sm" style={{ color: "var(--mun-muted)" }}>Сначала добавьте делегации во вкладке «Перекличка».</p>
        ) : (
          <div className="grid max-h-72 grid-cols-2 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-3">
            {tiles.map((d) => {
              const on = inQueue.has(d.id);
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => (on ? dispatch({ t: "queueRemove", list: name, index: list.queue.indexOf(d.id) }) : dispatch({ t: "queueAdd", list: name, delegationId: d.id }))}
                  aria-pressed={on}
                  className="flex min-h-10 items-center gap-2 rounded-md border px-2 text-left text-sm"
                  style={{
                    borderColor: on ? "var(--mun-gold)" : "var(--mun-line-2)",
                    background: on ? "var(--mun-blue-soft)" : "var(--mun-bg)",
                    opacity: d.attendance === "absent" ? 0.55 : 1,
                  }}
                >
                  <IsoBadge iso={d.iso} name={d.name} size="sm" />
                  <span className="min-w-0 flex-1 truncate font-semibold" translate="no">{d.name}</span>
                  {on ? <I.Check size={15} /> : null}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className="text-[13px] font-semibold" style={{ color: "var(--mun-muted)" }}>Очередь ({list.queue.length})</span>
          {list.queue.length > 0 && (
            <Btn size="sm" kind="ghost" onClick={() => window.confirm("Очистить очередь?") && dispatch({ t: "queueClear", list: name })}>
              Очистить
            </Btn>
          )}
        </div>
        {list.queue.length === 0 ? (
          <p className="rounded-md border border-dashed px-3 py-4 text-center text-sm" style={{ borderColor: "var(--mun-line-2)", color: "var(--mun-muted)" }}>
            Очередь пуста
          </p>
        ) : (
          <ol className="space-y-1.5">
            {list.queue.map((id, i) => {
              const d = delegationById(s, id);
              if (!d) return null;
              return (
                <li key={`${id}-${i}`} className="flex items-center gap-2 rounded-md border px-2 py-1" style={{ borderColor: "var(--mun-line-2)", background: i === 0 ? "var(--mun-blue-soft)" : "var(--mun-bg)" }}>
                  <span className="w-6 text-center text-sm font-bold tabular-nums" style={{ color: "var(--mun-muted)" }}>{i + 1}</span>
                  <IsoBadge iso={d.iso} name={d.name} size="sm" />
                  <span className="min-w-0 flex-1 truncate font-semibold" translate="no">{d.name}</span>
                  <IconBtn label="Выше" onClick={() => dispatch({ t: "queueMove", list: name, index: i, dir: -1 })} disabled={i === 0}><I.ChevronUp size={16} /></IconBtn>
                  <IconBtn label="Ниже" onClick={() => dispatch({ t: "queueMove", list: name, index: i, dir: 1 })} disabled={i === list.queue.length - 1}><I.ChevronDown size={16} /></IconBtn>
                  <IconBtn label={`Убрать ${d.name} из очереди`} onClick={() => dispatch({ t: "queueRemove", list: name, index: i })}><I.Close size={16} /></IconBtn>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </div>
  );
}

const SPEECH_QUICK = [45, 60, 90, 120];

export default function SpeakersTab({ s, dispatch }: { s: ChairSession; dispatch: D }) {
  const caucus = s.caucus && !s.caucus.ended && s.caucus.kind === "mod" && s.mode === "caucus" ? s.caucus : null;
  const sec = s.settings.speechSec;
  return (
    <div className="space-y-4">
      {caucus && (
        <Panel
          title={<span>Moderated caucus{caucus.topic ? <>: <span translate="no">{caucus.topic}</span></> : null}</span>}
          hint={`${durText(caucus.totalMs / 1000)}, по ${durText(caucus.speakerMs / 1000)} на оратора · выступили ${caucusSpeakers(s, caucus).spoke} из ${caucusSpeakers(s, caucus).max}`}
        >
          <QueueEditor s={s} list={caucus.list} name="caucus" dispatch={dispatch} />
        </Panel>
      )}
      <Panel
        title="General Speakers' List"
        hint={caucus ? "Продолжится после кокуса. Очередь можно готовить уже сейчас." : "Общий список выступающих. Слово — кнопкой «Следующий» на панели таймера."}
      >
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <span className="text-[13px] font-semibold" style={{ color: "var(--mun-muted)" }}>Время выступления</span>
          {SPEECH_QUICK.map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => dispatch({ t: "settings", patch: { speechSec: v } })}
              className="min-h-10 rounded-md border px-3 text-sm font-semibold"
              style={v === sec ? { background: "var(--mun-gold)", color: "var(--mun-on-gold)", borderColor: "var(--mun-gold)" } : { borderColor: "var(--mun-line-2)", color: "var(--mun-muted)" }}
            >
              {v < 60 ? `${v} с` : v % 60 ? `${Math.floor(v / 60)}:${String(v % 60).padStart(2, "0")}` : `${v / 60} мин`}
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
        <QueueEditor s={s} list={s.gsl} name="gsl" dispatch={dispatch} />
      </Panel>
    </div>
  );
}
