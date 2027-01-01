import { NextResponse } from "next/server";
import en from "@/lib/i18n/dict/en.json";
import uz from "@/lib/i18n/dict/uz.json";
import { QUICK_LIMITS, translateMany } from "@/lib/i18n/quick";
import type { Dict } from "@/lib/i18n/translate";

// Быстрый перевод видимой части страницы при смене языка (см. lib/i18n/quick.ts).
// Публичный: на входе — только строки интерфейса (пользовательский текст клиент не отправляет).

const DICTS: Record<string, Dict> = { en: en as Dict, uz: uz as Dict };

export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > QUICK_LIMITS.total * 2 + 1000) return NextResponse.json({ error: "too_large" }, { status: 413 });
  let body: { lang?: unknown; q?: unknown };
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "bad_json" }, { status: 400 });
  }
  const dict = typeof body.lang === "string" ? DICTS[body.lang] : undefined;
  if (!dict) return NextResponse.json({ error: "bad_lang" }, { status: 400 });
  return NextResponse.json({ t: translateMany(dict, body.q) }, { headers: { "Cache-Control": "no-store" } });
}
