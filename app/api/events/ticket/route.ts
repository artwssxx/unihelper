import { NextResponse } from "next/server";
import { z } from "zod";
import { getUser } from "@/lib/server/auth";
import { saveTicket, userTickets } from "@/lib/server/eventTickets";
import { clientKey, takeQuota } from "@/lib/server/rateLimit";

// Билеты ученика: запись/отмена (билет из браузера) и список с отметками присутствия.
const body = z.object({
  eventId: z.string().min(1).max(80),
  ticket: z.string().uuid(),
  status: z.enum(["registered", "waitlist", "cancelled"]),
});

export async function GET(req: Request) {
  const user = await getUser(req);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json({ tickets: await userTickets(user.id) });
}

export async function POST(req: Request) {
  if (!takeQuota(clientKey(req) + ":ticket", 60).ok) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const user = await getUser(req);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const ok = await saveTicket(user.id, parsed.data.eventId, parsed.data.ticket, parsed.data.status);
  return NextResponse.json({ ok }, { status: ok ? 200 : 500 });
}
