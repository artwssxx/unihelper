import type { Passage, Question } from "../types";
import { rng } from "./satMath";
import { withAnswerRules } from "../ieltsAnswer";

// IELTS Academic Reading — процедурные тексты: каждый текст собирается из набора фактов по сиду, а вопросы
// строятся из тех же фактов, поэтому ответ однозначен по построению: TRUE — пересказ факта, FALSE — прямое
// противоречие (число, порядок событий), NOT GIVEN — то, о чём текст молчит. Запасной вариант, когда
// невиденные тесты пула ИИ закончились. ID текста: «rdp-<тема><позиция>~<сид>», вопроса — «…-<номер>».

type R = () => number;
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
const TFNG = ["TRUE", "FALSE", "NOT GIVEN"];
const T = "A", F = "B", NG = "C";
const LETTERS = ["A", "B", "C", "D"];

type Raw =
  | { kind: "tfng"; stem: string; answer: typeof T | typeof F | typeof NG; why: string }
  | { kind: "mcq"; stem: string; correct: string; wrong: string[]; why: string }
  | { kind: "gap"; stem: string; answer: string; accept?: string[]; why: string };
type Built = { title: string; paragraphs: string[]; questions: Raw[] };

const NAMES = ["Dr Farida Saidova", "Professor Alan Reeves", "Dr Malika Ergasheva", "Dr Kofi Asante", "Professor Ines Duarte", "Dr Bekzod Nazarov", "Dr Yuki Tanaka", "Professor Sofia Lindqvist", "Dr Omar Khalil", "Dr Gulnora Rashidova"];
const short = (n: string) => n.split(" ").slice(-1)[0];
const TOWNS = ["Qoravul", "Sarytepa", "Mirzabod", "Oqsuv", "Yangiqal'a", "Tolqinobod", "Shirinsoy", "Beshtepa"];
const words = (n: number) => ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"][n] ?? String(n);

// ───────── Тема 1: ремесло маленького города ─────────
const CRAFTS = [
  { name: "silk weaving", product: "silk scarves", material: "mulberry leaves", step: "the leaves are fed to silkworms, whose cocoons are boiled and unwound into thread", tool: "looms", toolAdj: "wooden" },
  { name: "pottery", product: "blue-glazed bowls", material: "red clay", step: "the clay is soaked in water for several weeks before it is shaped", tool: "kilns", toolAdj: "brick" },
  { name: "paper making", product: "mulberry paper", material: "mulberry bark", step: "the bark is boiled and beaten into a soft pulp", tool: "mortars", toolAdj: "stone" },
  { name: "carpet weaving", product: "wool carpets", material: "sheep wool", step: "the wool is washed, spun and coloured with plant dyes", tool: "frames", toolAdj: "upright" },
  { name: "knife making", product: "steel knives", material: "scrap steel", step: "the steel is heated and hammered dozens of times", tool: "forges", toolAdj: "charcoal" },
];
const CAUSES = ["cheap factory-made goods began to arrive by railway", "the main trade route moved further north", "a long drought destroyed the trees that supplied the raw material", "young people left the town to work in the capital"];
const METHODS = ["opened a free training school for teenagers", "began selling the products through an online shop", "invited designers from abroad to create new patterns", "organised an annual festival for craftspeople"];
const ROLES = ["a retired schoolteacher", "a young engineer", "the director of the local museum", "a former bank clerk"];

