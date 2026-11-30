"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import * as I from "@/components/icons";
import { useStore } from "@/lib/clientStore";
import { deckSummary, flashStreak, studyDay, type Deck } from "@/lib/flashcards";
import { useDecks } from "@/components/flashcards/useDecks";

/** Флеш-карточки: колоды, сколько сегодня к повторению, серия и календарь занятий за 12 недель. */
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
  const summaries = new Map([...builtin, ...lessons, ...mine].map((d) => [d.id, deckSummary(d, progress, today, now)]));
  const dueTotal = [...summaries.values()].reduce((a, s) => a + s.due, 0);

  return (
    <div className="space-y-6">
      <section>
        <div className="eyebrow">КАРТОЧКИ</div>
        <h1 className="mt-3 text-[28px] font-extrabold leading-tight tracking-tight sm:text-[42px]">Флеш-карточки</h1>
        <p className="mt-2 max-w-[720px] text-body">
          Слова, связки и формулы для IELTS и SAT. Карточки возвращаются по расписанию FSRS: что знаешь — реже, что забываешь — чаще.
          Четыре вида вопросов: перевернуть, обратная сторона, выбор из четырёх и «впиши слово».
        </p>
      </section>

      <section className="grid grid-cols-3 gap-2 sm:gap-3">
        <Stat label="Сегодня" value={String(today?.n ?? 0)} note="карточек повторено" />
        <Stat label="К повторению" value={String(dueTotal)} note="во всех колодах" />
        <Stat label="Серия" value={String(streak)} note={streak === 1 ? "день подряд" : "дней подряд"} icon={<I.Flame size={18} className="text-orange" />} />
      </section>

      <Heatmap days={days} now={now} />

      <DeckGroup title="Готовые колоды" decks={builtin} summaries={summaries} />
      {lessons.length > 0 && <DeckGroup title="Карточки уроков" decks={lessons} summaries={summaries} />}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="m-0 text-xl font-extrabold">Мои колоды</h2>
          <Link href="/flashcards/new" className="btn-primary py-2.5 text-sm">Новая колода</Link>
        </div>
        {mine.length ? (
          <DeckGrid decks={mine} summaries={summaries} own />
        ) : (
          <p className="card text-sm text-body">
            Своих колод пока нет. Создай колоду вручную, вставь список «термин — значение» или попроси ИИ собрать карточки по теме или по твоему конспекту.
          </p>
        )}
      </section>

      <Link href="/lessons/review" className="card flex items-center justify-between gap-3 hover:border-primary">
        <span>
          <span className="block font-extrabold">Повторение ошибок</span>
          <span className="text-sm text-body">Вопросы, где ты ошибся в моках и уроках, — отдельные карточки по тому же расписанию.</span>
        </span>
        <span className="text-primary">→</span>
      </Link>
    </div>
  );
}

function Stat({ label, value, note, icon }: { label: string; value: string; note: string; icon?: React.ReactNode }) {
  return (
    <div className="card px-3 py-3 sm:px-6 sm:py-4">
      <div className="lbl truncate text-[10px] sm:text-xs">{label.toUpperCase()}</div>
      <div className="mt-1 flex items-center gap-1.5 text-2xl font-extrabold tabular-nums sm:text-3xl">{value}{icon}</div>
      <div className="text-xs leading-snug text-muted sm:text-sm">{note}</div>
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
        return (
          <Link key={d.id} href={`/flashcards/${d.id}`} className="card lift flex flex-col gap-3 hover:border-primary">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  {d.topic && <span className="pill bg-bg text-muted">{d.topic}</span>}
                  {d.source === "ai" && <span className="pill bg-orange-soft text-orange-ink-2">собрано ИИ</span>}
                </div>
                <h3 className="mt-2 text-lg font-extrabold leading-snug" translate={own ? "no" : undefined}>{d.title}</h3>
                {d.description && <p className="mt-0.5 text-sm text-body" translate={own ? "no" : undefined}>{d.description}</p>}
              </div>
              <I.Cards size={22} className="flex-none text-primary" />
            </div>
            <div className="mt-auto flex flex-wrap gap-x-4 gap-y-1 text-sm">
              <span><b className="tabular-nums text-primary">{s.due}</b> к повторению</span>
              <span><b className="tabular-nums">{s.new}</b> новых сегодня</span>
              <span className="text-muted">изучено {s.seen} из {s.total}</span>
            </div>
            <div className="h-[6px] rounded-full bg-line-2" aria-hidden><div className="h-[6px] rounded-full bg-primary" style={{ width: `${pct}%` }} /></div>
          </Link>
        );
      })}
    </div>
  );
}

/** Календарь занятий: 12 недель, цвет — сколько карточек повторено в день. */
function Heatmap({ days, now }: { days: Record<string, { n: number }>; now: Date }) {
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
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="m-0 text-lg font-extrabold">Занятия за 12 недель</h2>
        <span className="text-sm text-muted">всего карточек: {total}</span>
      </div>
      <div className="mt-3 grid grid-flow-col grid-rows-7 gap-[3px] overflow-x-auto pb-1" role="img" aria-label={`Занятия за 12 недель: ${total} карточек`}>
        {cells.map((c) => <span key={c.d} title={c.n >= 0 ? `${c.d}: ${c.n}` : undefined} className={`h-3.5 w-3.5 rounded-[4px] sm:h-4 sm:w-4 ${tone(c.n)}`} />)}
      </div>
    </section>
  );
}
