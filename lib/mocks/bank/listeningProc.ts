import { rng } from "./satMath";
import { withAnswerRules } from "../ieltsAnswer";
import { GROUP_TEXT, type LLine, type LSpeaker, type ListeningPart, type ListeningTest } from "../listening";
import { buildMap, mapLetters } from "../listeningMap";
import type { Question } from "../types";

// IELTS Listening — процедурные тесты без ИИ: сценарий каждой части собирается кодом из фактов по сиду, вопросы — из
// тех же фактов, поэтому ответ однозначен по построению. В записи есть ловушки, как на экзамене: говорящий сначала
// называет неверный вариант, потом поправляется. Запасной вариант, когда тестов с записью (пул, scripts/listening)
// нет: такой тест озвучивает браузер (только лёгкий режим) или сборщик тестов (TTS). ID теста — «lsp-<сид>»,
// вопроса — «lsp-<сид>-<номер 1–40>», части — «lsp-<сид>-p<1–4>».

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
const L = "ABCDEFGH";
const spell = (w: string) => w.toUpperCase().split("").join("-");
const capital = (s: string) => s[0].toUpperCase() + s.slice(1);

type Accent = LSpeaker["accent"];
const ACCENTS: Accent[] = ["british", "british", "australian", "american", "newzealand", "canadian"];
const F_NAMES = ["Emma", "Sophie", "Hannah", "Laura", "Megan", "Rachel", "Chloe", "Grace", "Lucy", "Amira", "Nadia", "Kate"];
const M_NAMES = ["James", "Daniel", "Tom", "Oliver", "Ben", "Sam", "Adam", "Ryan", "Jack", "Karim", "Leo", "Matt"];
const SURNAMES = ["Hartley", "Pembroke", "Caldwell", "Fenwick", "Ashby", "Thornton", "Whitlock", "Redfern", "Kingsley", "Marlow", "Brannigan", "Ellison"];
const STREETS = ["Mill", "Bridge", "Castle", "Orchard", "Chapel", "Meadow", "Station", "Harbour", "Willow", "Granary"];
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const SOURCES = ["newspaper", "radio", "poster", "website", "leaflet", "magazine"];
const NUM_WORD = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];

function person(r: R, gender: "f" | "m", id: string, role: string, used: Set<string>): LSpeaker {
  const pool = (gender === "f" ? F_NAMES : M_NAMES).filter((n) => !used.has(n));
  const name = pick(r, pool);
  used.add(name);
  return { id, name, gender, role, accent: pick(r, ACCENTS) };
}

interface Draft { kind: "text" | "mcq"; skill: Question["skill"]; stem: string; answer: string; accept?: string[]; choices?: string[]; why: string; group?: string; rules?: Question["rules"] }

// ───────── Part 1: телефонный разговор, форма и заметки ─────────