function craft(r: R): Built {
  const town = pick(r, TOWNS), c = pick(r, CRAFTS), cause = pick(r, CAUSES), method = pick(r, METHODS), role = pick(r, ROLES);
  const reviver = pick(r, NAMES.map((n) => n.replace(/^(Dr|Professor) /, "")));
  const days = int(r, 3, 12), peakYear = int(r, 1890, 1925), peakWs = int(r, 6, 15) * 10, workers = peakWs * int(r, 6, 12);
  const declineYear = int(r, 1935, 1965), lowWs = int(r, 2, 8), revivalYear = int(r, 1995, 2016), nowWs = int(r, 12, 40), countries = int(r, 4, 25);
  const paragraphs = [
    `For several centuries, the small town of ${town} has been known for its ${c.name}. Travellers who passed through the region often mentioned the quality of its ${c.product}, and some of the oldest examples are now kept in museums far from Central Asia.`,
    `The town lies at the edge of a fertile valley, where rivers coming down from the mountains made it possible to grow crops and keep animals even in dry years. For much of its history, ${town} also stood on a busy caravan route, and the constant flow of traders helped local craftspeople learn new techniques and sell their work far beyond the valley.`,
    `Skills were traditionally passed from parents to children. An apprentice usually spent several years preparing materials and cleaning tools before being allowed to make a complete piece, and even longer before being trusted to sell work under the family name. Many workshops kept their methods secret, so that small differences in colour or shape could reveal which family had made a particular item.`,
    `The work is slow and demanding. It begins with ${c.material}: ${c.step}. Craftspeople still rely on ${c.toolAdj} ${c.tool} that differ little from those used by their great-grandparents, and a single piece can take up to ${days} days to complete.`,
    `The industry reached its peak in ${peakYear}, when ${town} had about ${peakWs} workshops employing around ${workers} people. Merchants came from neighbouring regions to buy goods in bulk, and many families depended entirely on the trade.`,
    `Designs were never purely decorative. Many patterns carried meanings that local buyers understood immediately: some symbolised a good harvest, others protection or a long life. Older residents can still explain these symbols, although younger buyers often choose items simply because they like the colours.`,
    `The decline came quickly. In ${declineYear}, ${cause}, and demand for hand-made goods collapsed. Within two decades, only ${lowWs} workshops were still operating, and several traditional techniques were close to being forgotten.`,
    `The revival began in ${revivalYear}, when ${reviver}, ${role}, ${method}. At first, few people believed the idea would succeed, but within a few years a new generation of craftspeople had learned the old techniques.`,
    `Today, ${town} has ${nowWs} workshops, and its ${c.product} are sold in ${countries} countries. Some experts warn, however, that rising demand may tempt producers to replace traditional methods with faster, cheaper ones.`,
  ];
  const otherMat = shuffled(CRAFTS.filter((x) => x !== c).map((x) => x.material), r).slice(0, 3);
  return {
    title: `The ${c.name.replace(/\b\w/g, (x) => x.toUpperCase())} of ${town}`,
    paragraphs,
    questions: [
      { kind: "tfng", stem: `Producing one piece can take more than a week.`, answer: days > 7 ? T : F, why: `В тексте: «up to ${days} days» — ${days > 7 ? "больше недели, TRUE" : "не больше недели, FALSE"}.` },
      { kind: "tfng", stem: `In ${peakYear}, there were about ${peakWs} workshops in ${town}.`, answer: T, why: `«${town} had about ${peakWs} workshops» — TRUE.` },
      { kind: "tfng", stem: `By the end of the decline, more than ${lowWs + 10} workshops were still operating.`, answer: F, why: `Осталось только ${lowWs} мастерских — FALSE.` },
      { kind: "tfng", stem: `${reviver} had studied ${c.name} abroad before starting the revival.`, answer: NG, why: "Об учёбе за границей в тексте ничего нет — NOT GIVEN." },
      { kind: "tfng", stem: `The revival started before the industry declined.`, answer: F, why: `Спад — ${declineYear}, возрождение — ${revivalYear}: сначала спад, FALSE.` },
      { kind: "tfng", stem: `The national government paid for the revival project.`, answer: NG, why: "Кто платил, в тексте не сказано — NOT GIVEN." },
      { kind: "mcq", stem: `According to the passage, what happened in ${declineYear}?`, correct: cause.replace(/^./, (x) => x.toUpperCase()), wrong: shuffled(CAUSES.filter((x) => x !== cause), r).map((x) => x.replace(/^./, (y) => y.toUpperCase())), why: `Абзац о спаде: «In ${declineYear}, ${cause}».` },
      { kind: "mcq", stem: `What did ${reviver} do in ${revivalYear}?`, correct: method.replace(/^./, (x) => x.toUpperCase()), wrong: shuffled(METHODS.filter((x) => x !== method), r).map((x) => x.replace(/^./, (y) => y.toUpperCase())), why: `«${reviver}, ${role}, ${method}».` },
      { kind: "mcq", stem: `Which raw material is used at the start of the process?`, correct: c.material, wrong: otherMat, why: `«It begins with ${c.material}».` },
      { kind: "mcq", stem: `What concern do some experts have about the future?`, correct: "Producers may switch to faster, cheaper methods", wrong: ["The town may run out of raw materials", "Too few young people want to learn the craft", "Foreign buyers may stop ordering the products"], why: "Последний абзац: спрос может подтолкнуть к более быстрым и дешёвым методам." },
      { kind: "gap", stem: `Craftspeople still use ${c.toolAdj} __________ similar to those of earlier generations.`, answer: c.tool, accept: [`${c.toolAdj} ${c.tool}`], why: `«${c.toolAdj} ${c.tool}».` },
      { kind: "gap", stem: `At the industry's peak, around __________ people worked in the workshops.`, answer: String(workers), why: `«employing around ${workers} people».` },
      { kind: "gap", stem: `The town's products are now sold in __________ countries.`, answer: String(countries), why: `«sold in ${countries} countries».` },
    ],
  };
}

