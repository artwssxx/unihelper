import { NextResponse } from "next/server";
import type { FriendsOnEvents } from "@/lib/friends";
import { blockedSet, communityCtx, isResponse, profilesFor } from "@/lib/server/community";
import { friendIds, goingOf, toEventPeople } from "@/lib/server/friends";

// Друзья на ивентах (лента /events): кто из друзей позвал меня и кто из друзей записан (билет registered/attended).
// Только друзья (приглашения от бывших друзей и заблокированных не показываем); до миграции — пусто.

export async function GET(req: Request) {
  const c = await communityCtx(req);
  if (isResponse(c)) return c;
  const empty: FriendsOnEvents = { invitedBy: {}, going: {} };
  const ids = await friendIds(c.db, c.user.id);
  if (!ids?.length) return NextResponse.json(empty);
  const [inv, going, blocked] = await Promise.all([
    c.db.from("community_event_invites").select("from_id,event_id").eq("to_id", c.user.id).in("from_id", ids).gt("created_at", new Date(Date.now() - 120 * 86400_000).toISOString()).limit(500),
    goingOf(c.db, ids),
    blockedSet(c.db, c.user.id),
  ]);
  const byEvent = new Map<string, string[]>();
  for (const r of (inv.data ?? []) as { from_id: string; event_id: string }[]) {
    if (!blocked.has(r.from_id)) byEvent.set(r.event_id, [...new Set([...(byEvent.get(r.event_id) ?? []), r.from_id])]);
  }
  const people = await profilesFor(c.db, [...[...byEvent.values()].flat(), ...[...going.values()].flat()]);
  const out: FriendsOnEvents = { invitedBy: {}, going: {} };
  for (const [ev, list] of byEvent) out.invitedBy[ev] = toEventPeople(list, people);
  for (const [ev, list] of going) out.going[ev] = toEventPeople(list.filter((id) => !blocked.has(id)), people);
  return NextResponse.json(out, { headers: { "cache-control": "private, no-store" } });
}
