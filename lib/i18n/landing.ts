// Тексты лендинга v4 на трёх языках. Узбекский — латиница.

export type Lang = "ru" | "uz" | "en";
// Порядок языков — как во всём сайте (lib/i18n/translate.ts): RU · UZ · EN.
export const LANGS: { id: Lang; label: string }[] = [
  { id: "ru", label: "RU" },
  { id: "uz", label: "UZ" },
  { id: "en", label: "EN" },
];

type Item = { title: string; text: string };
/** Шаг «Твоего пути»: short — коротко, подписью у звезды на карте. */
type Step = Item & { short: string };

export interface LandingDict {
  nav: { play: string; path: string; features: string; pricing: string; faq: string; demo: string; login: string; start: string; theme: string; blog: string; courses: string; team: string; cabinet: string; menu: string; close: string; tg: string; ig: string; events: string };
  hero: {
    pre: string; rot: string[]; post: string; l2pre: string; accent: string; l2post: string;
    sub: string; cta: string; how: string; core: string; coreSub: string; foxLabel: string; sticker: string; essay: string;
    /** Подпись к рендеру лиса на первом экране. */
    foxAlt: string;
    /** Зимнее оформление: поздравление вместо «новое» (включается в админке). */
    nySoon: string; nyHappy: string; foxWinterAlt: string;
  };
  marquee: string[];
  play: {
    eyebrow: string; titlePre: string; titleAccent: string; titlePost: string;
    gpa: string; ielts: string; sat: string; act: string; essay: string; note: string;
    strength: string; improve: string; levels: [string, string, string, string];
    tips: { ielts: string; act: string; essay: string; sat: string; ok: string };
    p1: string; p1s: string; p2: string; p2s: string; p3: string; p3s: string;
    pills: { no: string; real: string; amb: string; high: string; backup: string };
  };
  /** hover — подсказка «наведи на карточки»: видна только там, где есть наведение мышью. */
  fit: { eyebrow: string; titlePre: string; titleAccent: string; titlePost: string; text: string; hover: string; cards: [Item, Item, Item] };
  path: { eyebrow: string; titlePre: string; titleAccent: string; steps: [Step, Step, Step, Step, Step]; sky: string; names: { fox: string; sge: string; cyg: string; albireo: string; stars: [string, string, string, string, string] } };
  features: {
    eyebrow: string; titlePre: string; titleAccent: string; titlePost: string;
    mocks: Item & { light: string; hard: string; lightTag: string; hardTag: string; progress: string; lightNote: string; hardNote: string; cta: string };
    advisor: Item & { q: string; a: string };
    roadmap: Item & { checks: [string, string, string, string] };
    events: Item & { event: string; ticket: string };
    lessons: Item & { lesson: string; of: string };
    portfolio: Item & { bio: string };
    local: Item & { tags: [string, string, string, string] };
  };
  /** «Ещё возможности» — разделы кабинета, которых нет в основной сетке. */
  more: {
    eyebrow: string; titlePre: string; titleAccent: string; titlePost: string;
    speaking: Item; diary: Item; flash: Item; community: Item; parents: Item; coins: Item; review: Item;
  };
  /** Сцена «UniCoins и награды»: монета, при прокрутке — кубок. Текст про монеты — more.coins.text. */
  coins: {
    chip1: string; title1Pre: string; title1Accent: string; stat1: string; stat1s: string; stat2: string; stat2s: string;
    chip2: string; title2Pre: string; title2Accent: string; text2: string; coinAlt: string; keyAlt: string;
  };
  /** Блок «Ивенты» — ведёт на страницу /events-info (ученикам и организаторам). */
  events: {
    eyebrow: string; titlePre: string; titleAccent: string; titlePost: string; text: string;
    points: [string, string, string, string]; more: string; org: string; ticketAlt: string;
  };
  pricing: {
    eyebrow: string; titlePre: string; titleAccent: string; popular: string; orCoins: string;
    plans: { name: string; amt: string; per?: string; items: string[]; cta: string; promo?: string }[];
  };
  faq: { eyebrow: string; title: string; write: string; items: { q: string; a: string }[] };
  cta: { titlePre: string; titleAccent: string; titlePost: string; countries: { id: string; label: string }[]; go: string; goFor: string; note: string; letterAlt: string };
  footer: { tagline: string; product: string; partners: string; schools: string; unis: string; organizers: string; investors: string; company: string; team: string; privacy: string; contacts: string };
}

