import { describe, expect, it } from "vitest";
import {
  CHAIR_V, DEFAULT_SCREEN, FLASH_MS, MOTION_RULES, activeClocks, clockEndsAt, displayStage, gridLayout, gridWindow, motionBatch, rollCallView, activeVoteOf, applyAction, canVote, caucusSpeakers, clockAdd, clockElapsed, clockLeft, clockOver, clockPause,
  clockRaw, clockRunning, clockStart, councilNeed, delegationStats, fmtClock, initials, isChairCode, motionOrder, motionProblem, motionTally,
  motionWarnings, newClock, newSession, nextCode, parseChairInvite, parseDelegationList, poiAllowed, publicView, quorumInfo, replay, replyOutOfOrder,
  resolutionCheck, rollOrder, rollState, sanitizeSession, signaturesNeeded, simpleMajority, sortStats, statsCsv, summaryText, twoThirds, voteTally,
  type ChairAction, type ChairActionBody, type ChairSession, type Motion,
} from "./munChair";
import { ALL_NATIONS, AU_MEMBERS, EU_MEMBERS, NATO_MEMBERS, P5, PRESETS, UN_MEMBERS, findNation, nationByIso, presetNations, searchNations } from "./munNations";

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
/** GSL: France на трибуне, таймер идёт с T0. */
function speaking(s = allPresent(session())) {
  const fr = byName(s, "France");
  s = act(s, T0, { t: "queueAdd", list: "gsl", delegationId: fr });
  s = act(s, T0, { t: "next", list: "gsl", speechId: "a" });
  return act(s, T0, { t: "timer", op: "start" });
}

