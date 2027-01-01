"use client";

import { useState } from "react";
import * as I from "@/components/icons";
import { LOG_LABEL, MANUAL_LOG_KINDS, REMOVABLE_LOG_KINDS, delName, delegationById, type ChairActionBody, type ChairSession, type LogKind } from "@/lib/munChair";
import { chairUid } from "./useChairSession";
import { Btn, Field, Flag, Panel, Tag, fmtTime, inputCls, type Tone } from "./ui";

// Журнал заседания: points of order / privilege / inquiry и заметки — руками (быстрее — панелью «Points»);
// вопросы (POI), right of reply, перекличка, моушены, голосования, документы и уступки времени пишутся сами.

type D = (a: ChairActionBody) => void;

const TONE: Partial<Record<LogKind, Tone>> = {
  order: "red", privilege: "amber", inquiry: "blue", information: "blue", reply: "amber", motion: "gold", vote: "green", roll: "green", doc: "gold",
};
const FILTERS: { id: "all" | "points" | "motions" | "docs"; label: string; kinds?: LogKind[] }[] = [
  { id: "all", label: "Всё" },
  { id: "points", label: "Points и reply", kinds: ["order", "privilege", "inquiry", "information", "reply", "note"] },
  { id: "motions", label: "Моушены и голосования", kinds: ["motion", "vote", "roll"] },
  { id: "docs", label: "Документы", kinds: ["doc"] },
];

export default function JournalTab({ s, dispatch }: { s: ChairSession; dispatch: D }) {
  const [kind, setKind] = useState<LogKind>("note");
  const [who, setWho] = useState("");
  const [text, setText] = useState("");
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("all");
  const kinds = FILTERS.find((f) => f.id === filter)?.kinds;
  const items = s.log.filter((l) => !kinds || kinds.includes(l.kind)).slice().reverse();

  return (
    <div className="space-y-4">
      <Panel title="Записать в журнал" hint="Point of information и right of reply — в панели «Points и right of reply»: там же проверяются правила.">
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (kind === "note" && !text.trim()) return;
            dispatch({ t: "log", id: chairUid(8), kind, delegationId: who || null, text });
            setText("");
          }}
        >
          <div className="flex flex-wrap gap-1.5">
            {MANUAL_LOG_KINDS.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setKind(k)}
                aria-pressed={kind === k}
                className="min-h-11 rounded-md border px-3 text-sm font-semibold"
                style={kind === k ? { background: "var(--mun-gold)", color: "var(--mun-on-gold)", borderColor: "var(--mun-gold)" } : { borderColor: "var(--mun-line-2)", color: "var(--mun-muted)" }}
              >
                {LOG_LABEL[k]}
              </button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-[minmax(0,14rem)_1fr]">
            <Field label="Делегация">
              <select value={who} onChange={(e) => setWho(e.target.value)} className={inputCls}>
                <option value="">Не указана</option>
                {s.delegations.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </Field>
            <Field label={kind === "note" ? "Заметка" : "Суть (по желанию)"}>
              <input value={text} onChange={(e) => setText(e.target.value)} className={inputCls} maxLength={400} placeholder={kind === "note" ? "Что записать" : "Например, well taken"} translate="no" />
            </Field>
          </div>
          <Btn kind="gold" type="submit" disabled={kind === "note" && !text.trim()}>
            <I.Note size={16} /> Записать
          </Btn>
        </form>
      </Panel>

      <Panel
        title={`Журнал · ${s.log.length}`}
        actions={
          <div className="tabs-row flex gap-1.5">
            {FILTERS.map((f) => (
              <Btn key={f.id} size="sm" kind={filter === f.id ? "gold" : "ghost"} onClick={() => setFilter(f.id)} className="shrink-0">{f.label}</Btn>
            ))}
          </div>
        }
      >
        {items.length === 0 ? (
          <p className="text-sm" style={{ color: "var(--mun-muted)" }}>Пока пусто.</p>
        ) : (
          <ul className="divide-y" style={{ borderColor: "var(--mun-line-2)" }}>
            {items.slice(0, 400).map((l) => {
              const d = delegationById(s, l.delegationId);
              const manual = REMOVABLE_LOG_KINDS.includes(l.kind);
              return (
                <li key={l.id} className="flex items-start gap-2 py-2 text-sm">
                  <span className="mt-0.5 w-11 shrink-0 tabular-nums" style={{ color: "var(--mun-faint)" }}>{fmtTime(l.at)}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Tag tone={TONE[l.kind] ?? "muted"}>{LOG_LABEL[l.kind]}</Tag>
                      {d && (
                        <span className="inline-flex items-center gap-1.5 font-semibold">
                          <Flag iso={d.iso} name={d.name} size="xs" /> <span translate="no">{d.name}</span>
                        </span>
                      )}
                      {l.target && l.kind === "reply" && <span style={{ color: "var(--mun-muted)" }}>на <span translate="no">{delName(s, l.target)}</span></span>}
                    </div>
                    {l.text && <p className="mt-1 break-words" translate={manual ? "no" : undefined}>{l.text}</p>}
                  </div>
                  {manual && (
                    <button type="button" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md" style={{ color: "var(--mun-faint)" }} aria-label="Удалить запись" onClick={() => dispatch({ t: "logRemove", id: l.id })}>
                      <I.Trash size={15} />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </div>
  );
}
