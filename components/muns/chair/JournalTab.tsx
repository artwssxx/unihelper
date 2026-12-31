"use client";

import { useState } from "react";
import * as I from "@/components/icons";
import { LOG_LABEL, MANUAL_LOG_KINDS, delegationById, type ChairActionBody, type ChairSession, type LogKind } from "@/lib/munChair";
import { chairUid } from "./useChairSession";
import { Btn, Field, IsoBadge, Panel, Tag, fmtTime, inputCls } from "./ui";

// Журнал заседания: points of order / privilege / inquiry / information, right of reply и заметки — руками;
// перекличка, моушены, голосования и уступки времени пишутся сами. Время — по часам устройства.

type D = (a: ChairActionBody) => void;

const TONE: Partial<Record<LogKind, "gold" | "blue" | "amber" | "green" | "red">> = {
  order: "red", privilege: "amber", inquiry: "blue", information: "blue", reply: "amber", motion: "gold", vote: "green", roll: "green",
};

export default function JournalTab({ s, dispatch }: { s: ChairSession; dispatch: D }) {
  const [kind, setKind] = useState<LogKind>("order");
  const [who, setWho] = useState("");
  const [text, setText] = useState("");
  const [filter, setFilter] = useState<"all" | "points">("all");
  const items = s.log.filter((l) => filter === "all" || MANUAL_LOG_KINDS.includes(l.kind)).slice().reverse();

  return (
    <div className="space-y-4">
      <Panel title="Записать в журнал">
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
                className="min-h-10 rounded-md border px-3 text-sm font-semibold"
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
              <input value={text} onChange={(e) => setText(e.target.value)} className={inputCls} maxLength={400} placeholder={kind === "note" ? "Что записать" : "Например, speaker exceeded time"} translate="no" />
            </Field>
          </div>
          <Btn kind="gold" type="submit" disabled={kind === "note" && !text.trim()}>
            <I.Note size={16} /> Записать
          </Btn>
        </form>
      </Panel>

      <Panel
        title={`Журнал (${s.log.length})`}
        actions={
          <div className="flex gap-1.5">
            <Btn size="sm" kind={filter === "all" ? "gold" : "ghost"} onClick={() => setFilter("all")}>Всё</Btn>
            <Btn size="sm" kind={filter === "points" ? "gold" : "ghost"} onClick={() => setFilter("points")}>Points и заметки</Btn>
          </div>
        }
      >
        {items.length === 0 ? (
          <p className="text-sm" style={{ color: "var(--mun-muted)" }}>Пока пусто.</p>
        ) : (
          <ul className="divide-y" style={{ borderColor: "var(--mun-line-2)" }}>
            {items.slice(0, 300).map((l) => {
              const d = delegationById(s, l.delegationId);
              return (
                <li key={l.id} className="flex items-start gap-2 py-2 text-sm" style={{ borderColor: "var(--mun-line-2)" }}>
                  <span className="mt-0.5 w-11 shrink-0 tabular-nums" style={{ color: "var(--mun-faint)" }}>{fmtTime(l.at)}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Tag tone={TONE[l.kind] ?? "muted"}>{LOG_LABEL[l.kind]}</Tag>
                      {d && (
                        <span className="inline-flex items-center gap-1.5 font-semibold">
                          <IsoBadge iso={d.iso} name={d.name} size="sm" /> <span translate="no">{d.name}</span>
                        </span>
                      )}
                    </div>
                    {l.text && <p className="mt-1 break-words" translate={MANUAL_LOG_KINDS.includes(l.kind) ? "no" : undefined}>{l.text}</p>}
                  </div>
                  {MANUAL_LOG_KINDS.includes(l.kind) && (
                    <button type="button" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md" style={{ color: "var(--mun-faint)" }} aria-label="Удалить запись" onClick={() => dispatch({ t: "logRemove", id: l.id })}>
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
