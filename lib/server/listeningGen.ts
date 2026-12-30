import "server-only";
import { z } from "zod";
import { isCorrect } from "@/lib/mocks/engine";
import { withAnswerRules } from "@/lib/mocks/ieltsAnswer";
import { answerPos, checkPart, GROUP_TEXT, inScript, normScript, type Accent, type LLine, type LSpeaker, type ListeningPart } from "@/lib/mocks/listening";
import { buildMap, mapLetters, mapText, type MapTarget } from "@/lib/mocks/listeningMap";
import type { Question } from "@/lib/mocks/types";
import { llm } from "./llm";

// Генерация теста IELTS Listening ИИ (только для сборщика scripts/listening/build.mts — в запросах учеников не
// вызывается). Как у пула Reading (lib/server/readingPool.ts): 1) ИИ пишет сценарий части и вопросы к нему;
// 2) код проверяет (checkPart: ответы звучат дословно и по порядку, лимит слов, число говорящих, длина; места карты
// названы в записи); 3) второй независимый проход ИИ решает вопросы по тексту записи без ответов — остаются только
// совпавшие. Карту Part 2 строит код (lib/mocks/listeningMap), ИИ только описывает её словами.

const SYSTEM =
  "You write ORIGINAL IELTS Listening practice material in the official test format. Never copy or paraphrase recordings, scripts or questions from Cambridge IELTS books, ielts.org, the British Council, IDP or any published test. Facts must be general and uncontroversial; invent ordinary people, places and organisations (no real brands, no real people). Write natural spoken English: short turns, hesitations ('erm', 'well', 'let me see'), self-corrections and distractors (a speaker first mentions a wrong option, then corrects it or rejects it), exactly as in real IELTS recordings. Answers to questions are heard in the same order as the questions. Use British spelling.";

const ACCENTS = ["british", "australian", "american", "canadian", "newzealand"] as const;
const SpeakerS = z.object({ id: z.string().describe("short id like s1, s2"), name: z.string(), role: z.string(), gender: z.enum(["f", "m"]), accent: z.enum(ACCENTS) });
const LinesS = z.array(z.object({ speaker: z.string().describe("speaker id"), text: z.string() }));
const GapS = z.object({ stem: z.string().describe("the line of the form or notes, with ______ where the answer goes"), answer: z.string(), evidence: z.string().describe("exact sentence from the script that contains the answer") });
const McqS = z.object({ question: z.string(), options: z.array(z.string()).describe("exactly 3 options"), answer: z.enum(["A", "B", "C"]), evidence: z.string().describe("exact sentence from the script") });
const MatchS = z.object({
  prompt: z.string().describe("question for the box, e.g. 'What do the students decide about each source?'"),
  options: z.array(z.string()).describe("exactly 6 short options"),
  items: z.array(z.object({ item: z.string(), answer: z.enum(["A", "B", "C", "D", "E", "F"]), evidence: z.string() })).describe("exactly 5 items, in the order they are discussed"),
});