const P1 = [
  {
    key: "sports", form: "GREENFIELD SPORTS CENTRE — NEW MEMBERS", org: "Greenfield Sports Centre", who: "a receptionist at a sports centre", caller: "someone who wants to join",
    want: "I'd like to join the sports centre, please. A friend of mine goes there and recommends it.",
    dayQ: "Which day would you like to come in for your fitness check?", peopleQ: "How many people will be on the family membership?", priceLabel: "Monthly fee: £", priceQ: "the monthly fee",
    notes: [
      { note: "Free parking behind the ______", line: "Parking is free, but please use the spaces behind the library, not the ones at the front.", answer: "library" },
      { note: "Lockers need a ______", line: "The lockers in the changing rooms need a coin, so do bring one with you.", answer: "coin" },
      { note: "Classes must be booked by ______", line: "All the classes have to be booked by email — we stopped taking bookings by phone last year.", answer: "email" },
      { note: "Bring a ______ for the first session", line: "For your first session, please bring a towel; we don't hire them out.", answer: "towel" },
      { note: "Pool closed on the first ______ of each month", line: "The pool is closed for cleaning on the first Sunday of each month.", answer: "Sunday" },
    ],
  },
  {
    key: "cottage", form: "HOLIDAY COTTAGE BOOKING", org: "Seaview Holiday Cottages", who: "an agent at a holiday cottage company", caller: "a woman who is booking a cottage",
    want: "Hello. I'm calling about one of your cottages by the sea. I'd like to book it for a week in the summer.",
    dayQ: "Which day of the week would you like to arrive?", peopleQ: "And how many people will be staying?", priceLabel: "Price per night: £", priceQ: "the price per night",
    notes: [
      { note: "Collect the key from the ______", line: "When you arrive, you collect the key from the bakery on the corner — they keep it for us.", answer: "bakery" },
      { note: "Bring your own ______", line: "Bed linen is provided, but you'll need to bring your own towels.", answer: "towels" },
      { note: "Rubbish is collected on ______", line: "The rubbish is collected on Thursday mornings, so please put the bins out the night before.", answer: "Thursday" },
      { note: "No ______ allowed in the cottage", line: "I'm afraid no pets are allowed in the cottage itself, because of allergies.", answer: "pets" },
      { note: "Nearest shop sells fresh ______", line: "The nearest shop is small, but it sells fresh fish every day.", answer: "fish" },
    ],
  },
  {
    key: "course", form: "EVENING COURSES — ENROLMENT", org: "Westbrook Adult College", who: "a college administrator", caller: "a man enrolling on an evening course",
    want: "Hi there. I'm phoning to enrol on one of the evening courses — the photography one, if there are still places.",
    dayQ: "The course runs on two evenings. Which one would suit you?", peopleQ: "How many years have you been taking photographs, roughly?", priceLabel: "Course fee: £", priceQ: "the course fee",
    notes: [
      { note: "Classes are held in the ______ building", line: "The classes are held in the Garden building, which is the one with the glass roof.", answer: "Garden" },
      { note: "Students need their own ______", line: "You'll need your own camera — a phone isn't really enough for this course.", answer: "camera" },
      { note: "Final project: a short ______", line: "At the end, everyone produces a short exhibition of their best pictures.", answer: "exhibition" },
      { note: "Certificate costs extra if sent by ______", line: "The certificate is free, but if you want it sent by post there's a small charge.", answer: "post" },
      { note: "Coffee available in the ______", line: "There's coffee in the canteen during the break, and it stays open until nine.", answer: "canteen" },
    ],
  },
  {
    key: "bikes", form: "CITY BIKE HIRE — CUSTOMER DETAILS", org: "Riverside Bike Hire", who: "an assistant at a bike hire shop", caller: "a woman who wants to hire bicycles",
    want: "Good morning. I'd like to hire some bikes for a day out with my family next week.",
    dayQ: "Which day are you thinking of?", peopleQ: "How many bikes will you need?", priceLabel: "Price per bike: £", priceQ: "the price per bike",
    notes: [
      { note: "Each bike comes with a ______", line: "Every bike comes with a helmet, so you don't need to bring your own.", answer: "helmet" },
      { note: "Show your ______ when collecting", line: "When you collect the bikes, please show your passport or another photo ID.", answer: "passport" },
      { note: "Recommended route goes past the ______", line: "Our favourite route goes along the river and past the lighthouse — it's lovely in the afternoon.", answer: "lighthouse" },
      { note: "Lights are fitted for riding after ______", line: "All the bikes have lights fitted, so you can ride after dark quite safely.", answer: "dark" },
      { note: "Extra charge for a child ______", line: "If you need a child seat, there's a small extra charge.", answer: "seat" },
    ],
  },
];

