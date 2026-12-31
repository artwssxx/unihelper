"use client";

import { useEffect, useRef, useState } from "react";
import * as I from "@/components/icons";
import { MunWordmark } from "@/components/muns/MunChrome";
import {
  activeClocks, caucusSpeakers, clockOver, clockProgress, clockRaw, clockRunning, delName, delegationById, fmtClock, quorumInfo, resolutionTally, resolutionVoters,
  type ChairSession, type ScreenLang,
} from "@/lib/munChair";
import { beep, unlockSound, useEndSignal } from "./sound";
import { IsoBadge, soft } from "./ui";
import { useChairView, useNow } from "./useChairSession";

// Экран для проектора: крупно текущий оратор и таймер, очередь, кокус, итог голосования. Тёмная схема (.mun-dark),
// поверх шапки и подвала модуля. Обновляется сам (опрос раз в 1,5 с и копия пульта с этого же компьютера).
// Язык экрана — из настроек заседания (English по умолчанию: заседания MUN обычно на английском).

const T = {
  en: {
    gsl: "General Speakers' List", mod: "Moderated Caucus", unmod: "Unmoderated Caucus", suspended: "Suspension of the Meeting", voting: "Voting Procedure", adjourned: "The meeting is adjourned",
    open: "The floor is open", next: "Speakers' List", empty: "No speakers yet", present: "Present", quorum: "Quorum", noQuorum: "No quorum", caucusLeft: "Caucus time", speakers: "Speakers",
    yieldFrom: "Time yielded by", questions: "Points of information", timeUp: "Time is up", passes: "Motion passes", fails: "Motion fails", adopted: "Adopted", rejected: "Not adopted",
    for: "For", against: "Against", abstain: "Abstain", needed: "Required", resume: "The meeting will resume shortly", unmodNote: "Delegates may move freely around the room",
    loading: "Connecting…", missing: "Session not found", offline: "No connection — showing the last update", fullscreen: "Full screen", sound: "Sound", noDraft: "No draft resolution on the floor", rollCall: "Roll call vote", on: "on", off: "off",
  },
  ru: {
    gsl: "Общий список выступающих", mod: "Модерируемая дискуссия", unmod: "Неформальное обсуждение", suspended: "Перерыв", voting: "Голосование", adjourned: "Заседание закрыто",
    open: "Трибуна свободна", next: "Очередь", empty: "Очередь пуста", present: "Присутствуют", quorum: "Кворум есть", noQuorum: "Нет кворума", caucusLeft: "Время кокуса", speakers: "Ораторы",
    yieldFrom: "Время уступила делегация", questions: "Вопросы к оратору", timeUp: "Время вышло", passes: "Моушен принят", fails: "Моушен отклонён", adopted: "Принят", rejected: "Не принят",
    for: "За", against: "Против", abstain: "Воздержались", needed: "Нужно", resume: "Заседание скоро продолжится", unmodNote: "Делегаты свободно общаются в зале",
    loading: "Подключаемся…", missing: "Заседание не найдено", offline: "Нет связи — показаны последние данные", fullscreen: "Во весь экран", sound: "Звук", noDraft: "Нет проекта на голосовании", rollCall: "Поимённое голосование", on: "вкл.", off: "выкл.",
  },
} satisfies Record<ScreenLang, Record<string, string>>;
type Dict = (typeof T)["en"];

function Big({ s, now, t }: { s: ChairSession; now: number; t: Dict }) {
  const { main } = activeClocks(s);
  if (!main) return null;
  const raw = clockRaw(main, now);
  const over = clockOver(main, now);
  const warn = raw > 0 && raw <= 10_000 && clockRunning(main);
  return (
    <div>
      <div
        className="font-bold tabular-nums leading-none tracking-tight"
        style={{ fontSize: "min(25vh, 19vw)", color: over > 0 ? "var(--mun-red)" : warn ? "var(--mun-amber)" : "var(--mun-ink)" }}
      >
        {over > 0 ? `+${fmtClock(over)}` : fmtClock(raw)}
      </div>
      <div className="mt-[1.6vh] h-[1.3vh] overflow-hidden rounded-full" style={{ background: "var(--mun-surface-2)" }}>
        <div className="h-full rounded-full" style={{ width: `${clockProgress(main, now) * 100}%`, background: over > 0 ? "var(--mun-red)" : "var(--mun-gold)", transition: "width 0.2s linear" }} />
      </div>
      {over > 0 && <div className="mt-[1.2vh] text-[3vh] font-bold uppercase tracking-[0.2em]" style={{ color: "var(--mun-red)" }}>{t.timeUp}</div>}
    </div>
  );
}

