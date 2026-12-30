import { NextResponse } from "next/server";
import { z } from "zod";
import { isEventId } from "@/lib/eventLinks";
import { invitesLeft, type InviteCandidate } from "@/lib/friends";
import { communityCtx, isResponse, profilesFor } from "@/lib/server/community";
import { friendIds, goingOf, invitableEvent, invitesToday, notReady, sendEventInvites } from "@/lib/server/friends";

// «Позвать друзей» на ивент: GET ?eventId= — мои друзья с пометками «уже позван(а)» и «уже записан(а)» и сколько ещё
// можно позвать сегодня; POST — позвать выбранных (уведомление на сайте и в боте, один раз на друга и ивент, до 20 в сутки).

export async function GET(req: Request) {
  const c = await communityCtx(req);
  if (isResponse(c)) return c;
  const eventId = new URL(req.url).searchParams.get("eventId");
  if (!isEventId(eventId)) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const ids = await friendIds(c.db, c.user.id);
  if (!ids) return notReady();
  const [people, prev, going, sent] = await Promise.all([
    profilesFor(c.db, ids),
    c.db.from("community_event_invites").select("to_id").eq("from_id", c.user.id).eq("event_id", eventId),
    goingOf(c.db, ids, [eventId]),
    invitesToday(c.db, c.user.id),
  ]);
  const invited = new Set((prev.data ?? []).map((r) => r.to_id as string));
  const goingSet = new Set(going.get(eventId) ?? []);
  const friends: InviteCandidate[] = ids
    .flatMap((id) => {
      const p = people.get(id);
      return p ? [{ ...p, invited: invited.has(id), going: goingSet.has(id) }] : [];
    })
    .sort((a, b) => a.name.localeCompare(b.name, "ru"));
  return NextResponse.json({ friends, left: invitesLeft(sent ?? 0) });
}

const body = z.object({ eventId: z.string().min(2).max(40), userIds: z.array(z.string().uuid()).min(1).max(50) });

export async function POST(req: Request) {
  const c = await communityCtx(req);
  if (isResponse(c)) return c;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success || !isEventId(parsed.data.eventId)) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const e = await invitableEvent(parsed.data.eventId);
  if (!e) return NextResponse.json({ error: "not_found", message: "На этот ивент уже нельзя позвать: он прошёл или его убрали из ленты." }, { status: 404 });
  const r = await sendEventInvites(c.db, c.user.id, e, parsed.data.userIds);
  return NextResponse.json(r.body, { status: r.status });
}
