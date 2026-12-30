import { NextResponse } from "next/server";
import { z } from "zod";
import { clientKey, takeQuota } from "@/lib/server/rateLimit";
import { uniReqFor } from "@/lib/server/uniRequirements";

const q = z.object({ name: z.string().trim().min(2).max(200), country: z.string().regex(/^[A-Za-z]{2}$/), web: z.string().max(300).nullish() });

// Требования вуза с официальных страниц (база data/knowledge/unis) для карточки вуза. Данные открытые и статичные.
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const p = q.safeParse({ name: sp.get("name"), country: sp.get("country"), web: sp.get("web") });
  if (!p.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  if (!takeQuota(clientKey(req) + ":unireq", 600).ok) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const item = uniReqFor(p.data);
  return NextResponse.json({ item }, { headers: { "cache-control": "public, max-age=3600, s-maxage=86400" } });
}
