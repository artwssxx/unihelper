"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as I from "@/components/icons";
import {
  MOTION_RULES, activeClocks, activeVoteOf, canVote, clockRunning, delegationById, displayStage, motionOrder, motionTally, poiAllowed, publicView, quorumInfo,
  resLabel, rollCallView, rollState,
  type ChairActionBody, type ChairSession, type Delegation, type VoteChoice,
} from "@/lib/munChair";
import ProjectorView, { useProjectorTheme } from "./Projector";
import { useFullscreen, useWakeLock } from "./screenTools";
import { unlockSound } from "./sound";
import { Btn, DelegationGrid, Flag, IconBtn, Kbd, inputCls, soft } from "./ui";
import { chairUid } from "./useChairSession";
import css from "./chair.module.css";

// Показ на экране пульта (один ноутбук, экран повторяется на проекторе): пульт становится экраном зала,
// а снизу — компактная панель, которая появляется при движении мыши у нижнего края или касании и прячется
// сама. На панели — только действия текущего этапа. Клавиши пульта работают как обычно, Esc — назад к пульту.
// На экран уходит publicView: заметки, оценки и награды сюда не попадают.

type D = (a: ChairActionBody) => void;
const HIDE_MS = 3500;

function Who({ d, prefix }: { d: Delegation | null; prefix?: ReactNode }) {
  if (!d) return null;
  return (
    <span className="inline-flex w-full min-w-0 items-center gap-2 sm:w-auto">
      {prefix}
      <Flag iso={d.iso} name={d.name} size="md" />
      <b className="truncate" translate="no">{d.name}</b>
    </span>
  );
}

function Counter({ label, value, onChange, tone }: { label: string; value: number; onChange: (v: number) => void; tone: "green" | "red" | "amber" }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-md border px-1" style={{ borderColor: soft(tone, 45), background: soft(tone, 10) }}>
      <span className="px-1 text-sm font-bold" style={{ color: `var(--mun-${tone})` }}>{label}</span>
      <IconBtn label={`${label}: меньше`} onClick={() => onChange(Math.max(0, value - 1))}><I.Minus size={16} /></IconBtn>
      <span className="w-8 text-center text-lg font-extrabold tabular-nums">{value}</span>
      <IconBtn label={`${label}: больше`} onClick={() => onChange(value + 1)}><I.Plus size={16} /></IconBtn>
    </span>
  );
}

