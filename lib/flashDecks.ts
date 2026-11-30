// Встроенные колоды флеш-карточек. Определения и примеры написаны командой UniHelper (не из официальных
// материалов); перевод — подсказка на языке интерфейса. Слова — общеупотребительная академическая лексика.

import type { Deck, Flashcard } from "./flashcards";

const T0 = "2026-11-30T00:00:00.000Z";
type Row = [front: string, back: string, example: string, ru: string, uz: string];
const rows = (prefix: string, list: Row[]): Flashcard[] =>
  list.map(([front, back, example, ru, uz], i) => ({ id: `${prefix}${i + 1}`, front, back, ...(example ? { example } : {}), tr: { ru, uz } }));
const deck = (id: string, title: string, topic: string, description: string, cards: Flashcard[]): Deck => ({
  id, title, topic, description, source: "builtin", cards, newPerDay: 10, reviewsPerDay: 150, createdAt: T0, updatedAt: T0,
});

const IELTS: Row[] = [
  ["analyse", "to examine something in detail to understand it", "The team analysed data from 200 schools.", "анализировать", "tahlil qilmoq"],
  ["approach", "a way of dealing with a problem or task", "The city tried a new approach to reducing traffic.", "подход", "yondashuv"],
  ["assess", "to judge the quality, size or value of something", "Teachers assess each essay with the same criteria.", "оценивать", "baholamoq"],
  ["benefit", "an advantage or a good effect", "One benefit of cycling is cleaner air.", "польза, выгода", "foyda"],
  ["concept", "an idea or a principle", "The concept of a circular economy is simple.", "понятие, концепция", "tushuncha"],
  ["consist of", "to be made of certain parts", "The course consists of six short modules.", "состоять из", "…dan iborat bo‘lmoq"],
  ["constitute", "to form or be a part of something", "Women constitute half of the research staff.", "составлять", "tashkil etmoq"],
  ["derive", "to get something from a particular source", "Many English words derive from Latin.", "получать, происходить от", "kelib chiqmoq, olmoq"],
  ["distribute", "to give or spread something among many people or places", "Free books were distributed to rural schools.", "распределять, раздавать", "taqsimlamoq"],
  ["estimate", "to roughly calculate a size, number or value", "Experts estimate that sales will double.", "оценивать (примерно)", "taxmin qilmoq"],
  ["evident", "clear and easy to see or understand", "It was evident that the plan needed more time.", "очевидный", "ravshan, aniq"],
  ["factor", "one of the things that influences a result", "Price is a key factor in choosing a phone.", "фактор", "omil"],
  ["identify", "to recognise something and say what it is", "The study identified three main causes.", "определять, выявлять", "aniqlamoq"],
  ["indicate", "to show or suggest that something is true", "The graph indicates a steady rise.", "указывать, показывать", "ko‘rsatmoq"],
  ["interpret", "to explain or decide the meaning of something", "Students interpreted the results differently.", "толковать, интерпретировать", "talqin qilmoq"],
  ["significant", "large or important enough to have an effect", "There was a significant drop in prices.", "значительный", "sezilarli, muhim"],
  ["sufficient", "enough for a particular purpose", "Two hours is sufficient for the test.", "достаточный", "yetarli"],
  ["decline", "to become smaller, fewer or weaker", "The number of visitors declined in 2020.", "снижаться", "kamaymoq"],
  ["fluctuate", "to go up and down irregularly", "Temperatures fluctuated between 5 and 20 °C.", "колебаться", "o‘zgarib turmoq"],
  ["emerge", "to appear or become known", "New problems emerged during the test.", "появляться, обнаруживаться", "paydo bo‘lmoq"],
  ["impact", "a strong effect on something", "Social media has a big impact on teenagers.", "влияние, воздействие", "ta’sir"],
  ["maintain", "to keep something at the same level or in good condition", "It is hard to maintain high grades all year.", "поддерживать, сохранять", "saqlab turmoq"],
  ["obtain", "to get something, often with effort", "She obtained a scholarship to study abroad.", "получать, добывать", "qo‘lga kiritmoq"],
  ["predominantly", "mostly, mainly", "The audience was predominantly young.", "преимущественно", "asosan"],
  ["relevant", "closely connected to the subject or situation", "Only include relevant examples in your essay.", "относящийся к делу, уместный", "tegishli, o‘rinli"],
  ["rely on", "to depend on someone or something", "Many farmers rely on rain for water.", "полагаться на", "tayanmoq"],
  ["substantial", "large in size, value or importance", "The project received substantial funding.", "существенный", "salmoqli"],
  ["widespread", "existing or happening in many places", "Mobile payments are now widespread.", "широко распространённый", "keng tarqalgan"],
  ["consequently", "as a result", "The road was closed; consequently, buses were late.", "следовательно, в результате", "natijada"],
  ["trend", "a general direction in which something develops", "The chart shows an upward trend in exports.", "тенденция", "tendensiya, yo‘nalish"],
];

