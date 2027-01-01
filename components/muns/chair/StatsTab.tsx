"use client";

import { Fragment, useState } from "react";
import * as I from "@/components/icons";
import {
  AWARDS, AWARD_LABEL, delegationById, delegationStats, fmtClock, sortStats, statsCsv, summaryText,
  type Award, type ChairActionBody, type ChairSession, type DelegationStats, type StatsSortKey,
} from "@/lib/munChair";
import { openReport } from "./report";
import { Btn, Flag, Panel, Tag, fmtDate, fmtTime, inputCls, soft } from "./ui";

// Статистика делегаций для наград: выступления, время, вопросы (POI), points, моушены, поправки, авторство
// и подписи, оценки чеира 1–5; сортировка по любому столбцу, кандидаты на награды и заметки о делегациях (только
// у чеиров). Экспорт: итоги текстом, таблица .csv, отчёт для печати.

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
      <Btn kind="gold" onClick={() => openReport(s)}>
        <I.FileDoc size={16} /> Отчёт для печати
      </Btn>
      <Btn onClick={() => download(`${fileBase(s)}-stats.csv`, statsCsv(s), "text/csv;charset=utf-8")}>
        <I.Grid size={16} /> Таблица .csv
      </Btn>
      <Btn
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
        {copied ? <><I.Check size={16} /> Скопировано</> : <><I.Copy size={16} /> Итоги текстом</>}
      </Btn>
    </div>
  );
}

const COLS: { key: StatsSortKey; label: string; title?: string; right?: boolean }[] = [
  { key: "rank", label: "#" },
  { key: "name", label: "Делегация" },
  { key: "speeches", label: "Выст.", title: "Выступления", right: true },
  { key: "ms", label: "Время", title: "Время выступлений", right: true },
  { key: "pois", label: "POI", title: "Вопросы оратору, которые задала делегация", right: true },
  { key: "points", label: "Points", title: "Points of order / privilege / inquiry и right of reply", right: true },
  { key: "motions", label: "Моушены", title: "Принятые / внесённые", right: true },
  { key: "amendments", label: "Попр.", title: "Поправки", right: true },
  { key: "sponsored", label: "Авт./подп.", title: "Автор документов / подписал", right: true },
  { key: "avg", label: "Оценка", title: "Средняя оценка чеира, 1–5", right: true },
];

