"use client";

import { useState } from "react";
import * as I from "@/components/icons";
import { delegationById, delegationStats, fmtClock, statsCsv, summaryText, type ChairActionBody, type ChairSession } from "@/lib/munChair";
import { Btn, IsoBadge, Panel, fmtDate, fmtTime, soft } from "./ui";

// Статистика делегаций для наград: выступления, время, оценки чеира 1–5 и заметки к выступлениям.
// Порядок — подсказка для Best Delegate; решает чеир. Экспорт: итоги текстом и .csv.

type D = (a: ChairActionBody) => void;

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const fileBase = (s: ChairSession) => `${s.committee}-${new Date(s.createdAt).toISOString().slice(0, 10)}`.replace(/[^\p{L}\p{N}-]+/gu, "-");

export function ExportBox({ s }: { s: ChairSession }) {
  const [copied, setCopied] = useState(false);
  const text = () => summaryText(s, { time: fmtTime, date: fmtDate });
  return (
    <div className="flex flex-wrap gap-2">
      <Btn
        kind="gold"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text());
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          } catch {
            download(`${fileBase(s)}.txt`, text(), "text/plain;charset=utf-8");
          }
        }}
      >
        {copied ? <><I.Check size={16} /> Скопировано</> : <><I.Copy size={16} /> Скопировать итоги</>}
      </Btn>
      <Btn onClick={() => download(`${fileBase(s)}-stats.csv`, statsCsv(s), "text/csv;charset=utf-8")}>
        <I.FileDoc size={16} /> Статистика .csv
      </Btn>
      <Btn kind="ghost" onClick={() => download(`${fileBase(s)}.txt`, text(), "text/plain;charset=utf-8")}>
        Итоги .txt
      </Btn>
    </div>
  );
}

function ScoreRow({ s, id, dispatch, live }: { s: ChairSession; id: string; dispatch: D; live: boolean }) {
  const x = s.speeches.find((p) => p.id === id);
  if (!x) return null;
  const d = delegationById(s, x.delegationId);
  return (
    <li className="space-y-2 rounded-md border p-3" style={{ borderColor: live ? "var(--mun-gold)" : "var(--mun-line-2)", background: live ? soft("gold", 8) : "var(--mun-bg)" }}>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <IsoBadge iso={d?.iso ?? null} name={d?.name} size="sm" />
        <b className="min-w-0 flex-1 truncate" translate="no">{d?.name ?? "Делегация удалена"}</b>
        <span style={{ color: "var(--mun-muted)" }}>
          {x.kind === "gsl" ? "GSL" : x.kind === "yield" ? "уступка" : "mod. caucus"}
          {x.topic ? <> · <span translate="no">{x.topic}</span></> : null} · {fmtTime(x.at)} · {live ? "говорит" : fmtClock(x.ms)}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => dispatch({ t: "score", speechId: x.id, score: x.score === n ? null : n })}
            aria-pressed={x.score === n}
            aria-label={`Оценка ${n}`}
            className="h-10 w-10 rounded-md border text-base font-bold"
            style={x.score != null && n <= x.score ? { background: "var(--mun-gold)", borderColor: "var(--mun-gold)", color: "var(--mun-on-gold)" } : { borderColor: "var(--mun-line-2)", color: "var(--mun-muted)" }}
          >
            {n}
          </button>
        ))}
        <input
          key={`${x.id}-${x.note}`}
          defaultValue={x.note}
          placeholder="Заметка"
          aria-label="Заметка к выступлению"
          maxLength={400}
          translate="no"
          onBlur={(e) => e.target.value !== x.note && dispatch({ t: "score", speechId: x.id, note: e.target.value })}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          className="min-h-10 min-w-0 flex-1 basis-40 rounded-md border bg-transparent px-3 text-sm outline-none focus:border-[var(--mun-gold)]"
          style={{ borderColor: "var(--mun-line-2)", color: "var(--mun-ink)" }}
        />
      </div>
    </li>
  );
}

export default function StatsTab({ s, dispatch }: { s: ChairSession; dispatch: D }) {
  const [all, setAll] = useState(false);
  const rows = delegationStats(s);
  const liveIds = new Set([s.gsl.floor?.speechId, s.caucus?.list.floor?.speechId].filter(Boolean) as string[]);
  const speeches = s.speeches.slice().reverse();
  const shown = all ? speeches : speeches.slice(0, 12);
  const any = rows.some((r) => r.speeches || r.points || r.motions);

  return (
    <div className="space-y-4">
      <Panel title="Делегации" hint="Порядок — подсказка для Best Delegate: средняя оценка чеира, потом число выступлений и время. Решение за чеиром.">
        {!any ? (
          <p className="text-sm" style={{ color: "var(--mun-muted)" }}>Статистика появится после первых выступлений.</p>
        ) : (
          <div className="-mx-4 overflow-x-auto px-4">
            <table className="w-full min-w-[520px] text-sm">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wide" style={{ color: "var(--mun-muted)" }}>
                  <th className="py-1.5 pr-2 font-semibold">#</th>
                  <th className="py-1.5 pr-2 font-semibold">Делегация</th>
                  <th className="py-1.5 pr-2 text-right font-semibold">Выступл.</th>
                  <th className="py-1.5 pr-2 text-right font-semibold">Время</th>
                  <th className="py-1.5 pr-2 text-right font-semibold">Оценка</th>
                  <th className="py-1.5 pr-2 text-right font-semibold">Points</th>
                  <th className="py-1.5 text-right font-semibold">Моушены</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.id} className="border-t" style={{ borderColor: "var(--mun-line-2)" }}>
                    <td className="py-2 pr-2 font-bold tabular-nums" style={{ color: i < 3 && (r.avg || r.speeches) ? "var(--mun-gold)" : "var(--mun-faint)" }}>{i + 1}</td>
                    <td className="py-2 pr-2">
                      <span className="flex min-w-0 items-center gap-2">
                        <IsoBadge iso={r.iso} name={r.name} size="sm" />
                        <span className="truncate font-semibold" translate="no">{r.name}</span>
                      </span>
                    </td>
                    <td className="py-2 pr-2 text-right tabular-nums">{r.speeches}</td>
                    <td className="py-2 pr-2 text-right tabular-nums">{fmtClock(r.ms)}</td>
                    <td className="py-2 pr-2 text-right font-bold tabular-nums">{r.avg != null ? r.avg.toFixed(1).replace(".", ",") : "—"}</td>
                    <td className="py-2 pr-2 text-right tabular-nums">{r.points + r.replies}</td>
                    <td className="py-2 text-right tabular-nums">{r.motions ? `${r.motionsPassed}/${r.motions}` : "0"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel title="Оценки выступлений" hint="1–5 и короткая заметка. Видны только чеирам: на экран проектора не попадают.">
        {speeches.length === 0 ? (
          <p className="text-sm" style={{ color: "var(--mun-muted)" }}>Выступлений пока не было.</p>
        ) : (
          <>
            <ul className="space-y-2">
              {shown.map((x) => <ScoreRow key={x.id} s={s} id={x.id} dispatch={dispatch} live={liveIds.has(x.id)} />)}
            </ul>
            {speeches.length > 12 && (
              <Btn size="sm" kind="ghost" className="mt-3" onClick={() => setAll((v) => !v)}>
                {all ? "Только последние" : `Показать все (${speeches.length})`}
              </Btn>
            )}
          </>
        )}
      </Panel>

      <Panel title="Итоги заседания" hint="Текст для секретариата (моушены, резолюции, активность, журнал) и таблица статистики.">
        <ExportBox s={s} />
      </Panel>
    </div>
  );
}