const SAT: Row[] = [
  ["ambivalent", "having mixed or opposite feelings about something", "She was ambivalent about moving: excited but nervous.", "испытывающий смешанные чувства", "ikkilangan"],
  ["arbitrary", "based on chance or personal choice, not on reason", "The rule seemed arbitrary to the students.", "произвольный", "asossiz, tasodifiy"],
  ["candid", "honest and direct", "He gave a candid answer about his mistakes.", "откровенный", "samimiy, ochiq"],
  ["compelling", "very convincing or interesting", "The author offers compelling evidence.", "убедительный", "ishonarli"],
  ["comprehensive", "complete; including everything", "The report gives a comprehensive overview.", "всесторонний, исчерпывающий", "har tomonlama"],
  ["conventional", "usual or traditional", "Unlike conventional batteries, this one bends.", "традиционный, обычный", "an’anaviy"],
  ["corroborate", "to support a claim with new evidence", "Later studies corroborated her findings.", "подтверждать", "tasdiqlamoq"],
  ["diminish", "to become or make smaller or less important", "The noise diminished as we walked away.", "уменьшаться, ослабевать", "kamaymoq"],
  ["discern", "to notice or understand something that is not obvious", "It was hard to discern any pattern in the data.", "различать, улавливать", "ilg‘amoq, farqlamoq"],
  ["elusive", "hard to find, catch, define or achieve", "A cure remained elusive for decades.", "неуловимый", "qo‘lga ilinmas"],
  ["empirical", "based on observation or experiment, not theory", "The claim lacks empirical support.", "эмпирический, опытный", "tajribaga asoslangan"],
  ["exacerbate", "to make a problem or situation worse", "Cutting trees exacerbated the flooding.", "усугублять", "yomonlashtirmoq"],
  ["novel", "new and original, not seen before", "The team proposed a novel method.", "новый, оригинальный", "yangi, original"],
  ["plausible", "seeming reasonable or likely to be true", "Both explanations are plausible.", "правдоподобный", "ehtimolga yaqin"],
  ["pragmatic", "practical; focused on what works", "She took a pragmatic view of the problem.", "прагматичный, практичный", "amaliy"],
  ["prevalent", "common in a particular time or place", "The disease is prevalent in warm regions.", "распространённый", "keng tarqalgan"],
  ["scrutinize", "to examine something very carefully", "Editors scrutinize every number in the article.", "тщательно изучать", "sinchiklab tekshirmoq"],
  ["skeptical", "doubting that something is true or useful", "Many scientists were skeptical of the result.", "скептически настроенный", "shubhali, ishonmaydigan"],
  ["undermine", "to gradually weaken something", "Errors in the data undermine the conclusion.", "подрывать", "zaiflashtirmoq"],
  ["underscore", "to emphasize or show the importance of something", "The results underscore the need for sleep.", "подчёркивать", "ta’kidlamoq"],
  ["anomaly", "something different from what is normal or expected", "One warm day in January was an anomaly.", "аномалия, отклонение", "g‘ayrioddiy holat"],
  ["tentative", "not certain or final", "They reached a tentative agreement.", "предварительный", "taxminiy, dastlabki"],
  ["meticulous", "very careful about small details", "Her notes were meticulous and clear.", "дотошный, тщательный", "sinchkov, puxta"],
  ["ubiquitous", "seeming to be everywhere", "Smartphones are ubiquitous in cities.", "повсеместный", "hamma joyda uchraydigan"],
];