/** Действия текущего этапа. */
function StageActions({ s, now, dispatch, onPick }: { s: ChairSession; now: number; dispatch: D; onPick: (p: "yield" | "poi") => void }) {
  const stage = displayStage(s, now);
  const [yes, setYes] = useState(0);
  const [no, setNo] = useState(0);
  const motionId = s.floorMotion;
  useEffect(() => {
    setYes(0);
    setNo(0);
  }, [motionId]);
  const { main, list, listName } = activeClocks(s);
  const timer = (
    <Btn
      kind="gold"
      size="lg"
      onClick={() => {
        unlockSound();
        if (list?.floor?.asking) dispatch({ t: "poiAnswer" });
        else dispatch({ t: "timer", op: clockRunning(main) ? "pause" : "start", speechId: chairUid(8) });
      }}
      aria-keyshortcuts="Space"
    >
      {list?.floor?.asking ? "Ответ" : clockRunning(main) ? <><I.Pause size={18} /> Пауза</> : <><I.PlayArrow size={18} /> Старт</>}
    </Btn>
  );

  switch (stage.kind) {
    case "blackout":
      return <Btn kind="gold" size="lg" onClick={() => dispatch({ t: "screen", patch: { blackout: false } })}>Вернуть экран</Btn>;
    case "announcement":
      return <Btn kind="gold" size="lg" onClick={() => dispatch({ t: "announceClear" })}>Убрать объявление</Btn>;
    case "roll": {
      const v = rollCallView(s)!;
      if (!v.current) {
        return (
          <>
            <span className="text-sm font-semibold">Все отмечены · {v.done}/{v.total}</span>
            <Btn kind="gold" size="lg" onClick={() => dispatch({ t: "rollEnd", record: true })}><I.Check size={18} /> Записать и закончить</Btn>
          </>
        );
      }
      const mark = (attendance: "present" | "voting" | "absent") => dispatch({ t: "rollMark", id: v.current!.id, attendance });
      return (
        <>
          <Who d={v.current} prefix={<span className="text-sm font-semibold tabular-nums" style={{ color: "var(--mun-muted)" }}>{v.index}/{v.total}</span>} />
          <Btn kind="green" size="lg" onClick={() => mark("present")}>Present <Kbd>P</Kbd></Btn>
          <Btn kind="gold" size="lg" onClick={() => mark("voting")}>P&V <Kbd>V</Kbd></Btn>
          <Btn kind="red" size="lg" onClick={() => mark("absent")}>Absent <Kbd>A</Kbd></Btn>
          <Btn onClick={() => dispatch({ t: "rollGoto", index: v.index - 2 })} disabled={v.index <= 1} aria-label="Назад"><I.ChevronLeft size={18} /></Btn>
          <Btn onClick={() => dispatch({ t: "rollGoto", index: v.index })} aria-label="Пропустить"><I.ChevronRight size={18} /></Btn>
          <Btn kind="ghost" onClick={() => dispatch({ t: "rollEnd", record: true })}>Закончить</Btn>
        </>
      );
    }
    case "vote": {
      const v = activeVoteOf(s)!;
      const close = <Btn kind="gold" size="lg" onClick={() => dispatch({ t: "voteClose", id: v.id })}><I.Check size={18} /> Подвести итог</Btn>;
      if (v.mode === "count") {
        return (
          <>
            <Counter label="За" tone="green" value={v.counts.yes} onChange={(x) => dispatch({ t: "voteCounts", id: v.id, ...v.counts, yes: x })} />
            <Counter label="Против" tone="red" value={v.counts.no} onChange={(x) => dispatch({ t: "voteCounts", id: v.id, ...v.counts, no: x })} />
            {v.type === "substantive" && <Counter label="Возд." tone="amber" value={v.counts.abstain} onChange={(x) => dispatch({ t: "voteCounts", id: v.id, ...v.counts, abstain: x })} />}
            {close}
          </>
        );
      }
      const st = rollState(s, v);
      const cur = delegationById(s, st.current);
      const round: 1 | 2 = st.round === 2 ? 2 : 1;
      const ok = (c: VoteChoice) => Boolean(cur) && !(c === "pass" && (v.type !== "substantive" || round === 2)) && canVote(cur, c, { type: v.type, round, passedBefore: v.passed.includes(cur!.id) });
      const cast = (c: VoteChoice) => cur && dispatch({ t: "voteCast", id: v.id, delegationId: cur.id, vote: c });
      return (
        <>
          {cur ? <Who d={cur} prefix={round === 2 ? <span className="text-sm font-bold" style={{ color: "var(--mun-blue)" }}>2-й круг</span> : undefined} /> : <span className="text-sm font-semibold">Все проголосовали</span>}
          {cur && (
            <>
              <Btn kind="green" size="lg" disabled={!ok("yes")} onClick={() => cast("yes")}>За <Kbd>Y</Kbd></Btn>
              <Btn kind="red" size="lg" disabled={!ok("no")} onClick={() => cast("no")}>Против <Kbd>N</Kbd></Btn>
              <Btn kind="amber" size="lg" disabled={!ok("abstain")} onClick={() => cast("abstain")}>Возд. <Kbd>A</Kbd></Btn>
              <Btn size="lg" disabled={!ok("pass")} onClick={() => cast("pass")}>Pass <Kbd>P</Kbd></Btn>
            </>
          )}
          {close}
        </>
      );
    }
    case "motions": {
      const m = motionId ? s.motions.find((x) => x.id === motionId && x.status === "pending") : null;
      if (!m) {
        const first = motionOrder(s.motions)[0];
        return first ? (
          <Btn kind="gold" size="lg" onClick={() => dispatch({ t: "motionFloor", id: first.id })}>На голосование: {MOTION_RULES[first.kind].label}</Btn>
        ) : null;
      }
      const t = motionTally(s, m.kind, yes, no);
      const q = quorumInfo(s);
      return (
        <>
          <span className="w-full truncate text-sm font-bold sm:w-auto sm:max-w-[16rem]">{MOTION_RULES[m.kind].label}</span>
          <Counter label="За" tone="green" value={yes} onChange={setYes} />
          <Counter label="Против" tone="red" value={no} onChange={setNo} />
          {q.procedural > 0 && <Btn onClick={() => { setYes(q.procedural); setNo(0); }}>Все «за»</Btn>}
          <Btn kind={t.passed ? "green" : "red"} size="lg" className="whitespace-nowrap" disabled={yes + no === 0} onClick={() => dispatch({ t: "motionVote", id: m.id, yes, no, caucusId: chairUid(8), voteId: chairUid(8) })}>
            {t.passed ? "Принят" : "Отклонён"} · нужно {t.needed}
          </Btn>
          <Btn kind="ghost" onClick={() => dispatch({ t: "motionFloor", id: null })}>Снять</Btn>
        </>
      );
    }
    case "speech": {
      const f = list?.floor ?? null;
      const nextId = list?.queue[0];
      const nextD = delegationById(s, nextId);
      return (
        <>
          {timer}
          <Btn size="lg" onClick={() => dispatch({ t: "timerAdd", ms: 15_000 })}>+15 с</Btn>
          {listName && (
            <Btn size="lg" disabled={!list?.queue.length && !f} onClick={() => dispatch({ t: "next", list: listName, speechId: chairUid(8), ifFloor: f?.speechId ?? null })} aria-keyshortcuts="N">
              {nextD ? <span className="flex min-w-0 items-center gap-2">Следующий <Flag iso={nextD.iso} name={nextD.name} size="sm" /> <span className="max-w-[9rem] truncate" translate="no">{nextD.name}</span></span> : f ? "Закончить" : "Очередь пуста"}
            </Btn>
          )}
          {s.mode === "gsl" && f?.kind === "speech" && (
            <>
              <Btn onClick={() => dispatch({ t: "yield", to: "chair" })}>Председателю</Btn>
              <Btn onClick={() => onPick("yield")}>Делегации</Btn>
              <Btn onClick={() => dispatch({ t: "yield", to: "questions" })}>На вопросы</Btn>
            </>
          )}
          {poiAllowed(s) && <Btn onClick={() => onPick("poi")}>Вопрос</Btn>}
          {listName === "caucus" && <Btn kind="ghost" onClick={() => dispatch({ t: "caucusEnd" })}>Завершить кокус</Btn>}
        </>
      );
    }
    case "caucus":
      return (
        <>
          {timer}
          <Btn size="lg" onClick={() => dispatch({ t: "timerAdd", ms: 60_000 })}>+1 мин</Btn>
          <Btn kind="ghost" onClick={() => dispatch({ t: "caucusEnd" })}>Завершить кокус</Btn>
        </>
      );
    case "reply":
      return (
        <>
          {timer}
          <Btn size="lg" onClick={() => dispatch({ t: "replyEnd" })}>Закончить ответ</Btn>
        </>
      );
    case "suspended":
      return (
        <>
          {main && timer}
          <Btn kind="gold" size="lg" onClick={() => dispatch({ t: "mode", mode: "gsl" })}>Продолжить заседание</Btn>
        </>
      );
    case "adjourned":
      return <Btn size="lg" onClick={() => dispatch({ t: "mode", mode: "gsl" })}>Возобновить заседание</Btn>;
    case "voting": {
      const drafts = s.resolutions.filter((r) => r.stage === "introduced" || r.stage === "draft").slice(0, 2);
      return (
        <>
          {drafts.map((r) => (
            <Btn key={r.id} kind="gold" size="lg" onClick={() => dispatch({ t: "voteOpen", id: chairUid(8), subject: "resolution", refId: r.id })}>
              Голосовать: <span translate="no">{resLabel(r)}</span>
            </Btn>
          ))}
          <Btn onClick={() => dispatch({ t: "mode", mode: "gsl" })}>Вернуться к дебатам</Btn>
        </>
      );
    }
    default:
      return (
        <>
          {s.delegations.length > 0 && <Btn kind="gold" size="lg" onClick={() => dispatch({ t: "rollStart" })}>Начать перекличку</Btn>}
          {list && list.queue.length > 0 && listName && (
            <Btn size="lg" onClick={() => dispatch({ t: "next", list: listName, speechId: chairUid(8), ifFloor: null })}>Дать слово</Btn>
          )}
        </>
      );
  }
}

