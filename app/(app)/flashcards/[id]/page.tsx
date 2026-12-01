"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useEffect, useMemo, useState } from "react";
import * as I from "@/components/icons";
import EmptyState from "@/components/ui/EmptyState";
import PageHeader from "@/components/ui/PageHeader";
import { track } from "@/lib/analytics";
import { update, useStore } from "@/lib/clientStore";
import { AGAIN, EASY, GOOD, HARD, type Rating } from "@/lib/fsrs";
import { BACK_MAX, checkTyped, choicesFor, FRONT_MAX, intervals, MAX_CARDS_PER_DECK, modeFor, parseCards, pkey, planStudy, rateCard, studyDay, type Deck, type Flashcard, type StudyMode } from "@/lib/flashcards";
import { fmtOf } from "@/lib/format";
import { useLang } from "@/lib/i18n/lang";
import { useDecks } from "@/components/flashcards/useDecks";

const MODES: [StudyMode, string][] = [["mix", "Смешанно"], ["flip", "Перевернуть"], ["reverse", "Обратная сторона"], ["choice", "Выбор из четырёх"], ["type", "Впиши слово"]];

export default function DeckPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const store = useStore();
  const { all } = useDecks();
  const deck = all.find((d) => d.id === id);
  const [now, setNow] = useState<Date | null>(null);
  const [mode, setMode] = useState<StudyMode>("mix");
  const [extraNew, setExtraNew] = useState(0);
  const [session, setSession] = useState(0);
  const [editing, setEditing] = useState(false);
  useEffect(() => setNow(new Date()), []);

  if (!store || !now) return <div className="card h-64 animate-pulse" aria-busy />;
  if (!deck) {
    return (
      <div className="mx-auto max-w-[820px] space-y-5">
        <PageHeader back={{ href: "/flashcards", label: "Все колоды" }} title="Колода не найдена" />
        <EmptyState icon={<I.Cards size={20} />} title="Такой колоды нет" text="Возможно, её удалили на другом устройстве." action={<Link href="/flashcards" className="btn-primary px-4 py-2.5 text-sm">Все колоды</Link>} />
      </div>
    );
  }
  const own = deck.source === "manual" || deck.source === "ai";
  const studyDeck = extraNew ? { ...deck, newPerDay: deck.newPerDay + extraNew } : deck;
  const plan = planStudy(studyDeck, store.flash ?? {}, store.flashDays?.[studyDay(now)], now);
  // Прогресс занятия: сколько ответил за этот заход из всех карточек на сегодня.
  const left = plan.counts.learning + plan.counts.review + plan.counts.new;
  const total = session + left;

  return (
    <div className="mx-auto max-w-[820px] space-y-5">
      <PageHeader
        back={{ href: "/flashcards", label: "Все колоды" }}
        eyebrow={<span className="uppercase">{`${deck.topic ?? "Карточки"} · карточек: ${deck.cards.length}`}</span>}
        title={<span translate={own ? "no" : undefined}>{deck.title}</span>}
        lead={
          <>
            {deck.source === "ai" && <p className="text-sm text-muted">Собрано ИИ — проверь карточки перед тем, как учить.</p>}
            <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
              <span>{`Изучаются: ${plan.counts.learning}`}</span>
              <span>{`К повторению: ${plan.counts.review}`}</span>
              <span>{`Новых: ${plan.counts.new}`}</span>
            </p>
          </>
        }
      />

      <div className="tabs-row" role="radiogroup" aria-label="Вид вопросов">
        {MODES.map(([m, label]) => (
          <button key={m} type="button" role="radio" aria-checked={mode === m} className="chip whitespace-nowrap px-3 py-2 text-sm" data-on={mode === m} onClick={() => setMode(m)}>{label}</button>
        ))}
      </div>

      {plan.card && total > 0 && (
        <div className="space-y-1.5" aria-live="polite">
          <div className="flex justify-between text-sm font-semibold text-muted"><span>Занятие</span><span className="tabular-nums text-ink">{fmtOf(session, total)}</span></div>
          <div className="h-[6px] rounded-full bg-line-2" aria-hidden><div className="h-[6px] rounded-full bg-primary" style={{ width: `${(session / total) * 100}%` }} /></div>
        </div>
      )}

      {plan.card ? (
        <StudyCard
          key={`${plan.card.id}-${session}`}
          deck={deck}
          card={plan.card}
          isNew={plan.isNew}
          mode={plan.isNew && mode === "mix" ? "flip" : modeFor(mode, deck, plan.card, now)}
          onRate={(r) => {
            const at = new Date();
            update((s) => {
              const res = rateCard(deck, plan.card!, s.flash ?? {}, s.flashDays ?? {}, r, at);
              return { flash: res.progress, flashDays: res.days };
            });
            if (!(store.flashDays?.[studyDay(at)]?.n)) track("flash_day", {});
            setNow(at);
            setSession((x) => x + 1);
          }}
        />
      ) : (
        <section className="card space-y-3 text-center">
          <I.Check size={32} className="mx-auto text-green" />
          <p className="text-lg font-extrabold">На сейчас всё повторено</p>
          <p className="text-sm text-body">
            {plan.nextAt
              ? `Следующая карточка — в ${new Date(plan.nextAt).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}: после ошибки она вернётся через 10 минут.`
              : "Новые карточки и повторения появятся завтра. Регулярность важнее объёма."}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {plan.nextAt && <button type="button" className="btn-secondary py-2.5 text-sm" onClick={() => setNow(new Date())}>Проверить снова</button>}
            {deck.cards.some((c) => !store.flash?.[pkey(deck.id, c.id)]) && (
              <button type="button" className="btn-primary py-2.5 text-sm" onClick={() => setExtraNew((x) => x + 10)}>Ещё 10 новых</button>
            )}
          </div>
        </section>
      )}

      {own && (
        <section className="space-y-3">
          <button type="button" className="btn-secondary py-2.5 text-sm" aria-expanded={editing} onClick={() => setEditing(!editing)}>
            <I.Pen size={16} /> {editing ? "Скрыть редактор" : "Редактировать колоду"}
          </button>
          {editing && <DeckEditor deck={deck} />}
        </section>
      )}

      <details className="group card">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 font-extrabold [&::-webkit-details-marker]:hidden">
          {`Все карточки: ${deck.cards.length}`} <I.ChevronDown size={18} className="text-muted transition-transform group-open:rotate-180" />
        </summary>
        <ul className="mt-3 divide-y divide-line">
          {deck.cards.map((c) => {
            const p = store.flash?.[pkey(deck.id, c.id)];
            return (
              <li key={c.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2 text-sm">
                <span className="min-w-0" translate="no"><b>{c.front}</b> — {c.back}</span>
                <span className="text-xs text-muted">{p ? `повтор ${new Date(p.dueAt).toLocaleDateString("ru-RU", { day: "numeric", month: "short" })}` : "новая"}</span>
              </li>
            );
          })}
        </ul>
      </details>
    </div>
  );
}

