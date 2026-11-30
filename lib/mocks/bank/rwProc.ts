import type { Difficulty, Question } from "../types";
import { rng } from "./satMath";

// SAT Reading & Writing — процедурная генерация: тексты собираются из словарей (люди, профессии, места, факты)
// по правилам грамматики, поэтому каждый сид — новый вопрос, а верный ответ единственный по построению.
// ID: «rwp-<вид>~<сид base36>». Вопросы свои (не College Board), английский — как на экзамене, разбор — по-русски.

type R = () => number;
const LETTERS = ["A", "B", "C", "D"] as const;
const SEC = "Standard English Conventions";
const EI = "Expression of Ideas";
const II = "Information and Ideas";
const CS = "Craft and Structure";

const pick = <T,>(r: R, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
const int = (r: R, a: number, b: number) => a + Math.floor(r() * (b - a + 1));
function shuffled<T>(xs: readonly T[], r: R): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function mcq(id: string, o: { domain: string; skill: string; difficulty: Difficulty; passage: string; stem: string; correct: string; wrong: string[]; explanation: string; hint: string }, r: R): Question | null {
  const opts = [o.correct, ...o.wrong.slice(0, 3)];
  if (opts.length !== 4 || new Set(opts.map((x) => x.trim().toLowerCase())).size !== 4) return null;
  const order = shuffled([0, 1, 2, 3], r);
  return {
    id, exam: "sat", section: "rw", domain: o.domain, skill: o.skill, difficulty: o.difficulty,
    passage: o.passage, stem: o.stem, choices: order.map((i) => opts[i]), answerType: "mcq",
    answer: LETTERS[order.indexOf(0)], explanation: o.explanation, hint: o.hint, source: "code", verified: true,
  };
}

// ───────── Словари ─────────
type Person = { name: string; he: "he" | "she"; his: "his" | "her" };
const PEOPLE: Person[] = [
  ["Dilnoza Karimova", "she"], ["Aziz Rakhimov", "he"], ["Maria Lopez", "she"], ["Kenji Watanabe", "he"], ["Amara Okafor", "she"], ["Lucas Silva", "he"],
  ["Nodira Yusupova", "she"], ["Rustam Aliev", "he"], ["Priya Nair", "she"], ["Ahmed Hassan", "he"], ["Elena Petrova", "she"], ["Tomás García", "he"],
  ["Zarina Tursunova", "she"], ["Daniel Mensah", "he"], ["Leila Haddad", "she"], ["Sardor Umarov", "he"], ["Hana Kobayashi", "she"], ["Oliver Bennett", "he"],
].map(([name, he]) => ({ name, he: he as Person["he"], his: (he === "he" ? "his" : "her") as Person["his"] }));
const last = (p: Person) => p.name.split(" ").slice(-1)[0];

type Job = { one: string; many: string; field: string; work: string; thing: string; things: string };
const JOBS: Job[] = [
  { one: "marine biologist", many: "marine biologists", field: "coral reef ecology", work: "tracked the growth of coral colonies", thing: "underwater sensor", things: "underwater sensors" },
  { one: "historian", many: "historians", field: "Silk Road trade", work: "studied merchant letters from the fifteenth century", thing: "trade ledger", things: "trade ledgers" },
  { one: "civil engineer", many: "civil engineers", field: "bridge design", work: "tested new cable materials", thing: "steel cable", things: "steel cables" },
  { one: "astronomer", many: "astronomers", field: "exoplanets", work: "measured the light of distant stars", thing: "telescope camera", things: "telescope cameras" },
  { one: "linguist", many: "linguists", field: "endangered languages", work: "recorded stories told by elderly speakers", thing: "audio recording", things: "audio recordings" },
  { one: "chemist", many: "chemists", field: "battery materials", work: "compared dozens of salt mixtures", thing: "battery cell", things: "battery cells" },
  { one: "economist", many: "economists", field: "rural markets", work: "surveyed farmers about crop prices", thing: "price index", things: "price indexes" },
  { one: "botanist", many: "botanists", field: "desert plants", work: "collected seeds from dry riverbeds", thing: "seed sample", things: "seed samples" },
  { one: "architect", many: "architects", field: "earthquake-resistant housing", work: "designed homes with flexible frames", thing: "wooden frame", things: "wooden frames" },
  { one: "geologist", many: "geologists", field: "mountain glaciers", work: "drilled ice cores in the Pamir mountains", thing: "ice core", things: "ice cores" },
  { one: "computer scientist", many: "computer scientists", field: "machine translation", work: "trained models on bilingual dictionaries", thing: "translation model", things: "translation models" },
  { one: "sociologist", many: "sociologists", field: "urban migration", work: "interviewed families who moved to large cities", thing: "interview transcript", things: "interview transcripts" },
];
const PLACES = ["Samarkand", "Bukhara", "Khiva", "Nukus", "Lima", "Osaka", "Nairobi", "Oslo", "Tashkent", "Porto", "Hanoi", "Accra", "Quito", "Fergana", "Tbilisi", "Almaty"];
const YEARS = Array.from({ length: 40 }, (_, i) => 1975 + i);

// ───────── 1. Границы предложений ─────────
function genBoundary(seed: number): Question | null {
  const r = rng(seed);
  const p = pick(r, PEOPLE), j = pick(r, JOBS), place = pick(r, PLACES), n = int(r, 3, 12);
  const frames: [string, string, string][] = [
    [`For ${n} years, ${p.name}, a ${j.one} based in`, place, `${p.his} work on ${j.field} is now cited in textbooks around the world.`],
    [`${p.name} ${j.work} near`, place, `the results surprised even ${p.his} closest colleagues.`],
    [`The ${j.things} were finally delivered to the laboratory in`, place, `${p.name} began the first round of tests the next morning.`],
    [`In ${pick(r, YEARS)}, ${p.name} published a short report on ${j.field} from`, place, `it was later expanded into a widely read book.`],
  ];
  const [head, word, tail] = pick(r, frames);
  const first = tail.split(" ")[0];
  const rest = tail.slice(first.length);
  const semi = r() < 0.5;
  const correct = semi ? `${word}; ${first}` : `${word}. ${cap(first)}`;
  return mcq(`rwp-bd~${seed.toString(36)}`, {
    domain: SEC, skill: "Boundaries", difficulty: 2,
    passage: `${head} ______${rest}`,
    stem: "Which choice completes the text so that it conforms to the conventions of Standard English?",
    correct, wrong: [`${word}, ${first}`, `${word} ${first}`, `${word}, and, ${first}`],
    explanation: `Здесь встречаются два независимых предложения. Их можно разделить точкой или точкой с запятой. Одна запятая (comma splice) или отсутствие знака — ошибка, а «, and,» ставит лишнюю запятую после союза.`,
    hint: "Есть ли у обеих частей своё подлежащее и сказуемое? Если да — это два предложения.",
  }, r);
}

// ───────── 2. Согласование подлежащего и сказуемого ─────────
const HEADS: { head: string; plural: boolean; of: string }[] = [
  { head: "collection", plural: false, of: "handwritten manuscripts" }, { head: "results", plural: true, of: "the national survey" },
  { head: "analysis", plural: false, of: "the soil samples" }, { head: "recordings", plural: true, of: "the folk singer" },
  { head: "list", plural: false, of: "endangered species" }, { head: "photographs", plural: true, of: "the expedition" },
  { head: "report", plural: false, of: "the two research teams" }, { head: "measurements", plural: true, of: "the glacier" },
  { head: "archive", plural: false, of: "family letters" }, { head: "maps", plural: true, of: "the old city" },
];
const PREDS = ["available to researchers", "stored in a climate-controlled room", "described in detail in a new article", "on display at a museum in", "the focus of a documentary filmed in"];
function genAgreement(seed: number): Question | null {
  const r = rng(seed);
  const h = pick(r, HEADS), p = pick(r, PEOPLE), place = pick(r, PLACES);
  let pred = pick(r, PREDS);
  if (pred.endsWith(" in")) pred = `${pred} ${place}`;
  const present = r() < 0.6;
  const marker = present ? "currently" : `in ${pick(r, YEARS)}`;
  const correct = present ? (h.plural ? "are" : "is") : (h.plural ? "were" : "was");
  const wrong = present ? (h.plural ? ["is", "was", "has been"] : ["are", "were", "have been"]) : (h.plural ? ["was", "is", "has been"] : ["were", "are", "have been"]);
  const passage = present
    ? `Assembled over decades by ${p.name}, the ${h.head} of ${h.of} ______ ${marker} ${pred}.`
    : `According to ${p.name}, the ${h.head} of ${h.of} ______ first ${pred} ${marker}.`;
  return mcq(`rwp-ag~${seed.toString(36)}`, {
    domain: SEC, skill: "Subject-verb agreement", difficulty: h.plural ? 2 : 3,
    passage, stem: "Which choice completes the text so that it conforms to the conventions of Standard English?",
    correct, wrong,
    explanation: `Подлежащее — «${h.head}» (${h.plural ? "множественное" : "единственное"} число), а не «${h.of}» после of. ${present ? "Слово «currently» требует настоящего времени" : "Год в прошлом требует прошедшего времени"}: подходит «${correct}».`,
    hint: "Найдите главное существительное до предлога of — с ним и согласуется глагол.",
  }, r);
}

// ───────── 3. Местоимения ─────────
function genPronoun(seed: number): Question | null {
  const r = rng(seed);
  const j = pick(r, JOBS), place = pick(r, PLACES), p = pick(r, PEOPLE);
  const plural = r() < 0.5;
  const noun = plural ? j.things : j.thing;
  const kind = pick(r, ["subject", "possessive"] as const);
  if (kind === "subject") {
    return mcq(`rwp-pr~${seed.toString(36)}`, {
      domain: SEC, skill: "Pronoun-antecedent agreement", difficulty: 2,
      passage: `${p.name} moved the ${noun} to a new building in ${place} because ______ needed a cooler, drier room.`,
      stem: "Which choice completes the text so that it conforms to the conventions of Standard English?",
      correct: plural ? "they" : "it", wrong: plural ? ["it", "its", "their"] : ["they", "its", "them"],
      explanation: `Местоимение заменяет «${noun}» — ${plural ? "множественное число, поэтому they" : "единственное число, поэтому it"}. Притяжательные формы здесь не подходят: нужно подлежащее.`,
      hint: "К какому существительному относится местоимение и сколько его?",
    }, r);
  }
  return mcq(`rwp-pr~${seed.toString(36)}`, {
    domain: SEC, skill: "Pronoun-antecedent agreement", difficulty: 3,
    passage: `Visitors to the exhibition in ${place} praised the ${noun} for ______ simple, durable design, which ${p.name} developed over several years.`,
    stem: "Which choice completes the text so that it conforms to the conventions of Standard English?",
    correct: plural ? "their" : "its", wrong: plural ? ["its", "they're", "it's"] : ["it's", "their", "they're"],
    explanation: `Нужна притяжательная форма для «${noun}»: ${plural ? "their" : "its"}. «${plural ? "they're" : "it's"}» — это сокращение «${plural ? "they are" : "it is"}».`,
    hint: "Подставьте полную форму: «it is», «they are». Если смысл ломается, нужна притяжательная форма.",
  }, r);
}

// ───────── 4. Время глагола ─────────
const VERBS: { past: string; pres: string; perf: string; will: string; obj: (j: Job) => string }[] = [
  { past: "published", pres: "publishes", perf: "has published", will: "will publish", obj: (j) => `a study on ${j.field}` },
  { past: "designed", pres: "designs", perf: "has designed", will: "will design", obj: (j) => `a new ${j.thing}` },
  { past: "recorded", pres: "records", perf: "has recorded", will: "will record", obj: () => "interviews with local artisans" },
  { past: "mapped", pres: "maps", perf: "has mapped", will: "will map", obj: () => "the ancient irrigation canals" },
  { past: "organized", pres: "organizes", perf: "has organized", will: "will organize", obj: (j) => `an international conference on ${j.field}` },
];
function genTense(seed: number): Question | null {
  const r = rng(seed);
  const p = pick(r, PEOPLE), j = pick(r, JOBS), v = pick(r, VERBS), y = pick(r, YEARS);
  const frame = pick(r, ["past", "perfect", "future"] as const);
  const passage = frame === "past" ? `In ${y}, ${p.name}, a ${j.one}, ______ ${v.obj(j)}, which later shaped research on ${j.field}.`
    : frame === "perfect" ? `Since ${y}, ${p.name} ______ ${v.obj(j)} almost every year, building a record that few ${j.many} can match.`
    : `Next spring, ${p.name} ______ ${v.obj(j)}, the first such project in ${pick(r, PLACES)}.`;
  const correct = frame === "past" ? v.past : frame === "perfect" ? v.perf : v.will;
  // Для будущего не даём настоящее время: «Next spring she publishes» в английском тоже возможно.
  const wrong = frame === "past" ? [v.pres, v.perf, v.will] : frame === "perfect" ? [v.past, v.pres, v.will] : [v.past, v.perf, `had ${v.past}`];
  return mcq(`rwp-tn~${seed.toString(36)}`, {
    domain: SEC, skill: "Verb tense", difficulty: frame === "perfect" ? 3 : 2,
    passage, stem: "Which choice completes the text so that it conforms to the conventions of Standard English?",
    correct, wrong,
    explanation: frame === "past" ? `«In ${y}» — законченный момент в прошлом: нужно Past Simple «${v.past}».` : frame === "perfect" ? `«Since ${y}» — действие длится до сих пор: нужно Present Perfect «${v.perf}».` : `«Next spring» — будущее: «${v.will}».`,
    hint: "Ищите указатель времени: год, since, next…",
  }, r);
}

// ───────── 5. Притяжательный падеж ─────────
function genPossessive(seed: number): Question | null {
  const r = rng(seed);
  const j = pick(r, JOBS), place = pick(r, PLACES), p = pick(r, PEOPLE);
  const plural = r() < 0.5;
  const base = j.many.split(" ").pop()!.replace(/s$/, "");
  const lead = j.many.split(" ").slice(0, -1).join(" ");
  const w = (s: string) => (lead ? `${lead} ${s}` : s);
  const correct = plural ? w(`${base}s’`) : w(`${base}’s`);
  const wrong = plural ? [w(`${base}’s`), w(`${base}s`), w(`${base}s’s`)] : [w(`${base}s’`), w(`${base}s`), w(`${base}`)];
  const passage = plural
    ? `At a meeting in ${place}, two ${j.many} presented their findings on ${j.field}. The ______ conclusions were nearly identical, even though they had worked separately.`
    : `At a meeting in ${place}, ${p.name}, a ${j.one}, presented new findings on ${j.field}. The ______ conclusions challenged a long-held assumption.`;
  return mcq(`rwp-ps~${seed.toString(36)}`, {
    domain: SEC, skill: "Possessives", difficulty: plural ? 3 : 2,
    passage, stem: "Which choice completes the text so that it conforms to the conventions of Standard English?",
    correct, wrong,
    explanation: plural ? `Выводы принадлежат двум учёным: множественное число + апостроф после s — «${correct}».` : `Выводы принадлежат одному учёному: «${correct}» (апостроф + s).`,
    hint: "Сколько владельцев? Один — ’s, несколько (на -s) — s’.",
  }, r);
}

// ───────── 6. Переходы ─────────
type Rel = "contrast" | "result" | "addition" | "example";
const TR: Record<Rel, string[]> = {
  contrast: ["However", "Nevertheless", "In contrast"],
  result: ["Therefore", "As a result", "Consequently"],
  addition: ["Moreover", "In addition", "Furthermore"],
  example: ["For example", "For instance"],
};
const TR_RU: Record<Rel, string> = { contrast: "противопоставление", result: "следствие", addition: "добавление", example: "пример" };
function genTransition(seed: number): Question | null {
  const r = rng(seed);
  const p = pick(r, PEOPLE), j = pick(r, JOBS), place = pick(r, PLACES), n = int(r, 2, 9);
  const rel = pick(r, Object.keys(TR) as Rel[]);
  const pairs: Record<Rel, [string, string][]> = {
    contrast: [
      [`Most ${j.many} assumed that the new ${j.thing} would need years of testing.`, `${p.name} showed that it worked reliably after only ${n} weeks.`],
      [`Early attempts to study ${j.field} in ${place} relied on expensive equipment.`, `${p.name}'s method required little more than a notebook and a camera.`],
    ],
    result: [
      [`${p.name} discovered that the ${j.things} lost accuracy in cold weather.`, `the team moved all testing indoors for the winter.`],
      [`The project in ${place} received ${n} times more funding than expected.`, `${p.name} was able to hire additional assistants.`],
    ],
    addition: [
      [`${p.name} has led field research on ${j.field} in ${n} countries.`, `${p.he} has trained dozens of young ${j.many} at a university in ${place}.`],
      [`The ${j.things} used in ${place} are lighter than older models.`, `they come with free software for analyzing the data.`],
    ],
    example: [
      [`Many ${j.many} now share their raw data online.`, `${p.name} published every measurement from ${p.his} work in ${place}.`],
      [`Small changes in method can transform research on ${j.field}.`, `${p.name} doubled the accuracy of ${p.his} results simply by recording data at night.`],
    ],
  };
  const [s1, s2] = pick(r, pairs[rel]);
  const correct = pick(r, TR[rel]);
  const others = shuffled((Object.keys(TR) as Rel[]).filter((x) => x !== rel), r).slice(0, 3);
  return mcq(`rwp-tr~${seed.toString(36)}`, {
    domain: EI, skill: "Transitions", difficulty: rel === "example" ? 1 : 2,
    passage: `${s1} ______, ${s2}`,
    stem: "Which choice completes the text with the most logical transition?",
    correct, wrong: others.map((o) => pick(r, TR[o])),
    explanation: `Второе предложение — ${TR_RU[rel]} по отношению к первому, поэтому подходит «${correct}».`,
    hint: "Определите связь между предложениями до того, как смотреть варианты.",
  }, r);
}

// ───────── 7. Данные из таблицы (Command of Evidence: Quantitative) ─────────
const TOPICS: { what: string; unit: string; cats: string[] }[] = [
  { what: "Average yield of crops", unit: "tons per hectare", cats: ["Wheat", "Cotton", "Rice", "Barley", "Maize"] },
  { what: "Visitors to city museums", unit: "thousands per year", cats: ["History Museum", "Art Gallery", "Science Center", "Craft Museum", "Nature Museum"] },
  { what: "Students enrolled in after-school clubs", unit: "students", cats: ["Robotics", "Debate", "Chess", "Theater", "Volunteering"] },
  { what: "Electricity from renewable sources", unit: "percent of total", cats: ["Region A", "Region B", "Region C", "Region D", "Region E"] },
];
function genQuant(seed: number): Question | null {
  const r = rng(seed);
  const t = pick(r, TOPICS), p = pick(r, PEOPLE), j = pick(r, JOBS);
  const cats = shuffled(t.cats, r).slice(0, 4);
  const y1 = pick(r, [2012, 2014, 2016, 2018]), y2 = y1 + pick(r, [4, 5, 6]);
  const rows = cats.map((c) => {
    const a = int(r, 10, 60);
    return { c, a, b: Math.max(1, a + int(r, -15, 30)) };
  });
  // Утверждение: у одной категории — наибольший рост.
  const growth = rows.map((x) => x.b - x.a);
  const maxG = Math.max(...growth);
  if (growth.filter((g) => g === maxG).length > 1 || maxG <= 0) return null;
  const top = rows[growth.indexOf(maxG)];
  const others = rows.filter((x) => x !== top);
  const o1 = others[0], o2 = others[1];
  if (new Set(rows.map((x) => x.b)).size < 4) return null;
  const table = [`${t.what} (${t.unit})`, `Category | ${y1} | ${y2}`, ...rows.map((x) => `${x.c} | ${x.a} | ${x.b}`)].join("\n");
  return mcq(`rwp-qt~${seed.toString(36)}`, {
    domain: II, skill: "Command of Evidence: Quantitative", difficulty: 3,
    passage: `${table}\n\n${p.name}, a ${j.one}, claims that between ${y1} and ${y2}, ${top.c} showed the largest increase of any category in the table.`,
    stem: `Which choice most effectively uses data from the table to support ${last(p)}'s claim?`,
    correct: `${top.c} rose from ${top.a} to ${top.b}, an increase of ${maxG}, more than any other category.`,
    wrong: [
      `${o1.c} had a value of ${o1.b} in ${y2}, ${o1.b > top.b ? "higher" : "lower"} than ${top.c}.`,
      `${top.c} rose from ${top.a} to ${top.b + int(r, 3, 9)}, as did several other categories.`,
      `${o2.c} changed from ${o2.a} to ${o2.b} between ${y1} and ${y2}.`,
    ],
    explanation: `Утверждение — о наибольшем росте. Только верный вариант сравнивает рост ${top.c} (${top.a} → ${top.b}, +${maxG}) с остальными. Другие варианты описывают другие категории, сравнивают значения за один год или приводят неверные числа.`,
    hint: "Сначала точно сформулируйте утверждение, потом ищите вариант, который доказывает именно его — с верными числами.",
  }, r);
}

// ───────── 8. Синтез по заметкам (Rhetorical Synthesis) ─────────
function genSynthesis(seed: number): Question | null {
  const r = rng(seed);
  const p = pick(r, PEOPLE), j = pick(r, JOBS), place = pick(r, PLACES), y = pick(r, YEARS), n = int(r, 12, 90);
  const notes = [
    `${p.name} is a ${j.one} from ${place}.`,
    `In ${y}, ${p.he} ${j.work}.`,
    `${cap(p.his)} findings were based on ${n} ${j.things}.`,
    `${cap(p.he)} now teaches a course on ${j.field}.`,
  ];
  const goal = pick(r, ["year", "intro", "evidence"] as const);
  const sYear = `${p.name} ${j.work} in ${y}.`;
  const sIntro = `${p.name}, a ${j.one} from ${place}, now teaches a course on ${j.field}.`;
  const sEvidence = `${p.name}'s findings were based on ${n} ${j.things}.`;
  const sCourse = `${p.name} teaches a course on ${j.field}.`;
  const sPlace = `${p.name} comes from ${place}.`;
  const map = {
    year: { stem: `The student wants to emphasize when ${p.name} began the work. Which choice most effectively uses relevant information from the notes to accomplish this goal?`, correct: sYear, wrong: [sEvidence, sCourse, sPlace], ru: "когда началась работа — нужен год" },
    intro: { stem: `The student wants to introduce ${p.name} to an audience unfamiliar with ${p.his === "his" ? "him" : "her"}. Which choice most effectively uses relevant information from the notes to accomplish this goal?`, correct: sIntro, wrong: [sYear, sEvidence, sCourse], ru: "представить человека — нужно, кто он и откуда" },
    evidence: { stem: `The student wants to indicate how much material ${p.name}'s findings were based on. Which choice most effectively uses relevant information from the notes to accomplish this goal?`, correct: sEvidence, wrong: [sYear, sIntro, sPlace], ru: "объём материала — нужно число" },
  }[goal];
  return mcq(`rwp-sy~${seed.toString(36)}`, {
    domain: EI, skill: "Rhetorical Synthesis", difficulty: 2,
    passage: `While researching a topic, a student has taken the following notes:\n• ${notes.join("\n• ")}`,
    stem: map.stem, correct: map.correct, wrong: map.wrong,
    explanation: `Цель — ${map.ru}. Только верный вариант содержит именно эту информацию; остальные верны по фактам, но не решают задачу.`,
    hint: "Прочитайте цель в вопросе и ищите вариант, который выполняет именно её, а не просто пересказывает заметки.",
  }, r);
}

// ───────── 9. Слово в контексте ─────────
const WORDS: { frame: (p: Person, j: Job) => string; correct: string; wrong: string[]; ru: string }[] = [
  { frame: (p) => `Known for ${p.his} ______ approach, ${p.name} checked every measurement three times before sharing any result.`, correct: "meticulous", wrong: ["hasty", "careless", "reluctant"], ru: "тщательный — проверка три раза" },
  { frame: (p, j) => `Although the first results seemed promising, ${p.name} remained ______, warning that more ${j.things} would be needed before anyone could draw conclusions.`, correct: "cautious", wrong: ["certain", "careless", "triumphant"], ru: "осторожный — предупреждает о выводах" },
  { frame: (p, j) => `The ${j.thing} proved surprisingly ______: it continued to work after years of exposure to heat, dust, and heavy use.`, correct: "durable", wrong: ["fragile", "temporary", "decorative"], ru: "прочный — работает годами" },
  { frame: (p, j) => `${p.name}'s report on ${j.field} was praised for being ______: in just two pages, it explained ideas that usually fill entire books.`, correct: "concise", wrong: ["lengthy", "confusing", "repetitive"], ru: "краткий — две страницы" },
  { frame: (p) => `Rather than accepting the popular theory, ${p.name} was ______ of it, pointing out several facts that it could not explain.`, correct: "skeptical", wrong: ["supportive", "fond", "unaware"], ru: "скептичный — указывает на недостатки" },
  { frame: (p, j) => `The discovery was ______ for the field of ${j.field}: within a decade, nearly every textbook had been rewritten to include it.`, correct: "transformative", wrong: ["trivial", "predictable", "temporary"], ru: "преобразующий — переписали учебники" },
  { frame: (p) => `${p.name} hoped to ______ the debate by publishing all of ${p.his} data, allowing critics to check the results for themselves.`, correct: "resolve", wrong: ["prolong", "ignore", "invent"], ru: "разрешить спор — публикация данных" },
  { frame: (p, j) => `Because the ${j.things} were so ______, the team could carry all of them up the mountain in a single backpack.`, correct: "portable", wrong: ["expensive", "immobile", "ancient"], ru: "переносной — в одном рюкзаке" },
  { frame: (p) => `Colleagues described ${p.name} as ______: ${p.he} rarely spoke at meetings but listened closely to every argument.`, correct: "reserved", wrong: ["outspoken", "boastful", "impatient"], ru: "сдержанный — мало говорит" },
  { frame: (p, j) => `The evidence for the new theory of ${j.field} was ______; no single study proved it, but dozens of small findings pointed in the same direction.`, correct: "cumulative", wrong: ["decisive", "fabricated", "irrelevant"], ru: "накопленный — много мелких находок" },
  { frame: (p, j) => `${p.name} found the old instructions for the ${j.thing} ______: they could be read in several different ways, and each led to a different result.`, correct: "ambiguous", wrong: ["precise", "brief", "illegible"], ru: "двусмысленный — читается по-разному" },
  { frame: (p, j) => `Funding for research on ${j.field} was ______ that year, so ${p.name} had to choose only the most important experiments.`, correct: "scarce", wrong: ["plentiful", "illegal", "unnecessary"], ru: "скудный — пришлось выбирать" },
  { frame: (p) => `${p.name} was ______ in ${p.his} work: ${p.he} returned to the same field site every week for eleven years, even in winter.`, correct: "persistent", wrong: ["occasional", "reluctant", "indifferent"], ru: "упорный — каждую неделю 11 лет" },
  { frame: (p, j) => `The two ${j.many} reached ______ conclusions: one argued that the effect was real, while the other insisted it was a measurement error.`, correct: "conflicting", wrong: ["identical", "tentative", "obvious"], ru: "противоречащие — один «за», другой «против»" },
  { frame: (p, j) => `Before the study, little was known about ${j.field}; ${p.name}'s work helped ______ several long-standing mysteries.`, correct: "illuminate", wrong: ["obscure", "create", "ignore"], ru: "прояснить — раньше было мало известно" },
  { frame: (p, j) => `The ${j.thing} was designed to be ______, so researchers with no technical training could set it up in minutes.`, correct: "accessible", wrong: ["complex", "exclusive", "fragile"], ru: "доступный — без подготовки за минуты" },
  { frame: (p) => `Instead of making bold claims, ${p.name} offered a ______ interpretation of the data, noting that other explanations were still possible.`, correct: "tentative", wrong: ["definitive", "careless", "hostile"], ru: "предварительный — возможны другие объяснения" },
  { frame: (p, j) => `Some critics called the project ______, arguing that its cost was far greater than any benefit it could bring to ${j.field}.`, correct: "wasteful", wrong: ["efficient", "modest", "essential"], ru: "расточительный — затраты больше пользы" },
];
function genWords(seed: number): Question | null {
  const r = rng(seed);
  const w = pick(r, WORDS), p = pick(r, PEOPLE), j = pick(r, JOBS);
  return mcq(`rwp-wd~${seed.toString(36)}`, {
    domain: CS, skill: "Words in Context", difficulty: 2,
    passage: w.frame(p, j),
    stem: "Which choice completes the text with the most logical and precise word or phrase?",
    correct: w.correct, wrong: w.wrong,
    explanation: `Подсказка в самом тексте: ${w.ru}. Поэтому — «${w.correct}».`,
    hint: "Найдите в предложении слова, которые объясняют пропуск, и подберите слово по смыслу до просмотра вариантов.",
  }, r);
}

const GENS: Record<string, (seed: number) => Question | null> = {
  bd: genBoundary, ag: genAgreement, pr: genPronoun, tn: genTense, ps: genPossessive, tr: genTransition, qt: genQuant, sy: genSynthesis, wd: genWords,
};
export const RW_PROC_KINDS = Object.keys(GENS);

/** Вопрос по ID «rwp-<вид>~<сид>». */
export function makeRwProc(id: string): Question | null {
  const m = id.match(/^rwp-([a-z]{2})~([0-9a-z]{1,8})$/);
  if (!m || !GENS[m[1]]) return null;
  const q = GENS[m[1]](parseInt(m[2], 36));
  return q && q.id === id ? q : null;
}
