"use client";

import { useEffect, useRef, useState } from "react";
import * as I from "@/components/icons";
import { MunWordmark } from "@/components/muns/MunChrome";
import {
  MAJORITY_LABEL_EN, MOTION_RULES, activeClocks, activeVoteOf, amendLabel, caucusSpeakers, clockOver, clockProgress, clockRaw, clockRunning, delName, delegationById,
  durTextEn, fmtClock, motionOrder, motionTally, quorumInfo, resLabel, rollOrder, rollState, voteTally,
  type ChairSession, type Clock, type Motion, type ScreenLang, type VoteChoice, type VoteRec,
} from "@/lib/munChair";
import { beep, unlockSound, useEndSignal } from "./sound";
import { Flag, soft } from "./ui";
import { useChairView, useNow } from "./useChairSession";
import css from "./chair.module.css";

// Экран для проектора (16:9, тёмная схема .mun-dark, поверх шапки и подвала модуля): крупно кто говорит — флаг
// и название, огромный таймер, следующие в очереди с флагами, режим (GSL, moderated caucus с темой, unmoderated,
// consultation of the whole, моушен на голосовании, голосование с живым подсчётом), итог голосования печатью.
// Обновляется сам (опрос раз в 1,5 с и копия пульта с этого же компьютера). Язык — из настроек (English по умолчанию).

const T = {
  en: {
    gsl: "General Speakers' List", mod: "Moderated Caucus", unmod: "Unmoderated Caucus", consult: "Consultation of the Whole", suspended: "Suspension of the Meeting", voting: "Voting Procedure", adjourned: "The meeting is adjourned",
    open: "The floor is open", next: "Speakers' List", empty: "No speakers on the list", present: "Present", quorum: "Quorum", noQuorum: "No quorum", caucusLeft: "Caucus time", speakers: "Speakers",
    yieldFrom: "Time yielded by", questions: "Points of information", poiBy: "Question from", timeUp: "Time is up", passes: "Motion passes", fails: "Motion fails", adopted: "Adopted", rejected: "Not adopted", vetoed: "Vetoed",
    for: "For", against: "Against", abstain: "Abstain", needed: "Required", resume: "The meeting will resume shortly", unmodNote: "Delegates may move freely around the room", consultNote: "Delegates speak without a speakers' list",
    loading: "Connecting…", missing: "Session not found", offline: "No connection — showing the last update", fullscreen: "Full screen", sound: "Sound", on: "on", off: "off",
    reply: "Right of Reply", replyTo: "In reply to", motionFloor: "Motion on the floor", proposedBy: "Proposed by", requires: "Requires", of: "of", motions: "Motions on the floor",
    rollCall: "Roll call vote", nowVoting: "Now voting", round2: "Second round — delegations that passed", procedural: "Procedural vote", substantive: "Substantive vote", speakerTime: "per speaker", total: "total", nineVotes: "9 votes",
    proposerFirst: "Proposer speaks first", proposerLast: "Proposer speaks last",
    choice: { yes: "Yes", no: "No", abstain: "Abstain", pass: "Pass" } as Record<VoteChoice, string>,
  },
  ru: {
    gsl: "Общий список выступающих", mod: "Модерируемая дискуссия", unmod: "Неформальное обсуждение", consult: "Консультация всего комитета", suspended: "Перерыв", voting: "Голосование", adjourned: "Заседание закрыто",
    open: "Трибуна свободна", next: "Очередь", empty: "Очередь пуста", present: "Присутствуют", quorum: "Кворум есть", noQuorum: "Нет кворума", caucusLeft: "Время кокуса", speakers: "Ораторы",
    yieldFrom: "Время уступила делегация", questions: "Вопросы к оратору", poiBy: "Вопрос задаёт", timeUp: "Время вышло", passes: "Моушен принят", fails: "Моушен отклонён", adopted: "Принят", rejected: "Не принят", vetoed: "Вето",
    for: "За", against: "Против", abstain: "Воздержались", needed: "Нужно", resume: "Заседание скоро продолжится", unmodNote: "Делегаты свободно общаются в зале", consultNote: "Делегаты выступают без списка",
    loading: "Подключаемся…", missing: "Заседание не найдено", offline: "Нет связи — показаны последние данные", fullscreen: "Во весь экран", sound: "Звук", on: "вкл.", off: "выкл.",
    reply: "Право на ответ", replyTo: "В ответ на выступление", motionFloor: "Моушен на голосовании", proposedBy: "Предложила делегация", requires: "Нужно", of: "из", motions: "Моушены",
    rollCall: "Поимённое голосование", nowVoting: "Голосует", round2: "Второй круг — делегации, сказавшие «pass»", procedural: "Процедурное голосование", substantive: "Голосование по существу", speakerTime: "на оратора", total: "всего", nineVotes: "9 голосов",
    proposerFirst: "Автор выступает первым", proposerLast: "Автор выступает последним",
    choice: { yes: "За", no: "Против", abstain: "Возд.", pass: "Pass" } as Record<VoteChoice, string>,
  },
} satisfies Record<ScreenLang, Record<string, unknown>>;
type Dict = (typeof T)["en"];
const TONE: Record<VoteChoice, string> = { yes: "green", no: "red", abstain: "amber", pass: "blue" };

