// Симулятор интервью: свой банк вопросов (написан командой, не копия опубликованных списков). Вопросы сгруппированы
// по темам и типам интервью; у каждого — запасной уточняющий вопрос (если ИИ недоступен). Подстановки {major},
// {country}, {uni}, {scholarship} берутся из анкеты и «Моего списка» (lib/interview.ts → interviewTarget); вопрос
// с подстановкой, которой нет у ученика, не задаётся. ID: iv-<тема>-<№>, уточняющий — iv-<тема>-<№>~f.

export type InterviewKind = "uni" | "gks" | "scholarship" | "local";
export type InterviewLang = "en" | "ru" | "uz";
export type InterviewTopic = "intro" | "motivation" | "academic" | "achievements" | "challenges" | "why_place" | "future" | "field_news";
export type InterviewVar = "major" | "country" | "uni" | "scholarship";

export const INTERVIEW_KINDS: InterviewKind[] = ["uni", "gks", "scholarship", "local"];
export const INTERVIEW_LANGS: InterviewLang[] = ["en", "ru", "uz"];
/** На каких языках можно пройти интервью: за рубеж — по-английски, вуз Узбекистана — на любом из трёх. */
export const KIND_LANGS: Record<InterviewKind, InterviewLang[]> = { uni: ["en"], gks: ["en"], scholarship: ["en"], local: ["ru", "uz", "en"] };

export const KIND_LABEL: Record<InterviewKind, string> = { uni: "Поступление в вуз", gks: "GKS (Корея)", scholarship: "Стипендия", local: "Вуз Узбекистана" };
export const LANG_LABEL: Record<InterviewLang, string> = { en: "English", ru: "Русский", uz: "O‘zbekcha" };
export const TOPIC_LABEL: Record<InterviewTopic, string> = {
  intro: "Знакомство", motivation: "Мотивация", academic: "Учебные интересы", achievements: "Достижения", challenges: "Трудности",
  why_place: "Почему этот вуз и страна", future: "Планы на будущее", field_news: "Новости твоей сферы",
};

type Text = { en: string; ru?: string; uz?: string };
export interface BankQuestion { id: string; topic: InterviewTopic; kinds: InterviewKind[]; q: Text; /** Запасной уточняющий вопрос. */ fu: Text }

const ALL: InterviewKind[] = ["uni", "gks", "scholarship", "local"];
const ABROAD: InterviewKind[] = ["uni", "gks", "scholarship"];

const Q = (id: string, topic: InterviewTopic, kinds: InterviewKind[], q: Text, fu: Text): BankQuestion => ({ id: `iv-${id}`, topic, kinds, q, fu });

