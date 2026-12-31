"use client";

import { useState } from "react";
import * as I from "@/components/icons";
import {
  activeClocks, caucusSpeakers, clockOver, clockProgress, clockRaw, clockRunning, delName, delegationById, fmtClock,
  type ChairActionBody, type ChairSession,
} from "@/lib/munChair";
import { chairUid } from "./useChairSession";
import { unlockSound } from "./sound";
import { Btn, IsoBadge, Tag, soft } from "./ui";

// «Сейчас»: что на трибуне, большой таймер (старт/пауза/сброс, быстрые значения), «Следующий», уступка времени,
// общее время кокуса и выход из перерыва/голосования. Слева на ноутбуке, сверху на телефоне.

type D = (a: ChairActionBody) => void;

export const MODE_LABEL: Record<ChairSession["mode"], string> = {
  gsl: "General Speakers' List",
  caucus: "Кокус",
  suspended: "Перерыв",
  voting: "Голосование",
  adjourned: "Заседание закрыто",
};

export function modeTitle(s: ChairSession): string {
  if (s.mode === "caucus" && s.caucus && !s.caucus.ended) return s.caucus.kind === "mod" ? "Moderated caucus" : "Unmoderated caucus";
  return MODE_LABEL[s.mode];
}

function quickValues(s: ChairSession): number[] {
  if (s.mode === "gsl" || (s.mode === "caucus" && s.caucus?.kind === "mod")) return [30, 45, 60, 90, 120];
  if (s.mode === "caucus") return [300, 600, 900, 1200];
  if (s.mode === "suspended") return [300, 600, 900, 1800];
  return [60, 120, 300];
}
const quickLabel = (sec: number) => (sec < 60 ? `${sec} с` : sec % 60 ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}` : `${sec / 60} мин`);

export function TimerFace({ s, now, size = "lg" }: { s: ChairSession; now: number; size?: "lg" | "sm" }) {
  const { main } = activeClocks(s);
  if (!main) return <span className="font-bold tabular-nums">—</span>;
  const raw = clockRaw(main, now);
  const over = clockOver(main, now);
  const warn = raw > 0 && raw <= 10_000 && clockRunning(main);
  const color = over > 0 ? "var(--mun-red)" : warn ? "var(--mun-amber)" : "var(--mun-ink)";
  return (
    <span className="font-bold tabular-nums tracking-tight" style={{ color, fontSize: size === "lg" ? "clamp(56px, 9vw, 104px)" : undefined, lineHeight: 1 }} aria-live="off">
      {over > 0 ? `+${fmtClock(over)}` : fmtClock(raw)}
    </span>
  );
}

export default function NowPanel({ s, now, dispatch, canEdit }: { s: ChairSession; now: number; dispatch: D; canEdit: boolean }) {
  const [yieldOpen, setYieldOpen] = useState(false);
  const { main, total, list } = activeClocks(s);
  const running = clockRunning(main);
  const caucus = s.mode === "caucus" && s.caucus && !s.caucus.ended ? s.caucus : null;
  const listName = caucus?.kind === "mod" ? "caucus" : "gsl";
  const floor = list?.floor ?? null;
  const speaker = delegationById(s, floor?.delegationId);
  const nextUp = list?.queue[0] ? delegationById(s, list.queue[0]) : null;
  const custom = main ? Math.round(main.durationMs / 1000) : 0;
  const quick = quickValues(s);
  const present = s.delegations.filter((d) => d.attendance !== "absent" && d.id !== floor?.delegationId);

  const toggle = () => {
    unlockSound();
    dispatch({ t: "timer", op: running ? "pause" : "start" });
  };

  return (
    <section className="overflow-hidden rounded-lg border" style={{ background: "var(--mun-surface)", borderColor: "var(--mun-line)" }} aria-label="Сейчас на заседании">
      <div className="flex items-center justify-between gap-2 border-b px-4 py-2.5" style={{ borderColor: "var(--mun-line-2)", background: soft("gold", 8) }}>
        <div className="min-w-0">
          <div className="text-[11px] font-bold uppercase tracking-[0.14em]" style={{ color: "var(--mun-gold)" }}>{modeTitle(s)}</div>
          {caucus?.topic && <div className="truncate text-sm font-semibold" translate="no">{caucus.topic}</div>}
        </div>
        {caucus && (
          <Btn size="sm" kind="ghost" disabled={!canEdit} onClick={() => dispatch({ t: "caucusEnd" })}>
            Завершить кокус
          </Btn>
        )}
      </div>

      <div className="space-y-4 p-4">
        {list && (
          <div className="flex min-h-12 items-center gap-3">
            {speaker ? (
              <>
                <IsoBadge iso={speaker.iso} name={speaker.name} size="lg" />
                <div className="min-w-0">
                  <div className="truncate font-[family-name:var(--font-mag)] text-2xl font-semibold leading-tight" translate="no">{speaker.name}</div>
                  <div className="mt-0.5 flex flex-wrap gap-1.5 text-xs" style={{ color: "var(--mun-muted)" }}>
                    {floor?.kind === "yield" && <Tag tone="blue">Время от {delName(s, floor.from)}</Tag>}
                    {floor?.kind === "questions" && <Tag tone="amber">Вопросы</Tag>}
                    {floor?.kind === "speech" && <span>на трибуне</span>}
                  </div>
                </div>
              </>
            ) : (
              <div className="text-sm" style={{ color: "var(--mun-muted)" }}>
                {list.queue.length ? "Трибуна свободна — дайте слово следующему." : "Никто не выступает. Добавьте делегации в список во вкладке «Спикеры»."}
              </div>
            )}
          </div>
        )}

        {s.mode === "suspended" && !main && <div className="text-lg font-semibold">Перерыв без таймера</div>}
        {s.mode === "adjourned" && <div className="font-[family-name:var(--font-mag)] text-2xl font-semibold">Заседание закрыто</div>}

        {main && (
          <div>
            <div className="flex items-end justify-between gap-3">
              <TimerFace s={s} now={now} />
              <div className="pb-2 text-right text-xs" style={{ color: "var(--mun-muted)" }}>
                из {fmtClock(main.durationMs)}
                {running && <div className="mt-0.5 font-semibold" style={{ color: "var(--mun-green)" }}>идёт</div>}
              </div>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full" style={{ background: "var(--mun-bg)" }}>
              <div className="h-full rounded-full" style={{ width: `${clockProgress(main, now) * 100}%`, background: clockOver(main, now) > 0 ? "var(--mun-red)" : "var(--mun-gold)", transition: "width 0.25s linear" }} />
            </div>
          </div>
        )}

        {caucus && total && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md px-3 py-2 text-sm" style={{ background: "var(--mun-bg)" }}>
            <span>
              Общее время: <b className="tabular-nums" style={{ color: clockOver(total, now) > 0 ? "var(--mun-red)" : undefined }}>{clockOver(total, now) > 0 ? "вышло" : fmtClock(clockRaw(total, now))}</b>
            </span>
            {caucus.kind === "mod" && (() => {
              const c = caucusSpeakers(s, caucus);
              return <span>Ораторов: <b>{c.spoke} из {c.max}</b></span>;
            })()}
          </div>
        )}

        {main && (
          <fieldset disabled={!canEdit} className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <Btn kind="gold" size="lg" onClick={toggle} className="min-w-32 flex-1 sm:flex-none" aria-keyshortcuts="Space">
                {running ? <><I.Pause size={18} /> Пауза</> : <><I.PlayArrow size={18} /> Старт</>}
              </Btn>
              <Btn size="lg" onClick={() => dispatch({ t: "timer", op: "reset" })} aria-label="Сбросить таймер">
                <I.Undo size={18} /> Сброс
              </Btn>
              {list && (
                <Btn
                  size="lg"
                  kind={floor ? "soft" : "gold"}
                  className="flex-1"
                  onClick={() => dispatch({ t: "next", list: listName, speechId: chairUid(8) })}
                  disabled={!list.queue.length && !floor}
                  aria-keyshortcuts="N"
                >
                  {nextUp ? (
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className="shrink-0">Следующий:</span> <span className="truncate" translate="no">{nextUp.name}</span>
                    </span>
                  ) : floor ? "Закончить выступление" : "Очередь пуста"}
                  <I.ChevronRight size={18} />
                </Btn>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {quick.map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => dispatch({ t: "timerSet", ms: sec * 1000 })}
                  className="min-h-10 rounded-md border px-3 text-sm font-semibold"
                  style={sec === custom ? { background: "var(--mun-blue-soft)", borderColor: "var(--mun-blue)", color: "var(--mun-ink)" } : { borderColor: "var(--mun-line-2)", color: "var(--mun-muted)" }}
                >
                  {quickLabel(sec)}
                </button>
              ))}
              <label className="inline-flex min-h-10 items-center gap-1 rounded-md border px-2 text-sm" style={{ borderColor: "var(--mun-line-2)", color: "var(--mun-muted)" }}>
                <span className="sr-only">Своё время, секунд</span>
                <input
                  key={custom}
                  defaultValue={custom}
                  inputMode="numeric"
                  className="w-12 bg-transparent text-center font-semibold outline-none"
                  style={{ color: "var(--mun-ink)" }}
                  onBlur={(e) => {
                    const v = Number(e.target.value.replace(/\D/g, ""));
                    if (v > 0 && v !== custom) dispatch({ t: "timerSet", ms: v * 1000 });
                  }}
                  onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                />
                с
              </label>
            </div>

            {s.mode === "gsl" && floor?.kind === "speech" && (
              <div className="rounded-md border p-3" style={{ borderColor: "var(--mun-line-2)" }}>
                <div className="mb-2 text-[13px] font-semibold" style={{ color: "var(--mun-muted)" }}>Уступить оставшееся время (yield)</div>
                <div className="flex flex-wrap gap-2">
                  <Btn size="sm" onClick={() => dispatch({ t: "yield", to: "chair" })}>Председателю</Btn>
                  <Btn size="sm" onClick={() => dispatch({ t: "yield", to: "questions" })}>На вопросы</Btn>
                  <Btn size="sm" onClick={() => setYieldOpen((x) => !x)} aria-expanded={yieldOpen}>Делегации</Btn>
                </div>
                {yieldOpen && (
                  <select
                    className="mt-2 min-h-10 w-full rounded-md border bg-[var(--mun-bg)] px-2 text-[15px]"
                    style={{ borderColor: "var(--mun-line-2)", color: "var(--mun-ink)" }}
                    defaultValue=""
                    aria-label="Кому уступить время"
                    onChange={(e) => {
                      if (!e.target.value) return;
                      dispatch({ t: "yield", to: "delegation", delegationId: e.target.value, speechId: chairUid(8) });
                      setYieldOpen(false);
                    }}
                  >
                    <option value="">Выберите делегацию…</option>
                    {present.map((d) => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                )}
              </div>
            )}
          </fieldset>
        )}

        {canEdit && (s.mode === "suspended" || s.mode === "voting" || s.mode === "adjourned") && (
          <Btn kind={s.mode === "suspended" ? "gold" : "soft"} onClick={() => dispatch({ t: "mode", mode: "gsl" })} className="w-full">
            {s.mode === "suspended" ? "Продолжить заседание" : s.mode === "voting" ? "Вернуться к дебатам" : "Возобновить заседание"}
          </Btn>
        )}
      </div>
    </section>
  );
}