const Eyebrow = ({ children, color = "var(--mun-gold)" }: { children: React.ReactNode; color?: string }) => (
  <div className="text-[2.3vh] font-extrabold uppercase tracking-[0.24em]" style={{ color }}>{children}</div>
);

function BigClock({ c, now, t, size = "min(30vh, 21vw)" }: { c: Clock; now: number; t: Dict; size?: string }) {
  const raw = clockRaw(c, now);
  const over = clockOver(c, now);
  const warn = raw > 0 && raw <= 10_000 && clockRunning(c) && c.durationMs > 15_000;
  return (
    <div>
      <div className={css.timer} style={{ fontSize: size, color: over > 0 ? "var(--mun-red)" : warn ? "var(--mun-amber)" : "var(--mun-ink)" }}>
        {over > 0 ? `+${fmtClock(over)}` : fmtClock(raw)}
      </div>
      <div className="mt-[1.8vh] h-[1.2vh] overflow-hidden rounded-full" style={{ background: "var(--mun-surface-2)" }}>
        <div className="h-full rounded-full" style={{ width: `${clockProgress(c, now) * 100}%`, background: over > 0 ? "var(--mun-red)" : warn ? "var(--mun-amber)" : "var(--mun-gold)", transition: "width 0.2s linear" }} />
      </div>
      {over > 0 && <div className="mt-[1.2vh] text-[3vh] font-extrabold uppercase tracking-[0.2em]" style={{ color: "var(--mun-red)" }}>{t.timeUp}</div>}
    </div>
  );
}

function Speaker({ s, t, now }: { s: ChairSession; t: Dict; now: number }) {
  const { list } = activeClocks(s);
  const f = s.reply ? null : list?.floor;
  const d = s.reply ? delegationById(s, s.reply.delegationId) : delegationById(s, f?.delegationId);
  if (!d) return <div className="text-[7vh] font-extrabold tracking-tight" style={{ color: "var(--mun-muted)" }}>{t.open}</div>;
  const asker = f?.asking ? delegationById(s, f.asker) : null;
  return (
    <div className="min-w-0">
      <div className="flex min-w-0 items-center gap-[3vh]">
        <Flag iso={d.iso} name={d.name} h="15vh" className={css.bigFlag} />
        <div className="min-w-0">
          <div className="line-clamp-2 text-[8.5vh] font-extrabold leading-[1.02] tracking-tight" translate="no">{d.name}</div>
          <div className="mt-[1vh] text-[2.8vh] font-semibold" style={{ color: "var(--mun-muted)" }}>
            {s.reply && <span style={{ color: "var(--mun-amber)" }}>{t.reply}{s.reply.against ? <> · {t.replyTo} <span translate="no">{delName(s, s.reply.against)}</span></> : null}</span>}
            {f?.kind === "yield" && <>{t.yieldFrom} <span translate="no">{delName(s, f.from)}</span></>}
            {f?.kind === "questions" && <span style={{ color: "var(--mun-amber)" }}>{t.questions} · {f.pois}{f.poiMax ? ` / ${f.poiMax}` : ""}</span>}
          </div>
        </div>
      </div>
      {f?.asking && (
        <div className="mt-[2.5vh] inline-flex items-center gap-[2vh] rounded-[1.2vh] px-[2.2vh] py-[1.4vh]" style={{ background: soft("amber", 14), boxShadow: `inset 0 0 0 1px ${soft("amber", 50)}` }}>
          <span className="text-[2.6vh] font-bold uppercase tracking-[0.14em]" style={{ color: "var(--mun-amber)" }}>{t.poiBy}</span>
          {asker && <Flag iso={asker.iso} name={asker.name} h="4.4vh" />}
          <span className="text-[3.6vh] font-extrabold" translate="no">{asker?.name ?? "—"}</span>
          {list?.aux && <span className={`${css.timer} text-[5vh]`} style={{ color: clockOver(list.aux, now) > 0 ? "var(--mun-red)" : "var(--mun-ink)" }}>{fmtClock(clockRaw(list.aux, now))}</span>}
        </div>
      )}
    </div>
  );
}

