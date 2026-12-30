import { NextResponse } from "next/server";
import { interviewQuestion } from "@/lib/interviewBank";
import { readAloud, speakingQuestion } from "@/lib/mocks/bank/ieltsSpeaking";
import { getUser } from "@/lib/server/auth";
import { langOf } from "@/lib/server/replyLang";
import { listenReading } from "@/lib/server/speakingAi";
import { checkReading } from "@/lib/pronunciation";
import { sttAvailable, transcribe, transcribeAll } from "@/lib/server/llm";
import { takeQuota } from "@/lib/server/rateLimit";

export const maxDuration = 60;

// Ответ IELTS Speaking и симулятора интервью (/interview, qid iv-…; lang — язык интервью: ru/uz распознаются
// без подсказки про английский): аудио (WAV 16 кГц, до ~2,5 минуты) → текст. Аудио не сохраняется и не пишется в логи.
const MAX_BYTES = 4_400_000;

export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return NextResponse.json({ error: "auth" }, { status: 401 });
  if (!sttAvailable()) return NextResponse.json({ error: "no_stt" }, { status: 503 });
  if (!takeQuota(`stt:${user.id}`, 90).ok) return NextResponse.json({ error: "limit" }, { status: 429 });
  const form = await req.formData().catch(() => null);
  const file = form?.get("audio");
  const qid = String(form?.get("qid") ?? "");
  const interview = interviewQuestion(qid);
  if (!(file instanceof Blob) || !(speakingQuestion(qid) || readAloud(qid) || interview)) return NextResponse.json({ error: "invalid" }, { status: 400 });
  if (file.size < 1000) return NextResponse.json({ text: "", durationSec: 0, confidence: null, longPauses: 0 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "too_large" }, { status: 413 });
  const mime = /^audio\/(wav|x-wav|webm|ogg|mp4|mpeg)/.test(file.type) ? file.type.split(";")[0] : "audio/wav";
  try {
    const audio = { bytes: new Uint8Array(await file.arrayBuffer()), mime, name: `answer.${mime.split("/")[1].replace("x-", "")}` };
    const ref = readAloud(qid);
    if (!ref) {
      const spoken = String(form?.get("lang") ?? "en");
      const t = await transcribe(audio, false, interview && (spoken === "ru" || spoken === "uz") ? "free" : "ielts");
      return NextResponse.json({ text: t.text.slice(0, 4000), durationSec: t.durationSec, confidence: t.confidence, longPauses: t.longPauses });
    }
    // Чтение вслух: все распознаватели в строгом режиме и, параллельно, ИИ слушает чтение с текстом перед глазами.
    // Основной текст — первый распознаватель; ошибки, услышанные другими, добавляются как найденные слова.
    const [all, listened] = await Promise.all([
      transcribeAll(audio),
      listenReading(audio, ref.text, langOf(req)).catch((e) => (console.error("[read]", (e as Error).message.slice(0, 160)), null)),
    ]);
    if (!all.length) throw new Error("no transcript");
    const [main, ...others] = all;
    const fromOthers = others.flatMap((t) => checkReading(ref.text, t.text).mismatches.map((m) => ({ word: m.expected, heard: m.heard, note: null })));
    const flagged = [...(listened ?? []), ...fromOthers].slice(0, 30);
    return NextResponse.json({ text: main.text.slice(0, 4000), durationSec: main.durationSec, confidence: main.confidence, longPauses: main.longPauses, flagged });
  } catch (err) {
    console.error("[stt]", (err as Error).message.slice(0, 200));
    return NextResponse.json({ error: "stt_failed" }, { status: 502 });
  }
}
