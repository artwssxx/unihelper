import { describe, expect, it } from "vitest";
import verifyJson from "@/data/knowledge/verify-report.json";
import { addDailyCard, DAILY_DECK, dailyFacts, dayNumber, FACT_MAX, inDailyDeck, isDay, kindFor, pickDaily, tashkentDay, translation, WORD_DECKS, type DailyFact } from "./dailyCard";
import { BUILTIN_DECKS } from "./flashDecks";
import { MAX_DECKS, newDeck } from "./flashcards";
import type { KnowledgeFact } from "./knowledge";
import { allKnowledge } from "./knowledgeAll";
import type { VerifyReport } from "./knowledgeFreshness";

const NOW = new Date("2026-12-29T07:00:00Z");
const FACTS = dailyFacts(allKnowledge(), NOW, verifyJson as unknown as VerifyReport);
const days = (from: string, n: number) => Array.from({ length: n }, (_, i) => new Date(Date.parse(`${from}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10));

describe("факты дня из базы знаний", () => {
  it("есть из чего выбирать: короткие, с https-источником, без каталога и устаревших", () => {
    expect(FACTS.length).toBeGreaterThan(40);
    for (const f of FACTS) {
      expect(f.text.length).toBeLessThanOrEqual(FACT_MAX);
      expect(f.url).toMatch(/^https:\/\//);
      expect(f.host).not.toBe("");
      expect(f.id.startsWith("sch-") || f.id.startsWith("cf-")).toBe(false);
    }
  });
  it("прошлый цикл, новости с датой в заголовке и не найденные цитаты — не берём", () => {
    const base: KnowledgeFact = { id: "x-1", topic: "tests", title: "Факт", text: "Коротко.", tags: [], source_url: "https://example.org/a", as_of: "2026-12" };
    const facts: KnowledgeFact[] = [
      base,
      { ...base, id: "x-2", as_of: "2025-09, приём 2026" },
      { ...base, id: "x-3", title: "Новый центр (30.11.2026)" },
      { ...base, id: "x-4", text: "а".repeat(FACT_MAX + 1) },
      { ...base, id: "x-5", source_url: "http://example.org" },
      { ...base, id: "x-6" },
    ];
    expect(dailyFacts(facts, NOW, { results: [{ id: "x-6", status: "missing", url: "" }] }).map((f) => f.id)).toEqual(["x-1"]);
  });
});

describe("выбор на день", () => {
  it("один и тот же день — одна и та же карточка", () => {
    expect(pickDaily("2026-12-29", "ru", FACTS)).toEqual(pickDaily("2026-12-29", "ru", FACTS));
    expect(isDay("2026-12-29")).toBe(true);
    expect(isDay("2026-13-45")).toBe(false);
    expect(isDay("29.12.2026")).toBe(false);
  });
  it("день — по Ташкенту", () => {
    expect(tashkentDay(new Date("2026-12-29T19:30:00Z"))).toBe("2026-12-30");
    expect(tashkentDay(new Date("2026-12-29T18:59:00Z"))).toBe("2026-12-29");
  });
  it("на русском — слово, формула и факт по кругу", () => {
    const kinds = days("2026-12-01", 6).map((d) => kindFor(d, "ru", true));
    expect(new Set(kinds)).toEqual(new Set(["word", "formula", "fact"]));
    expect(kinds.slice(0, 3)).toEqual(kinds.slice(3, 6));
    expect(days("2026-12-01", 9).map((d) => pickDaily(d, "ru", FACTS).kind).filter((k) => k === "fact")).toHaveLength(3);
  });
  it("на узбекском и английском — без русских фактов, только слова и формулы", () => {
    for (const lang of ["uz", "en"] as const) {
      const kinds = new Set(days("2026-12-01", 30).map((d) => pickDaily(d, lang, FACTS).kind));
      expect(kinds).toEqual(new Set(["word", "formula"]));
    }
    expect(kindFor("2026-12-01", "ru", false)).not.toBe("fact");
  });
  it("слова не повторяются, пока не покажут все", () => {
    const total = BUILTIN_DECKS.filter((d) => (WORD_DECKS as readonly string[]).includes(d.id)).reduce((a, d) => a + d.cards.length, 0);
    const words = days("2027-01-01", total * 2).map((d) => pickDaily(d, "uz", FACTS)).filter((x) => x.kind === "word");
    const ids = words.slice(0, total).map((w) => (w.kind === "word" ? `${w.deckId}:${w.card.id}` : ""));
    expect(new Set(ids).size).toBe(total);
  });
  it("факты тоже идут по кругу без повторов", () => {
    const facts: DailyFact[] = Array.from({ length: 10 }, (_, i) => ({ id: `f${i}`, title: "t", text: "x", url: "https://a.org", host: "a.org" }));
    const seen = days("2027-01-01", 30).map((d) => pickDaily(d, "ru", facts)).flatMap((x) => (x.kind === "fact" ? [x.fact.id] : []));
    expect(seen).toHaveLength(10);
    expect(new Set(seen).size).toBe(10);
    expect(dayNumber("1970-01-02")).toBe(1);
  });
  it("перевод — на языке интерфейса, на английском не нужен", () => {
    const card = BUILTIN_DECKS[0].cards[0];
    expect(translation(card, "ru")).toBe(card.tr?.ru);
    expect(translation(card, "uz")).toBe(card.tr?.uz);
    expect(translation(card, "en")).toBeNull();
  });
});

describe("«В карточки»", () => {
  const word = pickDaily("2027-01-02", "uz", FACTS);
  const formula = pickDaily("2027-01-03", "uz", FACTS);
  it("первое добавление создаёт колоду «Карточки дня», повтор — без дублей", () => {
    expect(word.kind).not.toBe("fact");
    const a = addDailyCard(undefined, word, NOW);
    expect(a.result).toBe("added");
    expect(a.decks[0]).toMatchObject({ id: DAILY_DECK, title: "Карточки дня", source: "manual" });
    expect(a.decks[0].cards).toHaveLength(1);
    expect(inDailyDeck(a.decks, word)).toBe(true);
    expect(addDailyCard(a.decks, word, NOW).result).toBe("exists");
    const b = addDailyCard(a.decks, formula, new Date("2027-01-03T08:00:00Z"));
    expect(b.decks.find((d) => d.id === DAILY_DECK)?.cards).toHaveLength(2);
    expect(b.decks.find((d) => d.id === DAILY_DECK)?.updatedAt).toBe("2027-01-03T08:00:00.000Z");
  });
  it("30 своих колод — новую не создаём; факт в карточки не кладём", () => {
    const full = Array.from({ length: MAX_DECKS }, (_, i) => ({ ...newDeck(`d${i}`, [], "manual", NOW), id: `d${i}` }));
    expect(addDailyCard(full, word, NOW).result).toBe("full");
    const fact = days("2026-12-01", 3).map((d) => pickDaily(d, "ru", FACTS)).find((x) => x.kind === "fact")!;
    expect(addDailyCard([], fact, NOW).result).toBe("fact");
  });
});