const ru: LandingDict = {
  nav: { play: "Попробовать", path: "Путь", features: "Возможности", pricing: "Тарифы", faq: "FAQ", demo: "Демо", login: "Войти", start: "Начать", theme: "Переключить тему", blog: "Блог", courses: "Курсы", team: "Команда", cabinet: "Кабинет", menu: "Меню", close: "Закрыть", tg: "Наш Telegram-канал", ig: "Наш Instagram", events: "Ивенты" },
  hero: {
    pre: "Поступай ", rot: ["в Корею", "в Венгрию", "в США", "в Германию", "в Турцию", "в Ташкент"], post: "", l2pre: "по ", accent: "плану", l2post: ", а не наугад.",
    sub: "Портфолио, честная оценка, подбор программ и грантов, моки и дорожная карта — в одном месте. На узбекском, русском и английском.",
    cta: "Оценить профиль", how: "Как это работает", core: "Твой профиль", coreSub: "в центре плана", foxLabel: "Юни, лис-помощник UniHelper, играет с кубиками вузов", sticker: "без «шансов в %»", essay: "Эссе",
    foxAlt: "Лис UniHelper в шапочке выпускника — эмаль и золото",
    nySoon: "С наступающим Новым годом!", nyHappy: "С Новым годом!", foxWinterAlt: "Лис UniHelper со снегом на шапочке выпускника",
  },
  marquee: ["Stipendium Hungaricum", "GKS Korea", "Türkiye Bursları", "DAAD", "Need-based aid США", "Частные вузы Узбекистана", "IELTS", "SAT"],
  play: {
    eyebrow: "ПОПРОБУЙ ПРЯМО ЗДЕСЬ", titlePre: "Подвигай ползунки — увидишь, как ", titleAccent: "меняется", titlePost: " твой план.",
    gpa: "GPA (из 5)", ielts: "IELTS", sat: "SAT (или по моку)", act: "Сильные активности и проекты", essay: "Эссе проверено в UniHelper",
    note: "Демо с упрощёнными правилами. В продукте требования берутся с официальных сайтов и проверяются экспертом.",
    strength: "Сила профиля", improve: "ЧТО ПРОКАЧАТЬ", levels: ["Начальный", "Развивающийся", "Сильный", "Очень сильный"],
    tips: {
      ielts: "IELTS ниже 6,0 закрывает большинство грантов. Начни с моков IELTS Reading и Writing.",
      act: "Активностей мало. Загляни в ивенты: олимпиады и проекты под твою специальность.",
      essay: "Эссе ещё не оценено — без него высокое соответствие невозможно.",
      sat: "Подтяни SAT: моки в хард-режиме и уроки по слабым темам.",
      ok: "Профиль сильный. Сфокусируйся на эссе под каждую программу и рекомендациях.",
    },
    p1: "Частный вуз в Ташкенте", p1s: "мин. IELTS 5,5 · без гранта", p2: "Вуз в Венгрии · Stipendium Hungaricum", p2s: "мин. IELTS 6,0 · полный грант", p3: "Топ-вуз в Корее · GKS", p3s: "мин. IELTS 6,5 · эссе и интервью решают",
    pills: { no: "не соответствует", real: "реалистично", amb: "амбициозно", high: "высокое соответствие", backup: "запасной вариант" },
  },
  fit: {
    eyebrow: "ЧЕСТНАЯ ОЦЕНКА", titlePre: "Три оценки вместо одной ", titleAccent: "цифры", titlePost: ".",
    text: "Средние баллы поступивших не скажут, поступишь ли именно ты. Поэтому мы показываем причины, требования и то, что ещё не оценено.",
    hover: "Наведи на карточки.",
    cards: [
      { title: "Сила профиля", text: "Profile Strength: насколько силён профиль сам по себе — из 100, это не шанс поступления." },
      { title: "Admission Fit", text: "Насколько ты подходишь конкретной программе — требования, портфолио, эссе, конкурс." },
      { title: "Funding Fit", text: "Реально ли получить деньги. Отдельно от поступления." },
    ],
  },
  path: {
    eyebrow: "ТВОЙ ПУТЬ", titlePre: "От 9 класса до письма о ", titleAccent: "зачислении",
    sky: "5 шагов — 5 звёзд созвездия Лисички (Vulpecula).",
    names: { fox: "ЛИСИЧКА · VULPECULA", sge: "Стрела", cyg: "Лебедь", albireo: "Альбирео", stars: ["23 Vul", "15 Vul", "13 Vul", "Ансер · α Vul", "1 Vul"] },
    steps: [
      { title: "9 класс · старт", short: "Профиль и дорожная карта", text: "Профиль, сила профиля, первые цели и дорожная карта." },
      { title: "10 класс · тесты", short: "Моки SAT и IELTS", text: "Моки SAT и IELTS, уроки по слабым темам, официальный экзамен." },
      { title: "Лето · активности", short: "Ивенты и олимпиады", text: "Ивенты, олимпиады, проект. Участие с QR — сразу в портфолио." },
      { title: "11 класс · эссе", short: "Эссе и портфолио", text: "Эссе с ИИ-разбором, рекомендации, сайт-портфолио." },
      { title: "Заявки отправлены", short: "Чек-листы и дедлайны", text: "Чек-листы по каждому вузу и напоминания до дедлайна." },
    ],
  },
  features: {
    eyebrow: "ВСЁ В ОДНОМ МЕСТЕ", titlePre: "Инструменты, которые ", titleAccent: "делают", titlePost: " работу за тебя.",
    mocks: { title: "SAT и IELTS моки", text: "Вопросы подбираются из банка заново для каждой попытки. В хард-режиме уйти со вкладки — значит закончить попытку.", light: "Лёгкий", hard: "Хард", lightTag: "Лёгкий режим", hardTag: "Хард-режим", progress: "SAT Math · модуль 2 · вопрос 14 из 22", lightNote: "Подсказка доступна · разбор после ответа", hardNote: "Вышел из вкладки — попытка прервана, балл не засчитан", cta: "Попробовать мок" },
    advisor: { title: "AI Advisor", text: "Отвечает с учётом профиля. Дедлайны — только со ссылкой на официальный сайт.", q: "Хватит IELTS 6,5 для GKS?", a: "Смотри требования своей программы: минимум отличается. Ссылка на официальный сайт — ниже." },
    roadmap: { title: "Дорожная карта", text: "План по месяцам и напоминания.", checks: ["SAT-мок, хард-режим", "Записаться на хакатон", "Черновик эссе", "Попросить рекомендацию"] },
    events: { title: "Ивенты в один клик", text: "Отметка по QR — сразу в портфолио с пометкой «подтверждено».", event: "Хакатон для школьников", ticket: "Билет · запись подтверждена" },
    lessons: { title: "Уроки", text: "Короткие уроки от студентов, поступивших на грант. После мока — по твоим слабым темам.", lesson: "Advanced Math: вершина и Виета", of: "урок 2 из 4" },
    portfolio: { title: "Сайт-портфолио за минуту", text: "Страница из твоего профиля — ссылку можно приложить к заявке. Контакты и оценки скрыты, пока ты их не откроешь.", bio: "Computer Science · олимпиада · волонтёр" },
    local: { title: "Узбекские вузы — тоже", text: "Частные вузы и филиалы зарубежных университетов. Часто это лучший запасной вариант, который семья потянет без гранта.", tags: ["Ташкент", "Самарканд", "Филиалы", "Запасной вариант"] },
  },
  more: {
    eyebrow: "ЕЩЁ ВОЗМОЖНОСТИ", titlePre: "Готовься ", titleAccent: "каждый", titlePost: " день.",
    speaking: { title: "IELTS Speaking голосом", text: "Отвечай вслух на вопросы Part 1–3. ИИ слушает запись и даёт примерную оценку по критериям IELTS с разбором произношения. Аудио нигде не сохраняется." },
    diary: { title: "Дневник eMaktab и EMIS", text: "Подключи электронный дневник — оценки, расписание и домашка в одном месте. UniHelper покажет, как рост или падение по предмету меняет подбор программ. Пароль не сохраняется." },
    flash: { title: "Флеш-карточки и работа над ошибками", text: "Готовые колоды: лексика IELTS, слова SAT, формулы. Ошибки из моков и уроков сами становятся карточками — повторяешь, пока не запомнишь." },
    community: { title: "Комьюнити «ищу команду»", text: "Найди команду для хакатона или проекта. Общение только внутри сайта: контакты скрыты, у каждого сообщения есть «Пожаловаться»." },
    parents: { title: "Кабинет для родителей", text: "Родитель видит только итоги: силу профиля, моки, план и вузы — без переписки и эссе. Только если ты сам дал код; отключить можно в любой момент." },
    coins: { title: "UniCoins за прогресс", text: "Монеты за новые рекорды в моках, шаги плана и ежедневные задания. Трать их в магазине на разовое открытие Pro-функций." },
    review: { title: "Разбор заявки целиком", text: "Эссе, активности и список вузов глазами приёмной комиссии — что усилить до отправки." },
  },
  coins: {
    chip1: "UniCoins", title1Pre: "Монеты за ", title1Accent: "прогресс", stat1: "Pro на день", stat1s: "или на неделю за монеты", stat2: "Уровни", stat2s: "и достижения",
    chip2: "Магазин", title2Pre: "Монеты открывают ", title2Accent: "Pro", text2: "Трать UniCoins на Pro на день или неделю — или открой одну функцию разово: хард-мок, проверку IELTS Writing, эссе сверх лимита, ещё сообщения AI Advisor.",
    coinAlt: "Монета UniCoin с лисом", keyAlt: "Золотой ключ с лисом",
  },
  events: {
    eyebrow: "ИВЕНТЫ", titlePre: "Одна анкета — ", titleAccent: "все", titlePost: " ивенты.",
    text: "Олимпиады, хакатоны, MUN, летние школы и волонтёрство — в одной ленте под твои направления. И онлайн-контесты Codeforces, CodeChef и Devpost, подобранные по профилю.",
    points: ["Запись в одно касание", "Билет с QR на сайте и в боте", "Анонсы по направлениям в Telegram", "Участие — в портфолио с пометкой «подтверждено»"],
    more: "Всё об ивентах", org: "Организаторам",
    ticketAlt: "Эмалевый билет на ивент с QR-кодом",
  },
  pricing: {
    eyebrow: "ТАРИФЫ", titlePre: "Дешевле одного часа у ", titleAccent: "консультанта", popular: "популярный", orCoins: "или Pro на день и неделю за UniCoins",
    plans: [
      { name: "Free", amt: "0 сум", items: ["Сила профиля и подбор программ", "3 программы в моём списке", "1 SAT-мок и 1 IELTS Reading в месяц", "3 проверки эссе ИИ в месяц", "Speaking, дневник и флеш-карточки"], cta: "Оценить профиль" },
      { name: "Pro", amt: "30 000 сум", per: "в месяц", items: ["Причины оценок и что усилить", "Моки без лимита и хард-режим", "IELTS Writing с оценкой ИИ", "30 проверок эссе в месяц", "Все курсы"], cta: "Получить Pro", promo: "Первые 3 дня — бесплатно, сразу после регистрации" },
      { name: "Школам", amt: "от 30 000 сум", per: "за ученика в месяц", items: ["Кабинет консультанта", "Классные пробники в хард-режиме", "Отчёты по поступлениям"], cta: "Связаться" },
    ],
  },
  faq: {
    eyebrow: "ВОПРОСЫ", title: "Частые вопросы", write: "Написать в Telegram",
    items: [
      { q: "Это заменяет консультанта?", a: "Для большинства шагов — да: подборка программ, план, проверка эссе, моки. Консультации менторов — студентов, поступивших на грант, — появятся в тарифе «Сезон»." },
      { q: "Почему нет шанса в процентах?", a: "Средние баллы поступивших не дают личной вероятности. Мы показываем, насколько ты подходишь программе и грантам, почему, и что ещё не оценено." },
      { q: "Откуда данные о требованиях и дедлайнах?", a: "С официальных сайтов вузов и грантов. Пока данные проходят проверку экспертом, они помечены «ориентировочно» — сверяй даты и суммы по ссылке на официальный сайт." },
      { q: "Насколько точен балл мока?", a: "Это примерная оценка диапазоном, а не официальный балл. Перед экзаменом советуем пройти и официальные пробники." },
    ],
  },
  cta: {
    titlePre: "Куда ты ", titleAccent: "хочешь", titlePost: " поступить?",
    countries: [{ id: "KR", label: "Корея" }, { id: "HU", label: "Венгрия" }, { id: "US", label: "США" }, { id: "DE", label: "Германия" }, { id: "TR", label: "Турция" }, { id: "UZ", label: "Узбекистан" }],
    go: "Оценить профиль", goFor: "Подобрать программы: {c}", note: "Бесплатно. Вход через Telegram, Google или почту — минута, потом анкета на 3 минуты.", letterAlt: "Письмо о зачислении с сургучной печатью",
  },
  footer: { tagline: "Помощник по поступлению за рубеж и в частные вузы Узбекистана.", product: "Продукт", partners: "Партнёрам", schools: "Школам", unis: "Вузам", organizers: "Организаторам", investors: "Инвесторам", company: "Компания", team: "Команда", privacy: "Конфиденциальность", contacts: "Контакты" },
};