describe("большинства и кворум", () => {
  it("простое большинство, 2/3 и Совет Безопасности", () => {
    expect(simpleMajority(0)).toBe(0);
    expect(simpleMajority(15)).toBe(8);
    expect(simpleMajority(16)).toBe(9);
    expect(twoThirds(9)).toBe(6);
    expect(twoThirds(10)).toBe(7);
    expect(twoThirds(15)).toBe(10);
    expect(councilNeed(15)).toBe(9);
    expect(councilNeed(10)).toBe(6);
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

describe("делегации и наборы", () => {
  it("наборы: ЕС 27, НАТО 32, Африканский союз 55, ГА 193, СБ — P5 и 10 на выбор", () => {
    expect(EU_MEMBERS).toHaveLength(27);
    expect(NATO_MEMBERS).toHaveLength(32);
    expect(AU_MEMBERS).toHaveLength(55);
    for (const list of [EU_MEMBERS, NATO_MEMBERS, AU_MEMBERS]) expect(new Set(list).size).toBe(list.length);
    const count = (pid: (typeof PRESETS)[number]["id"]) => presetNations(pid).length;
    expect(count("eu")).toBe(27);
    expect(count("nato")).toBe(32);
    expect(count("au")).toBe(55);
    expect(count("ga")).toBe(193);
    expect(count("unsc")).toBe(5);
    expect(PRESETS.find((p) => p.id === "unsc")).toMatchObject({ pick: 10, council: true });
    // состав: без ошибок в кодах, члены ЕС не вне ЕС и т. п.
    expect(presetNations("eu").map((x) => x.iso)).not.toContain("GB");
    expect(NATO_MEMBERS).toContain("SE");
    expect(NATO_MEMBERS).toContain("FI");
    expect(AU_MEMBERS).toContain("MA");
    expect(nationByIso("EH")!.name).toBe("Sahrawi Arab Democratic Republic");
    expect(findNation("Western Sahara")!.iso).toBe("EH");
  });

  it("своя делегация — без флага, с инициалами; правка названия", () => {
    let s = session(["France", "Winston Churchill", "Hogwarts"]);
    const wc = byName(s, "Winston Churchill");
    expect(s.delegations.map((d) => d.iso)).toEqual(["FR", null, null]);
    expect(initials("Winston Churchill")).toBe("WC");
    expect(initials("Hogwarts")).toBe("HO");
    s = act(s, T0, { t: "delEdit", id: wc, name: "Sir Winston Churchill" });
    expect(s.delegations.find((d) => d.id === wc)!.name).toBe("Sir Winston Churchill");
    // одинаковых названий быть не может
    expect(act(s, T0, { t: "delEdit", id: wc, name: "france" })).toBe(s);
    s = act(s, T0, { t: "delObserver", id: wc, observer: true });
    expect(quorumInfo(s).members).toBe(2);
  });

  it("сессия из наборов с флагами: структура делегаций сохраняется", () => {
    const s = newSession({ committee: "SC", delegations: [{ name: "France", iso: "FR" }, { name: "Narnia", iso: null, observer: true }], council: true }, T0, id);
    expect(s.settings.council).toBe(true);
    expect(s.delegations.map((d) => [d.name, d.iso, d.observer])).toEqual([["France", "FR", false], ["Narnia", null, true]]);
    expect(s.settings.speechSec).toBe(60);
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

  it("продление добавляет время и к идущему таймеру; +15 с на пульте", () => {
    const c = clockAdd(clockStart(newClock(60_000), T0), 30_000);
    expect(clockLeft(c, T0 + 10_000)).toBe(80_000);
    expect(c.durationMs).toBe(90_000);
    const s = act(speaking(), T0 + 50_000, { t: "timerAdd", ms: 15_000 });
    expect(clockLeft(s.gsl.clock, T0 + 50_000)).toBe(25_000);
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
    expect(s.gsl.clock.durationMs).toBe(60_000);
  });

  it("автопереход на двух устройствах не пропускает оратора (ifFloor)", () => {
    let s = allPresent(session());
    const [fr, cn, de] = s.delegations.map((d) => d.id);
    for (const d of [fr, cn, de]) s = act(s, T0, { t: "queueAdd", list: "gsl", delegationId: d });
    s = act(s, T0, { t: "next", list: "gsl", speechId: "n1", ifFloor: null });
    const chair = act(s, T0 + 62_000, { t: "next", list: "gsl", speechId: "n2", ifFloor: "n1" });
    const both = act(chair, T0 + 62_100, { t: "next", list: "gsl", speechId: "n3", ifFloor: "n1" });
    expect(both).toBe(chair);
    expect(both.gsl.floor!.delegationId).toBe(cn);
  });

  it("автостарт: «Следующий» сразу запускает таймер", () => {
    let s = act(allPresent(session()), T0, { t: "settings", patch: { autoStart: true } });
    s = act(s, T0, { t: "queueAdd", list: "gsl", delegationId: byName(s, "Kenya") });
    s = act(s, T0 + 5, { t: "next", list: "gsl", speechId: "k1" });
    expect(s.gsl.clock.startedAt).toBe(T0 + 5);
  });

  it("перестановка очереди перетаскиванием", () => {
    let s = allPresent(session());
    const ids = s.delegations.map((d) => d.id);
    for (const d of ids) s = act(s, T0, { t: "queueAdd", list: "gsl", delegationId: d });
    s = act(s, T0, { t: "queueMoveTo", list: "gsl", from: 4, to: 0 });
    expect(s.gsl.queue).toEqual([ids[4], ids[0], ids[1], ids[2], ids[3]]);
    expect(act(s, T0, { t: "queueMoveTo", list: "gsl", from: 0, to: 9 })).toBe(s);
  });

  it("уступка времени: другой делегации — остаток, на вопросы — та же делегация без новой записи", () => {
    const s = speaking();
    const fr = byName(s, "France");
    const de = byName(s, "Germany");
    const y = act(s, T0 + 20_000, { t: "yield", to: "delegation", delegationId: de, speechId: "b" });
    expect(y.gsl.floor).toMatchObject({ delegationId: de, kind: "yield", from: fr, speechId: "b" });
    expect(clockLeft(y.gsl.clock, T0 + 20_000)).toBe(40_000);
    expect(y.gsl.clock.startedAt).toBe(T0 + 20_000);
    expect(y.speeches.find((x) => x.id === "a")!.ms).toBe(20_000);
    // второй раз уступить нельзя
    expect(act(y, T0 + 21_000, { t: "yield", to: "chair" })).toBe(y);

    const q = act(s, T0 + 30_000, { t: "yield", to: "questions" });
    expect(q.gsl.floor).toMatchObject({ delegationId: fr, kind: "questions", speechId: null, pois: 0 });
    expect(clockLeft(q.gsl.clock, T0 + 30_000)).toBe(30_000);
    expect(q.speeches).toHaveLength(1);

    const c = act(s, T0 + 20_000, { t: "yield", to: "chair" });
    expect(c.gsl.floor).toBeNull();
    expect(c.log.at(-1)!.text).toContain("председателю");
  });
});

describe("вопросы к оратору (points of information)", () => {
  it("в GSL вопросы — только после уступки времени на вопросы", () => {
    const s = speaking();
    const de = byName(s, "Germany");
    expect(poiAllowed(s)).toBe(false);
    expect(act(s, T0 + 5000, { t: "poiAsk", id: "q0", delegationId: de })).toBe(s);
    // и в журнал вопрос руками не записать
    expect(act(s, T0, { t: "log", id: "q0", kind: "information", delegationId: de })).toBe(s);
  });

  it("вопрос ставит таймер оратора на паузу, ответ — снова запускает; лимит вопросов; статистика", () => {
    let s = act(speaking(), T0, { t: "settings", patch: { poiSec: 20 } });
    const fr = byName(s, "France");
    const de = byName(s, "Germany");
    const cn = byName(s, "China");
    s = act(s, T0 + 30_000, { t: "yield", to: "questions", max: 2 });
    expect(poiAllowed(s)).toBe(true);
    s = act(s, T0 + 31_000, { t: "poiAsk", id: "q1", delegationId: de });
    expect(s.gsl.floor).toMatchObject({ asking: true, asker: de, pois: 1 });
    expect(clockRunning(s.gsl.clock)).toBe(false);
    expect(clockLeft(s.gsl.aux!, T0 + 41_000)).toBe(10_000);
    // пока идёт вопрос, второй не задать; себе — нельзя
    expect(poiAllowed(s)).toBe(false);
    s = act(s, T0 + 45_000, { t: "poiAnswer" });
    expect(s.gsl.floor).toMatchObject({ asking: false, asker: null });
    expect(s.gsl.aux).toBeNull();
    // время на вопрос не съело время оратора: осталось 29 с
    expect(clockLeft(s.gsl.clock, T0 + 45_000)).toBe(29_000);
    expect(act(s, T0 + 46_000, { t: "poiAsk", id: "q2", delegationId: fr })).toBe(s);
    s = act(s, T0 + 46_000, { t: "poiAsk", id: "q2", delegationId: cn });
    s = act(s, T0 + 50_000, { t: "poiAnswer" });
    expect(poiAllowed(s)).toBe(false);
    const st = delegationStats(s);
    expect(st.find((r) => r.id === de)!.pois).toBe(1);
    expect(st.find((r) => r.id === fr)!.poisAnswered).toBe(2);
  });

  it("в moderated caucus вопросы разрешены", () => {
    let s = allPresent(session());
    s = act(s, T0, { t: "motionAdd", id: "m", kind: "mod", proposer: byName(s, "Kenya"), totalSec: 300, speakerSec: 60, topic: "T" });
    s = act(s, T0, { t: "motionVote", id: "m", yes: 5, no: 0 });
    s = act(s, T0, { t: "next", list: "caucus", speechId: "c1" });
    expect(poiAllowed(s)).toBe(true);
    s = act(s, T0, { t: "poiAsk", id: "q", delegationId: byName(s, "China") });
    expect(s.caucus!.list.floor!.pois).toBe(1);
  });
});

describe("кокусы", () => {
  it("автор moderated caucus первым или последним", () => {
    let s = allPresent(session());
    const [fr, cn, de] = s.delegations.map((d) => d.id);
    s = act(s, T0, { t: "motionAdd", id: "m", kind: "mod", proposer: fr, totalSec: 600, speakerSec: 60, topic: "T", proposerPos: "last" });
    s = act(s, T0, { t: "motionVote", id: "m", yes: 5, no: 0 });
    expect(s.caucus!.list.queue).toEqual([fr]);
    s = act(s, T0, { t: "queueAdd", list: "caucus", delegationId: cn });
    s = act(s, T0, { t: "queueAdd", list: "caucus", delegationId: de });
    expect(s.caucus!.list.queue).toEqual([cn, de, fr]);

    let f = allPresent(session());
    const [ffr, fcn] = f.delegations.map((d) => d.id);
    f = act(f, T0, { t: "motionAdd", id: "m", kind: "mod", proposer: ffr, totalSec: 600, speakerSec: 60, topic: "T", proposerPos: "first" });
    f = act(f, T0, { t: "motionVote", id: "m", yes: 5, no: 0 });
    f = act(f, T0, { t: "queueAdd", list: "caucus", delegationId: fcn });
    expect(f.caucus!.list.queue).toEqual([ffr, fcn]);
  });

  it("consultation of the whole — до 15 минут и без списка ораторов", () => {
    let s = allPresent(session());
    expect(motionProblem(s, "consult", 20 * 60, 0, null)).toContain("15");
    expect(act(s, T0, { t: "motionAdd", id: "x", kind: "consult", proposer: null, totalSec: 1200 })).toBe(s);
    s = act(s, T0, { t: "motionAdd", id: "c", kind: "consult", proposer: null, totalSec: 600, topic: "Funding" });
    s = act(s, T0, { t: "motionVote", id: "c", yes: 5, no: 0 });
    expect(s.caucus).toMatchObject({ kind: "consult", topic: "Funding", totalMs: 600_000 });
    expect(activeClocks(s)).toMatchObject({ list: null, total: null });
    expect(act(s, T0, { t: "queueAdd", list: "caucus", delegationId: s.delegations[0].id })).toBe(s);
  });

  it("продление решением председателя и подсказки к длительности", () => {
    let s = allPresent(session());
    s = act(s, T0, { t: "motionAdd", id: "u", kind: "unmod", proposer: null, totalSec: 300 });
    s = act(s, T0, { t: "motionVote", id: "u", yes: 5, no: 0 });
    s = act(s, T0, { t: "timer", op: "start" });
    s = act(s, T0 + 400_000, { t: "caucusExtend", sec: 120 });
    // перебор не съедает продление
    expect(clockLeft(s.caucus!.clock, T0 + 400_000)).toBe(120_000);
    expect(s.caucus!.extended).toBe(1);
    expect(motionWarnings("unmod", 25 * 60, 0)).toHaveLength(1);
    expect(motionWarnings("mod", 10 * 60, 60)).toHaveLength(0);
    expect(motionWarnings("mod", 30 * 60, 200).length).toBeGreaterThan(1);
  });
});

describe("моушены", () => {
  const m = (over: Partial<Motion>): Motion => ({
    id: id(), kind: "mod", proposer: null, totalSec: 600, speakerSec: 60, topic: "", refId: null, proposerPos: "none", at: T0, status: "pending", yes: null, no: null, needed: null, decidedAt: null, ...over,
  });

  it("порядок: сначала самые разрушительные, у кокусов — длиннее раньше", () => {
    const list = [
      m({ id: "mod10x60", kind: "mod", totalSec: 600, speakerSec: 60 }),
      m({ id: "mod10x90", kind: "mod", totalSec: 600, speakerSec: 90, at: T0 + 5 }),
      m({ id: "mod15", kind: "mod", totalSec: 900, speakerSec: 60 }),
      m({ id: "unmod5", kind: "unmod", totalSec: 300 }),
      m({ id: "unmod10", kind: "unmod", totalSec: 600 }),
      m({ id: "consult", kind: "consult", totalSec: 600 }),
      m({ id: "close", kind: "close", totalSec: 0 }),
      m({ id: "adj", kind: "adjourn", totalSec: 0 }),
      m({ id: "st", kind: "speakingTime", totalSec: 0 }),
      m({ id: "am", kind: "amendment", totalSec: 0 }),
      m({ id: "old", kind: "unmod", totalSec: 600, status: "failed" }),
    ];
    expect(motionOrder(list).map((x) => x.id)).toEqual(["adj", "close", "am", "unmod10", "unmod5", "consult", "mod15", "mod10x90", "mod10x60", "st"]);
  });

  it("таблица: у каждого моушена порядок и большинство; закрытие дебатов — 2/3", () => {
    const ranks = Object.values(MOTION_RULES).map((r) => r.rank);
    expect(new Set(ranks).size).toBe(ranks.length);
    expect(MOTION_RULES.close.majority).toBe("twoThirds");
    expect(MOTION_RULES.mod.majority).toBe("simple");
    const s = allPresent(session(["France", "China", "Germany", "Brazil", "Kenya", "Japan", "Chile", "Peru", "Ghana"]));
    expect(motionTally(s, "close", 5, 4)).toMatchObject({ base: 9, needed: 6, passed: false });
    expect(motionTally(s, "close", 6, 3).passed).toBe(true);
    expect(motionTally(s, "mod", 5, 4)).toMatchObject({ needed: 5, passed: true });
  });

  it("голосуются строго по порядку; принятый moderated caucus запускается, остальные снимаются", () => {
    let s = allPresent(session());
    const fr = byName(s, "France");
    s = act(s, T0, { t: "motionAdd", id: "m1", kind: "mod", proposer: fr, totalSec: 300, speakerSec: 60, topic: "Water" });
    s = act(s, T0, { t: "motionAdd", id: "m2", kind: "unmod", proposer: null, totalSec: 600 });
    expect(motionOrder(s.motions)[0].id).toBe("m2");
    // m1 раньше m2 голосовать нельзя
    expect(act(s, T0 + 5, { t: "motionVote", id: "m1", yes: 5, no: 0 })).toBe(s);
    s = act(s, T0 + 5, { t: "motionFloor", id: "m2" });
    expect(s.floorMotion).toBe("m2");
    s = act(s, T0 + 10, { t: "motionVote", id: "m2", yes: 2, no: 3 });
    expect(s.floorMotion).toBeNull();
    expect(s.motions.find((x) => x.id === "m2")!.status).toBe("failed");
    expect(s.mode).toBe("gsl");
    s = act(s, T0 + 20, { t: "motionVote", id: "m1", yes: 4, no: 1, caucusId: "cau1" });
    expect(s.result).toMatchObject({ passed: true, shown: true, yes: 4, needed: 3 });
    expect(s.mode).toBe("caucus");
    expect(s.caucus).toMatchObject({ id: "cau1", kind: "mod", topic: "Water", totalMs: 300_000, speakerMs: 60_000 });
    expect(s.caucus!.list.queue).toEqual([fr]);
    expect(caucusSpeakers(s, s.caucus!)).toEqual({ spoke: 0, max: 5 });
    // голосования по моушенам — в истории
    expect(s.votes.filter((v) => v.subject === "motion").map((v) => v.result!.passed)).toEqual([false, true]);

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

  it("принятый моушен снимает остальные ждущие; если не прошёл ни один — обратно к GSL", () => {
    let s = allPresent(session());
    s = act(s, T0, { t: "motionAdd", id: "a", kind: "unmod", proposer: null, totalSec: 600 });
    s = act(s, T0, { t: "motionAdd", id: "b", kind: "mod", proposer: null, totalSec: 600, speakerSec: 60 });
    const passed = act(s, T0 + 1, { t: "motionVote", id: "a", yes: 5, no: 0 });
    expect(passed.motions.map((x) => x.status)).toEqual(["passed", "dropped"]);
    expect(activeClocks(passed).main!.durationMs).toBe(600_000);

    let failed = act(s, T0 + 1, { t: "motionVote", id: "a", yes: 1, no: 4 });
    failed = act(failed, T0 + 2, { t: "motionVote", id: "b", yes: 1, no: 4 });
    expect(failed.mode).toBe("gsl");
    expect(failed.log.at(-1)!.text).toContain("General Speakers' List");
  });

  it("не по порядку (dilatory) и отозванный моушен не голосуются", () => {
    let s = allPresent(session());
    s = act(s, T0, { t: "motionAdd", id: "a", kind: "adjourn", proposer: null });
    s = act(s, T0, { t: "motionAdd", id: "b", kind: "unmod", proposer: null, totalSec: 300 });
    s = act(s, T0, { t: "motionRule", id: "a" });
    expect(s.motions[0].status).toBe("ruled");
    expect(motionOrder(s.motions)[0].id).toBe("b");
  });

  it("неверный moderated caucus не добавляется", () => {
    const s = session();
    expect(act(s, T0, { t: "motionAdd", id: "x", kind: "mod", proposer: null, totalSec: 30, speakerSec: 60 })).toBe(s);
    expect(act(s, T0, { t: "motionAdd", id: "x", kind: "unmod", proposer: null, totalSec: 0 })).toBe(s);
    expect(act(s, T0, { t: "motionAdd", id: "x", kind: "extend", proposer: null, totalSec: 60 })).toBe(s);
  });

  it("закрытие дебатов → голосование, перерыв со временем, внесение проекта", () => {
    let s = allPresent(session());
    s = act(s, T0, { t: "motionAdd", id: "d1", kind: "draft", proposer: byName(s, "Kenya"), topic: "DR 1.1" });
    s = act(s, T0 + 1, { t: "motionVote", id: "d1", yes: 3, no: 0 });
    expect(s.resolutions[0]).toMatchObject({ id: "d1", code: "DR 1.1", stage: "introduced", sponsors: [byName(s, "Kenya")] });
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

  it("Совет Безопасности: процедурное — 9 голосов из 15", () => {
    const names = [...UN_MEMBERS.filter((x) => P5.includes(x.iso)).map((x) => x.name), "Algeria", "Guyana", "Sierra Leone", "Slovenia", "Somalia", "Denmark", "Greece", "Pakistan", "Panama", "Republic of Korea"];
    let s = allPresent(newSession({ committee: "UNSC", delegations: names, council: true }, T0, id));
    expect(s.delegations).toHaveLength(15);
    expect(motionTally(s, "mod", 8, 7)).toMatchObject({ needed: 9, passed: false });
    expect(motionTally(s, "close", 9, 6).passed).toBe(true);
    s = act(s, T0, { t: "attend", id: s.delegations[14].id, attendance: "absent" });
    expect(motionTally(s, "mod", 9, 5)).toMatchObject({ needed: 9, passed: true });
  });
});

describe("голосования", () => {
  it("по существу: present and voting не воздерживается, наблюдатель и отсутствующий не голосуют", () => {
    let s = session(["France", "China", "Germany", "Brazil", "Holy See"]);
    const [fr, cn, de, br, va] = s.delegations.map((d) => d.id);
    s = act(s, T0, { t: "attend", id: fr, attendance: "voting" });
    s = act(s, T0, { t: "attend", id: cn, attendance: "present" });
    s = act(s, T0, { t: "attend", id: de, attendance: "present" });
    s = act(s, T0, { t: "attend", id: va, attendance: "present" });
    expect(canVote(s.delegations[0], "abstain")).toBe(false);
    expect(canVote(s.delegations[4], "yes")).toBe(false);
    expect(canVote(s.delegations[4], "yes", { type: "procedural" })).toBe(true);
    expect(canVote(s.delegations[1], "abstain", { type: "procedural" })).toBe(false);
    s = act(s, T0, { t: "voteOpen", id: "v1", subject: "other", title: "Agenda order", mode: "roll" });
    const before = s;
    expect(act(s, T0, { t: "voteCast", id: "v1", delegationId: fr, vote: "abstain" })).toBe(before);
    expect(act(s, T0, { t: "voteCast", id: "v1", delegationId: br, vote: "yes" })).toBe(before);
    expect(act(s, T0, { t: "voteCast", id: "v1", delegationId: va, vote: "yes" })).toBe(before);
    s = act(s, T0, { t: "voteCast", id: "v1", delegationId: fr, vote: "yes" });
    s = act(s, T0, { t: "voteCast", id: "v1", delegationId: cn, vote: "yes" });
    s = act(s, T0, { t: "voteCast", id: "v1", delegationId: de, vote: "abstain" });
    // присутствуют 3 члена → нужно 2
    expect(voteTally(s, activeVoteOf(s)!)).toMatchObject({ yes: 2, no: 0, abstain: 1, base: 3, needed: 2, passed: true });
    s = act(s, T0 + 1, { t: "voteClose", id: "v1" });
    expect(s.votes[0].status).toBe("closed");
    expect(s.activeVote).toBeNull();
    expect(s.result).toMatchObject({ kind: "vote", passed: true, abstain: 1 });
    // закрытое уже не меняют
    expect(act(s, T0, { t: "voteCast", id: "v1", delegationId: cn, vote: "no" })).toBe(s);
  });

  it("поимённо: по алфавиту, «pass» — второй круг, там только «за» или «против»", () => {
    let s = allPresent(session(["Kenya", "Brazil", "France", "Chile"]));
    const [ke, br, fr, cl] = s.delegations.map((d) => d.id);
    s = act(s, T0, { t: "voteOpen", id: "v", subject: "other", title: "X", mode: "roll" });
    const v = () => activeVoteOf(s)!;
    expect(rollOrder(s, v()).map((d) => d.name)).toEqual(["Brazil", "Chile", "France", "Kenya"]);
    expect(rollState(s, v())).toMatchObject({ round: 1, current: br });
    s = act(s, T0, { t: "voteCast", id: "v", delegationId: br, vote: "pass" });
    s = act(s, T0, { t: "voteCast", id: "v", delegationId: cl, vote: "yes" });
    s = act(s, T0, { t: "voteCast", id: "v", delegationId: fr, vote: "no" });
    expect(rollState(s, v())).toMatchObject({ round: 1, current: ke });
    s = act(s, T0, { t: "voteCast", id: "v", delegationId: ke, vote: "yes" });
    expect(rollState(s, v())).toMatchObject({ round: 2, current: br, passes: [br] });
    // во втором круге — только «за» или «против»
    expect(act(s, T0, { t: "voteCast", id: "v", delegationId: br, vote: "abstain" })).toBe(s);
    expect(act(s, T0, { t: "voteCast", id: "v", delegationId: br, vote: "pass" })).toBe(s);
    s = act(s, T0, { t: "voteCast", id: "v", delegationId: br, vote: "yes" });
    expect(rollState(s, v())).toMatchObject({ round: 0, current: null });
    expect(voteTally(s, v())).toMatchObject({ yes: 3, no: 1, passed: true });
    // в быстром подсчёте «pass» нет
    let c = act(allPresent(session()), T0, { t: "voteOpen", id: "c", subject: "other", title: "Y", mode: "count" });
    expect(act(c, T0, { t: "voteCast", id: "c", delegationId: c.delegations[0].id, vote: "pass" })).toBe(c);
    c = act(c, T0, { t: "voteCounts", id: "c", yes: 3, no: 1, abstain: 1 });
    expect(voteTally(c, activeVoteOf(c)!)).toMatchObject({ yes: 3, no: 1, abstain: 1, base: 5, needed: 3, passed: true });
  });

  it("процедурное: без воздержавшихся; одно открытое голосование за раз; отмена", () => {
    let s = allPresent(session());
    s = act(s, T0, { t: "voteOpen", id: "p", subject: "other", title: "Order", type: "procedural" });
    expect(act(s, T0, { t: "voteOpen", id: "q", subject: "other", title: "Other" })).toBe(s);
    s = act(s, T0, { t: "voteCounts", id: "p", yes: 2, no: 2, abstain: 1 });
    expect(activeVoteOf(s)!.counts.abstain).toBe(0);
    s = act(s, T0, { t: "voteCancel", id: "p" });
    expect(s.votes).toHaveLength(0);
    expect(s.activeVote).toBeNull();
  });

  it("большинство от голосовавших «за» и «против» и 2/3", () => {
    let s = allPresent(session(["A1", "A2", "A3", "A4", "A5", "A6"]));
    s = act(s, T0, { t: "settings", patch: { base: "voting" } });
    s = act(s, T0, { t: "voteOpen", id: "r", subject: "other", title: "DR", mode: "count" });
    s = act(s, T0, { t: "voteCounts", id: "r", yes: 2, no: 1, abstain: 3 });
    expect(voteTally(s, activeVoteOf(s)!)).toMatchObject({ base: 3, needed: 2, passed: true });
    s = act(s, T0, { t: "voteMajority", id: "r", majority: "twoThirds" });
    s = act(s, T0, { t: "voteCounts", id: "r", yes: 3, no: 2, abstain: 1 });
    expect(voteTally(s, activeVoteOf(s)!)).toMatchObject({ base: 5, needed: 4, passed: false });
    s = act(s, T0, { t: "settings", patch: { base: "present" } });
    expect(voteTally(s, activeVoteOf(s)!)).toMatchObject({ base: 6, needed: 4, passed: false });
  });

  it("смена на present and voting снимает «воздержался»", () => {
    let s = allPresent(session());
    const fr = byName(s, "France");
    s = act(s, T0, { t: "voteOpen", id: "r", subject: "other", title: "DR", mode: "roll" });
    s = act(s, T0, { t: "voteCast", id: "r", delegationId: fr, vote: "abstain" });
    s = act(s, T0, { t: "attend", id: fr, attendance: "voting" });
    expect(activeVoteOf(s)!.votes[fr]).toBeUndefined();
  });

  it("Совет Безопасности: «против» постоянного члена — вето", () => {
    const names = ["China", "France", "Russia", "United Kingdom", "United States", "Algeria", "Guyana", "Sierra Leone", "Slovenia", "Somalia", "Denmark", "Greece", "Pakistan", "Panama", "Republic of Korea"];
    let s = allPresent(newSession({ committee: "UNSC", delegations: names, council: true }, T0, id));
    s = act(s, T0, { t: "voteOpen", id: "v", subject: "other", title: "S/RES", mode: "roll" });
    for (const d of s.delegations) s = act(s, T0, { t: "voteCast", id: "v", delegationId: d.id, vote: d.iso === "RU" ? "no" : "yes" });
    expect(voteTally(s, activeVoteOf(s)!)).toMatchObject({ yes: 14, no: 1, needed: 9, veto: true, passed: false });
    s = act(s, T0, { t: "voteClose", id: "v" });
    expect(s.result).toMatchObject({ veto: true, passed: false });
    expect(s.log.at(-1)!.text).toContain("Russian Federation");
  });
});

describe("документы: рабочие документы, проекты, поправки", () => {
  it("порог подписей — четверть комитета, авторов 2–3", () => {
    let s = allPresent(session(["A1", "A2", "A3", "A4", "A5", "A6", "A7", "A8", "A9", "A10"]));
    const ids = s.delegations.map((d) => d.id);
    expect(signaturesNeeded(s)).toBe(3);
    s = act(s, T0, { t: "resAdd", id: "w", stage: "wp", title: "Water security", sponsors: [ids[0]] });
    expect(s.resolutions[0].code).toBe("WP 1");
    const r = () => s.resolutions[0];
    expect(resolutionCheck(s, r())).toMatchObject({ sponsors: 1, signed: 1, needed: 3, ok: false });
    // без порога в проект не переводится
    expect(act(s, T0, { t: "resStage", id: "w", stage: "draft" })).toBe(s);
    s = act(s, T0, { t: "resSign", id: "w", delegationId: ids[1], role: "sponsor" });
    s = act(s, T0, { t: "resSign", id: "w", delegationId: ids[2], role: "signatory" });
    expect(resolutionCheck(s, r())).toMatchObject({ sponsors: 2, signed: 3, ok: true });
    // автор не бывает одновременно подписавшим
    s = act(s, T0, { t: "resSign", id: "w", delegationId: ids[2], role: "sponsor" });
    s = act(s, T0, { t: "resSign", id: "w", delegationId: ids[3], role: "sponsor" });
    expect(r().signatories).toEqual([]);
    expect(resolutionCheck(s, r()).problems.join(" ")).toContain("не больше 3");
    s = act(s, T0, { t: "resSign", id: "w", delegationId: ids[3], role: "signatory" });
    s = act(s, T0, { t: "resStage", id: "w", stage: "draft" });
    expect(r()).toMatchObject({ stage: "draft", code: "DR 1.1" });
    expect(nextCode(s, "draft")).toBe("DR 1.2");
    // настраиваемый порог
    s = act(s, T0, { t: "settings", patch: { signPct: 50 } });
    expect(signaturesNeeded(s)).toBe(5);
  });

  it("моушен внести проект → обсуждение → поимённое голосование → принят", () => {
    let s = allPresent(session());
    const [fr, cn] = s.delegations.map((d) => d.id);
    s = act(s, T0, { t: "resAdd", id: "r", stage: "draft", sponsors: [fr, cn] });
    s = act(s, T0, { t: "motionAdd", id: "m", kind: "draft", proposer: fr, refId: "r" });
    s = act(s, T0, { t: "motionVote", id: "m", yes: 4, no: 1 });
    expect(s.resolutions[0].stage).toBe("introduced");
    s = act(s, T0, { t: "voteOpen", id: "v", subject: "resolution", refId: "r" });
    expect(s.resolutions[0]).toMatchObject({ stage: "voting", voteId: "v" });
    expect(activeVoteOf(s)).toMatchObject({ mode: "roll", type: "substantive", title: "DR 1.1" });
    for (const d of s.delegations) s = act(s, T0, { t: "voteCast", id: "v", delegationId: d.id, vote: d.id === cn ? "no" : "yes" });
    s = act(s, T0, { t: "voteClose", id: "v" });
    expect(s.resolutions[0].stage).toBe("passed");
    // переголосовать
    s = act(s, T0, { t: "voteReopen", id: "v" });
    expect(s.resolutions[0].stage).toBe("voting");
    expect(s.activeVote).toBe("v");
  });

  it("поправки: дружественная — сразу принята, недружественная — моушен, обсуждение, голосование", () => {
    let s = allPresent(session());
    const [fr, cn, de] = s.delegations.map((d) => d.id);
    s = act(s, T0, { t: "resAdd", id: "w", stage: "wp", title: "WP" });
    // к рабочему документу поправок нет
    expect(act(s, T0, { t: "amendAdd", id: "a0", resId: "w", text: "x", proposer: de, friendly: false })).toBe(s);
    s = act(s, T0, { t: "resAdd", id: "r", stage: "draft", sponsors: [fr, cn] });
    s = act(s, T0, { t: "resStage", id: "r", stage: "introduced" });
    s = act(s, T0, { t: "amendAdd", id: "a1", resId: "r", text: "Add clause 5", proposer: fr, friendly: true });
    expect(s.amendments[0]).toMatchObject({ code: "A1", stage: "accepted", friendly: true });
    s = act(s, T0, { t: "amendAdd", id: "a2", resId: "r", text: "Strike clause 2\n(b)", proposer: de, friendly: false });
    expect(s.amendments[1]).toMatchObject({ code: "A2", stage: "pending", text: "Strike clause 2\n(b)" });
    expect(motionProblem(s, "amendment", 0, 0, "a1")).not.toBeNull();
    s = act(s, T0, { t: "motionAdd", id: "m", kind: "amendment", proposer: de, refId: "a2" });
    s = act(s, T0, { t: "motionVote", id: "m", yes: 3, no: 2 });
    expect(s.amendments[1].stage).toBe("debate");
    s = act(s, T0, { t: "voteOpen", id: "va", subject: "amendment", refId: "a2", mode: "count" });
    expect(activeVoteOf(s)).toMatchObject({ type: "substantive", title: "DR 1.1 Amendment A2" });
    s = act(s, T0, { t: "voteCounts", id: "va", yes: 2, no: 3, abstain: 0 });
    s = act(s, T0, { t: "voteClose", id: "va" });
    expect(s.amendments[1].stage).toBe("failed");
    expect(delegationStats(s).find((r) => r.id === de)!.amendments).toBe(1);
    expect(delegationStats(s).find((r) => r.id === fr)!.sponsored).toBe(1);
  });
});

describe("right of reply", () => {
  it("предоставлено: свой таймер, выступление на паузе; ответ на ответ — не по порядку", () => {
    let s = speaking();
    const fr = byName(s, "France");
    const cn = byName(s, "China");
    s = act(s, T0 + 20_000, { t: "reply", id: "r1", delegationId: cn, against: fr, grant: true, sec: 30 });
    expect(s.reply).toMatchObject({ delegationId: cn, against: fr });
    expect(clockRunning(s.gsl.clock)).toBe(false);
    expect(activeClocks(s)).toMatchObject({ reply: true });
    s = act(s, T0 + 21_000, { t: "timer", op: "start" });
    s = act(s, T0 + 41_000, { t: "replyEnd" });
    expect(s.reply).toBeNull();
    expect(s.speeches.find((x) => x.id === "r1")).toMatchObject({ kind: "reply", ms: 20_000 });
    // Франция хочет ответить на ответ Китая — не по порядку
    expect(replyOutOfOrder(s, cn)).toBe(true);
    const bad = act(s, T0 + 50_000, { t: "reply", id: "r2", delegationId: fr, against: cn, grant: true });
    expect(bad.reply).toBeNull();
    expect(bad.log.at(-1)!.text).toContain("Не по порядку");
    // себе ответить нельзя; отказ — в журнал
    expect(act(s, T0, { t: "reply", id: "r3", delegationId: fr, against: fr, grant: true })).toBe(s);
    const denied = act(s, T0 + 60_000, { t: "reply", id: "r4", delegationId: fr, against: byName(s, "Kenya"), grant: false });
    expect(denied.log.at(-1)).toMatchObject({ kind: "reply", delegationId: fr });
    expect(delegationStats(s).find((r) => r.id === cn)!.replies).toBe(1);
  });
});

describe("перекличка по одной (для экрана зала)", () => {
  it("по алфавиту: кого вызывают, следующие, прогресс; отметка двигает дальше", () => {
    let s = session(["Kenya", "Brazil", "France", "Chile", "China"]);
    const id = (n: string) => byName(s, n);
    s = act(s, T0, { t: "rollStart" });
    let v = rollCallView(s)!;
    expect(v.tiles.map((x) => x.d.name)).toEqual(["Brazil", "Chile", "China", "France", "Kenya"]);
    expect(v).toMatchObject({ total: 5, done: 0, index: 1, finished: false });
    expect(v.current!.name).toBe("Brazil");
    expect(v.next.map((d) => d.name)).toEqual(["Chile", "China", "France"]);
    expect(v.tiles.every((x) => x.status === "pending")).toBe(true);
    s = act(s, T0, { t: "rollMark", id: id("Brazil"), attendance: "present" });
    s = act(s, T0, { t: "rollMark", id: id("Chile"), attendance: "voting" });
    v = rollCallView(s)!;
    expect(v).toMatchObject({ done: 2, index: 3 });
    expect(v.current!.name).toBe("China");
    expect(v.tiles.slice(0, 2).map((x) => x.status)).toEqual(["present", "voting"]);
    // пропустить China, отметить остальных — курсор возвращается к пропущенной
    s = act(s, T0, { t: "rollGoto", index: 3 });
    s = act(s, T0, { t: "rollMark", id: id("France"), attendance: "absent" });
    s = act(s, T0, { t: "rollMark", id: id("Kenya"), attendance: "present" });
    expect(rollCallView(s)!.current!.name).toBe("China");
    // отметка в списке (attend) тоже засчитывается
    s = act(s, T0, { t: "attend", id: id("China"), attendance: "present" });
    v = rollCallView(s)!;
    expect(v).toMatchObject({ finished: true, done: 5, index: 0, current: null });
    s = act(s, T0 + 9, { t: "rollEnd", record: true });
    expect(s.rollCall).toBeNull();
    expect(s.rollAt).toBe(T0 + 9);
    expect(s.log.at(-1)!.kind).toBe("roll");
  });

  it("отметка не того, кого вызывают, не двигает; удаление и добавление делегаций; «все присутствуют»", () => {
    let s = act(session(["A1", "A2", "A3", "A4"]), T0, { t: "rollStart" });
    s = act(s, T0, { t: "rollMark", id: byName(s, "A3"), attendance: "present" });
    expect(rollCallView(s)!.current!.name).toBe("A1");
    s = act(s, T0, { t: "rollMark", id: byName(s, "A1"), attendance: "present" });
    expect(rollCallView(s)!.current!.name).toBe("A2");
    s = act(s, T0, { t: "delRemove", id: byName(s, "A1") });
    expect(rollCallView(s)!.current!.name).toBe("A2");
    s = act(s, T0, { t: "delAdd", items: [{ id: "zz", name: "A0" }] });
    expect(rollCallView(s)!.tiles.map((x) => x.d.name)).toEqual(["A2", "A3", "A4", "A0"]);
    s = act(s, T0, { t: "attendAll", attendance: "present" });
    expect(rollCallView(s)).toMatchObject({ finished: true, done: 4 });
    expect(act(session([]), T0, { t: "rollStart" }).rollCall).toBeNull();
  });
});

describe("экран зала", () => {
  it("что показывает экран на каждом этапе", () => {
    let s = allPresent(session());
    const [fr, cn, de] = s.delegations.map((d) => d.id);
    const kind = (x: ChairSession, now = T0) => displayStage(x, now).kind;
    expect(kind(s)).toBe("welcome");
    s = act(s, T0, { t: "queueAdd", list: "gsl", delegationId: fr });
    expect(displayStage(s, T0)).toMatchObject({ kind: "speech", list: "gsl" });
    s = act(s, T0, { t: "next", list: "gsl", speechId: "a" });
    expect(kind(s)).toBe("speech");
    // pending motion без оратора — список моушенов; моушен на голосовании — всегда
    s = act(s, T0, { t: "motionAdd", id: "m1", kind: "unmod", proposer: cn, totalSec: 300 });
    expect(kind(s)).toBe("speech");
    expect(kind(act(s, T0, { t: "floorEnd", list: "gsl" }))).toBe("motions");
    s = act(s, T0, { t: "motionFloor", id: "m1" });
    expect(kind(s)).toBe("motions");
    s = act(s, T0 + 1, { t: "motionVote", id: "m1", yes: 5, no: 0 });
    expect(displayStage(s, T0 + 1)).toMatchObject({ kind: "caucus", result: { passed: true } });
    s = act(s, T0 + 2, { t: "caucusEnd" });
    s = act(s, T0 + 3, { t: "reply", id: "r1", delegationId: cn, against: fr, grant: true });
    expect(kind(s)).toBe("reply");
    s = act(s, T0 + 4, { t: "replyEnd" });
    s = act(s, T0 + 5, { t: "rollStart" });
    expect(kind(s)).toBe("roll");
    s = act(s, T0 + 6, { t: "rollEnd" });
    s = act(s, T0 + 7, { t: "voteOpen", id: "v", subject: "other", title: "X", mode: "roll" });
    expect(kind(s)).toBe("vote");
    s = act(s, T0 + 8, { t: "voteCancel", id: "v" });
    s = act(s, T0 + 9, { t: "mode", mode: "voting" });
    expect(kind(s)).toBe("voting");
    s = act(s, T0 + 10, { t: "mode", mode: "suspended", ms: 600_000 });
    expect(kind(s)).toBe("suspended");
    expect(clockEndsAt(s.pause, T0 + 60_010)).toBe(T0 + 10 + 600_000);
    s = act(s, T0 + 11, { t: "mode", mode: "adjourned" });
    expect(kind(s)).toBe("adjourned");
    s = act(s, T0 + 12, { t: "mode", mode: "gsl" });
    s = act(s, T0 + 13, { t: "motionAdd", id: "m2", kind: "mod", proposer: de, totalSec: 600, speakerSec: 60, topic: "T" });
    s = act(s, T0 + 14, { t: "motionVote", id: "m2", yes: 5, no: 0 });
    expect(displayStage(s, T0 + 14)).toMatchObject({ kind: "speech", list: "caucus" });
  });

  it("объявление, затемнение, вспышки и документ на обсуждении", () => {
    let s = allPresent(session());
    const [fr, cn] = s.delegations.map((d) => d.id);
    s = act(s, T0, { t: "announce", text: "Lunch until 13:00" });
    expect(displayStage(s, T0)).toMatchObject({ kind: "welcome", banner: { text: "Lunch until 13:00", full: false } });
    s = act(s, T0, { t: "announce", text: "Lunch until 13:00", full: true });
    expect(displayStage(s, T0).kind).toBe("announcement");
    s = act(s, T0, { t: "screen", patch: { blackout: true } });
    expect(displayStage(s, T0)).toMatchObject({ kind: "blackout", banner: null, result: null });
    s = act(s, T0, { t: "screen", patch: { blackout: false, theme: "light", scale: "l", safe: true } });
    expect(s.screen).toMatchObject({ theme: "light", scale: "l", safe: true, blackout: false });
    s = act(s, T0, { t: "announceClear" });
    expect(s.screen.announce).toBeNull();
    expect(act(s, T0, { t: "announce", text: "   " })).toBe(s);
    // point of order — короткая вспышка
    s = act(s, T0 + 100, { t: "log", id: "p1", kind: "order", delegationId: fr });
    expect(displayStage(s, T0 + 100).flash).toMatchObject({ kind: "order", delegationId: fr });
    expect(displayStage(s, T0 + 100 + FLASH_MS).flash).toBeNull();
    // уступка председателю — тоже
    s = act(s, T0, { t: "queueAdd", list: "gsl", delegationId: cn });
    s = act(s, T0 + 200, { t: "next", list: "gsl", speechId: "c1" });
    s = act(s, T0 + 300, { t: "yield", to: "chair" });
    expect(displayStage(s, T0 + 400).flash).toMatchObject({ kind: "yieldChair", delegationId: cn });
    // документ: внесён — на экране, проголосован — убран
    s = act(s, T0, { t: "resAdd", id: "r", stage: "draft", sponsors: [fr, cn] });
    s = act(s, T0, { t: "resStage", id: "r", stage: "introduced" });
    expect(displayStage(s, T0).doc!.id).toBe("r");
    s = act(s, T0, { t: "screen", patch: { doc: null } });
    expect(s.screen.doc).toBeNull();
    s = act(s, T0, { t: "screen", patch: { doc: "r" } });
    s = act(s, T0, { t: "voteOpen", id: "v", subject: "resolution", refId: "r", mode: "count" });
    s = act(s, T0, { t: "voteCounts", id: "v", yes: 5, no: 0, abstain: 0 });
    s = act(s, T0, { t: "voteClose", id: "v" });
    expect(s.screen.doc).toBeNull();
    // на проектор попадает и экран — он публичный
    expect(publicView(s).screen).toEqual(s.screen);
  });

  it("моушены на экране: решённые в этом круге и ждущие по порядку", () => {
    let s = allPresent(session());
    s = act(s, T0, { t: "motionAdd", id: "a", kind: "unmod", proposer: null, totalSec: 600 });
    s = act(s, T0, { t: "motionAdd", id: "b", kind: "mod", proposer: null, totalSec: 600, speakerSec: 60 });
    s = act(s, T0, { t: "motionAdd", id: "c", kind: "close", proposer: null });
    s = act(s, T0 + 10, { t: "motionVote", id: "c", yes: 1, no: 4 });
    const b = motionBatch(s);
    expect(b.decided.map((m) => m.id)).toEqual(["c"]);
    expect(b.pending.map((m) => m.id)).toEqual(["a", "b"]);
    expect(motionBatch(act(s, T0 + 20, { t: "motionVote", id: "a", yes: 5, no: 0 })).pending).toEqual([]);
  });

  it("сетка делегаций: крупно в малых комитетах, страницами в больших", () => {
    expect(gridLayout(5)).toEqual({ cols: 2, rows: 3 });
    expect(gridLayout(15)).toEqual({ cols: 3, rows: 5 });
    expect(gridLayout(27)).toEqual({ cols: 5, rows: 6 });
    expect(gridLayout(193)).toEqual({ cols: 6, rows: 12 });
    expect(gridWindow(15, 7, 3, 5)).toEqual({ start: 0, end: 15 });
    expect(gridWindow(193, 0, 6, 12)).toEqual({ start: 0, end: 72 });
    // текущая строка — третьей сверху
    expect(gridWindow(193, 100, 6, 12)).toEqual({ start: 84, end: 156 });
    // в конце — последняя страница целиком
    expect(gridWindow(193, 192, 6, 12)).toEqual({ start: 126, end: 193 });
  });

  it("старое сохранение v2 без экрана получает значения по умолчанию, новое проходит как есть", () => {
    let s = allPresent(session());
    s = act(s, T0, { t: "rollStart" });
    s = act(s, T0, { t: "rollMark", id: s.delegations[1].id, attendance: "present" });
    s = act(s, T0, { t: "announce", text: "Break\n10 min", full: true });
    s = act(s, T0, { t: "log", id: "pp", kind: "privilege", delegationId: s.delegations[0].id });
    expect(sanitizeSession(JSON.parse(JSON.stringify(s)))).toEqual(s);
    const raw = JSON.parse(JSON.stringify(s));
    delete raw.screen;
    delete raw.rollCall;
    delete raw.flash;
    const old = sanitizeSession(raw)!;
    expect(old.screen).toEqual(DEFAULT_SCREEN);
    expect(old.rollCall).toBeNull();
    expect(old.flash).toBeNull();
    expect(old.v).toBe(CHAIR_V);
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
    s = act(s, T0, { t: "note", delegationId: fr, text: "Great diplomacy" });
    s = act(s, T0, { t: "award", delegationId: fr, award: "bd" });
    return { s, fr, cn, de };
  }

  it("статистика и порядок подсказки для наград; сортировка таблицы", () => {
    const { s, fr, cn } = played();
    const st = delegationStats(s);
    expect(st[0]).toMatchObject({ id: fr, speeches: 2, ms: 80_000, avg: 5, scored: 1, award: "bd" });
    expect(st.find((r) => r.id === cn)).toMatchObject({ speeches: 1, ms: 20_000, avg: 3, points: 1 });
    expect(st[1].name).toBe("Germany");
    expect(sortStats(st, "ms", -1)[0].id).toBe(fr);
    expect(sortStats(st, "name", 1).map((r) => r.name)).toEqual(["Brazil", "China", "France", "Germany", "Kenya"]);
    expect(sortStats(st, "points", -1)[0].id).toBe(cn);
  });

  it("CSV и текст итогов", () => {
    const { s } = played();
    const csv = statsCsv(s);
    expect(csv.startsWith("\uFEFFPlace,Delegation")).toBe(true);
    expect(csv).toContain("1,France,FR,,Present,2,80,5,1,0,0,0,0,0,0,0,0,0,Best Delegate,Great diplomacy");
    const withComma = act(s, T0, { t: "delAdd", items: [{ id: "q1", name: 'Korea, "North"' }] });
    expect(statsCsv(withComma)).toContain('"Korea, ""North"""');
    const text = summaryText(s, { time: () => "10:00", date: () => "1 января" });
    expect(text).toContain("UNSC");
    expect(text).toContain("Повестка: Climate security");
    expect(text).toContain("Point of order — China: Speaker exceeded time");
  });

  it("для проектора — без оценок, заметок и наград", () => {
    const { s } = played();
    const p = publicView(s);
    expect(p.speeches.every((x) => x.score === null && x.note === "")).toBe(true);
    expect(p.notes).toEqual({});
    expect(p.awards).toEqual({});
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

describe("проверка данных, версии и коды", () => {
  it("sanitize: правильное заседание проходит как есть, мусор — null", () => {
    let s = act(speaking(), T0, { t: "settings", patch: { poiSec: 15, council: false } });
    const [fr, cn, de] = s.delegations.map((d) => d.id);
    s = act(s, T0 + 10_000, { t: "yield", to: "questions", max: 3 });
    s = act(s, T0 + 11_000, { t: "poiAsk", id: "q1", delegationId: cn });
    s = act(s, T0, { t: "motionAdd", id: "mo", kind: "mod", proposer: fr, totalSec: 600, speakerSec: 60, topic: "T", proposerPos: "last" });
    s = act(s, T0, { t: "motionVote", id: "mo", yes: 5, no: 0 });
    s = act(s, T0, { t: "resAdd", id: "r", stage: "draft", title: "DR", sponsors: [fr, cn], signatories: [de] });
    s = act(s, T0, { t: "resStage", id: "r", stage: "introduced" });
    s = act(s, T0, { t: "amendAdd", id: "am", resId: "r", text: "Insert", proposer: de, friendly: false });
    s = act(s, T0, { t: "voteOpen", id: "v", subject: "resolution", refId: "r" });
    s = act(s, T0, { t: "voteCast", id: "v", delegationId: de, vote: "pass" });
    s = act(s, T0 + 20_000, { t: "reply", id: "rr", delegationId: de, against: fr, grant: true });
    s = act(s, T0, { t: "note", delegationId: cn, text: "Line 1\nLine 2" });
    s = act(s, T0, { t: "award", delegationId: cn, award: "hm" });
    expect(sanitizeSession(JSON.parse(JSON.stringify(s)))).toEqual(s);
    expect(sanitizeSession(null)).toBeNull();
    expect(sanitizeSession({ v: 3, committee: "x" })).toBeNull();
    expect(sanitizeSession("hello")).toBeNull();
    const dirty = sanitizeSession({ ...s, committee: "x".repeat(500), delegations: [...s.delegations, { id: "bad id!", name: "X" }, { id: "ok", name: "" }], gsl: { queue: ["nope", s.delegations[1].id] } });
    expect(dirty!.committee).toHaveLength(120);
    expect(dirty!.delegations).toHaveLength(5);
    expect(dirty!.gsl.queue).toEqual([s.delegations[1].id]);
  });

  it("старое заседание (v1) переводится в v2: голоса резолюций — в голосования, авторы — в делегации", () => {
    expect(CHAIR_V).toBe(2);
    const d = (i: string, name: string, iso: string | null) => ({ id: i, name, iso, observer: false, attendance: "present" });
    const clock = { durationMs: 90_000, startedAt: null, pausedLeft: 90_000 };
    const v1 = {
      v: 1, committee: "GA", agenda: "", conference: "", createdAt: T0, updatedAt: T0 + 9,
      settings: { speechSec: 90, sound: false, quorum: "third", base: "present", screenLang: "ru" },
      delegations: [d("fr", "France", "FR"), d("ke", "Kenya", "KE"), d("hw", "Hogwarts", null)],
      mode: "voting", gsl: { queue: ["ke"], floor: { delegationId: "fr", kind: "speech", speechId: "s1", from: null }, clock },
      caucus: null, pause: null, free: { durationMs: 60_000, startedAt: null, pausedLeft: 60_000 },
      motions: [{ id: "m1", kind: "mod", proposer: "fr", totalSec: 600, speakerSec: 60, topic: "T", at: T0, status: "passed", yes: 3, no: 0, needed: 2, decidedAt: T0 }],
      resolutions: [
        { id: "r1", title: "DR 1.1", sponsors: "France, kenya, Narnia", at: T0, mode: "roll", majority: "simple", votes: { fr: "yes", ke: "no" }, counts: { yes: 0, no: 0, abstain: 0 }, status: "passed", result: { yes: 2, no: 1, abstain: 0, base: 3, needed: 2, passed: true }, decidedAt: T0 + 5 },
        { id: "r2", title: "DR 1.2", sponsors: "", at: T0, mode: "count", majority: "twoThirds", votes: {}, counts: { yes: 2, no: 0, abstain: 1 }, status: "open", result: null, decidedAt: null },
        { id: "r3", title: "DR 1.3", sponsors: "Hogwarts", at: T0, mode: "roll", majority: "simple", votes: {}, counts: { yes: 0, no: 0, abstain: 0 }, status: "open", result: null, decidedAt: null },
      ],
      speeches: [{ id: "s1", delegationId: "fr", at: T0, ms: 0, kind: "gsl", caucusId: null, topic: "", score: 4, note: "ok" }],
      log: [{ id: "l1", at: T0, kind: "reply", delegationId: "ke", text: "" }],
      result: { kind: "resolution", refId: "r1", title: "DR 1.1", yes: 2, no: 1, abstain: 0, needed: 2, passed: true, at: T0 + 5, shown: true },
      rollAt: T0,
    };
    const s = sanitizeSession(v1)!;
    expect(s.v).toBe(2);
    expect(s.settings).toMatchObject({ speechSec: 90, sound: false, screenLang: "ru", signPct: 25, council: false });
    expect(s.gsl.floor).toMatchObject({ delegationId: "fr", pois: 0, asking: false });
    expect(s.resolutions.map((r) => [r.stage, r.sponsors, r.note])).toEqual([
      ["passed", ["fr", "ke"], "Narnia"],
      ["voting", [], ""],
      ["introduced", ["hw"], ""],
    ]);
    expect(s.votes.map((v) => [v.id, v.status, v.mode, v.majority])).toEqual([["vr1", "closed", "roll", "simple"], ["vr2", "open", "count", "twoThirds"]]);
    expect(s.activeVote).toBe("vr2");
    expect(s.result).toMatchObject({ kind: "vote", refId: "vr1", passed: true });
    expect(s.speeches[0].score).toBe(4);
    // дальше с ним работают как с новым
    const next = act(s, T0 + 100, { t: "voteClose", id: "vr2" });
    expect(next.resolutions[1].stage).toBe("passed");
    expect(sanitizeSession(JSON.parse(JSON.stringify(next)))).toEqual(next);
    // старые действия, которых больше нет, ничего не ломают
    expect(applyAction(s, { t: "resVote", id: "r2", delegationId: "fr", vote: "yes", at: T0 } as unknown as ChairAction)).toBe(s);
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

describe("«Старт» при пустой трибуне", () => {
  it("даёт слово первому в очереди и запускает таймер — зал видит, кто говорит", () => {
    let s = allPresent(session());
    const fr = byName(s, "France");
    const cn = byName(s, "China");
    s = act(s, T0, { t: "queueAdd", list: "gsl", delegationId: fr });
    s = act(s, T0, { t: "queueAdd", list: "gsl", delegationId: cn });
    s = act(s, T0 + 1000, { t: "timer", op: "start", speechId: "st1" });
    expect(s.gsl.floor?.delegationId).toBe(fr);
    expect(s.gsl.queue).toEqual([cn]);
    expect(clockRunning(s.gsl.clock)).toBe(true);
    expect(s.speeches.some((x) => x.id === "st1" && x.delegationId === fr)).toBe(true);
  });

  it("если кто-то уже на трибуне, очередь не трогает; без очереди — просто таймер", () => {
    let s = speaking();
    const before = s.gsl.queue.slice();
    s = act(s, T0 + 500, { t: "timer", op: "pause" });
    s = act(s, T0 + 900, { t: "timer", op: "start", speechId: "st2" });
    expect(s.gsl.floor?.delegationId).toBe(byName(s, "France"));
    expect(s.gsl.queue).toEqual(before);
    expect(s.speeches.some((x) => x.id === "st2")).toBe(false);

    let e = allPresent(session());
    e = act(e, T0, { t: "timer", op: "start", speechId: "st3" });
    expect(e.gsl.floor).toBeNull();
    expect(clockRunning(e.gsl.clock)).toBe(true);
  });
});
