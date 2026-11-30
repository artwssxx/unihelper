import { describe, expect, it } from "vitest";
import { pickReadAloud, readAloud } from "./mocks/bank/ieltsSpeaking";
import { checkReading, mergeFlags, pronunciationBand, readingCap, soundOf, soundSummary } from "./pronunciation";

const REF = "Three thin brothers thought about the weather while they walked to the village.";

describe("чтение вслух: разборчивость", () => {
  it("точное чтение — без ошибок, регистр и знаки не важны", () => {
    const r = checkReading(REF, "three thin brothers thought about the weather, while they walked to the village");
    expect(r).toMatchObject({ total: 13, correct: 13, wer: 0, mismatches: [] });
    expect(checkReading(REF, "3 thin brothers thought about the weather while they walked to the village").wer).toBe(0);
  });
  it("замены, пропуски и лишние слова", () => {
    const r = checkReading(REF, "tree sin brothers sought about the wedder while they walk to the the village");
    expect(r.mismatches.map((m) => `${m.expected}>${m.heard}`)).toEqual(["three>tree", "thin>sin", "thought>sought", "weather>wedder", "walked>walk"]);
    expect(r.extra).toBe(1);
    expect(r.wer).toBe(0.46);
    const s = soundSummary(r.mismatches);
    expect(s[0]).toEqual({ sound: "th", words: ["three", "thin", "thought", "weather"] });
    expect(checkReading(REF, "three thin brothers").mismatches.filter((m) => m.heard === null)).toHaveLength(10);
  });
  it("группы звуков", () => {
    expect(soundOf("weather")).toBe("th");
    expect(soundOf("village")).toBe("wv");
    expect(soundOf("decided")).toBe("ed");
    expect(soundOf("photography")).toBe("stress");
    expect(soundOf("soup")).toBe("other");
  });
  it("тексты для чтения есть и выбираются по сиду", () => {
    expect(readAloud("spr-1")?.text).toContain("Three thin brothers");
    expect(readAloud("spr-9")).toBeNull();
    expect(pickReadAloud(() => 0.99).id).toBe("spr-3");
  });
});

describe("итог по произношению", () => {
  const read = (wer: number) => ({ total: 40, correct: Math.round(40 * (1 - wer)), wer, mismatches: [], extra: 0 });
  it("звук главнее, чтение ограничивает, без сигналов — null", () => {
    expect(pronunciationBand({ audioBand: 7, read: read(0.02), fcBand: 7 })).toBe(7);
    expect(pronunciationBand({ audioBand: 7.5, read: read(0.25), fcBand: 7 })).toBe(5.5);
    expect(pronunciationBand({ audioBand: null, read: read(0.08), fcBand: 6 })).toBe(6.5);
    expect(pronunciationBand({ audioBand: 8, read: null, fcBand: 5 })).toBe(6.5);
    expect(pronunciationBand({ audioBand: null, read: null, fcBand: 6 })).toBeNull();
    expect(readingCap(0.5)).toBe(4.5);
  });
});

describe("слова, которые ИИ услышал неверно при чтении", () => {
  it("добавляются к ошибкам распознавания (только слова из текста, без повторов)", () => {
    const base = checkReading(REF, "three thin brothers thought about the weather while they walk to the village");
    expect(base.mismatches.map((m) => m.expected)).toEqual(["walked"]);
    const r = mergeFlags(base, REF, [{ word: "Three", heard: "tree", note: "th → t" }, { word: "walked", note: "окончание -ed" }, { word: "banana" }, { word: "village", heard: "willage" }]);
    expect(r.mismatches.map((m) => `${m.expected}>${m.heard}`)).toEqual(["walked>walk", "three>tree", "village>willage"]);
    expect(r.mismatches[0].note).toBe("окончание -ed");
    expect(r.correct).toBe(10);
    expect(r.wer).toBe(0.23);
    expect(mergeFlags(base, REF, [])).toBe(base);
  });
});