function part1(r: R, seed36: string): { part: ListeningPart; drafts: Draft[] } {
  const t = pick(r, P1);
  const used = new Set<string>();
  const agent = person(r, pick(r, ["f", "m"] as const), "a", "agent", used);
  const caller = person(r, agent.gender === "f" ? "m" : "f", "c", "caller", used);
  const surname = pick(r, SURNAMES);
  const [street, oldStreet] = shuffled(STREETS, r);
  const num = int(r, 3, 89);
  const [day, notDay] = shuffled(DAYS, r);
  const people = int(r, 3, 7);
  const full = int(r, 40, 70), price = full - int(r, 5, 15);
  const [src, notSrc] = shuffled(SOURCES, r);
  const notes = shuffled([0, 1, 2, 3, 4], r).slice(0, 4).sort((a, b) => a - b).map((i) => t.notes[i]);
  const A = agent.id, C = caller.id;
  const peopleSaid = t.key === "course" ? `About ${NUM_WORD[people - 1]} years? No, it must be ${people} now — I started when I was at university.` : `There'll be ${NUM_WORD[people - 1]} of us — oh, no, my sister's coming too, so ${people} altogether.`;
  const sectionA: LLine[] = [
    { speaker: A, text: `Good morning, ${t.org}, ${agent.name} speaking. How can I help you?` },
    { speaker: C, text: t.want },
    { speaker: A, text: "Certainly. I'll just need to take a few details first. Could I have your surname, please?" },
    { speaker: C, text: `Yes, it's ${surname}. That's ${spell(surname)}.` },
    { speaker: A, text: "Thank you. And what's your address?" },
    { speaker: C, text: `Well, we've only just moved. We used to live on ${oldStreet} Road, but now it's number ${num}, ${street} Road.` },
    { speaker: A, text: `Number ${num}, ${street} Road. Is that ${spell(street)}?` },
    { speaker: C, text: "That's right." },
    { speaker: A, text: t.dayQ },
    { speaker: C, text: `${notDay} is difficult for me because of work. ${day} would be much better.` },
    { speaker: A, text: `Fine, ${day} it is. ${t.peopleQ}` },
    { speaker: C, text: peopleSaid },
    { speaker: A, text: `Thank you. Now, ${t.priceQ}. The normal price is £${full}, but there's a discount at the moment, so it's £${price}.` },
    { speaker: C, text: `£${price}. That's very reasonable.` },
    { speaker: A, text: "And can I ask how you heard about us?" },
    { speaker: C, text: `A neighbour mentioned you, and I'd seen something on the ${notSrc}, but what really made me call was an advert in the ${src}.` },
    { speaker: A, text: `The ${src}. That's useful to know — we're trying to find out which adverts work best.` },
  ];
  const fillers = ["Right, I'll write that down.", "OK, that's useful.", "Good to know.", "I see. Thanks."];
  const sectionB: LLine[] = [{ speaker: A, text: "Now, before you come, there are a few things I should tell you." }, { speaker: C, text: "Go ahead, I've got a pen." }];
  notes.forEach((n, i) => {
    sectionB.push({ speaker: A, text: n.line }, { speaker: C, text: fillers[i % fillers.length] });
  });
  sectionB.push(
    { speaker: A, text: "I think that's everything. We'll send you a confirmation in the next couple of days." },
    { speaker: C, text: "Lovely. Thank you very much for your help." },
    { speaker: A, text: "You're welcome. Goodbye." },
  );
  const drafts: Draft[] = [
    { kind: "text", skill: "Form completion", stem: "Surname: ______", answer: surname, why: `Фамилию произносят по буквам: ${spell(surname)}.`, group: GROUP_TEXT.form(1, 6, t.form) },
    { kind: "text", skill: "Form completion", stem: `Address: ${num} ______ Road`, answer: street, why: `Старый адрес (${oldStreet} Road) — ловушка: новый адрес — ${num}, ${street} Road.` },
    { kind: "text", skill: "Form completion", stem: "Preferred day: ______", answer: day, why: `${notDay} не подходит, ${day} — подходит.` },
    { kind: "text", skill: "Form completion", stem: t.key === "course" ? "Years of experience: ______" : "Number of people: ______", answer: String(people), accept: [NUM_WORD[people]], why: `Сначала звучит ${people - 1}, потом говорящий поправляется: ${people}.` },
    { kind: "text", skill: "Form completion", stem: `${t.priceLabel}______`, answer: String(price), accept: [`£${price}`, `${price} pounds`], why: `£${full} — обычная цена, со скидкой — £${price}.` },
    { kind: "text", skill: "Form completion", stem: "Heard about us from: ______", answer: src, why: `Упоминаются и сосед, и ${notSrc}, но позвонить заставила реклама: ${src}.` },
    ...notes.map((n, i): Draft => ({ kind: "text", skill: "Note completion", stem: n.note, answer: n.answer, why: `В записи: «${n.line}»`, ...(i === 0 ? { group: GROUP_TEXT.notes(7, 10, "Things to remember") } : {}) })),
  ];
  return {
    part: { id: `lsp-${seed36}-p1`, n: 1, context: `a telephone conversation between ${t.who} and ${t.caller}`, speakers: [agent, caller], sections: [sectionA, sectionB] },
    drafts,
  };
}

// ───────── Part 2: экскурсовод, карта и выбор ответа ─────────

const TIMES = ["4.30", "5.00", "5.30", "6.00", "6.30", "7.00"];
const NEW_THINGS = ["a guided walk for families", "an electric minibus", "a photography club", "an outdoor classroom", "a second café", "a children's library"];
const ASKS = [
  ["bring their own water", "keep to the marked paths"],
  ["wear special boots", "sign in at reception"],
  ["book every visit in advance", "switch off their phones in the quiet areas"],
  ["pay for the map", "take all their rubbish home"],
];
/** Почему часть закрыта: вариант ответа и как это звучит в записи. */
const CLOSED: [string, string][] = [
  ["repairs to a bridge", "the repairs to the old bridge"],
  ["damage from a storm", "the damage from last month's storm"],
  ["a private event", "a private event that was booked months ago"],
  ["nesting birds", "the birds that are nesting there"],
  ["new building work", "the building work for the new classroom"],
];
const DISCOUNT = [["booking online", "arriving before ten in the morning"], ["coming in a group of five", "showing a student card"], ["buying a yearly pass", "visiting on a weekday"]];

function mcq(r: R, stem: string, right: string, wrong: string[]): Pick<Draft, "stem" | "choices" | "answer"> {
  const opts = shuffled([right, ...wrong.slice(0, 2)], r);
  return { stem, choices: opts.map(capital), answer: L[opts.indexOf(right)] };
}

