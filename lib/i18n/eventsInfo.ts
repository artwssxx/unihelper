// Тексты страницы «Ивенты в UniHelper» (/events-info) на трёх языках — свои словари, как у лендинга. Узбекский — латиница.
// Всё здесь — только о том, что уже работает (lib/content/events.ts, lib/eventForms.ts, lib/telegram/events.ts,
// lib/telegram/staff.ts, lib/onlineEvents.ts, lib/server/tgStaff.ts): без цифр, партнёров и цен, которых нет в коде.

import type { Lang } from "./landing";

type Item = { title: string; text: string };
type Title = { titlePre: string; titleAccent: string; titlePost: string };
type Qa = { q: string; a: string };

export interface EventsInfoDict {
  hero: Title & { eyebrow: string; sub: string; cta: string; ctaMember: string; bot: string; facts: [string, string, string]; ticketAlt: string; medalAlt: string; calendarAlt: string };
  sw: { label: string; students: string; organizers: string };
  types: Title & { eyebrow: string; text: string; items: [Item, Item, Item, Item, Item, Item, Item, Item]; medalAlt: string };
  signup: Title & {
    eyebrow: string; text: string; points: [string, string, string, string];
    mock: { title: string; event: string; ready: string; share: string; fields: [string, string, string, string]; consent: string; btn: string };
  };
  ticket: Title & { eyebrow: string; text: string; steps: [string, string, string, string]; mock: { head: string; event: string; meta: string; hint: string; done: string } };
  match: Title & {
    eyebrow: string; text: string; feed: Item; online: Item; plan: string;
    mock: { forYou: string; month: string; hackathon: string; hackTitle: string; hackMeta: string; contest: string; contestTitle: string; reasons: [string, string, string]; add: string };
  };
  bot: Title & {
    eyebrow: string; text: string; points: [string, string, string, string]; open: string;
    chat: { name: string; head: string; title: string; meta: string; btns: [string, string, string] };
    calendarAlt: string;
  };
  apps: Title & { eyebrow: string; text: string; points: [string, string, string, string, string]; statuses: [string, string, string, string]; side: [string, string]; replyLabel: string; reply: string; doc: string };
  portfolio: Title & { eyebrow: string; text: string; note: string; line: string; lineTag: string; alt: string };
  how: Title & { eyebrow: string; steps: [Item, Item, Item, Item] };
  org: Title & {
    eyebrow: string; text: string; cta: string; bot: string; megaphoneAlt: string; badgeAlt: string;
    cards: { publish: Item & { steps: string[]; team: string }; form: Item & { fields: string[] }; docs: Item; pay: Item; decide: Item & { btns: string[] }; checkin: Item; announce: Item & { links: [string, string] }; portfolio: Item };
    steps: [Item, Item, Item, Item];
    formTitle: string; formText: string; formHint: string;
  };
  faq: { eyebrow: string; title: string; students: string; organizers: string; write: string; s: Qa[]; o: Qa[] };
  final: Title & { note: string; cta: string; ctaMember: string; org: string };
}

