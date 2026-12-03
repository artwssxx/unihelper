import { NextResponse } from "next/server";
import { z } from "zod";
import { getUser } from "@/lib/server/auth";
import { listNotifications, markRead } from "@/lib/server/notifications";

// Уведомления на сайте: GET — последние и число непрочитанных, POST — отметить прочитанными (ids или all).
export async function GET(req: Request) {
  const user = await getUser(req);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json(await listNotifications(user.id), { headers: { "cache-control": "no-store" } });
}

const body = z.object({ ids: z.union([z.literal("all"), z.array(z.string().uuid()).max(100)]) });

export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  await markRead(user.id, p.data.ids);
  return NextResponse.json({ ok: true });
}
