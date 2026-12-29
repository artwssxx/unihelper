import "server-only";
import evalJson from "@/data/knowledge/eval.json";
import { profileSchema } from "@/lib/profileSchema";
import type { Profile } from "@/lib/types";
import { checkAnswer, evalMessages, type EvalFile, type EvalQuestion, type EvalResult } from "@/lib/yuniEval";
import { streamChat } from "./ai";

// Прогон контрольных вопросов Юни (data/knowledge/eval.json) через тот же код, что чат AI Advisor:
// промпт, контекст профиля, база знаний, фильтр самоописания модели. Только для админки (/admin/ai).

export const EVAL = evalJson as unknown as EvalFile;

export function evalQuestion(id: string): EvalQuestion | null {
  return EVAL.questions.find((q) => q.id === id) ?? null;
}

/** Ответ потока целиком, но не дольше срока (функция Vercel ограничена по времени). */
async function readAll(stream: ReadableStream<Uint8Array>, deadline: number): Promise<{ text: string; timedOut: boolean }> {
  const reader = stream.getReader();
  const dec = new TextDecoder();
  let text = "";
  for (;;) {
    const left = deadline - Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const r = left > 0 ? await Promise.race([reader.read(), new Promise<null>((res) => (timer = setTimeout(() => res(null), left)))]) : null;
    clearTimeout(timer);
    if (!r) {
      reader.cancel().catch(() => undefined);
      return { text: text + dec.decode(), timedOut: true };
    }
    if (r.done) break;
    text += dec.decode(r.value, { stream: true });
  }
  return { text: text + dec.decode(), timedOut: false };
}

/** Один контрольный вопрос: ответ Юни и проверка. */
export async function runEvalQuestion(q: EvalQuestion, deadline: number): Promise<EvalResult> {
  const base = { id: q.id, lang: q.lang, kind: q.kind, q: q.q };
  const parsed = profileSchema.safeParse(EVAL.profiles[q.profile]);
  if (!parsed.success) return { ...base, status: "error", reasons: [`профиль ${q.profile} не проходит схему анкеты`], words: 0, answer: "" };
  const t0 = Date.now();
  const { text, timedOut } = await readAll(streamChat(parsed.data as Profile, evalMessages(q), q.lang, ""), deadline);
  const answer = text.trim();
  const ms = Date.now() - t0;
  if (timedOut) return { ...base, status: "error", reasons: ["не успел ответить за время запроса — проверь вопрос отдельно"], words: 0, answer: answer.slice(0, 4000), ms };
  return { ...base, ...checkAnswer(q, answer, EVAL.common), answer: answer.slice(0, 4000), ms };
}
