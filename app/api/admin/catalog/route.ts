import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdmin } from "@/lib/server/adminAuth";
import { catalogOverview, REVIEW_KINDS, reviewQueue, setReview, setReviewWhere, type ReviewKind } from "@/lib/server/catalogAdmin";

// Админка каталога данных: GET ?view=overview | ?view=queue&kind=…&status=…&q=…&country=…&page=N; POST — допроверка.

export async function GET(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const sp = new URL(req.url).searchParams;
  try {
    if (sp.get("view") === "queue") {
      const kind = sp.get("kind") as ReviewKind;
      if (!REVIEW_KINDS.includes(kind)) return NextResponse.json({ error: "bad_kind" }, { status: 400 });
      const status = (["pending", "approved", "flagged", "all"] as const).find((s) => s === sp.get("status")) ?? "pending";
      const page = Math.max(0, Math.min(10000, Number(sp.get("page") ?? 0) || 0));
      return NextResponse.json(await reviewQueue(kind, { status, q: sp.get("q") ?? undefined, country: sp.get("country") ?? undefined, source: sp.get("source") ?? undefined, page }));
    }
    return NextResponse.json(await catalogOverview());
  } catch (e) {
    return NextResponse.json({ error: String(e instanceof Error ? e.message : e).slice(0, 300) }, { status: 500 });
  }
}

const bodySchema = z.object({
  kind: z.enum(REVIEW_KINDS),
  ids: z.array(z.string().min(1).max(100)).min(1).max(500).optional(),
  // «Одобрить всё по фильтру» — вместо списка id те же условия, что у очереди.
  where: z
    .object({ status: z.enum(["pending", "approved", "flagged", "all"]), q: z.string().max(80).optional(), country: z.string().max(2).optional(), source: z.string().max(60).optional() })
    .optional(),
  status: z.enum(["pending", "approved", "flagged"]),
  note: z.string().max(500).nullish(),
});

export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const p = bodySchema.safeParse(await req.json().catch(() => null));
  if (!p.success || (!p.data.ids && !p.data.where)) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  try {
    const n = p.data.where
      ? await setReviewWhere(p.data.kind, p.data.where, p.data.status)
      : await setReview(p.data.kind, p.data.ids!, p.data.status, p.data.note ?? null);
    return NextResponse.json({ updated: n });
  } catch (e) {
    return NextResponse.json({ error: String(e instanceof Error ? e.message : e).slice(0, 300) }, { status: 500 });
  }
}
