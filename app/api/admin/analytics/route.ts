import { NextResponse } from "next/server";
import { isPeriod } from "@/lib/analyticsReport";
import { isAdmin } from "@/lib/server/adminAuth";
import { analyticsView } from "@/lib/server/analytics";

// Метрика для админки: сводка своей аналитики и аккаунтов за период (только количества, без людей).
export async function GET(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const url = new URL(req.url);
  const p = url.searchParams.get("period") ?? "7d";
  const period = isPeriod(p) ? p : "7d";
  try {
    const view = await analyticsView(period, url.searchParams.get("fresh") === "1");
    if (!view) return NextResponse.json({ error: "no_database" }, { status: 503 });
    return NextResponse.json(view, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    console.error("[admin/analytics]", (e as Error).message);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
