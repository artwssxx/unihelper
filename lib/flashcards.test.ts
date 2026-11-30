import { describe, expect, it } from "vitest";
import { AGAIN, EASY, GOOD } from "./fsrs";
import { BUILTIN_DECKS } from "./flashDecks";
import { checkTyped, choicesFor, dayEnd, deckSummary, flashStreak, intervals, modeFor, newDeck, parseCards, pkey, planStudy, rateCard, studyDay, type CardProgress, type FlashDay } from "./flashcards";

const NOW = new Date("2026-11-30T10:00:00+05:00");
const deck = newDeck("Тест", [{ id: "a", front: "one", back: "1" }, { id: "b", front: "two", back: "2" }, { id: "c", front: "three", back: "3" }, { id: "d", front: "four", back: "4" }], "manual", NOW);
deck.newPerDay = 2;

describe("флеш-карточки: расписание", () => {
  it("день по Ташкенту и его конец", () => {
    expect(studyDay(new Date("2026-11-30T20:30:00Z"))).toBe("2026-12-01");
    expect(dayEnd(NOW).toISOString()).toBe("2026-11-30T19:00:00.000Z");
  });
  it("новые — в пределах дневного лимита, ошибка возвращает карточку через 10 минут", () => {
    let progress: Record<string, CardProgress> = {};
    let days: Record<string, FlashDay> = {};
    let p = planStudy(deck, progress, days[studyDay(NOW)], NOW);
    expect(p).toMatchObject({ isNew: true, counts: { new: 2, review: 0, learning: 0 } });
    expect(p.card!.id).toBe("a");
    ({ progress, days } = rateCard(deck, p.card!, progress, days, AGAIN, NOW));
    expect(progress[pkey(deck.id, "a")].state).toBe("learning");
    p = planStudy(deck, progress, days[studyDay(NOW)], NOW);
    expect(p.card!.id).toBe("b"); // «a» ещё не настала
    expect(p.counts).toEqual({ learning: 1, review: 0, new: 1 });
    ({ progress, days } = rateCard(deck, p.card!, progress, days, GOOD, NOW));
    p = planStudy(deck, progress, days[studyDay(NOW)], NOW);
    expect(p.card).toBeNull(); // лимит новых исчерпан, «a» — через 10 минут
    expect(Date.parse(p.nextAt!) - NOW.getTime()).toBe(10 * 60_000);
    const later = new Date(NOW.getTime() + 11 * 60_000);
    expect(planStudy(deck, progress, days[studyDay(later)], later).card!.id).toBe("a");
    expect(days[studyDay(NOW)]).toEqual({ n: 2, newBy: { [deck.id]: 2 }, revBy: {} });
    // На следующий день — снова новые.
    const tomorrow = new Date(NOW.getTime() + 86_400_000);
    expect(planStudy(deck, progress, days[studyDay(tomorrow)], tomorrow).counts.new).toBe(2);
  });
  it("подписи интервалов растут от «снова» к «легко»", () => {
    const iv = intervals(undefined, NOW);
    expect(iv.again).toBe("10 мин");
    expect(iv.good).toMatch(/д$/);
    const { progress } = rateCard(deck, deck.cards[0], {}, {}, EASY, NOW);
    const later = new Date(NOW.getTime() + 15 * 86_400_000);
    const iv2 = intervals(progress[pkey(deck.id, "a")], later);
    expect(iv2.easy).not.toBe(iv2.hard);
  });
  it("сводка и серия дней", () => {
    expect(deckSummary(deck, {}, undefined, NOW)).toMatchObject({ total: 4, seen: 0, new: 2, due: 0 });
    const days: Record<string, FlashDay> = { "2026-11-28": { n: 3, newBy: {}, revBy: {} }, "2026-11-29": { n: 5, newBy: {}, revBy: {} } };
    expect(flashStreak(days, NOW)).toBe(2);
    expect(flashStreak({ ...days, "2026-11-30": { n: 1, newBy: {}, revBy: {} } }, NOW)).toBe(3);
    expect(flashStreak({ "2026-11-27": { n: 1, newBy: {}, revBy: {} } }, NOW)).toBe(0);
  });
});

