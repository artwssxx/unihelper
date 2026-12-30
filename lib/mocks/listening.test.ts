import { describe, expect, it } from "vitest";
import { buildProcListeningTest, procListeningTest } from "./bank/listeningProc";
import { rng } from "./bank/satMath";
import { buildResult, getQuestion, isCorrect } from "./engine";
import { checkPart, fullScript, groupRanges, inScript, listeningBand, listeningSeconds, partText, publicPart, questionNumbers, transcriptOf } from "./listening";
import { buildMap, mapLetters, mapText } from "./listeningMap";
import type { Question } from "./types";

describe("IELTS Listening — шкала band", () => {
  it("опорные точки ielts.org: 16 → 5, 23 → 6, 30 → 7, 35 → 8", () => {
    expect(listeningBand(16)).toBe(5);
    expect(listeningBand(23)).toBe(6);
    expect(listeningBand(30)).toBe(7);
    expect(listeningBand(35)).toBe(8);
  });
  it("границы таблицы", () => {
    expect(listeningBand(40)).toBe(9);
    expect(listeningBand(39)).toBe(9);
    expect(listeningBand(38)).toBe(8.5);
    expect(listeningBand(34)).toBe(7.5);
    expect(listeningBand(29)).toBe(6.5);
    expect(listeningBand(22)).toBe(5.5);
    expect(listeningBand(15)).toBe(4.5);
    expect(listeningBand(3)).toBe(0);
  });
});

describe("карта Part 2", () => {
  it("буквы A–H, у каждого места — однозначное описание, текст для решателя", () => {
    for (let s = 1; s <= 200; s++) {
      const { map, targets } = buildMap(rng(s));
      expect(mapLetters(map)).toEqual(["A", "B", "C", "D", "E", "F", "G", "H"]);
      expect(targets).toHaveLength(5);
      expect(new Set(targets.map((t) => t.letter)).size).toBe(5);
      expect(new Set(targets.map((t) => t.place)).size).toBe(5);
      for (const t of targets) expect(t.where.length).toBeGreaterThan(8);
      expect(mapText(map)).toContain("Letter A");
    }
  });
});

