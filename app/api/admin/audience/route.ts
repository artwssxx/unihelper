import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/server/adminAuth";
import { visitors30d } from "@/lib/server/analytics";
import { registeredUsers, visitorsLast30Days } from "@/lib/server/audience";

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const [users, ga] = await Promise.all([registeredUsers(), visitorsLast30Days()]);
  // Без GA — посетители из своей аналитики (Метрика).
  const visitors = ga ?? (await visitors30d().catch(() => null));
  return NextResponse.json({ users, visitors }, { headers: { "Cache-Control": "private, no-store" } });
}
