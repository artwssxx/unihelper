// Каталог уроков. Видео ментора пока нет (контент снимается неделями) — у каждого урока
// краткий конспект и мини-тест из того же банка, что и моки. videoId появится позже.

import type { QuizQuestion } from "@/lib/quiz";

export interface Lesson {
  id: string;
  courseId: string;
  title: string;
  minutes: number;
  /** Домен/навык из моков, по которому урок рекомендуется. */
  domains: string[];
  summary: string[];
  quiz: string[]; // id вопросов из банка
  /** Вопросы разных типов прямо в уроке (lib/quiz.ts): порядок, сопоставление, пропуски, таблица… */
  questions?: QuizQuestion[];
  /** Флеш-карточки урока «термин — значение». */
  cards?: { front: string; back: string }[];
  isPro: boolean;
  videoId: string | null;
}

export interface Course {
  id: string;
  title: string;
  topic: "SAT Math" | "SAT Reading & Writing" | "IELTS" | "Эссе и гранты";
  language: "ru" | "uz";
  description: string;
  /** Сертификат после всех уроков курса (lib/certificates.ts). Включать только в отдельных курсах. */
  certificate?: boolean;
}

export const COURSES: Course[] = [
  { id: "sat-math", title: "SAT Math: база", topic: "SAT Math", language: "ru", description: "Алгебра, продвинутая математика, данные и геометрия — то, что чаще всего встречается в модулях." },
  { id: "sat-rw", title: "SAT Reading & Writing: стратегии", topic: "SAT Reading & Writing", language: "ru", description: "Пунктуация, переходы, слова в контексте и работа с доказательствами." },
  { id: "ielts-reading", title: "IELTS Reading без паники", topic: "IELTS", language: "ru", description: "True/False/Not Given, заголовки и заполнение пропусков." },
  { id: "essays", title: "Эссе для грантов", topic: "Эссе и гранты", language: "ru", description: "Как писать личное эссе для GKS, Türkiye Bursları и вузов США без клише." },
];

