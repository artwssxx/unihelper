import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveAvatar } from "@/lib/avatars";
import { communityCtx, isResponse } from "@/lib/server/community";

// Список всех участников (вкладка «Все участники» в комьюнити, сайт и приложение): по умолчанию в нём каждый ученик
// с анкетой; можно скрыться (user_state.directory_hidden). Отбор, исключения (родители, скрытые модератором,
// блокировки в любую сторону, без анкеты/имени) и имя «Имя Ф.» — в функции базы community_directory (миграция 0056).
// Контактов нет. GET ?q=&grade=&page= — страница списка и мой флаг; PUT { hidden } — скрыть/показать себя.
const PAGE = 30;

type Row = { user_id: string; name: string; grade: number | null; city: string | null; major: string | null; avatar: string | null; avatar_url: string | null; avatar_upload: string | null; has_card: boolean; total: number };

export async function GET(req: Request) {
  const c = await communityCtx(req);
  if (isResponse(c)) return c;
  const url = new URL(req.url);
  // ?me=1 — только мой флаг (переключатель в профиле), без списка.
  if (url.searchParams.get("me") === "1") {
    const { data } = await c.db.from("user_state").select("directory_hidden").eq("user_id", c.user.id).maybeSingle();
    return NextResponse.json({ hidden: Boolean((data as { directory_hidden?: boolean } | null)?.directory_hidden) }, { headers: { "cache-control": "private, no-store" } });
  }
  const q = (url.searchParams.get("q") ?? "").replace(/[%_\\]/g, " ").trim().slice(0, 60);
  const gradeN = Number(url.searchParams.get("grade"));
  const grade = Number.isInteger(gradeN) && gradeN >= 7 && gradeN <= 16 ? gradeN : null;
  const page = Math.max(1, Math.min(200, Math.floor(Number(url.searchParams.get("page")) || 1)));
  const [list, mine] = await Promise.all([
    c.db.rpc("community_directory", { p_viewer: c.user.id, p_q: q, p_grade: grade, p_limit: PAGE, p_offset: (page - 1) * PAGE }),
    c.db.from("user_state").select("directory_hidden,role:data->>role").eq("user_id", c.user.id).maybeSingle(),
  ]);
  // Родители список учеников не смотрят (они и сами в нём не показываются).
  if ((mine.data as { role?: string } | null)?.role === "parent") return NextResponse.json({ error: "parent", message: "Список участников — только для учеников." }, { status: 403 });
  if (list.error) {
    const missing = /community_directory|directory_hidden|schema cache|does not exist/i.test(list.error.message);
    return NextResponse.json({ error: missing ? "not_ready" : "db", message: missing ? "Список участников появится совсем скоро." : "Не получилось загрузить список." }, { status: missing ? 503 : 500 });
  }
  const rows = (list.data ?? []) as Row[];
  const total = rows[0]?.total ?? 0;
  return NextResponse.json(
    {
      items: rows.map((r) => ({ userId: r.user_id, name: r.name, grade: r.grade, city: r.city, major: r.major, avatar: resolveAvatar(r.avatar, r.avatar_url, r.avatar_upload), hasCard: r.has_card })),
      total,
      page,
      pages: Math.max(1, Math.ceil(total / PAGE)),
      hidden: Boolean((mine.data as { directory_hidden?: boolean } | null)?.directory_hidden),
    },
    { headers: { "cache-control": "private, no-store" } },
  );
}

const body = z.object({ hidden: z.boolean() });

export async function PUT(req: Request) {
  const c = await communityCtx(req);
  if (isResponse(c)) return c;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const { error } = await c.db.from("user_state").update({ directory_hidden: parsed.data.hidden }).eq("user_id", c.user.id);
  if (error) return NextResponse.json({ error: "db", message: "Не получилось сохранить." }, { status: 503 });
  return NextResponse.json({ ok: true, hidden: parsed.data.hidden });
}