const ru: EventsInfoDict = {
  hero: {
    eyebrow: "ИВЕНТЫ В UNIHELPER",
    titlePre: "Одна анкета — ", titleAccent: "все", titlePost: " ивенты.",
    sub: "Олимпиады, хакатоны, MUN, летние школы, вебинары и волонтёрство — в одной ленте под твои направления. Записывайся в одно касание, показывай QR на входе, а подтверждённое участие само попадёт в портфолио.",
    cta: "Найти свои ивенты", ctaMember: "Открыть ивенты", bot: "Ивенты в Telegram",
    facts: ["Запись в одно касание", "Билет с QR", "Участие — в портфолио"],
    ticketAlt: "Эмалевый билет на ивент с QR-кодом и золотыми краями", medalAlt: "Золотая медаль на сине-оранжевой ленте", calendarAlt: "Эмалевый календарь с золотыми кольцами и галочкой",
  },
  sw: { label: "Для кого", students: "Ученикам", organizers: "Организаторам" },
  types: {
    eyebrow: "ВСЁ В ОДНОЙ ЛЕНТЕ", titlePre: "Ивенты, которые ", titleAccent: "усиливают", titlePost: " профиль.",
    text: "Лента по датам — «Скоро», «Позже» и «Дата уточняется». Фильтры по формату, типу и направлению, а в онлайн-ивентах можно участвовать из любого города.",
    items: [
      { title: "Олимпиады", text: "Предметные и городские — с датой, местом и регистрацией." },
      { title: "Хакатоны", text: "Команда, прототип и защита — сильная строка в портфолио." },
      { title: "MUN и конференции", text: "Дебаты и выступления: организатор указывает свой тип ивента." },
      { title: "Летние школы", text: "Интенсивы от вузов и школ — офлайн и онлайн." },
      { title: "Вебинары", text: "Эссе, гранты и экзамены — разбор с менторами и организаторами." },
      { title: "Волонтёрство", text: "Помощь людям и проектам — тоже активность для заявки." },
      { title: "Кейсы и клубы", text: "Кейс-чемпионаты и клубы по интересам." },
      { title: "Онлайн-контесты", text: "Codeforces, CodeChef и хакатоны Devpost — по твоему профилю." },
    ],
    medalAlt: "Золотая медаль на ленте",
  },
  signup: {
    eyebrow: "ЗАПИСЬ В ОДНО КАСАНИЕ", titlePre: "Анкета уже ", titleAccent: "заполнена", titlePost: ".",
    text: "Регистрация и анкета — один раз на все ивенты. Дальше на любой ивент UniHelper записываешься одной кнопкой: профиль уже есть, а что передать организатору — решаешь сам.",
    points: [
      "Организатор видит только то, что ты отметил(а), и только с твоего согласия.",
      "Мест нет — встаёшь в лист ожидания.",
      "Передумал(а) — отменяешь запись в любой момент.",
      "Регистрация у организатора на его сайте — ссылка прямо в карточке ивента.",
    ],
    mock: { title: "Запись", event: "Хакатон для школьников", ready: "Анкета заполнена", share: "Что передать организатору", fields: ["Имя", "Телефон", "Класс", "Город"], consent: "Согласен(на) передать выбранные данные организатору", btn: "Записаться" },
  },
  ticket: {
    eyebrow: "БИЛЕТ С QR", titlePre: "Билет всегда ", titleAccent: "с собой", titlePost: ".",
    text: "После записи билет с QR появляется в разделе «Ивенты» и в Telegram-боте. На входе организатор сканирует его камерой телефона — и присутствие отмечено.",
    steps: [
      "Записался(ась) — билет на сайте и в боте",
      "Бот напомнит о записанных ивентах в недельной сводке",
      "На входе организатор сканирует QR камерой телефона",
      "В карточке ивента — «участие подтверждено»",
    ],
    mock: { head: "Твой билет", event: "Хакатон для школьников", meta: "Ташкент · офлайн", hint: "Покажи QR организатору на входе", done: "участие подтверждено" },
  },
  match: {
    eyebrow: "ПОДБОР ПОД ТЕБЯ", titlePre: "Ивенты под твои ", titleAccent: "направления", titlePost: ".",
    text: "В анкете ты выбираешь направления — IT, инженерию, бизнес, медицину и другие. Лента поднимает выше ивенты по твоему направлению, в твоём городе и онлайн, а ближайшие — первыми.",
    feed: { title: "Лента UniHelper", text: "Ивенты организаторов, подключённых к UniHelper, — с пометкой «по твоему направлению»." },
    online: { title: "Онлайн со всего мира", text: "Хакатоны Devpost и соревнования Codeforces и CodeChef с датами от организаторов. Подбор учитывает направления, класс и активности в профиле — и объясняет, почему ивент тебе подходит." },
    plan: "Понравился ивент — одна кнопка, и он становится шагом твоей дорожной карты.",
    mock: { forYou: "по твоему направлению", month: "ДЕК", hackathon: "Хакатон", hackTitle: "Хакатон для школьников", hackMeta: "Ташкент · офлайн", contest: "Соревнование", contestTitle: "Раунд для начинающих", reasons: ["по направлению «IT»", "для начинающих", "даст результат для портфолио"], add: "В мой план" },
  },
  bot: {
    eyebrow: "TELEGRAM-БОТ", titlePre: "Новые ивенты — ", titleAccent: "сразу", titlePost: " в Telegram.",
    text: "Подпишись в боте на свои направления — он пришлёт ивент, как только его опубликуют. Ивенты «для всех» приходят при любой подписке.",
    points: [
      "/events — лента по пять ивентов: только твои направления или все",
      "Запись прямо в боте — с билетом-QR",
      "Описание на языке твоего Telegram, если организатор его добавил",
      "/subscribe — выбрать направления или отключить рассылку",
    ],
    open: "Открыть бота",
    chat: { name: "UniHelper", head: "Новый ивент по твоей подписке", title: "Хакатон для школьников", meta: "Хакатон · 12 декабря, 10:00 · Ташкент", btns: ["Записаться", "Подробнее на сайте", "Настроить подписку"] },
    calendarAlt: "Эмалевый календарь с галочкой",
  },
  apps: {
    eyebrow: "ИВЕНТЫ ПО ЗАЯВКЕ", titlePre: "Отбор — тоже ", titleAccent: "здесь", titlePost: ".",
    text: "Если на ивент есть отбор, ты заполняешь форму организатора прямо на сайте: ответы, файлы и согласия. Имя, телефон, класс и школа подставляются из профиля — их можно поправить.",
    points: [
      "Положение или оферта открываются прямо у вопроса",
      "Платное участие — сумма видна заранее, оплата переводом на карту со скриншотом чека",
      "Статус и ответ организатора — в карточке ивента, в уведомлениях и в боте",
      "Пока решения нет — заявку можно изменить или отозвать",
      "Заявку приняли — билет с QR появляется сам",
    ],
    statuses: ["Отправлена", "На рассмотрении", "Нужно уточнить", "Принята"], side: ["Лист ожидания", "Отклонена"],
    replyLabel: "Ответ организатора", reply: "Добавь, пожалуйста, ссылку на свой проект.", doc: "Положение ивента",
  },
  portfolio: {
    eyebrow: "ПОРТФОЛИО", titlePre: "Участие — в портфолио ", titleAccent: "само", titlePost: ".",
    text: "Когда организатор отмечает тебя по QR, ивент появляется в твоём сайте-портфолио с пометкой «участие подтверждено организатором».",
    note: "Не по записи, а только по факту присутствия — поэтому такой строке можно верить.",
    line: "Хакатон для школьников", lineTag: "участие подтверждено организатором",
    alt: "Тёмно-синяя папка портфолио с золотой звездой",
  },
  how: {
    eyebrow: "КАК ЭТО РАБОТАЕТ", titlePre: "Четыре шага до ", titleAccent: "новой строки", titlePost: " в портфолио.",
    steps: [
      { title: "Регистрация", text: "Вход через Telegram, Google или почту — и анкета на 3 минуты." },
      { title: "Подбор", text: "Лента и бот показывают ивенты по твоим направлениям." },
      { title: "Запись", text: "Одно касание или заявка — билет с QR на сайте и в боте." },
      { title: "Подтверждение", text: "QR на входе — и участие в портфолио." },
    ],
  },
  org: {
    eyebrow: "ОРГАНИЗАТОРАМ", titlePre: "Ваш ивент найдёт ", titleAccent: "своих", titlePost: " участников.",
    text: "Школы, клубы, вузы и НКО публикуют ивенты в UniHelper. Ученики видят их в ленте по своим направлениям и получают анонс в Telegram, а вы принимаете записи и заявки и отмечаете присутствие по QR — прямо из бота.",
    cta: "Разместить ивент", bot: "Написать в Telegram",
    megaphoneAlt: "Эмалевый мегафон", badgeAlt: "Бейдж участника на ленте с QR-кодом",
    cards: {
      publish: {
        title: "Публикация через бота",
        text: "Мастер в Telegram ведёт по шагам, на каждом есть «Назад», в конце — предпросмотр. Свои ивенты можно править: записавшиеся сохраняются.",
        steps: ["Обложка", "Название", "Тип — или свой", "Дата и время", "Формат и место", "Описание на трёх языках", "Направления", "Способ записи и места"],
        team: "Нет времени? Команда UniHelper разместит ивент вместе с вами.",
      },
      form: {
        title: "Анкета-заявка с ветвлениями",
        text: "Форма как в Google Формах: вопрос появляется только при нужном ответе выше. Имя, телефон, класс и школа подставляются из профиля ученика. Форму настраивает команда UniHelper вместе с вами.",
        fields: ["Строка", "Длинный ответ", "Число", "Почта", "Телефон", "Telegram", "Ссылка", "Дата", "Выбор", "Несколько вариантов", "Сетка", "Приоритет", "Галочка", "Файл", "Пояснение"],
      },
      docs: { title: "Документы и согласия", text: "Положение, оферта или регламент — PDF или картинка с кнопкой «Открыть» у вопроса или согласия. Обязательные согласия ученик отмечает до отправки." },
      pay: { title: "Оплата с чеком", text: "Укажите сумму и карту — ученик переводит оплату и прикладывает скриншот чека. Файлы заявок лежат в закрытом хранилище." },
      decide: { title: "Решения в Telegram", text: "Каждая заявка приходит вам в бот карточкой с кнопками. Ученик сразу получает уведомление, а при «Принята» — билет с QR.", btns: ["Принята", "Нужно уточнить", "Лист ожидания", "Отклонена", "Ответить ученику"] },
      checkin: { title: "Отметка по QR", text: "На входе сканируйте билет камерой телефона: бот отметит присутствие, а на ивентах по заявке покажет имя участника из заявки, чтобы сверить. Отмечать можно только на своих ивентах." },
      announce: { title: "Анонсы и ссылки на запись", text: "После публикации ивент один раз уходит подписчикам бота с подходящими направлениями и в группы, где бот ведёт ленту ивентов. Новичок по ссылке проходит вход и анкету — и сразу попадает в запись.", links: ["unihelper.net/e/…", "t.me/…?start=ev_…"] },
      portfolio: { title: "Участие в портфолио", text: "Отмеченное вами участие появляется в портфолио ученика с пометкой «участие подтверждено организатором» — ещё одна причина прийти и показать QR." },
    },
    steps: [
      { title: "Заявка", text: "Оставьте контакты в форме ниже — команда свяжется с вами." },
      { title: "Доступ", text: "Выдадим права в боте или разместим ивент вместе с вами." },
      { title: "Публикация", text: "Ивент в ленте, анонс подписчикам и в группы, ссылки на запись." },
      { title: "День ивента", text: "Заявки и решения в боте, отметка по QR, участие — в портфолио." },
    ],
    formTitle: "Разместить ивент",
    formText: "Расскажите об организации и ивенте — ответим по указанному контакту.",
    formHint: "В поле «Кто вы» выберите «Организатор ивентов».",
  },
  faq: {
    eyebrow: "ВОПРОСЫ", title: "Частые вопросы", students: "Ученикам", organizers: "Организаторам", write: "Написать в Telegram",
    s: [
      { q: "Запись на ивенты платная?", a: "Записаться через UniHelper можно бесплатно. Если участие в ивенте платное, сумму указывает организатор — ты увидишь её в карточке ивента до подачи заявки." },
      { q: "Нужно ли заполнять анкету для каждого ивента?", a: "Нет. Анкета одна на все ивенты: при записи ты только выбираешь, что передать организатору. В формах заявок данные из профиля подставляются сами." },
      { q: "Как участие попадает в портфолио?", a: "Только после отметки по QR на входе. Сама запись в портфолио не идёт — поэтому пометка «участие подтверждено организатором» честная." },
      { q: "Откуда онлайн-ивенты?", a: "Из открытых источников с датами от организаторов — Devpost, Codeforces и CodeChef. ИИ ивенты и даты не придумывает." },
      { q: "Можно ли отменить запись?", a: "Да, в любой момент — на сайте или в боте. Заявку можно изменить или отозвать, пока организатор не принял решение." },
    ],
    o: [
      { q: "Как начать публиковать ивенты?", a: "Оставьте заявку в форме на этой странице. Команда UniHelper свяжется, выдаст доступ к мастеру в боте или разместит ивент вместе с вами." },
      { q: "Что я узнаю об участнике?", a: "Только то, что ученик согласился передать: при простой записи — выбранные им поля, при заявке — ответы на вашу форму, файлы и согласия." },
      { q: "Можно ли вести регистрацию на своём сайте?", a: "Да. Укажите ссылку — в карточке ивента появится кнопка «Регистрация у организатора». Но QR-билет и отметка в портфолио работают только при записи через UniHelper." },
    ],
  },
  final: {
    titlePre: "Начни с ", titleAccent: "анкеты", titlePost: " — ивенты подберутся сами.",
    note: "Бесплатно. Вход через Telegram, Google или почту — минута, потом анкета на 3 минуты.",
    cta: "Найти свои ивенты", ctaMember: "Открыть ивенты", org: "Я организатор",
  },
};

