import { describe, expect, it } from "vitest";
import type { MockHistoryItem } from "./clientStore";
import { overallBand, speakingResult, type SpeakingAnswer } from "./speaking";
import { cleanSpeaking, compareSpeaking, criteriaLine, mockTimeline, SPEAKING_KEEP, speakingAttemptFrom, speakingSeries, speakingStats, type SpeakingAttempt } from "./speakingHistory";
import { mergeStates } from "./stateMerge";

const att = (o: Partial<SpeakingAttempt> & { finishedAt: string; overall: number }): SpeakingAttempt => ({
  id: o.finishedAt, low: o.overall - 0.5, high: o.overall + 0.5, source: "ai", typed: false, topic: "A teacher", words: 900,
  criteria: [{ key: "fc", band: o.overall }, { key: "lr", band: o.overall }, { key: "gra", band: o.overall }, { key: "p", band: o.overall }],
  ...o,
});

describe("IELTS Speaking: запись в историю", () => {
  it("из результата — только баллы и тема карточки, без расшифровок, цитат и комментариев", () => {
    const answers: SpeakingAnswer[] = [
      { qid: "sp1-intro-1", part: 1, transcript: "I am a student at school number one and I really like studying mathematics because it is logical", durationSec: 12, typed: false },
      { qid: "sp2-teacher", part: 2, transcript: "SECRET ANSWER TEXT ".repeat(40), durationSec: 100, typed: false },
    ];
    const r = speakingResult(answers, { criteria: [{ key: "fc", band: 6, comment: "SECRET COMMENT", quotes: ["SECRET ANSWER"] }] });
    const a = speakingAttemptFrom(r, "A teacher", "sp-1", new Date("2026-12-01T10:00:00Z"));
    expect(a).toEqual({
      id: "sp-1", finishedAt: "2026-12-01T10:00:00.000Z", overall: r.overall, low: r.low, high: r.high,
      criteria: r.criteria.map((c) => ({ key: c.key, band: c.band })), source: "ai", typed: false, topic: "A teacher", words: r.metrics.words,
    });
    expect(JSON.stringify(a)).not.toContain("SECRET");
  });
  it("ответы текстом: typed, произношение не оценено", () => {
    const r = speakingResult([{ qid: "sp1-intro-1", part: 1, transcript: "I study at a lyceum in Tashkent and I like it", durationSec: 0, typed: true }], null);
    const a = speakingAttemptFrom(r, "Introduction", "sp-2");
    expect(a.typed).toBe(true);
    expect(a.criteria.find((c) => c.key === "p")?.band).toBeNull();
  });
});

describe("IELTS Speaking: очистка и миграция истории", () => {
  it("лишние поля и неразборчивые записи отбрасываются, критерии — все 4 по порядку", () => {
    const list = cleanSpeaking([
      { id: "a", finishedAt: "2026-11-02T10:00:00Z", overall: "6,5", criteria: [{ key: "p", band: 7 }, { key: "fc", band: 6 }, { key: "xx", band: 9 }], transcript: "текст ответа", answers: [{ text: "x" }] },
      { id: "b", finishedAt: "не дата", overall: 6 },
      { id: "c", finishedAt: "2026-11-01T10:00:00Z", overall: 12 },
      null,
      "мусор",
      { finishedAt: "2026-11-01T09:00:00Z", overall: 5, low: 7, high: 3, source: "что-то", typed: "да", words: -5 },
    ]);
    expect(list.map((a) => a.overall)).toEqual([5, 6.5]);
    const [old, a] = list;
    expect(old).toMatchObject({ low: 4.5, high: 5.5, source: "rules", typed: false, words: 0, topic: "" });
    expect(old.id).toMatch(/^sp/);
    expect(a.criteria).toEqual([{ key: "fc", band: 6 }, { key: "lr", band: null }, { key: "gra", band: null }, { key: "p", band: 7 }]);
    expect(a).toMatchObject({ low: 6, high: 7 });
    expect(Object.keys(a).sort()).toEqual(["criteria", "finishedAt", "high", "id", "low", "overall", "source", "topic", "typed", "words"]);
  });
  it("без дублей по id, по времени, не больше SPEAKING_KEEP", () => {
    const many = Array.from({ length: SPEAKING_KEEP + 5 }, (_, i) => att({ id: `x${i}`, finishedAt: new Date(Date.UTC(2026, 0, 1 + i)).toISOString(), overall: 6 }));
    const list = cleanSpeaking([...many].reverse());
    expect(list).toHaveLength(SPEAKING_KEEP);
    expect(list[0].id).toBe("x5");
    expect(list.at(-1)!.id).toBe(`x${SPEAKING_KEEP + 4}`);
    expect(cleanSpeaking([att({ id: "d", finishedAt: "2026-11-01T00:00:00Z", overall: 6 }), att({ id: "d", finishedAt: "2026-11-01T00:00:00Z", overall: 6.5 })])).toHaveLength(1);
    expect(cleanSpeaking(undefined)).toEqual([]);
    expect(cleanSpeaking({ not: "array" })).toEqual([]);
  });
  it("синхронизация: попытки с двух устройств объединяются, не теряются и не дублируются", () => {
    const phone = att({ id: "p1", finishedAt: "2026-11-10T10:00:00Z", overall: 6 });
    const laptop = att({ id: "l1", finishedAt: "2026-11-12T10:00:00Z", overall: 6.5 });
    const merged = mergeStates({ speaking: [laptop, phone] }, { speaking: [phone] });
    expect(merged.speaking?.map((a) => a.id)).toEqual(["p1", "l1"]);
    // Только в аккаунте (новое устройство без истории) — тоже остаётся; старая форма записи чинится.
    const fresh = mergeStates({}, { speaking: [{ ...phone, criteria: undefined, transcript: "x" } as unknown as SpeakingAttempt] });
    expect(fresh.speaking?.[0].criteria).toHaveLength(4);
    expect(JSON.stringify(fresh.speaking)).not.toContain("transcript");
    expect(mergeStates({}, {}).speaking).toBeUndefined();
  });
});

