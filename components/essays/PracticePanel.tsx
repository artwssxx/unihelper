"use client";

import { useEffect, useRef, useState } from "react";
import { Flame, Spark } from "@/components/icons";
import { apiFetch } from "@/lib/auth";
import { track } from "@/lib/analytics";
import { update, useStore } from "@/lib/clientStore";
import { dayIso, practiceStreak, PRACTICE_DIM_RU, PRACTICE_MIN_WORDS, textHash, themeByKey, themeFor, wordCount, type PracticeEntry, type PracticeEval } from "@/lib/essayKit";
import { Dots, SourceNote } from "./parts";

/** Практика дня: 10 минут свободного письма на тему дня, мягкая оценка и идеи для эссе. */
export default function PracticePanel() {
  const store = useStore();
  const today = dayIso();
  const theme = themeFor(today);
  const entries = store?.practice?.entries ?? [];
  const mine = entries.find((e) => e.day === today);
  const [text, setText] = useState(mine?.text ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [limited, setLimited] = useState(false);
  const loaded = useRef(false);
  // Черновик из аккаунта подтягиваем один раз (данные приходят после отрисовки).
  useEffect(() => {
    if (!loaded.current && mine?.text) {
      setText(mine.text);
      loaded.current = true;
    }
  }, [mine?.text]);

  const words = wordCount(text);
  const streak = practiceStreak(entries.filter((e) => wordCount(e.text) >= PRACTICE_MIN_WORDS).map((e) => e.day), today);
  const saveEntry = (patch: Partial<PracticeEntry>) =>
    update((s) => {
      const list = s.practice?.entries ?? [];
      const cur = list.find((e) => e.day === today) ?? { day: today, theme: theme.key, text: "", updatedAt: "" };
      const next = { ...cur, ...patch, updatedAt: new Date().toISOString() };
      return { practice: { ...s.practice, entries: [...list.filter((e) => e.day !== today), next].sort((a, b) => a.day.localeCompare(b.day)).slice(-60) } };
    });

  // Автосохранение черновика.
  useEffect(() => {
    if (text === (mine?.text ?? "")) return;
    const t = setTimeout(() => saveEntry({ text }), 700);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  async function evaluate() {
    setBusy(true);
    setErr(null);
    try {
      const r = await apiFetch("/api/ai/essay", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mode: "practice", theme: theme.key, text }) });
      const j = (await r.json().catch(() => ({}))) as { eval?: PracticeEval; limited?: boolean; error?: string };
      if (!r.ok || !j.eval) throw new Error(j.error === "short" ? `Нужно хотя бы ${PRACTICE_MIN_WORDS} слов.` : "Не получилось оценить. Попробуй ещё раз.");
      setLimited(Boolean(j.limited));
      saveEntry({ text, eval: j.eval, textHash: textHash(text) });
      track("essay_practice", { source: j.eval.source });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const ev = entries.find((e) => e.day === today)?.eval;
  const stale = Boolean(ev && mine?.textHash && mine.textHash !== textHash(text));
  const ideas = store?.practice?.ideas ?? [];
  const history = [...entries].filter((e) => e.day !== today && e.text.trim()).reverse().slice(0, 7);

  return (
    <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
      <section className="card space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="eyebrow">ТЕМА ДНЯ</div>
            <h2 className="mt-1.5 text-xl font-extrabold leading-snug">{theme.ru}</h2>
          </div>
          <span className="pill flex items-center gap-1 bg-orange-soft text-orange-ink"><Flame size={14} /> {streak} {streak === 1 ? "день" : streak >= 2 && streak <= 4 ? "дня" : "дней"} подряд</span>
        </div>
        <p className="text-sm text-body">Пиши 10 минут, не останавливаясь и не исправляя. Это тренировка, а не эссе: никто, кроме тебя, текст не увидит. Из таких набросков часто вырастает тема для настоящего эссе.</p>
        <textarea className="input min-h-[260px] leading-relaxed" value={text} onChange={(e) => setText(e.target.value)} placeholder="Начни с конкретного момента…" aria-label="Текст практики" translate="no" />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className={`text-sm ${words < PRACTICE_MIN_WORDS ? "text-muted" : "text-green"}`}>{words} слов{words < PRACTICE_MIN_WORDS ? ` · нужно от ${PRACTICE_MIN_WORDS}` : ""}</span>
          <button className="btn-primary" disabled={busy || words < PRACTICE_MIN_WORDS} onClick={evaluate}>{busy ? "Читаем…" : ev ? "Оценить заново" : "Оценить"}</button>
        </div>
        {err && <p className="text-sm font-semibold text-red">{err}</p>}
      </section>

      <section className="space-y-4">
        {ev ? (
          <div className="card space-y-3">
            {stale && <p className="rounded-xl bg-orange-soft px-3 py-2 text-xs font-semibold text-orange-ink">Текст изменился после оценки.</p>}
            <SourceNote source={ev.source} limited={limited} />
            {ev.summary && <p className="text-sm text-body" translate="no">{ev.summary}</p>}
            <ul className="space-y-2.5">
              {ev.scores.map((s) => (
                <li key={s.key}>
                  <div className="flex items-center justify-between gap-3"><b className="text-sm">{PRACTICE_DIM_RU[s.key].name}</b><Dots score={s.score} label={PRACTICE_DIM_RU[s.key].name} /></div>
                  {s.comment && <p className="mt-0.5 text-xs text-body" translate="no">{s.comment}</p>}
                </li>
              ))}
            </ul>
            {ev.praise.length > 0 && <div><b className="text-sm text-green">Получилось</b><ul className="mt-1 list-disc space-y-1 pl-5 text-sm" translate="no">{ev.praise.map((x) => <li key={x}>{x}</li>)}</ul></div>}
            {ev.tryNext.length > 0 && <div><b className="text-sm">Попробуй в следующий раз</b><ul className="mt-1 list-disc space-y-1 pl-5 text-sm" translate="no">{ev.tryNext.map((x) => <li key={x}>{x}</li>)}</ul></div>}
            {ev.ideaSeeds.length > 0 && (
              <div>
                <b className="flex items-center gap-1.5 text-sm"><Spark size={14} /> Зёрна для эссе</b>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {ev.ideaSeeds.map((x) => {
                    const saved = ideas.includes(x);
                    return (
                      <button key={x} type="button" className="chip px-3 py-1.5 text-sm" data-on={saved} disabled={saved}
                        onClick={() => update((s) => ({ practice: { entries: s.practice?.entries ?? [], ideas: [...new Set([...(s.practice?.ideas ?? []), x])].slice(-40) } }))}>
                        <span translate="no">{x}</span>{saved ? " · в идеях" : " · сохранить"}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="card text-sm text-muted">Напиши от {PRACTICE_MIN_WORDS} слов и нажми «Оценить»: образность, голос, форма и свежесть — каждое из 5, плюс идеи, из которых может вырасти эссе.</div>
        )}

        {ideas.length > 0 && (
          <div className="card">
            <b>Банк идей для эссе</b>
            <ul className="mt-2 space-y-1.5">
              {ideas.map((x) => (
                <li key={x} className="flex items-center justify-between gap-2 text-sm">
                  <span translate="no">{x}</span>
                  <button className="text-xs font-bold text-muted hover:text-red" aria-label="Убрать идею" onClick={() => update((s) => ({ practice: { entries: s.practice?.entries ?? [], ideas: (s.practice?.ideas ?? []).filter((i) => i !== x) } }))}>Убрать</button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {history.length > 0 && (
          <div className="card">
            <b>Прошлые дни</b>
            <ul className="mt-2 divide-y divide-line-3">
              {history.map((e) => (
                <li key={e.day} className="py-2 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted">{new Date(e.day + "T12:00:00").toLocaleDateString("ru-RU", { day: "numeric", month: "long" })}</span>
                    <span className="text-xs text-muted">{wordCount(e.text)} слов{e.eval ? ` · ${e.eval.scores.reduce((a, s) => a + s.score, 0)} из 20` : ""}</span>
                  </div>
                  <span className="line-clamp-1 text-body">{themeByKey(e.theme)?.ru ?? e.theme}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