function Queue({ s, t }: { s: ChairSession; t: Dict }) {
  const { list } = activeClocks(s);
  if (!list) return null;
  const rest = list.queue.length - 6;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <Eyebrow>{t.next}</Eyebrow>
      {list.queue.length === 0 ? (
        <div className="mt-[2.4vh] text-[3vh]" style={{ color: "var(--mun-muted)" }}>{t.empty}</div>
      ) : (
        <ol className="mt-[2.2vh] space-y-[1.6vh]">
          {list.queue.slice(0, 6).map((id, i) => {
            const d = delegationById(s, id);
            if (!d) return null;
            return (
              <li key={`${id}-${i}`} className="flex items-center gap-[1.8vh]" style={{ opacity: 1 - i * 0.08 }}>
                <span className="w-[4vh] text-right text-[3vh] font-extrabold tabular-nums" style={{ color: i === 0 ? "var(--mun-gold)" : "var(--mun-faint)" }}>{i + 1}</span>
                <Flag iso={d.iso} name={d.name} h={i === 0 ? "6vh" : "4.6vh"} />
                <span className={`min-w-0 font-bold leading-[1.1] ${i === 0 ? "line-clamp-2 text-[4vh]" : "truncate text-[3.3vh]"}`} translate="no">{d.name}</span>
              </li>
            );
          })}
          {rest > 0 && <li className="pl-[5.8vh] text-[2.6vh] font-semibold" style={{ color: "var(--mun-muted)" }}>+{rest}</li>}
        </ol>
      )}
    </div>
  );
}

function motionDetails({ s, m, t }: { s: ChairSession; m: Motion; t: Dict }) {
  const rule = MOTION_RULES[m.kind];
  const parts: string[] = [];
  if (m.kind === "mod") parts.push(`${durTextEn(m.totalSec)} ${t.total} · ${durTextEn(m.speakerSec)} ${t.speakerTime}`);
  else if (m.kind === "speakingTime") parts.push(durTextEn(m.speakerSec));
  else if (rule.fields.total && m.totalSec > 0) parts.push(durTextEn(m.totalSec));
  const ref = m.kind === "draft" && m.refId ? s.resolutions.find((r) => r.id === m.refId) : null;
  const am = m.kind === "amendment" && m.refId ? s.amendments.find((a) => a.id === m.refId) : null;
  const subject = ref ? resLabel(ref) : am ? amendLabel(s, am) : m.topic;
  return { rule, parts, subject };
}