describe("IELTS Speaking: динамика", () => {
  const list = [
    att({ id: "1", finishedAt: "2026-09-01T10:00:00Z", overall: 5.5, criteria: [{ key: "fc", band: 5.5 }, { key: "lr", band: 5.5 }, { key: "gra", band: 5 }, { key: "p", band: 6 }] }),
    att({ id: "2", finishedAt: "2026-10-01T10:00:00Z", overall: 6.5 }),
    att({ id: "3", finishedAt: "2026-11-01T10:00:00Z", overall: 6.5, typed: true, criteria: [{ key: "fc", band: 6.5 }, { key: "lr", band: 7 }, { key: "gra", band: 6 }, { key: "p", band: null }] }),
    att({ id: "4", finishedAt: "2026-12-01T10:00:00Z", overall: 6, criteria: [{ key: "fc", band: 6 }, { key: "lr", band: 6 }, { key: "gra", band: 6 }, { key: "p", band: 6 }] }),
  ];
  it("последний, прошлый, лучший (впервые достигнутый) и изменения по критериям", () => {
    const st = speakingStats([...list].reverse());
    expect(st.count).toBe(4);
    expect(st.last?.id).toBe("4");
    expect(st.prev?.id).toBe("3");
    expect(st.best?.id).toBe("2");
    expect(st.delta).toBe(-0.5);
    expect(st.criteria.find((c) => c.key === "lr")).toMatchObject({ last: 6, best: 7, delta: -1 });
    expect(st.criteria.find((c) => c.key === "p")).toMatchObject({ last: 6, best: 6.5, delta: null });
    expect(speakingStats([])).toMatchObject({ count: 0, last: null, best: null, delta: null });
  });
  it("ряды графика: итог и критерий, пропуски без оценки, последние n", () => {
    expect(speakingSeries(list).map((p) => p.v)).toEqual([5.5, 6.5, 6.5, 6]);
    expect(speakingSeries(list, "p").map((p) => p.id)).toEqual(["1", "2", "4"]);
    expect(speakingSeries(list, "gra", 2).map((p) => p.v)).toEqual([6, 6]);
  });
  it("сравнение нового результата с историей до него", () => {
    expect(compareSpeaking([], 6)).toEqual({ prev: null, best: null, record: false });
    expect(compareSpeaking(list, 7)).toEqual({ prev: 6, best: 6.5, record: true });
    expect(compareSpeaking(list, 6.5)).toEqual({ prev: 6, best: 6.5, record: false });
  });
  it("строка критериев", () => {
    expect(criteriaLine(list[2])).toBe("FC 6,5 · LR 7 · GRA 6 · P —");
    expect(criteriaLine(list[0], String, ", ")).toBe("FC 5.5, LR 5.5, GRA 5, P 6");
  });
  it("общая лента истории: моки и Speaking, свежие сверху", () => {
    const mocks: MockHistoryItem[] = [
      { attemptId: "m1", exam: "ielts", section: "reading", mode: "hard", status: "completed", finishedAt: "2026-10-15T10:00:00Z", band: 6 },
      { attemptId: "m2", exam: "sat", section: "math", mode: "light", status: "interrupted", finishedAt: "2026-11-20T10:00:00Z" },
    ];
    const rows = mockTimeline(mocks, list);
    expect(rows.map((r) => (r.kind === "mock" ? r.item.attemptId : `sp${r.item.id}`))).toEqual(["sp4", "m2", "sp3", "m1", "sp2", "sp1"]);
    expect(mockTimeline(undefined, undefined)).toEqual([]);
  });
  it("итог в истории посчитан по правилу IELTS (как у настоящей оценки)", () => {
    for (const a of list.slice(0, 2)) expect(overallBand(a.criteria.map((c) => c.band!))).toBe(a.overall);
  });
});
