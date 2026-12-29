import type { DeepRead, EssayCheck, PracticeEval, UniEssayReview } from "@/lib/essayKit";
import { PRACTICE_MIN_WORDS } from "@/lib/essayKit";
import { api } from "~/lib/data";

// Запросы раздела — те же, что у сайта (components/essays/EssayEditor.tsx, PracticePanel.tsx → app/api/ai/essay/route.ts).
// POST /api/ai/essay { mode, prompt, text, wordLimit, programs?, theme? }:
//   check → { check: EssayCheck, limited? }   read → { read: DeepRead, limited? }
//   uni   → { reviews: UniEssayReview[], limited }   practice → { eval: PracticeEval, limited? }
// Без ИИ или сверх лимита сервер сам отдаёт разбор по правилам (source: "rules"), limited: true — лимит исчерпан.
// Ошибки: 400 { error: "short" | "invalid" | "no_programs" }.

export const TEXT_MAX = 15000;
export const MIN_CHARS = 50;
export type ProgramLite = { id: string; name: string; university: string; country: string };

type Out<T> = { ok: true; data: T; limited: boolean } | { ok: false; error: string };

async function post<T>(body: Record<string, unknown>, pick: (j: Record<string, unknown>) => T | undefined, shortMsg: string): Promise<Out<T>> {
  const ctl = new AbortController();
  const stop = setTimeout(() => ctl.abort(), 75_000);
  try {
    const r = await api("/api/ai/essay", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: ctl.signal });
    const j = (await r.json().catch(() => ({}))) as Record<string, unknown>;
    if (r.status === 401) return { ok: false, error: "Сессия закончилась — войди в аккаунт заново." };
    if (!r.ok) {
      if (j.error === "short") return { ok: false, error: shortMsg };
      if (j.error === "no_programs") return { ok: false, error: "Выбери хотя бы одну программу." };
      return { ok: false, error: "Не получилось разобрать текст. Попробуй ещё раз." };
    }
    const data = pick(j);
    if (!data) return { ok: false, error: "Не получилось разобрать текст. Попробуй ещё раз." };
    return { ok: true, data, limited: Boolean(j.limited) };
  } catch {
    return { ok: false, error: ctl.signal.aborted ? "Сервер долго не отвечает. Попробуй ещё раз через минуту." : "Нет связи. Проверь интернет и попробуй ещё раз." };
  } finally {
    clearTimeout(stop);
  }
}

type Essay = { prompt: string; text: string; wordLimit: number | null };
const SHORT = "Текст должен быть не короче 50 символов.";

export const checkEssay = (e: Essay) => post<EssayCheck>({ mode: "check", ...e }, (j) => j.check as EssayCheck | undefined, SHORT);
export const readEssay = (e: Essay) => post<DeepRead>({ mode: "read", ...e }, (j) => j.read as DeepRead | undefined, SHORT);
export const uniEssay = (e: Essay, programs: ProgramLite[]) =>
  post<UniEssayReview[]>(
    {
      mode: "uni", ...e,
      programs: programs.slice(0, 3).map((p) => ({ id: p.id.slice(0, 120), name: p.name.slice(0, 200), university: p.university.slice(0, 200) || undefined, country: p.country.slice(0, 8) || undefined })),
    },
    (j) => (Array.isArray(j.reviews) ? (j.reviews as UniEssayReview[]) : undefined),
    SHORT,
  );
export const practiceEval = (theme: string, text: string) =>
  post<PracticeEval>({ mode: "practice", theme, text, prompt: "" }, (j) => j.eval as PracticeEval | undefined, `Нужно хотя бы ${PRACTICE_MIN_WORDS} слов.`);

/** Разовая ИИ-проверка сверх лимита за UniCoins: POST /api/coins/buy { item: "essay_check" } (тратится сервером на следующем разборе). */
export async function buyEssayCheck(): Promise<{ ok: boolean; message?: string }> {
  const r = await api("/api/coins/buy", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ item: "essay_check" }) }).catch(() => null);
  if (!r) return { ok: false, message: "Нет связи. Проверь интернет." };
  if (r.ok) return { ok: true };
  const j = (await r.json().catch(() => ({}))) as { message?: string };
  return { ok: false, message: j.message || "Не получилось." };
}
