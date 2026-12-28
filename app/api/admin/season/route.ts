import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdmin } from "@/lib/server/adminAuth";
import { getSeason, saveSeason } from "@/lib/server/season";

// Админка → «Оформление»: зимний слой сайта.

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json(await getSeason());
}

const body = z.object({ winter: z.boolean(), snow: z.boolean(), garland: z.boolean(), caps: z.boolean(), decor: z.boolean(), greeting: z.boolean() });

export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  if (!(await saveSeason(parsed.data))) return NextResponse.json({ error: "no_database" }, { status: 503 });
  return NextResponse.json(parsed.data);
}
