import { NextResponse } from "next/server";
import { getUser } from "@/lib/server/auth";
import { clientKey, takeQuota } from "@/lib/server/rateLimit";
import { createTicket, myTickets } from "@/lib/server/support";
import { checkShot, cleanContext, isKind, SHOT_MAX } from "@/lib/support";

// Поддержка ученика: GET — свои обращения с ответами; POST — новое обращение (multipart: kind, text, path, platform,
// appVersion и по желанию file — скриншот JPG/PNG/WEBP до 4 МБ, тип по байтам). Лимит — 5 обращений в сутки (по базе).

export async function GET(req: Request) {
  const user = await getUser(req);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const items = await myTickets(user.id);
  if (!items) return NextResponse.json({ error: "unavailable", items: [] }, { status: 503 });
  return NextResponse.json({ items }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(req: Request) {
  if (!takeQuota(clientKey(req) + ":support", 30).ok) return NextResponse.json({ error: "limit" }, { status: 429 });
  const user = await getUser(req);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (Number(req.headers.get("content-length") ?? 0) > SHOT_MAX + 64 * 1024) return NextResponse.json({ error: "shot" }, { status: 413 });
  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const kind = form.get("kind");
  const text = form.get("text");
  if (!isKind(kind) || typeof text !== "string") return NextResponse.json({ error: "invalid" }, { status: 400 });
  const file = form.get("file");
  let shot: { bytes: Uint8Array; type: "image/jpeg" | "image/png" | "image/webp" } | null = null;
  if (file instanceof File && file.size > 0) {
    if (file.size > SHOT_MAX) return NextResponse.json({ error: "shot" }, { status: 400 });
    const bytes = new Uint8Array(await file.arrayBuffer());
    const c = checkShot(bytes);
    if (!c.ok) return NextResponse.json({ error: "shot" }, { status: 400 });
    shot = { bytes, type: c.type };
  }
  const context = cleanContext(
    { path: form.get("path"), platform: form.get("platform"), appVersion: form.get("appVersion") },
    { app: req.headers.get("x-uh-app") === "1", lang: req.headers.get("x-uh-lang") },
  );
  const r = await createTicket(user.id, { kind, text, context, shot });
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.error === "limit" ? 429 : r.error === "invalid" ? 400 : 503 });
  return NextResponse.json({ ticket: r.ticket }, { status: 201 });
}