function part2(r: R, seed36: string): { part: ListeningPart; drafts: Draft[] } {
  const { map, targets, theme } = buildMap(r);
  const used = new Set<string>();
  const guide = person(r, pick(r, ["f", "m"] as const), "g", "guide", used);
  const G = guide.id;
  const intro: LLine[] = [
    { speaker: G, text: `Good morning, everyone, and welcome to ${theme.title}. My name's ${guide.name}, and I'm going to tell you a little about how things work here.` },
    { speaker: G, text: "First of all, have a look at the map I've given you. North is at the top, and we're standing at the entrance, in the middle of the bottom edge. The main path runs straight up from here to the far side." },
  ];
  const say = [
    (p: string, w: string) => `Let's start with the ${p.toLowerCase()}. You'll find it ${w}.`,
    (p: string, w: string) => `Next, the ${p.toLowerCase()}. That's ${w}.`,
    (p: string, w: string) => `A lot of people ask about the ${p.toLowerCase()}. It's ${w}.`,
    (p: string, w: string) => `Then there's the ${p.toLowerCase()}, which is ${w}.`,
    (p: string, w: string) => `And finally, the ${p.toLowerCase()} is ${w}.`,
  ];
  const sectionA: LLine[] = [...intro, ...targets.map((t, i) => ({ speaker: G, text: say[i](t.place, t.where) }))];
  sectionA.push({ speaker: G, text: "So that's the layout. Don't worry if you get lost — there are signs everywhere." });

  const [summer, winter, other] = shuffled(TIMES, r);
  const [newNot, newYes, newOther] = shuffled(NEW_THINGS, r);
  const ask = pick(r, ASKS);
  const disc = pick(r, DISCOUNT);
  const [why, notWhy, other3] = shuffled(CLOSED, r);
  const sectionB: LLine[] = [
    { speaker: G, text: `Now some practical information. In the summer we're open until ${summer}, but from October to March the gates close at ${winter}, so please plan your visits.` },
    { speaker: G, text: `People often ask whether we're getting ${newNot}. Not yet, I'm afraid — but this year we have opened ${newYes}, which has been very popular.` },
    { speaker: G, text: `You don't need to ${ask[0]} — that's all taken care of. What we do ask is that everyone remembers to ${ask[1]}.` },
    { speaker: G, text: `You'll notice that part of the site is closed this month. That isn't because of ${notWhy[1]}, although people sometimes assume so — it's actually because of ${why[1]}.` },
    { speaker: G, text: `And there's no longer any discount for ${disc[0]}, I'm afraid. But you can still get twenty percent off by ${disc[1]}.` },
    { speaker: G, text: "Right, if there are no questions, let's go and have a look around." },
  ];
  const letters = mapLetters(map);
  const drafts: Draft[] = [
    ...targets.map((t, i): Draft => ({
      kind: "mcq", skill: "Map labelling", stem: t.place, choices: letters, answer: t.letter, why: `В записи: «the ${t.place.toLowerCase()} … ${t.where}».`,
      ...(i === 0 ? { group: GROUP_TEXT.map(11, 15, letters.length) } : {}),
    })),
    { kind: "mcq", skill: "Multiple choice", group: GROUP_TEXT.mcq(16, 20), ...mcq(r, `What time does ${theme.title} close in winter?`, winter, [summer, other]), why: `${summer} — летом, зимой (с октября по март) — ${winter}.` },
    { kind: "mcq", skill: "Multiple choice", ...mcq(r, "What is new this year?", newYes, [newNot, newOther]), why: `«${newNot}» — пока нет; в этом году открыли ${newYes}.` },
    { kind: "mcq", skill: "Multiple choice", ...mcq(r, "Everyone is asked to", ask[1], [ask[0], pick(r, ASKS.filter((a) => a !== ask))[1]]), why: `«${ask[0]}» не нужно; просят — ${ask[1]}.` },
    { kind: "mcq", skill: "Multiple choice", ...mcq(r, "Why is part of the site closed this month?", why[0], [notWhy[0], other3[0]]), why: `Не из-за «${notWhy[1]}», а из-за «${why[1]}».` },
    { kind: "mcq", skill: "Multiple choice", ...mcq(r, "Visitors can get a discount by", disc[1], [disc[0], pick(r, DISCOUNT.filter((d) => d !== disc))[1]]), why: `Скидки за «${disc[0]}» больше нет; 20% — за «${disc[1]}».` },
  ];
  return { part: { id: `lsp-${seed36}-p2`, n: 2, context: theme.context, speakers: [guide], sections: [sectionA, sectionB], map }, drafts };
}

// ───────── Part 3: два студента обсуждают учебный проект ─────────