// ───────── Тема 2: полевое исследование вида ─────────
const SPECIES = [
  { name: "the Fergana mountain hare", kind: "hare", habitat: "rocky slopes", food: "the bark of young shrubs", method: "small GPS collars", tool: ["collars", "GPS collars"], count: "hares" },
  { name: "the Kyzylkum desert tortoise", kind: "tortoise", habitat: "sandy plains", food: "spring flowers", method: "radio tags glued to the shell", tool: ["radio tags", "tags"], count: "tortoises" },
  { name: "the Pamir snow finch", kind: "finch", habitat: "high meadows", food: "insects and seeds", method: "lightweight leg rings", tool: ["rings", "leg rings"], count: "birds" },
  { name: "the Chatkal river trout", kind: "trout", habitat: "cold mountain streams", food: "insect larvae", method: "electronic tags", tool: ["tags", "electronic tags"], count: "fish" },
];
const FINDINGS = [
  ["moved to higher ground earlier each year", "rising spring temperatures"],
  ["became active mainly at night during hot summers", "daytime heat"],
  ["travelled much further in search of food than expected", "a shortage of food near the nests"],
  ["produced fewer young in dry years", "low rainfall"],
];
const UNIS = ["Samarkand State University", "the University of Lisbon", "Kyoto University", "the University of Ghana", "Uppsala University"];

function science(r: R): Built {
  const s = pick(r, SPECIES), who = pick(r, NAMES), uni = pick(r, UNIS), [finding, cause] = pick(r, FINDINGS);
  const start = int(r, 2008, 2016), years = int(r, 4, 9), sites = int(r, 3, 9), animals = int(r, 6, 30) * 10;
  const temp = int(r, 28, 38), pct = int(r, 15, 45), plan = pick(r, ["extend the study to neighbouring countries", "work with farmers to protect key areas", "use drones to count populations", "publish all the data openly"]);
  const paragraphs = [
    `Until recently, surprisingly little was known about ${s.name}, which lives on the ${s.habitat} of Central Asia. Most earlier descriptions were based on a handful of sightings, and no one had followed individual animals over a long period.`,
    `Biologists had long suspected that the ${s.kind} plays an important role in its environment. Animals of this kind help to spread seeds, control the numbers of smaller creatures and serve as food for larger predators, so a sharp change in their behaviour could affect many other species. Yet without reliable data, it was impossible to say whether the population was stable, growing or in decline.`,
    `In ${start}, a team led by ${who} of ${uni} set out to change this. Over ${years} years, the researchers monitored ${animals} ${s.count} at ${sites} sites, using ${s.method} to record where each animal went and when.`,
    `Collecting the data was not easy. The devices had to be light enough not to disturb the animals, strong enough to survive rain, dust and extreme temperatures, and cheap enough to be replaced when they were lost. Every few weeks, members of the team walked for hours to reach remote sites, where they downloaded information, checked the equipment and recorded what they saw.`,
    `The main diet of the ${s.kind} turned out to be ${s.food}. The team also discovered that the animals ${finding}. According to ${short(who)}, the most likely explanation is ${cause}.`,
    `The data revealed a clear threshold: once air temperatures rose above ${temp} degrees Celsius, activity during the day fell by about ${pct} per cent. "We did not expect the effect to be so sudden," ${short(who)} says.`,
    `The team also compared its records with weather data collected over the same period. Years with unusually warm springs stood out clearly: in those years, the animals changed their daily routines earlier and more sharply than in cooler years. Local herders who were interviewed by the researchers described similar changes, although their observations were not part of the official study.`,
    `Not everyone is convinced. Some ecologists argue that ${sites} sites are too few to represent the whole region, and that the tracking devices themselves may have changed the animals' behaviour.`,
    `The team now plans to ${plan}. ${short(who)} believes that long-term studies of this kind are the only way to understand how wildlife is responding to a changing climate.`,
  ];
  const wrongFindings = shuffled(FINDINGS.filter(([f]) => f !== finding).map(([f]) => f), r);
  return {
    title: `Following ${s.name.replace(/^the /, "the ")}`.replace(/^Following the/, "Tracking the"),
    paragraphs,
    questions: [
      { kind: "tfng", stem: `Before ${start}, individual ${s.count} had never been followed over a long period.`, answer: T, why: "«no one had followed individual animals over a long period» — TRUE." },
      { kind: "tfng", stem: `The study lasted less than three years.`, answer: F, why: `Исследование шло ${years} лет — FALSE.` },
      { kind: "tfng", stem: `The researchers worked at more than ${sites + 5} sites.`, answer: F, why: `Мест было ${sites} — FALSE.` },
      { kind: "tfng", stem: `The team received funding from an international organisation.`, answer: NG, why: "О финансировании ничего не сказано — NOT GIVEN." },
      { kind: "tfng", stem: `Daytime activity dropped sharply above ${temp} degrees Celsius.`, answer: T, why: `«above ${temp} degrees… activity… fell by about ${pct} per cent», и эффект «so sudden» — TRUE.` },
      { kind: "tfng", stem: `All ecologists accept the team's conclusions.`, answer: F, why: "«Not everyone is convinced» — FALSE." },
      { kind: "tfng", stem: `${short(who)} has studied the same species in South America.`, answer: NG, why: "Об этом в тексте нет — NOT GIVEN." },
      { kind: "mcq", stem: `What did the team discover about the animals' behaviour?`, correct: `They ${finding}`, wrong: wrongFindings.map((f) => `They ${f}`), why: `«the animals ${finding}».` },
      { kind: "mcq", stem: `What is one criticism of the study mentioned in the passage?`, correct: "The number of sites may be too small", wrong: ["The study lasted too long to be useful", "The team ignored the animals' diet", "The results were published too late"], why: `Критики считают, что ${sites} мест мало.` },
      { kind: "mcq", stem: `What does the team plan to do next?`, correct: plan.replace(/^./, (x) => x.toUpperCase()), wrong: shuffled(["extend the study to neighbouring countries", "work with farmers to protect key areas", "use drones to count populations", "publish all the data openly"].filter((x) => x !== plan), r).map((x) => x.replace(/^./, (y) => y.toUpperCase())), why: `«The team now plans to ${plan}».` },
      { kind: "gap", stem: `The researchers used __________ to track each animal.`, answer: s.tool[0], accept: s.tool.slice(1), why: `«using ${s.method}».` },
      { kind: "gap", stem: `In total, the team monitored __________ ${s.count}.`, answer: String(animals), why: `«monitored ${animals} ${s.count}».` },
      { kind: "gap", stem: `Above the temperature threshold, daytime activity fell by about __________ per cent.`, answer: String(pct), why: `«fell by about ${pct} per cent».` },
    ],
  };
}

