import { describe, expect, it } from "vitest";
import {
  advance, clock, cleanSessions, elapsedMs, fmtMinutes, isWaiting, liveMinutes, MAX_SESSION_MIN, mergeSessions, nextFocus, pauseTimer, readTimer,
  remainingMs, resumeTimer, startTimer, stopTimer, studyStats, tashDay, weekStart, type StudySession,
} from "./studyTimer";

const MIN = 60_000;
// 29 декабря 2026, 10:00 по Ташкенту — вторник; неделя началась в понедельник 28-го.
const T0 = Date.parse("2026-12-29T05:00:00Z");

describe("секундомер", () => {
  it("идёт по моментам времени: пауза и продолжение без тиков", () => {
    let s = startTimer("stopwatch", "sat-math", T0);
    expect(elapsedMs(s, T0 + 10 * MIN)).toBe(10 * MIN);
    s = pauseTimer(s, T0 + 10 * MIN);
    expect(elapsedMs(s, T0 + 60 * MIN)).toBe(10 * MIN);
    s = resumeTimer(s, T0 + 60 * MIN);
    expect(elapsedMs(s, T0 + 65 * MIN)).toBe(15 * MIN);
    const out = stopTimer(s, T0 + 65 * MIN);
    expect(out).toEqual([{ id: `st-${T0.toString(36)}`, subject: "sat-math", start: new Date(T0).toISOString(), min: 15, mode: "stopwatch" }]);
  });
  it("меньше минуты — не записываем", () => {
    expect(stopTimer(startTimer("stopwatch", "ielts", T0), T0 + 40_000)).toEqual([]);
  });
  it("забытый секундомер останавливается сам через 6 часов", () => {
    const r = advance(startTimer("stopwatch", "school", T0), T0 + 30 * 3600_000);
    expect(r.state).toBeNull();
    expect(r.events).toEqual(["capped"]);
    expect(r.sessions[0].min).toBe(MAX_SESSION_MIN);
  });
});

describe("помидоро", () => {
  it("25/5 по умолчанию, свои длины — в пределах", () => {
    expect(startTimer("pomodoro", "essay", T0)).toMatchObject({ focusMin: 25, breakMin: 5, phase: "focus" });
    expect(startTimer("pomodoro", "essay", T0, { focusMin: 500, breakMin: 0 })).toMatchObject({ focusMin: 90, breakMin: 1 });
    expect(remainingMs(startTimer("pomodoro", "essay", T0, { focusMin: 50 }), T0 + 20 * MIN)).toBe(30 * MIN);
  });
  it("фокус закончился — сессия и перерыв с момента конца фокуса", () => {
    const s = startTimer("pomodoro", "ielts", T0);
    const r = advance(s, T0 + 27 * MIN);
    expect(r.events).toEqual(["focus_done"]);
    expect(r.sessions).toHaveLength(1);
    expect(r.sessions[0]).toMatchObject({ min: 25, subject: "ielts", mode: "pomodoro" });
    expect(r.state).toMatchObject({ phase: "break", rounds: 1, runningSince: T0 + 25 * MIN });
    expect(remainingMs(r.state!, T0 + 27 * MIN)).toBe(3 * MIN);
  });
  it("вернулись через час: фокус и перерыв прошли — ждём следующий помидор, без лишних сессий", () => {
    const r = advance(startTimer("pomodoro", "ielts", T0), T0 + 60 * MIN);
    expect(r.events).toEqual(["focus_done", "break_done"]);
    expect(r.sessions).toHaveLength(1);
    expect(isWaiting(r.state)).toBe(true);
    expect(advance(r.state, T0 + 600 * MIN).sessions).toEqual([]);
    const next = nextFocus(r.state!, T0 + 61 * MIN);
    expect(advance(next, T0 + 86 * MIN).sessions[0].id).toBe(`st-${(T0 + 61 * MIN).toString(36)}`);
  });
  it("одну и ту же фазу две вкладки посчитают одной сессией (один id)", () => {
    const s = startTimer("pomodoro", "ielts", T0);
    const a = advance(s, T0 + 26 * MIN).sessions;
    const b = advance(s, T0 + 29 * MIN).sessions;
    expect(mergeSessions(a, b)).toHaveLength(1);
  });
  it("остановили посреди фокуса — записываем прошедшее; в перерыве — ничего нового", () => {
    const s = startTimer("pomodoro", "sat-rw", T0);
    expect(stopTimer(s, T0 + 12 * MIN)[0].min).toBe(12);
    const inBreak = advance(s, T0 + 26 * MIN).state!;
    expect(stopTimer(inBreak, T0 + 27 * MIN)).toEqual([]);
  });
  it("пауза в фокусе не двигает конец", () => {
    let s = startTimer("pomodoro", "sat-rw", T0);
    s = pauseTimer(s, T0 + 10 * MIN);
    expect(advance(s, T0 + 90 * MIN).sessions).toEqual([]);
    s = resumeTimer(s, T0 + 90 * MIN);
    expect(advance(s, T0 + 104 * MIN).sessions).toEqual([]);
    expect(advance(s, T0 + 105 * MIN).sessions[0].min).toBe(25);
  });
  it("идущий фокус — в «сегодня», перерыв — нет", () => {
    const s = startTimer("pomodoro", "sat-rw", T0);
    expect(liveMinutes(s, T0 + 7.5 * MIN)).toBe(7);
    expect(liveMinutes(advance(s, T0 + 26 * MIN).state, T0 + 26 * MIN)).toBe(0);
    expect(liveMinutes(null, T0)).toBe(0);
  });
});