const PROJECTS = [
  { topic: "a presentation on urban gardens", thing: "presentation", data: "the interviews" },
  { topic: "a report on how students use the library", thing: "report", data: "the questionnaire" },
  { topic: "a survey of food waste in the college canteen", thing: "survey report", data: "the survey" },
  { topic: "a project about local bus routes", thing: "project", data: "the passenger survey" },
];
/** Вопрос с выбором: варианты и как каждый звучит — «отвергнуть» (ловушка) и «принять» (ответ). */
const P3_MCQ: { stem: (thing: string) => string; opts: { o: string; no: string; yes: string }[] }[] = [
  {
    stem: () => "Why did the students choose their topic?",
    opts: [
      { o: "their tutor suggested it", no: "I know our tutor mentioned it, but that's not really why we picked it.", yes: "To be honest, we only chose it because our tutor suggested it." },
      { o: "it relates to their future careers", no: "It's not as if it has much to do with the jobs we want later.", yes: "The main reason was that it's connected to the careers we're both planning." },
      { o: "there was plenty of information available", no: "We thought there'd be lots of information, but actually there wasn't much at all.", yes: "What decided it was that there was so much information we could use." },
    ],
  },
  {
    stem: (thing) => `What problem did they have while preparing the ${thing}?`,
    opts: [
      { o: "too few people replied", no: "At least we got plenty of replies, so that wasn't a problem.", yes: "The real problem was that hardly anyone replied." },
      { o: "some questions were unclear", no: "The questions themselves were clear enough, I think.", yes: "The trouble was that people didn't understand some of the questions." },
      { o: "they ran out of time", no: "We had plenty of time, so that wasn't the issue.", yes: "In the end, we simply didn't have enough time." },
    ],
  },
  {
    stem: () => "What do they agree to do next?",
    opts: [
      { o: "contact a local expert", no: "I don't think we need to talk to an expert at this stage.", yes: "So let's get in touch with someone from the local council who knows the area." },
      { o: "change their main question", no: "Our main question is fine, we shouldn't touch it.", yes: "OK, so we'll rewrite our main question to make it narrower." },
      { o: "collect more data", no: "We've got more than enough data already.", yes: "Then we'd better go out and gather some more data next week." },
    ],
  },
  {
    stem: () => "What does the tutor think about the length of their work?",
    opts: [
      { o: "it should be shorter", no: "She didn't ask us to cut anything, did she?", yes: "She told us to cut it down quite a bit." },
      { o: "it is about right", no: "She didn't think the length was right as it is, though.", yes: "She said the length was fine as it is." },
      { o: "it should be longer", no: "She didn't say it needed to be any longer.", yes: "She wants us to add another section, so it'll be longer." },
    ],
  },
  {
    stem: () => "How will they divide the remaining work?",
    opts: [
      { o: "each will write different sections", no: "We don't need to split it section by section.", yes: "Let's each take different sections and write them separately." },
      { o: "they will work on everything together", no: "Working on every part together would take too long.", yes: "I'd rather we sat down and did every part together." },
      { o: "one will write and the other will check", no: "I don't want one of us just checking the other's writing.", yes: "So you do the writing, and I'll check everything afterwards." },
    ],
  },
];
const SOURCES_3 = ["the government report", "the newspaper article", "the textbook chapter", "the interview with a shop owner", "the website survey", "the documentary"];
const DECIDE: { o: string; yes: string; no: string }[] = [
  { o: "use it in the introduction", yes: "it would work well at the very beginning, to introduce the topic", no: "it's not right for the introduction" },
  { o: "check the figures", yes: "we need to check whether the numbers are correct before we use it", no: "the numbers look reliable enough" },
  { o: "leave it out", yes: "we should just leave it out completely", no: "I don't think we should drop it" },
  { o: "use it as the main evidence", yes: "it should be our main evidence", no: "it's not strong enough to be our main evidence" },
  { o: "ask the tutor about it", yes: "let's ask our tutor whether we're allowed to use it", no: "we don't need to bother the tutor about it" },
  { o: "quote it in the conclusion", yes: "a quotation from it would make a great ending", no: "it wouldn't make a good ending" },
];

