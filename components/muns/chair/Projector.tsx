"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { MunWordmark } from "@/components/muns/MunChrome";
import {
  MAJORITY_LABEL_EN, MOTION_RULES, SCREEN_SCALE, activeClocks, activeVoteOf, amendLabel, caucusSpeakers, clockEndsAt, clockOver, clockProgress, clockRaw,
  clockRunning, delName, delegationById, displayStage, durTextEn, fmtClock, gridLayout, gridWindow, motionBatch, motionTally, quorumInfo, resLabel,
  resolutionCheck, rollCallView, rollOrder, rollState, voteTally,
  type ChairSession, type Clock, type Delegation, type DisplayStage, type Flash, type Motion, type Resolution, type RollTileStatus, type ScreenLang,
  type ScreenTheme, type VoteChoice, type VoteRec,
} from "@/lib/munChair";
import { Flag, soft } from "./ui";
import css from "./chair.module.css";

// Экран зала (проектор): один компонент и для отдельного окна (/display), и для показа на экране пульта.
// Что показать — displayStage() из lib/munChair.ts; здесь только вид. Размеры — в «u» (1/100 высоты кадра 16:9,
// на 4:3 — по ширине), текст S/M/L умножает u, «поля от края» — для проекторов с overscan. Тема тёмная (.mun-dark)
// или светлая. Частного нет: заметки, оценки, награды и ключ сюда не попадают.

const u = (n: number) => `calc(var(--u) * ${n})`;

const T = {
  en: {
    gsl: "General Speakers' List", mod: "Moderated Caucus", unmod: "Unmoderated Caucus", consult: "Consultation of the Whole", suspended: "Session suspended",
    voting: "Voting Procedure", adjourned: "The meeting is adjourned", roll: "Roll Call", reply: "Right of Reply",
    open: "The floor is open", next: "Speakers' List", empty: "No speakers on the list yet", present: "Present", pv: "Present and voting", pvShort: "P&V",
    absent: "Absent", notCalled: "Not called yet", quorum: "Quorum", quorumYes: "Quorum reached", quorumNo: "No quorum", simple: "Simple majority", twoThirds: "Two-thirds",
    caucusLeft: "Caucus time left", speakers: "Speakers", yieldFrom: "Time yielded by", questions: "Points of information", poiBy: "Question from", timeUp: "Time is up",
    passes: "Motion passes", fails: "Motion fails", adopted: "Adopted", rejected: "Not adopted", vetoed: "Vetoed", for: "For", against: "Against", abstain: "Abstain",
    needed: "Required", resume: "The meeting will resume shortly", resumesAt: "Resumes at", endsAt: "Ends at", paused: "Paused",
    unmodNote: "Delegates may move freely around the room", consultNote: "Delegates speak in turn without a speakers' list",
    replyTo: "In reply to", motionFloor: "Motion on the floor", motionsFloor: "Motions on the floor", motionsNote: "Motions will be voted on from the most disruptive",
    proposedBy: "Proposed by", requires: "Requires", of: "of", nowCalling: "Now calling", nextUp: "Next", nowVoting: "Now voting",
    rollCallVote: "Roll call vote", round2: "Second round: delegations that passed vote Yes or No", procedural: "Procedural vote", substantive: "Substantive vote",
    speakerTime: "per speaker", total: "total", nineVotes: "9 votes", proposerFirst: "Proposer speaks first", proposerLast: "Proposer speaks last",
    onFloor: "On the floor", sponsors: "Sponsors", signatories: "Signatories", amendment: "Amendment", friendly: "Friendly amendment", unfriendly: "Unfriendly amendment",
    votingNote: "Draft resolutions to be voted on", noDrafts: "No draft resolutions are awaiting a vote", welcome: "Welcome", shown: "Showing",
    passed: "Passed", failed: "Failed", ruled: "Dilatory", withdrawn: "Withdrawn", pending: "Pending", inVote: "Voting now", ofTotal: "of", to: "to",
    flash: {
      order: "Point of Order", privilege: "Point of Personal Privilege", inquiry: "Point of Parliamentary Inquiry", information: "Point of Information",
      yieldChair: "yields the remaining time to the Chair", yieldDelegation: "yields the remaining time to", yieldQuestions: "yields to points of information",
      replyDenied: "Right of Reply denied", replyOut: "Right of Reply out of order", ruled: "Motion ruled dilatory",
    } as Record<Flash["kind"], string>,
    choice: { yes: "Yes", no: "No", abstain: "Abstain", pass: "Pass" } as Record<VoteChoice, string>,
    choiceShort: { yes: "Y", no: "N", abstain: "A", pass: "P" } as Record<VoteChoice, string>,
    notVoted: "Not voted yet", decision: "Decision",
    locale: "en-GB",
  },
  ru: {
    gsl: "Общий список выступающих", mod: "Модерируемая дискуссия", unmod: "Неформальное обсуждение", consult: "Консультация всего комитета", suspended: "Перерыв",
    voting: "Голосование", adjourned: "Заседание закрыто", roll: "Перекличка", reply: "Право на ответ",
    open: "Трибуна свободна", next: "Очередь", empty: "В очереди пока никого", present: "Присутствует", pv: "Присутствует и голосует", pvShort: "P&V",
    absent: "Отсутствует", notCalled: "Ещё не вызвали", quorum: "Кворум", quorumYes: "Кворум есть", quorumNo: "Нет кворума", simple: "Простое большинство", twoThirds: "Две трети",
    caucusLeft: "До конца кокуса", speakers: "Ораторы", yieldFrom: "Время уступила делегация", questions: "Вопросы к оратору", poiBy: "Вопрос задаёт", timeUp: "Время вышло",
    passes: "Моушен принят", fails: "Моушен отклонён", adopted: "Принят", rejected: "Не принят", vetoed: "Вето", for: "За", against: "Против", abstain: "Воздержались",
    needed: "Нужно", resume: "Заседание скоро продолжится", resumesAt: "Продолжим в", endsAt: "До", paused: "На паузе",
    unmodNote: "Делегаты свободно общаются в зале", consultNote: "Делегаты выступают по очереди без списка",
    replyTo: "В ответ на выступление", motionFloor: "Моушен на голосовании", motionsFloor: "Моушены", motionsNote: "Голосуем по порядку: сначала самые разрушительные",
    proposedBy: "Предложила делегация", requires: "Нужно", of: "из", nowCalling: "Вызываем", nextUp: "Дальше", nowVoting: "Голосует",
    rollCallVote: "Поимённое голосование", round2: "Второй круг: сказавшие «pass» голосуют «за» или «против»", procedural: "Процедурное голосование", substantive: "Голосование по существу",
    speakerTime: "на оратора", total: "всего", nineVotes: "9 голосов", proposerFirst: "Автор выступает первым", proposerLast: "Автор выступает последним",
    onFloor: "На обсуждении", sponsors: "Авторы", signatories: "Подписали", amendment: "Поправка", friendly: "Дружественная поправка", unfriendly: "Недружественная поправка",
    votingNote: "Проекты резолюций к голосованию", noDrafts: "Проектов к голосованию нет", welcome: "Добро пожаловать", shown: "Показано",
    passed: "Принят", failed: "Отклонён", ruled: "Не по порядку", withdrawn: "Отозван", pending: "Ждёт", inVote: "Голосуем", ofTotal: "из", to: "к",
    flash: {
      order: "Point of order", privilege: "Point of personal privilege", inquiry: "Point of parliamentary inquiry", information: "Вопрос к оратору",
      yieldChair: "уступает оставшееся время председателю", yieldDelegation: "уступает оставшееся время делегации", yieldQuestions: "уступает время на вопросы",
      replyDenied: "Право на ответ не предоставлено", replyOut: "Право на ответ не по порядку", ruled: "Моушен признан не по порядку",
    } as Record<Flash["kind"], string>,
    choice: { yes: "За", no: "Против", abstain: "Воздержался", pass: "Pass" } as Record<VoteChoice, string>,
    choiceShort: { yes: "За", no: "Пр", abstain: "Вз", pass: "P" } as Record<VoteChoice, string>,
    notVoted: "Ещё не голосовал", decision: "Решение",
    locale: "ru-RU",
  },
} satisfies Record<ScreenLang, Record<string, unknown>>;
export type Dict = (typeof T)["en"];
export const screenDict = (lang: ScreenLang) => T[lang];