/** Одна карточка: вопрос выбранного вида и четыре оценки (или авто-оценка для выбора и ввода). */
function StudyCard({ deck, card, isNew, mode, onRate }: { deck: Deck; card: Flashcard; isNew: boolean; mode: Exclude<StudyMode, "mix">; onRate: (r: Rating) => void }) {
  const store = useStore();
  const lang = useLang();
  const [shown, setShown] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [verdict, setVerdict] = useState<"right" | "close" | "wrong" | null>(null);
  const iv = useMemo(() => intervals(store?.flash?.[pkey(deck.id, card.id)], new Date()), [store?.flash, deck.id, card.id]);
  const choices = useMemo(() => (mode === "choice" ? choicesFor(deck, card) : []), [mode, deck, card]);
  const hint = lang !== "en" ? card.tr?.[lang] : undefined;
  const masked = card.example?.replace(new RegExp(card.front.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), "_____");

  // Клавиатура: пробел — показать, 1–4 — оценка.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      if (e.key === " " && (mode === "flip" || mode === "reverse") && !shown) { e.preventDefault(); setShown(true); }
      if (shown && (mode === "flip" || mode === "reverse") && ["1", "2", "3", "4"].includes(e.key)) onRate(Number(e.key) as Rating);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, shown, onRate]);

  const Back = () => (
    <div className="space-y-2 border-t border-line pt-4">
      <p className="text-lg font-semibold leading-snug" translate="no">{mode === "reverse" ? card.front : card.back}</p>
      {card.example && <p className="text-sm italic text-body" translate="no">{card.example}</p>}
      {hint && <p className="text-sm text-muted" translate="no">{hint}</p>}
    </div>
  );

  return (
    <section className="card space-y-4" aria-live="polite">
      <div className="flex items-center justify-between text-xs font-extrabold tracking-[0.12em] text-muted">
        <span className="uppercase">{mode === "flip" ? "Вспомни ответ" : mode === "reverse" ? "Вспомни термин" : mode === "choice" ? "Выбери верное" : "Впиши слово"}</span>
        {isNew && <span className="pill bg-primary-soft text-primary-ink">новая</span>}
      </div>

      {mode === "type" ? (
        <>
          <p className="text-lg font-semibold leading-snug" translate="no">{card.back}</p>
          {masked && masked !== card.example && <p className="text-sm italic text-body" translate="no">{masked}</p>}
          {hint && <p className="text-sm text-muted" translate="no">{hint}</p>}
          <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (!verdict && typed.trim()) setVerdict(checkTyped(card.front, typed)); }}>
            <input className="input w-full sm:max-w-xs" autoFocus autoCapitalize="off" autoCorrect="off" spellCheck={false} aria-label="Слово" disabled={Boolean(verdict)} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Слово" />
            {!verdict && <button className="btn-primary" disabled={!typed.trim()}>Проверить</button>}
            {!verdict && <button type="button" className="btn-secondary" onClick={() => setVerdict("wrong")}>Не знаю</button>}
          </form>
          {verdict && (
            <Verdict ok={verdict !== "wrong"} text={verdict === "right" ? "Верно" : verdict === "close" ? "Почти: одна опечатка" : "Неверно"} answer={card.front} />
          )}
          {verdict && <AutoNext rating={verdict === "right" ? GOOD : verdict === "close" ? HARD : AGAIN} onRate={onRate} iv={iv} />}
        </>
      ) : mode === "choice" ? (
        <>
          <p className="text-2xl font-extrabold leading-snug" translate="no">{card.front}</p>
          {hint && <p className="text-sm text-muted" translate="no">{hint}</p>}
          <div className="grid gap-2">
            {choices.map((c, i) => (
              <button
                key={c}
                type="button"
                className="opt py-3 text-[15px]"
                disabled={Boolean(picked)}
                data-state={picked ? (c === card.back ? "correct" : c === picked ? "wrong" : undefined) : undefined}
                onClick={() => setPicked(c)}
              >
                <b>{"ABCD"[i]}</b><span translate="no">{c}</span>
              </button>
            ))}
          </div>
          {picked && card.example && <p className="text-sm italic text-body" translate="no">{card.example}</p>}
          {picked && <AutoNext rating={picked === card.back ? GOOD : AGAIN} onRate={onRate} iv={iv} />}
        </>
      ) : (
        <>
          <p className="text-2xl font-extrabold leading-snug" translate="no">{mode === "reverse" ? card.back : card.front}</p>
          {shown ? (
            <>
              <Back />
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <RateBtn label="Снова" sub={iv.again} tone="border-red text-red" onClick={() => onRate(AGAIN)} />
                <RateBtn label="Трудно" sub={iv.hard} tone="border-orange text-orange-ink" onClick={() => onRate(HARD)} />
                <RateBtn label="Хорошо" sub={iv.good} tone="border-green text-green" onClick={() => onRate(GOOD)} />
                <RateBtn label="Легко" sub={iv.easy} tone="border-primary text-primary" onClick={() => onRate(EASY)} />
              </div>
              <p className="hidden text-xs text-muted sm:block">Клавиши: 1 — снова, 2 — трудно, 3 — хорошо, 4 — легко.</p>
            </>
          ) : (
            <button type="button" className="btn-primary w-full" onClick={() => setShown(true)}>
              <I.Flip size={18} /> Показать ответ
            </button>
          )}
        </>
      )}
    </section>
  );
}

