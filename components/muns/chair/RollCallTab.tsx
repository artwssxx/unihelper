"use client";

import { useEffect, useMemo, useState } from "react";
import * as I from "@/components/icons";
import { alphabetical, quorumInfo, type Attendance, type ChairActionBody, type ChairSession } from "@/lib/munChair";
import { P5, presetNations } from "@/lib/munNations";
import DelegationPicker from "./DelegationPicker";
import { chairUid } from "./useChairSession";
import { Btn, Flag, IconBtn, Kbd, Panel, Seg, Tag, fmtTime, inputCls, soft } from "./ui";

// Перекличка: Present / Present and voting / Absent, кворум и большинства от присутствующих (считает lib/munChair.ts),
// перекличка «по одной» крупно (как зачитывают в зале, по алфавиту, клавиши P / V / A), состав комитета —
// наборы, флаги, свои делегации, правка названия, наблюдатели.

type D = (a: ChairActionBody) => void;

const ATT_OPTIONS: { value: Attendance; label: string; title: string }[] = [
  { value: "present", label: "Present", title: "Присутствует (может воздержаться)" },
  { value: "voting", label: "P&V", title: "Present and voting — не может воздержаться при голосовании по существу" },
  { value: "absent", label: "Absent", title: "Отсутствует" },
];

export function QuorumStrip({ s, compact = false }: { s: ChairSession; compact?: boolean }) {
  const q = quorumInfo(s);
  const cells: { label: string; value: string; tone?: string }[] = [
    { label: compact ? "Явка" : "Присутствуют", value: `${q.present} / ${q.members}` },
    { label: `Кворум ${s.settings.quorum === "half" ? "½" : "⅓"}`, value: q.members ? (q.ok ? `есть (${q.need})` : `нет (${q.need})`) : "—", tone: q.members ? (q.ok ? "green" : "red") : undefined },
    { label: s.settings.council ? (compact ? "СБ" : "Решение СБ") : compact ? "Больш." : "Простое", value: String((s.settings.council ? (q.members === 15 ? 9 : Math.ceil((q.members * 3) / 5)) : q.simple) || "—") },
    { label: "2/3", value: String(q.twoThirds || "—") },
  ];
  return (
    <div className={`grid ${compact ? "grid-cols-4 gap-1.5" : "grid-cols-2 gap-2 sm:grid-cols-4"}`}>
      {cells.map((c) => (
        <div key={c.label} className={`rounded-md border ${compact ? "px-2 py-1.5" : "px-3 py-2"}`} style={{ borderColor: c.tone ? soft(c.tone, 45) : "var(--mun-line-2)", background: c.tone ? soft(c.tone, 10) : "var(--mun-bg)" }}>
          <div className="truncate text-[10px] font-bold uppercase tracking-wide sm:text-[11px]" style={{ color: "var(--mun-muted)" }}>{c.label}</div>
          <div className={`mt-0.5 font-extrabold tabular-nums ${compact ? "text-base" : "text-lg"}`}>{c.value}</div>
        </div>
      ))}
    </div>
  );
}

