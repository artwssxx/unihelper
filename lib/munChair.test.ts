import { describe, expect, it } from "vitest";
import {
  activeClocks, applyAction, canVote, caucusSpeakers, clockAdd, clockElapsed, clockLeft, clockOver, clockPause, clockRaw, clockStart,
  delegationStats, fmtClock, isChairCode, motionOrder, motionTally, newClock, newSession, parseChairInvite, parseDelegationList, publicView,
  quorumInfo, replay, resolutionTally, sanitizeSession, simpleMajority, statsCsv, summaryText, twoThirds,
  type ChairAction, type ChairActionBody, type ChairSession, type Motion,
} from "./munChair";
import { ALL_NATIONS, P5, UN_MEMBERS, findNation, searchNations } from "./munNations";

const T0 = 1_800_000_000_000;
let n = 0;
const id = () => `id${(n++).toString(36)}`;

function session(names = ["France", "China", "Germany", "Brazil", "Kenya"]): ChairSession {
  return newSession({ committee: "UNSC", agenda: "Climate security", delegations: names }, T0, id);
}
const act = (s: ChairSession, at: number, body: ChairActionBody) => applyAction(s, { ...body, at } as ChairAction);
const byName = (s: ChairSession, name: string) => s.delegations.find((d) => d.name === name)!.id;
function allPresent(s: ChairSession, attendance: "present" | "voting" = "present") {
  return act(s, T0, { t: "attendAll", attendance });
}

describe("большинства и кворум", () => {
  it("простое большинство и 2/3", () => {
    expect(simpleMajority(0)).toBe(0);
    expect(simpleMajority(15)).toBe(8);
    expect(simpleMajority(16)).toBe(9);
    expect(twoThirds(9)).toBe(6);
    expect(twoThirds(10)).toBe(7);
    expect(twoThirds(15)).toBe(10);
  });

  it("кворум — треть членов, наблюдатели не в счёт, но голосуют по процедуре", () => {
    let s = session(["France", "China", "Germany", "Brazil", "Kenya", "Japan", "Holy See"]);
    expect(s.delegations.find((d) => d.name === "Holy See")!.observer).toBe(true);
    expect(quorumInfo(s)).toMatchObject({ members: 6, present: 0, need: 2, ok: false });
    s = act(s, T0, { t: "attend", id: byName(s, "France"), attendance: "present" });
    s = act(s, T0, { t: "attend", id: byName(s, "China"), attendance: "voting" });
    s = act(s, T0, { t: "attend", id: byName(s, "Holy See"), attendance: "present" });
    const q = quorumInfo(s);
    expect(q).toMatchObject({ present: 2, presentVoting: 1, observersPresent: 1, ok: true, procedural: 3, simple: 2, twoThirds: 2 });
    s = act(s, T0, { t: "settings", patch: { quorum: "half" } });
    expect(quorumInfo(s)).toMatchObject({ need: 4, ok: false });
  });

  it("перекличка пишется в журнал", () => {
    const s = act(allPresent(session()), T0 + 5, { t: "rollDone" });
    expect(s.rollAt).toBe(T0 + 5);
    expect(s.log.at(-1)!.text).toContain("Присутствуют 5 из 5");
  });
});

describe("таймер на моментах времени", () => {
  it("старт, пауза, остаток и перебор", () => {
    let c = newClock(90_000);
    expect(clockLeft(c, T0 + 50_000)).toBe(90_000);
    c = clockStart(c, T0);
    expect(clockLeft(c, T0 + 30_000)).toBe(60_000);
    c = clockPause(c, T0 + 30_000);
    expect(clockLeft(c, T0 + 999_999)).toBe(60_000);
    c = clockStart(c, T0 + 100_000);
    expect(clockLeft(c, T0 + 170_000)).toBe(0);
    expect(clockOver(c, T0 + 170_000)).toBe(10_000);
    expect(clockElapsed(c, T0 + 170_000)).toBe(100_000);
    // забытый таймер: сверх 10 минут перебора не засчитывается
    expect(clockElapsed(c, T0 + 10_000_000)).toBe(90_000 + 600_000);
  });

  it("продление добавляет время и к идущему таймеру", () => {
    const c = clockAdd(clockStart(newClock(60_000), T0), 30_000);
    expect(clockLeft(c, T0 + 10_000)).toBe(80_000);
    expect(c.durationMs).toBe(90_000);
  });

  it("fmtClock", () => {
    expect(fmtClock(90_000)).toBe("1:30");
    expect(fmtClock(500)).toBe("0:01");
    expect(fmtClock(3_723_000)).toBe("1:02:03");
  });
});