const P1S = z.object({
  context: z.string().describe("who is talking, e.g. 'a telephone conversation between a receptionist at a sports club and a man who wants to join'"),
  formTitle: z.string(), speakers: z.array(SpeakerS).describe("exactly 2 speakers"),
  sectionA: LinesS.describe("first half of the conversation (answers to form questions 1–6)"),
  form: z.array(GapS).describe("6 form lines; each answer is ONE WORD AND/OR A NUMBER"),
  notesTitle: z.string(),
  sectionB: LinesS.describe("second half (answers to notes 7–10)"),
  notes: z.array(GapS).describe("4 note lines; each answer is ONE WORD AND/OR A NUMBER"),
});
const P2S = z.object({
  context: z.string().describe("e.g. 'a guide talking to visitors at a country park'"),
  speakers: z.array(SpeakerS).describe("exactly 1 speaker"),
  sectionA: LinesS.describe("the speaker introduces the site and explains where each listed place is on the map"),
  sectionB: LinesS.describe("practical information (answers to multiple-choice questions 16–20)"),
  mcq: z.array(McqS).describe("5 multiple-choice questions"),
});
const P3S = z.object({
  context: z.string().describe("e.g. 'two students discussing their assignment on urban gardens'"),
  speakers: z.array(SpeakerS).describe("2 or 3 speakers (students, maybe a tutor)"),
  sectionA: LinesS.describe("answers to multiple-choice questions 21–25"),
  mcq: z.array(McqS).describe("5 multiple-choice questions"),
  sectionB: LinesS.describe("answers to matching questions 26–30"),
  matching: MatchS,
});
const P4S = z.object({
  context: z.string().describe("e.g. 'part of a lecture on how honeybees communicate'"),
  title: z.string(), speakers: z.array(SpeakerS).describe("exactly 1 speaker, a lecturer"),
  lines: LinesS.describe("the lecture as 18–30 paragraphs (each line one or two sentences or a short paragraph)"),
  notes: z.array(GapS).describe("10 note lines; each answer is ONE WORD ONLY, copied from the lecture"),
});

const TOPICS: Record<1 | 2 | 3 | 4, string[]> = {
  1: ["joining a sports club", "booking a holiday cottage", "enrolling on an evening course", "hiring bicycles", "reporting a lost bag", "booking a table for a birthday party", "registering with a local doctor", "arranging a house move", "volunteering at a festival", "renting a flat", "booking a city tour", "ordering furniture for delivery"],
  2: [],
  3: ["a presentation on urban gardens", "a survey of how students use the library", "food waste in the college canteen", "a project on local bus routes", "a report on a museum visit", "a study of sleep habits", "a marketing project for a local café", "a case study on recycling", "a field trip to a coastal area", "a group project on renewable energy at home"],
  4: ["how honeybees communicate", "why cities are warmer than the countryside", "the history of paper money", "how desert plants survive", "sleep and memory", "the design of early lighthouses", "how coral reefs form", "the psychology of first impressions", "the development of the bicycle", "how glaciers shape landscapes", "the economics of street markets", "animal migration and the Earth's magnetic field"],
};

function ai() {
  const m = llm();
  if (!m) throw new Error("ai_disabled");
  return m;
}
const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];
const LETTERS = "ABCDEFGH";
const capital = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9' ]+/g, " ").replace(/\s+/g, " ").trim();

interface Item { kind: "gap" | "mcq" | "match" | "map"; block: number; skill: Question["skill"]; stem: string; answer: string; choices?: string[]; evidence?: string; group: (a: number, b: number) => string }
export interface PartDraft { part: Omit<ListeningPart, "id">; items: Item[]; dropped: string[]; generated: number; mapTargets?: MapTarget[] }

const toSpeakers = (xs: z.infer<typeof SpeakerS>[]): LSpeaker[] => xs.map((s, i) => ({ id: s.id || `s${i + 1}`, name: s.name, role: s.role, gender: s.gender, accent: s.accent as Accent }));
const toLines = (xs: z.infer<typeof LinesS>): LLine[] => xs.filter((l) => l.text.trim()).map((l) => ({ speaker: l.speaker, text: l.text.trim() }));