function MotionView({ s, m, t }: { s: ChairSession; m: Motion; t: Dict }) {
  const { rule, parts, subject } = motionDetails({ s, m, t });
  const who = delegationById(s, m.proposer);
  const tally = motionTally(s, m.kind, 0, 0);
  return (
    <div className="min-w-0">
      <Eyebrow>{t.motionFloor}</Eyebrow>
      <div className="mt-[1.6vh] text-[9vh] font-extrabold leading-[1.02] tracking-tight">{rule.label}</div>
      {subject && <div className="mt-[1.4vh] line-clamp-2 text-[4.4vh] font-bold" translate="no">{subject}</div>}
      {parts.length > 0 && <div className="mt-[1.4vh] text-[4vh] font-semibold tabular-nums" style={{ color: "var(--mun-muted)" }}>{parts.join(" · ")}</div>}
      {who && (
        <div className="mt-[3vh] flex items-center gap-[2vh] text-[3.4vh]">
          <span style={{ color: "var(--mun-muted)" }}>{t.proposedBy}</span>
          <Flag iso={who.iso} name={who.name} h="5vh" />
          <b translate="no">{who.name}</b>
        </div>
      )}
      <div className="mt-[3.4vh] inline-flex items-baseline gap-[1.6vh] rounded-[1.2vh] px-[2.4vh] py-[1.4vh] text-[3.2vh]" style={{ background: soft(rule.majority === "twoThirds" ? "red" : "gold", 14) }}>
        <span style={{ color: "var(--mun-muted)" }}>{t.requires}</span>
        <b>{s.settings.council ? t.nineVotes : MAJORITY_LABEL_EN[rule.majority]}</b>
        {tally.base > 0 && <span className="tabular-nums" style={{ color: "var(--mun-muted)" }}>· {tally.needed} {t.of} {tally.base}</span>}
      </div>
    </div>
  );
}

function Tiles({ s, v, t }: { s: ChairSession; v: VoteRec; t: Dict }) {
  const tally = voteTally(s, v);
  const cells = [
    { l: t.for, v: tally.yes, c: "green" },
    { l: t.against, v: tally.no, c: "red" },
    ...(v.type === "substantive" ? [{ l: t.abstain, v: tally.abstain, c: "amber" }] : []),
    { l: t.needed, v: tally.needed, c: "gold" },
  ];
  return (
    <div>
      <div className="grid gap-[2vh]" style={{ gridTemplateColumns: `repeat(${cells.length}, minmax(0, 1fr))` }}>
        {cells.map((x) => (
          <div key={x.l} className="rounded-[1.2vh] px-[2vh] py-[2vh]" style={{ background: soft(x.c, 14), boxShadow: `inset 0 0 0 1px ${soft(x.c, 40)}` }}>
            <div className="text-[11vh] font-extrabold leading-none tabular-nums">{x.v}</div>
            <div className="mt-[1vh] text-[2.3vh] font-bold uppercase tracking-wider" style={{ color: "var(--mun-muted)" }}>{x.l}</div>
          </div>
        ))}
      </div>
      <div className="mt-[2vh] h-[1.4vh] overflow-hidden rounded-full" style={{ background: "var(--mun-surface-2)" }}>
        <div className="h-full rounded-full" style={{ width: `${Math.min(100, (tally.yes / Math.max(1, tally.needed)) * 100)}%`, background: tally.passed ? "var(--mun-green)" : "var(--mun-gold)", transition: "width 0.3s" }} />
      </div>
    </div>
  );
}

function VoteView({ s, v, t }: { s: ChairSession; v: VoteRec; t: Dict }) {
  const st = v.mode === "roll" ? rollState(s, v) : null;
  const cur = st ? delegationById(s, st.current) : null;
  return (
    <div className="min-w-0 space-y-[3vh]">
      <div>
        <Eyebrow>{v.mode === "roll" ? t.rollCall : v.type === "procedural" ? t.procedural : t.substantive}</Eyebrow>
        <div className="mt-[1.2vh] line-clamp-2 text-[7vh] font-extrabold leading-[1.04] tracking-tight" translate="no">{v.title}</div>
        <div className="mt-[0.8vh] text-[2.8vh] font-semibold" style={{ color: "var(--mun-muted)" }}>
          {t.requires} {s.settings.council ? t.nineVotes : MAJORITY_LABEL_EN[v.majority]}
        </div>
      </div>
      {cur && (
        <div className="flex items-center gap-[2.4vh] rounded-[1.4vh] px-[2.4vh] py-[1.8vh]" style={{ background: soft("gold", 10), boxShadow: `inset 0 0 0 1px ${soft("gold", 45)}` }}>
          <Flag iso={cur.iso} name={cur.name} h="9vh" className={css.bigFlag} />
          <div className="min-w-0">
            <div className="text-[2.3vh] font-bold uppercase tracking-[0.18em]" style={{ color: "var(--mun-gold)" }}>{st!.round === 2 ? t.round2 : t.nowVoting}</div>
            <div className="truncate text-[6vh] font-extrabold tracking-tight" translate="no">{cur.name}</div>
          </div>
        </div>
      )}
      <Tiles s={s} v={v} t={t} />
    </div>
  );
}