// ───────── Тема 3: история изобретения ─────────
const DEVICES = [
  { name: "a solar-powered water pump", users: "small farms", problem: "diesel fuel was expensive and hard to obtain", part: "panel" },
  { name: "a low-cost hearing aid", users: "rural schools", problem: "existing devices cost more than a teacher's monthly salary", part: "microphone" },
  { name: "a clay water filter", users: "mountain villages", problem: "many wells were polluted after floods", part: "cartridge" },
  { name: "an early-warning sensor for earthquakes", users: "school buildings", problem: "older warning systems reacted too slowly", part: "sensor" },
];
const FAILS = ["the casing cracked in freezing weather", "the battery overheated in direct sunlight", "the device was too heavy to carry", "users found the instructions confusing"];

function tech(r: R): Built {
  const d = pick(r, DEVICES), who = pick(r, NAMES), fail = pick(r, FAILS);
  const startYear = int(r, 2006, 2015), team = int(r, 3, 9), protos = int(r, 5, 25), costFrom = int(r, 12, 40) * 10, costTo = int(r, 2, 10) * 5, users = int(r, 3, 60) * 100, award = int(r, startYear + 4, startYear + 9);
  if (costTo >= costFrom) return tech(r);
  const paragraphs = [
    `When ${who} first visited ${d.users} in the region, the problem was obvious: ${d.problem}. The idea that followed — ${d.name} — took years to turn into a working product.`,
    `The project began in ${startYear} with a team of only ${words(team)} people, most of them recent graduates. They built ${protos} prototypes before they were satisfied with the design. In one of the earliest field tests, ${fail}, and the team had to start again almost from the beginning.`,
    `From the start, the team insisted on testing every version with the people who would actually use it. Prototypes were left with families and staff for several weeks, and the designers returned regularly to ask what had worked and what had not. This approach was slower than testing in a laboratory, but it revealed problems that no one in the team had anticipated.`,
    `Cost was the central challenge. The first working version cost about ${costFrom} dollars to produce, far more than most of the intended users could afford. By redesigning the ${d.part} and using locally available materials, the team eventually reduced the cost to ${costTo} dollars.`,
    `Production was another challenge. Instead of building a large factory, the team trained small local workshops to assemble the devices from standard parts. This kept transport costs low and meant that repairs could be carried out close to where the devices were used. It also created a number of skilled jobs in places where such work had been rare.`,
    `Recognition came in ${award}, when the project won a national innovation prize. ${short(who)} insists, however, that the most important feedback came not from judges but from the people who used the device every day.`,
    `Today, more than ${users} devices are in use. The team has resisted offers to sell the design to a large manufacturer, arguing that this could push the price up again.`,
    `Interest has also come from other regions with similar problems. Several organisations have asked for permission to adapt the design, and the team has published simplified drawings so that others can learn from its experience, while keeping control over the most important technical details.`,
    `Critics point out that the device still needs regular maintenance, which can be difficult in remote areas. ${short(who)} accepts this, but argues that training local technicians is a better solution than making the device more complex.`,
  ];
  return {
    title: `From Prototype to Practice: ${d.name.replace(/^an? /, "").replace(/^./, (x) => x.toUpperCase())}`,
    paragraphs,
    questions: [
      { kind: "tfng", stem: `The original team consisted mainly of experienced engineers.`, answer: F, why: "«most of them recent graduates» — FALSE." },
      { kind: "tfng", stem: `The team made more than ${Math.max(2, protos - 3)} prototypes.`, answer: T, why: `Прототипов было ${protos} — TRUE.` },
      { kind: "tfng", stem: `The first working version was cheaper than the final one.`, answer: F, why: `Сначала ${costFrom} долларов, потом ${costTo} — FALSE.` },
      { kind: "tfng", stem: `The team sold the design to a large manufacturer.`, answer: F, why: "«resisted offers to sell the design» — FALSE." },
      { kind: "tfng", stem: `${short(who)} grew up in one of the communities that now use the device.`, answer: NG, why: "О детстве изобретателя ничего не сказано — NOT GIVEN." },
      { kind: "tfng", stem: `The device requires regular maintenance.`, answer: T, why: "«still needs regular maintenance» — TRUE." },
      { kind: "tfng", stem: `The prize money was used to build a factory.`, answer: NG, why: "О деньгах премии ничего не сказано — NOT GIVEN." },
      { kind: "mcq", stem: `What went wrong in one of the early field tests?`, correct: fail.replace(/^./, (x) => x.toUpperCase()), wrong: shuffled(FAILS.filter((x) => x !== fail), r).map((x) => x.replace(/^./, (y) => y.toUpperCase())), why: `«${fail}».` },
      { kind: "mcq", stem: `How did the team reduce the cost of the device?`, correct: `By redesigning the ${d.part} and using local materials`, wrong: ["By selling the design to a manufacturer", "By reducing the number of prototypes", "By moving production abroad"], why: `«By redesigning the ${d.part} and using locally available materials».` },
      { kind: "mcq", stem: `According to ${short(who)}, what is the best response to the maintenance problem?`, correct: "Training local technicians", wrong: ["Making the device more complex", "Selling spare parts online", "Replacing the device every year"], why: "«training local technicians is a better solution»." },
      { kind: "gap", stem: `The project started in __________ with a small team.`, answer: String(startYear), why: `«The project began in ${startYear}».` },
      { kind: "gap", stem: `The final cost of the device was __________ dollars.`, answer: String(costTo), why: `«reduced the cost to ${costTo} dollars».` },
      { kind: "gap", stem: `The project won a national prize in __________.`, answer: String(award), why: `«Recognition came in ${award}».` },
      { kind: "gap", stem: `Today, more than __________ devices are in use.`, answer: String(users), why: `«more than ${users} devices are in use».` },
    ],
  };
}