function part3(r: R, seed36: string): { part: ListeningPart; drafts: Draft[] } {
  const p = pick(r, PROJECTS);
  const used = new Set<string>();
  const s1 = person(r, "f", "s1", "student", used);
  const s2 = person(r, "m", "s2", "student", used);
  const [X, Y] = [s1.id, s2.id];
  const sectionA: LLine[] = [
    { speaker: X, text: `Hi ${s2.name}. Have you got a few minutes to talk about our ${p.thing}? It's due in two weeks.` },
    { speaker: Y, text: `Sure, ${s1.name}. I was going to suggest the same thing. We're doing ${p.topic}, so there's quite a lot to think about.` },
  ];
  const drafts: Draft[] = [];
  P3_MCQ.forEach((q, i) => {
    const order = shuffled([0, 1, 2], r);
    const right = q.opts[order[0]], wrong = q.opts[order[1]];
    // Ловушку говорит один, ответ — другой (иногда соглашаясь, иногда споря).
    const [a, b] = i % 2 ? [Y, X] : [X, Y];
    sectionA.push({ speaker: a, text: wrong.no }, { speaker: b, text: `${pick(r, ["True.", "Mm.", "Yes, I know.", "Right."])} ${right.yes}` });
    const opts = shuffled([right.o, wrong.o, q.opts[order[2]].o], r);
    drafts.push({ kind: "mcq", skill: "Multiple choice", stem: q.stem(p.thing), choices: opts.map(capital), answer: L[opts.indexOf(right.o)], why: `«${wrong.no}» — ловушка. Ответ: «${right.yes}»`, ...(i === 0 ? { group: GROUP_TEXT.mcq(21, 25) } : {}) });
  });
  sectionA.push({ speaker: X, text: `Good. Now, what about the sources for ${p.data} section?` });

  const sources = shuffled(SOURCES_3, r).slice(0, 5);
  const answers = shuffled([0, 1, 2, 3, 4, 5], r).slice(0, 5);
  const options = DECIDE.map((d) => d.o);
  const sectionB: LLine[] = [{ speaker: Y, text: "Let's go through them one by one and decide what to do with each." }];
  sources.forEach((s, i) => {
    const right = DECIDE[answers[i]];
    const wrong = DECIDE[pick(r, [0, 1, 2, 3, 4, 5].filter((k) => k !== answers[i]))];
    const [a, b] = i % 2 ? [X, Y] : [Y, X];
    sectionB.push({ speaker: a, text: `What about ${s}? I suppose ${wrong.no}.` }, { speaker: b, text: `${pick(r, ["Perhaps. Actually,", "Maybe, but", "Hmm. Well,"])} I think ${right.yes}.` }, { speaker: a, text: pick(r, ["OK, agreed.", "Fine, let's do that.", "Yes, that makes sense."]) });
    drafts.push({
      kind: "mcq", skill: "Matching", stem: capital(s.replace(/^the /, "")), choices: options.map(capital), answer: L[answers[i]], why: `Решение: «${right.yes}».`,
      ...(i === 0 ? { group: `${GROUP_TEXT.matching(26, 30, "What do the students decide to do with each source?", options.length)}\n${options.map((o, k) => `${L[k]}  ${capital(o)}`).join("\n")}` } : {}),
    });
  });
  sectionB.push({ speaker: Y, text: "Great, that's a good plan. Shall we meet again on Friday?" }, { speaker: X, text: "Friday's fine. See you then." });
  return { part: { id: `lsp-${seed36}-p3`, n: 3, context: `two students, ${s1.name} and ${s2.name}, discussing ${p.topic}`, speakers: [s1, s2], sections: [sectionA, sectionB] }, drafts };
}

// ───────── Part 4: лекция, заметки (ONE WORD ONLY) ─────────

