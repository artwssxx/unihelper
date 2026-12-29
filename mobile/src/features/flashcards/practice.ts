import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { MAX_DECKS, pkey, rateCard, studyDay, type Deck, type Flashcard } from "@/lib/flashcards";
import type { Rating } from "@/lib/fsrs";
import { afterSent, applyPractice, isEmptyPractice, practiceOf, prunePractice, type PracticeFields } from "@/lib/practiceSync";
import { addCards, answerCard, type CardSource, type ReviewCard } from "@/lib/reviewCards";
import { mergePractice } from "@/lib/stateMerge";
import { saveData, useData } from "~/lib/data";

// Практика на телефоне: флеш-карточки и повторение ошибок. Ответы сразу видны на экране и копятся
// «ожидающими отправки» (на телефоне, переживают закрытие приложения), а в аккаунт уходят пачкой —
// каждые несколько ответов, при выходе с экрана и при сворачивании приложения. Отправка: свежие данные
// аккаунта + ожидающее по тем же правилам слияния, что у сайта (lib/practiceSync.ts → mergePractice),
// поэтому сайт и приложение не затирают ответы друг друга.

// Ключ начинается с «uh-cache» — при выходе из аккаунта его удаляет clearData вместе с остальными личными данными.
const KEY = "uh-cache-practice";
const BATCH = 5;

type Snap = { uid: string | null; pending: PracticeFields };
const EMPTY: PracticeFields = {};
let snap: Snap = { uid: null, pending: EMPTY };
let server: PracticeFields = {};
let answers = 0;
const subs = new Set<() => void>();
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const get = () => snap;

function setPending(p: PracticeFields) {
  snap = { ...snap, pending: p };
  subs.forEach((f) => f());
  if (snap.uid) AsyncStorage.setItem(KEY, JSON.stringify({ uid: snap.uid, pending: p })).catch(() => {});
}

/** Другой аккаунт или первый запуск: ожидающее этого ученика — с телефона (чужое не берём). */
let restoring: Promise<void> = Promise.resolve();
function switchAccount(uid: string | null) {
  if (!uid || snap.uid === uid) return;
  snap = { uid, pending: EMPTY };
  answers = 0;
  restoring = AsyncStorage.getItem(KEY)
    .then((raw) => {
      const s = raw ? (JSON.parse(raw) as { uid?: string; pending?: PracticeFields }) : null;
      if (s?.uid === uid && s.pending && snap.uid === uid) setPending(prunePractice(server, mergePractice(s.pending, snap.pending)));
    })
    .catch(() => {});
}

/**
 * При запуске приложения (после входа и первой загрузки данных): ответы, не ушедшие в прошлый раз
 * (не было сети), отправить, даже если ученик не откроет карточки.
 */
export async function resumePractice(uid: string): Promise<boolean> {
  switchAccount(uid);
  await restoring;
  return flushPractice();
}

const count = (p: PracticeFields) =>
  Object.keys(p.flash ?? {}).length + Object.keys(p.flashDays ?? {}).length + (p.flashDecks?.length ?? 0) + (p.removed?.length ?? 0)
  + (p.cards?.length ?? 0) + Object.keys(p.cardTexts ?? {}).length;

/** Практика ученика: аккаунт + ещё не отправленное с телефона. */
export function usePractice() {
  const { me, loading } = useData();
  const uid = me?.user.id ?? null;
  if (uid && snap.uid !== uid) switchAccount(uid);
  const s = useSyncExternalStore(subscribe, get, get);
  const data = me?.data as Record<string, unknown> | undefined;
  const base = useMemo(() => practiceOf(data), [data]);
  const mine = s.uid === uid ? s.pending : EMPTY;
  useEffect(() => {
    server = base;
    // Что аккаунт уже знает (так же новое или новее) — больше не ждёт отправки.
    if (!uid || snap.uid !== uid || isEmptyPractice(snap.pending)) return;
    const pruned = prunePractice(base, snap.pending);
    if (count(pruned) !== count(snap.pending)) setPending(pruned);
  }, [base, uid]);
  const view = useMemo(() => (isEmptyPractice(mine) ? base : mergePractice(base, mine)), [base, mine]);
  return { view, ready: Boolean(me), loading, waiting: count(mine) > 0, plan: me?.plan ?? "free" };
}

/** Практика для расчётов вне экранов (напоминания о повторении): аккаунт + ещё не отправленное с телефона. */
export function practiceWithPending(data: Record<string, unknown> | undefined, uid: string | null): PracticeFields {
  const base = practiceOf(data);
  return uid && snap.uid === uid && !isEmptyPractice(snap.pending) ? mergePractice(base, snap.pending) : base;
}

/** Текущий вид (аккаунт + ожидающее) — для изменений вне отрисовки. */
const current = () => mergePractice(server, snap.pending);