const LINKING: Row[] = [
  ["however", "contrast: introduces an opposite or unexpected idea (new sentence)", "The plan was cheap. However, it was slow.", "однако", "biroq"],
  ["although", "contrast inside one sentence: + subject + verb", "Although it rained, the match continued.", "хотя", "garchi"],
  ["despite", "contrast + noun or -ing form", "Despite the rain, the match continued.", "несмотря на", "…ga qaramay"],
  ["whereas", "compares two different facts in one sentence", "Cities grew, whereas villages shrank.", "тогда как", "holbuki"],
  ["nevertheless", "contrast: something is true in spite of what was said", "The task was hard; nevertheless, they finished.", "тем не менее", "shunga qaramay"],
  ["in contrast", "shows a clear difference between two things", "In contrast, rural incomes fell.", "напротив, в отличие от", "aksincha"],
  ["on the other hand", "introduces a different side of the same question", "On the other hand, online classes save time.", "с другой стороны", "boshqa tomondan"],
  ["therefore", "result or logical conclusion", "Prices rose; therefore, demand fell.", "поэтому, следовательно", "shuning uchun"],
  ["as a result", "shows the effect of something described before", "As a result, two schools closed.", "в результате", "natijada"],
  ["thus", "result or conclusion (formal)", "The data is incomplete; thus, the claim is weak.", "таким образом", "shunday qilib"],
  ["moreover", "adds a stronger, extra point", "The method is cheap. Moreover, it is safe.", "более того", "bundan tashqari"],
  ["furthermore", "adds another point (formal)", "Furthermore, the survey was small.", "кроме того", "qolaversa"],
  ["in addition", "adds information", "In addition, students get free meals.", "вдобавок", "qo‘shimcha ravishda"],
  ["for instance", "introduces an example", "Some birds, for instance penguins, cannot fly.", "например", "masalan"],
  ["similarly", "shows that two things are alike", "Similarly, the second group improved.", "аналогично", "xuddi shunday"],
  ["namely", "introduces exact details of what was mentioned", "Two factors, namely cost and time, matter most.", "а именно", "ya’ni"],
  ["in conclusion", "introduces a final summary", "In conclusion, both views have merit.", "в заключение", "xulosa qilib aytganda"],
  ["overall", "introduces a general summary (IELTS Task 1)", "Overall, sales rose over the period.", "в целом", "umuman olganda"],
];

const MATH: Row[] = [
  ["Area of a circle", "A = πr²", "", "Площадь круга", "Doira yuzi"],
  ["Circumference of a circle", "C = 2πr", "", "Длина окружности", "Aylana uzunligi"],
  ["Pythagorean theorem", "a² + b² = c²", "", "Теорема Пифагора", "Pifagor teoremasi"],
  ["Slope through two points", "m = (y₂ − y₁) / (x₂ − x₁)", "", "Угловой коэффициент по двум точкам", "Ikki nuqta orqali qiyalik"],
  ["Slope-intercept form", "y = mx + b", "", "Уравнение прямой с угловым коэффициентом", "To‘g‘ri chiziq tenglamasi"],
  ["Quadratic formula", "x = (−b ± √(b² − 4ac)) / 2a", "", "Формула корней квадратного уравнения", "Kvadrat tenglama ildizlari formulasi"],
  ["Discriminant", "D = b² − 4ac; D < 0 — no real roots", "", "Дискриминант", "Diskriminant"],
  ["Vertex of a parabola (x)", "x = −b / 2a", "", "Вершина параболы", "Parabola uchi"],
  ["Sum and product of roots", "sum = −b/a, product = c/a", "", "Сумма и произведение корней (Виет)", "Ildizlar yig‘indisi va ko‘paytmasi"],
  ["Percent change", "(new − old) / old × 100%", "", "Изменение в процентах", "Foiz o‘zgarishi"],
  ["Volume of a cylinder", "V = πr²h", "", "Объём цилиндра", "Silindr hajmi"],
  ["30-60-90 triangle", "sides x, x√3, 2x", "", "Треугольник 30-60-90", "30-60-90 uchburchagi"],
  ["45-45-90 triangle", "sides x, x, x√2", "", "Треугольник 45-45-90", "45-45-90 uchburchagi"],
  ["Equation of a circle", "(x − h)² + (y − k)² = r²", "", "Уравнение окружности", "Aylana tenglamasi"],
  ["Exponential growth", "y = a(1 + r)ᵗ", "", "Экспоненциальный рост", "Eksponensial o‘sish"],
  ["Arc length", "(θ / 360°) × 2πr", "", "Длина дуги", "Yoy uzunligi"],
];

export const BUILTIN_DECKS: Deck[] = [
  deck("b-ielts-awl", "IELTS: академическая лексика", "IELTS", "30 частых слов для Reading и Writing: значение, пример, перевод.", rows("w", IELTS)),
  deck("b-sat-words", "SAT: слова в контексте", "SAT", "24 слова, которые часто встречаются в вопросах Words in Context.", rows("s", SAT)),
  deck("b-linking", "Связки для эссе и IELTS Writing", "Эссе", "Контраст, следствие, добавление, пример — когда что ставить.", rows("k", LINKING)),
  deck("b-sat-math", "SAT Math: формулы", "SAT", "Формулы, которые экономят время на тесте.", rows("f", MATH)),
];