function RollBoard({ s, v, t }: { s: ChairSession; v: VoteRec; t: Dict }) {
  const order = rollOrder(s, v);
  const cur = rollState(s, v).current;
  const cols = order.length > 30 ? 3 : order.length > 14 ? 2 : 1;
  const max = cols * 18;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <Eyebrow>{t.rollCall}</Eyebrow>
      <ul className="mt-[2vh] grid min-h-0 content-start gap-[0.8vh] overflow-hidden" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {order.slice(0, max).map((d) => {
          const x = v.votes[d.id];
          return (
            <li key={d.id} className="flex min-w-0 items-center gap-[1vh] rounded-[0.7vh] px-[1vh] py-[0.6vh]" style={{ background: x ? soft(TONE[x], 20) : "transparent", boxShadow: `inset 0 0 0 ${d.id === cur ? "0.35vh var(--mun-gold)" : `1px ${x ? soft(TONE[x], 50) : "var(--mun-line-2)"}`}` }}>
              <Flag iso={d.iso} name={d.name} h="2.6vh" />
              <span className="min-w-0 flex-1 truncate text-[2.1vh] font-bold" translate="no">{d.name}</span>
              <span className="text-[1.8vh] font-extrabold uppercase" style={{ color: x ? `var(--mun-${TONE[x]})` : "var(--mun-faint)" }}>{x ? t.choice[x] : ""}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function MotionsAside({ s, t }: { s: ChairSession; t: Dict }) {
  const list = motionOrder(s.motions);
  return (
    <div className="flex h-full min-h-0 flex-col">
      <Eyebrow>{t.motions}</Eyebrow>
      <ol className="mt-[2.2vh] space-y-[1.6vh]">
        {list.slice(0, 6).map((m, i) => {
          const who = delegationById(s, m.proposer);
          const { parts } = motionDetails({ s, m, t });
          return (
            <li key={m.id} className="flex items-start gap-[1.6vh]" style={{ opacity: m.id === s.floorMotion ? 1 : 0.7 }}>
              <span className="mt-[0.3vh] w-[4vh] text-right text-[3vh] font-extrabold tabular-nums" style={{ color: m.id === s.floorMotion ? "var(--mun-gold)" : "var(--mun-faint)" }}>{i + 1}</span>
              <div className="min-w-0">
                <div className="truncate text-[3vh] font-bold">{MOTION_RULES[m.kind].label}</div>
                <div className="flex items-center gap-[1vh] truncate text-[2.2vh]" style={{ color: "var(--mun-muted)" }}>
                  {who && <Flag iso={who.iso} name={who.name} h="2.2vh" />}
                  <span className="truncate">{[who?.name, ...parts].filter(Boolean).join(" · ")}</span>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function ResultOverlay({ s, t }: { s: ChairSession; t: Dict }) {
  const r = s.result;
  if (!r?.shown) return null;
  const verdict = r.veto ? t.vetoed : r.kind === "motion" ? (r.passed ? t.passes : t.fails) : r.passed ? t.adopted : t.rejected;
  const cells = [
    { l: t.for, v: r.yes, c: "green" },
    { l: t.against, v: r.no, c: "red" },
    ...(r.abstain != null ? [{ l: t.abstain, v: r.abstain, c: "amber" }] : []),
    { l: t.needed, v: r.needed, c: "gold" },
  ];
  return (
    <div className="absolute inset-0 z-10 flex items-center justify-center p-[5vh]" style={{ background: "color-mix(in srgb, var(--mun-bg) 95%, transparent)" }}>
      <div className="w-full max-w-[130vh] text-center">
        <div className="line-clamp-2 text-[4vh] font-bold" style={{ color: "var(--mun-muted)" }} translate="no">{r.title}</div>
        <div className="mt-[3.5vh]">
          <span className={`${css.verdict} text-[10vh]`} style={{ color: r.passed ? "var(--mun-green)" : "var(--mun-red)" }}>{verdict}</span>
        </div>
        <div className="mx-auto mt-[6vh] grid gap-[2.4vh]" style={{ gridTemplateColumns: `repeat(${cells.length}, minmax(0, 1fr))` }}>
          {cells.map((c) => (
            <div key={c.l} className="rounded-[1.2vh] py-[2.4vh]" style={{ background: soft(c.c, 14), boxShadow: `inset 0 0 0 1px ${soft(c.c, 40)}` }}>
              <div className="text-[11vh] font-extrabold leading-none tabular-nums">{c.v}</div>
              <div className="mt-[1vh] text-[2.4vh] font-bold uppercase tracking-wider" style={{ color: "var(--mun-muted)" }}>{c.l}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function WallClock({ now }: { now: number }) {
  return <span className="tabular-nums">{new Date(now).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</span>;
}

export default function ChairDisplay({ code }: { code: string }) {
  const { state: s, load, online } = useChairView(code);
  const clocks = s ? activeClocks(s) : null;
  const running = Boolean(clocks && (clockRunning(clocks.main) || clockRunning(clocks.total) || clockRunning(clocks.list?.aux)));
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
  const vote = s ? activeVoteOf(s) : null;
  const floorMotion = s?.floorMotion ? s.motions.find((m) => m.id === s.floorMotion && m.status === "pending") ?? null : null;
  const modeLabel = !s ? "" : s.reply ? t.reply : caucus ? t[caucus.kind] : s.mode === "caucus" ? t.gsl : t[s.mode];

  let left: React.ReactNode = null;
  let aside: React.ReactNode = null;
  if (s) {
    if (vote) {
      left = <VoteView s={s} v={vote} t={t} />;
      aside = vote.mode === "roll" ? <RollBoard s={s} v={vote} t={t} /> : null;
    } else if (floorMotion) {
      left = <MotionView s={s} m={floorMotion} t={t} />;
      aside = <MotionsAside s={s} t={t} />;
    } else if (s.mode === "adjourned" && !s.reply) {
      left = <div className="text-[10vh] font-extrabold leading-[1.02] tracking-tight">{t.adjourned}</div>;
    } else {
      const unmod = caucus && caucus.kind !== "mod" && !s.reply;
      left = (
        <div className="min-w-0 space-y-[3.5vh]">
          <div>
            <Eyebrow color={s.reply ? "var(--mun-amber)" : undefined}>{modeLabel}</Eyebrow>
            {caucus?.topic && !s.reply && <div className={`mt-[1vh] line-clamp-2 font-extrabold leading-[1.06] tracking-tight ${unmod ? "text-[8vh]" : "text-[4.2vh]"}`} translate="no">{caucus.topic}</div>}
          </div>
          {unmod ? (
            <div className="text-[3.2vh] font-semibold" style={{ color: "var(--mun-muted)" }}>{caucus.kind === "consult" ? t.consultNote : t.unmodNote}</div>
          ) : s.mode === "suspended" && !s.reply ? (
            <div className="text-[6vh] font-extrabold tracking-tight" style={{ color: "var(--mun-muted)" }}>{t.resume}</div>
          ) : clocks?.list || s.reply ? (
            <Speaker s={s} t={t} now={now} />
          ) : null}
          {clocks?.main && <BigClock c={clocks.main} now={now} t={t} size={unmod || s.mode === "suspended" ? "min(34vh, 24vw)" : undefined} />}
          {caucus?.kind === "mod" && clocks?.total && !s.reply && (
            <div className="flex flex-wrap gap-x-[5vh] gap-y-[1vh] text-[3.2vh]" style={{ color: "var(--mun-muted)" }}>
              <span>{t.caucusLeft}: <b className="tabular-nums" style={{ color: clockOver(clocks.total, now) > 0 ? "var(--mun-red)" : "var(--mun-ink)" }}>{clockOver(clocks.total, now) > 0 ? "0:00" : fmtClock(clockRaw(clocks.total, now))}</b></span>
              <span>{t.speakers}: <b style={{ color: "var(--mun-ink)" }}>{caucusSpeakers(s, caucus).spoke}/{caucusSpeakers(s, caucus).max}</b></span>
              {caucus.proposer && caucus.proposerPos !== "none" && <span>{caucus.proposerPos === "first" ? t.proposerFirst : t.proposerLast}</span>}
            </div>
          )}
        </div>
      );
      aside = clocks?.list && !s.reply ? <Queue s={s} t={t} /> : null;
    }
  }

  return (
    <div className="mun-dark fixed inset-0 z-[80] flex flex-col overflow-hidden" style={{ background: "var(--mun-bg)", color: "var(--mun-ink)", cursor: idle ? "none" : undefined }} aria-live="polite">
      {!s ? (
        <div className="flex flex-1 items-center justify-center text-[4vh]" style={{ color: "var(--mun-muted)" }}>
          {load === "missing" ? `${T.en.missing} · ${T.ru.missing}` : load === "error" ? T.en.offline : T.en.loading}
        </div>
      ) : (
        <>
          <header className="flex items-end justify-between gap-[3vh] border-b px-[4vw] pb-[2.2vh] pt-[3.2vh]" style={{ borderColor: "var(--mun-line)" }}>
            <div className="min-w-0">
              <div className="truncate text-[5vh] font-extrabold leading-tight tracking-tight" translate="no">{s.committee}</div>
              {s.agenda && <div className="mt-[0.4vh] truncate text-[2.5vh] font-medium" style={{ color: "var(--mun-muted)" }} translate="no">{s.agenda}</div>}
            </div>
            <div className="shrink-0 text-right">
              <div className="flex items-center justify-end gap-[2vh] text-[2.6vh] font-bold">
                {q && q.members > 0 && (
                  <span className="tabular-nums">
                    {t.present} {q.present}/{q.members}
                    <span className="ml-[1.2vh] text-[2.2vh]" style={{ color: q.ok ? "var(--mun-green)" : "var(--mun-red)" }}>{q.ok ? t.quorum : t.noQuorum}</span>
                  </span>
                )}
                <span style={{ color: "var(--mun-muted)" }}><WallClock now={now} /></span>
              </div>
              <div className="mt-[0.6vh]"><MunWordmark size="text-[2.6vh]" /></div>
            </div>
          </header>

          <main className={`relative min-h-0 flex-1 px-[4vw] py-[5vh] ${aside ? css.stage : "grid"}`}>
            <div className="flex min-h-0 min-w-0 flex-col justify-center">{left}</div>
            {aside && <aside className={`${css.stageAside} min-h-0 border-l pl-[3vw]`} style={{ borderColor: "var(--mun-line-2)" }}>{aside}</aside>}
            <ResultOverlay s={s} t={t} />
          </main>
        </>
      )}

      <footer className="flex items-center justify-between gap-3 px-[4vw] pb-[2vh] text-[1.8vh] transition-opacity duration-500" style={{ color: "var(--mun-faint)", opacity: idle && online ? 0 : 1 }}>
        <span className="mun-code">{online ? <span translate="no">{code}</span> : t.offline}</span>
        <span className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              unlockSound();
              if (!sound) beep(1);
              setSound(!sound);
            }}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-md border px-3 text-sm font-semibold"
            style={{ borderColor: "var(--mun-line-2)", color: sound ? "var(--mun-ink)" : "var(--mun-muted)" }}
            aria-pressed={sound}
          >
            <I.Volume size={16} /> {t.sound}: {sound ? t.on : t.off}
          </button>
          <button
            type="button"
            onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-md border px-3 text-sm font-semibold"
            style={{ borderColor: "var(--mun-line-2)", color: "var(--mun-muted)" }}
          >
            <I.Expand size={16} /> {t.fullscreen}
          </button>
        </span>
      </footer>
    </div>
  );
}