const uz: EventsInfoDict = {
  hero: {
    eyebrow: "UNIHELPER’DAGI TADBIRLAR",
    titlePre: "Bitta so‘rovnoma — ", titleAccent: "barcha", titlePost: " tadbirlar.",
    sub: "Olimpiadalar, xakatonlar, MUN, yozgi maktablar, vebinarlar va volontyorlik — yo‘nalishlaringga mos bitta lentada. Bir bosishda yozil, kirishda QR’ni ko‘rsat — tasdiqlangan ishtirok o‘zi portfolioga tushadi.",
    cta: "O‘z tadbirlarimni topish", ctaMember: "Tadbirlarni ochish", bot: "Telegram’da tadbirlar",
    facts: ["Bir bosishda yozilish", "QR chipta", "Ishtirok — portfolioda"],
    ticketAlt: "QR kodli va oltin hoshiyali emal tadbir chiptasi", medalAlt: "Ko‘k-to‘q sariq lentadagi oltin medal", calendarAlt: "Oltin halqali va belgili emal kalendar",
  },
  sw: { label: "Kim uchun", students: "O‘quvchilarga", organizers: "Tashkilotchilarga" },
  types: {
    eyebrow: "HAMMASI BITTA LENTADA", titlePre: "Profilingni ", titleAccent: "kuchaytiradigan", titlePost: " tadbirlar.",
    text: "Sanalar bo‘yicha lenta — «Tez orada», «Keyinroq» va «Sana aniqlanmoqda». Format, tur va yo‘nalish bo‘yicha filtrlar, onlayn tadbirlarda esa istalgan shahardan qatnashish mumkin.",
    items: [
      { title: "Olimpiadalar", text: "Fan va shahar olimpiadalari — sana, joy va ro‘yxatdan o‘tish bilan." },
      { title: "Xakatonlar", text: "Jamoa, prototip va himoya — portfolio uchun kuchli qator." },
      { title: "MUN va konferensiyalar", text: "Debat va chiqishlar: tashkilotchi tadbir turini o‘zi yozadi." },
      { title: "Yozgi maktablar", text: "OTM va maktablardan intensivlar — oflayn va onlayn." },
      { title: "Vebinarlar", text: "Esse, grantlar va imtihonlar — mentorlar va tashkilotchilar bilan tahlil." },
      { title: "Volontyorlik", text: "Odamlar va loyihalarga yordam — bu ham ariza uchun faoliyat." },
      { title: "Keyslar va klublar", text: "Keys-chempionatlar va qiziqishlar bo‘yicha klublar." },
      { title: "Onlayn musobaqalar", text: "Codeforces, CodeChef va Devpost xakatonlari — profilingga ko‘ra." },
    ],
    medalAlt: "Lentadagi oltin medal",
  },
  signup: {
    eyebrow: "BIR BOSISHDA YOZILISH", titlePre: "So‘rovnoma allaqachon ", titleAccent: "to‘ldirilgan", titlePost: ".",
    text: "Ro‘yxatdan o‘tish va so‘rovnoma — barcha tadbirlar uchun bir marta. Keyin UniHelper’dagi istalgan tadbirga bitta tugma bilan yozilasan: profil tayyor, tashkilotchiga nimani berishni esa o‘zing hal qilasan.",
    points: [
      "Tashkilotchi faqat sen belgilagan ma’lumotni va faqat roziliging bilan ko‘radi.",
      "Joy qolmagan bo‘lsa — kutish ro‘yxatiga turasan.",
      "Fikring o‘zgarsa — yozilishni istalgan vaqtda bekor qilasan.",
      "Tashkilotchi saytida ro‘yxatdan o‘tish — havola tadbir kartasining o‘zida.",
    ],
    mock: { title: "Yozilish", event: "Maktab o‘quvchilari uchun xakaton", ready: "So‘rovnoma to‘ldirilgan", share: "Tashkilotchiga nimani berish", fields: ["Ism", "Telefon", "Sinf", "Shahar"], consent: "Tanlangan ma’lumotlarni tashkilotchiga berishga roziman", btn: "Yozilish" },
  },
  ticket: {
    eyebrow: "QR CHIPTA", titlePre: "Chipta doim ", titleAccent: "yoningda", titlePost: ".",
    text: "Yozilgandan keyin QR chipta «Tadbirlar» bo‘limida va Telegram botda paydo bo‘ladi. Kirishda tashkilotchi uni telefon kamerasi bilan skanerlaydi — ishtirok belgilandi.",
    steps: [
      "Yozilding — chipta saytda va botda",
      "Bot yozilgan tadbirlaringni haftalik xulosada eslatadi",
      "Kirishda tashkilotchi QR’ni telefon kamerasi bilan skanerlaydi",
      "Tadbir kartasida — «ishtirok tasdiqlandi»",
    ],
    mock: { head: "Sening chipting", event: "Maktab o‘quvchilari uchun xakaton", meta: "Toshkent · oflayn", hint: "Kirishda QR’ni tashkilotchiga ko‘rsat", done: "ishtirok tasdiqlandi" },
  },
  match: {
    eyebrow: "SENGA MOS TANLOV", titlePre: "", titleAccent: "Yo‘nalishlaringga", titlePost: " mos tadbirlar.",
    text: "So‘rovnomada yo‘nalishlaringni tanlaysan — IT, muhandislik, biznes, tibbiyot va boshqalar. Lenta sening yo‘nalishing, shahring va onlayn tadbirlarni yuqoriroq ko‘rsatadi, eng yaqinlari — birinchi.",
    feed: { title: "UniHelper lentasi", text: "UniHelper’ga ulangan tashkilotchilarning tadbirlari — «sening yo‘nalishing bo‘yicha» belgisi bilan." },
    online: { title: "Butun dunyodan onlayn", text: "Devpost xakatonlari hamda Codeforces va CodeChef musobaqalari — sanalari tashkilotchilardan. Tanlov profilingdagi yo‘nalishlar, sinf va faoliyatlarni hisobga oladi va nega mosligini tushuntiradi." },
    plan: "Tadbir yoqdimi — bitta tugma, va u yo‘l xaritangda qadamga aylanadi.",
    mock: { forYou: "sening yo‘nalishing bo‘yicha", month: "DEK", hackathon: "Xakaton", hackTitle: "Maktab o‘quvchilari uchun xakaton", hackMeta: "Toshkent · oflayn", contest: "Musobaqa", contestTitle: "Boshlovchilar uchun raund", reasons: ["«IT» yo‘nalishi bo‘yicha", "boshlovchilar uchun", "portfolio uchun natija beradi"], add: "Rejamga" },
  },
  bot: {
    eyebrow: "TELEGRAM BOT", titlePre: "Yangi tadbirlar — ", titleAccent: "darhol", titlePost: " Telegram’da.",
    text: "Botda yo‘nalishlaringga obuna bo‘l — tadbir e’lon qilinishi bilan u senga yuboradi. «Hamma uchun» tadbirlar har qanday obunada keladi.",
    points: [
      "/events — beshtadan tadbir: faqat sening yo‘nalishlaring yoki hammasi",
      "To‘g‘ridan-to‘g‘ri botda yozilish — QR chipta bilan",
      "Tashkilotchi qo‘shgan bo‘lsa, tavsif Telegram tilingda",
      "/subscribe — yo‘nalishlarni tanlash yoki xabarlarni o‘chirish",
    ],
    open: "Botni ochish",
    chat: { name: "UniHelper", head: "Obunang bo‘yicha yangi tadbir", title: "Maktab o‘quvchilari uchun xakaton", meta: "Xakaton · 12-dekabr, 10:00 · Toshkent", btns: ["Yozilish", "Saytda batafsil", "Obunani sozlash"] },
    calendarAlt: "Belgili emal kalendar",
  },
  apps: {
    eyebrow: "ARIZA ORQALI TADBIRLAR", titlePre: "Saralash ham — ", titleAccent: "shu yerda", titlePost: ".",
    text: "Tadbirga saralash bo‘lsa, tashkilotchi formasini to‘g‘ridan-to‘g‘ri saytda to‘ldirasan: javoblar, fayllar va roziliklar. Ism, telefon, sinf va maktab profildan o‘zi qo‘yiladi — ularni tuzatish mumkin.",
    points: [
      "Nizom yoki oferta savolning yonida ochiladi",
      "Pullik ishtirok — summa oldindan ko‘rinadi, to‘lov kartaga o‘tkazma va chek skrinshoti bilan",
      "Holat va tashkilotchi javobi — tadbir kartasida, bildirishnomalarda va botda",
      "Qaror chiqmaguncha arizani o‘zgartirish yoki qaytarib olish mumkin",
      "Ariza qabul qilindi — QR chipta o‘zi paydo bo‘ladi",
    ],
    statuses: ["Yuborildi", "Ko‘rib chiqilmoqda", "Aniqlik kiritish kerak", "Qabul qilindi"], side: ["Kutish ro‘yxati", "Rad etildi"],
    replyLabel: "Tashkilotchi javobi", reply: "Iltimos, loyihangga havolani qo‘sh.", doc: "Tadbir nizomi",
  },
  portfolio: {
    eyebrow: "PORTFOLIO", titlePre: "Ishtirok portfolioga ", titleAccent: "o‘zi", titlePost: " tushadi.",
    text: "Tashkilotchi seni QR orqali belgilaganda, tadbir portfolio saytingda «ishtirok tashkilotchi tomonidan tasdiqlangan» belgisi bilan paydo bo‘ladi.",
    note: "Yozilish bo‘yicha emas, faqat haqiqiy qatnashish bo‘yicha — shuning uchun bu qatorga ishonsa bo‘ladi.",
    line: "Maktab o‘quvchilari uchun xakaton", lineTag: "ishtirok tashkilotchi tomonidan tasdiqlangan",
    alt: "Oltin yulduzli to‘q ko‘k portfolio papkasi",
  },
  how: {
    eyebrow: "QANDAY ISHLAYDI", titlePre: "Portfoliodagi ", titleAccent: "yangi qatorgacha", titlePost: " to‘rt qadam.",
    steps: [
      { title: "Ro‘yxatdan o‘tish", text: "Telegram, Google yoki pochta orqali kirish — va 3 daqiqalik so‘rovnoma." },
      { title: "Tanlov", text: "Lenta va bot yo‘nalishlaringga mos tadbirlarni ko‘rsatadi." },
      { title: "Yozilish", text: "Bir bosish yoki ariza — QR chipta saytda va botda." },
      { title: "Tasdiq", text: "Kirishda QR — va ishtirok portfolioda." },
    ],
  },
  org: {
    eyebrow: "TASHKILOTCHILARGA", titlePre: "Tadbiringiz ", titleAccent: "o‘z", titlePost: " ishtirokchilarini topadi.",
    text: "Maktablar, klublar, OTMlar va NNTlar UniHelper’da tadbir e’lon qiladi. O‘quvchilar ularni o‘z yo‘nalishlari bo‘yicha lentada ko‘radi va Telegram’da e’lon oladi, siz esa yozilish va arizalarni qabul qilasiz, ishtirokni QR orqali belgilaysiz — to‘g‘ridan-to‘g‘ri botdan.",
    cta: "Tadbir joylashtirish", bot: "Telegram’da yozish",
    megaphoneAlt: "Emal megafon", badgeAlt: "QR kodli lentadagi ishtirokchi beyji",
    cards: {
      publish: {
        title: "Bot orqali e’lon qilish",
        text: "Telegram’dagi usta qadamma-qadam boshlaydi, har bir qadamda «Orqaga» bor, oxirida — oldindan ko‘rish. O‘z tadbirlaringizni tahrirlash mumkin: yozilganlar saqlanib qoladi.",
        steps: ["Muqova", "Nomi", "Turi — yoki o‘zingizniki", "Sana va vaqt", "Format va joy", "Uch tilda tavsif", "Yo‘nalishlar", "Yozilish usuli va joylar"],
        team: "Vaqt yo‘qmi? UniHelper jamoasi tadbirni siz bilan birga joylashtiradi.",
      },
      form: {
        title: "Tarmoqlanuvchi ariza-so‘rovnoma",
        text: "Google Formadagidek forma: savol faqat yuqoridagi kerakli javobda paydo bo‘ladi. Ism, telefon, sinf va maktab o‘quvchi profilidan o‘zi qo‘yiladi. Formani UniHelper jamoasi siz bilan birga sozlaydi.",
        fields: ["Qator", "Uzun javob", "Son", "Pochta", "Telefon", "Telegram", "Havola", "Sana", "Tanlov", "Bir nechta variant", "Jadval", "Ustuvorlik", "Belgi", "Fayl", "Izoh"],
      },
      docs: { title: "Hujjatlar va roziliklar", text: "Nizom, oferta yoki reglament — savol yoki rozilik yonida «Ochish» tugmasi bilan PDF yoki rasm. Majburiy roziliklarni o‘quvchi yuborishdan oldin belgilaydi." },
      pay: { title: "Chek bilan to‘lov", text: "Summa va kartani ko‘rsating — o‘quvchi to‘lovni o‘tkazadi va chek skrinshotini biriktiradi. Ariza fayllari yopiq omborda saqlanadi." },
      decide: { title: "Qarorlar Telegram’da", text: "Har bir ariza sizga botga tugmali karta bo‘lib keladi. O‘quvchi darhol bildirishnoma oladi, «Qabul qilindi»da esa — QR chipta.", btns: ["Qabul qilindi", "Aniqlik kiritish kerak", "Kutish ro‘yxati", "Rad etildi", "O‘quvchiga javob"] },
      checkin: { title: "QR orqali belgilash", text: "Kirishda chiptani telefon kamerasi bilan skanerlang: bot ishtirokni belgilaydi, ariza orqali tadbirlarda esa tekshirish uchun arizadagi ismni ko‘rsatadi. Faqat o‘z tadbirlaringizda belgilash mumkin." },
      announce: { title: "E’lonlar va yozilish havolalari", text: "E’lon qilingandan so‘ng tadbir mos yo‘nalishdagi bot obunachilariga va bot tadbirlar lentasini yuritadigan guruhlarga bir marta yuboriladi. Havola orqali kelgan yangi foydalanuvchi kirish va so‘rovnomadan o‘tib, darhol yozilishga tushadi.", links: ["unihelper.net/e/…", "t.me/…?start=ev_…"] },
      portfolio: { title: "Ishtirok portfolioda", text: "Siz belgilagan ishtirok o‘quvchi portfoliosida «ishtirok tashkilotchi tomonidan tasdiqlangan» belgisi bilan paydo bo‘ladi — kelib QR ko‘rsatish uchun yana bir sabab." },
    },
    steps: [
      { title: "Ariza", text: "Quyidagi formada kontaktlaringizni qoldiring — jamoa siz bilan bog‘lanadi." },
      { title: "Kirish", text: "Botda huquq beramiz yoki tadbirni siz bilan birga joylashtiramiz." },
      { title: "E’lon", text: "Tadbir lentada, obunachilarga va guruhlarga e’lon, yozilish havolalari." },
      { title: "Tadbir kuni", text: "Arizalar va qarorlar botda, QR orqali belgilash, ishtirok — portfolioda." },
    ],
    formTitle: "Tadbir joylashtirish",
    formText: "Tashkilot va tadbir haqida yozing — ko‘rsatilgan kontakt orqali javob beramiz.",
    formHint: "«Siz kimsiz» maydonida «Tadbirlar tashkilotchisi»ni tanlang.",
  },
  faq: {
    eyebrow: "SAVOLLAR", title: "Ko‘p beriladigan savollar", students: "O‘quvchilarga", organizers: "Tashkilotchilarga", write: "Telegram’da yozish",
    s: [
      { q: "Tadbirlarga yozilish pullikmi?", a: "UniHelper orqali yozilish bepul. Tadbirda ishtirok pullik bo‘lsa, summani tashkilotchi ko‘rsatadi — uni ariza berishdan oldin tadbir kartasida ko‘rasan." },
      { q: "Har bir tadbir uchun so‘rovnoma to‘ldirish kerakmi?", a: "Yo‘q. So‘rovnoma barcha tadbirlar uchun bitta: yozilishda faqat tashkilotchiga nimani berishni tanlaysan. Ariza formalarida profil ma’lumotlari o‘zi qo‘yiladi." },
      { q: "Ishtirok portfolioga qanday tushadi?", a: "Faqat kirishda QR orqali belgilangandan keyin. Yozilishning o‘zi portfolioga tushmaydi — shuning uchun «ishtirok tashkilotchi tomonidan tasdiqlangan» belgisi halol." },
      { q: "Onlayn tadbirlar qayerdan?", a: "Sanalari tashkilotchilardan olingan ochiq manbalardan — Devpost, Codeforces va CodeChef. SI tadbir va sanalarni o‘ylab topmaydi." },
      { q: "Yozilishni bekor qilsa bo‘ladimi?", a: "Ha, istalgan vaqtda — saytda yoki botda. Tashkilotchi qaror qabul qilmaguncha arizani o‘zgartirish yoki qaytarib olish mumkin." },
    ],
    o: [
      { q: "Tadbir e’lon qilishni qanday boshlash mumkin?", a: "Shu sahifadagi formada ariza qoldiring. UniHelper jamoasi bog‘lanadi, botdagi ustaga kirish huquqini beradi yoki tadbirni siz bilan birga joylashtiradi." },
      { q: "Ishtirokchi haqida nimani bilaman?", a: "Faqat o‘quvchi berishga rozi bo‘lgan ma’lumotni: oddiy yozilishda — u tanlagan maydonlar, arizada — formangizga javoblar, fayllar va roziliklar." },
      { q: "Ro‘yxatni o‘z saytimizda yuritsak bo‘ladimi?", a: "Ha. Havolani ko‘rsating — tadbir kartasida «Tashkilotchi saytida ro‘yxatdan o‘tish» tugmasi paydo bo‘ladi. Ammo QR chipta va portfoliodagi belgi faqat UniHelper orqali yozilganda ishlaydi." },
    ],
  },
  final: {
    titlePre: "", titleAccent: "So‘rovnomadan", titlePost: " boshla — tadbirlar o‘zi tanlanadi.",
    note: "Bepul. Telegram, Google yoki pochta orqali kirish — bir daqiqa, keyin 3 daqiqalik so‘rovnoma.",
    cta: "O‘z tadbirlarimni topish", ctaMember: "Tadbirlarni ochish", org: "Men tashkilotchiman",
  },
};