export const BANK: BankQuestion[] = [
  // ── Знакомство ──
  Q("in-1", "intro", ALL,
    { en: "Let's start simply: tell me a little about yourself.", ru: "Давайте начнём с простого: расскажите немного о себе.", uz: "Keling, oddiydan boshlaymiz: o‘zingiz haqingizda qisqacha gapirib bering." },
    { en: "What is one thing about you that we would not learn from your documents?", ru: "Что о вас стоит знать, чего не видно из документов?", uz: "Hujjatlaringizdan bilib bo‘lmaydigan, siz haqingizdagi bir narsa nima?" }),
  Q("in-2", "intro", ALL,
    { en: "How would your friends describe you in three words, and why?", ru: "Какими тремя словами вас описали бы друзья и почему?", uz: "Do‘stlaringiz sizni uch so‘z bilan qanday ta’riflashardi va nima uchun?" },
    { en: "Can you give an example of a time when one of those qualities really showed?", ru: "Когда одно из этих качеств проявилось особенно ярко?", uz: "Shu fazilatlardan biri yaqqol ko‘ringan vaziyatga misol keltira olasizmi?" }),
  Q("in-3", "intro", ALL,
    { en: "What does a typical week look like for you outside of lessons?", ru: "Как выглядит ваша обычная неделя вне уроков?", uz: "Darsdan tashqari odatiy haftangiz qanday o‘tadi?" },
    { en: "Which part of that week matters most to you, and why?", ru: "Какая часть этой недели для вас важнее всего и почему?", uz: "Shu haftaning qaysi qismi siz uchun eng muhim va nima uchun?" }),
  Q("in-4", "intro", ABROAD,
    { en: "If you had to introduce yourself without mentioning grades or awards, what would you say?" },
    { en: "Why did you choose to mention that first?" }),
  Q("in-5", "intro", ["gks"],
    { en: "Please introduce yourself and tell us why you are applying for the Global Korea Scholarship." },
    { en: "When did you first start thinking seriously about studying in Korea?" }),

  // ── Мотивация ──
  Q("mo-1", "motivation", ALL,
    { en: "Why do you want to study {major}?", ru: "Почему вы выбрали направление «{major}»?", uz: "Nega aynan {major} yo‘nalishini tanladingiz?" },
    { en: "What exactly do you enjoy about it? Can you describe a moment when you felt that?", ru: "Что именно вам в этом нравится? Опишите момент, когда вы это почувствовали.", uz: "Aynan nimasi sizga yoqadi? Buni his qilgan bir lahzani tasvirlab bering." }),
  Q("mo-2", "motivation", ALL,
    { en: "When did you first become interested in your future field, and what happened?", ru: "Когда вы впервые заинтересовались своей будущей специальностью и что тогда произошло?", uz: "Kelajakdagi mutaxassisligingizga ilk bor qachon qiziqib qoldingiz va o‘shanda nima bo‘lgan edi?" },
    { en: "What have you done since then to explore it further?", ru: "Что вы с тех пор сделали, чтобы разобраться в ней глубже?", uz: "O‘shandan beri bu sohani chuqurroq o‘rganish uchun nima qildingiz?" }),
  Q("mo-3", "motivation", ALL,
    { en: "If you could not study {major}, what would you choose instead, and why?", ru: "Если бы направление «{major}» было недоступно, что бы вы выбрали вместо него и почему?", uz: "Agar {major} yo‘nalishi bo‘lmaganida, uning o‘rniga nimani tanlagan bo‘lardingiz va nima uchun?" },
    { en: "What does that tell us about what really motivates you?", ru: "Что это говорит о том, что вас на самом деле мотивирует?", uz: "Bu sizni aslida nima ruhlantirishini qanday ko‘rsatadi?" }),
  Q("mo-4", "motivation", ["gks", "scholarship"],
    { en: "Many strong students apply. Why should the committee choose you?" },
    { en: "What would you do there that other scholars probably would not?" }),
  Q("mo-5", "motivation", ABROAD,
    { en: "What problem in the world would you most like to help solve, and how is it connected to your studies?" },
    { en: "What is one small step you have already taken towards that?" }),
  Q("mo-6", "motivation", ["local"],
    { en: "Why did you decide to continue your education in Uzbekistan rather than abroad?", ru: "Почему вы решили продолжить учёбу в Узбекистане, а не за рубежом?", uz: "Nega o‘qishni chet elda emas, aynan O‘zbekistonda davom ettirishga qaror qildingiz?" },
    { en: "What was the deciding factor for you?", ru: "Что для вас стало решающим?", uz: "Siz uchun hal qiluvchi omil nima bo‘ldi?" }),
  Q("mo-7", "motivation", ["scholarship"],
    { en: "Why is {scholarship} important for your plans?" },
    { en: "What would you do if you did not receive it?" }),

  // ── Учебные интересы ──
  Q("ac-1", "academic", ALL,
    { en: "Which school subject do you enjoy most, and what interesting thing have you learned in it recently?", ru: "Какой школьный предмет вам нравится больше всего? Что интересного вы узнали на нём недавно?", uz: "Qaysi maktab fani sizga eng ko‘p yoqadi? Yaqinda unda qanday qiziqarli narsani o‘rgandingiz?" },
    { en: "How have you gone beyond what was taught in class?", ru: "Как вы вышли за рамки школьной программы?", uz: "Maktab dasturidan tashqari nima qildingiz?" }),
  Q("ac-2", "academic", ALL,
    { en: "Tell me about a book, article, video or course outside school that changed how you think.", ru: "Расскажите о книге, статье, видео или курсе вне школы, которые изменили ваш взгляд на что-то.", uz: "Maktabdan tashqari fikrlashingizni o‘zgartirgan kitob, maqola, video yoki kurs haqida gapirib bering." },
    { en: "What exactly changed in the way you think?", ru: "Что именно изменилось в том, как вы думаете?", uz: "Fikrlashingizda aynan nima o‘zgardi?" }),
  Q("ac-3", "academic", ABROAD,
    { en: "Describe a project or a piece of research you did on your own initiative." },
    { en: "What would you improve if you did it again?" }),
  Q("ac-4", "academic", ["gks"],
    { en: "What is your study plan for your first year in Korea, including learning Korean?" },
    { en: "How many hours a week can you realistically give to Korean?" }),
  Q("ac-5", "academic", ALL,
    { en: "Which skill from your studies will be most useful at university, and why?", ru: "Какой навык из учёбы, по-вашему, больше всего пригодится в университете и почему?", uz: "O‘qishdagi qaysi ko‘nikmangiz universitetda eng ko‘p kerak bo‘ladi deb o‘ylaysiz va nima uchun?" },
    { en: "Can you give an example of when you used it?", ru: "Приведите пример, когда вы его применили.", uz: "Uni qo‘llagan vaziyatingizga misol keltiring." }),
  Q("ac-6", "academic", ["uni", "scholarship", "local"],
    { en: "Which area or course within {major} would you most like to explore at university, and why?", ru: "Какой раздел или курс внутри направления «{major}» вы хотели бы изучить в университете и почему?", uz: "{major} yo‘nalishi ichida universitetda qaysi fan yoki bo‘limni o‘rganmoqchisiz va nima uchun?" },
    { en: "What do you already know about it?", ru: "Что вы о нём уже знаете?", uz: "Bu haqda allaqachon nimalarni bilasiz?" }),

  // ── Достижения ──
  Q("ah-1", "achievements", ALL,
    { en: "Which achievement are you most proud of, and why that one?", ru: "Каким своим достижением вы гордитесь больше всего и почему именно им?", uz: "Qaysi yutug‘ingiz bilan eng ko‘p faxrlanasiz va nima uchun aynan u bilan?" },
    { en: "What was your own role in it, step by step?", ru: "Какой была именно ваша роль — по шагам?", uz: "Unda aynan sizning rolingiz qanday bo‘lgan — bosqichma-bosqich aytib bering." }),
  Q("ah-2", "achievements", ALL,
    { en: "Tell me about a time you led a group or started something new.", ru: "Расскажите о случае, когда вы руководили группой или начали что-то новое.", uz: "Guruhga rahbarlik qilgan yoki yangi narsani boshlagan vaziyatingiz haqida gapirib bering." },
    { en: "What changed for other people because of it?", ru: "Что изменилось для других людей благодаря этому?", uz: "Buning natijasida boshqalar uchun nima o‘zgardi?" }),
  Q("ah-3", "achievements", ALL,
    { en: "Which activity outside class takes most of your time, and what have you achieved in it?", ru: "Какое занятие вне уроков занимает у вас больше всего времени и чего вы в нём добились?", uz: "Darsdan tashqari qaysi mashg‘ulot vaqtingizning ko‘p qismini oladi va unda nimaga erishdingiz?" },
    { en: "How do you measure your progress in it?", ru: "Как вы измеряете свой прогресс в нём?", uz: "Undagi o‘sishingizni qanday o‘lchaysiz?" }),
  Q("ah-4", "achievements", ABROAD,
    { en: "Tell me about something you did to help your school or your community." },
    { en: "How many people did it reach, and how do you know?" }),
  Q("ah-5", "achievements", ABROAD,
    { en: "What is something you taught yourself, and how did you do it?" },
    { en: "What was the hardest part of learning it on your own?" }),

  // ── Трудности ──
  Q("ch-1", "challenges", ALL,
    { en: "Tell me about a time when something did not work out for you. What did you do next?", ru: "Расскажите о случае, когда у вас что-то не получилось. Что вы сделали дальше?", uz: "Biror narsa uddalanmagan vaziyat haqida gapirib bering. Keyin nima qildingiz?" },
    { en: "What do you do differently now because of it?", ru: "Что вы теперь делаете иначе?", uz: "Endi nimani boshqacha qilasiz?" }),
  Q("ch-2", "challenges", ALL,
    { en: "Describe a disagreement you had with someone in a team. How was it resolved?", ru: "Опишите разногласие с кем-то в команде. Чем оно закончилось?", uz: "Jamoada kimdir bilan kelishmovchilik bo‘lgan vaziyatni tasvirlab bering. U qanday hal bo‘ldi?" },
    { en: "Looking back, what would you do differently in that situation?", ru: "Что бы вы сейчас сделали в той ситуации по-другому?", uz: "Hozir o‘sha vaziyatda nimani boshqacha qilgan bo‘lardingiz?" }),
  Q("ch-3", "challenges", ALL,
    { en: "What is your biggest weakness, and what are you doing about it?", ru: "Какая ваша главная слабая сторона и что вы с ней делаете?", uz: "Eng katta zaif tomoningiz nima va uning ustida qanday ishlayapsiz?" },
    { en: "How do you know it is getting better?", ru: "Как вы понимаете, что становится лучше?", uz: "Yaxshilanayotganini qanday bilasiz?" }),
  Q("ch-4", "challenges", ABROAD,
    { en: "Living far from home can be hard. How will you deal with homesickness and a new culture?" },
    { en: "Have you ever lived or travelled away from your family? What did you learn from it?" }),
  Q("ch-5", "challenges", ALL,
    { en: "How do you manage your time when you have several deadlines at once?", ru: "Как вы распределяете время, когда сразу несколько дедлайнов?", uz: "Bir vaqtda bir nechta muddat bo‘lsa, vaqtingizni qanday taqsimlaysiz?" },
    { en: "Tell me about the last time this happened.", ru: "Расскажите, когда это было в последний раз.", uz: "Bu oxirgi marta qachon bo‘lganini aytib bering." }),
  Q("ch-6", "challenges", ["gks"],
    { en: "Studying in Korea means a new language and a demanding study culture. How have you prepared for that?" },
    { en: "What will you do if your Korean is not good enough in the first semester?" }),

  // ── Почему этот вуз и страна ──
  Q("wp-1", "why_place", ["uni", "local"],
    { en: "Why have you chosen to apply to {uni}?", ru: "Почему вы выбрали именно {uni}?", uz: "Nega aynan {uni} sizning tanlovingiz?" },
    { en: "What would you miss if you studied somewhere else?", ru: "Чего бы вам не хватало, если бы вы учились в другом месте?", uz: "Boshqa joyda o‘qisangiz, sizga nima yetishmagan bo‘lardi?" }),
  Q("wp-2", "why_place", ["uni", "scholarship"],
    { en: "Why do you want to study in {country}?" },
    { en: "What do you know about student life there?" }),
  Q("wp-3", "why_place", ["uni", "scholarship", "local"],
    { en: "What do you know about the programme you are applying to, and which part of it attracts you most?", ru: "Что вы знаете о программе, на которую поступаете, и что в ней привлекает вас больше всего?", uz: "Hujjat topshirayotgan dasturingiz haqida nimalarni bilasiz va unda sizni eng ko‘p nima jalb qiladi?" },
    { en: "How did you find that out?", ru: "Откуда вы это узнали?", uz: "Buni qayerdan bilib oldingiz?" }),
  Q("wp-4", "why_place", ["gks"],
    { en: "Why Korea? What do you know about Korean society and its universities?" },
    { en: "Which Korean university interests you most, and why?" }),
  Q("wp-5", "why_place", ["gks"],
    { en: "How are you learning Korean, and how far have you got so far?" },
    { en: "What has been the most difficult part of Korean for you?" }),
  Q("wp-6", "why_place", ["local"],
    { en: "What makes {uni} different from other universities in Uzbekistan?", ru: "Чем {uni} отличается от других вузов Узбекистана?", uz: "{uni} O‘zbekistondagi boshqa oliy ta’lim muassasalaridan nimasi bilan farq qiladi?" },
    { en: "How did you find out about that?", ru: "Как вы об этом узнали?", uz: "Bu haqda qanday bilib oldingiz?" }),
  Q("wp-7", "why_place", ["scholarship"],
    { en: "Why did you choose {scholarship} rather than other scholarships?" },
    { en: "What do you know about the people who received it before you?" }),
  Q("wp-8", "why_place", ["uni", "local"],
    { en: "Why did you choose this university?", ru: "Почему вы выбрали этот университет?", uz: "Nega aynan shu universitetni tanladingiz?" },
    { en: "What did you do to learn more about it?", ru: "Что вы сделали, чтобы узнать о нём больше?", uz: "U haqida ko‘proq bilish uchun nima qildingiz?" }),

  // ── Планы на будущее ──
  Q("fu-1", "future", ALL,
    { en: "Where do you see yourself ten years after graduating?", ru: "Где вы видите себя через десять лет после выпуска?", uz: "O‘qishni tugatganingizdan o‘n yil o‘tib o‘zingizni qayerda ko‘rasiz?" },
    { en: "What is the first concrete step towards that after university?", ru: "Какой первый конкретный шаг к этому вы сделаете после университета?", uz: "Universitetdan keyin bunga qarab qo‘yadigan birinchi aniq qadamingiz qanday?" }),
  Q("fu-2", "future", ["gks", "scholarship"],
    { en: "How will you use what you learn abroad to contribute to Uzbekistan?" },
    { en: "Who exactly would benefit, and how?" }),
  Q("fu-3", "future", ABROAD,
    { en: "How will you contribute to the student community at university?" },
    { en: "What could you start there that does not exist yet?" }),
  Q("fu-4", "future", ALL,
    { en: "What kind of impact do you want your work to have on the people around you?", ru: "Какую пользу вы хотите приносить людям вокруг своей работой?", uz: "Ishingiz orqali atrofdagilarga qanday foyda keltirmoqchisiz?" },
    { en: "Why does that matter to you personally?", ru: "Почему это важно лично для вас?", uz: "Bu shaxsan siz uchun nega muhim?" }),
  Q("fu-5", "future", ["gks"],
    { en: "After your studies, how could you help build ties between Korea and Uzbekistan?" },
    { en: "Which field would benefit most from those ties, in your opinion?" }),
  Q("fu-6", "future", ["local"],
    { en: "What do you want to do after you graduate?", ru: "Чем вы хотите заниматься после окончания университета?", uz: "Universitetni tugatgach nima bilan shug‘ullanmoqchisiz?" },
    { en: "How will this university help you get there?", ru: "Как этот университет поможет вам к этому прийти?", uz: "Bu universitet sizga bunga erishishda qanday yordam beradi?" }),

  // ── Новости сферы ──
  Q("fn-1", "field_news", ALL,
    { en: "What recent news or development in {major} has caught your attention, and why?", ru: "Какая недавняя новость или событие в сфере «{major}» привлекли ваше внимание и почему?", uz: "{major} sohasidagi qaysi so‘nggi yangilik yoki voqea e’tiboringizni tortdi va nima uchun?" },
    { en: "What is your own opinion about it?", ru: "Какое у вас самого мнение об этом?", uz: "Bu haqda o‘zingizning fikringiz qanday?" }),
  Q("fn-2", "field_news", ALL,
    { en: "How do you think artificial intelligence will change your future field?", ru: "Как, по-вашему, искусственный интеллект изменит вашу будущую сферу?", uz: "Sizningcha, sun’iy intellekt kelajakdagi sohangizni qanday o‘zgartiradi?" },
    { en: "Is there a risk that worries you?", ru: "Есть ли риск, который вас беспокоит?", uz: "Sizni xavotirga soladigan xavf bormi?" }),
  Q("fn-3", "field_news", ALL,
    { en: "What is one big problem in your field today, and how might it be solved?", ru: "Какая большая проблема есть сейчас в вашей сфере и как её можно решить?", uz: "Hozir sohangizda qanday katta muammo bor va uni qanday hal qilish mumkin?" },
    { en: "What could a student like you do about it now?", ru: "Что мог бы сделать с этим уже сейчас ученик вроде вас?", uz: "Siz kabi o‘quvchi bu borada hozirning o‘zida nima qila oladi?" }),
  Q("fn-4", "field_news", ALL,
    { en: "Who is someone working in your field today whom you admire, and why?", ru: "Кем из людей, работающих в вашей сфере сегодня, вы восхищаетесь и почему?", uz: "Bugun sohangizda ishlayotgan qaysi insonga havas qilasiz va nima uchun?" },
    { en: "What have you learned from their work?", ru: "Чему вы научились у этого человека?", uz: "Uning ishidan nimani o‘rgandingiz?" }),
  Q("fn-5", "field_news", ["gks"],
    { en: "What do you know about Korea's achievements in your field?" },
    { en: "How could that experience be useful for Uzbekistan?" }),
];

const BY_ID = new Map(BANK.map((q) => [q.id, q]));

/** Вопрос банка по ID (и уточняющий — с суффиксом ~f): для проверки на сервере. */
export function interviewQuestion(id: string): { q: BankQuestion; followUp: boolean } | null {
  const m = /^(iv-[a-z]{2}-\d{1,2})(~f)?$/.exec(id);
  const q = m ? BY_ID.get(m[1]) : undefined;
  return q ? { q, followUp: Boolean(m![2]) } : null;
}

/** Какие подстановки нужны тексту. */
export const varsIn = (text: string): InterviewVar[] => [...new Set([...text.matchAll(/\{(major|country|uni|scholarship)\}/g)].map((m) => m[1] as InterviewVar))];

/** Текст с подстановками; null — нет текста на этом языке или подстановки. Первая буква — заглавная. */
export function fillText(text: string | undefined, vars: Partial<Record<InterviewVar, string>>): string | null {
  if (!text) return null;
  let missing = false;
  const out = text.replace(/\{(major|country|uni|scholarship)\}/g, (_, k: InterviewVar) => {
    const v = vars[k];
    if (!v) missing = true;
    return v ?? "";
  });
  return missing ? null : out.charAt(0).toUpperCase() + out.slice(1);
}
