import { munBase, munIcs, type MunItem } from "@/lib/muns";
import { getContent } from "@/lib/server/contentStore";
import { SITE_URL } from "@/lib/site";

// Календарь MUN (.ics): даты проведения и дедлайн регистрации — «Добавить в календарь».
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = ((await getContent("muns")) as MunItem[]).find((x) => x.id === id && x.published);
  const ics = m ? munIcs(m, munBase(SITE_URL)) : "";
  if (!ics) return new Response("Нет дат для календаря", { status: 404 });
  return new Response(ics, { headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": `attachment; filename="${id}.ics"`, "cache-control": "public, s-maxage=300" } });
}
