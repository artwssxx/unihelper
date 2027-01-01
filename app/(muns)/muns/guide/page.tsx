import type { Metadata } from "next";
import Link from "next/link";
import * as I from "@/components/icons";
import CopyBlock from "@/components/muns/CopyBlock";

export const metadata: Metadata = {
  title: "Гайд для делегатов",
  description: "Первый Model UN: подготовка, position paper по шагам, перекличка, GSL, моушены и кокусы, пойнты, резолюция с вводными и действующими фразами, поправки. И оригинальные материалы для чтения.",
};

const serif = "font-[family-name:var(--font-mag)]";
const muted = { color: "var(--mun-muted)" } as const;
const line = { borderColor: "var(--mun-line-2)" } as const;

const TOC: [string, string][] = [
  ["prep", "Подготовка"],
  ["paper", "Position paper"],
  ["session", "Заседание"],
  ["points", "Пойнты"],
  ["resolution", "Резолюция"],
  ["phrases", "Фразы"],
  ["amendments", "Поправки"],
  ["speech", "Речь"],
  ["checklist", "Чек-лист"],
  ["materials", "Материалы"],
];

const ROLES: [string, string][] = [
  ["Делегат", "Представляет страну (или организацию) в комитете: выступает, договаривается, пишет резолюцию. Говорит от лица страны, а не от себя."],
  ["Чеиры (председатели)", "Ведут заседание: дают слово, следят за временем и правилами, проводят голосования, в конце решают, кому награды."],
  ["Секретариат", "Организаторы конференции: Secretary-General, заместители, директора. Отвечают за комитеты, расписание и правила."],
  ["Study guide", "Документ от чеиров о повестке: история вопроса, что уже сделала ООН, вопросы для обсуждения. Главный источник для подготовки."],
  ["Rules of Procedure", "Правила процедуры конкретного MUN: время речей, какие моушены бывают, сколько голосов нужно. Цифры в этом гайде — типичные; точные — в правилах твоей конференции."],
];

const PREP: [string, string][] = [
  ["Прочитай study guide", "Выпиши 3–5 главных вопросов, которые задают чеиры, и незнакомые термины. Это каркас твоей подготовки."],
  ["Найди позицию страны", "Что страна уже говорила и делала по теме: заявления, законы, голосования в ООН, договоры. Именно страны, а не твоё мнение."],
  ["Напиши position paper", "Даже если MUN его не требует — это твоя шпаргалка на заседание: факты, позиция, предложения и источники на 1–2 страницах."],
  ["Подготовь вступительную речь", "Минута: позиция, один сильный факт, что страна предлагает. Отрепетируй с таймером вслух."],
  ["Продумай решения и союзников", "3–4 конкретные идеи для резолюции и список стран с похожей позицией — с ними ты будешь писать проект в немодерируемом кокусе."],
  ["Прочитай правила процедуры", "Как предлагать моушены, сколько длятся речи, как голосуют. Уверенность в процедуре — половина успеха новичка."],
];

const PAPER_PARTS: { t: string; en: string; what: string; ask: string[]; ex: string }[] = [
  {
    t: "Предыстория темы",
    en: "Topic background",
    what: "Покажи, что понимаешь тему: определи ключевые термины, коротко расскажи историю проблемы, приведи 2–3 факта из надёжных источников и объясни, что будет, если ничего не делать.",
    ask: ["Какое официальное определение у проблемы?", "Насколько она масштабна — что говорят ООН и её агентства?", "Кого она затрагивает и к чему приведёт бездействие?"],
    ex: "According to [UN agency], [fact with a number] [1]. If the international community does not act, [consequence].",
  },
  {
    t: "Что уже сделано в мире",
    en: "Past international actions",
    what: "Что ООН и страны уже делали по теме: резолюции, конвенции, программы, конференции. В каких из них участвовала твоя страна и кто был рядом — это будущие союзники в комитете. Оцени, что сработало, а что нет.",
    ask: ["Какие резолюции и договоры есть по теме?", "Что из этого подписала, поддержала или финансировала страна?", "Почему прошлых мер не хватило?"],
    ex: "[Country] supported resolution [number] and joined [convention] in [year]. However, [what remains unsolved].",
  },
  {
    t: "Позиция страны",
    en: "Country policy",
    what: "Главная часть: что думает и делает именно твоя страна и что, по её мнению, должно сделать международное сообщество. Если интересы страны расходятся с твоим личным мнением — пиши позицию страны.",
    ask: ["Что говорили лидеры и МИД страны?", "Какие национальные законы и стратегии есть?", "Как страна голосовала по похожим резолюциям?"],
    ex: "The Delegation of [Country] firmly believes that [position]. Domestically, [Country] has [law / programme, year] [2].",
  },
  {
    t: "Предложения",
    en: "Possible solutions",
    what: "2–4 конкретных решения с точки зрения твоей страны. У каждого — кто действует, на какие средства, как проверить результат. Новая программа, развитие существующей, помощь регионам, участие НКО и агентств ООН, сотрудничество стран.",
    ask: ["Кто будет это делать и кто заплатит?", "Как через год понять, что это работает?", "Согласится ли на это твоя страна на самом деле?"],
    ex: "[Country] proposes to [action] through [mechanism], funded by [source] and reviewed by [body] every [period].",
  },
];

