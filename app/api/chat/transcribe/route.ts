import { NextResponse } from "next/server";
import { getUser } from "@/lib/server/auth";
import { sttAvailable, transcribe } from "@/lib/server/llm";
import { takeQuota } from "@/lib/server/rateLimit";

// Вопрос Юни голосом (приложение для телефона): запись приходит телом запроса (audio/mp4, webm, ogg, wav), в ответ — текст.
// Аудио нигде не сохраняется. Язык — любой (ru/uz/en).
export const maxDuration = 60;
const MAX_BYTES = 4 * 1024 * 1024;

export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return NextResponse.json({ error: "auth" }, { status: 401 });
  if (!sttAvailable()) return NextResponse.json({ error: "no_stt" }, { status: 503 });
  if (!takeQuota(`stt-chat:${user.id}`, 40).ok) return NextResponse.json({ error: "limit" }, { status: 429 });
  const type = (req.headers.get("content-type") ?? "").split(";")[0].trim();
  const mime = /^audio\/(wav|x-wav|webm|ogg|mp4|m4a|mpeg|aac)$/.test(type) ? (type === "audio/m4a" || type === "audio/aac" ? "audio/mp4" : type) : null;
  if (!mime) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const buf = new Uint8Array(await req.arrayBuffer().catch(() => new ArrayBuffer(0)));
  if (buf.byteLength > MAX_BYTES) return NextResponse.json({ error: "too_large" }, { status: 413 });
  if (buf.byteLength < 1000) return NextResponse.json({ text: "" });
  try {
    const ext = mime === "audio/mp4" ? "m4a" : mime.split("/")[1].replace("x-", "");
    const t = await transcribe({ bytes: buf, mime, name: `question.${ext}` }, false, "free");
    return NextResponse.json({ text: t.text.slice(0, 2000) });
  } catch (e) {
    console.error("[chat stt]", (e as Error).message.slice(0, 160));
    return NextResponse.json({ error: "stt_failed" }, { status: 502 });
  }
}