/** Шаг 1: сценарий и вопросы одной части. */
export async function generatePartDraft(n: 1 | 2 | 3 | 4, avoid: string[] = []): Promise<PartDraft> {
  const no = avoid.length ? ` Do not reuse these topics: ${avoid.slice(0, 20).join("; ")}.` : "";
  const common = { tier: "smart" as const, maxTokens: 7000, timeoutMs: 120_000, system: SYSTEM };
  if (n === 1) {
    const topic = pick(TOPICS[1]);
    const g = await ai().json({
      ...common, schema: P1S,
      user: `Write IELTS Listening Part 1: an everyday conversation between two people about ${topic}.${no}
550–750 words in total. One speaker fills in a form while the other gives details. Spell out one name letter by letter (e.g. "That's H-A-R-T-L-E-Y"). Include numbers (a price, a number of people or a time) and at least three distractors (a detail first given wrongly and then corrected, or two options with only one chosen).
Form answers 1–6 and note answers 7–10 are each ONE WORD AND/OR A NUMBER, copied exactly as spoken. Use digits for numbers in the script (e.g. "£38", "15").`,
    });
    const items: Item[] = [
      ...g.form.map((x): Item => ({ kind: "gap", block: 0, skill: "Form completion", stem: x.stem, answer: x.answer, evidence: x.evidence, group: (a, b) => GROUP_TEXT.form(a, b, g.formTitle.toUpperCase()) })),
      ...g.notes.map((x): Item => ({ kind: "gap", block: 1, skill: "Note completion", stem: x.stem, answer: x.answer, evidence: x.evidence, group: (a, b) => GROUP_TEXT.form(a, b, g.notesTitle).replace("Complete the form below.", "Complete the notes below.") })),
    ];
    return { part: { n, context: g.context, speakers: toSpeakers(g.speakers), sections: [toLines(g.sectionA), toLines(g.sectionB)] }, items, dropped: [], generated: items.length };
  }
  if (n === 2) {
    const { map, targets, theme } = buildMap(() => Math.random());
    const g = await ai().json({
      ...common, schema: P2S,
      user: `Write IELTS Listening Part 2: ${theme.context}. One main speaker (monologue).${no}
600–750 words in total. The listener has this map:\n${mapText(map)}\n
In sectionA the speaker says that north is at the top and that they are at the entrance, then describes where these places are, IN THIS ORDER, using exactly these locations (you may add a few natural words, but keep the meaning and say the place name):
${targets.map((t, i) => `${i + 1}. ${t.place} — ${t.where}`).join("\n")}
Never mention the map letters. sectionB gives practical information with 5 multiple-choice questions (16–20); each question has three options and the script mentions at least two of them (one is the distractor).`,
    });
    const letters = mapLetters(map);
    const items: Item[] = [
      ...targets.map((t): Item => ({ kind: "map", block: 0, skill: "Map labelling", stem: t.place, answer: t.letter, choices: letters, evidence: t.where, group: (a, b) => GROUP_TEXT.map(a, b, letters.length) })),
      ...g.mcq.map((x): Item => ({ kind: "mcq", block: 1, skill: "Multiple choice", stem: x.question, answer: x.answer, choices: x.options.map(capital), evidence: x.evidence, group: GROUP_TEXT.mcq })),
    ];
    return { part: { n, context: g.context, speakers: toSpeakers(g.speakers), sections: [toLines(g.sectionA), toLines(g.sectionB)], map }, items, dropped: [], generated: items.length, mapTargets: targets };
  }
  if (n === 3) {
    const topic = pick(TOPICS[3]);
    const g = await ai().json({
      ...common, schema: P3S,
      user: `Write IELTS Listening Part 3: an academic discussion about ${topic} between two students (a tutor may join as a third speaker).${no}
600–800 words in total. sectionA answers 5 multiple-choice questions (21–25), three options each; speakers often mention a wrong option and reject it. sectionB answers 5 matching questions (26–30): a box of 6 options (A–F), 5 items discussed in order, each item matched to one option (one option is not used); the script paraphrases the options instead of repeating them word for word.`,
    });
    const opts = g.matching.options.map(capital);
    const items: Item[] = [
      ...g.mcq.map((x): Item => ({ kind: "mcq", block: 0, skill: "Multiple choice", stem: x.question, answer: x.answer, choices: x.options.map(capital), evidence: x.evidence, group: GROUP_TEXT.mcq })),
      ...g.matching.items.map((x): Item => ({
        kind: "match", block: 1, skill: "Matching", stem: x.item, answer: x.answer, choices: opts, evidence: x.evidence,
        group: (a, b) => `${GROUP_TEXT.matching(a, b, g.matching.prompt, opts.length)}\n${opts.map((o, k) => `${LETTERS[k]}  ${o}`).join("\n")}`,
      })),
    ];
    return { part: { n, context: g.context, speakers: toSpeakers(g.speakers), sections: [toLines(g.sectionA), toLines(g.sectionB)] }, items, dropped: [], generated: items.length };
  }
  const topic = pick(TOPICS[4]);
  const g = await ai().json({
    ...common, schema: P4S,
    user: `Write IELTS Listening Part 4: ${topic} — a university lecture by one speaker.${no}
700–850 words. Then 10 note-completion questions (31–40) under one heading: each answer is ONE WORD ONLY, copied exactly from the lecture, and the answers come in the order of the lecture. The notes paraphrase the lecture.`,
  });
  const items = g.notes.map((x): Item => ({ kind: "gap", block: 0, skill: "Note completion", stem: x.stem, answer: x.answer, evidence: x.evidence, group: (a, b) => GROUP_TEXT.notes(a, b, g.title.toUpperCase()) }));
  return { part: { n, context: g.context, speakers: toSpeakers(g.speakers), sections: [toLines(g.lines)] }, items, dropped: [], generated: items.length };
}