describe("хранилище", () => {
  it("таймер из localStorage — только целые поля", () => {
    const s = startTimer("pomodoro", "essay", T0);
    expect(readTimer(JSON.parse(JSON.stringify(s)))).toEqual(s);
    expect(readTimer({ ...s, subject: "math" })).toBeNull();
    expect(readTimer({ ...s, acc: -1 })).toBeNull();
    expect(readTimer("x")).toBeNull();
  });
  it("сессии: мусор отбрасываем, слияние по id, удалённые не возвращаются", () => {
    const a: StudySession = { id: "st-a", subject: "ielts", start: "2026-12-28T05:00:00.000Z", min: 30, mode: "pomodoro" };
    const b: StudySession = { id: "st-b", subject: "school", start: "2026-12-27T05:00:00.000Z", min: 20, mode: "stopwatch" };
    expect(cleanSessions([a, { ...b, min: 0 }, { ...b, subject: "x" }, null, "s"])).toEqual([a]);
    expect(mergeSessions([a], [b, a]).map((x) => x.id)).toEqual(["st-b", "st-a"]);
    expect(mergeSessions([a], [b], ["st-a"]).map((x) => x.id)).toEqual(["st-b"]);
    expect(mergeSessions(undefined, null)).toEqual([]);
  });
});

describe("статистика по дням Ташкента", () => {
  const s = (id: string, iso: string, min: number, subject: StudySession["subject"] = "ielts"): StudySession => ({ id, subject, start: iso, min, mode: "stopwatch" });
  it("день — по Ташкенту, неделя — с понедельника", () => {
    expect(tashDay(Date.parse("2026-12-28T19:30:00Z"))).toBe("2026-12-29");
    expect(weekStart("2026-12-29")).toBe("2026-12-28");
    expect(weekStart("2027-01-03")).toBe("2026-12-28");
    expect(weekStart("2026-12-28")).toBe("2026-12-28");
  });
  it("сегодня, неделя, по предметам, серия и 7 дней", () => {
    const list = [
      s("1", "2026-12-28T19:30:00Z", 40, "sat-math"), // 29-е 00:30 по Ташкенту — сегодня
      s("2", "2026-12-28T10:00:00Z", 30, "ielts"), // 28-е — эта неделя
      s("3", "2026-12-27T10:00:00Z", 20, "ielts"), // 27-е — прошлая неделя
      s("4", "2026-12-25T10:00:00Z", 15, "school"),
    ];
    const st = studyStats(list, T0, { subject: "sat-math", min: 5 });
    expect(st.today).toBe(45);
    expect(st.week).toBe(75);
    expect(st.total).toBe(110);
    expect(st.streak).toBe(3);
    expect(st.bySubject).toEqual([{ subject: "sat-math", min: 45 }, { subject: "ielts", min: 30 }]);
    expect(st.days).toHaveLength(7);
    expect(st.days[6]).toEqual({ day: "2026-12-29", min: 45 });
    expect(st.days[0].day).toBe("2026-12-23");
  });
  it("сегодня ещё не занимался — серия со вчера не обрывается; пропуск дня — обрывается", () => {
    expect(studyStats([s("1", "2026-12-28T10:00:00Z", 10), s("2", "2026-12-27T10:00:00Z", 10)], T0).streak).toBe(2);
    expect(studyStats([s("1", "2026-12-27T10:00:00Z", 10)], T0).streak).toBe(0);
    expect(studyStats([], T0)).toMatchObject({ today: 0, week: 0, streak: 0, total: 0, bySubject: [] });
  });
});

describe("подписи", () => {
  it("часы и минуты", () => {
    expect(clock(25 * MIN)).toBe("25:00");
    expect(clock(3909_000)).toBe("1:05:09");
    expect(fmtMinutes(45)).toBe("45 мин");
    expect(fmtMinutes(80)).toBe("1 ч 20 мин");
    expect(fmtMinutes(120)).toBe("2 ч");
  });
});