describe("общий список выступающих", () => {
  it("«Следующий» даёт слово, запись выступления получает время", () => {
    let s = allPresent(session());
    const fr = byName(s, "France");
    const cn = byName(s, "China");
    s = act(s, T0, { t: "queueAdd", list: "gsl", delegationId: fr });
    s = act(s, T0, { t: "queueAdd", list: "gsl", delegationId: fr });
    s = act(s, T0, { t: "queueAdd", list: "gsl", delegationId: cn });
    expect(s.gsl.queue).toEqual([fr, cn]);
    s = act(s, T0 + 1000, { t: "next", list: "gsl", speechId: "sp1" });
    expect(s.gsl.floor).toMatchObject({ delegationId: fr, kind: "speech", speechId: "sp1" });
    expect(s.gsl.queue).toEqual([cn]);
    s = act(s, T0 + 2000, { t: "timer", op: "start" });
    s = act(s, T0 + 62_000, { t: "next", list: "gsl", speechId: "sp2" });
    expect(s.speeches.find((x) => x.id === "sp1")!.ms).toBe(60_000);
    expect(s.gsl.floor!.delegationId).toBe(cn);
    expect(s.gsl.clock.startedAt).toBeNull();
    expect(s.gsl.clock.durationMs).toBe(90_000);
  });

  it("уступка времени: другой делегации — остаток, на вопросы — та же делегация без новой записи", () => {
    let s = allPresent(session());
    const fr = byName(s, "France");
    const de = byName(s, "Germany");
    s = act(s, T0, { t: "queueAdd", list: "gsl", delegationId: fr });
    s = act(s, T0, { t: "next", list: "gsl", speechId: "a" });
    s = act(s, T0, { t: "timer", op: "start" });
    const y = act(s, T0 + 50_000, { t: "yield", to: "delegation", delegationId: de, speechId: "b" });
    expect(y.gsl.floor).toMatchObject({ delegationId: de, kind: "yield", from: fr, speechId: "b" });
    expect(clockLeft(y.gsl.clock, T0 + 50_000)).toBe(40_000);
    expect(y.gsl.clock.startedAt).toBe(T0 + 50_000);
    expect(y.speeches.find((x) => x.id === "a")!.ms).toBe(50_000);
    // второй раз уступить нельзя
    expect(act(y, T0 + 51_000, { t: "yield", to: "chair" })).toBe(y);

    const q = act(s, T0 + 30_000, { t: "yield", to: "questions" });
    expect(q.gsl.floor).toMatchObject({ delegationId: fr, kind: "questions", speechId: null });
    expect(clockLeft(q.gsl.clock, T0 + 30_000)).toBe(60_000);
    expect(q.speeches).toHaveLength(1);

    const c = act(s, T0 + 20_000, { t: "yield", to: "chair" });
    expect(c.gsl.floor).toBeNull();
    expect(c.log.at(-1)!.text).toContain("председателю");
  });
});