const uz: LandingDict = {
  nav: { play: "Sinab ko‘rish", path: "Yo‘l", features: "Imkoniyatlar", pricing: "Tariflar", faq: "FAQ", demo: "Demo", login: "Kirish", start: "Boshlash", theme: "Mavzuni almashtirish", blog: "Blog", courses: "Kurslar", team: "Jamoa", cabinet: "Kabinet", menu: "Menyu", close: "Yopish", tg: "Telegram kanalimiz", ig: "Instagram sahifamiz", events: "Tadbirlar" },
  hero: {
    pre: "", rot: ["Koreyaga", "Vengriyaga", "AQShga", "Germaniyaga", "Turkiyaga", "Toshkentga"], post: " o‘qishga kir —", l2pre: "", accent: "reja", l2post: " bilan, tavakkal emas.",
    sub: "Portfolio, halol baho, dastur va grantlarni tanlash, sinov testlari va yo‘l xaritasi — bir joyda. O‘zbek, rus va ingliz tillarida.",
    cta: "Profilni baholash", how: "Qanday ishlaydi", core: "Sening profiling", coreSub: "reja markazida", foxLabel: "Yuni — UniHelper tulki-yordamchisi universitet kubiklari bilan o‘ynayapti", sticker: "«% imkoniyat»siz", essay: "Esse",
    foxAlt: "Bitiruvchi qalpog‘idagi UniHelper tulkisi — emal va oltin",
    nySoon: "Kirib kelayotgan Yangi yil bilan!", nyHappy: "Yangi yilingiz bilan!", foxWinterAlt: "Bitiruvchi qalpog‘ida qor bilan UniHelper tulkisi",
  },
  marquee: ["Stipendium Hungaricum", "GKS Korea", "Türkiye Bursları", "DAAD", "AQShda need-based aid", "O‘zbekistondagi xususiy OTMlar", "IELTS", "SAT"],
  play: {
    eyebrow: "SHU YERDA SINAB KO‘R", titlePre: "Slayderlarni sur — rejang qanday ", titleAccent: "o‘zgarishini", titlePost: " ko‘rasan.",
    gpa: "GPA (5 dan)", ielts: "IELTS", sat: "SAT (yoki sinov bo‘yicha)", act: "Kuchli faoliyat va loyihalar", essay: "Esse UniHelperda tekshirilgan",
    note: "Soddalashtirilgan qoidalar bilan demo. Mahsulotda talablar rasmiy saytlardan olinadi va ekspert tomonidan tekshiriladi.",
    strength: "Profil kuchi", improve: "NIMANI KUCHAYTIRISH", levels: ["Boshlang‘ich", "Rivojlanmoqda", "Kuchli", "Juda kuchli"],
    tips: {
      ielts: "IELTS 6,0 dan past bo‘lsa, ko‘pchilik grantlar yopiq. IELTS Reading va Writing sinov testlaridan boshla.",
      act: "Faoliyat kam. Tadbirlarni ko‘r: mutaxassisligingga mos olimpiada va loyihalar.",
      essay: "Esse hali baholanmagan — usiz yuqori moslik bo‘lmaydi.",
      sat: "SATni oshir: qattiq rejimdagi sinov testlari va zaif mavzular bo‘yicha darslar.",
      ok: "Profil kuchli. Har bir dastur uchun esse va tavsiyanomalarga e’tibor qarat.",
    },
    p1: "Toshkentdagi xususiy OTM", p1s: "min. IELTS 5,5 · grantsiz", p2: "Vengriyadagi OTM · Stipendium Hungaricum", p2s: "min. IELTS 6,0 · to‘liq grant", p3: "Koreyadagi top OTM · GKS", p3s: "min. IELTS 6,5 · esse va intervyu hal qiladi",
    pills: { no: "mos emas", real: "real", amb: "ambitsiyali", high: "yuqori moslik", backup: "zaxira variant" },
  },
  fit: {
    eyebrow: "HALOL BAHO", titlePre: "Bitta ", titleAccent: "raqam", titlePost: " o‘rniga uchta baho.",
    text: "Qabul qilinganlarning o‘rtacha ballari aynan sen kira olasanmi — buni aytmaydi. Shuning uchun sabablar, talablar va hali baholanmagan narsalarni ko‘rsatamiz.",
    hover: "Kartalar ustiga olib bor.",
    cards: [
      { title: "Profil kuchi", text: "Profile Strength: profil o‘zi qanchalik kuchli — 100 dan, bu qabul imkoniyati emas." },
      { title: "Admission Fit", text: "Aniq dasturga qanchalik mossan — talablar, portfolio, esse, tanlov." },
      { title: "Funding Fit", text: "Pul olish real-mi. Qabuldan alohida." },
    ],
  },
  path: {
    eyebrow: "SENING YO‘LING", titlePre: "9-sinfdan ", titleAccent: "qabul xatigacha",
    sky: "5 qadam — Tulkicha (Vulpecula) yulduz turkumining 5 ta yulduzi.",
    names: { fox: "TULKICHA · VULPECULA", sge: "O‘q", cyg: "Oqqush", albireo: "Albireo", stars: ["23 Vul", "15 Vul", "13 Vul", "Anser · α Vul", "1 Vul"] },
    steps: [
      { title: "9-sinf · start", short: "Profil va yo‘l xaritasi", text: "Profil, profil kuchi, birinchi maqsadlar va yo‘l xaritasi." },
      { title: "10-sinf · testlar", short: "SAT va IELTS testlari", text: "SAT va IELTS sinov testlari, zaif mavzular bo‘yicha darslar, rasmiy imtihon." },
      { title: "Yoz · faoliyat", short: "Tadbirlar va olimpiadalar", text: "Tadbirlar, olimpiadalar, loyiha. QR bilan ishtirok — darhol portfolioga." },
      { title: "11-sinf · esse", short: "Esse va portfolio", text: "SI tahlili bilan esse, tavsiyanomalar, portfolio sayt." },
      { title: "Arizalar yuborildi", short: "Cheklistlar va muddatlar", text: "Har bir OTM bo‘yicha cheklistlar va muddatgacha eslatmalar." },
    ],
  },
  features: {
    eyebrow: "HAMMASI BIR JOYDA", titlePre: "Ishni sen uchun ", titleAccent: "bajaradigan", titlePost: " vositalar.",
    mocks: { title: "SAT va IELTS sinov testlari", text: "Har bir urinish uchun savollar bankdan qaytadan tanlanadi. Qattiq rejimda tabdan chiqish — urinish tugadi degani.", light: "Yengil", hard: "Qattiq", lightTag: "Yengil rejim", hardTag: "Qattiq rejim", progress: "SAT Math · 2-modul · 22 tadan 14-savol", lightNote: "Maslahat bor · javobdan keyin tahlil", hardNote: "Tabdan chiqding — urinish to‘xtatildi, ball hisoblanmadi", cta: "Sinovni sinab ko‘rish" },
    advisor: { title: "AI Advisor", text: "Profilingni hisobga olib javob beradi. Muddatlar — faqat rasmiy sayt havolasi bilan.", q: "GKS uchun IELTS 6,5 yetadimi?", a: "Dasturingning talablarini ko‘r: minimum farq qiladi. Rasmiy sayt havolasi — pastda." },
    roadmap: { title: "Yo‘l xaritasi", text: "Oyma-oy reja va eslatmalar.", checks: ["SAT sinovi, qattiq rejim", "Xakatonga yozilish", "Esse qoralamasi", "Tavsiyanoma so‘rash"] },
    events: { title: "Bir bosishda tadbirlar", text: "QR orqali belgi — «tasdiqlangan» belgisi bilan darhol portfolioga.", event: "Maktab o‘quvchilari uchun xakaton", ticket: "Chipta · ro‘yxatdasan" },
    lessons: { title: "Darslar", text: "Grant bilan o‘qishga kirgan talabalardan qisqa darslar. Sinovdan keyin — zaif mavzularingga ko‘ra.", lesson: "Advanced Math: cho‘qqi va Viyet", of: "4 tadan 2-dars" },
    portfolio: { title: "Bir daqiqada portfolio sayt", text: "Profilingdan sahifa — havolani arizaga qo‘shish mumkin. Kontaktlar va baholar sen ochmaguningcha yashirin.", bio: "Computer Science · olimpiada · volontyor" },
    local: { title: "O‘zbek OTMlari ham", text: "Xususiy OTMlar va xorijiy universitetlar filiallari. Ko‘pincha bu oila grantsiz ko‘tara oladigan eng yaxshi zaxira variant.", tags: ["Toshkent", "Samarqand", "Filiallar", "Zaxira variant"] },
  },
  more: {
    eyebrow: "YANA IMKONIYATLAR", titlePre: "Har ", titleAccent: "kuni", titlePost: " tayyorlan.",
    speaking: { title: "Ovozli IELTS Speaking", text: "Part 1–3 savollariga ovoz chiqarib javob ber. SI yozuvni tinglab, IELTS mezonlari bo‘yicha taxminiy baho va talaffuz tahlilini beradi. Audio hech qayerda saqlanmaydi." },
    diary: { title: "eMaktab va EMIS kundaligi", text: "Elektron kundalikni ula — baholar, dars jadvali va uy vazifalari bir joyda. UniHelper fan bo‘yicha o‘sish yoki pasayish dasturlar tanlovini qanday o‘zgartirishini ko‘rsatadi. Parol saqlanmaydi." },
    flash: { title: "Fleshkartalar va xatolar ustida ishlash", text: "Tayyor to‘plamlar: IELTS leksikasi, SAT so‘zlari, formulalar. Sinov va darslardagi xatolar o‘zi kartaga aylanadi — eslab qolguningcha takrorlaysan." },
    community: { title: "Hamjamiyat: «jamoa qidiryapman»", text: "Xakaton yoki loyiha uchun jamoa top. Muloqot faqat sayt ichida: kontaktlar yashirin, har bir xabarda «Shikoyat qilish» bor." },
    parents: { title: "Ota-onalar uchun kabinet", text: "Ota-ona faqat natijalarni ko‘radi: profil kuchi, sinovlar, reja va OTMlar — yozishmalar va essesiz. Faqat sen kod bersang; istalgan vaqtda o‘chirib qo‘yish mumkin." },
    coins: { title: "Rivojlanish uchun UniCoins", text: "Sinovlardagi yangi rekordlar, reja qadamlari va kunlik vazifalar uchun tangalar. Ularni do‘konda Pro funksiyalarini bir martalik ochishga sarfla." },
    review: { title: "Arizani to‘liq tahlil qilish", text: "Esse, faoliyatlar va OTMlar ro‘yxati qabul komissiyasi nigohida — yuborishdan oldin nimani kuchaytirish kerak." },
  },
  coins: {
    chip1: "UniCoins", title1Pre: "Rivojlanish uchun ", title1Accent: "tangalar", stat1: "Bir kunlik Pro", stat1s: "yoki bir haftalik — tangalar evaziga", stat2: "Darajalar", stat2s: "va yutuqlar",
    chip2: "Do‘kon", title2Pre: "Tangalar bilan — ", title2Accent: "Pro", text2: "UniCoins’ni bir kunlik yoki bir haftalik Pro’ga sarfla — yoki bitta funksiyani bir martaga och: qattiq rejimli sinov, IELTS Writing tekshiruvi, limitdan ortiq esse, AI Advisor uchun qo‘shimcha xabarlar.",
    coinAlt: "Tulki tasvirli UniCoin tangasi", keyAlt: "Tulki tasvirli oltin kalit",
  },
  events: {
    eyebrow: "TADBIRLAR", titlePre: "Bitta so‘rovnoma — ", titleAccent: "barcha", titlePost: " tadbirlar.",
    text: "Olimpiadalar, xakatonlar, MUN, yozgi maktablar va volontyorlik — yo‘nalishlaringga mos bitta lentada. Profilingga ko‘ra tanlangan Codeforces, CodeChef va Devpost onlayn musobaqalari ham.",
    points: ["Bir bosishda yozilish", "Saytda va botda QR chipta", "Telegram’da yo‘nalishlar bo‘yicha e’lonlar", "Ishtirok — «tasdiqlangan» belgisi bilan portfolioda"],
    more: "Tadbirlar haqida batafsil", org: "Tashkilotchilarga",
    ticketAlt: "QR kodli emal tadbir chiptasi",
  },
  pricing: {
    eyebrow: "TARIFLAR", titlePre: "Konsultantning bir soatidan ", titleAccent: "arzonroq", popular: "ommabop", orCoins: "yoki bir kunlik va bir haftalik Pro — UniCoins evaziga",
    plans: [
      { name: "Free", amt: "0 so‘m", items: ["Profil kuchi va dasturlar tanlovi", "Ro‘yxatda 3 ta dastur", "Oyiga 1 ta SAT sinovi va 1 ta IELTS Reading", "Oyiga 3 ta esse SI tekshiruvi", "Speaking, kundalik va fleshkartalar"], cta: "Profilni baholash" },
      { name: "Pro", amt: "30 000 so‘m", per: "oyiga", items: ["Baholar sabablari va nimani kuchaytirish", "Cheksiz sinovlar va qattiq rejim", "SI bahosi bilan IELTS Writing", "Oyiga 30 ta esse tekshiruvi", "Barcha kurslar"], cta: "Pro ni olish", promo: "Birinchi 3 kun — ro‘yxatdan o‘tgandan so‘ng bepul" },
      { name: "Maktablarga", amt: "30 000 so‘mdan", per: "o‘quvchi uchun oyiga", items: ["Konsultant kabineti", "Qattiq rejimda sinfiy sinovlar", "Qabul bo‘yicha hisobotlar"], cta: "Bog‘lanish" },
    ],
  },
  faq: {
    eyebrow: "SAVOLLAR", title: "Ko‘p beriladigan savollar", write: "Telegram’da yozish",
    items: [
      { q: "Bu konsultantni almashtiradimi?", a: "Ko‘p qadamlar uchun — ha: dasturlar tanlovi, reja, esse tekshiruvi, sinov testlari. Grant bilan kirgan talabalar — mentorlar bilan konsultatsiyalar «Mavsum» tarifida paydo bo‘ladi." },
      { q: "Nega foizdagi imkoniyat yo‘q?", a: "Qabul qilinganlarning o‘rtacha ballari shaxsiy ehtimollikni bermaydi. Biz dastur va grantlarga qanchalik mosligingni, nega ekanini va hali nima baholanmaganini ko‘rsatamiz." },
      { q: "Talablar va muddatlar haqidagi ma’lumot qayerdan?", a: "OTM va grantlarning rasmiy saytlaridan. Ma’lumotlar ekspert tekshiruvidan o‘tguncha «taxminiy» deb belgilangan — sana va summalarni rasmiy sayt havolasi orqali tekshir." },
      { q: "Sinov bali qanchalik aniq?", a: "Bu rasmiy ball emas, oraliq ko‘rinishidagi taxminiy baho. Imtihondan oldin rasmiy sinov testlarini ham topshirishni maslahat beramiz." },
    ],
  },
  cta: {
    titlePre: "Qayerga o‘qishga ", titleAccent: "kirmoqchisan", titlePost: "?",
    countries: [{ id: "KR", label: "Koreya" }, { id: "HU", label: "Vengriya" }, { id: "US", label: "AQSh" }, { id: "DE", label: "Germaniya" }, { id: "TR", label: "Turkiya" }, { id: "UZ", label: "O‘zbekiston" }],
    go: "Profilni baholash", goFor: "Dasturlarni tanlash: {c}", note: "Bepul. Telegram, Google yoki pochta orqali kirish — bir daqiqa, keyin 3 daqiqalik so‘rovnoma.", letterAlt: "Muhrlangan qabul xati",
  },
  footer: { tagline: "Xorijga va O‘zbekistondagi xususiy OTMlarga kirishda yordamchi.", product: "Mahsulot", partners: "Hamkorlarga", schools: "Maktablarga", unis: "OTMlarga", organizers: "Tashkilotchilarga", investors: "Investorlarga", company: "Kompaniya", team: "Jamoa", privacy: "Maxfiylik", contacts: "Kontaktlar" },
};

