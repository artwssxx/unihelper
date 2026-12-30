import { NextResponse } from "next/server";
import { parseFriendCode, relationOf } from "@/lib/friends";
import { blockedSet, communityCtx, isResponse, profilesFor } from "@/lib/server/community";
import { codeOwner, ensureFriendCode, notReady, rowOf } from "@/lib/server/friends";
import { takeQuota } from "@/lib/server/rateLimit";

// GET ?code=… — чья это ссылка (публичная карточка) и кто мы друг другу: экран «Добавить в друзья» по ссылке.
// POST — сменить свой код: старая ссылка перестаёт работать.

export async function GET(req: Request) {
  const c = await communityCtx(req);
  if (isResponse(c)) return c;
  if (!takeQuota(`id:${c.user.id}:friendcode`, 120).ok) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const code = parseFriendCode(new URL(req.url).searchParams.get("code"));
  const owner = code ? await codeOwner(c.db, code) : null;
  if (owner === "not_ready") return notReady();
  const gone = NextResponse.json({ error: "not_found", message: "Ссылка не работает: её сменили или удалили. Попроси друга прислать новую." }, { status: 404 });
  if (!owner) return gone;
  if (owner.userId !== c.user.id && (await blockedSet(c.db, c.user.id)).has(owner.userId)) return gone;
  const [people, { row }] = await Promise.all([profilesFor(c.db, [owner.userId]), rowOf(c.db, c.user.id, owner.userId)]);
  const person = people.get(owner.userId);
  if (!person) return gone;
  return NextResponse.json({ code, person, relation: relationOf(row, c.user.id, owner.userId) });
}

export async function POST(req: Request) {
  const c = await communityCtx(req);
  if (isResponse(c)) return c;
  if (!takeQuota(`id:${c.user.id}:friendcode-reset`, 10).ok) return NextResponse.json({ error: "rate_limited", message: "Ссылку можно менять до 10 раз в сутки." }, { status: 429 });
  const code = await ensureFriendCode(c.db, c.user.id, true);
  if (code === "not_ready") return notReady();
  if (!code) return NextResponse.json({ error: "no_profile", message: "Сначала создай карточку участника." }, { status: 409 });
  return NextResponse.json({ ok: true, code });
}
