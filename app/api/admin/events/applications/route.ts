import { NextResponse } from "next/server";
import { z } from "zod";
import { APP_STATUSES, REVIEW_STATUSES } from "@/lib/eventForms";
import { isAdmin } from "@/lib/server/adminAuth";
import { adminApplications, fileUrl, getApplication, reviewApplication } from "@/lib/server/eventApplications";

// Заявки на ивенты в админке: список (по ивенту и статусу), файл (временная ссылка), решение и ответ ученику.
export async function GET(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const sp = new URL(req.url).searchParams;
  const fileOf = sp.get("file");
  if (fileOf) {
    const app = await getApplication(sp.get("id") ?? "");
    const f = app?.files.find((x) => x.path === fileOf);
    const url = f ? await fileUrl(f.path) : null;
    return url ? NextResponse.redirect(url) : NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  const status = APP_STATUSES.find((s) => s === sp.get("status")) ?? "all";
  return NextResponse.json(await adminApplications({ eventId: sp.get("event") || undefined, status, page: Math.max(0, Number(sp.get("page")) || 0) }));
}

const body = z.object({ id: z.string().uuid(), status: z.enum(REVIEW_STATUSES).optional(), reply: z.string().max(2000).nullish() });

export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success || (!p.data.status && p.data.reply === undefined)) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const r = await reviewApplication(p.data.id, { ...(p.data.status ? { status: p.data.status } : {}), ...(p.data.reply !== undefined ? { reply: p.data.reply ?? null } : {}) }, "admin");
  return r ? NextResponse.json({ ok: true, status: r.status }) : NextResponse.json({ error: "failed" }, { status: 400 });
}