const en: LandingDict = {
  nav: { play: "Try it", path: "Path", features: "Features", pricing: "Pricing", faq: "FAQ", demo: "Demo", login: "Log in", start: "Start", theme: "Toggle theme", blog: "Blog", courses: "Courses", team: "Team", cabinet: "Dashboard", menu: "Menu", close: "Close", tg: "Our Telegram channel", ig: "Our Instagram", events: "Events" },
  hero: {
    pre: "Study ", rot: ["in Korea", "in Hungary", "in the US", "in Germany", "in Türkiye", "in Tashkent"], post: "", l2pre: "with a ", accent: "plan", l2post: ", not by chance.",
    sub: "Portfolio, honest assessment, matching programs and scholarships, mock tests and a roadmap — in one place. In Uzbek, Russian and English.",
    cta: "Assess my profile", how: "How it works", core: "Your profile", coreSub: "at the centre of the plan", foxLabel: "Yuni, the UniHelper fox, playing with university blocks", sticker: "no “% chances”", essay: "Essay",
    foxAlt: "The UniHelper fox in a graduation cap — enamel and gold",
    nySoon: "Happy holidays!", nyHappy: "Happy New Year!", foxWinterAlt: "The UniHelper fox with snow on its graduation cap",
  },
  marquee: ["Stipendium Hungaricum", "GKS Korea", "Türkiye Bursları", "DAAD", "US need-based aid", "Private universities in Uzbekistan", "IELTS", "SAT"],
  play: {
    eyebrow: "TRY IT RIGHT HERE", titlePre: "Move the sliders — see how your plan ", titleAccent: "changes", titlePost: ".",
    gpa: "GPA (out of 5)", ielts: "IELTS", sat: "SAT (or mock)", act: "Strong activities and projects", essay: "Essay checked in UniHelper",
    note: "A demo with simplified rules. In the product, requirements come from official websites and are reviewed by an expert.",
    strength: "Profile Strength", improve: "WHAT TO IMPROVE", levels: ["Starting", "Developing", "Strong", "Very strong"],
    tips: {
      ielts: "IELTS below 6.0 rules out most scholarships. Start with IELTS Reading and Writing mocks.",
      act: "Not many activities yet. Check events: olympiads and projects in your field.",
      essay: "Your essay isn't assessed yet — without it a high fit isn't possible.",
      sat: "Raise your SAT: hard-mode mocks and lessons on weak topics.",
      ok: "Strong profile. Focus on essays for each program and on recommendations.",
    },
    p1: "Private university in Tashkent", p1s: "min. IELTS 5.5 · no scholarship", p2: "University in Hungary · Stipendium Hungaricum", p2s: "min. IELTS 6.0 · full scholarship", p3: "Top university in Korea · GKS", p3s: "min. IELTS 6.5 · essays and interviews decide",
    pills: { no: "not eligible", real: "realistic", amb: "ambitious", high: "high fit", backup: "safe backup" },
  },
  fit: {
    eyebrow: "HONEST ASSESSMENT", titlePre: "Three assessments instead of one ", titleAccent: "number", titlePost: ".",
    text: "Average scores of admitted students can't tell whether you will get in. So we show reasons, requirements and what isn't assessed yet.",
    hover: "Hover over the cards.",
    cards: [
      { title: "Profile Strength", text: "How strong your profile is on its own — out of 100, not an admission chance." },
      { title: "Admission Fit", text: "How well you fit a specific program — requirements, portfolio, essays, competition." },
      { title: "Funding Fit", text: "Whether funding is realistic. Separate from admission." },
    ],
  },
  path: {
    eyebrow: "YOUR PATH", titlePre: "From grade 9 to your ", titleAccent: "offer letter",
    sky: "5 steps — the 5 stars of Vulpecula, the Little Fox.",
    names: { fox: "VULPECULA · LITTLE FOX", sge: "Sagitta", cyg: "Cygnus", albireo: "Albireo", stars: ["23 Vul", "15 Vul", "13 Vul", "Anser · α Vul", "1 Vul"] },
    steps: [
      { title: "Grade 9 · start", short: "Profile and roadmap", text: "Profile, Profile Strength, first goals and a roadmap." },
      { title: "Grade 10 · tests", short: "SAT and IELTS mocks", text: "SAT and IELTS mocks, lessons on weak topics, the official exam." },
      { title: "Summer · activities", short: "Events and olympiads", text: "Events, olympiads, a project. QR check-in goes straight to your portfolio." },
      { title: "Grade 11 · essays", short: "Essays and portfolio", text: "Essays with AI feedback, recommendations, a portfolio website." },
      { title: "Applications sent", short: "Checklists and deadlines", text: "Checklists for every university and reminders before deadlines." },
    ],
  },
  features: {
    eyebrow: "ALL IN ONE PLACE", titlePre: "Tools that ", titleAccent: "do", titlePost: " the work for you.",
    mocks: { title: "SAT and IELTS mocks", text: "Questions are drawn from the bank anew for every attempt. In hard mode, leaving the tab ends the attempt.", light: "Light", hard: "Hard", lightTag: "Light mode", hardTag: "Hard mode", progress: "SAT Math · module 2 · question 14 of 22", lightNote: "Hints available · review after each answer", hardNote: "Left the tab — attempt stopped, no score", cta: "Try a mock" },
    advisor: { title: "AI Advisor", text: "Answers with your profile in mind. Deadlines only with a link to the official website.", q: "Is IELTS 6.5 enough for GKS?", a: "Check your program's requirements: the minimum differs. Link to the official website below." },
    roadmap: { title: "Roadmap", text: "A month-by-month plan and reminders.", checks: ["SAT mock, hard mode", "Sign up for a hackathon", "Essay draft", "Ask for a recommendation"] },
    events: { title: "One-click events", text: "QR check-in goes to your portfolio marked “verified”.", event: "Hackathon for school students", ticket: "Ticket · you're registered" },
    lessons: { title: "Lessons", text: "Short lessons from students who won scholarships. After a mock — on your weak topics.", lesson: "Advanced Math: vertex and Vieta", of: "lesson 2 of 4" },
    portfolio: { title: "A portfolio website in a minute", text: "A page built from your profile — attach the link to your application. Contacts and grades stay hidden until you open them.", bio: "Computer Science · olympiad · volunteer" },
    local: { title: "Uzbek universities too", text: "Private universities and branches of foreign universities. Often the best backup a family can afford without a scholarship.", tags: ["Tashkent", "Samarkand", "Branches", "Safe backup"] },
  },
  more: {
    eyebrow: "MORE FEATURES", titlePre: "Prepare ", titleAccent: "every", titlePost: " day.",
    speaking: { title: "IELTS Speaking out loud", text: "Answer Part 1–3 questions by voice. AI listens to the recording and gives an estimated score by IELTS criteria with pronunciation feedback. Audio is never stored." },
    diary: { title: "eMaktab and EMIS diary", text: "Connect your school diary — grades, timetable and homework in one place. UniHelper shows how a rising or falling subject changes your program matches. Your password is never stored." },
    flash: { title: "Flashcards and mistake review", text: "Ready-made decks: IELTS vocabulary, SAT words, formulas. Mistakes from mocks and lessons turn into cards — you review them until they stick." },
    community: { title: "Community: “looking for a team”", text: "Find a team for a hackathon or a project. Messaging stays on the site: contacts are hidden and every message has “Report”." },
    parents: { title: "Parent dashboard", text: "Parents see only the results: profile strength, mocks, plan and universities — no chats or essays. Only if you share your code, and you can disconnect them any time." },
    coins: { title: "UniCoins for progress", text: "Coins for new mock records, roadmap steps and daily tasks. Spend them in the shop to unlock Pro features one at a time." },
    review: { title: "Full application review", text: "Essays, activities and your university list through an admissions officer’s eyes — what to strengthen before you apply." },
  },
  coins: {
    chip1: "UniCoins", title1Pre: "Coins for ", title1Accent: "progress", stat1: "Pro for a day", stat1s: "or a week, paid in coins", stat2: "Levels", stat2s: "and achievements",
    chip2: "Shop", title2Pre: "Coins unlock ", title2Accent: "Pro", text2: "Spend UniCoins on Pro for a day or a week — or unlock one feature once: a hard-mode mock, an IELTS Writing check, an extra essay check, more AI Advisor messages.",
    coinAlt: "UniCoin with the fox", keyAlt: "Golden key with the fox",
  },
  events: {
    eyebrow: "EVENTS", titlePre: "One questionnaire — ", titleAccent: "every", titlePost: " event.",
    text: "Olympiads, hackathons, MUN, summer schools and volunteering — in one feed matched to your fields. Plus online contests from Codeforces, CodeChef and Devpost, picked for your profile.",
    points: ["One-tap sign-up", "QR ticket on the site and in the bot", "Announcements for your fields on Telegram", "Participation in your portfolio, marked “confirmed”"],
    more: "All about events", org: "For organizers",
    ticketAlt: "Enamel event ticket with a QR code",
  },
  pricing: {
    eyebrow: "PRICING", titlePre: "Cheaper than one hour with a ", titleAccent: "consultant", popular: "popular", orCoins: "or Pro for a day or a week with UniCoins",
    plans: [
      { name: "Free", amt: "0 UZS", items: ["Profile Strength and program matching", "3 programs in your list", "1 SAT mock and 1 IELTS Reading per month", "3 AI essay checks per month", "Speaking, diary and flashcards"], cta: "Assess my profile" },
      { name: "Pro", amt: "30,000 UZS", per: "per month", items: ["Reasons behind every label and what to improve", "Unlimited mocks and hard mode", "IELTS Writing with AI scoring", "30 essay checks per month", "All courses"], cta: "Get Pro", promo: "First 3 days free right after you sign up" },
      { name: "Schools", amt: "from 30,000 UZS", per: "per student per month", items: ["Counselor dashboard", "Class mocks in hard mode", "Admission reports"], cta: "Contact us" },
    ],
  },
  faq: {
    eyebrow: "QUESTIONS", title: "FAQ", write: "Message us on Telegram",
    items: [
      { q: "Does this replace a consultant?", a: "For most steps, yes: program matching, the plan, essay checks, mock tests. Consultations with mentors — students who won scholarships — are coming in the Season plan." },
      { q: "Why no percentage chance?", a: "Average scores of admitted students don't give a personal probability. We show how well you fit programs and scholarships, why, and what isn't assessed yet." },
      { q: "Where do requirements and deadlines come from?", a: "From official university and scholarship websites. Until an expert reviews them, they are marked “estimated” — check dates and amounts via the official link." },
      { q: "How accurate is the mock score?", a: "It's an estimated range, not an official score. Before the exam we also recommend official practice tests." },
    ],
  },
  cta: {
    titlePre: "Where do you ", titleAccent: "want", titlePost: " to study?",
    countries: [{ id: "KR", label: "Korea" }, { id: "HU", label: "Hungary" }, { id: "US", label: "USA" }, { id: "DE", label: "Germany" }, { id: "TR", label: "Türkiye" }, { id: "UZ", label: "Uzbekistan" }],
    go: "Assess my profile", goFor: "Match programs: {c}", note: "Free. Sign in with Telegram, Google or email in a minute, then a 3-minute questionnaire.", letterAlt: "Acceptance letter with a wax seal",
  },
  footer: { tagline: "Your guide to studying abroad and at private universities in Uzbekistan.", product: "Product", partners: "Partners", schools: "Schools", unis: "Universities", organizers: "Organizers", investors: "Investors", company: "Company", team: "Team", privacy: "Privacy", contacts: "Contacts" },
};

export const LANDING: Record<Lang, LandingDict> = { ru, uz, en };
