"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import * as I from "@/components/icons";
import EmptyState from "@/components/ui/EmptyState";
import PageHeader from "@/components/ui/PageHeader";
import { useStore } from "@/lib/clientStore";
import { fmtOf } from "@/lib/format";
import { deckSummary, flashStreak, studyDay, type Deck } from "@/lib/flashcards";
import { useDecks } from "@/components/flashcards/useDecks";

/** Колода для первого шага новичка. */
const STARTER = "b-ielts-awl";

/** Флеш-карточки: что повторить сегодня, колоды, серия и календарь занятий за 12 недель. */
export default function FlashcardsPage() {
  const store = useStore();
  const { builtin, lessons, mine } = useDecks();
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => setNow(new Date()), []);
  const progress = useMemo(() => store?.flash ?? {}, [store?.flash]);
  const days = useMemo(() => store?.flashDays ?? {}, [store?.flashDays]);

  if (!store || !now) return <div className="card h-64 animate-pulse" aria-busy />;
  const today = days[studyDay(now)];
  const streak = flashStreak(days, now);
  const all = [...builtin, ...lessons, ...mine];
  const summaries = new Map(all.map((d) => [d.id, deckSummary(d, progress, today, now)]));
  const dueTotal = [...summaries.values()].reduce((a, s) => a + s.due, 0);
  // Новичок — ещё ни одной оценённой карточки: вместо пустой статистики — один понятный первый шаг.
  const fresh = Object.keys(progress).length === 0;
  const starter = builtin.find((d) => d.id === STARTER) ?? builtin[0];
  const mostDue = [...all].sort((a, b) => summaries.get(b.id)!.due - summaries.get(a.id)!.due)[0];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Флеш-карточки"
        lead="Слова, связки и формулы для IELTS и SAT. Карточки возвращаются по расписанию повторений: что знаешь — реже, что забываешь — чаще. Четыре вида вопросов: перевернуть, обратная сторона, выбор из четырёх и «впиши слово»."
      />

      {fresh && starter ? (
        <section className="card flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-5">
          <span className="flex h-14 w-14 flex-none items-center justify-center rounded-2xl bg-primary-soft text-primary"><I.Cards size={26} /></span>
          <div className="min-w-0 flex-1">
            <h2 className="m-0 text-xl font-extrabold">С чего начать</h2>
            <p className="mt-1 text-[15px] leading-relaxed text-body">{`«${starter.title}» — ${starter.newPerDay} новых слов на сегодня: значение, пример и перевод. Дальше карточки сами вернутся, когда их пора повторить.`}</p>
          </div>
          <Link href={`/flashcards/${starter.id}`} className="btn-primary self-start sm:self-center">{`Начать с IELTS-лексики (${starter.newPerDay} слов)`}</Link>
        </section>
      ) : (
        <section className="card flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-5">
          <span className={`flex h-14 w-14 flex-none items-center justify-center rounded-2xl ${dueTotal ? "bg-primary-soft text-primary" : "bg-green-soft text-green"}`}>{dueTotal ? <I.Flip size={24} /> : <I.Check size={24} />}</span>
          <div className="min-w-0 flex-1">
            <h2 className="m-0 text-xl font-extrabold">{dueTotal ? `Слова к повторению: ${dueTotal}` : "Слова на сегодня повторены"}</h2>
            <p className="mt-1 text-sm text-body">
              {dueTotal && mostDue ? `Больше всего — в колоде «${mostDue.title}».` : "Новые карточки и повторения появятся завтра. Регулярность важнее объёма."}
            </p>
          </div>
          {dueTotal > 0 && mostDue && <Link href={`/flashcards/${mostDue.id}`} className="btn-primary self-start sm:self-center">Повторить</Link>}
        </section>
      )}

      <DeckGroup title="Готовые колоды" decks={builtin} summaries={summaries} />
      {lessons.length > 0 && <DeckGroup title="Карточки уроков" decks={lessons} summaries={summaries} />}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="m-0 text-xl font-extrabold">Мои колоды</h2>
          {mine.length > 0 && <Link href="/flashcards/new" className="btn-primary py-2.5 text-sm"><I.Plus size={18} /> Новая колода</Link>}
        </div>
        {mine.length ? (
          <DeckGrid decks={mine} summaries={summaries} own />
        ) : (
          <EmptyState
            icon={<I.Cards size={20} />}
            title="Своих колод пока нет"
            text="Создай колоду вручную, вставь список «термин — значение» или попроси ИИ собрать карточки по теме или по твоему конспекту."
            action={<Link href="/flashcards/new" className="btn-primary px-4 py-2.5 text-sm"><I.Plus size={18} /> Новая колода</Link>}
          />
        )}
      </section>

      {!fresh && <Activity days={days} now={now} today={today?.n ?? 0} streak={streak} />}

      <Link href="/lessons/review" className="card flex items-center justify-between gap-3 hover:border-primary">
        <span className="min-w-0">
          <span className="block font-extrabold">Повторение ошибок</span>
          <span className="text-sm text-body">Вопросы, где ты ошибся в моках и уроках, — отдельные карточки по тому же расписанию.</span>
        </span>
        <I.ChevronRight size={20} className="flex-none text-muted" />
      </Link>
    </div>
  );
}

