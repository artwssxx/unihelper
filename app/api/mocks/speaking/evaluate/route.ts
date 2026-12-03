import { NextResponse } from "next/server";
import { z } from "zod";
import { readAloud, speakingQuestion } from "@/lib/mocks/bank/ieltsSpeaking";
import { checkReading, mergeFlags } from "@/lib/pronunciation";
import { speakingMetrics, speakingResult, type PronInput, type SpeakingAnswer } from "@/lib/speaking";
import { aiEnabled } from "@/lib/server/ai";
import { getUser } from "@/lib/server/auth";
import { awardMock } from "@/lib/server/coins";
import { takeQuota } from "@/lib/server/rateLimit";
import { langOf } from "@/lib/server/replyLang";
import { assessPronunciation, assessSpeaking } from "@/lib/server/speakingAi";

export const maxDuration = 60;

// Оценка IELTS Speaking. Ответы (JSON) и, по желанию, запись Part 2 (WAV) — одним запросом multipart.
// ИИ — 4 критерия с цитатами и отдельно произношение по звуку (5 оценок в день); чтение вслух сверяет код.
// Без ИИ или сверх лимита — по правилам. Итоговый band, потолки и проверку цитат делает код. Запись не сохраняется.
// В ответе — id попытки: под ним клиент кладёт баллы в историю (store.speaking), под ним же — монеты за мок.
const answer = z.object({
  qid: z.string().max(40), part: z.union([z.literal(1), z.literal(2), z.literal(3)]), transcript: z.string().max(4000),
  durationSec: z.number().min(0).max(200), typed: z.boolean(), confidence: z.number().min(0).max(1).nullish(), longPauses: z.number().int().min(0).max(100).nullish(),
});
const body = z.object({ answers: z.array(answer).min(1).max(16), read: z.object({
  qid: z.string().max(20), transcript: z.string().max(2000),
  flagged: z.array(z.object({ word: z.string().max(40), heard: z.string().max(40).nullish(), note: z.string().max(200).nullish() })).max(30).nullish(),
}).nullish() });
const MAX_AUDIO = 4_000_000;
/** Меньше — почти нет речи (потолок band 4 в caps()): монет за мок не даём. */
const MIN_WORDS_FOR_COINS = 60;

export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return NextResponse.json({ error: "auth" }, { status: 401 });
  let raw: unknown = null;
  let audio: Blob | null = null;
  if ((req.headers.get("content-type") ?? "").includes("multipart/form-data")) {
    const form = await req.formData().catch(() => null);
    raw = JSON.parse(String(form?.get("data") ?? "null"));
    const f = form?.get("audio");
    if (f instanceof Blob && f.size > 1000 && f.size <= MAX_AUDIO) audio = f;
  } else raw = await req.json().catch(() => null);
  const parsed = body.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const answers = parsed.data.answers.filter((a) => speakingQuestion(a.qid)?.part === a.part) as SpeakingAnswer[];
  if (!answers.length) return NextResponse.json({ error: "invalid" }, { status: 400 });

  // Чтение вслух: сверяем распознанное с текстом (код, без ИИ).
  const ref = parsed.data.read ? readAloud(parsed.data.read.qid) : null;
  const read = ref && parsed.data.read!.transcript.trim() ? mergeFlags(checkReading(ref.text, parsed.data.read!.transcript), ref.text, parsed.data.read!.flagged ?? []) : null;
  const pron = (a: PronInput["audio"]): PronInput | null => (a || read ? { audio: a, read } : null);

  const attemptId = `sp${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  // Монеты за пройденный мок (общий дневной лимит моков) — только если ответы не пустые.
  const done = async (payload: Record<string, unknown>) => {
    if (speakingMetrics(answers).words >= MIN_WORDS_FOR_COINS) await awardMock(req, attemptId).catch(() => {});
    return NextResponse.json({ ...payload, attemptId });
  };

  if (!aiEnabled() || !takeQuota(`speaking:${user.id}`, 5).ok) return done({ result: speakingResult(answers, null, pron(null)), limited: aiEnabled() });
  const lang = langOf(req);
  const part2 = answers.filter((a) => a.part === 2 && !a.typed).map((a) => a.transcript).join(" ");
  const [main, heard] = await Promise.all([
    assessSpeaking(answers, speakingMetrics(answers), lang).catch((e) => (console.error("[speaking]", (e as Error).message.slice(0, 200)), null)),
    audio ? assessPronunciation({ bytes: new Uint8Array(await audio.arrayBuffer()), mime: "audio/wav" }, part2, lang).catch((e) => (console.error("[pron]", (e as Error).message.slice(0, 200)), null)) : null,
  ]);
  return done({ result: speakingResult(answers, main, pron(heard)) });
}
