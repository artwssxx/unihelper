"use client";

import { useState } from "react";
import * as I from "@/components/icons";
import { quorumInfo, type Attendance, type ChairActionBody, type ChairSession } from "@/lib/munChair";
import DelegationPicker from "./DelegationPicker";
import { chairUid } from "./useChairSession";
import { Btn, IconBtn, IsoBadge, Panel, Seg, Tag, fmtTime, soft } from "./ui";

// Перекличка: Present / Present and voting / Absent, кворум и большинства (считает lib/munChair.ts),
// добавление делегаций и правка списка (наблюдатель, убрать).

type D = (a: ChairActionBody) => void;

const ATT_OPTIONS: { value: Attendance; label: string; title: string }[] = [
  { value: "absent", label: "Absent", title: "Отсутствует" },
  { value: "present", label: "Present", title: "Присутствует (может воздержаться)" },
  { value: "voting", label: "P&V", title: "Present and voting — не может воздержаться при голосовании по резолюции" },
];

export function QuorumStrip({ s }: { s: ChairSession }) {
  const q = quorumInfo(s);
  const cells: { label: string; value: string; tone?: string }[] = [
    { label: "Присутствуют", value: `${q.present} из ${q.members}` },
    { label: `Кворум (${s.settings.quorum === "half" ? "больше половины" : "1/3"})`, value: q.members ? (q.ok ? `есть · нужно ${q.need}` : `нет · нужно ${q.need}`) : "—", tone: q.members ? (q.ok ? "green" : "red") : undefined },
    { label: "Простое большинство", value: String(q.simple || "—") },
    { label: "2/3", value: String(q.twoThirds || "—") },
  ];
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {cells.map((c) => (
        <div key={c.label} className="rounded-md border px-3 py-2" style={{ borderColor: c.tone ? soft(c.tone, 45) : "var(--mun-line-2)", background: c.tone ? soft(c.tone, 10) : "var(--mun-bg)" }}>
          <div className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: "var(--mun-muted)" }}>{c.label}</div>
          <div className="mt-0.5 text-lg font-bold tabular-nums">{c.value}</div>
        </div>
      ))}
    </div>
  );
}

export default function RollCallTab({ s, dispatch }: { s: ChairSession; dispatch: D }) {
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(s.delegations.length === 0);
  const q = quorumInfo(s);

  return (
    <div className="space-y-4">
      <Panel
        title="Перекличка (roll call)"
        hint={s.rollAt ? `Записана в журнал в ${fmtTime(s.rollAt)}. Большинства считаются от присутствующих.` : "Отметьте делегации и запишите перекличку в журнал. Большинства считаются от присутствующих."}
      >
        <QuorumStrip s={s} />
        {q.observersPresent > 0 && (
          <p className="mt-2 text-xs" style={{ color: "var(--mun-muted)" }}>
            Наблюдателей на месте: {q.observersPresent}. Они голосуют только по процедурным вопросам (в процедурных голосованиях считается {q.procedural}).
          </p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <Btn size="sm" onClick={() => dispatch({ t: "attendAll", attendance: "present" })} disabled={!s.delegations.length}>Все — Present</Btn>
          <Btn size="sm" kind="ghost" onClick={() => window.confirm("Отметить всех отсутствующими?") && dispatch({ t: "attendAll", attendance: "absent" })} disabled={!s.delegations.length}>Сбросить</Btn>
          <Btn size="sm" kind="gold" onClick={() => dispatch({ t: "rollDone" })} disabled={!s.delegations.length}>
            <I.Check size={16} /> Записать перекличку
          </Btn>
        </div>
      </Panel>

      <Panel
        title={`Делегации (${s.delegations.length})`}
        actions={
          <>
            <Btn size="sm" kind={adding ? "gold" : "soft"} onClick={() => setAdding((x) => !x)} aria-expanded={adding}>
              <I.Plus size={16} /> Добавить
            </Btn>
            {s.delegations.length > 0 && (
              <Btn size="sm" kind={editing ? "gold" : "ghost"} onClick={() => setEditing((x) => !x)} aria-pressed={editing}>
                <I.Pen size={15} /> {editing ? "Готово" : "Править"}
              </Btn>
            )}
          </>
        }
      >
        {adding && (
          <div className="mb-4 rounded-md border p-3" style={{ borderColor: "var(--mun-line-2)", background: "var(--mun-bg)" }}>
            <DelegationPicker
              existing={s.delegations.map((d) => d.name)}
              onAdd={(items) => dispatch({ t: "delAdd", items: items.map((x) => ({ id: chairUid(8), name: x.name, iso: x.iso, observer: x.observer })) })}
              onRemove={(name) => {
                const d = s.delegations.find((x) => x.name.toLowerCase() === name.toLowerCase());
                if (d) dispatch({ t: "delRemove", id: d.id });
              }}
            />
          </div>
        )}
        {s.delegations.length === 0 ? (
          <p className="text-sm" style={{ color: "var(--mun-muted)" }}>Пока нет делегаций. Добавьте страны из списка ООН или свои названия.</p>
        ) : (
          <ul className="divide-y" style={{ borderColor: "var(--mun-line-2)" }}>
            {s.delegations.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2" style={{ borderColor: "var(--mun-line-2)" }}>
                <div className="flex min-w-0 flex-1 basis-40 items-center gap-2">
                  <IsoBadge iso={d.iso} name={d.name} />
                  <span className="truncate font-semibold" translate="no" style={{ color: d.attendance === "absent" ? "var(--mun-muted)" : undefined }}>{d.name}</span>
                  {d.observer && <Tag>наблюдатель</Tag>}
                </div>
                {editing ? (
                  <div className="flex items-center gap-2">
                    <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-sm" style={{ color: "var(--mun-muted)" }}>
                      <input type="checkbox" checked={d.observer} onChange={(e) => dispatch({ t: "delObserver", id: d.id, observer: e.target.checked })} className="h-4 w-4 accent-[var(--mun-gold)]" />
                      Наблюдатель
                    </label>
                    <IconBtn label={`Убрать ${d.name}`} onClick={() => window.confirm(`Убрать делегацию ${d.name}? Её выступления останутся в журнале.`) && dispatch({ t: "delRemove", id: d.id })}>
                      <I.Trash size={16} />
                    </IconBtn>
                  </div>
                ) : (
                  <Seg size="sm" label={`Присутствие: ${d.name}`} value={d.attendance} options={ATT_OPTIONS} onChange={(v) => dispatch({ t: "attend", id: d.id, attendance: v })} />
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