const LECTURES = [
  {
    title: "Why cities are warmer than the countryside", context: "part of a lecture on why cities are warmer than the surrounding countryside",
    open: "Good morning. Today I'm going to talk about something called the urban heat island — the fact that cities are often several degrees warmer than the countryside around them.",
    close: "So, to sum up: the heat island is not inevitable. With careful design, cities can stay much cooler. Next week we'll look at how this affects energy use.",
    facts: [
      { note: "Dark surfaces such as ______ absorb heat during the day", line: "The first cause is the materials we build with. Dark surfaces, such as roads, absorb heat during the day and release it slowly at night." },
      { note: "Tall buildings block the ______, so heat is trapped", line: "Tall buildings also block the wind, which means warm air is trapped between them." },
      { note: "Heat also comes from cars and air ______", line: "And of course a lot of heat comes from human activity — from cars and from air conditioning." },
      { note: "Effect is strongest at ______", line: "Interestingly, the difference is not greatest at midday. The effect is strongest at night, when the countryside cools down quickly." },
      { note: "Higher temperatures affect people's ______", line: "This matters because higher temperatures affect people's health, especially older people and young children." },
      { note: "Painting roofs ______ reflects sunlight", line: "So what can be done? One simple idea is painting roofs white, which reflects sunlight back into the sky." },
      { note: "Planting ______ provides shade", line: "Another is planting trees along streets, which provide shade and cool the air around them." },
      { note: "Some cities create roof ______", line: "Some cities now encourage roof gardens, which keep buildings cool in summer." },
      { note: "New pavements can let ______ pass through", line: "Engineers are also testing new pavements that let water pass through, so the ground stays damp and cooler." },
      { note: "Planners should consider the direction of ______", line: "Finally, planners should think about the direction of streets, so that cool breezes can move through the city." },
    ],
    answers: ["roads", "wind", "conditioning", "night", "health", "white", "trees", "gardens", "water", "streets"],
  },
  {
    title: "How honeybees share information", context: "part of a lecture on how honeybees share information",
    open: "Today's lecture is about communication in honeybees — how thousands of insects manage to work together without anyone being in charge.",
    close: "So the colony works like a single organism, sharing information all the time. In the next lecture we'll compare this with ants.",
    facts: [
      { note: "Worker bees that find food are called ______", line: "Let's start with the bees that go out looking for food. They're called scouts, and only a small number of workers do this job." },
      { note: "Back at the hive they perform a ______", line: "When a scout finds flowers, it flies back to the hive and performs a dance on the surface of the comb." },
      { note: "The angle shows the direction compared with the ______", line: "The angle of the dance shows the direction of the food, measured against the position of the sun." },
      { note: "The length of the dance shows the ______", line: "And the length of each run tells the other bees the distance they will have to fly." },
      { note: "Other bees learn the ______ of the flowers", line: "The other bees also smell the scout, so they learn the scent of the flowers they're looking for." },
      { note: "Bees release a chemical to warn of ______", line: "Bees use chemicals, too. When a guard bee senses danger, it releases a chemical that warns the others." },
      { note: "The queen's chemical keeps the colony ______", line: "The queen produces her own chemical, which keeps the colony calm and organised." },
      { note: "In spring, scouts look for a new ______", line: "In spring, when a colony becomes too large, scouts search for a new home for part of the colony." },
      { note: "Decision is reached by a kind of ______", line: "Remarkably, the final choice is made by a kind of vote: the site that attracts the most scouts wins." },
      { note: "Research may help design better ______", line: "Researchers believe this could even help engineers design better robots that work in groups." },
    ],
    answers: ["scouts", "dance", "sun", "distance", "scent", "danger", "calm", "home", "vote", "robots"],
  },
  {
    title: "Sleep and memory", context: "part of a lecture on the connection between sleep and memory",
    open: "In this lecture I want to look at the link between sleep and memory, which has become a very active area of research.",
    close: "So sleep is not wasted time — it's when a great deal of learning is completed. Next time we'll look at dreams.",
    facts: [
      { note: "Early researchers thought sleep was a ______ state", line: "For a long time, researchers thought sleep was simply a passive state, when the brain more or less switched off." },
      { note: "Brain ______ show activity during sleep", line: "But recordings of brain waves show that the sleeping brain is extremely active." },
      { note: "New information is first stored in an area like a ______", line: "During the day, new information is stored in an area that works rather like a notebook — useful, but with limited space." },
      { note: "At night, memories are moved to long-term ______", line: "At night, the brain replays the day's events and moves important memories into long-term storage." },
      { note: "Deep sleep helps us remember ______", line: "Deep sleep seems especially important for remembering facts, such as names and dates." },
      { note: "Dream sleep helps with ______", line: "Dream sleep, on the other hand, seems to help with skills, like playing an instrument." },
      { note: "Students who slept after study did better in ______", line: "In one study, students who slept after studying did much better in tests the next day." },
      { note: "A short ______ can also help", line: "Even a short nap in the afternoon improved results, as long as it lasted less than half an hour." },
      { note: "Screens before bed reduce sleep ______", line: "Unfortunately, using screens late at night reduces sleep quality, because the light keeps the brain alert." },
      { note: "Teenagers naturally feel sleepy ______", line: "This is a particular problem for teenagers, who naturally feel sleepy later than adults do." },
    ],
    answers: ["passive", "waves", "notebook", "storage", "facts", "skills", "tests", "nap", "quality", "later"],
  },
  {
    title: "How desert plants survive", context: "part of a lecture on how plants survive in deserts",
    open: "Today we're looking at deserts, and in particular at how plants manage to survive with so little water.",
    close: "So desert plants are not just tough — they are extremely well designed. Next week: life in the polar regions.",
    facts: [
      { note: "Many desert plants have very long ______", line: "The first strategy is to reach deep water. Many desert plants have very long roots, sometimes over twenty metres." },
      { note: "Others spread roots near the ______", line: "Others do the opposite and spread their roots just below the surface, to catch every drop of rain." },
      { note: "Cactus stems store water like a ______", line: "Cactus stems are thick and can store water, almost like a tank." },
      { note: "Leaves are replaced by ______", line: "Cacti have no ordinary leaves. Instead they have spines, which lose very little water." },
      { note: "Spines also protect against ______", line: "The spines also protect the plant against animals looking for a drink." },
      { note: "A thick ______ layer reduces water loss", line: "Many desert plants are covered in a thick waxy layer that stops water escaping." },
      { note: "Some plants open their pores only at ______", line: "Some even open the tiny pores on their surface only at night, when the air is cooler." },
      { note: "Seeds can wait years for ______", line: "Many seeds can wait for years in the ground until rain finally falls." },
      { note: "After rain, flowers appear within ______", line: "After a storm, the desert can be covered in flowers within days." },
      { note: "Scientists study these plants to develop new ______", line: "Scientists study these plants because they may help us develop new crops for a hotter world." },
    ],
    answers: ["roots", "surface", "tank", "spines", "animals", "waxy", "night", "rain", "days", "crops"],
  },
];

