// IELTS Speaking: свои вопросы в формате экзамена (не из официальных материалов). Part 1 — короткие вопросы
// о себе по темам, Part 2 — карточка с планом (минута на подготовку, до двух минут речи), Part 3 — обсуждение
// по теме карточки. ID: sp1-<тема>-<№>, sp2-<карточка>, sp3-<карточка>-<№>.

export type SpeakingPart = 1 | 2 | 3;
export interface SpeakingQuestion { id: string; part: SpeakingPart; text: string; /** Part 2: план ответа. */ bullets?: string[]; topic: string }
export interface SpeakingTest { part1: SpeakingQuestion[]; part2: SpeakingQuestion; part3: SpeakingQuestion[] }

/** Время на ответ, секунды: подсказка «достаточно» и жёсткий предел записи. */
export const ANSWER_SEC: Record<SpeakingPart, { target: number; max: number }> = { 1: { target: 20, max: 45 }, 2: { target: 90, max: 120 }, 3: { target: 40, max: 75 } };
export const PREP_SEC = 60;

const INTRO: SpeakingQuestion = { id: "sp1-intro-1", part: 1, topic: "Introduction", text: "Let's talk about you. Do you work, or are you a student?" };

const PART1: Record<string, { title: string; q: string[] }> = {
  home: { title: "Your home town", q: ["Where is your home town?", "What do you like most about living there?", "Has your home town changed much in recent years?", "Would you like to live somewhere else in the future?"] },
  studies: { title: "Studies", q: ["What subject do you enjoy most at school?", "Is there a subject you find difficult?", "Do you prefer studying alone or with friends?", "What would you like to study in the future?"] },
  free: { title: "Free time", q: ["What do you usually do in your free time?", "Do you have more free time now than when you were younger?", "Do you prefer spending free time indoors or outdoors?", "Is there a new hobby you would like to try?"] },
  food: { title: "Food", q: ["What kind of food do you like?", "Do you often cook at home?", "Is there a dish from your country you would recommend to a visitor?", "Have your eating habits changed in recent years?"] },
  tech: { title: "Technology", q: ["How often do you use your phone during the day?", "Which app do you find most useful?", "Do you think you spend too much time online?", "Did you use technology much when you were a child?"] },
  music: { title: "Music", q: ["What kind of music do you listen to?", "When do you usually listen to music?", "Have you ever learned to play a musical instrument?", "Is music important in your culture?"] },
  weather: { title: "Weather", q: ["What is the weather usually like where you live?", "What is your favourite season?", "Does the weather affect your mood?", "Do you check the weather forecast often?"] },
  friends: { title: "Friends", q: ["Do you have many close friends?", "How do you usually spend time with your friends?", "Is it easy to make new friends at your age?", "What makes someone a good friend?"] },
  travel: { title: "Travel", q: ["Do you like travelling?", "Where did you go on your last trip?", "Do you prefer travelling alone or with family?", "Which country would you most like to visit?"] },
  sport: { title: "Sport", q: ["Do you play any sports?", "Which sport is popular in your country?", "Did you do more sport when you were younger?", "Do you prefer watching sport or playing it?"] },
  reading: { title: "Reading", q: ["Do you enjoy reading?", "What was the last book you read?", "Do you prefer paper books or e-books?", "Did your parents read to you when you were a child?"] },
  mornings: { title: "Mornings", q: ["What do you usually do in the morning?", "Are you a morning person?", "Do you have breakfast every day?", "Is your morning routine different at weekends?"] },
};

const CARDS: Record<string, { title: string; card: string; bullets: string[]; p3: string[] }> = {
  teacher: {
    title: "A teacher", card: "Describe a teacher who has influenced you.",
    bullets: ["who this teacher was", "what subject they taught", "what was special about their lessons", "and explain how this teacher influenced you"],
    p3: ["What makes a good teacher?", "Is the role of teachers changing because of the internet?", "Should students be allowed to choose what they learn?", "Do you think teachers are paid enough in your country?"],
  },
  skill: {
    title: "A skill", card: "Describe a skill you learned that took a long time.",
    bullets: ["what the skill is", "when and how you started learning it", "what was difficult about it", "and explain how you feel about this skill now"],
    p3: ["Which skills are most important for young people today?", "Is it better to learn skills at school or by yourself?", "Why do some people give up learning a new skill?", "Will artificial intelligence change which skills people need?"],
  },
  place: {
    title: "A place", card: "Describe a quiet place where you like to spend time.",
    bullets: ["where this place is", "how often you go there", "what you do there", "and explain why you like this place"],
    p3: ["Why do people need quiet places?", "Are cities becoming too noisy?", "Should governments create more parks?", "How do people in your country relax?"],
  },
  goal: {
    title: "A goal", card: "Describe a goal you hope to achieve in the next few years.",
    bullets: ["what the goal is", "why you chose it", "what you are doing to achieve it", "and explain how you will feel if you achieve it"],
    p3: ["Is it important for young people to have long-term goals?", "Do parents put too much pressure on children to succeed?", "How has the idea of success changed in your country?", "Is it better to have one big goal or many small ones?"],
  },
  app: {
    title: "A useful app", card: "Describe an app or website that you find useful.",
    bullets: ["what it is", "how you found it", "what you use it for", "and explain why it is useful for you"],
    p3: ["How has technology changed the way people learn?", "Do people trust information online too easily?", "Should children have limits on screen time?", "What problems might technology create in the future?"],
  },
  event: {
    title: "An event", card: "Describe a celebration or event you enjoyed.",
    bullets: ["what the event was", "where and when it took place", "who you were with", "and explain why you enjoyed it"],
    p3: ["Why are traditional celebrations important?", "Are celebrations becoming more commercial?", "How do young and old people celebrate differently?", "Should schools teach students about other cultures' festivals?"],
  },
  book: {
    title: "A book", card: "Describe a book or film that made you think.",
    bullets: ["what it was", "when you read or watched it", "what it was about", "and explain why it made you think"],
    p3: ["Do young people read less than in the past?", "Can films teach us as much as books?", "Should schools choose which books students read?", "Why do some stories stay popular for a long time?"],
  },
  help: {
    title: "Helping someone", card: "Describe a time when you helped someone.",
    bullets: ["who you helped", "what the situation was", "how you helped", "and explain how you felt afterwards"],
    p3: ["Why do people volunteer?", "Should volunteering be part of the school programme?", "Are people less helpful in big cities?", "Who should help people in need: governments or individuals?"],
  },
  journey: {
    title: "A journey", card: "Describe a journey you remember well.",
    bullets: ["where you went", "how you travelled", "who you went with", "and explain why you remember this journey"],
    p3: ["How has travel changed in the last twenty years?", "Is it important to visit other countries?", "What are the effects of tourism on local communities?", "Will people travel more or less in the future?"],
  },
  person: {
    title: "An interesting person", card: "Describe a person you know who has an interesting job.",
    bullets: ["who this person is", "what their job is", "what they do every day", "and explain why you think the job is interesting"],
    p3: ["What do young people consider when choosing a job?", "Is it better to have a well-paid job or an interesting one?", "Which jobs will disappear in the future?", "Should people stay in one job for their whole life?"],
  },
  decision: {
    title: "A decision", card: "Describe an important decision you made.",
    bullets: ["what the decision was", "when you made it", "who helped you decide", "and explain why it was important"],
    p3: ["Do young people make decisions too quickly?", "Should parents make important decisions for their children?", "How can people make better decisions?", "Is it harder to make decisions today than in the past?"],
  },
  object: {
    title: "An object", card: "Describe an object that is important to you.",
    bullets: ["what it is", "how you got it", "how often you use it", "and explain why it is important to you"],
    p3: ["Why do people keep old things?", "Do people buy too many things today?", "How can we reduce waste in everyday life?", "Are handmade things more valuable than factory-made ones?"],
  },
};

