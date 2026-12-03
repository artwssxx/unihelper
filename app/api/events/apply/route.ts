import { NextResponse } from "next/server";
import { z } from "zod";
import { getUser } from "@/lib/server/auth";
import { myApplications, submitApplication, withdrawApplication } from "@/lib/server/eventApplications";
import { clientKey, takeQuota } from "@/lib/server/rateLimit";

// Заявки ученика на ивенты UniHelper: GET — мои заявки (статус, ответ, история), POST — подать или изменить, DELETE — отозвать.
// Файлы и чек загружаются заранее (/api/events/apply/upload), здесь — только ссылки на них.

const answer = z.union([z.string().max(4000), z.array(z.string().max(200)).max(30), z.boolean()]);
const body = z.object({
  eventId: z.string().min(1).max(80),
  answers: z.record(z.string().max(40), answer),
  consents: z.record(z.string().max(40), z.boolean()),
  files: z.array(z.object({ field: z.string().max(40), path: z.string().max(300), name: z.string().max(200) })).max(4),
});

export async function GET(req: Request) {
  const user = await getUser(req);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json({ applications: await myApplications(user.id) });
}

export async function POST(req: Request) {
  if (!takeQuota(clientKey(req) + ":apply", 30).ok) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const user = await getUser(req);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const r = await submitApplication(user.id, p.data.eventId, p.data);
  if (!r.ok) return NextResponse.json({ error: r.error, fields: r.fields ?? null }, { status: r.error === "db" ? 500 : 400 });
  return NextResponse.json({ ok: true, id: r.app.id, status: r.app.status });
}

export async function DELETE(req: Request) {
  const user = await getUser(req);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  return NextResponse.json({ ok: await withdrawApplication(user.id, id) });
}