export const LESSONS: Lesson[] = [
  {
    id: "l-linear", courseId: "sat-math", title: "Линейные уравнения и системы", minutes: 8, domains: ["Algebra"], isPro: false, videoId: null,
    summary: [
      "Ищите, что спрашивают: часто не нужен x, а нужно выражение вроде 6x − 4 — умножьте всё уравнение.",
      "Систему решайте сложением, если коэффициенты удобно уравнять, и подстановкой — если переменная уже выражена.",
      "Нет решений — прямые параллельны: коэффициенты при x и y пропорциональны, а свободные члены нет.",
    ],
    quiz: ["m-lin-1", "m-system-1", "m-nosol-1"],
    questions: [
      { id: "rn-path", type: "random_number", domain: "Algebra", prompt: "Решение системы: x = {a}, y = {b}. Чему равно 2x + 3y?", random: { variables: [{ name: "a", min: 2, max: 12 }, { name: "b", min: -6, max: 9 }], formula: "2a+3b" }, explanation: "Подставьте значения: 2·x + 3·y. Систему заново решать не нужно." },
      { id: "fx-simplify", type: "formula", domain: "Algebra", prompt: "Упростите выражение 3(x + 2) − x.", formula: { expression: "2x+6" }, explanation: "3x + 6 − x = 2x + 6." },
    ],
  },
  {
    id: "l-quadratic", courseId: "sat-math", title: "Квадратичные функции и Виета", minutes: 10, domains: ["Advanced Math"], isPro: false, videoId: null,
    summary: [
      "Сумма корней x² + bx + c = 0 равна −b, произведение равно c.",
      "Вершина параболы ax² + bx + c — в точке x = −b/(2a); при a > 0 это минимум.",
      "В композиции f(g(x)) сначала вычисляйте внутреннюю функцию.",
    ],
    quiz: ["m-quadsum-1", "m-vertex-1", "m-compose-1"],
    questions: [
      { id: "mu-root2", type: "multiple", domain: "Advanced Math", prompt: "У каких функций есть корень x = 2?", options: [{ id: "a", text: "f(x) = x² − 4", correct: true }, { id: "b", text: "f(x) = x² − 5x + 6", correct: true }, { id: "c", text: "f(x) = x² + 4" }, { id: "d", text: "f(x) = (x − 2)(x + 3)", correct: true }], explanation: "Подставьте x = 2: получается 0 в первой, второй и четвёртой. У x² + 4 корней нет." },
      { id: "nu-vieta", type: "number", domain: "Advanced Math", prompt: "Чему равна сумма корней уравнения x² − 7x + 10 = 0?", value: 7, explanation: "По Виету сумма корней равна −b/a = 7 (корни 2 и 5)." },
    ],
  },
  {
    id: "l-data", courseId: "sat-math", title: "Проценты, среднее и медиана", minutes: 9, domains: ["Problem-Solving and Data Analysis"], isPro: true, videoId: null,
    summary: [
      "Последовательные изменения в процентах перемножаются: +25% и −50% дают ×1,25 × 0,5.",
      "С вопросами про среднее работайте через суммы: сумма = среднее × количество.",
      "Медиана — середина упорядоченного списка; не забудьте отсортировать.",
    ],
    quiz: ["m-percent-1", "m-mean-1", "m-median-1"],
    questions: [
      { id: "tb-shift", type: "table", domain: "Problem-Solving and Data Analysis", prompt: "К каждому числу набора прибавили 5. Что изменится?", table: { rows: ["Среднее", "Медиана", "Размах", "Стандартное отклонение"], columns: ["Изменится", "Не изменится"], correct: [[true, false], [true, false], [false, true], [false, true]] }, explanation: "Сдвиг всех значений сдвигает центр (среднее и медиану), но не разброс (размах и отклонение)." },
      { id: "rn-percent", type: "random_number", domain: "Problem-Solving and Data Analysis", prompt: "Товар стоил {a} тысяч сумов, цена выросла на {b}%. Сколько тысяч сумов он стоит теперь?", random: { variables: [{ name: "a", min: 20, max: 90 }, { name: "b", min: 5, max: 30 }], formula: "a*(1+b/100)", tolerance: 0.01 }, explanation: "Новая цена = старая · (1 + p/100)." },
    ],
  },
  {
    id: "l-geometry", courseId: "sat-math", title: "Геометрия: Пифагор, окружность, подобие", minutes: 9, domains: ["Geometry and Trigonometry"], isPro: true, videoId: null,
    summary: [
      "Запомните тройки 3-4-5, 5-12-13, 8-15-17, 7-24-25 и их кратные.",
      "Длина окружности 2πr, площадь πr²: из одной величины находите радиус.",
      "У подобных треугольников отношения соответствующих сторон равны.",
    ],
    quiz: ["m-pyth-1", "m-circle-1", "m-similar-2"],
    questions: [
      { id: "mt-formulas", type: "matching", domain: "Geometry and Trigonometry", prompt: "Сопоставьте величину и формулу.", pairs: [{ id: "1", left: "Площадь круга", right: "πr²" }, { id: "2", left: "Длина окружности", right: "2πr" }, { id: "3", left: "Площадь треугольника", right: "½ · a · h" }, { id: "4", left: "Теорема Пифагора", right: "a² + b² = c²" }], explanation: "Площадь круга — πr², длина окружности — 2πr. Эти формулы даны в справке SAT, но их лучше знать." },
      { id: "nu-hyp", type: "number", domain: "Geometry and Trigonometry", prompt: "Катеты прямоугольного треугольника равны 9 и 12. Найдите гипотенузу.", value: 15, explanation: "√(81 + 144) = √225 = 15 (тройка 3-4-5, умноженная на 3)." },
    ],
  },
  {
    id: "l-punctuation", courseId: "sat-rw", title: "Пунктуация между предложениями", minutes: 7, domains: ["Standard English Conventions"], isPro: false, videoId: null,
    summary: [
      "Два независимых предложения нельзя соединить одной запятой — нужна точка с запятой, точка или запятая + союз.",
      "Двоеточие ставится после законченного предложения перед списком или пояснением.",
      "However, therefore, instead — наречия, а не союзы: перед ними в середине предложения нужна точка с запятой.",
    ],
    quiz: ["rw-004", "rw-024", "rw-045"],
    cards: [
      { front: "Comma splice", back: "Ошибка: два полных предложения соединены одной запятой." },
      { front: "Semicolon ( ; )", back: "Соединяет два полных предложения без союза." },
      { front: "Colon ( : )", back: "После полного предложения вводит пояснение, список или пример." },
      { front: "FANBOYS", back: "for, and, nor, but, or, yet, so — союзы, перед которыми ставится запятая между двумя полными предложениями." },
      { front: "Dash ( — )", back: "Выделяет вставку или пояснение; пара тире работает как пара запятых." },
    ],
    questions: [
      { id: "mu-join", type: "multiple", domain: "Standard English Conventions", prompt: "Чем можно правильно соединить два полных предложения?", options: [{ id: "a", text: "Точкой с запятой ( ; )", correct: true }, { id: "b", text: "Запятой и союзом and / but / so", correct: true }, { id: "c", text: "Только запятой" }, { id: "d", text: "Точкой — сделать два предложения", correct: true }], explanation: "Одна запятая между полными предложениями — ошибка comma splice." },
    ],
  },
  {
    id: "l-transitions", courseId: "sat-rw", title: "Переходы и логика текста", minutes: 6, domains: ["Expression of Ideas"], isPro: false, videoId: null,
    summary: [
      "Сначала определите связь между предложениями: контраст, следствие, пример, добавление, последовательность.",
      "Только потом смотрите на варианты: However — контраст, Therefore — следствие, For example — пример.",
      "В Rhetorical Synthesis выбирайте вариант, который отвечает именно на цель из вопроса.",
    ],
    quiz: ["rw-005", "rw-033", "rw-049"],
    questions: [
      { id: "mt-trans", type: "matching", domain: "Expression of Ideas", prompt: "Сопоставьте переход и его логику.", pairs: [{ id: "1", left: "However", right: "контраст" }, { id: "2", left: "Therefore", right: "следствие" }, { id: "3", left: "Moreover", right: "добавление" }, { id: "4", left: "For example", right: "пример" }], explanation: "Сначала определите связь двух предложений, потом выбирайте слово." },
      { id: "bl-trans", type: "blanks", domain: "Expression of Ideas", prompt: "The team expected the new design to fail. {{1}}, it doubled the battery life. The results were promising; {{2}}, the team applied for a patent.", blanks: [{ accepted: ["however", "nevertheless", "nonetheless", "instead"] }, { accepted: ["therefore", "consequently", "thus", "accordingly", "as a result"] }], explanation: "Первый переход — контраст ожиданию, второй — следствие." },
    ],
  },
  {
    id: "l-context", courseId: "sat-rw", title: "Слова в контексте и структура текста", minutes: 7, domains: ["Craft and Structure"], isPro: true, videoId: null,
    summary: [
      "Предскажите слово своими словами, прежде чем читать варианты.",
      "Сигналы although, yet, far from показывают контраст — ответ противоположен соседней части.",
      "Вопрос о функции предложения — это вопрос «зачем оно здесь», а не «о чём оно».",
    ],
    quiz: ["rw-001", "rw-020", "rw-040"],
    questions: [
      { id: "so-structure", type: "sorting", domain: "Craft and Structure", prompt: "Расставьте шаги решения вопроса «слово в контексте».", options: [{ id: "a", text: "Закрыть варианты и прочитать предложение" }, { id: "b", text: "Подставить своё простое слово вместо пропуска" }, { id: "c", text: "Найти вариант, близкий по смыслу к своему слову" }, { id: "d", text: "Проверить вариант в предложении целиком" }], explanation: "Своё слово до вариантов защищает от ловушек с похожими, но неверными по смыслу словами." },
    ],
  },
  {
    id: "l-evidence", courseId: "sat-rw", title: "Доказательства и выводы", minutes: 8, domains: ["Information and Ideas"], isPro: true, videoId: null,
    summary: [
      "Правильный ответ всегда подтверждается конкретной фразой из текста.",
      "Чтобы поддержать причинную связь, нужно сравнение с контрольной группой.",
      "Остерегайтесь слишком сильных формулировок: proves, always, only.",
    ],
    quiz: ["rw-008", "rw-023", "rw-042"],
    questions: [
      { id: "sg-support", type: "single", domain: "Information and Ideas", prompt: "Утверждение: «Городские сады снижают температуру улиц». Какой факт поддерживает его сильнее всего?", options: [{ id: "a", text: "Жителям нравится гулять в садах." }, { id: "b", text: "Летом на улицах рядом с садами было в среднем на 2 °C прохладнее, чем на улицах без них.", correct: true }, { id: "c", text: "Сады есть во многих крупных городах." }, { id: "d", text: "Деревья в садах сажали волонтёры." }], explanation: "Нужны данные именно о температуре — остальное к утверждению не относится." },
    ],
  },
  {
    id: "l-tfng", courseId: "ielts-reading", title: "True / False / Not Given", minutes: 8, domains: ["True/False/Not Given", "Yes/No/Not Given"], isPro: false, videoId: null,
    summary: [
      "FALSE — текст прямо противоречит утверждению. NOT GIVEN — текст об этом молчит.",
      "Yes/No/Not Given проверяет мнение автора, True/False/Not Given — факты.",
      "Вопросы идут в порядке текста: ищите ответ после места предыдущего.",
    ],
    quiz: ["r02", "r04", "r07"],
    cards: [
      { front: "TRUE", back: "Утверждение говорит то же, что текст, другими словами." },
      { front: "FALSE", back: "Утверждение противоречит тексту." },
      { front: "NOT GIVEN", back: "В тексте нет информации, чтобы подтвердить или опровергнуть утверждение." },
      { front: "Paraphrase", back: "Та же мысль другими словами — так IELTS прячет ответы TRUE." },
      { front: "Qualifiers: all, some, never, usually", back: "Слова-ограничители: одно такое слово меняет ответ с TRUE на FALSE." },
    ],
    questions: [
      { id: "tb-tfng", type: "table", domain: "True/False/Not Given", prompt: "Текст: «The city library opened in 1998. It is open every day except Sunday, and entry is free for students.»\nОтметьте ответ для каждого утверждения.", table: { rows: ["The library opens on Sundays.", "Students do not pay to enter.", "The library has a café."], columns: ["TRUE", "FALSE", "NOT GIVEN"], correct: [[false, true, false], [true, false, false], [false, false, true]] }, explanation: "Воскресенье — прямо противоречит тексту (FALSE); бесплатный вход — то же другими словами (TRUE); про кафе в тексте ничего нет (NOT GIVEN)." },
    ],
  },
  {
    id: "l-completion", courseId: "ielts-reading", title: "Заполнение пропусков и заголовки", minutes: 7, domains: ["Sentence completion", "Summary completion", "Matching headings"], isPro: true, videoId: null,
    summary: [
      "Соблюдайте лимит слов: NO MORE THAN TWO WORDS — значит один или два.",
      "Слово копируется из текста без изменения формы.",
      "Для заголовка абзаца читайте первое и последнее предложения.",
    ],
    quiz: ["r09", "r12", "r16"],
    questions: [
      { id: "bl-bees", type: "blanks", domain: "Sentence completion", prompt: "Текст: «Honeybees tell other bees where to find food by performing a special dance near the hive.»\nЗаполните пропуски словами из текста (ONE WORD): Bees use a {{1}} to show where {{2}} is.", blanks: [{ accepted: ["dance"] }, { accepted: ["food"] }], explanation: "Слова берутся из текста без изменений формы." },
    ],
  },
  {
    id: "l-essay", courseId: "essays", title: "Личное эссе без клише", minutes: 12, domains: [], isPro: false, videoId: null,
    summary: [
      "Одна конкретная история лучше списка достижений: покажите, как вы думаете и что изменилось.",
      "Уберите клише: «с детства мечтал», «изменить мир», «моя страсть».",
      "Заканчивайте тем, что вы будете делать в программе — связь с грантом или вузом.",
    ],
    quiz: [],
    questions: [
      { id: "so-essay", type: "sorting", domain: "Эссе", prompt: "Расставьте части личного эссе в удачном порядке.", options: [{ id: "a", text: "Сцена-зацепка: конкретный момент" }, { id: "b", text: "Контекст: кто вы и что происходило" }, { id: "c", text: "Действие: что вы сделали" }, { id: "d", text: "Изменение: что поняли о себе" }, { id: "e", text: "Связь с программой: что будете делать дальше" }], explanation: "Начните с живой сцены, а заканчивайте связью с грантом или вузом." },
      { id: "mu-cliche", type: "multiple", domain: "Эссе", prompt: "Какие фразы — клише, которые лучше убрать?", options: [{ id: "a", text: "«С детства я мечтал стать врачом»", correct: true }, { id: "b", text: "«Я хочу изменить мир»", correct: true }, { id: "c", text: "«В 7 утра я в третий раз переписывал код датчика»" }, { id: "d", text: "«Моя страсть — наука»", correct: true }], explanation: "Конкретная деталь показывает вас лучше общих слов." },
    ],
  },
];

export function lessonsForDomains(domains: string[], limit = 3): Lesson[] {
  const out: Lesson[] = [];
  for (const d of domains) for (const l of LESSONS) if (l.domains.includes(d) && !out.includes(l)) out.push(l);
  return out.slice(0, limit);
}