export default function PresentMode({ s, now, dispatch, canEdit, onExit }: { s: ChairSession; now: number; dispatch: D; canEdit: boolean; onExit: () => void }) {
  const pub = useMemo(() => publicView(s), [s]);
  const [show, setShow] = useState(true);
  const [hint, setHint] = useState(true);
  const [pick, setPick] = useState<null | "yield" | "poi" | "announce">(null);
  const [text, setText] = useState(s.screen.announce?.text ?? "");
  const [full, setFull] = useState(false);
  const hover = useRef(false);
  const root = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [fs] = useFullscreen();
  const wasFs = useRef(false);
  useProjectorTheme(s.screen.theme);
  useWakeLock(true);

  const poke = (keep = false) => {
    setShow(true);
    clearTimeout(timer.current);
    if (!keep) timer.current = setTimeout(() => !hover.current && setShow(false), HIDE_MS);
  };

  // вышли из полноэкранного режима (Esc в браузере) — назад к пульту
  useEffect(() => {
    if (fs) wasFs.current = true;
    else if (wasFs.current) onExit();
  }, [fs, onExit]);

  // фокус — на экран зала: иначе пробел нажал бы кнопку пульта, оставшуюся под ним
  useEffect(() => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    root.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    poke();
    const h = setTimeout(() => setHint(false), 5000);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("[data-chair-modal]")) {
        if (pick) setPick(null);
        else onExit();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      clearTimeout(h);
      clearTimeout(timer.current);
      window.removeEventListener("keydown", onKey);
    };
  }, [onExit, pick]);

  const { list } = activeClocks(s);
  const speaker = list?.floor?.delegationId;
  const present = s.delegations.filter((d) => d.attendance !== "absent" && d.id !== speaker);
  const stage = displayStage(s, now);
  const firstMotion = motionOrder(s.motions)[0] ?? null;

  return (
    <div
      ref={root}
      tabIndex={-1}
      className={`${s.screen.theme === "dark" ? "mun-dark" : ""} fixed inset-0 z-[88] outline-none`}
      style={{ background: "var(--mun-bg)", cursor: show ? undefined : "none" }}
      onPointerMove={(e) => {
        if (e.clientY > window.innerHeight * 0.72 || show) poke(pick !== null);
      }}
      onPointerDown={() => poke(pick !== null)}
      role="dialog"
      aria-label="Показ на этом экране"
    >
      <ProjectorView s={pub} now={now} />
      <div className={css.dockZone} onPointerEnter={() => poke()} aria-hidden />
      {hint && (
        <div className="pointer-events-none fixed left-1/2 top-4 z-[96] -translate-x-1/2 rounded-md px-4 py-2 text-sm font-semibold" style={{ background: "var(--mun-surface-2)", color: "var(--mun-ink)", boxShadow: "inset 0 0 0 1px var(--mun-line)" }}>
          Панель управления — у нижнего края экрана · Esc — назад к пульту
        </div>
      )}
      <div
        className={`${css.dock} ${show || pick ? "" : css.dockHidden}`}
        onPointerEnter={() => {
          hover.current = true;
          poke(true);
        }}
        onPointerLeave={() => {
          hover.current = false;
          poke(pick !== null);
        }}
        onFocusCapture={() => poke(true)}
      >
        <div className={css.dockInner}>
          {pick === "yield" || pick === "poi" ? (
            <div className="border-b p-3" style={{ borderColor: "var(--mun-line-2)" }}>
              <div className="mb-2 flex items-center justify-between gap-2 text-sm font-semibold">
                <span>{pick === "yield" ? "Кому уступает время" : "Кто задаёт вопрос"}</span>
                <Btn size="sm" kind="ghost" onClick={() => setPick(null)}>Отмена</Btn>
              </div>
              <DelegationGrid
                delegations={present}
                maxH="max-h-[34vh]"
                cols="grid-cols-2 sm:grid-cols-4 lg:grid-cols-6"
                autoFocus
                onPick={(d) => {
                  if (pick === "yield") dispatch({ t: "yield", to: "delegation", delegationId: d.id, speechId: chairUid(8) });
                  else dispatch({ t: "poiAsk", id: chairUid(8), delegationId: d.id });
                  setPick(null);
                  poke();
                }}
              />
            </div>
          ) : pick === "announce" ? (
            <form
              className="flex flex-wrap items-center gap-2 border-b p-3"
              style={{ borderColor: "var(--mun-line-2)" }}
              onSubmit={(e) => {
                e.preventDefault();
                dispatch({ t: "announce", text, full });
                setPick(null);
                poke();
              }}
            >
              <input value={text} onChange={(e) => setText(e.target.value)} className={`${inputCls} min-w-0 flex-1 basis-60`} maxLength={280} placeholder="Например: Lunch until 13:00" aria-label="Текст объявления" autoFocus translate="no" />
              <label className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold">
                <input type="checkbox" checked={full} onChange={(e) => setFull(e.target.checked)} className="h-5 w-5 accent-[var(--mun-gold)]" /> Во весь экран
              </label>
              <Btn kind="gold" type="submit" disabled={!text.trim()}>Показать</Btn>
              {s.screen.announce && <Btn kind="ghost" onClick={() => { dispatch({ t: "announceClear" }); setPick(null); }}>Убрать</Btn>}
              <Btn kind="ghost" onClick={() => setPick(null)}>Отмена</Btn>
            </form>
          ) : null}
          <fieldset disabled={!canEdit} className="flex max-h-[70vh] flex-col gap-2 overflow-y-auto p-2.5 sm:max-h-none sm:flex-row sm:items-center sm:p-3">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
              <StageActions s={s} now={now} dispatch={dispatch} onPick={(p) => setPick(p)} />
              {stage.kind !== "motions" && stage.kind !== "vote" && stage.kind !== "roll" && firstMotion && (
                <Btn kind="soft" onClick={() => dispatch({ t: "motionFloor", id: firstMotion.id })} title="Моушены ждут голосования">
                  На голосование: {MOTION_RULES[firstMotion.kind].label}
                </Btn>
              )}
              {stage.result && <Btn kind="ghost" onClick={() => dispatch({ t: "result", shown: false })}>Убрать итог</Btn>}
            </div>
            <div className="grid shrink-0 grid-cols-[1fr_1fr_auto] items-center gap-2 border-t pt-2 sm:flex sm:border-0 sm:pt-0" style={{ borderColor: "var(--mun-line-2)" }}>
              <Btn
                kind={s.screen.blackout ? "gold" : "ghost"}
                onClick={() => dispatch({ t: "screen", patch: { blackout: !s.screen.blackout } })}
                aria-pressed={s.screen.blackout}
                aria-keyshortcuts="B"
                title="Затемнить экран (B)"
              >
                {s.screen.blackout ? "Вернуть" : "Затемнить"}
              </Btn>
              <Btn kind={s.screen.announce ? "gold" : "ghost"} onClick={() => { setText(s.screen.announce?.text ?? text); setFull(s.screen.announce?.full ?? false); setPick(pick === "announce" ? null : "announce"); }}>
                Объявление
              </Btn>
              <Btn kind="soft" onClick={onExit} aria-keyshortcuts="Escape" title="Назад к пульту (Esc)"><I.Close size={16} /> <span className="hidden sm:inline">Пульт</span></Btn>
            </div>
          </fieldset>
        </div>
      </div>
    </div>
  );
}