function StepRoll({ s, dispatch, onDone }: { s: ChairSession; dispatch: D; onDone: () => void }) {
  const order = useMemo(() => s.delegations.slice().sort(alphabetical).map((d) => d.id), [s.delegations]);
  const [i, setI] = useState(0);
  const d = s.delegations.find((x) => x.id === order[i]) ?? null;
  const mark = (a: Attendance) => {
    if (!d) return;
    dispatch({ t: "attend", id: d.id, attendance: a });
    setI((x) => Math.min(order.length, x + 1));
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey || t?.closest("input, textarea, select, [contenteditable]") || document.querySelector("[data-chair-modal]")) return;
      const k = e.key.toLowerCase();
      if (k === "p" || k === "з") mark("present");
      else if (k === "v" || k === "м") mark("voting");
      else if (k === "a" || k === "ф") mark("absent");
      else if (e.key === "Backspace") setI((x) => Math.max(0, x - 1));
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  const q = quorumInfo(s);
  if (!d) {
    return (
      <div className="rounded-lg border p-5 text-center" style={{ borderColor: soft("green", 50), background: soft("green", 8) }}>
        <div className="text-2xl font-extrabold">Перекличка пройдена</div>
        <p className="mt-1 text-sm" style={{ color: "var(--mun-muted)" }}>Присутствуют {q.present} из {q.members}, кворум {q.ok ? "есть" : "не набран"}.</p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Btn kind="gold" onClick={() => { dispatch({ t: "rollDone" }); onDone(); }}><I.Check size={16} /> Записать в журнал</Btn>
          <Btn kind="ghost" onClick={() => setI(0)}>Сначала</Btn>
        </div>
      </div>
    );
  }
  return (
    <div className="rounded-lg border p-4" style={{ borderColor: "var(--mun-gold)", background: soft("gold", 6) }}>
      <div className="flex items-center justify-between text-sm" style={{ color: "var(--mun-muted)" }}>
        <span className="font-semibold">Перекличка · {i + 1} из {order.length}</span>
        <button type="button" className="min-h-10 font-semibold underline underline-offset-2" onClick={onDone}>Закончить</button>
      </div>
      <div className="mt-3 flex items-center gap-4">
        <Flag iso={d.iso} name={d.name} size="xxl" />
        <div className="min-w-0">
          <div className="truncate text-3xl font-extrabold tracking-tight" translate="no">{d.name}</div>
          {d.observer && <Tag>наблюдатель</Tag>}
        </div>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2">
        <Btn size="lg" kind="green" onClick={() => mark("present")}>Present <Kbd>P</Kbd></Btn>
        <Btn size="lg" kind="gold" onClick={() => mark("voting")}>P&V <Kbd>V</Kbd></Btn>
        <Btn size="lg" kind="red" onClick={() => mark("absent")}>Absent <Kbd>A</Kbd></Btn>
      </div>
      <div className="mt-3 flex items-center justify-between gap-2">
        <Btn size="sm" kind="ghost" disabled={i === 0} onClick={() => setI((x) => Math.max(0, x - 1))}><I.ChevronLeft size={16} /> Назад</Btn>
        <div className="h-1.5 flex-1 overflow-hidden rounded-full" style={{ background: "var(--mun-bg)" }}>
          <div className="h-full rounded-full" style={{ width: `${(i / Math.max(1, order.length)) * 100}%`, background: "var(--mun-gold)" }} />
        </div>
        <Btn size="sm" kind="ghost" onClick={() => setI((x) => Math.min(order.length, x + 1))}>Пропустить <I.ChevronRight size={16} /></Btn>
      </div>
    </div>
  );
}