describe("моушены", () => {
  const m = (over: Partial<Motion>): Motion => ({
    id: id(), kind: "mod", proposer: null, totalSec: 600, speakerSec: 60, topic: "", at: T0, status: "pending", yes: null, no: null, needed: null, decidedAt: null, ...over,
  });

  it("порядок: сначала самые разрушительные, у кокусов — длиннее раньше", () => {
    const list = [
      m({ id: "mod10x60", kind: "mod", totalSec: 600, speakerSec: 60 }),
      m({ id: "mod10x90", kind: "mod", totalSec: 600, speakerSec: 90, at: T0 + 5 }),
      m({ id: "mod15", kind: "mod", totalSec: 900, speakerSec: 60 }),
      m({ id: "unmod5", kind: "unmod", totalSec: 300 }),
      m({ id: "unmod10", kind: "unmod", totalSec: 600 }),
      m({ id: "close", kind: "close", totalSec: 0 }),
      m({ id: "adj", kind: "adjourn", totalSec: 0 }),
      m({ id: "old", kind: "unmod", totalSec: 600, status: "failed" }),
    ];
    expect(motionOrder(list).map((x) => x.id)).toEqual(["adj", "close", "unmod10", "unmod5", "mod15", "mod10x90", "mod10x60"]);
  });

  it("закрытие дебатов — 2/3, остальные — простое большинство от присутствующих", () => {
    const s = allPresent(session(["France", "China", "Germany", "Brazil", "Kenya", "Japan", "Chile", "Peru", "Ghana"]));
    expect(motionTally(s, "close", 5, 4)).toMatchObject({ base: 9, needed: 6, passed: false });
    expect(motionTally(s, "close", 6, 3).passed).toBe(true);
    expect(motionTally(s, "mod", 5, 4)).toMatchObject({ needed: 5, passed: true });
  });

  it("принятый moderated caucus запускается со своим списком, остальные моушены снимаются", () => {
    let s = allPresent(session());
    const fr = byName(s, "France");
    s = act(s, T0, { t: "motionAdd", id: "m1", kind: "mod", proposer: fr, totalSec: 300, speakerSec: 60, topic: "Water" });
    s = act(s, T0, { t: "motionAdd", id: "m2", kind: "unmod", proposer: null, totalSec: 600 });
    expect(motionOrder(s.motions)[0].id).toBe("m2");
    s = act(s, T0 + 10, { t: "motionVote", id: "m2", yes: 2, no: 3 });
    expect(s.motions.find((x) => x.id === "m2")!.status).toBe("failed");
    expect(s.mode).toBe("gsl");
    s = act(s, T0 + 20, { t: "motionVote", id: "m1", yes: 4, no: 1, caucusId: "cau1" });
    expect(s.result).toMatchObject({ passed: true, shown: true, yes: 4, needed: 3 });
    expect(s.mode).toBe("caucus");
    expect(s.caucus).toMatchObject({ id: "cau1", kind: "mod", topic: "Water", totalMs: 300_000, speakerMs: 60_000 });
    expect(s.caucus!.list.queue).toEqual([fr]);
    expect(caucusSpeakers(s, s.caucus!)).toEqual({ spoke: 0, max: 5 });

    // общий таймер идёт только вместе с оратором
    s = act(s, T0 + 100, { t: "next", list: "caucus", speechId: "cs1" });
    expect(s.result!.shown).toBe(false);
    s = act(s, T0 + 1000, { t: "timer", op: "start" });
    const { main, total } = activeClocks(s);
    expect(clockLeft(main!, T0 + 31_000)).toBe(30_000);
    expect(clockLeft(total!, T0 + 31_000)).toBe(270_000);
    s = act(s, T0 + 41_000, { t: "next", list: "caucus", speechId: "cs2" });
    expect(s.caucus!.clock.startedAt).toBeNull();
    expect(clockLeft(s.caucus!.clock, T0 + 99_000)).toBe(260_000);
    expect(s.speeches.find((x) => x.id === "cs1")).toMatchObject({ kind: "mod", caucusId: "cau1", topic: "Water", ms: 40_000 });

    // продление и конец
    s = act(s, T0 + 50_000, { t: "motionAdd", id: "m3", kind: "extend", proposer: null, totalSec: 120 });
    s = act(s, T0 + 51_000, { t: "motionVote", id: "m3", yes: 5, no: 0 });
    expect(s.caucus!.totalMs).toBe(420_000);
    expect(clockLeft(s.caucus!.clock, T0 + 51_000)).toBe(380_000);
    s = act(s, T0 + 60_000, { t: "caucusEnd" });
    expect(s.mode).toBe("gsl");
    expect(s.caucus!.ended).toBe(true);
  });

  it("принятый моушен снимает остальные ждущие", () => {
    let s = allPresent(session());
    s = act(s, T0, { t: "motionAdd", id: "a", kind: "unmod", proposer: null, totalSec: 600 });
    s = act(s, T0, { t: "motionAdd", id: "b", kind: "mod", proposer: null, totalSec: 600, speakerSec: 60 });
    s = act(s, T0 + 1, { t: "motionVote", id: "a", yes: 5, no: 0 });
    expect(s.motions.map((x) => x.status)).toEqual(["passed", "dropped"]);
    expect(activeClocks(s).main!.durationMs).toBe(600_000);
  });

  it("неверный moderated caucus не добавляется", () => {
    const s = session();
    expect(act(s, T0, { t: "motionAdd", id: "x", kind: "mod", proposer: null, totalSec: 30, speakerSec: 60 })).toBe(s);
    expect(act(s, T0, { t: "motionAdd", id: "x", kind: "unmod", proposer: null, totalSec: 0 })).toBe(s);
  });

  it("закрытие дебатов → голосование, перерыв со временем, внесение проекта", () => {
    let s = allPresent(session());
    s = act(s, T0, { t: "motionAdd", id: "d1", kind: "draft", proposer: byName(s, "Kenya"), topic: "DR 1.1" });
    s = act(s, T0 + 1, { t: "motionVote", id: "d1", yes: 3, no: 0 });
    expect(s.resolutions[0]).toMatchObject({ id: "d1", title: "DR 1.1", sponsors: "Kenya", status: "open" });
    s = act(s, T0 + 2, { t: "motionAdd", id: "p", kind: "suspend", proposer: null, totalSec: 900 });
    s = act(s, T0 + 3, { t: "motionVote", id: "p", yes: 3, no: 2 });
    expect(s.mode).toBe("suspended");
    expect(clockLeft(s.pause!, T0 + 60_003)).toBe(840_000);
    s = act(s, T0 + 4, { t: "mode", mode: "gsl" });
    s = act(s, T0 + 5, { t: "motionAdd", id: "c", kind: "close", proposer: null });
    s = act(s, T0 + 6, { t: "motionVote", id: "c", yes: 3, no: 2 });
    expect(s.mode).toBe("gsl");
    s = act(s, T0 + 7, { t: "motionAdd", id: "c2", kind: "close", proposer: null });
    s = act(s, T0 + 8, { t: "motionVote", id: "c2", yes: 4, no: 1 });
    expect(s.mode).toBe("voting");
  });
});