const TOPICS = { craft, science, tech } as const;
type Topic = keyof typeof TOPICS;
const ORDER: Topic[] = ["craft", "science", "tech"];

/** Текст и вопросы одного процедурного текста; pos — номер текста в тесте (1–3), start — номер первого вопроса. */
function passageQuestions(topic: Topic, pos: number, seed: number, start: number): { passage: Passage; questions: Question[] } {
  const r = rng(seed * 31 + pos);
  const b = TOPICS[topic](r);
  const pid = `rdp-${topic}${pos}~${seed.toString(36)}`;
  const n = b.questions.length;
  const groups = { tfng: b.questions.filter((q) => q.kind === "tfng").length, mcq: b.questions.filter((q) => q.kind === "mcq").length };
  const label = (kind: Raw["kind"], from: number, to: number) =>
    kind === "tfng" ? `Questions ${from}–${to}. Do the following statements agree with the information in Reading Passage ${pos}? Choose TRUE, FALSE or NOT GIVEN.`
      : kind === "mcq" ? `Questions ${from}–${to}. Choose the correct letter, A, B, C or D.`
      : `Questions ${from}–${to}. Complete the sentences below. Choose NO MORE THAN TWO WORDS AND/OR A NUMBER from the passage for each answer.`;
  const ranges = { tfng: [start, start + groups.tfng - 1], mcq: [start + groups.tfng, start + groups.tfng + groups.mcq - 1], gap: [start + groups.tfng + groups.mcq, start + n - 1] };
  const seen = new Set<string>();
  const questions = b.questions.map((q, i): Question => {
    const id = `${pid}-${i}`;
    const group = seen.has(q.kind) ? undefined : label(q.kind, ranges[q.kind][0], ranges[q.kind][1]);
    seen.add(q.kind);
    const base = { id, exam: "ielts" as const, section: "reading" as const, domain: `Passage ${pos}`, difficulty: (pos === 1 ? 1 : pos === 2 ? 2 : 3) as 1 | 2 | 3, passageId: pid, ...(group ? { group } : {}), source: "code" as const, verified: true, explanation: q.why };
    if (q.kind === "tfng") return { ...base, skill: "True/False/Not Given", stem: q.stem, choices: TFNG, answerType: "mcq", answer: q.answer };
    if (q.kind === "gap") return { ...base, skill: "Sentence completion", stem: q.stem, answerType: "text", answer: q.answer, accept: q.accept };
    const qr = rng(seed * 97 + i + pos);
    const opts = [q.correct, ...q.wrong.slice(0, 3)];
    const order = shuffled([0, 1, 2, 3], qr);
    return { ...base, skill: "Multiple choice", stem: q.stem, choices: order.map((k) => opts[k]), answerType: "mcq", answer: LETTERS[order.indexOf(0)] };
  });
  return { passage: { id: pid, title: b.title, text: b.paragraphs.join("\n\n") }, questions: withAnswerRules(questions) };
}

