import { NextResponse } from "next/server";
import { z } from "zod";
import { otherOf, parseFriendCode, type FriendPerson, type FriendRow, type FriendsState } from "@/lib/friends";
import { communityCtx, isResponse, profilesFor } from "@/lib/server/community";
import { codeOwner, ensureFriendCode, myRows, notReady, requestFriend, respond } from "@/lib/server/friends";

// Друзья: список, входящие и исходящие заявки, мой код ссылки (GET); заявка, ответ, отмена, удаление (POST).
// Контактов нет — только публичная карточка участника (имя, класс, город, навыки, аватар).

export async function GET(req: Request) {
  const c = await communityCtx(req);
  if (isResponse(c)) return c;
  const me = c.user.id;
  const [rows, code] = await Promise.all([myRows(c.db, me, ["pending", "accepted"]), ensureFriendCode(c.db, me)]);
  if (!rows || code === "not_ready") return notReady();
  const people = await profilesFor(c.db, rows.map((r) => otherOf(r, me)));
  const list = (pred: (r: FriendRow) => boolean): FriendPerson[] =>
    rows
      .filter(pred)
      .flatMap((r) => {
        const p = people.get(otherOf(r, me));
        return p ? [{ ...p, since: r.updated_at }] : [];
      });
  const body: FriendsState = {
    hasCard: code !== null,
    code,
    friends: list((r) => r.status === "accepted").sort((a, b) => a.name.localeCompare(b.name, "ru")),
    incoming: list((r) => r.status === "pending" && r.requested_by !== me).sort((a, b) => (a.since < b.since ? 1 : -1)),
    outgoing: list((r) => r.status === "pending" && r.requested_by === me).sort((a, b) => (a.since < b.since ? 1 : -1)),
  };
  return NextResponse.json(body);
}

const body = z.union([
  z.object({ action: z.literal("request"), userId: z.string().uuid() }),
  z.object({ action: z.literal("request"), code: z.string().min(4).max(300) }),
  z.object({ action: z.enum(["accept", "decline", "cancel", "remove"]), userId: z.string().uuid() }),
]);

export async function POST(req: Request) {
  const c = await communityCtx(req);
  if (isResponse(c)) return c;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const p = parsed.data;
  let r;
  if (p.action === "request") {
    let other: string;
    let via: "card" | "link" = "card";
    if ("code" in p) {
      const code = parseFriendCode(p.code);
      const owner = code ? await codeOwner(c.db, code) : null;
      if (owner === "not_ready") return notReady();
      if (!owner) return NextResponse.json({ error: "not_found", message: "Код не подошёл: проверь его или попроси новую ссылку." }, { status: 404 });
      other = owner.userId;
      via = "link";
    } else other = p.userId;
    if (other === c.user.id) return NextResponse.json({ error: "self", message: "Это твоя ссылка — отправь её друзьям." }, { status: 400 });
    r = await requestFriend(c.db, c.user.id, other, via);
  } else {
    if (p.userId === c.user.id) return NextResponse.json({ error: "invalid" }, { status: 400 });
    r = await respond(c.db, c.user.id, p.userId, p.action);
  }
  return NextResponse.json(r.body, { status: r.status });
}