describe("голосование по резолюции", () => {
  it("present and voting не воздерживается, наблюдатель и отсутствующий не голосуют", () => {
    let s = session(["France", "China", "Germany", "Brazil", "Holy See"]);
    const [fr, cn, de, br, va] = s.delegations.map((d) => d.id);
    s = act(s, T0, { t: "attend", id: fr, attendance: "voting" });
    s = act(s, T0, { t: "attend", id: cn, attendance: "present" });
    s = act(s, T0, { t: "attend", id: de, attendance: "present" });
    s = act(s, T0, { t: "attend", id: va, attendance: "present" });
    expect(canVote(s.delegations[0], "abstain")).toBe(false);
    s = act(s, T0, { t: "resAdd", id: "r1", title: "DR 1" });
    const before = s;
    expect(act(s, T0, { t: "resVote", id: "r1", delegationId: fr, vote: "abstain" })).toBe(before);
    expect(act(s, T0, { t: "resVote", id: "r1", delegationId: br, vote: "yes" })).toBe(before);
    expect(act(s, T0, { t: "resVote", id: "r1", delegationId: va, vote: "yes" })).toBe(before);
    s = act(s, T0, { t: "resVote", id: "r1", delegationId: fr, vote: "yes" });
    s = act(s, T0, { t: "resVote", id: "r1", delegationId: cn, vote: "yes" });
    s = act(s, T0, { t: "resVote", id: "r1", delegationId: de, vote: "abstain" });
    // присутствуют 3 члена → нужно 2
    expect(resolutionTally(s, s.resolutions[0])).toMatchObject({ yes: 2, no: 0, abstain: 1, base: 3, needed: 2, passed: true });
    s = act(s, T0 + 1, { t: "resClose", id: "r1" });
    expect(s.resolutions[0].status).toBe("passed");
    expect(s.result).toMatchObject({ kind: "resolution", passed: true, abstain: 1 });
    // закрытую уже не меняют
    expect(act(s, T0, { t: "resVote", id: "r1", delegationId: cn, vote: "no" })).toBe(s);
  });

  it("большинство от голосовавших «за» и «против» и 2/3", () => {
    let s = allPresent(session(["A1", "A2", "A3", "A4", "A5", "A6"]));
    s = act(s, T0, { t: "settings", patch: { base: "voting" } });
    s = act(s, T0, { t: "resAdd", id: "r", title: "DR" });
    s = act(s, T0, { t: "resMode", id: "r", mode: "count" });
    s = act(s, T0, { t: "resCounts", id: "r", yes: 2, no: 1, abstain: 3 });
    expect(resolutionTally(s, s.resolutions[0])).toMatchObject({ base: 3, needed: 2, passed: true });
    s = act(s, T0, { t: "resMajority", id: "r", majority: "twoThirds" });
    s = act(s, T0, { t: "resCounts", id: "r", yes: 3, no: 2, abstain: 1 });
    expect(resolutionTally(s, s.resolutions[0])).toMatchObject({ base: 5, needed: 4, passed: false });
    s = act(s, T0, { t: "settings", patch: { base: "present" } });
    expect(resolutionTally(s, s.resolutions[0])).toMatchObject({ base: 6, needed: 4, passed: false });
  });

  it("смена на present and voting снимает «воздержался»", () => {
    let s = allPresent(session());
    const fr = byName(s, "France");
    s = act(s, T0, { t: "resAdd", id: "r", title: "DR" });
    s = act(s, T0, { t: "resVote", id: "r", delegationId: fr, vote: "abstain" });
    s = act(s, T0, { t: "attend", id: fr, attendance: "voting" });
    expect(s.resolutions[0].votes[fr]).toBeUndefined();
  });
});

