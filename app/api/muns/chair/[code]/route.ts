import { NextResponse } from "next/server";
import { takeQuota } from "@/lib/server/rateLimit";
import { chairVersion, deleteChairSession, getChairSession, readSession, saveChairSession } from "@/lib/server/munChair";

// Заседание инструмента чеира по коду.
// GET — публично (экран проектора): без оценок чеира; с заголовком x-chair-key — целиком. ?since=<версия> — только
// «не изменилось», если версия та же (опрос раз в 1,5 с). В ответе now — часы сервера: таймеры у всех идут одинаково.
// PUT — сохранить с ключом и версией, на которой основано изменение; на сервере новее → 409 и свежее состояние.
// DELETE — удалить с ключом.

const NO_STORE = { "cache-control": "no-store" };
const keyOf = (req: Request) => req.headers.get("x-chair-key")?.trim() || null;

export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const since = Number(new URL(req.url).searchParams.get("since"));
  if (Number.isInteger(since) && since > 0) {
    const v = await chairVersion(code);
    if (v === since) return NextResponse.json({ version: v, unchanged: true, now: Date.now() }, { headers: NO_STORE });
  }
  const r = await getChairSession(code, keyOf(req));
  if (!r.ok) return NextResponse.json({ error: r.error, now: Date.now() }, { status: r.status, headers: NO_STORE });
  return NextResponse.json({ ...r.value, now: Date.now() }, { headers: NO_STORE });
}

export async function PUT(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const key = keyOf(req);
  if (!key) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  if (!takeQuota(`mun-chair-put:${code}`, 30_000).ok) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const body = (await req.json().catch(() => null)) as { data?: unknown; baseVersion?: unknown } | null;
  const data = readSession(body?.data);
  const baseVersion = Number(body?.baseVersion);
  if (!data || !Number.isInteger(baseVersion) || baseVersion < 1) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const r = await saveChairSession(code, key, data, baseVersion);
  if (!r.ok) return NextResponse.json({ error: r.error, data: r.data, version: r.version, now: Date.now() }, { status: r.status, headers: NO_STORE });
  return NextResponse.json({ ...r.value, now: Date.now() }, { headers: NO_STORE });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const key = keyOf(req);
  if (!key) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const r = await deleteChairSession(code, key);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
  return NextResponse.json({ ok: true });
}