describe("процедурный IELTS Listening", () => {
  it("4 части по 10 вопросов, проверки кодом проходят, ответы восстанавливаются по ID", () => {
    const contexts = new Set<string>();
    for (let s = 1; s <= 80; s++) {
      const t = buildProcListeningTest(rng(s));
      expect(t.parts.map((p) => p.n)).toEqual([1, 2, 3, 4]);
      expect(t.questions).toHaveLength(40);
      expect(new Set(t.questions.map((q) => q.id)).size).toBe(40);
      contexts.add(t.title);
      for (const p of t.parts) {
        const qs = t.questions.filter((q) => q.passageId === p.id);
        expect(checkPart(p, qs, { minWords: 200 }), `${t.id} part ${p.n}`).toEqual([]);
      }
      for (const q of t.questions) {
        const again = getQuestion(q.id);
        expect(again?.answer, q.id).toBe(q.answer);
        expect(isCorrect(again!, q.answer)).toBe(true);
        if (q.answerType === "text") {
          expect(q.rules?.maxWords, q.stem).toBeDefined();
          const part = t.parts.find((p) => p.id === q.passageId)!;
          expect(inScript(partText(part), q.answer), q.stem).toBe(true);
        }
      }
      const nums = questionNumbers(t.questions);
      expect(t.questions.map((q) => nums[q.id])).toEqual(Array.from({ length: 40 }, (_, i) => i + 1));
    }
    expect(contexts.size).toBeGreaterThan(30);
  });

  it("поправка говорящего — ловушка: первое число неверно, последнее верно", () => {
    const t = procListeningTest(12345);
    const q = t.questions.find((x) => x.stem.startsWith("Number of people") || x.stem.startsWith("Years of"))!;
    expect(isCorrect(q, q.answer)).toBe(true);
    expect(isCorrect(q, String(Number(q.answer) - 1))).toBe(false);
    // Лимит «ONE WORD AND/OR A NUMBER»: «£38» и «38 pounds» — верно, два слова — нет.
    const price = t.questions.find((x) => x.stem.includes("£"))!;
    expect(isCorrect(price, `£${price.answer}`)).toBe(true);
    expect(isCorrect(price, `${price.answer} pounds`)).toBe(true);
    expect(isCorrect(price, `about ${price.answer} pounds`)).toBe(false);
  });

  it("реплики диктора: время на чтение блоков с номерами вопросов, в конце — проверка", () => {
    const t = procListeningTest(777);
    const p2 = t.parts[1];
    const ranges = groupRanges(t.questions.filter((q) => q.passageId === p2.id));
    expect(ranges).toEqual([[11, 15], [16, 20]]);
    const lines = fullScript(p2, ranges);
    expect(lines[0].text).toContain("questions 11 to 15");
    expect(lines.some((l) => l.text.includes("questions 16 to 20"))).toBe(true);
    expect(lines.at(-1)!.text).toContain("half a minute to check");
    const p4 = t.parts[3];
    const l4 = fullScript(p4, groupRanges(t.questions.filter((q) => q.passageId === p4.id)));
    expect(l4[0].text).toContain("questions 31 to 40");
    expect(l4.at(-1)!.text).toBe("That is the end of the listening test.");
  });

  it("до сдачи — без текста записи (кроме озвучки браузером), после — разбор с текстом и band", () => {
    const t = procListeningTest(4242);
    const url = (p: string) => `https://cdn/${p}`;
    const withAudio = { ...t.parts[0], audio: { path: "x/p1.mp3", durationSec: 400 } };
    const pub = publicPart(withAudio, t.questions, url);
    expect(pub.audio?.url).toBe("https://cdn/x/p1.mp3");
    expect(JSON.stringify(pub)).not.toContain(t.questions[0].answer);
    expect(pub.speech).toBeUndefined();
    expect([pub.from, pub.to]).toEqual([1, 10]);
    const browser = publicPart(t.parts[0], t.questions, url, true);
    expect(browser.speech!.length).toBeGreaterThan(10);
    expect(listeningSeconds([pub])).toBe(400 + 120);
    const tr = transcriptOf(t.parts[1], t.questions);
    expect(tr.map).toBeDefined();
    expect(tr.lines[0].who).toBe("Narrator");

    const answers: Record<string, string> = {};
    t.questions.slice(0, 30).forEach((q) => (answers[q.id] = q.answer));
    const r = buildResult({ attemptId: "x", exam: "ielts", section: "listening", mode: "light", modules: [{ module: 1, qids: t.questions.map((q) => q.id), answers, times: {} }] });
    expect(r.raw).toEqual({ correct: 30, total: 40 });
    expect(r.band).toBe(7);
    expect(r.domains.map((d) => d.domain)).toContain("Map labelling");
    expect(r.tips.length).toBeGreaterThan(0);
    const part = buildResult({ attemptId: "y", exam: "ielts", section: "listening", mode: "light", scope: { kind: "lpart", n: 1 }, modules: [{ module: 1, qids: t.questions.slice(0, 10).map((q) => q.id), answers, times: {} }] });
    expect(part.band).toBeUndefined();
    expect(part.level).toBe(9);
  });

  it("проверка кодом ловит ответ, которого нет в записи, и лишние слова", () => {
    const t = procListeningTest(99);
    const p = t.parts[3];
    const qs = t.questions.filter((q) => q.passageId === p.id).map((q, i): Question => (i === 2 ? { ...q, answer: "zebra" } : i === 4 ? { ...q, answer: "very long answer" } : q));
    const problems = checkPart(p, qs, { minWords: 200 });
    expect(problems.some((x) => x.includes("zebra"))).toBe(true);
    expect(problems.some((x) => x.includes("длиннее лимита"))).toBe(true);
  });
});