const LINKS = [
  "This is something that surprised researchers when it was first described.",
  "You'll find more detail on this in the reading list for this week.",
  "It's worth pausing here, because this point is often misunderstood.",
  "I'll give you a few examples in the seminar, so don't worry if it seems abstract.",
  "Several studies have confirmed this, although the exact numbers vary.",
  "Keep this in mind, because it links to what comes next.",
  "So far, so good. But the story doesn't end there.",
];

function part4(r: R, seed36: string): { part: ListeningPart; drafts: Draft[] } {
  const lec = pick(r, LECTURES);
  const used = new Set<string>();
  const lecturer = person(r, pick(r, ["f", "m"] as const), "l", "lecturer", used);
  // Связки между фактами (как в настоящей лекции); без слов-ответов этой лекции, чтобы не путать слушателя.
  const has = (t: string) => lec.answers.some((w) => new RegExp(`\\b${w}\\b`, "i").test(t));
  const links = shuffled(LINKS.filter((t) => !has(t)), r);
  const lines: LLine[] = [{ speaker: lecturer.id, text: lec.open }];
  lec.facts.forEach((f, i) => {
    lines.push({ speaker: lecturer.id, text: f.line });
    if (i % 2 === 1 && links.length) lines.push({ speaker: lecturer.id, text: links.pop()! });
  });
  lines.push({ speaker: lecturer.id, text: lec.close });
  const drafts = lec.facts.map((f, i): Draft => ({
    kind: "text", skill: "Note completion", stem: f.note, answer: lec.answers[i], why: `В записи: «${f.line}»`,
    ...(i === 0 ? { group: GROUP_TEXT.notes(31, 40, lec.title.toUpperCase()) } : {}),
  }));
  return { part: { id: `lsp-${seed36}-p4`, n: 4, context: lec.context, speakers: [lecturer], sections: [lines] }, drafts };
}

// ───────── Сборка теста ─────────

const CACHE = new Map<number, ListeningTest>();

/** Тест по сиду (сид → один и тот же тест: сервер восстанавливает его для проверки). */
export function procListeningTest(seed: number): ListeningTest {
  const hit = CACHE.get(seed);
  if (hit) return hit;
  const s36 = seed.toString(36);
  const r = rng(seed * 7919 + 13);
  const built = [part1(r, s36), part2(r, s36), part3(r, s36), part4(r, s36)];
  const questions: Question[] = [];
  built.forEach(({ part, drafts }) => {
    for (const d of drafts) {
      const k = questions.length + 1;
      questions.push({
        id: `lsp-${s36}-${k}`, exam: "ielts", section: "listening", domain: `Part ${part.n}`, skill: d.skill, difficulty: (part.n <= 2 ? 1 : part.n === 3 ? 2 : 3) as 1 | 2 | 3,
        passageId: part.id, stem: d.stem, answerType: d.kind === "text" ? "text" : "mcq", answer: d.answer, ...(d.accept ? { accept: d.accept } : {}), ...(d.choices ? { choices: d.choices } : {}),
        ...(d.group ? { group: d.group } : {}), explanation: d.why, source: "code", verified: true,
      });
    }
  });
  const test: ListeningTest = { id: `lsp-${s36}`, title: built.map((b) => b.part.context).join(" · "), source: "code", parts: built.map((b) => b.part), questions: withAnswerRules(questions) };
  if (CACHE.size > 200) CACHE.clear();
  CACHE.set(seed, test);
  return test;
}

/** Новый процедурный тест. */
export function buildProcListeningTest(rand: () => number): ListeningTest {
  return procListeningTest(Math.floor(rand() * 2_000_000_000) + 1);
}

const ID = /^lsp-([0-9a-z]{1,8})(?:-(\d{1,2}|p[1-4]))?$/;
/** Сид теста по ID теста, части или вопроса; null — не процедурный. */
export const procSeed = (id: string): number | null => {
  const m = id.match(ID);
  return m ? parseInt(m[1], 36) : null;
};

/** Вопрос процедурного теста по ID (для проверки ответов на сервере). */
export function makeListeningProc(id: string): Question | null {
  const seed = procSeed(id);
  return seed == null ? null : procListeningTest(seed).questions.find((q) => q.id === id) ?? null;
}
