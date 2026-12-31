import type { Metadata } from "next";
import Link from "next/link";
import * as I from "@/components/icons";

export const metadata: Metadata = { title: "Гайд для делегатов", description: "Первый Model UN: как устроено заседание, моушены и кокусы, как написать position paper, что взять с собой и как MUN помогает при поступлении." };

const serif = "font-[family-name:var(--font-mag)]";

const FLOW: [string, string][] = [
  ["Перекличка (roll call)", "Чеир называет страны. «Present» — делегат на месте и может воздержаться при голосовании; «Present and voting» — на месте и обязательно голосует «за» или «против». По перекличке считают кворум и сколько голосов нужно для решения."],
  ["Общий список выступающих", "General Speakers’ List: делегаты по очереди произносят речи о позиции своей страны, обычно по 60–90 секунд. Оставшееся время можно уступить (yield) чеиру, другому делегату или вопросам."],
  ["Моушены", "Предложения изменить ход заседания: открыть кокус, продлить его, закрыть дебаты, сделать перерыв. Моушен предлагает делегат, остальные голосуют. Сначала рассматривают самые «разрушительные» — те, что сильнее меняют ход работы."],
  ["Модерируемый кокус", "Обсуждение узкой темы под контролем чеира: общее время, время на одного выступающего и тема задаются в моушене. Хороший момент, чтобы заметно выступить коротко и по делу."],
  ["Немодерируемый кокус", "Свободное время: делегаты ходят по залу, договариваются, собирают блоки союзников и пишут проекты резолюций. Здесь решается большая часть работы."],
  ["Проекты резолюций", "Документ с вводной (почему) и действующей (что сделать) частями. Нужны авторы и подписавшиеся страны. Затем — поправки: дружественные (с согласия авторов) и недружественные (через голосование)."],
  ["Голосование", "Закрываются дебаты, проекты резолюций ставят на голосование. Для принятия обычно нужно простое большинство присутствующих; для процедурных вопросов — по правилам конкретного MUN."],
];

const PAPER: [string, string][] = [
  ["Вступление", "Какая страна, какой комитет и какая повестка — одной-двумя фразами."],
  ["Суть проблемы", "Кратко: что происходит, почему это важно, какие решения ООН уже были (резолюции, конвенции)."],
  ["Позиция страны", "Что страна уже делала и заявляла: официальные заявления МИД, голосования в ООН, участие в договорах. Только проверяемые факты."],
  ["Предложения", "2–4 конкретных решения, которые страна поддержит: кто делает, на какие средства, как проверить результат."],
  ["Источники", "Официальные сайты ООН и агентств, сайты правительств, study guide комитета. Без Википедии в списке источников."],
];

const CHECK = [
  "Прочитан study guide комитета, выписаны ключевые вопросы",
  "Готов position paper (если MUN его просит — проверь срок сдачи)",
  "Готова вступительная речь на минуту",
  "3–4 идеи решений и понимание, кто может быть союзником",
  "Знаешь основные моушены и как их предложить",
  "Деловой стиль одежды, блокнот, ручка, заряженный телефон",
];

const POINTS: [string, string][] = [
  ["Point of personal privilege", "Что-то мешает лично: не слышно, душно. Можно прервать выступающего."],
  ["Point of order", "Чеир или делегат нарушил правила процедуры."],
  ["Point of parliamentary inquiry", "Вопрос чеиру о правилах: «Можно ли сейчас предложить моушен…»"],
  ["Right of reply", "Ответ, если честь страны задели в чужой речи; предоставляет чеир."],
];

export default function GuidePage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <p className="text-xs font-bold uppercase tracking-[0.2em]" style={{ color: "var(--mun-gold)" }}>Гайд для делегатов</p>
      <h1 className={`${serif} mt-2 text-4xl font-semibold leading-tight sm:text-5xl`}>Первый MUN без паники</h1>
      <p className="mt-4 text-lg" style={{ color: "var(--mun-muted)" }}>
        Model United Nations — игра в заседания ООН. Ты представляешь страну в комитете, защищаешь её позицию, ищешь союзников и вместе с ними пишешь резолюцию. Правила процедуры у каждого MUN немного свои — перед заседанием прочитай правила своей конференции.
      </p>

      <h2 className={`${serif} mt-12 text-3xl font-semibold`}>Как проходит заседание</h2>
      <ol className="mt-5 space-y-4">
        {FLOW.map(([t, d], i) => (
          <li key={t} className="flex gap-4 border p-4" style={{ borderColor: "var(--mun-line-2)", background: "var(--mun-surface)" }}>
            <span className={`${serif} flex h-9 w-9 shrink-0 items-center justify-center text-lg font-semibold`} style={{ background: "var(--mun-gold)", color: "var(--mun-on-gold)" }}>{i + 1}</span>
            <div>
              <h3 className="font-semibold">{t}</h3>
              <p className="mt-1 text-sm" style={{ color: "var(--mun-muted)" }}>{d}</p>
            </div>
          </li>
        ))}
      </ol>

      <h2 className={`${serif} mt-12 text-3xl font-semibold`}>Пойнты: когда можно перебить</h2>
      <dl className="mt-5 grid gap-3 sm:grid-cols-2">
        {POINTS.map(([t, d]) => (
          <div key={t} className="border p-4" style={{ borderColor: "var(--mun-line-2)" }}>
            <dt className="font-semibold" style={{ color: "var(--mun-gold-2)" }} translate="no">{t}</dt>
            <dd className="mt-1 text-sm" style={{ color: "var(--mun-muted)" }}>{d}</dd>
          </div>
        ))}
      </dl>

      <h2 className={`${serif} mt-12 text-3xl font-semibold`}>Position paper за вечер</h2>
      <p className="mt-3" style={{ color: "var(--mun-muted)" }}>Обычно 1–2 страницы. Пиши от лица страны, а не своё мнение: «Республика Корея считает…».</p>
      <ol className="mt-4 space-y-2">
        {PAPER.map(([t, d], i) => (
          <li key={t} className="flex gap-3"><span className="font-bold" style={{ color: "var(--mun-gold)" }}>{i + 1}.</span><span><b>{t}.</b> <span style={{ color: "var(--mun-muted)" }}>{d}</span></span></li>
        ))}
      </ol>
      <Link href={`/assistant?q=${encodeURIComponent("Помоги составить план position paper для MUN: как исследовать позицию страны и построить предложения? Не пиши текст за меня — объясни шаги.")}`} className="mt-5 mun-btn mun-btn-sec">
        <I.Spark size={16} /> Разобрать план с Юни
      </Link>

      <h2 className={`${serif} mt-12 text-3xl font-semibold`}>Чек-лист перед MUN</h2>
      <ul className="mt-4 space-y-2">
        {CHECK.map((c) => <li key={c} className="flex gap-2"><I.Check size={18} color="var(--mun-green)" /> <span>{c}</span></li>)}
      </ul>

      <h2 className={`${serif} mt-12 text-3xl font-semibold`}>Награды</h2>
      <p className="mt-3" style={{ color: "var(--mun-muted)" }}>
        Чаще всего: Best Delegate, Outstanding Delegate, Honorable Mention, иногда — Best Position Paper. Чеиры смотрят на содержание выступлений, дипломатию, умение договариваться и вклад в резолюцию, а не на громкость.
      </p>

      <div className="mt-12 border p-6" style={{ borderColor: "var(--mun-line)", background: "var(--mun-surface)" }}>
        <h2 className={`${serif} text-2xl font-semibold`}>MUN и поступление</h2>
        <p className="mt-2 text-sm" style={{ color: "var(--mun-muted)" }}>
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