describe("статистика, экспорт, журнал", () => {
  function played() {
    let s = allPresent(session());
    const [fr, cn, de] = s.delegations.map((d) => d.id);
    for (const d of [fr, cn, de, fr]) s = act(s, T0, { t: "queueAdd", list: "gsl", delegationId: d });
    s = act(s, T0, { t: "next", list: "gsl", speechId: "s1" });
    s = act(s, T0, { t: "timer", op: "start" });
    s = act(s, T0 + 80_000, { t: "next", list: "gsl", speechId: "s2" });
    s = act(s, T0 + 80_000, { t: "timer", op: "start" });
    s = act(s, T0 + 100_000, { t: "next", list: "gsl", speechId: "s3" });
    s = act(s, T0 + 100_000, { t: "queueAdd", list: "gsl", delegationId: fr });
    s = act(s, T0 + 100_000, { t: "floorEnd", list: "gsl" });
    s = act(s, T0 + 100_000, { t: "next", list: "gsl", speechId: "s4" });
    s = act(s, T0, { t: "score", speechId: "s1", score: 5, note: "Strong opening" });
    s = act(s, T0, { t: "score", speechId: "s2", score: 3 });
    s = act(s, T0, { t: "score", speechId: "s3", score: 4 });
    s = act(s, T0, { t: "log", id: "p1", kind: "order", delegationId: cn, text: "Speaker exceeded time" });
    s = act(s, T0, { t: "log", id: "p2", kind: "reply", delegationId: de });
    return { s, fr, cn, de };
  }

  it("статистика и порядок подсказки для наград", () => {
    const { s, fr, cn } = played();
    const st = delegationStats(s);
    expect(st[0]).toMatchObject({ id: fr, speeches: 2, ms: 80_000, avg: 5, scored: 1 });
    expect(st.find((r) => r.id === cn)).toMatchObject({ speeches: 1, ms: 20_000, avg: 3, points: 1 });
    expect(st.find((r) => r.name === "Germany")).toMatchObject({ avg: 4, replies: 1 });
    expect(st[1].name).toBe("Germany");
  });

  it("CSV и текст итогов", () => {
    const { s } = played();
    const csv = statsCsv(s);
    expect(csv.startsWith("\uFEFFPlace,Delegation")).toBe(true);
    expect(csv).toContain("1,France,FR,,Present,2,80,5,1,0,0,0,0");
    const withComma = act(s, T0, { t: "delAdd", items: [{ id: "q1", name: 'Korea, "North"' }] });
    expect(statsCsv(withComma)).toContain('"Korea, ""North"""');
    const text = summaryText(s, { time: () => "10:00", date: () => "1 января" });
    expect(text).toContain("UNSC");
    expect(text).toContain("Повестка: Climate security");
    expect(text).toContain("Point of order — China: Speaker exceeded time");
  });

  it("для проектора — без оценок и заметок", () => {
    const { s } = played();
    const p = publicView(s);
    expect(p.speeches.every((x) => x.score === null && x.note === "")).toBe(true);
    expect(s.speeches.find((x) => x.id === "s1")!.note).toBe("Strong opening");
  });

  it("переигрывание действий поверх свежего состояния детерминировано", () => {
    const base = allPresent(session());
    const fr = byName(base, "France");
    const actions: ChairAction[] = [
      { t: "queueAdd", list: "gsl", delegationId: fr, at: T0 + 1 },
      { t: "next", list: "gsl", speechId: "z1", at: T0 + 2 },
      { t: "motionAdd", id: "mm", kind: "unmod", proposer: fr, totalSec: 300, at: T0 + 3 },
      { t: "motionVote", id: "mm", yes: 5, no: 0, caucusId: "cc", at: T0 + 4 },
    ];
    expect(replay(base, actions)).toEqual(replay(base, actions));
    // сочеир успел добавить делегацию — действия чеира ложатся сверху
    const other = act(base, T0 + 1, { t: "delAdd", items: [{ id: "new1", name: "Japan" }] });
    const merged = replay(other, actions);
    expect(merged.delegations.map((d) => d.name)).toContain("Japan");
    expect(merged.mode).toBe("caucus");
    expect(merged.updatedAt).toBe(T0 + 4);
  });
});