function DelegationDetails({ s, r, dispatch }: { s: ChairSession; r: DelegationStats; dispatch: D }) {
  const speeches = s.speeches.filter((x) => x.delegationId === r.id).slice().reverse();
  return (
    <div className="grid gap-4 py-3 md:grid-cols-2">
      <div className="space-y-3">
        <div>
          <div className="mb-1.5 text-[13px] font-semibold" style={{ color: "var(--mun-muted)" }}>Награда (кандидат) — видно только чеирам</div>
          <div className="flex flex-wrap gap-1.5">
            {[null, ...AWARDS].map((a) => (
              <button
                key={a ?? "none"}
                type="button"
                onClick={() => dispatch({ t: "award", delegationId: r.id, award: a as Award | null })}
                aria-pressed={r.award === a}
                className="min-h-10 rounded-md border px-2.5 text-sm font-semibold"
                style={r.award === a ? { background: "var(--mun-gold)", color: "var(--mun-on-gold)", borderColor: "var(--mun-gold)" } : { borderColor: "var(--mun-line-2)", color: "var(--mun-muted)" }}
              >
                {a ? AWARD_LABEL[a] : "Нет"}
              </button>
            ))}
          </div>
        </div>
        <label className="block">
          <span className="mb-1 block text-[13px] font-semibold" style={{ color: "var(--mun-muted)" }}>Заметки о делегации</span>
          <textarea
            key={`${r.id}-${s.notes[r.id] ?? ""}`}
            defaultValue={s.notes[r.id] ?? ""}
            rows={4}
            maxLength={1000}
            placeholder="Сильные выступления, дипломатия в unmod, работа над резолюцией…"
            className={`${inputCls} py-2`}
            translate="no"
            onBlur={(e) => e.target.value !== (s.notes[r.id] ?? "") && dispatch({ t: "note", delegationId: r.id, text: e.target.value })}
          />
        </label>
      </div>
      <div>
        <div className="mb-1.5 text-[13px] font-semibold" style={{ color: "var(--mun-muted)" }}>Выступления · {speeches.length}</div>
        {speeches.length === 0 ? (
          <p className="text-sm" style={{ color: "var(--mun-faint)" }}>Пока не выступала.</p>
        ) : (
          <ul className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
            {speeches.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center gap-2 rounded-md border px-2 py-1.5 text-sm" style={{ borderColor: "var(--mun-line-2)" }}>
                <span className="tabular-nums" style={{ color: "var(--mun-faint)" }}>{fmtTime(x.at)}</span>
                <span className="min-w-0 flex-1 truncate">{x.kind === "gsl" ? "GSL" : x.kind === "yield" ? "уступка" : x.kind === "reply" ? "right of reply" : "mod. caucus"}{x.topic ? <> · <span translate="no">{x.topic}</span></> : null} · {fmtClock(x.ms)}</span>
                <span className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} type="button" aria-label={`Оценка ${n}`} aria-pressed={x.score === n} onClick={() => dispatch({ t: "score", speechId: x.id, score: x.score === n ? null : n })} className="h-9 w-9 rounded border text-sm font-bold" style={x.score != null && n <= x.score ? { background: "var(--mun-gold)", borderColor: "var(--mun-gold)", color: "var(--mun-on-gold)" } : { borderColor: "var(--mun-line-2)", color: "var(--mun-muted)" }}>{n}</button>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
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
        <Flag iso={d?.iso ?? null} name={d?.name} size="sm" />
        <b className="min-w-0 flex-1 truncate" translate="no">{d?.name ?? "Делегация удалена"}</b>
        <span style={{ color: "var(--mun-muted)" }}>
          {x.kind === "gsl" ? "GSL" : x.kind === "yield" ? "уступка" : x.kind === "reply" ? "right of reply" : "mod. caucus"}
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
            className="h-11 w-11 rounded-md border text-base font-bold"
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
          className="min-h-11 min-w-0 flex-1 basis-40 rounded-md border bg-transparent px-3 text-sm outline-none focus:border-[var(--mun-gold)]"
          style={{ borderColor: "var(--mun-line-2)", color: "var(--mun-ink)" }}
        />
      </div>
    </li>
  );
}

export default function StatsTab({ s, dispatch }: { s: ChairSession; dispatch: D }) {
  const [all, setAll] = useState(false);
  const [sort, setSort] = useState<{ key: StatsSortKey; dir: 1 | -1 }>({ key: "rank", dir: -1 });
  const [open, setOpen] = useState<string | null>(null);
  const base = delegationStats(s);
  const rank = new Map(base.map((r, i) => [r.id, i + 1]));
  const rows = sortStats(base, sort.key, sort.dir);
  const liveIds = new Set([s.gsl.floor?.speechId, s.caucus?.list.floor?.speechId, s.reply?.speechId].filter(Boolean) as string[]);
  const speeches = s.speeches.slice().reverse();
  const shown = all ? speeches : speeches.slice(0, 10);
  const awards = base.filter((r) => r.award);

  const head = (c: (typeof COLS)[number]) => {
    const on = sort.key === c.key;
    return (
      <th key={c.key} className={`py-1.5 pr-2 font-semibold ${c.right ? "text-right" : ""}`} aria-sort={on ? (sort.dir === 1 ? "ascending" : "descending") : "none"} title={c.title}>
        <button
          type="button"
          className="inline-flex min-h-9 items-center gap-0.5 uppercase"
          style={{ color: on ? "var(--mun-ink)" : undefined }}
          onClick={() => setSort((x) => (x.key === c.key ? { key: c.key, dir: x.dir === 1 ? -1 : 1 } : { key: c.key, dir: c.key === "name" || c.key === "rank" ? (c.key === "rank" ? -1 : 1) : -1 }))}
        >
          {c.label}
          {on && (sort.dir === 1 ? <I.ChevronUp size={12} /> : <I.ChevronDown size={12} />)}
        </button>
      </th>
    );
  };

  return (
    <div className="space-y-4">
      {awards.length > 0 && (
        <Panel title="Кандидаты на награды" hint="Видно только чеирам; в отчёт для печати попадают.">
          <ul className="flex flex-wrap gap-2">
            {awards.map((r) => (
              <li key={r.id} className="inline-flex min-h-10 items-center gap-2 rounded-md border px-2.5" style={{ borderColor: soft("gold", 50), background: soft("gold", 8) }}>
                <Flag iso={r.iso} name={r.name} size="sm" /> <b translate="no">{r.name}</b> <Tag tone="gold">{AWARD_LABEL[r.award!]}</Tag>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel title="Делегации" hint="Порядок # — подсказка для наград: средняя оценка чеира, потом выступления и время. Нажмите на строку — награда, заметки, оценки.">
        {base.length === 0 ? (
          <p className="text-sm" style={{ color: "var(--mun-muted)" }}>Делегаций пока нет.</p>
        ) : (
          <div className="-mx-4 overflow-x-auto px-4">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="text-left text-[11px] tracking-wide" style={{ color: "var(--mun-muted)" }}>{COLS.map(head)}</tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const i = rank.get(r.id)!;
                  const isOpen = open === r.id;
                  return (
                    <Fragment key={r.id}>
                      <tr
                        className="cursor-pointer border-t"
                        style={{ borderColor: "var(--mun-line-2)", background: isOpen ? soft("gold", 6) : undefined }}
                        onClick={() => setOpen(isOpen ? null : r.id)}
                        aria-expanded={isOpen}
                      >
                        <td className="py-2 pr-2 font-bold tabular-nums" style={{ color: i <= 3 && (r.avg || r.speeches) ? "var(--mun-gold)" : "var(--mun-faint)" }}>{i}</td>
                        <td className="py-2 pr-2">
                          <span className="flex min-w-0 items-center gap-2">
                            <Flag iso={r.iso} name={r.name} size="sm" />
                            <span className="truncate font-semibold" translate="no">{r.name}</span>
                            {r.award && <Tag tone="gold">{r.award.toUpperCase()}</Tag>}
                            {s.notes[r.id] && <I.Note size={14} color="var(--mun-faint)" />}
                          </span>
                        </td>
                        <td className="py-2 pr-2 text-right tabular-nums">{r.speeches}</td>
                        <td className="py-2 pr-2 text-right tabular-nums">{fmtClock(r.ms)}</td>
                        <td className="py-2 pr-2 text-right tabular-nums">{r.pois}</td>
                        <td className="py-2 pr-2 text-right tabular-nums">{r.points + r.replies}</td>
                        <td className="py-2 pr-2 text-right tabular-nums">{r.motions ? `${r.motionsPassed}/${r.motions}` : "0"}</td>
                        <td className="py-2 pr-2 text-right tabular-nums">{r.amendments}</td>
                        <td className="py-2 pr-2 text-right tabular-nums">{r.sponsored}/{r.signed}</td>
                        <td className="py-2 pr-2 text-right font-bold tabular-nums">{r.avg != null ? r.avg.toFixed(1).replace(".", ",") : "—"}</td>
                      </tr>
                      {isOpen && (
                        <tr style={{ background: soft("gold", 4) }}>
                          <td colSpan={COLS.length} className="px-2"><DelegationDetails s={s} r={r} dispatch={dispatch} /></td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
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
            {speeches.length > 10 && (
              <Btn size="sm" kind="ghost" className="mt-3" onClick={() => setAll((v) => !v)}>
                {all ? "Только последние" : `Показать все (${speeches.length})`}
              </Btn>
            )}
          </>
        )}
      </Panel>

      <Panel title="Итоги заседания" hint="Отчёт для печати или PDF (статистика, награды, документы, голосования, заметки, журнал), таблица для Excel и текст для секретариата.">
        <ExportBox s={s} />
      </Panel>
    </div>
  );
}