function RateBtn({ label, sub, tone, onClick }: { label: string; sub: string; tone: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={`flex min-h-14 flex-col items-center justify-center rounded-2xl border-[1.5px] bg-surface-solid px-2 py-2 font-extrabold ${tone}`}>
      {label}
      <span className="text-xs font-semibold text-muted">{sub}</span>
    </button>
  );
}

function Verdict({ ok, text, answer }: { ok: boolean; text: string; answer: string }) {
  return (
    <div className={`rounded-xl px-4 py-3 text-sm ${ok ? "bg-green-soft" : "bg-red-soft"}`} role="status">
      <b className={ok ? "text-green" : "text-red"}>{text}.</b> Ответ: <b translate="no">{answer}</b>
    </div>
  );
}

/** После выбора или ввода оценка ставится сама; можно поправить, если ответ был угадан. */
function AutoNext({ rating, onRate, iv }: { rating: Rating; onRate: (r: Rating) => void; iv: Record<"again" | "hard" | "good" | "easy", string> }) {
  const sub = rating === GOOD ? iv.good : rating === HARD ? iv.hard : iv.again;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className="btn-primary" autoFocus onClick={() => onRate(rating)}>Дальше <span className="text-sm font-semibold opacity-80">· вернётся через {sub}</span></button>
      {rating !== AGAIN && <button type="button" className="btn-secondary py-2.5 text-sm" onClick={() => onRate(AGAIN)}>Угадал — повторить скоро</button>}
    </div>
  );
}