let flushing: Promise<boolean> | null = null;
let again = false;
/** Отправить ожидающее в аккаунт. Уже идёт отправка — повторим после неё. */
export function flushPractice(): Promise<boolean> {
  if (flushing) { again = true; return flushing; }
  if (!snap.uid || isEmptyPractice(snap.pending)) return Promise.resolve(true);
  const uid = snap.uid;
  const sentFrom = snap.pending;
  let sent: PracticeFields | null = null;
  flushing = saveData((fresh) => {
    const out = applyPractice(fresh, sentFrom);
    sent = practiceOf(out);
    return out;
  })
    .then((ok) => {
      if (ok && sent && snap.uid === uid) setPending(afterSent(sent, sentFrom, snap.pending));
      return ok;
    })
    .catch(() => false)
    .finally(() => {
      flushing = null;
      if (again) { again = false; void flushPractice(); }
    });
  return flushing;
}

/** Каждые BATCH ответов — отправка в фоне. */
function answered() {
  if (++answers >= BATCH) { answers = 0; void flushPractice(); }
}

/** Отправить при уходе с экрана и при сворачивании приложения. */
export function useFlushOnLeave() {
  useEffect(() => {
    const sub = AppState.addEventListener("change", (st) => { if (st !== "active") void flushPractice(); });
    return () => { sub.remove(); void flushPractice(); };
  }, []);
}

// ───── Изменения ─────

/** Оценка флеш-карточки: расписание и учёт дня — общим кодом сайта (rateCard). */
export function rateFlash(deck: Deck, card: Flashcard, rating: Rating, at = new Date()) {
  const v = current();
  const res = rateCard(deck, card, v.flash ?? {}, v.flashDays ?? {}, rating, at);
  const k = pkey(deck.id, card.id);
  const d = studyDay(at);
  const p = snap.pending;
  setPending({ ...p, flash: { ...p.flash, [k]: res.progress[k] }, flashDays: { ...p.flashDays, [d]: res.days[d] } });
  answered();
}

/** Новая или изменённая своя колода. false — уже MAX_DECKS колод. */
export function saveDeck(deck: Deck, isNew = false): boolean {
  const v = current();
  if (isNew && (v.flashDecks?.length ?? 0) >= MAX_DECKS) return false;
  const d = { ...deck, updatedAt: new Date().toISOString() };
  const p = snap.pending;
  setPending({ ...p, flashDecks: [...(p.flashDecks ?? []).filter((x) => x.id !== d.id), d] });
  if (isNew) void flushPractice();
  return true;
}

/** Удалить свою колоду с прогрессом (как на сайте: id — в «удалённом», чтобы не вернулась с другого устройства). */
export function deleteDeck(id: string) {
  const p = snap.pending;
  setPending({
    ...p,
    flashDecks: (p.flashDecks ?? []).filter((x) => x.id !== id),
    flash: Object.fromEntries(Object.entries(p.flash ?? {}).filter(([k]) => !k.startsWith(`${id}:`))),
    removed: [...new Set([...(p.removed ?? []), id])],
  });
  void flushPractice();
}

/** Ответ на карточку ошибки: верно — «хорошо», ошибка — «снова» (answerCard). */
export function answerReview(cardId: string, correct: boolean, at = new Date()) {
  const c = current().cards?.find((x) => x.id === cardId);
  if (!c) return;
  const p = snap.pending;
  setPending({ ...p, cards: [...(p.cards ?? []).filter((x) => x.id !== cardId), answerCard(c, correct, at)] });
  answered();
}

/**
 * Ошибки → новые карточки повторения: из моков на этом телефоне (как syncMockMistakes на сайте) или
 * мини-теста урока (source "lesson", как addLessonMistakes). Уже известные не трогаем. Возвращает, сколько добавлено.
 */
export function addMistakes(groups: { exam: ReviewCard["exam"]; items: CardSource[] }[], source: ReviewCard["source"] = "mock"): number {
  if (!snap.uid || !groups.length) return 0;
  const v = current();
  let cards = v.cards ?? [];
  let texts = v.cardTexts ?? {};
  let total = 0;
  for (const g of groups) {
    const r = addCards(cards, texts, g.items, { source, exam: g.exam });
    cards = r.cards;
    texts = r.texts;
    total += r.added;
  }
  if (!total) return 0;
  const known = new Set((v.cards ?? []).map((c) => c.id));
  const fresh = cards.filter((c) => !known.has(c.id));
  const newTexts = Object.fromEntries(Object.entries(texts).filter(([k]) => !(v.cardTexts && k in v.cardTexts)));
  const p = snap.pending;
  setPending({ ...p, cards: [...(p.cards ?? []), ...fresh], cardTexts: { ...(p.cardTexts ?? {}), ...newTexts } });
  void flushPractice();
  return fresh.length;
}