/** Новый процедурный тест: три текста (ремесло, исследование, изобретение), 40 вопросов. */
export function buildProcReadingTest(rand: () => number): { passages: Passage[]; questions: Question[] } {
  const seed = Math.floor(rand() * 2_000_000_000) + 1;
  const passages: Passage[] = [];
  const questions: Question[] = [];
  ORDER.forEach((topic, i) => {
    const p = passageQuestions(topic, i + 1, seed, questions.length + 1);
    passages.push(p.passage);
    questions.push(...p.questions);
  });
  return { passages, questions };
}

/** Вопрос процедурного теста по ID (для проверки ответов на сервере). */
export function makeReadingProc(id: string): Question | null {
  const m = id.match(/^rdp-(craft|science|tech)([123])~([0-9a-z]{1,8})-(\d{1,2})$/);
  if (!m) return null;
  const pos = Number(m[2]);
  const seed = parseInt(m[3], 36);
  let start = 1;
  for (let i = 1; i < pos; i++) start += passageQuestions(ORDER[i - 1], i, seed, start).questions.length;
  const p = passageQuestions(m[1] as Topic, pos, seed, start);
  return p.questions.find((q) => q.id === id) ?? null;
}

/** Тексты процедурного теста по ID вопросов (для показа результата). */
export function procPassages(ids: string[]): Passage[] {
  const pids = [...new Set(ids.filter((x) => x.startsWith("rdp-")).map((x) => x.replace(/-\d{1,2}$/, "")))];
  return pids.map((pid) => {
    const m = pid.match(/^rdp-(craft|science|tech)([123])~([0-9a-z]{1,8})$/);
    if (!m) return null;
    const pos = Number(m[2]), seed = parseInt(m[3], 36);
    let start = 1;
    for (let i = 1; i < pos; i++) start += passageQuestions(ORDER[i - 1], i, seed, start).questions.length;
    return passageQuestions(m[1] as Topic, pos, seed, start).passage;
  }).filter((p): p is Passage => Boolean(p));
}