const TONE: Record<RollTileStatus | VoteChoice, string> = { pending: "faint", present: "green", voting: "gold", absent: "red", yes: "green", no: "red", abstain: "amber", pass: "blue" };
const hhmm = (ms: number, t: Dict) => new Date(ms).toLocaleTimeString(t.locale, { hour: "2-digit", minute: "2-digit" });

/** Светлая тема экрана при тёмной теме сайта: на время показа корню ставится data-theme="light". */
export function useProjectorTheme(theme: ScreenTheme, active = true) {
  useEffect(() => {
    if (!active || theme !== "light") return;
    const root = document.documentElement;
    const prev = root.dataset.theme;
    if (prev !== "dark") return;
    root.dataset.theme = "light";
    return () => {
      if (root.dataset.theme === "light") root.dataset.theme = prev;
    };
  }, [theme, active]);
}

const Eyebrow = ({ children, color = "var(--mun-gold)" }: { children: ReactNode; color?: string }) => (
  <div className="font-extrabold uppercase" style={{ color, fontSize: u(2.2), letterSpacing: "0.22em" }}>{children}</div>
);

function Name({ d, size, lines = 1 }: { d: Delegation | null; size: number; lines?: 1 | 2 }) {
  return (
    <span className={`min-w-0 font-extrabold tracking-tight ${lines === 2 ? "line-clamp-2" : "truncate"}`} style={{ fontSize: u(size), lineHeight: 1.04 }} translate="no">
      {d?.name ?? "—"}
    </span>
  );
}

function BigClock({ c, now, t, size = 30 }: { c: Clock; now: number; t: Dict; size?: number }) {
  const raw = clockRaw(c, now);
  const over = clockOver(c, now);
  const warn = raw > 0 && raw <= 10_000 && clockRunning(c) && c.durationMs > 15_000;
  const color = over > 0 ? "var(--mun-red)" : warn ? "var(--mun-amber)" : "var(--mun-ink)";
  return (
    <div>
      <div className={css.timer} style={{ fontSize: u(size), color }}>{over > 0 ? `+${fmtClock(over)}` : fmtClock(raw)}</div>
      <div className="overflow-hidden rounded-full" style={{ marginTop: u(1.6), height: u(1.1), background: "var(--mun-line-2)" }}>
        <div className="h-full rounded-full" style={{ width: `${clockProgress(c, now) * 100}%`, background: over > 0 ? "var(--mun-red)" : warn ? "var(--mun-amber)" : "var(--mun-gold)", transition: "width 0.2s linear" }} />
      </div>
      {over > 0 && <div className="font-extrabold uppercase" style={{ marginTop: u(1), fontSize: u(2.8), letterSpacing: "0.2em", color: "var(--mun-red)" }}>{t.timeUp}</div>}
    </div>
  );
}

/** Плитка делегации в сетке переклички или поимённого голосования: крупная — в две строки (название, статус), мелкая — в одну с коротким статусом. */
function Tile({ d, label, short, tone, current, rowH }: { d: Delegation; label: string; short: string; tone: string; current: boolean; rowH: number }) {
  const faint = tone === "faint";
  const two = rowH >= 7;
  const nameSize = two ? rowH * 0.3 : rowH * 0.36;
  return (
    <li
      className="flex min-w-0 items-center"
      style={{
        height: u(rowH),
        gap: u(rowH * 0.18),
        padding: `0 ${u(rowH * 0.2)}`,
        borderRadius: u(0.8),
        background: current ? soft("gold", 22) : faint ? "transparent" : soft(tone, tone === "red" ? 12 : 18),
        boxShadow: current ? `inset 0 0 0 ${u(0.4)} var(--mun-gold)` : `inset 0 0 0 1px ${faint ? "var(--mun-line-2)" : soft(tone, 45)}`,
        opacity: tone === "red" ? 0.78 : 1,
      }}
    >
      <Flag iso={d.iso} name={d.name} h={u(rowH * (two ? 0.4 : 0.44))} />
      <span className="flex min-w-0 flex-1 flex-col justify-center">
        <span className="truncate font-bold" style={{ fontSize: u(nameSize), lineHeight: 1.12, color: faint && !current ? "var(--mun-muted)" : "var(--mun-ink)" }} translate="no">{d.name}</span>
        {two && label && <span className="truncate font-extrabold uppercase" style={{ fontSize: u(rowH * 0.19), letterSpacing: "0.06em", color: `var(--mun-${tone})` }}>{label}</span>}
      </span>
      {!two && short && <span className="shrink-0 font-extrabold uppercase" style={{ fontSize: u(rowH * 0.26), color: `var(--mun-${tone})` }}>{short}</span>}
    </li>
  );
}

