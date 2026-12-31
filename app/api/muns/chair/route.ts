import { NextResponse } from "next/server";
import { clientKey, takeQuota } from "@/lib/server/rateLimit";
import { createChairSession, readSession } from "@/lib/server/munChair";

// Инструмент чеира uniMUNs: создать заседание на сервере → код (для экрана проектора) и ключ редактирования.
// Без входа; не больше 20 заседаний в сутки с одного IP.
export async function POST(req: Request) {
  if (!takeQuota(`${clientKey(req)}:mun-chair`, 20).ok) {
    return NextResponse.json({ error: "rate_limited", message: "Слишком много новых заседаний за сутки. Продолжите в одном из своих." }, { status: 429 });
  }
  const body = (await req.json().catch(() => null)) as { data?: unknown } | null;
  const data = readSession(body?.data);
  if (!data) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const r = await createChairSession(data);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
  return NextResponse.json({ ...r.value, now: Date.now() }, { headers: { "cache-control": "no-store" } });
}
