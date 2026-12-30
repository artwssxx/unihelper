import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdmin } from "@/lib/server/adminAuth";
import { adminTickets, screenshotUrl, setTicketStatus, staffReply } from "@/lib/server/support";
import { isStatus } from "@/lib/support";

// Админка → «Поддержка»: список обращений с фильтром по статусу, скриншот (временная ссылка), ответ, закрыть / открыть.

export async function GET(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const p = new URL(req.url).searchParams;
  const shot = p.get("shot");
  if (shot !== null) {
    if (!z.string().uuid().safeParse(shot).success) return NextResponse.json({ error: "invalid" }, { status: 400 });
    const url = await screenshotUrl(shot);
    return url ? NextResponse.redirect(url) : NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  const status = p.get("status") ?? "open";
  const page = Number(p.get("page") ?? "0");
  if ((status !== "all" && !isStatus(status)) || !Number.isSafeInteger(page) || page < 0 || page > 10_000) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const r = await adminTickets(status, page);
  if (!r) return NextResponse.json({ error: "unavailable" }, { status: 503 });
  return NextResponse.json(r, { headers: { "Cache-Control": "no-store" } });
}

const action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("reply"), id: z.string().uuid(), text: z.string().min(1).max(4000) }),
  z.object({ action: z.literal("close"), id: z.string().uuid() }),
  z.object({ action: z.literal("reopen"), id: z.string().uuid() }),
]);

export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = action.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const a = parsed.data;
  if (a.action === "reply") {
    const r = await staffReply(a.id, a.text, { name: "команда (админка)", via: "admin" });
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.error === "not_found" ? 404 : r.error === "invalid" ? 400 : 503 });
    return NextResponse.json({ ok: true });
  }
  const ok = await setTicketStatus(a.id, a.action === "close" ? "closed" : "open", "админка");
  return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "not_found" }, { status: 404 });
}
