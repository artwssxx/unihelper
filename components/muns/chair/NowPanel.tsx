"use client";

import { useState } from "react";
import * as I from "@/components/icons";
import {
  MOTION_LABEL, activeClocks, activeVoteOf, caucusSpeakers, clockOver, clockProgress, clockRaw, clockRunning, delName, delegationById, fmtClock, poiAllowed,
  type ChairActionBody, type ChairSession, type Clock,
} from "@/lib/munChair";
import { chairUid } from "./useChairSession";
import { unlockSound } from "./sound";
import { Btn, DelegationGrid, Flag, Tag, quickLabel, soft } from "./ui";
import css from "./chair.module.css";

// «Сейчас»: режим заседания, кто на трибуне (крупный флаг), большой таймер (старт/пауза, сброс, +15 с, быстрые
// значения), «Следующий», уступка времени (председателю, делегации, на вопросы), вопросы к оратору (POI) со своим
// таймером, right of reply, общее время кокуса и продление. Слева на ноутбуке, сверху на телефоне.

type D = (a: ChairActionBody) => void;
export type GotoTab = "roll" | "speakers" | "motions" | "voting" | "docs" | "log" | "stats";

export const MODE_LABEL: Record<ChairSession["mode"], string> = {
  gsl: "General Speakers' List",
  caucus: "Кокус",
  suspended: "Перерыв",
  voting: "Voting procedure",
  adjourned: "Заседание закрыто",
};

export function modeTitle(s: ChairSession): string {
  if (s.reply) return "Right of reply";
  if (s.mode === "caucus" && s.caucus && !s.caucus.ended) return s.caucus.kind === "mod" ? "Moderated caucus" : s.caucus.kind === "consult" ? "Consultation of the whole" : "Unmoderated caucus";
  return MODE_LABEL[s.mode];
}

function quickValues(s: ChairSession): number[] {
  if (s.reply) return [15, 30, 45, 60];
  if (s.mode === "gsl" || (s.mode === "caucus" && s.caucus?.kind === "mod")) return [30, 45, 60, 90, 120];
  if (s.mode === "caucus" && s.caucus?.kind === "consult") return [300, 600, 900];
  if (s.mode === "caucus") return [300, 600, 900, 1200];
  if (s.mode === "suspended") return [300, 600, 900, 1800];
  return [60, 120, 300];
}

export function clockColor(c: Clock, now: number) {
  const raw = clockRaw(c, now);
  if (raw < 0) return "var(--mun-red)";
  if (raw <= 10_000 && clockRunning(c) && c.durationMs > 15_000) return "var(--mun-amber)";
  return "var(--mun-ink)";
}

export function TimerFace({ s, now, size = "lg" }: { s: ChairSession; now: number; size?: "lg" | "sm" }) {
  const { main } = activeClocks(s);
  if (!main) return <span className={`${css.timer} font-bold`}>—</span>;
  const over = clockOver(main, now);
  return (
    <span className={css.timer} style={{ color: clockColor(main, now), fontSize: size === "lg" ? "clamp(64px, 8.6vw, 118px)" : undefined }} aria-live="off">
      {over > 0 ? `+${fmtClock(over)}` : fmtClock(clockRaw(main, now))}
    </span>
  );
}

function Bar({ c, now, thin = false }: { c: Clock; now: number; thin?: boolean }) {
  return (
    <div className={`${thin ? "h-1.5" : "h-2"} overflow-hidden rounded-full`} style={{ background: "var(--mun-bg)" }}>
      <div className="h-full rounded-full" style={{ width: `${clockProgress(c, now) * 100}%`, background: clockOver(c, now) > 0 ? "var(--mun-red)" : "var(--mun-gold)", transition: "width 0.25s linear" }} />
    </div>
  );
}

