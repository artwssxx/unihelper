"use client";

import { Fragment } from "react";
import NumberInput from "@/components/NumberInput";
import { Check, ChevronDown, ChevronUp, Warn } from "@/components/icons";
import { toNumber, type PublicQuizQuestion, type QuizAnswer, type QuizGrade } from "@/lib/quiz";

// Вопрос урока любого типа (lib/quiz.ts): ввод ответа и, после проверки, подсветка и правильный ответ.
// Всё управляется с телефона: порядок — кнопками «выше/ниже», пары — списками, пропуски — полями в тексте.

const L = "ABCDEFGHIJ";
const HINT: Partial<Record<PublicQuizQuestion["type"], string>> = {
  multiple: "Выбери все верные варианты.",
  sorting: "Расставь по порядку кнопками со стрелками.",
  matching: "Для каждого пункта слева выбери пару.",
  table: "Отметь нужные ячейки.",
  blanks: "Впиши слова в пропуски.",
  formula: "Запиши выражение, например 2x + 6. Степень — через ^.",
};

export default function QuizQuestionView({ q, value, onChange, grade, n }: {
  q: PublicQuizQuestion;
  value: QuizAnswer | undefined;
  onChange: (a: QuizAnswer) => void;
  grade?: QuizGrade;
  n?: number;
}) {
  const done = Boolean(grade);
  const key = grade?.key;
  const set = (patch: QuizAnswer) => onChange({ ...(value ?? {}), ...(q.seed ? { seed: q.seed } : {}), ...patch });

  return (
    <div className="space-y-3">
      {q.type === "blanks" ? (
        <Blanks q={q} value={value} set={set} done={done} marks={grade?.parts} n={n} />
      ) : (
        <p className="whitespace-pre-line font-semibold leading-relaxed" translate="no">{n ? `${n}. ` : ""}{q.prompt}</p>
      )}
      {HINT[q.type] && !done && <p className="text-xs font-semibold text-muted">{HINT[q.type]}</p>}

      {(q.type === "single" || q.type === "multiple") && (
        <div className="grid gap-2" role={q.type === "single" ? "radiogroup" : "group"}>
          {q.options!.map((o, i) => {
            const on = value?.optionIds?.includes(o.id) ?? false;
            const right = key?.optionIds?.includes(o.id);
            return (
              <button
                key={o.id}
                type="button"
                role={q.type === "single" ? "radio" : "checkbox"}
                aria-checked={on}
                disabled={done}
                className="opt py-3 text-[15px]"
                data-on={on && !done}
                data-state={done ? (right ? "correct" : on ? "wrong" : undefined) : undefined}
                onClick={() => set({ optionIds: q.type === "single" ? [o.id] : on ? value!.optionIds!.filter((x) => x !== o.id) : [...(value?.optionIds ?? []), o.id] })}
              >
                <b>{q.type === "single" ? L[i] : on || (done && right) ? <Check size={16} /> : ""}</b>
                <span className="min-w-0 flex-1" translate="no">{o.text}</span>
                {done && right && !on && q.type === "multiple" && <span className="pill flex-none bg-surface-solid text-green">не выбран</span>}
              </button>
            );
          })}
        </div>
      )}

      {q.type === "text" && (
        <input className="input w-full sm:max-w-md" aria-label="Ответ" disabled={done} value={value?.text ?? ""} onChange={(e) => set({ text: e.target.value })} placeholder="Ответ" />
      )}
      {q.type === "formula" && (
        <input className="input w-full font-mono sm:max-w-md" aria-label="Выражение" autoCapitalize="off" autoCorrect="off" spellCheck={false} disabled={done} value={value?.text ?? ""} onChange={(e) => set({ text: e.target.value })} placeholder="2x + 6" />
      )}
      {(q.type === "number" || q.type === "random_number") && (
        <NumberInput className="input w-full sm:max-w-[240px]" aria-label="Ответ числом" disabled={done} value={toNumber(value?.number)} onChange={(v) => set({ number: v ?? undefined })} placeholder="Число" />
      )}

      {q.type === "sorting" && <Sorting q={q} value={value} set={set} done={done} keyIds={key?.optionIds} />}
      {q.type === "matching" && <Matching q={q} value={value} set={set} done={done} />}
      {q.type === "table" && <Table q={q} value={value} set={set} done={done} keyCells={key?.cells} />}

      {grade && (
        <div className={`space-y-1 rounded-xl px-4 py-3 text-sm ${grade.correct ? "bg-green-soft" : "bg-red-soft"}`} role="status">
          <b className={`flex items-center gap-1.5 ${grade.correct ? "text-green" : "text-red"}`}>
            {grade.correct ? <Check size={16} /> : <Warn size={16} color="currentColor" />}
            {grade.correct ? "Верно" : grade.partial > 0 ? "Частично верно" : "Неверно"}
          </b>
          {!grade.correct && grade.expected && <p className="text-ink-2">Правильный ответ: <span translate="no">{grade.expected}</span></p>}
          {grade.explanation && <p className="text-ink-2" translate="no">{grade.explanation}</p>}
        </div>
      )}
    </div>
  );
}

type Part = { q: PublicQuizQuestion; value: QuizAnswer | undefined; set: (p: QuizAnswer) => void; done: boolean };