function TileGrid({ items, focus, title }: { items: { d: Delegation; label: string; short: string; tone: string }[]; focus: number; title?: ReactNode }) {
  const { cols, rows } = gridLayout(items.length);
  const win = gridWindow(items.length, Math.max(0, focus), cols, rows);
  const shownRows = Math.ceil((win.end - win.start) / cols);
  const rowH = Math.min(10.5, Math.max(4.4, (68 - (Math.max(rows, shownRows) - 1) * 0.8) / Math.max(rows, shownRows)));
  const paged = win.end - win.start < items.length;
  return (
    <div className="flex min-h-0 flex-col">
      <div className="flex items-baseline justify-between" style={{ gap: u(2) }}>
        {title}
        {paged && <span className="font-bold tabular-nums" style={{ fontSize: u(1.9), color: "var(--mun-muted)" }}>{win.start + 1}–{win.end} / {items.length}</span>}
      </div>
      <ul className="grid min-h-0 content-start" style={{ marginTop: u(1.6), gap: u(0.8), gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {items.slice(win.start, win.end).map((x, i) => <Tile key={x.d.id} d={x.d} label={x.label} short={x.short} tone={x.tone} current={win.start + i === focus} rowH={rowH} />)}
      </ul>
    </div>
  );
}

function Counter({ label, value, tone }: { label: string; value: ReactNode; tone?: string }) {
  return (
    <div style={{ padding: `${u(1.1)} ${u(1.4)}`, borderRadius: u(1), background: tone ? soft(tone, 14) : "var(--mun-surface)", boxShadow: `inset 0 0 0 1px ${tone ? soft(tone, 40) : "var(--mun-line-2)"}` }}>
      <div className="font-extrabold tabular-nums" style={{ fontSize: u(4.2), lineHeight: 1 }}>{value}</div>
      <div className="truncate font-bold uppercase" style={{ marginTop: u(0.6), fontSize: u(1.55), letterSpacing: "0.08em", color: "var(--mun-muted)" }}>{label}</div>
    </div>
  );
}

function RollStage({ s, t }: { s: ChairSession; t: Dict }) {
  const v = rollCallView(s)!;
  const q = quorumInfo(s);
  const counts = { present: 0, voting: 0, absent: 0 };
  for (const x of v.tiles) if (x.status !== "pending") counts[x.status]++;
  const labels: Record<RollTileStatus, string> = { pending: t.notCalled, present: t.present, voting: t.pvShort, absent: t.absent };
  const shorts: Record<RollTileStatus, string> = { pending: "", present: "P", voting: "P&V", absent: "A" };
  return (
    <div className={css.stage2} style={{ gap: u(4) }}>
      <div className="flex min-h-0 min-w-0 flex-col" style={{ gap: u(2.6) }}>
        <Eyebrow>{t.roll}</Eyebrow>
        {v.current ? (
          <div className="flex min-w-0 items-center" style={{ gap: u(2.6) }}>
            <Flag iso={v.current.iso} name={v.current.name} h={u(11)} className={css.bigFlag} />
            <div className="flex min-w-0 flex-col">
              <span className="font-bold uppercase" style={{ fontSize: u(2), letterSpacing: "0.18em", color: "var(--mun-gold)" }}>{t.nowCalling}</span>
              <Name d={v.current} size={6.4} lines={2} />
            </div>
          </div>
        ) : (
          <div className="font-extrabold tracking-tight" style={{ fontSize: u(6) }}>{q.ok ? t.quorumYes : t.quorumNo}</div>
        )}
        {v.next.length > 0 && (
          <div>
            <div className="font-bold uppercase" style={{ fontSize: u(1.7), letterSpacing: "0.16em", color: "var(--mun-faint)" }}>{t.nextUp}</div>
            <ol style={{ marginTop: u(1) }}>
              {v.next.map((d) => (
                <li key={d.id} className="flex min-w-0 items-center" style={{ gap: u(1.3), marginTop: u(0.8) }}>
                  <Flag iso={d.iso} name={d.name} h={u(3.4)} />
                  <Name d={d} size={3} />
                </li>
              ))}
            </ol>
          </div>
        )}
        <div>
          <div className="flex items-baseline justify-between font-extrabold tabular-nums" style={{ fontSize: u(3.2) }}>
            <span>{v.done} / {v.total}</span>
            <span style={{ fontSize: u(1.9), color: q.ok ? "var(--mun-green)" : "var(--mun-red)" }}>{q.ok ? t.quorumYes : `${t.quorumNo} · ${q.need}`}</span>
          </div>
          <div className="overflow-hidden rounded-full" style={{ marginTop: u(1), height: u(1), background: "var(--mun-line-2)" }}>
            <div className="h-full rounded-full" style={{ width: `${(v.done / Math.max(1, v.total)) * 100}%`, background: "var(--mun-gold)", transition: "width 0.3s" }} />
          </div>
        </div>
        <div className="grid grid-cols-3" style={{ gap: u(1) }}>
          <Counter label={t.present} value={counts.present + counts.voting} tone="green" />
          <Counter label={t.pvShort} value={counts.voting} tone="gold" />
          <Counter label={t.absent} value={counts.absent} tone="red" />
          <Counter label={t.quorum} value={q.need || "—"} tone={q.ok ? "green" : undefined} />
          <Counter label={s.settings.council ? t.decision : t.simple} value={s.settings.council ? (q.members === 15 ? 9 : Math.ceil((q.members * 3) / 5)) || "—" : q.simple || "—"} />
          <Counter label={t.twoThirds} value={q.twoThirds || "—"} />
        </div>
      </div>
      <TileGrid
        title={<Eyebrow color="var(--mun-muted)">{t.roll} · {s.committee}</Eyebrow>}
        items={v.tiles.map((x) => ({ d: x.d, label: labels[x.status], short: shorts[x.status], tone: TONE[x.status] }))}
        focus={v.current ? v.index - 1 : -1}
      />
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
      <div className="grid" style={{ gap: u(1.6), gridTemplateColumns: `repeat(${cells.length}, minmax(0, 1fr))` }}>
        {cells.map((x) => (
          <div key={x.l} style={{ padding: `${u(1.6)} ${u(1.8)}`, borderRadius: u(1.2), background: soft(x.c, 14), boxShadow: `inset 0 0 0 1px ${soft(x.c, 40)}` }}>
            <div className="font-extrabold tabular-nums" style={{ fontSize: u(9), lineHeight: 1 }}>{x.v}</div>
            <div className="font-bold uppercase" style={{ marginTop: u(0.8), fontSize: u(2), letterSpacing: "0.08em", color: "var(--mun-muted)" }}>{x.l}</div>
          </div>
        ))}
      </div>
      <div className="overflow-hidden rounded-full" style={{ marginTop: u(1.6), height: u(1.2), background: "var(--mun-line-2)" }}>
        <div className="h-full rounded-full" style={{ width: `${Math.min(100, (tally.yes / Math.max(1, tally.needed)) * 100)}%`, background: tally.passed ? "var(--mun-green)" : "var(--mun-gold)", transition: "width 0.3s" }} />
      </div>
    </div>
  );
}

function VoteStage({ s, v, t }: { s: ChairSession; v: VoteRec; t: Dict }) {
  const roll = v.mode === "roll";
  const st = roll ? rollState(s, v) : null;
  const order = roll ? rollOrder(s, v) : [];
  const cur = st ? delegationById(s, st.current) : null;
  const pool = st ? (st.round === 2 ? st.passes : st.missing) : [];
  const next = pool.filter((id) => id !== st?.current).slice(0, 3).map((id) => delegationById(s, id)).filter((d): d is Delegation => Boolean(d));
  const am = v.subject === "amendment" ? s.amendments.find((x) => x.id === v.refId) ?? null : null;
  const left = (
    <div className="flex min-h-0 min-w-0 flex-col" style={{ gap: u(2.4) }}>
      <div>
        <Eyebrow>{roll ? t.rollCallVote : v.type === "procedural" ? t.procedural : t.substantive}</Eyebrow>
        <div className="line-clamp-2 font-extrabold tracking-tight" style={{ marginTop: u(1), fontSize: u(roll ? 5.4 : 6.6), lineHeight: 1.05 }} translate="no">{v.title}</div>
        {am && (
          <div style={{ marginTop: u(1.2) }}>
            <span className="font-bold uppercase" style={{ fontSize: u(1.8), letterSpacing: "0.14em", color: am.friendly ? "var(--mun-green)" : "var(--mun-amber)" }}>{am.friendly ? t.friendly : t.unfriendly}</span>
            <p className="line-clamp-3 whitespace-pre-line" style={{ marginTop: u(0.6), fontSize: u(2.6), color: "var(--mun-muted)" }} translate="no">{am.text}</p>
          </div>
        )}
        <div className="font-semibold" style={{ marginTop: u(0.8), fontSize: u(2.4), color: "var(--mun-muted)" }}>{t.requires} {s.settings.council ? t.nineVotes : MAJORITY_LABEL_EN[v.majority]}</div>
      </div>
      {st?.round === 2 && <div className="font-bold" style={{ fontSize: u(2.3), color: "var(--mun-blue)" }}>{t.round2}</div>}
      {cur && (
        <div className="flex min-w-0 items-center" style={{ gap: u(2.2), padding: `${u(1.6)} ${u(2)}`, borderRadius: u(1.4), background: soft("gold", 10), boxShadow: `inset 0 0 0 1px ${soft("gold", 45)}` }}>
          <Flag iso={cur.iso} name={cur.name} h={u(8)} className={css.bigFlag} />
          <div className="flex min-w-0 flex-col">
            <span className="font-bold uppercase" style={{ fontSize: u(1.9), letterSpacing: "0.18em", color: "var(--mun-gold)" }}>{t.nowVoting}</span>
            <Name d={cur} size={5} />
          </div>
        </div>
      )}
      {next.length > 0 && (
        <div className="flex flex-wrap items-center" style={{ gap: u(1.6), fontSize: u(2.2), color: "var(--mun-muted)" }}>
          <span className="font-bold uppercase" style={{ letterSpacing: "0.14em", fontSize: u(1.7) }}>{t.nextUp}</span>
          {next.map((d) => (
            <span key={d.id} className="inline-flex min-w-0 items-center" style={{ gap: u(0.8) }}>
              <Flag iso={d.iso} name={d.name} h={u(2.6)} /> <span className="font-bold" style={{ color: "var(--mun-ink)" }} translate="no">{d.name}</span>
            </span>
          ))}
        </div>
      )}
      <Tiles s={s} v={v} t={t} />
    </div>
  );
  if (!roll) return <div className="min-h-0">{left}</div>;
  return (
    <div className={css.stage2} style={{ gap: u(4) }}>
      {left}
      <TileGrid
        title={<Eyebrow color="var(--mun-muted)">{t.rollCallVote}</Eyebrow>}
        items={order.map((d) => {
          const x = v.votes[d.id];
          return { d, label: x ? t.choice[x] : t.notVoted, short: x ? t.choiceShort[x] : "", tone: x ? TONE[x] : "faint" };
        })}
        focus={cur ? order.findIndex((d) => d.id === cur.id) : -1}
      />
    </div>
  );
}

function motionParts(s: ChairSession, m: Motion, t: Dict) {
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

function MotionsStage({ s, t }: { s: ChairSession; t: Dict }) {
  const { decided, pending } = motionBatch(s);
  const m = s.floorMotion ? s.motions.find((x) => x.id === s.floorMotion && x.status === "pending") ?? null : null;
  const status = (x: Motion) => (x.status === "passed" ? { l: t.passed, c: "green" } : x.status === "failed" ? { l: t.failed, c: "red" } : x.status === "ruled" ? { l: t.ruled, c: "amber" } : { l: t.withdrawn, c: "faint" });
  const list = (
    <div className="flex h-full min-h-0 flex-col">
      <Eyebrow>{t.motionsFloor}</Eyebrow>
      <ol className="min-h-0 overflow-hidden" style={{ marginTop: u(2) }}>
        {[...decided, ...pending].slice(-7).map((x) => {
          const who = delegationById(s, x.proposer);
          const { parts, subject } = motionParts(s, x, t);
          const live = x.id === m?.id;
          const done = x.status !== "pending";
          const st = done ? status(x) : null;
          const n = pending.indexOf(x) + 1;
          return (
            <li key={x.id} className="flex items-start" style={{ gap: u(1.6), marginBottom: u(1.6), opacity: done ? 0.62 : 1, padding: live ? `${u(1)} ${u(1.2)}` : `0 ${u(1.2)}`, borderRadius: u(1), background: live ? soft("gold", 14) : undefined, boxShadow: live ? `inset 0 0 0 ${u(0.3)} var(--mun-gold)` : undefined }}>
              <span className="text-right font-extrabold tabular-nums" style={{ width: u(3.6), fontSize: u(2.8), color: live ? "var(--mun-gold)" : "var(--mun-faint)" }}>{done ? "" : n}</span>
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 items-center" style={{ gap: u(1.2) }}>
                  <span className="truncate font-bold" style={{ fontSize: u(2.8) }}>{MOTION_RULES[x.kind].label}</span>
                  {st && <span className="shrink-0 font-extrabold uppercase" style={{ fontSize: u(1.6), letterSpacing: "0.08em", color: st.c === "faint" ? "var(--mun-faint)" : `var(--mun-${st.c})` }}>{st.l}</span>}
                  {live && <span className="shrink-0 font-extrabold uppercase" style={{ fontSize: u(1.6), letterSpacing: "0.08em", color: "var(--mun-gold)" }}>{t.inVote}</span>}
                </div>
                <div className="flex min-w-0 items-center" style={{ gap: u(0.9), fontSize: u(2), color: "var(--mun-muted)" }}>
                  {who && <Flag iso={who.iso} name={who.name} h={u(2)} />}
                  <span className="truncate" translate="no">{[who?.name, subject, ...parts].filter(Boolean).join(" · ")}</span>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
  if (!m) {
    return (
      <div className="flex min-h-0 flex-col" style={{ gap: u(2) }}>
        <div className="font-semibold" style={{ fontSize: u(2.6), color: "var(--mun-muted)" }}>{t.motionsNote}</div>
        {list}
      </div>
    );
  }
  const { rule, parts, subject } = motionParts(s, m, t);
  const who = delegationById(s, m.proposer);
  const tally = motionTally(s, m.kind, 0, 0);
  return (
    <div className={css.stage} style={{ gap: u(4) }}>
      <div className="flex min-w-0 flex-col justify-center" style={{ gap: u(2) }}>
        <Eyebrow>{t.motionFloor}</Eyebrow>
        <div className="font-extrabold tracking-tight" style={{ fontSize: u(8), lineHeight: 1.02 }}>{rule.label}</div>
        {subject && <div className="line-clamp-2 font-bold" style={{ fontSize: u(3.8) }} translate="no">{subject}</div>}
        {parts.length > 0 && <div className="font-semibold tabular-nums" style={{ fontSize: u(3.4), color: "var(--mun-muted)" }}>{parts.join(" · ")}</div>}
        {who && (
          <div className="flex min-w-0 items-center" style={{ gap: u(1.6), fontSize: u(3) }}>
            <span style={{ color: "var(--mun-muted)" }}>{t.proposedBy}</span>
            <Flag iso={who.iso} name={who.name} h={u(4.2)} />
            <b className="truncate" translate="no">{who.name}</b>
          </div>
        )}
        <div className="inline-flex w-fit items-baseline" style={{ gap: u(1.4), padding: `${u(1.2)} ${u(2)}`, borderRadius: u(1.2), fontSize: u(2.8), background: soft(rule.majority === "twoThirds" ? "red" : "gold", 14) }}>
          <span style={{ color: "var(--mun-muted)" }}>{t.requires}</span>
          <b>{s.settings.council ? t.nineVotes : MAJORITY_LABEL_EN[rule.majority]}</b>
          {tally.base > 0 && <span className="tabular-nums" style={{ color: "var(--mun-muted)" }}>· {tally.needed} {t.of} {tally.base}</span>}
        </div>
      </div>
      <aside className={`${css.stageAside} min-h-0 border-l`} style={{ paddingLeft: u(3), borderColor: "var(--mun-line-2)" }}>{list}</aside>
    </div>
  );
}

/** Сколько строк списка помещается в его высоту: сначала рисуем все, меряем, лишние прячем под «+N». */
function useFitCount(key: string, total: number) {
  const ref = useRef<HTMLOListElement>(null);
  const [shown, setShown] = useState<number | null>(null); // null — замер: видны все строки
  useLayoutEffect(() => setShown(null), [key, total]);
  useLayoutEffect(() => {
    if (shown !== null) return;
    const ol = ref.current;
    if (!ol) return;
    const rows = [...ol.querySelectorAll<HTMLElement>("[data-q]")];
    const h = ol.clientHeight;
    let n = 0;
    while (n < rows.length && rows[n].offsetTop + rows[n].offsetHeight <= h) n++;
    if (n < rows.length) {
      // Нужна строка «+N»: если она не влезает под последней видимой — убираем ещё одну.
      const more = rows[Math.min(1, rows.length - 1)].offsetHeight * 0.75;
      while (n > 1 && rows[n - 1].offsetTop + rows[n - 1].offsetHeight + more > h) n--;
    }
    setShown(n);
  }, [shown, key, total]);
  useEffect(() => {
    const ol = ref.current;
    if (!ol || typeof ResizeObserver === "undefined") return;
    let w = ol.clientWidth;
    let h = ol.clientHeight;
    const ro = new ResizeObserver(() => {
      if (ol.clientWidth === w && ol.clientHeight === h) return;
      w = ol.clientWidth;
      h = ol.clientHeight;
      setShown(null);
    });
    ro.observe(ol);
    return () => ro.disconnect();
  }, []);
  return { ref, shown: shown ?? total };
}

const QUEUE_MAX = 60;

function Queue({ s, t, ids }: { s: ChairSession; t: Dict; ids: string[] }) {
  const list = ids.slice(0, QUEUE_MAX);
  const { ref, shown } = useFitCount(list.join("|"), list.length);
  const rest = ids.length - shown;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <Eyebrow>{t.next}</Eyebrow>
      {ids.length === 0 ? (
        <div style={{ marginTop: u(2.4), fontSize: u(2.8), color: "var(--mun-muted)" }}>{t.empty}</div>
      ) : (
        <ol ref={ref} className="relative min-h-0 flex-1 overflow-hidden" style={{ marginTop: u(2.2) }}>
          {list.map((id, i) => {
            const d = delegationById(s, id);
            if (!d) return null;
            return (
              <li key={`${id}-${i}`} data-q="" className="flex min-w-0 items-center" style={{ gap: u(1.6), marginBottom: u(1.5), opacity: Math.max(0.6, 1 - i * 0.05), display: i < shown ? undefined : "none" }}>
                <span className="text-right font-extrabold tabular-nums" style={{ width: u(3.6), fontSize: u(2.8), color: i === 0 ? "var(--mun-gold)" : "var(--mun-faint)" }}>{i + 1}</span>
                <Flag iso={d.iso} name={d.name} h={u(i === 0 ? 5.4 : 4.2)} />
                <span className={`min-w-0 font-bold ${i === 0 ? "line-clamp-2" : "truncate"}`} style={{ fontSize: u(i === 0 ? 3.7 : 3.1), lineHeight: 1.08 }} translate="no">{d.name}</span>
              </li>
            );
          })}
          {rest > 0 && <li className="font-semibold" style={{ paddingLeft: u(5.2), fontSize: u(2.4), color: "var(--mun-muted)" }}>+{rest}</li>}
        </ol>
      )}
    </div>
  );
}

function SpeechStage({ s, t, now, list: listName }: { s: ChairSession; t: Dict; now: number; list: "gsl" | "caucus" }) {
  const caucus = listName === "caucus" ? s.caucus : null;
  const list = caucus ? caucus.list : s.gsl;
  const f = list.floor;
  const d = delegationById(s, f?.delegationId);
  const asker = f?.asking ? delegationById(s, f.asker) : null;
  const { total } = activeClocks(s);
  return (
    <div className={css.stage} style={{ gap: u(4) }}>
      <div className="flex min-h-0 min-w-0 flex-col justify-center" style={{ gap: u(3) }}>
        <div>
          <Eyebrow>{caucus ? t.mod : t.gsl}</Eyebrow>
          {caucus?.topic && <div className="line-clamp-2 font-extrabold tracking-tight" style={{ marginTop: u(0.8), fontSize: u(3.8), lineHeight: 1.08 }} translate="no">{caucus.topic}</div>}
        </div>
        {d ? (
          <div className="min-w-0">
            <div className="flex min-w-0 items-center" style={{ gap: u(2.8) }}>
              <Flag iso={d.iso} name={d.name} h={u(14)} className={css.bigFlag} />
              <div className="min-w-0">
                <Name d={d} size={8} lines={2} />
                <div className="font-semibold" style={{ marginTop: u(0.8), fontSize: u(2.6), color: "var(--mun-muted)" }}>
                  {f?.kind === "yield" && <>{t.yieldFrom} <span translate="no">{delName(s, f.from)}</span></>}
                  {f?.kind === "questions" && <span style={{ color: "var(--mun-amber)" }}>{t.questions} · {f.pois}{f.poiMax ? ` / ${f.poiMax}` : ""}</span>}
                  {f?.kind === "speech" && caucus && f.pois > 0 && <span style={{ color: "var(--mun-amber)" }}>{t.questions} · {f.pois}</span>}
                </div>
              </div>
            </div>
            {f?.asking && (
              <div className="inline-flex items-center" style={{ marginTop: u(2.2), gap: u(1.8), padding: `${u(1.2)} ${u(2)}`, borderRadius: u(1.2), background: soft("amber", 14), boxShadow: `inset 0 0 0 1px ${soft("amber", 50)}` }}>
                <span className="font-bold uppercase" style={{ fontSize: u(2.2), letterSpacing: "0.14em", color: "var(--mun-amber)" }}>{t.poiBy}</span>
                {asker && <Flag iso={asker.iso} name={asker.name} h={u(4)} />}
                <span className="font-extrabold" style={{ fontSize: u(3.4) }} translate="no">{asker?.name ?? "—"}</span>
                {list.aux && <span className={css.timer} style={{ fontSize: u(4.4), color: clockOver(list.aux, now) > 0 ? "var(--mun-red)" : "var(--mun-ink)" }}>{fmtClock(clockRaw(list.aux, now))}</span>}
              </div>
            )}
          </div>
        ) : (
          <div className="font-extrabold tracking-tight" style={{ fontSize: u(6.4), color: "var(--mun-muted)" }}>{t.open}</div>
        )}
        <BigClock c={list.clock} now={now} t={t} size={d ? 26 : 20} />
        {caucus && total && (
          <div className="flex flex-wrap font-semibold" style={{ columnGap: u(4), rowGap: u(1), fontSize: u(2.8), color: "var(--mun-muted)" }}>
            <span>{t.caucusLeft}: <b className="tabular-nums" style={{ color: clockOver(total, now) > 0 ? "var(--mun-red)" : "var(--mun-ink)" }}>{clockOver(total, now) > 0 ? "0:00" : fmtClock(clockRaw(total, now))}</b></span>
            <span>{t.speakers}: <b style={{ color: "var(--mun-ink)" }}>{caucusSpeakers(s, caucus).spoke}/{caucusSpeakers(s, caucus).max}</b></span>
            {caucus.proposer && caucus.proposerPos !== "none" && <span>{caucus.proposerPos === "first" ? t.proposerFirst : t.proposerLast}</span>}
          </div>
        )}
      </div>
      <aside className={`${css.stageAside} min-h-0 border-l`} style={{ paddingLeft: u(3), borderColor: "var(--mun-line-2)" }}>
        <Queue s={s} t={t} ids={list.queue} />
      </aside>
    </div>
  );
}

function TimedCaucus({ s, t, now }: { s: ChairSession; t: Dict; now: number }) {
  const c = s.caucus!;
  const ends = clockEndsAt(c.clock, now);
  return (
    <div className="flex min-h-0 flex-col justify-center" style={{ gap: u(3) }}>
      <div>
        <Eyebrow>{c.kind === "consult" ? t.consult : t.unmod}</Eyebrow>
        {c.topic && <div className="line-clamp-2 font-extrabold tracking-tight" style={{ marginTop: u(1), fontSize: u(7), lineHeight: 1.04 }} translate="no">{c.topic}</div>}
        <div className="font-semibold" style={{ marginTop: u(1.2), fontSize: u(2.8), color: "var(--mun-muted)" }}>{c.kind === "consult" ? t.consultNote : t.unmodNote}</div>
      </div>
      <BigClock c={c.clock} now={now} t={t} size={34} />
      <div className="font-bold tabular-nums" style={{ fontSize: u(3.4), color: "var(--mun-muted)" }}>{ends ? `${t.endsAt} ${hhmm(ends, t)}` : t.paused}</div>
    </div>
  );
}

function ReplyStage({ s, t, now }: { s: ChairSession; t: Dict; now: number }) {
  const r = s.reply!;
  const d = delegationById(s, r.delegationId);
  return (
    <div className="flex min-h-0 flex-col justify-center" style={{ gap: u(3) }}>
      <Eyebrow color="var(--mun-amber)">{t.reply}</Eyebrow>
      <div className="flex min-w-0 items-center" style={{ gap: u(2.8) }}>
        <Flag iso={d?.iso ?? null} name={d?.name} h={u(14)} className={css.bigFlag} />
        <div className="min-w-0">
          <Name d={d} size={8} lines={2} />
          {r.against && <div className="font-semibold" style={{ marginTop: u(0.8), fontSize: u(2.8), color: "var(--mun-muted)" }}>{t.replyTo} <span translate="no">{delName(s, r.against)}</span></div>}
        </div>
      </div>
      <BigClock c={r.clock} now={now} t={t} size={26} />
    </div>
  );
}

function Suspended({ s, t, now }: { s: ChairSession; t: Dict; now: number }) {
  const ends = clockEndsAt(s.pause, now);
  return (
    <div className="flex min-h-0 flex-col justify-center" style={{ gap: u(3) }}>
      <Eyebrow>{t.suspended}</Eyebrow>
      <div className="font-extrabold tracking-tight" style={{ fontSize: u(8), lineHeight: 1.04 }}>{ends ? `${t.resumesAt} ${hhmm(ends, t)}` : t.resume}</div>
      {s.pause && <BigClock c={s.pause} now={now} t={t} size={22} />}
    </div>
  );
}

function VotingIdle({ s, t }: { s: ChairSession; t: Dict }) {
  const waiting = s.resolutions.filter((r) => r.stage === "introduced" || r.stage === "draft");
  const done = s.resolutions.filter((r) => r.stage === "passed" || r.stage === "failed");
  return (
    <div className="flex min-h-0 flex-col" style={{ gap: u(2.4) }}>
      <Eyebrow>{t.voting}</Eyebrow>
      <div className="font-extrabold tracking-tight" style={{ fontSize: u(6), lineHeight: 1.05 }}>{waiting.length ? t.votingNote : t.noDrafts}</div>
      <ul style={{ marginTop: u(1) }}>
        {[...waiting, ...done].slice(0, 6).map((r) => (
          <li key={r.id} className="flex min-w-0 items-center" style={{ gap: u(1.6), marginBottom: u(1.4), fontSize: u(3) }}>
            <b className="min-w-0 truncate" translate="no">{resLabel(r)}</b>
            <span className="flex shrink-0" style={{ gap: u(0.6) }}>{r.sponsors.slice(0, 3).map((id) => <Flag key={id} iso={delegationById(s, id)?.iso ?? null} name={delName(s, id)} h={u(2.6)} />)}</span>
            {r.stage === "passed" && <span className="font-extrabold uppercase" style={{ fontSize: u(1.8), color: "var(--mun-green)" }}>{t.adopted}</span>}
            {r.stage === "failed" && <span className="font-extrabold uppercase" style={{ fontSize: u(1.8), color: "var(--mun-red)" }}>{t.rejected}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Welcome({ s, t, now }: { s: ChairSession; t: Dict; now: number }) {
  const q = quorumInfo(s);
  return (
    <div className="flex min-h-0 flex-col justify-center" style={{ gap: u(2.6) }}>
      <Eyebrow>{s.conference || t.welcome}</Eyebrow>
      <div className="line-clamp-2 font-extrabold tracking-tight" style={{ fontSize: u(10), lineHeight: 1 }} translate="no">{s.committee}</div>
      {s.agenda && <div className="line-clamp-3 font-semibold" style={{ fontSize: u(3.8), lineHeight: 1.2, color: "var(--mun-muted)" }} translate="no">{s.agenda}</div>}
      <div className="flex flex-wrap items-baseline font-bold tabular-nums" style={{ columnGap: u(4), rowGap: u(1), marginTop: u(2) }}>
        <span style={{ fontSize: u(9) }}>{hhmm(now, t)}</span>
        <span style={{ fontSize: u(3.2), color: "var(--mun-muted)" }}>{new Date(now).toLocaleDateString(t.locale, { weekday: "long", day: "numeric", month: "long" })}</span>
        {s.rollAt && q.members > 0 && <span style={{ fontSize: u(3), color: q.ok ? "var(--mun-green)" : "var(--mun-red)" }}>{t.present} {q.present}/{q.members}</span>}
      </div>
    </div>
  );
}

function DocStrip({ s, r, t }: { s: ChairSession; r: Resolution; t: Dict }) {
  const chk = resolutionCheck(s, r);
  return (
    <div className="flex min-w-0 flex-wrap items-center" style={{ marginTop: u(2), columnGap: u(2.6), rowGap: u(1), padding: `${u(1.3)} ${u(2)}`, borderRadius: u(1.2), background: "var(--mun-surface)", boxShadow: "inset 0 0 0 1px var(--mun-line-2)" }}>
      <span className="font-extrabold uppercase" style={{ fontSize: u(1.7), letterSpacing: "0.16em", color: "var(--mun-gold)" }}>{t.onFloor}</span>
      <b className="min-w-0 truncate" style={{ fontSize: u(2.8) }} translate="no">{resLabel(r)}</b>
      {r.sponsors.length > 0 && (
        <span className="inline-flex min-w-0 items-center" style={{ gap: u(0.8), fontSize: u(2.1), color: "var(--mun-muted)" }}>
          {t.sponsors}
          {r.sponsors.slice(0, 3).map((id) => <Flag key={id} iso={delegationById(s, id)?.iso ?? null} name={delName(s, id)} h={u(2.4)} />)}
          <span className="truncate" style={{ color: "var(--mun-ink)" }} translate="no">{r.sponsors.slice(0, 3).map((id) => delName(s, id)).join(", ")}</span>
        </span>
      )}
      <span className="font-bold tabular-nums" style={{ fontSize: u(2.1), color: chk.signed >= chk.needed ? "var(--mun-green)" : "var(--mun-muted)" }}>{t.signatories} {chk.signed} / {chk.needed}</span>
    </div>
  );
}

function FlashToast({ s, f, t, top }: { s: ChairSession; f: Flash; t: Dict; top: number }) {
  const d = delegationById(s, f.delegationId);
  const to = delegationById(s, f.target);
  const title = t.flash[f.kind];
  const inline = f.kind === "yieldChair" || f.kind === "yieldDelegation" || f.kind === "yieldQuestions";
  return (
    <div className={`${css.flash} absolute left-1/2 z-20 flex max-w-[60%] items-center`} style={{ top: u(top), gap: u(1.4), padding: `${u(1.2)} ${u(2.4)}`, borderRadius: u(99), background: "var(--mun-surface-2)", boxShadow: `0 ${u(0.8)} ${u(3)} rgba(0,0,0,0.35), inset 0 0 0 1px var(--mun-line)` }}>
      {!inline && <span className="shrink-0 font-extrabold uppercase" style={{ fontSize: u(2.2), letterSpacing: "0.12em", color: f.kind === "order" || f.kind.startsWith("reply") || f.kind === "ruled" ? "var(--mun-red)" : "var(--mun-gold)" }}>{title}</span>}
      {d && <Flag iso={d.iso} name={d.name} h={u(3.2)} />}
      {d && <b className="truncate" style={{ fontSize: u(2.8) }} translate="no">{d.name}</b>}
      {inline && <span className="truncate font-semibold" style={{ fontSize: u(2.6), color: "var(--mun-muted)" }}>{title}</span>}
      {to && (f.kind === "yieldDelegation" || f.kind === "information") && (
        <>
          {f.kind === "information" && <span style={{ fontSize: u(2.4), color: "var(--mun-muted)" }}>{t.to}</span>}
          <Flag iso={to.iso} name={to.name} h={u(3.2)} />
          <b className="truncate" style={{ fontSize: u(2.8) }} translate="no">{to.name}</b>
        </>
      )}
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
    <div className="absolute inset-0 z-30 flex items-center justify-center" style={{ padding: u(5), background: "color-mix(in srgb, var(--mun-bg) 95%, transparent)" }}>
      <div className="w-full text-center" style={{ maxWidth: u(130) }}>
        <div className="line-clamp-2 font-bold" style={{ fontSize: u(3.6), color: "var(--mun-muted)" }} translate="no">{r.title}</div>
        <div style={{ marginTop: u(3.5) }}>
          <span className={css.verdict} style={{ fontSize: u(9.5), color: r.passed ? "var(--mun-green)" : "var(--mun-red)" }}>{verdict}</span>
        </div>
        <div className="mx-auto grid" style={{ marginTop: u(6), gap: u(2.4), gridTemplateColumns: `repeat(${cells.length}, minmax(0, 1fr))` }}>
          {cells.map((c) => (
            <div key={c.l} style={{ padding: `${u(2.4)} 0`, borderRadius: u(1.2), background: soft(c.c, 14), boxShadow: `inset 0 0 0 1px ${soft(c.c, 40)}` }}>
              <div className="font-extrabold tabular-nums" style={{ fontSize: u(10), lineHeight: 1 }}>{c.v}</div>
              <div className="font-bold uppercase" style={{ marginTop: u(1), fontSize: u(2.2), letterSpacing: "0.08em", color: "var(--mun-muted)" }}>{c.l}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Экран зала целиком: шапка, этап, полоса объявления, поверх — вспышки и итог. localBlackout — затемнение только этого экрана. */
export default function ProjectorView({ s, now, localBlackout = false, footer }: { s: ChairSession; now: number; localBlackout?: boolean; footer?: ReactNode }) {
  const t = T[s.settings.screenLang];
  const stage: DisplayStage = displayStage(s, now);
  const q = quorumInfo(s);
  const dark = s.screen.theme === "dark";
  const style = { "--u": `calc(min(1vh, 0.5625vw) * ${SCREEN_SCALE[s.screen.scale]})`, background: "var(--mun-bg)", color: "var(--mun-ink)" } as CSSProperties;
  const pad = s.screen.safe ? 5 : 0;

  if (stage.kind === "blackout" || localBlackout) {
    return <div className={css.proj} style={{ background: "#000" }} translate="no">{footer}</div>;
  }

  let body: ReactNode;
  let header = true;
  switch (stage.kind) {
    case "announcement":
      header = false;
      body = (
        <div className="flex h-full flex-col items-center justify-center text-center" style={{ gap: u(4) }}>
          <div className="font-bold" style={{ fontSize: u(3), color: "var(--mun-muted)" }} translate="no">{s.committee}</div>
          <div className="whitespace-pre-line font-extrabold tracking-tight" style={{ fontSize: u(s.screen.announce!.text.length > 80 ? 7 : 10), lineHeight: 1.08 }} translate="no">{s.screen.announce!.text}</div>
          <div className="font-bold tabular-nums" style={{ fontSize: u(4), color: "var(--mun-muted)" }}>{hhmm(now, t)}</div>
        </div>
      );
      break;
    case "roll":
      body = <RollStage s={s} t={t} />;
      break;
    case "vote":
      body = <VoteStage s={s} v={activeVoteOf(s)!} t={t} />;
      break;
    case "motions":
      body = <MotionsStage s={s} t={t} />;
      break;
    case "reply":
      body = <ReplyStage s={s} t={t} now={now} />;
      break;
    case "speech":
      body = <SpeechStage s={s} t={t} now={now} list={stage.list === "caucus" ? "caucus" : "gsl"} />;
      break;
    case "caucus":
      body = <TimedCaucus s={s} t={t} now={now} />;
      break;
    case "suspended":
      body = <Suspended s={s} t={t} now={now} />;
      break;
    case "adjourned":
      body = (
        <div className="flex h-full flex-col justify-center" style={{ gap: u(2) }}>
          <Eyebrow>{s.committee}</Eyebrow>
          <div className="font-extrabold tracking-tight" style={{ fontSize: u(10), lineHeight: 1.02 }}>{t.adjourned}</div>
          <div className="font-semibold" style={{ fontSize: u(3.2), color: "var(--mun-muted)" }}>{new Date(now).toLocaleDateString(t.locale, { day: "numeric", month: "long", year: "numeric" })}</div>
        </div>
      );
      break;
    case "voting":
      body = <VotingIdle s={s} t={t} />;
      break;
    default:
      body = <Welcome s={s} t={t} now={now} />;
  }
  const showDoc = stage.doc && (stage.kind === "speech" || stage.kind === "caucus" || stage.kind === "welcome" || stage.kind === "motions" || stage.kind === "reply");

  return (
    <div className={`${css.proj} ${dark ? "mun-dark" : ""}`} style={style} translate="no" aria-live="polite">
      <div className="flex h-full min-h-0 flex-col" style={{ padding: u(pad) }}>
        {header && (
          <header className="flex shrink-0 items-end justify-between border-b" style={{ gap: u(3), padding: `${u(2.6)} ${u(4)} ${u(1.8)}`, borderColor: "var(--mun-line)" }}>
            <div className="min-w-0">
              {stage.kind !== "welcome" && <div className="truncate font-extrabold tracking-tight" style={{ fontSize: u(4.2), lineHeight: 1.1 }} translate="no">{s.committee}</div>}
              {s.agenda && stage.kind !== "welcome" && <div className="truncate font-medium" style={{ marginTop: u(0.3), fontSize: u(2.2), color: "var(--mun-muted)" }} translate="no">{s.agenda}</div>}
            </div>
            <div className="shrink-0 text-right">
              <div className="flex items-center justify-end font-bold" style={{ gap: u(2), fontSize: u(2.4) }}>
                {q.members > 0 && stage.kind !== "roll" && (s.rollAt || q.present > 0) && (
                  <span className="tabular-nums">
                    {t.present} {q.present}/{q.members}
                    <span style={{ marginLeft: u(1.2), fontSize: u(2), color: q.ok ? "var(--mun-green)" : "var(--mun-red)" }}>{q.ok ? t.quorum : t.quorumNo}</span>
                  </span>
                )}
                {stage.kind !== "welcome" && <span className="tabular-nums" style={{ color: "var(--mun-muted)" }}>{hhmm(now, t)}</span>}
              </div>
              <div style={{ marginTop: u(0.5) }}><MunWordmark size="text-[length:calc(var(--u)*2.4)]" /></div>
            </div>
          </header>
        )}
        <main className="relative flex min-h-0 flex-1 flex-col" style={{ padding: `${u(3.4)} ${u(4)} ${u(2.4)}` }}>
          <div className="min-h-0 flex-1">{body}</div>
          {showDoc && <DocStrip s={s} r={stage.doc!} t={t} />}
          {stage.banner && (
            <div className="whitespace-pre-line font-extrabold" style={{ marginTop: u(2), padding: `${u(1.4)} ${u(2.4)}`, borderRadius: u(1.2), fontSize: u(3.2), lineHeight: 1.15, background: soft("gold", 16), boxShadow: `inset 0 0 0 1px ${soft("gold", 50)}` }} translate="no">
              {stage.banner.text}
            </div>
          )}
        </main>
        {stage.flash && <FlashToast key={stage.flash.at} s={s} f={stage.flash} t={t} top={pad + (header ? 2.4 : 2)} />}
        <ResultOverlay s={s} t={t} />
      </div>
      {footer}
    </div>
  );
}