export default function NowPanel({ s, now, dispatch, canEdit, onGoto }: { s: ChairSession; now: number; dispatch: D; canEdit: boolean; onGoto: (t: GotoTab) => void }) {
  const [pane, setPane] = useState<null | "yieldTo" | "questions" | "poi" | "extend">(null);
  const [poiMax, setPoiMax] = useState(0);
  const { main, total, list, listName, reply } = activeClocks(s);
  const running = clockRunning(main);
  const caucus = s.mode === "caucus" && s.caucus && !s.caucus.ended ? s.caucus : null;
  const floor = reply ? null : list?.floor ?? null;
  const speaker = reply ? delegationById(s, s.reply!.delegationId) : delegationById(s, floor?.delegationId);
  const upNext = (list?.queue ?? []).map((id) => delegationById(s, id)).filter(Boolean).slice(0, 4);
  const custom = main ? Math.round(main.durationMs / 1000) : 0;
  const present = s.delegations.filter((d) => d.attendance !== "absent" && d.id !== speaker?.id);
  const canPoi = poiAllowed(s);
  const vote = activeVoteOf(s);
  const floorMotion = s.floorMotion ? s.motions.find((m) => m.id === s.floorMotion) : null;
  const pendingMotions = s.motions.filter((m) => m.status === "pending").length;

  const toggle = () => {
    unlockSound();
    if (floor?.asking) dispatch({ t: "poiAnswer" });
    else dispatch({ t: "timer", op: running ? "pause" : "start", speechId: chairUid(8) });
  };
  const next = () => listName && dispatch({ t: "next", list: listName, speechId: chairUid(8), ifFloor: list?.floor?.speechId ?? null });

  return (
    <section className="overflow-hidden rounded-lg border" style={{ background: "var(--mun-surface)", borderColor: "var(--mun-line)" }} aria-label="Сейчас на заседании">
      <div className="flex items-center justify-between gap-2 border-b px-4 py-2" style={{ borderColor: "var(--mun-line-2)", background: soft("gold", 8) }}>
        <div className="min-w-0">
          <div className="mun-code flex items-center gap-2 font-bold" style={{ color: "var(--mun-gold)" }}>
            {running && <span className={css.live} aria-hidden />}
            {modeTitle(s)}
          </div>
          {caucus?.topic && !reply && <div className="truncate text-sm font-bold" translate="no">{caucus.topic}</div>}
        </div>
        {caucus && !reply && (
          <div className="flex shrink-0 gap-1.5">
            <Btn size="sm" kind="ghost" disabled={!canEdit} onClick={() => setPane(pane === "extend" ? null : "extend")} aria-expanded={pane === "extend"}>Продлить</Btn>
            <Btn size="sm" kind="ghost" disabled={!canEdit} onClick={() => dispatch({ t: "caucusEnd" })}>Завершить</Btn>
          </div>
        )}
      </div>

      <fieldset disabled={!canEdit} className="min-w-0 space-y-4 p-4">
        {pane === "extend" && caucus && (
          <div className="flex flex-wrap items-center gap-2 rounded-md border p-2.5" style={{ borderColor: "var(--mun-line-2)" }}>
            <span className="text-[13px] font-semibold" style={{ color: "var(--mun-muted)" }}>Продлить решением председателя:</span>
            {[60, 120, 300].map((sec) => (
              <Btn key={sec} size="sm" onClick={() => { dispatch({ t: "caucusExtend", sec }); setPane(null); }}>+{quickLabel(sec)}</Btn>
            ))}
            <span className="w-full text-xs" style={{ color: "var(--mun-faint)" }}>По правилам продление — моушеном Extend caucus (вкладка «Моушены»).</span>
          </div>
        )}

        {/* кто говорит */}
        {(list || reply) && (
          <div className="flex min-h-14 items-center gap-3">
            {speaker ? (
              <>
                <Flag iso={speaker.iso} name={speaker.name} size="xl" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[26px] font-extrabold leading-tight tracking-tight" translate="no">{speaker.name}</div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs" style={{ color: "var(--mun-muted)" }}>
                    {reply && <Tag tone="amber">Right of reply{s.reply!.against ? <>&nbsp;· на <span translate="no">&nbsp;{delName(s, s.reply!.against)}</span></> : null}</Tag>}
                    {floor?.kind === "yield" && <Tag tone="blue">Время от <span translate="no">&nbsp;{delName(s, floor.from)}</span></Tag>}
                    {floor?.kind === "questions" && <Tag tone="amber">Вопросы · {floor.pois}{floor.poiMax ? ` из ${floor.poiMax}` : ""}</Tag>}
                    {floor?.kind === "speech" && listName === "caucus" && floor.pois > 0 && <Tag tone="amber">Вопросов: {floor.pois}</Tag>}
                    {floor?.kind === "speech" && <span>на трибуне</span>}
                  </div>
                </div>
              </>
            ) : (
              <div className="text-sm" style={{ color: "var(--mun-muted)" }}>
                {list?.queue.length ? "Трибуна свободна — дайте слово следующему." : "Никто не выступает. Добавьте делегации в список во вкладке «Спикеры»."}
              </div>
            )}
          </div>
        )}

        {s.mode === "suspended" && !main && <div className="text-lg font-bold">Перерыв без таймера</div>}
        {s.mode === "adjourned" && !reply && <div className="text-2xl font-extrabold">Заседание закрыто</div>}

        {/* вопрос идёт */}
        {floor?.asking && (
          <div className="flex flex-wrap items-center gap-3 rounded-md border px-3 py-2.5" style={{ borderColor: soft("amber", 55), background: soft("amber", 12) }}>
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-semibold" style={{ color: "var(--mun-muted)" }}>Point of information — вопрос задаёт</div>
              <div className="flex items-center gap-2 font-bold">
                {floor.asker ? <><Flag iso={delegationById(s, floor.asker)?.iso ?? null} name={delName(s, floor.asker)} size="sm" /> <span translate="no">{delName(s, floor.asker)}</span></> : "делегация"}
              </div>
            </div>
            {list?.aux && <span className={`${css.timer} text-3xl`} style={{ color: clockColor(list.aux, now) }}>{clockOver(list.aux, now) > 0 ? `+${fmtClock(clockOver(list.aux, now))}` : fmtClock(clockRaw(list.aux, now))}</span>}
            <Btn kind="gold" onClick={() => dispatch({ t: "poiAnswer" })} aria-keyshortcuts="Space">Ответ <I.ChevronRight size={16} /></Btn>
          </div>
        )}

        {/* таймер */}
        {main && (
          <div>
            <div className="flex items-end justify-between gap-3">
              <TimerFace s={s} now={now} />
              <div className="pb-2 text-right text-xs" style={{ color: "var(--mun-muted)" }}>
                из {fmtClock(main.durationMs)}
                <div className="mt-0.5 font-semibold" style={{ color: floor?.asking ? "var(--mun-amber)" : running ? "var(--mun-green)" : "var(--mun-faint)" }}>{floor?.asking ? "вопрос" : running ? "идёт" : "стоит"}</div>
              </div>
            </div>
            <div className="mt-2"><Bar c={main} now={now} /></div>
          </div>
        )}

        {caucus && total && (
          <div className="rounded-md px-3 py-2 text-sm" style={{ background: "var(--mun-bg)" }}>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>
                Общее время: <b className="tabular-nums" style={{ color: clockOver(total, now) > 0 ? "var(--mun-red)" : undefined }}>{clockOver(total, now) > 0 ? "вышло" : fmtClock(clockRaw(total, now))}</b>
              </span>
              {caucus.kind === "mod" && (() => {
                const c = caucusSpeakers(s, caucus);
                return <span>Ораторов: <b>{c.spoke} из {c.max}</b></span>;
              })()}
              {caucus.proposer && caucus.proposerPos !== "none" && <span style={{ color: "var(--mun-muted)" }}>Автор — {caucus.proposerPos === "first" ? "первым" : "последним"}</span>}
            </div>
            <div className="mt-1.5"><Bar c={total} now={now} thin /></div>
          </div>
        )}

        {main && (
          <div className="space-y-3">
            <div className="grid grid-cols-[1fr_auto_auto] gap-2">
              <Btn kind="gold" size="lg" onClick={toggle} aria-keyshortcuts="Space">
                {floor?.asking ? <>Ответ</> : running ? <><I.Pause size={18} /> Пауза</> : <><I.PlayArrow size={18} /> Старт</>}
              </Btn>
              <Btn size="lg" onClick={() => dispatch({ t: "timerAdd", ms: 15_000 })} aria-label="Добавить 15 секунд" aria-keyshortcuts="+">+15 с</Btn>
              <Btn size="lg" onClick={() => dispatch({ t: "timer", op: "reset" })} aria-label="Сбросить таймер" aria-keyshortcuts="R"><I.Undo size={18} /></Btn>
              {list && (
                <Btn
                  size="lg"
                  kind={floor ? "soft" : "gold"}
                  className="col-span-3 min-w-0"
                  onClick={next}
                  disabled={!list.queue.length && !floor}
                  aria-keyshortcuts="N"
                >
                  {upNext[0] ? (
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="shrink-0">Следующий</span>
                      <Flag iso={upNext[0]!.iso} name={upNext[0]!.name} size="sm" />
                      <span className="truncate" translate="no">{upNext[0]!.name}</span>
                    </span>
                  ) : floor ? "Закончить выступление" : "Очередь пуста"}
                  <I.ChevronRight size={18} />
                </Btn>
              )}
              {reply && (
                <Btn size="lg" kind="soft" className="col-span-3" onClick={() => dispatch({ t: "replyEnd" })}>
                  Закончить ответ <I.ChevronRight size={18} />
                </Btn>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {quickValues(s).map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => dispatch({ t: "timerSet", ms: sec * 1000 })}
                  className={`${css.btn} min-h-10 rounded-md border px-2.5 text-sm font-semibold`}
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

            {/* уступка времени — только в GSL и только сам оратор */}
            {s.mode === "gsl" && floor?.kind === "speech" && (
              <div className="rounded-md border p-3" style={{ borderColor: "var(--mun-line-2)" }}>
                <div className="mb-2 text-[13px] font-semibold" style={{ color: "var(--mun-muted)" }}>Оратор уступает оставшееся время (yield)</div>
                <div className="grid grid-cols-3 gap-2">
                  <Btn size="sm" onClick={() => dispatch({ t: "yield", to: "chair" })}>Председателю</Btn>
                  <Btn size="sm" kind={pane === "yieldTo" ? "gold" : "soft"} onClick={() => setPane(pane === "yieldTo" ? null : "yieldTo")} aria-expanded={pane === "yieldTo"}>Делегации</Btn>
                  <Btn size="sm" kind={pane === "questions" ? "gold" : "soft"} onClick={() => setPane(pane === "questions" ? null : "questions")} aria-expanded={pane === "questions"}>На вопросы</Btn>
                </div>
                {pane === "yieldTo" && (
                  <div className="mt-3">
                    <DelegationGrid
                      delegations={present}
                      empty="Нет других присутствующих делегаций."
                      maxH="max-h-56"
                      autoFocus
                      onPick={(d) => {
                        dispatch({ t: "yield", to: "delegation", delegationId: d.id, speechId: chairUid(8) });
                        setPane(null);
                      }}
                    />
                  </div>
                )}
                {pane === "questions" && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span className="text-sm" style={{ color: "var(--mun-muted)" }}>Сколько вопросов:</span>
                    {[0, 1, 2, 3].map((n) => (
                      <button key={n} type="button" onClick={() => setPoiMax(n)} className={`${css.btn} min-h-10 rounded-md border px-3 text-sm font-semibold`} style={n === poiMax ? { background: "var(--mun-blue-soft)", borderColor: "var(--mun-blue)" } : { borderColor: "var(--mun-line-2)", color: "var(--mun-muted)" }}>
                        {n === 0 ? "сколько успеют" : n}
                      </button>
                    ))}
                    <Btn size="sm" kind="gold" onClick={() => { dispatch({ t: "yield", to: "questions", max: poiMax }); setPane(null); }}>Уступить</Btn>
                  </div>
                )}
              </div>
            )}

            {/* вопросы к оратору */}
            {canPoi && (
              <div className="rounded-md border p-3" style={{ borderColor: "var(--mun-line-2)" }}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold" style={{ color: "var(--mun-muted)" }}>
                    Point of information{s.settings.poiSec ? ` · ${quickLabel(s.settings.poiSec)} на вопрос` : ""} — время на вопрос не идёт в зачёт оратору
                  </span>
                  <Btn size="sm" kind={pane === "poi" ? "gold" : "soft"} onClick={() => setPane(pane === "poi" ? null : "poi")} aria-expanded={pane === "poi"}>
                    Вопрос
                  </Btn>
                </div>
                {pane === "poi" && (
                  <div className="mt-3">
                    <DelegationGrid
                      delegations={present}
                      maxH="max-h-56"
                      autoFocus
                      onPick={(d) => {
                        unlockSound();
                        dispatch({ t: "poiAsk", id: chairUid(8), delegationId: d.id });
                        setPane(null);
                      }}
                    />
                  </div>
                )}
              </div>
            )}
            {s.mode === "gsl" && floor?.kind === "speech" && (
              <p className="text-xs" style={{ color: "var(--mun-faint)" }}>Вопросы (POI) во время выступления в GSL не задают — только если оратор уступит время на вопросы.</p>
            )}
          </div>
        )}

        {upNext.length > 1 && (
          <div>
            <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider" style={{ color: "var(--mun-faint)" }}>Потом</div>
            <ol className="flex flex-wrap gap-1.5">
              {upNext.slice(1).map((d, i) => (
                <li key={d!.id} className="inline-flex min-h-9 items-center gap-1.5 rounded-md border px-2 text-sm" style={{ borderColor: "var(--mun-line-2)" }}>
                  <span className="font-bold tabular-nums" style={{ color: "var(--mun-faint)" }}>{i + 2}</span>
                  <Flag iso={d!.iso} name={d!.name} size="xs" />
                  <span className="max-w-[9rem] truncate font-semibold" translate="no">{d!.name}</span>
                </li>
              ))}
              {(list?.queue.length ?? 0) > 4 && <li className="inline-flex min-h-9 items-center px-1 text-sm" style={{ color: "var(--mun-muted)" }}>+{(list?.queue.length ?? 0) - 4}</li>}
            </ol>
          </div>
        )}

        {/* что ждёт решения */}
        {(floorMotion || vote || (pendingMotions > 0 && !floorMotion)) && (
          <div className="space-y-2">
            {floorMotion && (
              <button type="button" onClick={() => onGoto("motions")} className={`${css.tile} flex min-h-11 w-full items-center gap-2 rounded-md border px-3 text-left text-sm`} style={{ borderColor: soft("gold", 55), background: soft("gold", 10) }}>
                <I.Flag size={16} color="var(--mun-gold)" />
                <span className="min-w-0 flex-1 truncate"><b>Моушен на голосовании:</b> {MOTION_LABEL[floorMotion.kind]}</span>
                <I.ChevronRight size={16} />
              </button>
            )}
            {!floorMotion && pendingMotions > 0 && (
              <button type="button" onClick={() => onGoto("motions")} className={`${css.tile} flex min-h-11 w-full items-center gap-2 rounded-md border px-3 text-left text-sm`} style={{ borderColor: "var(--mun-line-2)" }}>
                <I.Flag size={16} color="var(--mun-gold)" />
                <span className="min-w-0 flex-1">Моушенов на рассмотрении: <b>{pendingMotions}</b></span>
                <I.ChevronRight size={16} />
              </button>
            )}
            {vote && (
              <button type="button" onClick={() => onGoto("voting")} className={`${css.tile} flex min-h-11 w-full items-center gap-2 rounded-md border px-3 text-left text-sm`} style={{ borderColor: soft("green", 55), background: soft("green", 10) }}>
                <I.Check size={16} color="var(--mun-green)" />
                <span className="min-w-0 flex-1 truncate"><b>Идёт голосование:</b> <span translate="no">{vote.title}</span></span>
                <I.ChevronRight size={16} />
              </button>
            )}
          </div>
        )}

        {canEdit && (s.mode === "suspended" || s.mode === "voting" || s.mode === "adjourned") && !reply && (
          <Btn kind={s.mode === "suspended" ? "gold" : "soft"} onClick={() => dispatch({ t: "mode", mode: "gsl" })} className="w-full">
            {s.mode === "suspended" ? "Продолжить заседание" : s.mode === "voting" ? "Вернуться к дебатам" : "Возобновить заседание"}
          </Btn>
        )}
      </fieldset>
    </section>
  );
}