const FIND_POLICY: [string, string][] = [
  ["Сайт МИД страны и её представительства при ООН", "официальные заявления и позиции по темам"],
  ["Общие прения Генассамблеи — gadebate.un.org", "речи глав государств: что страна считает главным"],
  ["UN Digital Library — digitallibrary.un.org", "как страна голосовала по резолюциям (раздел Voting Data)"],
  ["UN Treaty Collection — treaties.un.org", "какие договоры страна подписала и ратифицировала"],
  ["Study guide и документы самого органа ООН", "прошлые резолюции комитета, доклады"],
];

const PAPER_STYLE = [
  "Пиши от третьего лица: «The Delegation of Japan believes…», «Japan calls upon…» — без «я» и «мы думаем».",
  "Официальный тон, без эмоций и оценочных слов вроде «ужасно» или «очевидно».",
  "Каждое утверждение с цифрой — со ссылкой-сноской на источник.",
  "Объём обычно 1–2 страницы, шапка: страна, комитет, тема, имя делегата (и школа, если просит MUN).",
  "Шрифт и поля — как требует MUN; если не сказано, подойдёт Times New Roman 12 и одинарный интервал.",
];

const PAPER_MISTAKES = [
  "Своё мнение вместо позиции страны.",
  "Только история вопроса и ни одного предложения.",
  "Предложения, на которые твоя страна никогда бы не согласилась.",
  "Пересказ study guide без своего исследования.",
  "Википедия и блоги в источниках вместо ООН, правительств и агентств.",
  "Текст, написанный ИИ или списанный: многие MUN проверяют и снимают с наград.",
];

const SAMPLE_REVIEW: { good: string[]; better: string[] } = {
  good: [
    "Шапка на месте: страна, тема, делегат — и флаг.",
    "Проблема начинается с определения со ссылкой на источник.",
    "Позиция страны — на фактах: команда реагирования с 1996 года, стратегия 2013 года, закон 2014 года.",
    "Предложения — отдельным списком, их легко перенести в резолюцию.",
    "Все факты со сносками.",
  ],
  better: [
    "Нет части «что уже сделано в мире»: какие резолюции и договоры ООН по киберугрозам уже есть.",
    "Предложения общие: не сказано, кто их выполняет, кто платит и как проверить результат.",
    "Часть источников — не первоисточники (сайт юридической фирмы вместо ООН или правительства).",
  ],
};

const PAPER_TEMPLATE = `Country: [Country]
Committee: [Committee]
Topic: [Agenda item]
Delegate: [Name], [School]

I. Topic background
[Define the key terms. Give 2-3 facts from reliable sources with footnotes.
Explain why the issue matters and what happens if nothing is done.]

II. Past international actions
[UN resolutions, conventions and programmes on the topic.
What [Country] signed, supported or funded, and together with whom.
What worked and what did not.]

III. Country policy
The Delegation of [Country] believes that [position].
[Official statements, national laws and strategies, voting record.]

IV. Possible solutions
The Delegation of [Country] proposes:
1. [Action] - carried out by [who], funded by [source], measured by [indicator].
2. [Action] - ...
3. [Action] - ...

Sources
[1] ...
[2] ...`;

