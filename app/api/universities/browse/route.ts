import { NextResponse } from "next/server";
import { browseUniversities, countryFacets, WORLD_TOTAL } from "@/lib/server/uniDirectory";
import { clientKey, takeQuota } from "@/lib/server/rateLimit";
import { uniFacts } from "@/lib/server/uniFacts";
import { isLang } from "@/lib/i18n/translate";

// Каталог «Все вузы мира»: поиск, страна, страницы. Справочник открытый (Hipo, MIT); к каждой карточке —
// короткие факты из каталога (ROR, College Scorecard) и уже собранной карточки ИИ.
export async function GET(req: Request) {
  if (!takeQuota(clientKey(req) + ":unibrowse", 3000).ok) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const sp = new URL(req.url).searchParams;
  const country = sp.get("country")?.toUpperCase();
  const r = await browseUniversities({
    q: (sp.get("q") ?? "").slice(0, 80),
    country: country && /^[A-Z]{2}$/.test(country) ? country : undefined,
    page: Number(sp.get("page")) || 1,
    size: 24,
  });
  const lang = sp.get("lang");
  const facts = await uniFacts(r.items, isLang(lang) ? lang : "ru");
  const items = r.items.map((h, i) => ({ ...h, facts: facts[i] }));
  const facets = sp.get("facets") ? countryFacets() : undefined;
  return NextResponse.json({ ...r, items, totalWorld: WORLD_TOTAL, facets }, { headers: { "cache-control": "public, max-age=300" } });
}