export const PART1_TOPICS = Object.keys(PART1);
export const CUE_CARDS = Object.keys(CARDS);

/** Вопрос по ID (для проверки на сервере). */
export function speakingQuestion(id: string): SpeakingQuestion | null {
  if (id === INTRO.id) return INTRO;
  let m = id.match(/^sp1-([a-z]+)-(\d)$/);
  if (m && PART1[m[1]]?.q[+m[2] - 1]) return { id, part: 1, topic: PART1[m[1]].title, text: PART1[m[1]].q[+m[2] - 1] };
  m = id.match(/^sp2-([a-z]+)$/);
  if (m && CARDS[m[1]]) return { id, part: 2, topic: CARDS[m[1]].title, text: CARDS[m[1]].card, bullets: CARDS[m[1]].bullets };
  m = id.match(/^sp3-([a-z]+)-(\d)$/);
  if (m && CARDS[m[1]]?.p3[+m[2] - 1]) return { id, part: 3, topic: CARDS[m[1]].title, text: CARDS[m[1]].p3[+m[2] - 1] };
  return null;
}

/** Тест: вступление и 2 темы Part 1 по 3 вопроса, карточка Part 2 и 4 вопроса Part 3 по её теме. Сначала — невиданные карточки. */
export function buildSpeakingTest(rand: () => number, seen: Set<string> = new Set()): SpeakingTest {
  const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)];
  const shuffle = <T,>(xs: T[]) => {
    const a = [...xs];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const freshCards = CUE_CARDS.filter((c) => !seen.has(`sp2-${c}`));
  const card = pick(freshCards.length ? freshCards : CUE_CARDS);
  const freshTopics = PART1_TOPICS.filter((t) => !seen.has(`sp1-${t}-1`) && !seen.has(`sp1-${t}-2`));
  const topics = shuffle(freshTopics.length >= 2 ? freshTopics : PART1_TOPICS).slice(0, 2);
  const part1 = [INTRO, ...topics.flatMap((t) => shuffle([1, 2, 3, 4]).slice(0, 3).sort().map((n) => speakingQuestion(`sp1-${t}-${n}`)!))];
  const part3 = [1, 2, 3, 4].map((n) => speakingQuestion(`sp3-${card}-${n}`)!);
  return { part1, part2: speakingQuestion(`sp2-${card}`)!, part3 };
}

// ── Чтение вслух (проверка произношения, не часть IELTS) ──
// Короткие тексты с трудными звуками для говорящих на узбекском и русском: th, w/v, окончания -ed,
// ударение в длинных словах. Распознанное сравнивается с текстом — так видно, какие слова не поняты.

export interface ReadAloud { id: string; text: string }
const READ: string[] = [
  "Three thin brothers thought about the weather while they walked to the village. Very soon the wind became stronger, so they visited a warm cafe and ordered vegetable soup. Although it was crowded, they decided to stay there until the evening.",
  "Our photographer developed a comfortable method for taking photographs of wild animals. She waited quietly behind the trees, watched every movement and never worried about the rain. Her photography won three international awards last year.",
  "I usually travel with my family in the summer. Last July we walked through the old city, which was full of interesting buildings, and we tried a delicious local dish. The weather was hot, but the views were worth the journey.",
];
export const READ_ALOUD_SEC = 45;
export const readAloud = (id: string): ReadAloud | null => {
  const m = id.match(/^spr-(\d)$/);
  return m && READ[+m[1] - 1] ? { id, text: READ[+m[1] - 1] } : null;
};
export const pickReadAloud = (rand: () => number): ReadAloud => readAloud(`spr-${1 + Math.floor(rand() * READ.length)}`)!;
