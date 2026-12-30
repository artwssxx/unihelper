import { NextResponse } from "next/server";
import { z } from "zod";
import { getUser } from "@/lib/server/auth";
import { clientKey, takeQuota } from "@/lib/server/rateLimit";
import { userFollowUp } from "@/lib/server/support";

// Ученик дописывает в своё обращение (ответ команде): обращение снова ждёт ответа.
const body = z.object({ id: z.string().uuid(), text: z.string().max(4000) });

export async function POST(req: Request) {
  if (!takeQuota(clientKey(req) + ":support-reply", 60).ok) return NextResponse.json({ error: "limit" }, { status: 429 });
  const user = await getUser(req);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const r = await userFollowUp(user.id, parsed.data.id, parsed.data.text, req.headers.get("x-uh-app") === "1" ? "app" : "site");
  if (!r.ok) {
    const status = { unavailable: 503, invalid: 400, not_found: 404, closed: 409, limit: 429 }[r.error];
    return NextResponse.json({ error: r.error }, { status });
  }
  return NextResponse.json({ ok: true });
}