/** Вопросы черновика → вопросы движка (номера и инструкции блоков — по оставшимся вопросам). */
export function toQuestions(partId: string, n: number, items: Item[], start: number): Question[] {
  const out: Question[] = [];
  let k = start;
  for (const block of [...new Set(items.map((x) => x.block))].sort()) {
    const xs = items.filter((x) => x.block === block);
    xs.forEach((x, i) => {
      out.push({
        id: `${partId.replace(/-p\d$/, "")}-q${k}`, exam: "ielts", section: "listening", domain: `Part ${n}`, skill: x.skill,
        difficulty: (n <= 2 ? 1 : n === 3 ? 2 : 3) as 1 | 2 | 3, passageId: partId, stem: x.stem,
        answerType: x.kind === "gap" ? "text" : "mcq", answer: x.answer, ...(x.choices ? { choices: x.choices } : {}),
        ...(i === 0 ? { group: x.group(k, k + xs.length - 1) } : {}),
        explanation: x.kind === "map" ? `В записи: «the ${x.stem.toLowerCase()} … ${x.evidence}».` : x.evidence ? `В записи: «${x.evidence}»` : `Ответ: ${x.answer}.`,
        source: "ai", verified: true,
      });
      k++;
    });
  }
  return withAnswerRules(out);
}

/** Шаг 2: проверки кодом — убрать вопросы, которые не проходят (ответ не звучит, длиннее лимита, место не названо). */
export function codeFilter(d: PartDraft): PartDraft {
  const part = { ...d.part, id: "x-p" + d.part.n } as ListeningPart;
  const text = d.part.sections.flat().map((l) => l.text).join("\n");
  const dropped = [...d.dropped];
  const items = d.items.filter((x) => {
    if (x.kind === "map") return norm(text).includes(norm(x.stem)) || (dropped.push(`место не названо: ${x.stem}`), false);
    if (x.kind === "gap") {
      const q = toQuestions(part.id, d.part.n, [x], 1)[0];
      const problems = checkPart(part, [q], { questions: 1, minWords: 0 }).filter((p) => !/длина|говорящ|вопросов|инструкции/.test(p));
      return problems.length === 0 || (dropped.push(`${x.stem.slice(0, 50)}: ${problems.join(", ")}`), false);
    }
    const ok = x.choices && new Set(x.choices.map(norm)).size === x.choices.length && (x.kind !== "mcq" || x.choices.length === 3) && (!x.evidence || inScript(text, x.evidence.split(/\s+/).slice(0, 6).join(" ")));
    return ok || (dropped.push(`формат выбора: ${x.stem.slice(0, 50)}`), false);
  });
  return { ...d, items, dropped };
}

const SolveS = z.object({ answers: z.array(z.string()).describe("one answer per question, in order: a letter for choice questions, the exact words for gaps") });