const en: EventsInfoDict = {
  hero: {
    eyebrow: "EVENTS ON UNIHELPER",
    titlePre: "One questionnaire — ", titleAccent: "every", titlePost: " event.",
    sub: "Olympiads, hackathons, MUN, summer schools, webinars and volunteering — in one feed matched to your fields. Sign up in one tap, show your QR at the door, and confirmed participation lands in your portfolio on its own.",
    cta: "Find my events", ctaMember: "Open events", bot: "Events on Telegram",
    facts: ["One-tap sign-up", "QR ticket", "Participation in your portfolio"],
    ticketAlt: "Enamel event ticket with a QR code and gold edges", medalAlt: "Gold medal on a navy and orange ribbon", calendarAlt: "Enamel calendar with gold rings and a check mark",
  },
  sw: { label: "Who it’s for", students: "Students", organizers: "Organizers" },
  types: {
    eyebrow: "ALL IN ONE FEED", titlePre: "Events that ", titleAccent: "strengthen", titlePost: " your profile.",
    text: "A feed by date — “Soon”, “Later” and “Date to be announced”. Filter by format, type and field; online events are open from any city.",
    items: [
      { title: "Olympiads", text: "Subject and city olympiads — with date, venue and registration." },
      { title: "Hackathons", text: "A team, a prototype and a pitch — a strong line in your portfolio." },
      { title: "MUN and conferences", text: "Debates and public speaking: organizers set their own event type." },
      { title: "Summer schools", text: "Intensives from universities and schools — in person and online." },
      { title: "Webinars", text: "Essays, scholarships and exams — explained by mentors and organizers." },
      { title: "Volunteering", text: "Helping people and projects counts as an activity too." },
      { title: "Cases and clubs", text: "Case championships and interest clubs." },
      { title: "Online contests", text: "Codeforces, CodeChef and Devpost hackathons — matched to your profile." },
    ],
    medalAlt: "Gold medal on a ribbon",
  },
  signup: {
    eyebrow: "ONE-TAP SIGN-UP", titlePre: "Your questionnaire is ", titleAccent: "already", titlePost: " done.",
    text: "Sign up and fill in the questionnaire once — for every event. After that, any UniHelper event is one button away: your profile is ready, and you decide what the organizer gets to see.",
    points: [
      "Organizers see only what you tick, and only with your consent.",
      "No seats left? You join the waitlist.",
      "Changed your mind? Cancel any time.",
      "Registration on the organizer’s own website — the link is right on the event card.",
    ],
    mock: { title: "Sign-up", event: "Hackathon for school students", ready: "Questionnaire complete", share: "Share with the organizer", fields: ["Name", "Phone", "Grade", "City"], consent: "I agree to share the selected details with the organizer", btn: "Sign up" },
  },
  ticket: {
    eyebrow: "QR TICKET", titlePre: "Your ticket is always ", titleAccent: "with you", titlePost: ".",
    text: "Once you sign up, a QR ticket appears in the Events section and in the Telegram bot. At the door the organizer scans it with a phone camera — and your attendance is marked.",
    steps: [
      "Signed up — the ticket is on the site and in the bot",
      "The bot reminds you of your events in the weekly summary",
      "At the door the organizer scans the QR with a phone camera",
      "The event card shows “participation confirmed”",
    ],
    mock: { head: "Your ticket", event: "Hackathon for school students", meta: "Tashkent · in person", hint: "Show the QR to the organizer at the door", done: "participation confirmed" },
  },
  match: {
    eyebrow: "MATCHED TO YOU", titlePre: "Events for your ", titleAccent: "fields", titlePost: ".",
    text: "In the questionnaire you pick your fields — IT, engineering, business, medicine and more. The feed ranks events in your field, in your city and online higher, with the nearest ones first.",
    feed: { title: "The UniHelper feed", text: "Events from organizers connected to UniHelper — tagged “in your field”." },
    online: { title: "Online, from all over the world", text: "Devpost hackathons and Codeforces and CodeChef contests with dates from the organizers. Matching takes your fields, grade and activities into account — and explains why an event fits." },
    plan: "Like an event? One button turns it into a step on your roadmap.",
    mock: { forYou: "in your field", month: "DEC", hackathon: "Hackathon", hackTitle: "Hackathon for school students", hackMeta: "Tashkent · in person", contest: "Contest", contestTitle: "Round for beginners", reasons: ["in your field “IT”", "for beginners", "a result for your portfolio"], add: "Add to my plan" },
  },
  bot: {
    eyebrow: "TELEGRAM BOT", titlePre: "New events, ", titleAccent: "straight", titlePost: " to Telegram.",
    text: "Subscribe to your fields in the bot and it will send you an event as soon as it’s published. Events “for everyone” arrive with any subscription.",
    points: [
      "/events — a feed, five at a time: only your fields or everything",
      "Sign up right in the bot — with a QR ticket",
      "Descriptions in your Telegram language, if the organizer added them",
      "/subscribe — choose your fields or turn the alerts off",
    ],
    open: "Open the bot",
    chat: { name: "UniHelper", head: "New event for your subscription", title: "Hackathon for school students", meta: "Hackathon · 12 December, 10:00 · Tashkent", btns: ["Sign up", "More on the website", "Subscription settings"] },
    calendarAlt: "Enamel calendar with a check mark",
  },
  apps: {
    eyebrow: "EVENTS WITH APPLICATIONS", titlePre: "Selection happens ", titleAccent: "here", titlePost: " too.",
    text: "If an event selects participants, you fill in the organizer’s form right on the site: answers, files and consents. Your name, phone, grade and school come from your profile — and you can edit them.",
    points: [
      "Rules or terms open right next to the question",
      "Paid events — the fee is shown upfront, you pay by card transfer and attach a screenshot of the receipt",
      "Status and the organizer’s reply — on the event card, in notifications and in the bot",
      "Until there’s a decision, you can edit or withdraw your application",
      "Accepted — your QR ticket appears automatically",
    ],
    statuses: ["Submitted", "In review", "More info needed", "Accepted"], side: ["Waitlist", "Rejected"],
    replyLabel: "Organizer’s reply", reply: "Please add a link to your project.", doc: "Event rules",
  },
  portfolio: {
    eyebrow: "PORTFOLIO", titlePre: "Participation goes to your portfolio ", titleAccent: "by itself", titlePost: ".",
    text: "When the organizer checks you in by QR, the event appears on your portfolio website marked “participation confirmed by the organizer”.",
    note: "Not for signing up — only for actually being there. That’s why this line can be trusted.",
    line: "Hackathon for school students", lineTag: "participation confirmed by the organizer",
    alt: "Navy portfolio folder with a gold star",
  },
  how: {
    eyebrow: "HOW IT WORKS", titlePre: "Four steps to a ", titleAccent: "new line", titlePost: " in your portfolio.",
    steps: [
      { title: "Sign up", text: "Log in with Telegram, Google or email — and a 3-minute questionnaire." },
      { title: "Matching", text: "The feed and the bot show events for your fields." },
      { title: "Register", text: "One tap or an application — a QR ticket on the site and in the bot." },
      { title: "Confirmation", text: "QR at the door — and the event is in your portfolio." },
    ],
  },
  org: {
    eyebrow: "FOR ORGANIZERS", titlePre: "Your event will find ", titleAccent: "its", titlePost: " people.",
    text: "Schools, clubs, universities and NGOs publish events on UniHelper. Students see them in a feed matched to their fields and get an announcement on Telegram, while you take sign-ups and applications and check people in by QR — right from the bot.",
    cta: "List an event", bot: "Message us on Telegram",
    megaphoneAlt: "Enamel megaphone", badgeAlt: "Participant badge on a lanyard with a QR code",
    cards: {
      publish: {
        title: "Publish through the bot",
        text: "A wizard in Telegram walks you through step by step, with “Back” on every step and a preview at the end. You can edit your events later — sign-ups are kept.",
        steps: ["Cover", "Title", "Type — or your own", "Date and time", "Format and venue", "Description in three languages", "Fields", "Sign-up mode and seats"],
        team: "Short on time? The UniHelper team will list the event with you.",
      },
      form: {
        title: "Application forms with branching",
        text: "A form like Google Forms: a question shows up only after the right answer above. Name, phone, grade and school are filled in from the student’s profile. The UniHelper team sets the form up with you.",
        fields: ["Short text", "Long answer", "Number", "Email", "Phone", "Telegram", "Link", "Date", "Choice", "Multiple choice", "Grid", "Ranking", "Checkbox", "File", "Note"],
      },
      docs: { title: "Documents and consents", text: "Rules, terms or regulations — a PDF or an image with an “Open” button next to a question or a consent. Students tick the required consents before they submit." },
      pay: { title: "Payment with a receipt", text: "Set the fee and the card — the student transfers the payment and attaches a screenshot of the receipt. Application files are kept in private storage." },
      decide: { title: "Decisions in Telegram", text: "Every application arrives in the bot as a card with buttons. The student is notified right away and gets a QR ticket when accepted.", btns: ["Accepted", "More info needed", "Waitlist", "Rejected", "Reply to student"] },
      checkin: { title: "QR check-in", text: "At the door, scan the ticket with your phone camera: the bot marks attendance and, for events with applications, shows the name from the application so you can check it. You can only check people in at your own events." },
      announce: { title: "Announcements and sign-up links", text: "Once published, the event goes out once to bot subscribers in matching fields and to groups where the bot runs an events feed. A newcomer who follows the link logs in, fills in the questionnaire and lands right on the sign-up.", links: ["unihelper.net/e/…", "t.me/…?start=ev_…"] },
      portfolio: { title: "Participation in portfolios", text: "Attendance you mark appears in the student’s portfolio as “participation confirmed by the organizer” — one more reason to come and show the QR." },
    },
    steps: [
      { title: "Request", text: "Leave your contacts in the form below — the team will get in touch." },
      { title: "Access", text: "We grant you rights in the bot or list the event together with you." },
      { title: "Publishing", text: "The event is in the feed, announced to subscribers and groups, with sign-up links." },
      { title: "Event day", text: "Applications and decisions in the bot, QR check-in, participation in portfolios." },
    ],
    formTitle: "List an event",
    formText: "Tell us about your organization and the event — we’ll reply to the contact you leave.",
    formHint: "In “Who you are”, choose “Event organizer”.",
  },
  faq: {
    eyebrow: "QUESTIONS", title: "FAQ", students: "Students", organizers: "Organizers", write: "Message us on Telegram",
    s: [
      { q: "Do I pay to sign up for events?", a: "Signing up through UniHelper is free. If an event itself is paid, the organizer sets the fee — you’ll see it on the event card before you apply." },
      { q: "Do I fill in a questionnaire for every event?", a: "No. One questionnaire covers every event: when signing up you only choose what to share with the organizer. Application forms are pre-filled from your profile." },
      { q: "How does participation get into my portfolio?", a: "Only after you’re checked in by QR at the door. Signing up alone doesn’t count — that’s what keeps “participation confirmed by the organizer” honest." },
      { q: "Where do online events come from?", a: "From open sources with dates from the organizers — Devpost, Codeforces and CodeChef. AI never invents events or dates." },
      { q: "Can I cancel my sign-up?", a: "Yes, any time — on the site or in the bot. You can edit or withdraw an application until the organizer makes a decision." },
    ],
    o: [
      { q: "How do we start publishing events?", a: "Leave a request in the form on this page. The UniHelper team will get in touch and either give you access to the bot wizard or list the event with you." },
      { q: "What will I learn about participants?", a: "Only what a student agreed to share: for a simple sign-up — the fields they picked; for an application — the answers to your form, files and consents." },
      { q: "Can we keep registration on our own website?", a: "Yes. Add the link and the event card will show a “Register with the organizer” button. QR tickets and the portfolio mark only work with sign-up through UniHelper, though." },
    ],
  },
  final: {
    titlePre: "Start with the ", titleAccent: "questionnaire", titlePost: " — the events will follow.",
    note: "Free. Sign in with Telegram, Google or email in a minute, then a 3-minute questionnaire.",
    cta: "Find my events", ctaMember: "Open events", org: "I’m an organizer",
  },
};

export const EVENTS_INFO: Record<Lang, EventsInfoDict> = { ru, uz, en };