describe("проверка данных и коды", () => {
  it("sanitize: правильное заседание проходит как есть, мусор — null", () => {
    let s = allPresent(session());
    s = act(s, T0, { t: "queueAdd", list: "gsl", delegationId: s.delegations[0].id });
    s = act(s, T0, { t: "next", list: "gsl", speechId: "x1" });
    s = act(s, T0, { t: "motionAdd", id: "mo", kind: "mod", proposer: null, totalSec: 600, speakerSec: 60, topic: "T" });
    s = act(s, T0, { t: "motionVote", id: "mo", yes: 5, no: 0 });
    s = act(s, T0, { t: "resAdd", id: "r", title: "DR" });
    expect(sanitizeSession(JSON.parse(JSON.stringify(s)))).toEqual(s);
    expect(sanitizeSession(null)).toBeNull();
    expect(sanitizeSession({ v: 2, committee: "x" })).toBeNull();
    expect(sanitizeSession("hello")).toBeNull();
    const dirty = sanitizeSession({ ...s, committee: "x".repeat(500), delegations: [...s.delegations, { id: "bad id!", name: "X" }, { id: "ok", name: "" }], gsl: { queue: ["nope", s.delegations[1].id] } });
    expect(dirty!.committee).toHaveLength(120);
    expect(dirty!.delegations).toHaveLength(5);
    expect(dirty!.gsl.queue).toEqual([s.delegations[1].id]);
  });

  it("коды заседаний и ссылка-приглашение", () => {
    expect(isChairCode("K7MPQ2")).toBe(true);
    expect(isChairCode("K7MPQ0")).toBe(false);
    expect(isChairCode("abcdef")).toBe(false);
    expect(parseChairInvite("https://unihelper.net/muns/chair/K7MPQ2?key=abcdefghijklmnopqrstuv")).toEqual({ code: "K7MPQ2", key: "abcdefghijklmnopqrstuv" });
    expect(parseChairInvite(" k7mpq2 ")).toEqual({ code: "K7MPQ2", key: null });
    expect(parseChairInvite("hello")).toBeNull();
  });

  it("делегации из текста и из списка ООН", () => {
    expect(parseDelegationList("France\nUSA, uk; Hogwarts\n\n")).toEqual(["France", "USA", "uk", "Hogwarts"]);
    const s = session(["usa", "UK", "Hogwarts", "france", "France"]);
    expect(s.delegations.map((d) => [d.name, d.iso])).toEqual([
      ["United States of America", "US"], ["United Kingdom", "GB"], ["Hogwarts", null], ["France", "FR"],
    ]);
  });
});

describe("список государств ООН", () => {
  it("193 члена, коды уникальны, P5 на месте", () => {
    expect(UN_MEMBERS).toHaveLength(193);
    expect(new Set(ALL_NATIONS.map((x) => x.iso)).size).toBe(ALL_NATIONS.length);
    expect(new Set(ALL_NATIONS.map((x) => x.name)).size).toBe(ALL_NATIONS.length);
    for (const iso of P5) expect(ALL_NATIONS.some((x) => x.iso === iso)).toBe(true);
  });

  it("поиск по названию, сокращению и другому языку", () => {
    expect(findNation("Russia")!.iso).toBe("RU");
    expect(findNation("Cote d'Ivoire")!.iso).toBe("CI");
    expect(findNation("US")!.iso).toBe("US");
    expect(findNation("Narnia")).toBeNull();
    expect(searchNations("uzb")[0].iso).toBe("UZ");
    expect(searchNations("korea").map((x) => x.iso).slice(0, 2).sort()).toEqual(["KP", "KR"]);
    expect(searchNations("герм", (iso) => (iso === "DE" ? "Германия" : null))[0].iso).toBe("DE");
  });

  it("clockRaw без старта не зависит от времени", () => {
    expect(clockRaw(newClock(5000), T0 + 1e9)).toBe(5000);
  });
});