/** Шаг 3: независимое решение по тексту записи без ответов — остаются только совпавшие. */
export async function solverFilter(d: PartDraft, solve = true): Promise<PartDraft> {
  if (!solve || !d.items.length) return d;
  const who = new Map(d.part.speakers.map((s) => [s.id, s.name]));
  const script = d.part.sections.flat().map((l) => `${who.get(l.speaker) ?? l.speaker}: ${l.text}`).join("\n");
  const qs = toQuestions(`x-p${d.part.n}`, d.part.n, d.items, 1);
  const listQ = qs.map((q, i) => `${i + 1}. ${q.group ? `[${q.group.split("\n")[0]}] ` : ""}${q.stem}${q.choices && q.skill !== "Map labelling" ? `\n${q.choices.map((c, j) => `${LETTERS[j]}) ${c}`).join("\n")}` : ""}`).join("\n");
  const solved = await ai().json({
    tier: "fast", schema: SolveS, maxTokens: 1200, timeoutMs: 45_000,
    system: "You are a careful IELTS candidate. Answer strictly from the transcript. Follow the word limit in each instruction.",
    user: `TRANSCRIPT:\n${script}\n\n${d.part.map ? `${mapText(d.part.map)}\n\n` : ""}QUESTIONS:\n${listQ}\n\nReturn ${qs.length} answers in order.`,
  });
  const dropped = [...d.dropped];
  const items = d.items.filter((x, i) => {
    const q = qs[i];
    const ok = isCorrect(q, solved.answers[i] ?? "");
    if (!ok) dropped.push(`решатель не согласен: ${x.stem.slice(0, 50)} (${solved.answers[i] ?? "—"} ≠ ${x.answer})`);
    return ok;
  });
  return { ...d, items, dropped };
}

/** Ответы звучат по порядку вопросов: внутри блока вопросы ставятся в порядке, в котором звучат ответы. */
export function orderByScript(d: PartDraft): PartDraft {
  const text = d.part.sections.flat().map((l) => l.text).join("\n");
  const pos = (x: Item) =>
    x.kind === "gap" ? answerPos(text, x.answer)
      : x.kind === "map" ? ` ${normScript(text)} `.indexOf(` ${normScript(x.stem)} `)
      : x.evidence ? answerPos(text, x.evidence.split(/\s+/).slice(0, 6).join(" ")) : -1;
  const blocks = [...new Set(d.items.map((x) => x.block))];
  const items = blocks.flatMap((b) => {
    const xs = d.items.filter((x) => x.block === b).map((x, i) => ({ x, i, p: pos(x) }));
    return xs.sort((a, c) => (a.p < 0 || c.p < 0 ? a.i - c.i : a.p - c.p)).map((y) => y.x);
  });
  return { ...d, items };
}

/** Часть целиком: генерация → проверка кодом → решатель; до трёх попыток, нужно не меньше minKept вопросов из 10. */
export async function buildPart(n: 1 | 2 | 3 | 4, opts: { avoid?: string[]; minKept?: number; log?: (s: string) => void } = {}): Promise<PartDraft> {
  const need = opts.minKept ?? 9;
  let best: PartDraft | null = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const raw = await generatePartDraft(n, opts.avoid);
      const checked = orderByScript(await solverFilter(codeFilter(raw)));
      opts.log?.(`part ${n}, попытка ${attempt}: осталось ${checked.items.length} из ${raw.generated}${checked.dropped.length ? ` (убрано: ${checked.dropped.join("; ").slice(0, 300)})` : ""}`);
      if (!best || checked.items.length > best.items.length) best = checked;
      if (checked.items.length >= 10) break;
    } catch (e) {
      opts.log?.(`part ${n}, попытка ${attempt}: ошибка ${(e as Error).message.slice(0, 200)}`);
    }
  }
  if (!best || best.items.length < need) throw new Error(`part ${n}: после проверки мало вопросов (${best?.items.length ?? 0})`);
  // Не больше 10 вопросов на часть, как на экзамене.
  return { ...best, items: best.items.slice(0, 10) };
}