const SESSION: { t: string; en: string; d: string; say?: string; note?: string }[] = [
  {
    t: "Перекличка",
    en: "Roll call",
    d: "Чеир называет страны. «Present» — делегат на месте и может воздержаться на голосованиях по существу (резолюции, поправки). «Present and voting» — на месте и обязан голосовать «за» или «против», воздержаться нельзя. По перекличке считают кворум и сколько голосов нужно.",
    say: "Chair: “China?” — Delegate: “Present” / “Present and voting”.",
  },
  {
    t: "Общий список выступающих",
    en: "General Speakers’ List (GSL)",
    d: "Здесь ты говоришь о позиции страны, о том, что уже сделано, и о возможных решениях. В список попадают, подняв табличку, когда чеир спрашивает спикеров, или отправив чеиру записку. Обычно у каждого 1 минута (чеиры могут изменить). Если ни один моушен не прошёл — комитет возвращается к GSL. Вопросы (POI) во время GSL не задают — только если выступающий уступил время вопросам.",
  },
  {
    t: "Уступить время",
    en: "Yielding",
    d: "Если ты сказал всё, а время осталось, его нужно уступить. Чеиру — остаток времени просто пропадает. Другому делегату — он говорит вместо тебя. Вопросам (POI) — делегаты задают тебе вопросы по твоей речи.",
    say: "“The delegate of Japan yields the rest of the time to the Chair.”",
  },
  {
    t: "Моушены",
    en: "Motions",
    d: "Формальный способ предложить действие: открыть кокус, продлить его, внести проект резолюции или поправку, сделать перерыв (suspend — например, на обед), завершить заседание (adjourn). Моушен предлагает делегат, комитет голосует; обычно нужно простое большинство. Если моушенов несколько, сначала голосуют за самый «разрушительный» — тот, что сильнее меняет ход заседания.",
    say: "“The delegate of X would like to motion to…”",
  },
  {
    t: "Модерируемый кокус",
    en: "Moderated caucus",
    d: "Формальные дебаты по узкой подтеме повестки. В моушене называют тему, общее время (обычно 5–20 минут) и время на одного выступающего (30–120 секунд). Выступающих добавляют так же, как в GSL. Вопросы (POI) разрешены и приветствуются. Если моушен прошёл, автор выбирает — выступать первым или последним.",
    say: "“Motion for a moderated caucus of 15 minutes, 1 minute per speaker, on the topic of ‘…’.”",
  },
  {
    t: "Немодерируемый кокус",
    en: "Unmoderated caucus",
    d: "Неформальное время: делегаты встают с мест, собираются в блоки с теми, чья позиция близка, и пишут проект резолюции. Обычно не дольше 20 минут; если нужно больше — продлевают моушеном.",
    say: "“Motion for an unmoderated caucus of 20 minutes to write draft resolutions.”",
  },
  {
    t: "Консультация всего комитета",
    en: "Consultation of the whole",
    d: "Свободная дискуссия всех делегатов без списка выступающих и без табличек — чеир не распределяет слово. Автор моушена называет тему и время, обычно не больше 15 минут.",
    say: "“Motion for a consultation of the whole of 15 minutes on the topic of ‘…’.”",
  },
  {
    t: "Голосование",
    en: "Voting",
    d: "Процедурные голосования (за моушены) — только «за» или «против», голосуют все. Голосования по существу (резолюции, поправки) — «за», «против» или «воздержался» (кроме тех, кто «present and voting»). Иногда голосуют поимённо (roll call vote): чеир называет страны по алфавиту. Сколько голосов нужно — по правилам MUN, чаще всего простое большинство.",
  },
];

const POINTS: { t: string; d: string; interrupt: boolean }[] = [
  { t: "Point of Order", d: "Заметил ошибку в процедуре: перепутан порядок в списке спикеров, неверно посчитано голосование.", interrupt: false },
  { t: "Point of Personal Privilege", d: "Что-то мешает участвовать: холодно, не слышно выступающего. Можно прервать речь, если просишь говорить громче.", interrupt: true },
  { t: "Point of Parliamentary Inquiry", d: "Вопрос чеиру о правилах процедуры или любой другой вопрос к чеирам.", interrupt: false },
  { t: "Point of Information", d: "Вопрос к выступающему по его речи. Только если он уступил время вопросам.", interrupt: false },
  { t: "Right of Reply", d: "Если в речи задели честь твоей страны. Разрешает чеир и задаёт время. Ответ на ответ (Right of Reply на Right of Reply) не допускается.", interrupt: false },
];