function Floor({ s, t }: { s: ChairSession; t: Dict }) {
  const { list } = activeClocks(s);
  if (!list) return null;
  const f = list.floor;
  const d = delegationById(s, f?.delegationId);
  if (!d) return <div className="font-[family-name:var(--font-mag)] text-[6vh] font-semibold" style={{ color: "var(--mun-muted)" }}>{t.open}</div>;
  return (
    <div className="min-w-0">
      <div className="flex min-w-0 items-center gap-[2vh] text-[7.5vh] leading-tight">
        <IsoBadge iso={d.iso} name={d.name} size="xl" />
        <span className="min-w-0 truncate font-[family-name:var(--font-mag)] font-semibold" translate="no">{d.name}</span>
      </div>
      {f?.kind === "yield" && <div className="mt-[0.8vh] text-[2.6vh]" style={{ color: "var(--mun-muted)" }}>{t.yieldFrom} <span translate="no">{delName(s, f.from)}</span></div>}
      {f?.kind === "questions" && <div className="mt-[0.8vh] text-[2.6vh] font-semibold" style={{ color: "var(--mun-amber)" }}>{t.questions}</div>}
    </div>
  );
}

function Queue({ s, t }: { s: ChairSession; t: Dict }) {
  const { list } = activeClocks(s);
  if (!list) return null;
  const rest = list.queue.length - 8;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="text-[2.2vh] font-bold uppercase tracking-[0.18em]" style={{ color: "var(--mun-gold)" }}>{t.next}</div>
      {list.queue.length === 0 ? (
        <div className="mt-[2vh] text-[2.8vh]" style={{ color: "var(--mun-muted)" }}>{t.empty}</div>
      ) : (
        <ol className="mt-[1.6vh] space-y-[1.1vh]">
          {list.queue.slice(0, 8).map((id, i) => {
            const d = delegationById(s, id);
            if (!d) return null;
            return (
              <li key={`${id}-${i}`} className="flex items-center gap-[1.4vh] text-[3.1vh]" style={{ opacity: 1 - i * 0.07 }}>
                <span className="w-[3.4vh] text-right font-bold tabular-nums" style={{ color: "var(--mun-faint)" }}>{i + 1}</span>
                <span className="text-[2.6vh]"><IsoBadge iso={d.iso} name={d.name} size="xl" /></span>
                <span className="min-w-0 truncate font-semibold" translate="no">{d.name}</span>
              </li>
            );
          })}
          {rest > 0 && <li className="pl-[4.8vh] text-[2.4vh]" style={{ color: "var(--mun-muted)" }}>+{rest}</li>}
        </ol>
      )}
    </div>
  );
}