type Summary = ReturnType<typeof deckSummary>;

function DeckGroup({ title, decks, summaries }: { title: string; decks: Deck[]; summaries: Map<string, Summary> }) {
  return (
    <section className="space-y-3">
      <h2 className="m-0 text-xl font-extrabold">{title}</h2>
      <DeckGrid decks={decks} summaries={summaries} />
    </section>
  );
}

function DeckGrid({ decks, summaries, own }: { decks: Deck[]; summaries: Map<string, Summary>; own?: boolean }) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {decks.map((d) => {
        const s = summaries.get(d.id)!;
        const pct = s.total ? Math.round((s.seen / s.total) * 100) : 0;
        const ready = s.due + s.new > 0;
        return (
          <Link key={d.id} href={`/flashcards/${d.id}`} className="card lift flex flex-col gap-3 hover:border-primary">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  {d.topic && <span className="pill bg-line-3 text-muted">{d.topic}</span>}
                  {d.source === "ai" && <span className="pill bg-orange-soft text-orange-ink-2">собрано ИИ</span>}
                </div>
                <h3 className="mt-2 text-lg font-extrabold leading-snug" translate={own ? "no" : undefined}>{d.title}</h3>
                {d.description && <p className="mt-0.5 text-sm text-body" translate={own ? "no" : undefined}>{d.description}</p>}
              </div>
              <I.Cards size={22} className="flex-none text-primary" />
            </div>
            <div className="mt-auto flex items-end gap-3">
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                  <span>{`К повторению: ${s.due}`}</span>
                  <span>{`Новых сегодня: ${s.new}`}</span>
                  <span className="text-muted">{`Изучено ${fmtOf(s.seen, s.total)}`}</span>
                </div>
                <div className="h-[6px] rounded-full bg-line-2" aria-hidden><div className="h-[6px] rounded-full bg-primary" style={{ width: `${pct}%` }} /></div>
              </div>
              <span className={`${ready ? "btn-primary" : "btn-secondary"} flex-none px-4 py-2 text-sm`}>{ready ? "Учить" : "Открыть"}</span>
            </div>
          </Link>
        );
      })}
    </div>
  );
}

/** Занятия: сегодня, серия и календарь за 12 недель (цвет — сколько карточек повторено в день). */
function Activity({ days, now, today, streak }: { days: Record<string, { n: number }>; now: Date; today: number; streak: number }) {
  const DAY = 86_400_000;
  const todayIdx = (new Date(now.getTime() + 5 * 3_600_000).getUTCDay() + 6) % 7; // пн = 0
  const start = now.getTime() - (11 * 7 + todayIdx) * DAY;
  const cells = Array.from({ length: 12 * 7 }, (_, i) => {
    const t = start + i * DAY;
    const d = studyDay(new Date(t));
    return { d, n: t > now.getTime() ? -1 : days[d]?.n ?? 0 };
  });
  const tone = (n: number) => (n < 0 ? "bg-transparent" : n === 0 ? "bg-line-2" : n < 10 ? "bg-primary-soft-2" : n < 30 ? "bg-primary-mid" : "bg-primary");
  const total = cells.reduce((a, c) => a + Math.max(c.n, 0), 0);
  return (
    <section className="card">
      <h2 className="m-0 text-xl font-extrabold">Занятия</h2>
      <div className="mt-3 flex flex-col gap-4 lg:flex-row lg:items-center lg:gap-10">
      <dl className="grid grid-cols-3 gap-2 lg:w-[480px] lg:flex-none">
        <Stat label="Сегодня" value={String(today)} note="карточек повторено" />
        <Stat label="Серия" value={String(streak)} note={streak === 1 ? "день подряд" : "дней подряд"} icon={<I.Flame size={18} className="text-orange" />} />
        <Stat label="12 недель" value={String(total)} note="карточек всего" />
      </dl>
      <div className="min-w-0 overflow-x-auto pb-1">
        <div className="grid w-max auto-cols-max grid-flow-col grid-rows-7 gap-[3px]" role="img" aria-label={`Занятия за 12 недель: ${total} карточек`}>
          {cells.map((c) => <span key={c.d} title={c.n >= 0 ? `${c.d}: ${c.n}` : undefined} className={`h-3.5 w-3.5 rounded-[4px] sm:h-4 sm:w-4 ${tone(c.n)}`} />)}
        </div>
      </div>
      </div>
    </section>
  );
}

function Stat({ label, value, note, icon }: { label: string; value: string; note: string; icon?: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-2xl bg-line-3 px-3 py-2.5">
      <dt className="text-xs font-extrabold uppercase tracking-[0.06em] text-muted">{label}</dt>
      <dd className="mt-0.5 flex items-center gap-1.5 text-2xl font-extrabold tabular-nums">{value}{icon}</dd>
      <dd className="text-xs leading-snug text-muted">{note}</dd>
    </div>
  );
}