function Sorting({ q, value, set, done, keyIds }: Part & { keyIds?: string[] }) {
  const order = value?.optionIds?.length === q.options!.length ? value.optionIds : q.options!.map((o) => o.id);
  const text = (id: string) => q.options!.find((o) => o.id === id)?.text ?? "";
  const move = (i: number, d: -1 | 1) => {
    const next = [...order];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    set({ optionIds: next });
  };
  return (
    <ol className="space-y-2">
      {order.map((id, i) => {
        const state = done ? (keyIds?.[i] === id ? "border-green bg-green-soft" : "border-red bg-red-soft") : "border-line bg-surface-solid";
        return (
          <li key={id} className={`flex items-center gap-3 rounded-2xl border-[1.5px] px-3 py-2 ${state}`}>
            <span className="flex h-7 w-7 flex-none items-center justify-center rounded-lg bg-line-3 text-sm font-extrabold tabular-nums">{i + 1}</span>
            <span className="min-w-0 flex-1 text-[15px] font-semibold" translate="no">{text(id)}</span>
            {!done && (
              <span className="flex flex-none gap-1">
                <button type="button" className="flex h-9 w-9 items-center justify-center rounded-xl border border-line disabled:opacity-30" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Выше: ${text(id)}`}><ChevronUp /></button>
                <button type="button" className="flex h-9 w-9 items-center justify-center rounded-xl border border-line disabled:opacity-30" disabled={i === order.length - 1} onClick={() => move(i, 1)} aria-label={`Ниже: ${text(id)}`}><ChevronDown /></button>
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function Matching({ q, value, set, done }: Part) {
  const pairs = value?.pairs ?? {};
  return (
    <div className="space-y-2">
      {q.left!.map((l) => {
        const state = done ? (pairs[l.id] === l.id ? "border-green bg-green-soft" : "border-red bg-red-soft") : "border-line bg-surface-solid";
        return (
          <label key={l.id} className={`grid gap-2 rounded-2xl border-[1.5px] px-3 py-2.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:items-center ${state}`}>
            <span className="text-[15px] font-semibold" translate="no">{l.text}</span>
            <select className="input py-2.5" disabled={done} value={pairs[l.id] ?? ""} onChange={(e) => set({ pairs: { ...pairs, [l.id]: e.target.value } })} aria-label={`Пара для: ${l.text}`}>
              <option value="">Выбери пару</option>
              {q.right!.map((r) => <option key={r.id} value={r.id}>{r.text}</option>)}
            </select>
            {done && pairs[l.id] !== l.id && <span className="text-xs font-semibold text-ink-2 sm:col-span-2">Верная пара: <span translate="no">{q.right!.find((r) => r.id === l.id)?.text}</span></span>}
          </label>
        );
      })}
    </div>
  );
}

function Table({ q, value, set, done, keyCells }: Part & { keyCells?: string[] }) {
  const cells = new Set(value?.cells ?? []);
  const want = new Set(keyCells ?? []);
  const toggle = (c: string) => {
    const next = new Set(cells);
    if (next.has(c)) next.delete(c);
    else next.add(c);
    set({ cells: [...next] });
  };
  return (
    <div className="overflow-x-auto rounded-2xl border border-line">
      <table className="w-full min-w-[320px] border-collapse text-sm">
        <thead>
          <tr className="bg-line-3">
            <th className="px-3 py-2 text-left font-bold" />
            {q.table!.columns.map((c) => <th key={c} className="px-2 py-2 text-center text-xs font-extrabold" translate="no">{c}</th>)}
          </tr>
        </thead>
        <tbody>
          {q.table!.rows.map((r, i) => (
            <tr key={r} className="border-t border-line">
              <th scope="row" className="px-3 py-2 text-left font-semibold" translate="no">{r}</th>
              {q.table!.columns.map((c, j) => {
                const id = `${i}:${j}`;
                const on = cells.has(id);
                const tone = done ? (want.has(id) ? "border-green bg-green text-white" : on ? "border-red bg-red-soft text-red" : "border-line") : on ? "border-primary bg-primary text-white" : "border-line-2";
                return (
                  <td key={c} className="px-2 py-1.5 text-center">
                    <button type="button" role="checkbox" aria-checked={on} aria-label={`${r} — ${c}`} disabled={done} onClick={() => toggle(id)} className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border-[1.5px] ${tone}`}>
                      {(on || (done && want.has(id))) && <Check size={16} />}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Blanks({ q, value, set, done, marks, n }: Part & { marks?: boolean[]; n?: number }) {
  const texts = value?.texts ?? [];
  const parts = q.prompt.split(/\{\{(\d+)\}\}/g);
  return (
    <p className="font-semibold leading-[2.4]" translate="no">
      {n ? `${n}. ` : ""}
      {parts.map((p, i) => {
        if (i % 2 === 0) return <Fragment key={i}>{p}</Fragment>;
        const k = Number(p) - 1;
        const ok = done && marks?.[k];
        return (
          <input
            key={i}
            className={`mx-1 inline-block w-32 rounded-lg border-[1.5px] bg-surface-solid px-2 py-1 align-baseline text-[15px] font-semibold text-ink outline-none focus:border-primary ${done ? (ok ? "border-green" : "border-red") : "border-line-2"}`}
            aria-label={`Пропуск ${k + 1}`}
            autoCapitalize="off"
            disabled={done}
            value={texts[k] ?? ""}
            onChange={(e) => {
              const next = Array.from({ length: q.blanks ?? 0 }, (_, j) => texts[j] ?? "");
              next[k] = e.target.value;
              set({ texts: next });
            }}
          />
        );
      })}
    </p>
  );
}