const PREAMBULATORY = [
  "Affirming", "Alarmed by", "Approving", "Aware of", "Bearing in mind", "Believing", "Confident", "Contemplating", "Convinced", "Declaring",
  "Deeply concerned", "Deeply conscious", "Deeply convinced", "Deeply disturbed", "Deeply regretting", "Desiring", "Emphasizing", "Expecting",
  "Expressing its appreciation", "Expressing its satisfaction", "Fulfilling", "Fully alarmed", "Fully aware", "Fully believing", "Further deploring",
  "Further recalling", "Guided by", "Having adopted", "Having considered", "Having considered further", "Having devoted attention", "Having examined",
  "Having heard", "Having received", "Having studied", "Keeping in mind", "Noting with regret", "Noting with deep concern", "Noting with satisfaction",
  "Noting further", "Noting with approval", "Observing", "Reaffirming", "Realizing", "Recalling", "Recognizing", "Referring", "Seeking",
  "Taking into account", "Taking into consideration", "Taking note", "Viewing with appreciation", "Welcoming",
];

const OPERATIVE = [
  "Accepts", "Affirms", "Approves", "Authorizes", "Calls", "Calls upon", "Condemns", "Confirms", "Congratulates", "Considers", "Declares accordingly",
  "Deplores", "Designates", "Draws the attention", "Emphasizes", "Encourages", "Endorses", "Expresses its appreciation", "Expresses its hope",
  "Further invites", "Further proclaims", "Further reminds", "Further recommends", "Further requests", "Further resolves", "Has resolved", "Notes",
  "Proclaims", "Reaffirms", "Recommends", "Regrets", "Reminds", "Requests", "Solemnly affirms", "Strongly condemns", "Supports", "Takes note of",
  "Transmits", "Trusts",
];

const RESOLUTION_EXAMPLE = `FORUM: United Nations Environment Programme
TOPIC: Reducing plastic pollution in rivers
SPONSORS: [Country A], [Country B]
SIGNATORIES: [Country C], [Country D], [Country E], ...

The United Nations Environment Programme,

Deeply concerned by the growing amount of plastic waste reaching rivers and seas,

Recognizing that many countries lack the facilities to collect and recycle plastic waste,

Bearing in mind the importance of international cooperation and the sharing of technology,

1. Encourages Member States to adopt national plans to reduce single-use plastics;

2. Calls upon developed countries to support waste-collection projects in developing countries through:
   a) technical assistance and the training of specialists;
   b) voluntary funding for local recycling facilities;

3. Requests the Executive Director to report on the progress made at the next session.`;

const SPEECH_TEMPLATE = `Honourable Chairs, distinguished delegates,

[Country] stands [firmly / deeply concerned] on the issue of [topic].
[One strong fact with its source.]
[Country] has already [national action / international commitment].
We propose [solution 1] and [solution 2].
[Country] is ready to work with all delegations that share this vision.
Thank you.`;

const CHECK = [
  "Прочитан study guide комитета, выписаны ключевые вопросы",
  "Готов position paper (если MUN его просит — проверь срок сдачи и формат)",
  "Готова вступительная речь на минуту, отрепетирована с таймером",
  "3–4 идеи решений и список возможных союзников",
  "Знаешь основные моушены, пойнты и как их предложить",
  "Распечатаны или сохранены офлайн: позиция, источники, список вводных и действующих фраз",
  "Деловой стиль одежды, блокнот, ручка, заряженный телефон",
];

const MATERIALS: { file: string; title: string; about: string; size: string; credit: string }[] = [
  { file: "/muns/docs/mun-guide.pdf", title: "MUN Guide", about: "14 слайдов: перекличка, GSL, моушены, кокусы, уступка времени, пойнты, резолюция, фразы, поправки.", size: "PDF · 0,9 МБ", credit: "Автор: cheche" },
  { file: "/muns/docs/how-to-write-a-position-paper.pdf", title: "How to Write a Position Paper", about: "Четыре части position paper с примерами на теме торговли людьми.", size: "PDF · 0,2 МБ", credit: "По статье Best Delegate (ссылка в документе)" },
  { file: "/muns/docs/sample-position-paper.pdf", title: "Sample Position Paper", about: "Пример: Япония, кибертерроризм — шапка, проблема, позиция, предложения, сноски.", size: "PDF · 0,1 МБ", credit: "Пример из материалов делегатов" },
];

function H2({ id, kicker, children }: { id: string; kicker: string; children: React.ReactNode }) {
  return (
    <header id={id} className="mt-16 scroll-mt-28">
      <p className="mun-code" style={{ color: "var(--mun-gold)" }}>{kicker}</p>
      <h2 className={`${serif} mt-1 text-3xl font-semibold sm:text-4xl`}>{children}</h2>
    </header>
  );
}