/** Редактор своей колоды: название, лимит новых, карточки по одной и списком, удаление. */
function DeckEditor({ deck }: { deck: Deck }) {
  const router = useRouter();
  const [bulk, setBulk] = useState("");
  const save = (patch: Partial<Deck>) =>
    update((s) => ({ flashDecks: (s.flashDecks ?? []).map((d) => (d.id === deck.id ? { ...d, ...patch, updatedAt: new Date().toISOString() } : d)) }));
  const setCard = (cid: string, patch: Partial<Flashcard>) => save({ cards: deck.cards.map((c) => (c.id === cid ? { ...c, ...patch } : c)) });
  const nextId = () => `c${Math.max(0, ...deck.cards.map((c) => Number(c.id.replace(/\D/g, "")) || 0)) + 1}`;
  const parsed = parseCards(bulk);

  return (
    <div className="card space-y-4">
      <label className="block text-sm font-semibold">
        Название
        <input className="input mt-1.5" maxLength={80} value={deck.title} onChange={(e) => save({ title: e.target.value })} />
      </label>
      <label className="block text-sm font-semibold">
        Новых карточек в день
        <select className="input mt-1.5 w-auto" value={deck.newPerDay} onChange={(e) => save({ newPerDay: Number(e.target.value) })}>
          {[5, 10, 15, 20, 30, 50].map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </label>
      <div className="space-y-2">
        <div className="text-sm font-semibold">Карточки</div>
        {deck.cards.map((c) => (
          <div key={c.id} className="grid gap-2 rounded-2xl border border-line p-2 sm:grid-cols-[1fr_1.4fr_auto]">
            <input className="input py-2" aria-label="Лицевая сторона" maxLength={FRONT_MAX} value={c.front} onChange={(e) => setCard(c.id, { front: e.target.value })} />
            <input className="input py-2" aria-label="Обратная сторона" maxLength={BACK_MAX} value={c.back} onChange={(e) => setCard(c.id, { back: e.target.value })} />
            <button type="button" className="flex h-11 w-11 items-center justify-center justify-self-end rounded-xl border border-line text-muted hover:text-red" aria-label={`Удалить карточку ${c.front}`} onClick={() => save({ cards: deck.cards.filter((x) => x.id !== c.id) })}>
              <I.Close size={18} />
            </button>
          </div>
        ))}
        {deck.cards.length < MAX_CARDS_PER_DECK && (
          <button type="button" className="btn-secondary py-2 text-sm" onClick={() => save({ cards: [...deck.cards, { id: nextId(), front: "Новая карточка", back: "Ответ" }] })}>Добавить карточку</button>
        )}
      </div>
      <label className="block text-sm font-semibold">
        Добавить списком: «термин — значение», по строке
        <textarea className="input mt-1.5 min-h-24 font-normal" value={bulk} onChange={(e) => setBulk(e.target.value)} placeholder={"photosynthesis — making food from sunlight\nosmosis: movement of water"} />
      </label>
      {bulk.trim() && (
        <button
          type="button"
          className="btn-primary py-2.5 text-sm"
          disabled={!parsed.length}
          onClick={() => {
            let n = Math.max(0, ...deck.cards.map((c) => Number(c.id.replace(/\D/g, "")) || 0));
            save({ cards: [...deck.cards, ...parsed.map((c) => ({ ...c, id: `c${++n}` }))].slice(0, MAX_CARDS_PER_DECK) });
            setBulk("");
          }}
        >
          {parsed.length ? `Добавить карточек: ${parsed.length}` : "Не нашёл пар «термин — значение»"}
        </button>
      )}
      <div className="border-t border-line pt-4">
        <button
          type="button"
          className="btn-secondary py-2.5 text-sm text-red"
          onClick={() => {
            if (!confirm("Удалить колоду и её прогресс? Вернуть нельзя.")) return;
            update((s) => ({
              flashDecks: (s.flashDecks ?? []).filter((d) => d.id !== deck.id),
              flash: Object.fromEntries(Object.entries(s.flash ?? {}).filter(([k]) => !k.startsWith(`${deck.id}:`))),
              removed: [...(s.removed ?? []), deck.id].slice(-300),
            }));
            router.push("/flashcards");
          }}
        >
          Удалить колоду
        </button>
      </div>
    </div>
  );
}