describe("флеш-карточки: типы вопросов", () => {
  it("выбор из четырёх: верный вариант среди уникальных", () => {
    const ch = choicesFor(deck, deck.cards[2]);
    expect(ch).toHaveLength(4);
    expect(new Set(ch).size).toBe(4);
    expect(ch).toContain("3");
    expect(choicesFor(deck, deck.cards[2])).toEqual(ch);
  });
  it("впиши слово: регистр, артикль, опечатка, варианты", () => {
    expect(checkTyped("rely on", "Rely on")).toBe("right");
    expect(checkTyped("analyse / analyze", "analyze")).toBe("right");
    expect(checkTyped("the trend", "trend")).toBe("right");
    expect(checkTyped("substantial", "substancial")).toBe("close");
    expect(checkTyped("thus", "this")).toBe("wrong");
    expect(checkTyped("factor", "")).toBe("wrong");
  });
  it("смешанный режим: тип стабилен для карточки и дня; выбор не предлагается в маленькой колоде", () => {
    const m = modeFor("mix", deck, deck.cards[0], NOW);
    expect(modeFor("mix", deck, deck.cards[0], NOW)).toBe(m);
    const small = { ...deck, cards: deck.cards.slice(0, 2) };
    expect(modeFor("choice", small, small.cards[0], NOW)).toBe("flip");
  });
});

describe("колоды", () => {
  it("разбор текста «термин — значение»", () => {
    const cards = parseCards("photosynthesis — making food from light\n2. osmosis: movement of water\nmitosis\tcell division\nбез разделителя\nosmosis: повтор");
    expect(cards.map((c) => [c.front, c.back])).toEqual([["photosynthesis", "making food from light"], ["osmosis", "movement of water"], ["mitosis", "cell division"]]);
  });
  it("встроенные колоды: уникальные ID и непустые стороны, перевод на ru и uz", () => {
    expect(BUILTIN_DECKS.length).toBe(4);
    for (const d of BUILTIN_DECKS) {
      expect(new Set(d.cards.map((c) => c.id)).size, d.id).toBe(d.cards.length);
      expect(new Set(d.cards.map((c) => c.back)).size, d.id).toBe(d.cards.length);
      for (const c of d.cards) {
        expect(c.front && c.back, c.id).toBeTruthy();
        expect(c.tr?.ru && c.tr?.uz, c.id).toBeTruthy();
      }
    }
  });
});

describe("синхронизация карточек между устройствами", () => {
  it("прогресс — с более поздним ответом, учёт дня — максимум, удалённая колода не возвращается", async () => {
    const { mergeStates } = await import("./stateMerge");
    const p = (last: string, s: number): CardProgress => ({ stability: s, difficulty: 5, dueAt: last, lastReviewAt: last, reps: 1, lapses: 0, state: "review" });
    const mine = newDeck("Моя", [{ id: "a", front: "x", back: "y" }], "manual", NOW);
    const gone = { ...newDeck("Удалённая", [{ id: "a", front: "x", back: "y" }], "manual", NOW), id: "dgone" };
    const local = { flash: { "d:a": p("2026-11-30T10:00:00Z", 3), "d:b": p("2026-11-29T10:00:00Z", 1) }, flashDays: { "2026-11-30": { n: 4, newBy: { d: 2 }, revBy: {} } }, flashDecks: [mine], removed: ["dgone"] };
    const remote = { flash: { "d:a": p("2026-11-30T09:00:00Z", 9), "d:c": p("2026-11-28T10:00:00Z", 2) }, flashDays: { "2026-11-30": { n: 6, newBy: { d: 1, e: 3 }, revBy: { d: 1 } } }, flashDecks: [gone] };
    const m = mergeStates(local, remote);
    expect(m.flash!["d:a"].stability).toBe(3);
    expect(Object.keys(m.flash!).sort()).toEqual(["d:a", "d:b", "d:c"]);
    expect(m.flashDays!["2026-11-30"]).toEqual({ n: 6, newBy: { d: 2, e: 3 }, revBy: { d: 1 } });
    expect(m.flashDecks!.map((d) => d.id)).toEqual([mine.id]);
  });
});