function Phrases({ list }: { list: string[] }) {
  return (
    <ul className="mt-4 flex flex-wrap gap-1.5" translate="no">
      {list.map((p) => (
        <li key={p} className="border px-2.5 py-1 text-sm" style={{ ...line, background: "var(--mun-surface)" }}>{p}</li>
      ))}
    </ul>
  );
}

export default function GuidePage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <p className="text-xs font-bold uppercase tracking-[0.2em]" style={{ color: "var(--mun-gold)" }}>Гайд для делегатов</p>
      <h1 className={`${serif} mt-2 text-4xl font-semibold leading-tight sm:text-5xl`}>Первый MUN без паники</h1>
      <p className="mt-4 text-lg" style={muted}>
        Model United Nations (MUN) — образовательная модель работы органов ООН. Участники в роли делегатов представляют государства в комитетах, отстаивают их официальную позицию, ведут переговоры и по правилам процедуры принимают резолюции. Ниже — всё по шагам: от подготовки и position paper до голосования. Оригинальные материалы, на которых основан гайд, — в конце страницы.
      </p>

      <nav aria-label="Разделы гайда" className="mt-6 flex flex-wrap gap-1.5">
        {TOC.map(([id, t]) => (
          <a key={id} href={`#${id}`} className="mun-link border px-3 py-1.5 text-sm font-semibold" style={line}>{t}</a>
        ))}
      </nav>

      <dl className="mt-10 grid gap-3 sm:grid-cols-2">
        {ROLES.map(([t, d]) => (
          <div key={t} className="border p-4" style={line}>
            <dt className="font-semibold">{t}</dt>
            <dd className="mt-1 text-sm" style={muted}>{d}</dd>
          </div>
        ))}
      </dl>

      <H2 id="prep" kicker="За неделю до конференции">Подготовка по шагам</H2>
      <ol className="mt-5 space-y-3">
        {PREP.map(([t, d], i) => (
          <li key={t} className="flex gap-4 border p-4" style={{ ...line, background: "var(--mun-surface)" }}>
            <span className={`${serif} flex h-9 w-9 shrink-0 items-center justify-center text-lg font-semibold`} style={{ background: "var(--mun-gold)", color: "var(--mun-on-gold)" }}>{i + 1}</span>
            <div>
              <h3 className="font-semibold">{t}</h3>
              <p className="mt-1 text-sm" style={muted}>{d}</p>
            </div>
          </li>
        ))}
      </ol>

      <H2 id="paper" kicker="Position paper">Позиция страны на 1–2 страницах</H2>
      <p className="mt-4" style={muted}>
        Position paper — короткий документ о том, как твоя страна видит проблему и что предлагает. Чеиры читают его до конференции и по нему понимают, насколько ты готов; на многих MUN за него есть отдельная награда. А для тебя это шпаргалка: на заседании ты опираешься на свои же факты, позицию и предложения.
      </p>

      <h3 className="mt-8 text-xl font-semibold">Из чего состоит</h3>
      <ol className="mt-4 space-y-4">
        {PAPER_PARTS.map((p, i) => (
          <li key={p.en} className="border" style={{ ...line, background: "var(--mun-surface)" }}>
            <div className="flex items-baseline gap-3 border-b px-4 py-3" style={line}>
              <span className={`${serif} text-2xl font-semibold`} style={{ color: "var(--mun-gold)" }}>{i + 1}</span>
              <h4 className="font-semibold">{p.t} <span className="mun-code ml-1" style={{ color: "var(--mun-faint)" }} translate="no">{p.en}</span></h4>
            </div>
            <div className="space-y-3 p-4 text-sm">
              <p>{p.what}</p>
              <ul className="space-y-1" style={muted}>
                {p.ask.map((q) => <li key={q} className="flex gap-2"><span aria-hidden style={{ color: "var(--mun-gold)" }}>—</span>{q}</li>)}
              </ul>
              <p className="border-l-[3px] py-1 pl-3 italic" style={{ borderColor: "var(--mun-gold)" }} translate="no">{p.ex}</p>
            </div>
          </li>
        ))}
      </ol>

      <h3 className="mt-8 text-xl font-semibold">Где искать позицию страны</h3>
      <ul className="mt-3 space-y-2 text-sm">
        {FIND_POLICY.map(([t, d]) => <li key={t} className="flex gap-2"><I.Check size={18} color="var(--mun-green)" /><span><b translate="no">{t}</b> <span style={muted}>— {d}</span></span></li>)}
      </ul>

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        <div className="border p-4" style={line}>
          <h3 className="font-semibold">Как писать</h3>
          <ul className="mt-2 space-y-2 text-sm" style={muted}>{PAPER_STYLE.map((s) => <li key={s}>{s}</li>)}</ul>
        </div>
        <div className="border p-4" style={line}>
          <h3 className="font-semibold">Частые ошибки</h3>
          <ul className="mt-2 space-y-2 text-sm" style={muted}>{PAPER_MISTAKES.map((s) => <li key={s}>{s}</li>)}</ul>
        </div>
      </div>

      <h3 className="mt-8 text-xl font-semibold">Разбор примера: Япония, кибертерроризм</h3>
      <p className="mt-2 text-sm" style={muted}>Пример из материалов ниже. Что в нём сделано хорошо и что можно усилить:</p>
      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        <div className="border-l-[3px] p-4" style={{ borderColor: "var(--mun-green)", background: "var(--mun-surface)" }}>
          <p className="mun-code" style={{ color: "var(--mun-green)" }}>Хорошо</p>
          <ul className="mt-2 space-y-2 text-sm">{SAMPLE_REVIEW.good.map((s) => <li key={s}>{s}</li>)}</ul>
        </div>
        <div className="border-l-[3px] p-4" style={{ borderColor: "var(--mun-red)", background: "var(--mun-surface)" }}>
          <p className="mun-code" style={{ color: "var(--mun-red)" }}>Можно усилить</p>
          <ul className="mt-2 space-y-2 text-sm">{SAMPLE_REVIEW.better.map((s) => <li key={s}>{s}</li>)}</ul>
        </div>
      </div>
      <a href="/muns/docs/sample-position-paper.pdf" target="_blank" rel="noopener" className="mun-btn mun-btn-sec mt-4">
        <I.FileDoc size={16} /> Открыть пример целиком
      </a>

      <h3 className="mt-8 text-xl font-semibold">Шаблон</h3>
      <p className="mt-2 text-sm" style={muted}>Скопируй, замени скобки своим текстом. Position paper обычно пишут на языке комитета.</p>
      <CopyBlock title="position paper · template" text={PAPER_TEMPLATE} />

      <h3 className="mt-8 text-xl font-semibold">Перед отправкой</h3>
      <ul className="mt-3 space-y-2">
        {[
          "Есть все четыре части и шапка",
          "Позиция — страны, а не моя",
          "У каждого предложения есть исполнитель, деньги и способ проверки",
          "У каждой цифры есть сноска на надёжный источник",
          "Объём и формат — как требует MUN, отправлено до дедлайна",
        ].map((c) => <li key={c} className="flex gap-2"><I.Check size={18} color="var(--mun-green)" /> <span>{c}</span></li>)}
      </ul>
      <Link href={`/assistant?q=${encodeURIComponent("Помоги подготовить position paper для MUN: как найти позицию моей страны и построить предложения? Не пиши текст за меня — объясни шаги и проверь мой план.")}`} className="mt-5 mun-btn mun-btn-sec">
        <I.Spark size={16} /> Разобрать свой план с Юни
      </Link>

      <H2 id="session" kicker="Процедура">Как проходит заседание</H2>
      <ol className="mt-5 space-y-4">
        {SESSION.map((s, i) => (
          <li key={s.en} className="flex gap-4 border p-4" style={{ ...line, background: "var(--mun-surface)" }}>
            <span className={`${serif} flex h-9 w-9 shrink-0 items-center justify-center text-lg font-semibold`} style={{ background: "var(--mun-gold)", color: "var(--mun-on-gold)" }}>{i + 1}</span>
            <div className="min-w-0">
              <h3 className="font-semibold">{s.t} <span className="mun-code ml-1" style={{ color: "var(--mun-faint)" }} translate="no">{s.en}</span></h3>
              <p className="mt-1 text-sm" style={muted}>{s.d}</p>
              {s.say && <p className="mt-2 border-l-[3px] pl-3 text-sm italic" style={{ borderColor: "var(--mun-gold)" }} translate="no">{s.say}</p>}
            </div>
          </li>
        ))}
      </ol>

      <H2 id="points" kicker="Когда можно встать с места">Пойнты и право на ответ</H2>
      <dl className="mt-5 grid gap-3 sm:grid-cols-2">
        {POINTS.map((p) => (
          <div key={p.t} className="border p-4" style={line}>
            <dt className="flex flex-wrap items-center gap-2 font-semibold" style={{ color: "var(--mun-gold-2)" }}>
              <span translate="no">{p.t}</span>
              {p.interrupt && <span className="mun-stamp" style={{ color: "var(--mun-red)" }}>Можно перебить</span>}
            </dt>
            <dd className="mt-1 text-sm" style={muted}>{p.d}</dd>
          </div>
        ))}
      </dl>

      <H2 id="resolution" kicker="Итог работы комитета">Резолюция</H2>
      <p className="mt-4" style={muted}>
        Резолюция — официальный документ комитета: какие проблемы он видит и что предлагает сделать. Её пишут блоком союзников в немодерируемом кокусе, потом вносят моушеном, обсуждают, правят поправками и голосуют. Формат строгий.
      </p>
      <dl className="mt-5 grid gap-3 sm:grid-cols-2">
        {([
          ["Шапка", "Комитет (forum), тема, авторы и подписавшиеся."],
          ["Авторы (sponsors)", "2–3 страны, которые написали текст и защищают его."],
          ["Подписавшиеся (signatories)", "Страны, которые хотят, чтобы резолюцию обсудили, — обычно нужна примерно четверть комитета. Подписать — не значит поддержать: подписавший может проголосовать против."],
          ["Две части текста", "Вводная — почему (preambulatory clauses). Действующая — что сделать (operative clauses)."],
        ] as [string, string][]).map(([t, d]) => (
          <div key={t} className="border p-4" style={line}>
            <dt className="font-semibold">{t}</dt>
            <dd className="mt-1 text-sm" style={muted}>{d}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="border-t-[3px] p-4" style={{ borderColor: "var(--mun-gold)", background: "var(--mun-surface)" }}>
          <p className="mun-code" style={{ color: "var(--mun-gold)" }}>Тип 1 · вводные</p>
          <h3 className="mt-1 text-lg font-semibold">Зачем нужны вводные фразы</h3>
          <p className="mt-2 text-sm" style={muted}>
            Объясняют, почему комитет вообще принимает резолюцию: контекст, предыстория, прошлые решения ООН, тревожные факты, принципы. Ничего не требуют и ни к чему не обязывают — готовят почву для действий. С ними резолюция звучит обоснованно, а не как список пожеланий.
          </p>
          <p className="mt-3 text-sm"><b>Как писать:</b> первые слова — курсивом, клауза не нумеруется и заканчивается запятой.</p>
        </div>
        <div className="border-t-[3px] p-4" style={{ borderColor: "var(--mun-red)", background: "var(--mun-surface)" }}>
          <p className="mun-code" style={{ color: "var(--mun-red)" }}>Тип 2 · действующие</p>
          <h3 className="mt-1 text-lg font-semibold">Зачем нужны действующие фразы</h3>
          <p className="mt-2 text-sm" style={muted}>
            Главная часть резолюции: конкретные действия и рекомендации — кто, что и как делает. Именно их обсуждают, меняют поправками и за них голосуют. Глагол задаёт силу: «Encourages» мягко просит, «Calls upon» настойчиво призывает, «Strongly condemns» резко осуждает — выбирай по позиции страны.
          </p>
          <p className="mt-3 text-sm"><b>Как писать:</b> клаузы нумеруются, первое слово подчёркнуто, в конце — точка с запятой, в последней — точка; подпункты — a), b).</p>
        </div>
      </div>

      <h3 className="mt-8 text-xl font-semibold">Пример резолюции</h3>
      <p className="mt-2 text-sm" style={muted}>Короткий учебный пример: сначала шапка, потом три вводные клаузы с запятой, потом три действующие с номерами.</p>
      <CopyBlock title="draft resolution · example" text={RESOLUTION_EXAMPLE} />

      <H2 id="phrases" kicker="Словарь резолюции">Вводные и действующие фразы</H2>
      <h3 className="mt-6 text-lg font-semibold">Вводные <span className="mun-code ml-1" style={{ color: "var(--mun-faint)" }} translate="no">Preambulatory phrases · {PREAMBULATORY.length}</span></h3>
      <p className="mt-1 text-sm" style={muted}>Причастия и прилагательные: «Recalling…», «Deeply concerned by…», «Noting with regret…».</p>
      <Phrases list={PREAMBULATORY} />
      <h3 className="mt-8 text-lg font-semibold">Действующие <span className="mun-code ml-1" style={{ color: "var(--mun-faint)" }} translate="no">Operative phrases · {OPERATIVE.length}</span></h3>
      <p className="mt-1 text-sm" style={muted}>Глаголы в настоящем времени: «Encourages…», «Requests…», «Strongly condemns…».</p>
      <Phrases list={OPERATIVE} />

      <H2 id="amendments" kicker="Правка проекта">Поправки</H2>
      <p className="mt-4" style={muted}>
        Поправка — предложение изменить проект резолюции во время заседания: добавить, удалить или изменить действующую клаузу, чтобы усилить документ. Вводные клаузы поправками обычно не меняют.
      </p>
      <dl className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="border p-4" style={line}>
          <dt className="font-semibold" translate="no">Friendly</dt>
          <dd className="mt-1 text-sm" style={muted}>Дружественная: все авторы резолюции согласны — поправка сразу становится частью текста, без голосования.</dd>
        </div>
        <div className="border p-4" style={line}>
          <dt className="font-semibold" translate="no">Unfriendly</dt>
          <dd className="mt-1 text-sm" style={muted}>Недружественная: авторы не согласны — её обсуждают (речи «за» и «против») и ставят на голосование.</dd>
        </div>
      </dl>

      <H2 id="speech" kicker="60 секунд">Вступительная речь</H2>
      <p className="mt-4" style={muted}>
        Минута — это примерно 120–150 слов. Обращение, позиция одной фразой, один сильный факт, что страна уже делает, 1–2 предложения и призыв к сотрудничеству. Говори медленнее, чем кажется нужным, и смотри на зал, а не в лист.
      </p>
      <CopyBlock title="opening speech · template" text={SPEECH_TEMPLATE} />

      <H2 id="checklist" kicker="Накануне">Чек-лист перед MUN</H2>
      <ul className="mt-4 space-y-2">
        {CHECK.map((c) => <li key={c} className="flex gap-2"><I.Check size={18} color="var(--mun-green)" /> <span>{c}</span></li>)}
      </ul>

      <h3 className="mt-10 text-xl font-semibold">Награды</h3>
      <p className="mt-2" style={muted}>
        Чаще всего: Best Delegate, Outstanding Delegate, Honorable Mention, иногда — Best Position Paper. Чеиры смотрят на содержание выступлений, дипломатию, умение договариваться и вклад в резолюцию, а не на громкость.
      </p>

      <H2 id="materials" kicker="В оригинале">Материалы для чтения</H2>
      <p className="mt-4 text-sm" style={muted}>Документы, на которых основан этот гайд, — как есть, на английском. Открываются в браузере, можно скачать.</p>
      <ul className="mt-5 grid gap-3">
        {MATERIALS.map((m) => (
          <li key={m.file} className="flex flex-col gap-3 border p-4 sm:flex-row sm:items-center sm:justify-between" style={{ ...line, background: "var(--mun-surface)" }}>
            <div className="min-w-0">
              <p className="font-semibold" translate="no">{m.title}</p>
              <p className="mt-1 text-sm" style={muted}>{m.about}</p>
              <p className="mun-code mt-1.5" style={{ color: "var(--mun-faint)" }}>{m.size} · {m.credit}</p>
            </div>
            <div className="flex shrink-0 gap-2">
              <a href={m.file} target="_blank" rel="noopener" className="mun-btn mun-btn-pri"><I.External size={16} /> Открыть</a>
              <a href={m.file} download className="mun-btn mun-btn-sec">Скачать</a>
            </div>
          </li>
        ))}
      </ul>

      <div className="mt-12 border p-6" style={{ borderColor: "var(--mun-line)", background: "var(--mun-surface)" }}>
        <h2 className={`${serif} text-2xl font-semibold`}>MUN и поступление</h2>
        <p className="mt-2 text-sm" style={muted}>
          Участие в MUN — сильная активность для заявки (в Common App — раздел Debate/Speech): покажи роль, комитет, награду и чему научился. Добавь MUN в «Активности» UniHelper — оценим описание по образцу Common App, а подтверждённое участие попадёт в портфолио.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href="/activities" className="mun-btn mun-btn-pri">Добавить в активности</Link>
          <Link href="/muns" className="mun-btn mun-btn-sec">Найти MUN</Link>
        </div>
      </div>
    </div>
  );
}
