"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import * as I from "@/components/icons";
import { update, useStore } from "@/lib/clientStore";
import { addDailyCard, DAILY_DECK, inDailyDeck, tashkentDay, translation, type DailyItem } from "@/lib/dailyCard";
import { useLang } from "@/lib/i18n/lang";

// Главная: «каждый день новое» — слово, формула SAT Math или короткий факт о поступлении с источником (lib/dailyCard.ts).
// Выбор — на сервере по дате Ташкента (/api/daily, кеш CDN); слово и формулу можно положить в «Карточки дня».

export default function DailyCard({ className = "" }: { className?: string }) {
  const lang = useLang();
  const store = useStore();
  const [item, setItem] = useState<DailyItem | null | undefined>(undefined);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    let off = false;
    fetch(`/api/daily?day=${tashkentDay(new Date())}&lang=${lang}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { item?: DailyItem } | null) => !off && setItem(j?.item ?? null))
      .catch(() => !off && setItem(null));
    return () => {
      off = true;
    };
  }, [lang]);

  if (item === undefined) return <div className={`card h-[168px] animate-pulse ${className}`} aria-busy />;
  if (!item) return null;
  const added = inDailyDeck(store?.flashDecks, item);
  const add = () => {
    let result = "";
    update((s) => {
      const r = addDailyCard(s.flashDecks, item, new Date());
      result = r.result;
      return r.result === "added" ? { flashDecks: r.decks } : {};
    });
    setMsg(result === "full" ? "Своих колод уже 30 — удали лишнюю на странице карточек." : "");
  };

  const head = item.kind === "word" ? "Слово дня" : item.kind === "formula" ? "Формула дня" : "Факт дня";
  const tag = item.kind === "fact" ? "Поступление" : item.kind === "formula" ? "SAT Math" : item.topic === "Эссе" ? "Эссе и IELTS Writing" : item.topic;
  const Icon = item.kind === "word" ? I.Cards : item.kind === "formula" ? I.Calc : I.Spark;

  return (
    <section className={`card ${className}`} aria-label={head}>
      <div className="flex items-start gap-4">
        <span className="flex h-12 w-12 flex-none items-center justify-center rounded-2xl bg-primary-soft text-primary"><Icon size={22} /></span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="m-0 text-sm font-extrabold uppercase tracking-[0.08em] text-muted">{head}</h2>
            <span className="pill bg-line-3 text-muted">{tag}</span>
          </div>
          {item.kind === "word" && (
            <>
              <p className="mt-1.5 text-[26px] font-extrabold leading-tight" translate="no" lang="en">{item.card.front}</p>
              {translation(item.card, lang) && <p className="text-[15px] font-semibold text-primary-ink" translate="no">{translation(item.card, lang)}</p>}
              <p className="mt-2 text-[15px] leading-relaxed text-body" translate="no" lang="en">{item.card.back}</p>
              {item.card.example && <p className="mt-1 text-sm italic text-muted" translate="no" lang="en">{item.card.example}</p>}
            </>
          )}
          {item.kind === "formula" && (
            <>
              <p className="mt-1.5 text-xl font-extrabold leading-snug" translate="no">{translation(item.card, lang) ?? item.card.front}</p>
              {lang !== "en" && <p className="text-sm text-muted" translate="no" lang="en">{item.card.front}</p>}
              <p className="mt-2 inline-block rounded-xl bg-line-3 px-3 py-2 font-mono text-base font-bold tracking-tight sm:text-lg" translate="no">{item.card.back}</p>
            </>
          )}
          {item.kind === "fact" && (
            <>
              <p className="mt-1.5 text-lg font-extrabold leading-snug" translate="no">{item.fact.title}</p>
              <p className="mt-1.5 text-[15px] leading-relaxed text-body" translate="no">{item.fact.text}</p>
            </>
          )}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2.5">
        {item.kind !== "fact" ? (
          added ? (
            <Link href={`/flashcards/${DAILY_DECK}`} className="btn-secondary py-2.5 text-sm"><I.Check size={18} /> В карточках</Link>
          ) : (
            <button type="button" className="btn-primary py-2.5 text-sm" onClick={add}><I.Plus size={18} /> В карточки</button>
          )
        ) : (
          <>
            <a href={item.fact.url} target="_blank" rel="noopener noreferrer" className="btn-secondary py-2.5 text-sm">
              Источник: <span translate="no">{item.fact.host}</span> <I.External size={16} />
            </a>
            <Link href={`/assistant?q=${encodeURIComponent(`Расскажи подробнее: ${item.fact.title}`)}`} className="inline-flex min-h-9 items-center gap-1 text-sm font-bold text-primary">
              Спросить Юни <I.ChevronRight size={16} />
            </Link>
          </>
        )}
        {item.kind !== "fact" && <span className="text-xs text-muted">Завтра — новое</span>}
      </div>
      {msg && <p className="mt-2 text-sm font-semibold text-orange-ink" role="status">{msg}</p>}
    </section>
  );
}