export default function RollCallTab({ s, dispatch }: { s: ChairSession; dispatch: D }) {
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(s.delegations.length === 0);
  const [step, setStep] = useState(false);
  const q = quorumInfo(s);
  const rows = useMemo(() => s.delegations.slice().sort(alphabetical), [s.delegations]);
  const elected = s.delegations.filter((d) => !d.observer && !(d.iso && P5.includes(d.iso))).length;

  return (
    <div className="space-y-4">
      <Panel
        title="Перекличка (roll call)"
        hint={s.rollAt ? `Записана в журнал в ${fmtTime(s.rollAt)}. Большинства считаются от присутствующих.` : "Отметьте делегации и запишите перекличку в журнал. Большинства считаются от присутствующих."}
      >
        <QuorumStrip s={s} />
        <p className="mt-2 text-xs" style={{ color: "var(--mun-muted)" }}>
          Present and voting: {q.presentVoting} — по существу не воздерживаются.
          {q.observersPresent > 0 && ` Наблюдателей на месте: ${q.observersPresent} — голосуют только по процедуре (в процедурных голосованиях считается ${q.procedural}).`}
        </p>
        {step ? (
          <div className="mt-3"><StepRoll s={s} dispatch={dispatch} onDone={() => setStep(false)} /></div>
        ) : (
          <div className="mt-3 flex flex-wrap gap-2">
            <Btn size="sm" kind="gold" onClick={() => setStep(true)} disabled={!s.delegations.length}>
              <I.PlayArrow size={16} /> Провести по одной
            </Btn>
            <Btn size="sm" onClick={() => dispatch({ t: "attendAll", attendance: "present" })} disabled={!s.delegations.length}>Все — Present</Btn>
            <Btn size="sm" onClick={() => dispatch({ t: "attendAll", attendance: "voting" })} disabled={!s.delegations.length}>Все — P&V</Btn>
            <Btn size="sm" kind="ghost" onClick={() => window.confirm("Отметить всех отсутствующими?") && dispatch({ t: "attendAll", attendance: "absent" })} disabled={!s.delegations.length}>Сбросить</Btn>
            <Btn size="sm" kind="ghost" onClick={() => dispatch({ t: "rollDone" })} disabled={!s.delegations.length}>
              <I.Check size={16} /> Записать в журнал
            </Btn>
          </div>
        )}
      </Panel>

      <Panel
        title={`Делегации · ${s.delegations.length}`}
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
              selected={s.delegations}
              onPreset={(p) => {
                const have = new Set(s.delegations.map((d) => d.name.toLowerCase()));
                const add = presetNations(p.id).filter((n) => !have.has(n.name.toLowerCase()));
                if (!add.length) return;
                if (add.length > 20 && !window.confirm(`Добавить ${add.length} делегаций (${p.label})?`)) return;
                dispatch({ t: "delAdd", items: add.map((n) => ({ id: chairUid(8), name: n.name, iso: n.iso, observer: false })) });
                if (p.council && !s.settings.council && window.confirm("Включить правила Совета Безопасности (9 голосов из 15, вето P5)?")) dispatch({ t: "settings", patch: { council: true } });
              }}
              onToggle={(n, on) => {
                const d = s.delegations.find((x) => x.name.toLowerCase() === n.name.toLowerCase());
                if (on && !d) dispatch({ t: "delAdd", items: [{ id: chairUid(8), name: n.name, iso: n.iso || null, observer: Boolean(n.observer) }] });
                else if (!on && d && window.confirm(`Убрать делегацию ${d.name}? Её выступления останутся в журнале.`)) dispatch({ t: "delRemove", id: d.id });
              }}
              onAddCustom={(it) => dispatch({ t: "delAdd", items: [{ id: chairUid(8), name: it.name, iso: null, observer: it.observer }] })}
              banner={s.settings.council ? (
                <div className="rounded-md border px-3 py-2 text-sm" style={{ borderColor: elected === 10 ? soft("green", 50) : soft("gold", 45), background: elected === 10 ? soft("green", 10) : soft("gold", 8) }}>
                  <b>Непостоянные члены СБ: {elected} из 10.</b>
                </div>
              ) : null}
            />
          </div>
        )}
        {s.delegations.length === 0 ? (
          <p className="text-sm" style={{ color: "var(--mun-muted)" }}>Пока нет делегаций. Добавьте набор (Совет Безопасности, Генеральная Ассамблея…), страны из списка ООН или свои названия.</p>
        ) : (
          <ul className="divide-y" style={{ borderColor: "var(--mun-line-2)" }}>
            {rows.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2">
                <div className="flex min-w-0 flex-1 basis-44 items-center gap-2.5">
                  <Flag iso={d.iso} name={d.name} size="md" />
                  {editing ? (
                    <input
                      key={d.name}
                      defaultValue={d.name}
                      aria-label={`Название: ${d.name}`}
                      className={`${inputCls} !min-h-10`}
                      maxLength={80}
                      translate="no"
                      onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== d.name && dispatch({ t: "delEdit", id: d.id, name: e.target.value })}
                      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                    />
                  ) : (
                    <span className="truncate font-semibold" translate="no" style={{ color: d.attendance === "absent" ? "var(--mun-muted)" : undefined }}>{d.name}</span>
                  )}
                  {d.observer && !editing && <Tag>obs</Tag>}
                  {!editing && s.settings.council && d.iso && P5.includes(d.iso) && <Tag tone="blue">P5</Tag>}
                </div>
                {editing ? (
                  <div className="flex items-center gap-2">
                    <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm" style={{ color: "var(--mun-muted)" }}>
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