function Voting({ s, t }: { s: ChairSession; t: Dict }) {
  const r = [...s.resolutions].reverse().find((x) => x.status === "open");
  if (!r) return <div className="text-[3.4vh]" style={{ color: "var(--mun-muted)" }}>{t.noDraft}</div>;
  const tally = resolutionTally(s, r);
  return (
    <div>
      <div className="font-[family-name:var(--font-mag)] text-[6vh] font-semibold leading-tight" translate="no">{r.title}</div>
      <div className="mt-[3vh] grid max-w-[60vw] grid-cols-4 gap-[2vh]">
        {[
          { l: t.for, v: tally.yes, c: "green" },
          { l: t.against, v: tally.no, c: "red" },
          { l: t.abstain, v: tally.abstain, c: "amber" },
          { l: t.needed, v: tally.needed, c: "gold" },
        ].map((x) => (
          <div key={x.l} className="rounded-[1vh] px-[1.5vh] py-[1.5vh]" style={{ background: soft(x.c, 16) }}>
            <div className="text-[9vh] font-bold leading-none tabular-nums">{x.v}</div>
            <div className="mt-[0.8vh] text-[2.2vh] font-semibold uppercase tracking-wider" style={{ color: "var(--mun-muted)" }}>{x.l}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function RollVotes({ s, t }: { s: ChairSession; t: Dict }) {
  const r = [...s.resolutions].reverse().find((x) => x.status === "open");
  if (!r || r.mode !== "roll") return null;
  const voters = resolutionVoters(s);
  const color = { yes: "green", no: "red", abstain: "amber" } as const;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="text-[2.2vh] font-bold uppercase tracking-[0.18em]" style={{ color: "var(--mun-gold)" }}>{t.rollCall}</div>
      <ul className="mt-[1.6vh] grid min-h-0 grid-cols-2 content-start gap-[0.8vh] overflow-hidden">
        {voters.slice(0, 40).map((d) => {
          const v = r.votes[d.id];
          return (
            <li key={d.id} className="flex min-w-0 items-center gap-[0.8vh] rounded-[0.6vh] px-[0.8vh] py-[0.5vh] text-[2vh]" style={{ background: v ? soft(color[v], 22) : "transparent", boxShadow: `inset 0 0 0 1px ${v ? soft(color[v], 55) : "var(--mun-line-2)"}` }}>
              <span className="min-w-0 flex-1 truncate font-semibold" translate="no">{d.name}</span>
              <span className="text-[1.7vh] font-bold uppercase" style={{ color: v ? `var(--mun-${color[v]})` : "var(--mun-faint)" }}>{v ? (v === "yes" ? t.for : v === "no" ? t.against : t.abstain) : "—"}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function ResultOverlay({ s, t }: { s: ChairSession; t: Dict }) {
  const r = s.result;
  if (!r?.shown) return null;
  const verdict = r.kind === "motion" ? (r.passed ? t.passes : t.fails) : r.passed ? t.adopted : t.rejected;
  const cells = [
    { l: t.for, v: r.yes, c: "green" },
    { l: t.against, v: r.no, c: "red" },
    ...(r.abstain != null ? [{ l: t.abstain, v: r.abstain, c: "amber" }] : []),
    { l: t.needed, v: r.needed, c: "gold" },
  ];
  return (
    <div className="absolute inset-0 z-10 flex items-center justify-center p-[5vh]" style={{ background: "color-mix(in srgb, var(--mun-bg) 94%, transparent)" }}>
      <div className="w-full max-w-[120vh] text-center">
        <div className="truncate text-[3.2vh] font-semibold" style={{ color: "var(--mun-muted)" }} translate="no">{r.title}</div>
        <div className="mt-[1.5vh] font-[family-name:var(--font-mag)] text-[12vh] font-semibold leading-none" style={{ color: r.passed ? "var(--mun-green)" : "var(--mun-red)" }}>{verdict}</div>
        <div className="mx-auto mt-[5vh] grid gap-[2.4vh]" style={{ gridTemplateColumns: `repeat(${cells.length}, minmax(0, 1fr))` }}>
          {cells.map((c) => (
            <div key={c.l} className="rounded-[1.2vh] py-[2.4vh]" style={{ background: soft(c.c, 14), boxShadow: `inset 0 0 0 1px ${soft(c.c, 40)}` }}>
              <div className="text-[11vh] font-bold leading-none tabular-nums">{c.v}</div>
              <div className="mt-[1vh] text-[2.4vh] font-semibold uppercase tracking-wider" style={{ color: "var(--mun-muted)" }}>{c.l}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function ChairDisplay({ code }: { code: string }) {
  const { state: s, load, online } = useChairView(code);
  const clocks = s ? activeClocks(s) : null;
  const running = Boolean(clocks && (clockRunning(clocks.main) || clockRunning(clocks.total)));
  const now = useNow(running, 200);
  const [sound, setSound] = useState(false);
  const [idle, setIdle] = useState(false);
  const idleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEndSignal(clocks?.main ?? null, now, sound);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const wake = () => {
      setIdle(false);
      clearTimeout(idleTimer.current);
      idleTimer.current = setTimeout(() => setIdle(true), 3000);
    };
    wake();
    window.addEventListener("mousemove", wake);
    window.addEventListener("touchstart", wake);
    window.addEventListener("keydown", wake);
    return () => {
      document.body.style.overflow = prev;
      clearTimeout(idleTimer.current);
      window.removeEventListener("mousemove", wake);
      window.removeEventListener("touchstart", wake);
      window.removeEventListener("keydown", wake);
    };
  }, []);

  const t = T[s?.settings.screenLang ?? "en"];
  const q = s ? quorumInfo(s) : null;
  const caucus = s?.mode === "caucus" && s.caucus && !s.caucus.ended ? s.caucus : null;
  const modeLabel = !s ? "" : caucus ? (caucus.kind === "mod" ? t.mod : t.unmod) : s.mode === "caucus" ? t.gsl : t[s.mode];
  const showQueue = Boolean(s && clocks?.list);

  return (
    <div
      className="mun-dark fixed inset-0 z-[80] flex flex-col overflow-hidden"
      style={{ background: "var(--mun-bg)", color: "var(--mun-ink)", cursor: idle ? "none" : undefined }}
      aria-live="polite"
    >
      {!s ? (
        <div className="flex flex-1 items-center justify-center text-[4vh]" style={{ color: "var(--mun-muted)" }}>
          {load === "missing" ? T.en.missing + " · " + T.ru.missing : load === "error" ? T.en.offline : T.en.loading}
        </div>
      ) : (
        <>
          <header className="flex items-end justify-between gap-[3vh] border-b px-[4vw] pb-[2vh] pt-[3vh]" style={{ borderColor: "var(--mun-line)" }}>
            <div className="min-w-0">
              <div className="truncate font-[family-name:var(--font-mag)] text-[4.6vh] font-semibold leading-tight" translate="no">{s.committee}</div>
              {s.agenda && <div className="mt-[0.4vh] truncate text-[2.4vh]" style={{ color: "var(--mun-muted)" }} translate="no">{s.agenda}</div>}
            </div>
            <div className="shrink-0 text-right">
              {q && q.members > 0 && (
                <div className="text-[2.4vh] font-semibold tabular-nums">
                  {t.present} {q.present}/{q.members}
                  <span className="ml-[1.2vh] text-[2vh]" style={{ color: q.ok ? "var(--mun-green)" : "var(--mun-red)" }}>{q.ok ? t.quorum : t.noQuorum}</span>
                </div>
              )}
              <div className="mt-[0.5vh] text-[2.6vh]"><MunWordmark size="text-[2.6vh]" /></div>
            </div>
          </header>

          <main className="relative grid min-h-0 flex-1 gap-[4vw] px-[4vw] py-[4vh] md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <div className="flex min-h-0 min-w-0 flex-col justify-center gap-[3.5vh]">
              <div>
                <div className="text-[2.4vh] font-bold uppercase tracking-[0.22em]" style={{ color: "var(--mun-gold)" }}>{modeLabel}</div>
                {caucus?.topic && <div className="mt-[0.6vh] font-[family-name:var(--font-mag)] text-[3.8vh] font-semibold leading-tight" translate="no">{caucus.topic}</div>}
              </div>

              {s.mode === "adjourned" ? (
                <div className="font-[family-name:var(--font-mag)] text-[9vh] font-semibold leading-tight">{t.adjourned}</div>
              ) : s.mode === "voting" ? (
                <Voting s={s} t={t} />
              ) : (
                <>
                  <Floor s={s} t={t} />
                  {s.mode === "suspended" && !clocks?.main && <div className="text-[4vh]" style={{ color: "var(--mun-muted)" }}>{t.resume}</div>}
                  {caucus?.kind === "unmod" && <div className="text-[3vh]" style={{ color: "var(--mun-muted)" }}>{t.unmodNote}</div>}
                  <Big s={s} now={now} t={t} />
                  {caucus?.kind === "mod" && clocks?.total && (
                    <div className="flex flex-wrap gap-x-[4vh] text-[3vh]" style={{ color: "var(--mun-muted)" }}>
                      <span>
                        {t.caucusLeft}: <b className="tabular-nums" style={{ color: clockOver(clocks.total, now) > 0 ? "var(--mun-red)" : "var(--mun-ink)" }}>{clockOver(clocks.total, now) > 0 ? "0:00" : fmtClock(clockRaw(clocks.total, now))}</b>
                      </span>
                      <span>
                        {t.speakers}: <b style={{ color: "var(--mun-ink)" }}>{caucusSpeakers(s, caucus).spoke}/{caucusSpeakers(s, caucus).max}</b>
                      </span>
                    </div>
                  )}
                </>
              )}
            </div>

            {(showQueue || s.mode === "voting") && (
              <aside className="hidden min-h-0 border-l pl-[3vw] md:block" style={{ borderColor: "var(--mun-line-2)" }}>
                {s.mode === "voting" ? <RollVotes s={s} t={t} /> : <Queue s={s} t={t} />}
              </aside>
            )}

            <ResultOverlay s={s} t={t} />
          </main>
        </>
      )}

      <footer className="flex items-center justify-between gap-3 px-[4vw] pb-[2vh] text-[1.8vh] transition-opacity duration-500" style={{ color: "var(--mun-faint)", opacity: idle && online ? 0 : 1 }}>
        <span>{online ? <span translate="no">{code}</span> : t.offline}</span>
        <span className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              unlockSound();
              if (!sound) beep(1);
              setSound(!sound);
            }}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-md border px-3 text-sm font-semibold"
            style={{ borderColor: "var(--mun-line-2)", color: sound ? "var(--mun-ink)" : "var(--mun-muted)" }}
            aria-pressed={sound}
          >
            <I.Volume size={16} /> {t.sound}: {sound ? t.on : t.off}
          </button>
          <button
            type="button"
            onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-md border px-3 text-sm font-semibold"
            style={{ borderColor: "var(--mun-line-2)", color: "var(--mun-muted)" }}
          >
            <I.Expand size={16} /> {t.fullscreen}
          </button>
        </span>
      </footer>
    </div>
  );
}
