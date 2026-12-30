import { NextResponse } from "next/server";
import { avatarsFor, blockedSet, communityCtx, isResponse, PROFILE_COLS, publicWithAvatars, toPublic } from "@/lib/server/community";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Каталог участников: только те, кто включил «показывать меня в поиске».
// Поиск по имени, городу, навыкам, «кого ищу» и описанию — без учёта регистра.
// ?id=<uuid> — одна карточка (автор проекта, собеседник, участник организации): и не из поиска,
// но не скрытая модератором и не при блокировке в любую сторону. Контактов в карточке нет (toPublic).
export async function GET(req: Request) {
  const c = await communityCtx(req);
  if (isResponse(c)) return c;
  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  if (id != null) {
    if (!UUID.test(id)) return NextResponse.json({ error: "invalid" }, { status: 400 });
    const [{ data: row }, blockedIds] = await Promise.all([
      c.db.from("community_profiles").select(PROFILE_COLS).eq("user_id", id).eq("hidden_by_admin", false).maybeSingle(),
      blockedSet(c.db, c.user.id),
    ]);
    if (!row || blockedIds.has(id)) return NextResponse.json({ error: "not_found" }, { status: 404 });
    const avatar = (await avatarsFor(c.db, [id])).get(id) ?? null;
    return NextResponse.json({ item: { ...toPublic(row, avatar), me: row.user_id === c.user.id } });
  }
  const q = (url.searchParams.get("q") ?? "").trim().toLowerCase().slice(0, 60);
  const major = (url.searchParams.get("major") ?? "").trim().slice(0, 40);
  let query = c.db.from("community_profiles").select(PROFILE_COLS).eq("visible", true).eq("hidden_by_admin", false).order("updated_at", { ascending: false }).limit(300);
  if (major) query = query.eq("major", major);
  const { data, error } = await query;
  if (error) return NextResponse.json({ error: "db" }, { status: 500 });
  const blocked = await blockedSet(c.db, c.user.id);
  const words = q.split(/\s+/).filter(Boolean);
  const rows = (data ?? [])
    .filter((r) => !blocked.has(r.user_id))
    .filter((r) => {
      if (!words.length) return true;
      const hay = [r.display_name, r.city, r.bio, r.looking_for, ...(r.skills ?? [])].join(" ").toLowerCase();
      return words.every((w) => hay.includes(w));
    })
    .slice(0, 60);
  const items = (await publicWithAvatars(c.db, rows)).map((p) => ({ ...p, me: p.userId === c.user.id }));
  return NextResponse.json({ items });
}
