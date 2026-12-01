"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Close } from "@/components/icons";
import PageHeader from "@/components/ui/PageHeader";
import { track } from "@/lib/analytics";
import { apiFetch } from "@/lib/auth";
import { update, useStore } from "@/lib/clientStore";
import { MAX_DECKS, newDeck, parseCards, type Flashcard } from "@/lib/flashcards";

/** Новая колода: списком «термин — значение» или с ИИ — по теме или по своему конспекту. */
export default function NewDeckPage() {
  const store = useStore();
  const router = useRouter();
  const [tab, setTab] = useState<"list" | "ai">("list");
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [topic, setTopic] = useState("");
  const [count, setCount] = useState(15);
  const [draft, setDraft] = useState<{ title: string; cards: Flashcard[]; ai: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!store) return null;
  const full = (store.flashDecks?.length ?? 0) >= MAX_DECKS;
  const parsed = parseCards(text);

  function create(t: string, cards: Flashcard[], ai: boolean) {
    const d = { ...newDeck(t, cards, ai ? "ai" : "manual"), ...(ai ? { description: "Собрано ИИ — проверь карточки" } : {}) };
    update((s) => ({ flashDecks: [d, ...(s.flashDecks ?? [])].slice(0, MAX_DECKS) }));
    track("flash_deck_create", { source: d.source, cards: d.cards.length });
    router.push(`/flashcards/${d.id}`);
  }

  async function generate() {
    setBusy(true);
    setError(null);
    const res = await apiFetch("/api/ai/flashcards", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ topic: topic.trim() || undefined, text: text.trim() || undefined, count }) }).catch(() => null);
    setBusy(false);
    const j = await res?.json().catch(() => null);
    if (!res?.ok || !j?.cards?.length) {
      setError(j?.error === "limit" ? "На сегодня лимит колод от ИИ исчерпан (5 в день). Добавь карточки списком." : j?.error === "no_ai" ? "ИИ сейчас недоступен. Вставь карточки списком «термин — значение»." : "Не получилось собрать карточки. Попробуй уточнить тему или добавь карточки списком.");
      return;
    }
    setDraft({ title: j.title || topic || "Колода", cards: j.cards, ai: j.source === "ai" });
  }

  return (
    <div className="mx-auto max-w-[820px] space-y-5">
      <PageHeader back={{ href: "/flashcards", label: "Все колоды" }} title="Новая колода" lead="Списком «термин — значение» или с ИИ — по теме или по твоему конспекту." />
      {full && <p className="rounded-2xl bg-orange-soft px-4 py-3 text-sm font-semibold text-orange-ink-2">{`Уже ${MAX_DECKS} колод — удали ненужную, чтобы создать новую.`}</p>}

      <div className="tabs-row" role="tablist">
        <button type="button" role="tab" aria-selected={tab === "list"} className="chip px-3 py-2 text-sm" data-on={tab === "list"} onClick={() => { setTab("list"); setDraft(null); }}>Списком</button>
        <button type="button" role="tab" aria-selected={tab === "ai"} className="chip px-3 py-2 text-sm" data-on={tab === "ai"} onClick={() => { setTab("ai"); setDraft(null); }}>С ИИ: по теме или конспекту</button>
      </div>

      {draft ? (
        <section className="card space-y-4">
          <label className="block text-sm font-semibold">
            Название
            <input className="input mt-1.5" maxLength={80} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
          </label>
          {draft.ai && <p className="text-sm text-muted">Собрано ИИ — проверь карточки. Лишние убери крестиком, исправить можно после создания.</p>}
          <ul className="divide-y divide-line rounded-2xl border border-line">
            {draft.cards.map((c) => (
              <li key={c.id} className="flex items-start justify-between gap-3 px-3 py-2 text-sm">
                <span className="min-w-0" translate="no"><b>{c.front}</b> — {c.back}{c.example && <span className="block italic text-muted">{c.example}</span>}</span>
                <button type="button" className="flex h-9 w-9 flex-none items-center justify-center rounded-xl text-muted hover:text-red" aria-label={`Убрать ${c.front}`} onClick={() => setDraft({ ...draft, cards: draft.cards.filter((x) => x.id !== c.id) })}><Close size={16} /></button>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-primary" disabled={!draft.cards.length || full} onClick={() => create(draft.title, draft.cards, draft.ai)}>{`Создать колоду (карточек: ${draft.cards.length})`}</button>
            <button type="button" className="btn-secondary" onClick={() => setDraft(null)}>Назад</button>
          </div>
        </section>
      ) : tab === "list" ? (
        <section className="card space-y-4">
          <label className="block text-sm font-semibold">
            Название
            <input className="input mt-1.5" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Например: Биология — клетка" />
          </label>
          <label className="block text-sm font-semibold">
            Карточки: «термин — значение», каждая с новой строки
            <textarea className="input mt-1.5 min-h-48 font-normal" value={text} onChange={(e) => setText(e.target.value)} placeholder={"mitochondria — the part of a cell that produces energy\nosmosis: movement of water through a membrane"} />
          </label>
          <p className="text-sm text-muted">Разделитель — тире, двоеточие или табуляция (можно скопировать две колонки из таблицы).</p>
          <p className="text-sm font-semibold">{`Найдено карточек: ${parsed.length}`}</p>
          <button type="button" className="btn-primary" disabled={!parsed.length || full} onClick={() => create(title, parsed, false)}>Создать колоду</button>
        </section>
      ) : (
        <section className="card space-y-4">
          <label className="block text-sm font-semibold">
            Тема
            <input className="input mt-1.5" maxLength={200} value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Например: IELTS Writing Task 1 — слова для описания графиков" />
          </label>
          <label className="block text-sm font-semibold">
            Или вставь свой конспект — карточки будут только по нему
            <textarea className="input mt-1.5 min-h-36 font-normal" maxLength={8000} value={text} onChange={(e) => setText(e.target.value)} />
          </label>
          <label className="block text-sm font-semibold">
            Сколько карточек
            <select className="input mt-1.5 w-auto" value={count} onChange={(e) => setCount(Number(e.target.value))}>
              {[10, 15, 20, 30].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          {error && <p className="text-sm font-semibold text-red" role="alert">{error}</p>}
          <button type="button" className="btn-primary" disabled={busy || full || (!topic.trim() && !text.trim())} onClick={generate}>{busy ? "Собираем карточки…" : "Собрать карточки"}</button>
          <p className="text-xs text-muted">ИИ может ошибаться: перед созданием колоды карточки можно проверить и убрать лишние.</p>
        </section>
      )}
    </div>
  );
}
