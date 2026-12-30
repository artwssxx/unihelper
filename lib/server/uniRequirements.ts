import "server-only";
import { UNI_REQS } from "@/data/knowledge/unis";
import { ASKS_UNIS, baseDomain, buildUniReqIndex, countryUniList, findUniReqs, formatUniReqs, type UniReq, type UniReqIndex } from "@/lib/uniRequirements";
import { countryName } from "@/lib/countries";

// Требования вузов для Юни (чат, бот, /ask в группах): индекс названий строится один раз на инстанс.
let IDX: UniReqIndex | null = null;
const index = () => (IDX ??= buildUniReqIndex(UNI_REQS));

/** Вузы из базы требований, названные в тексте. */
export function uniReqsIn(text: string, max = 3): UniReq[] {
  return findUniReqs(index(), text, max);
}

/** Блок «ТРЕБОВАНИЯ ВУЗОВ» под вопрос: названные вузы; если вуз не назван, а спрашивают о вузах страны — список вузов страны. */
export function uniReqBlock(question: string, askedCountries: string[] = []): { text: string; countries: string[]; kind: "unis" | "country" | null } {
  const unis = uniReqsIn(question, 3);
  if (unis.length) return { text: formatUniReqs(unis, countryName, unis.length === 1 ? 7000 : 10000, question), countries: [...new Set(unis.map((u) => u.country))], kind: "unis" };
  if (!ASKS_UNIS.test(question)) return { text: "", countries: [], kind: null };
  const parts = askedCountries
    .slice(0, 2)
    .map((c) => ({ c, list: countryUniList(index(), c, askedCountries.length > 1 ? 10 : 16) }))
    .filter((x) => x.list);
  if (!parts.length) return { text: "", countries: [], kind: null };
  return { text: parts.map((x) => `${countryName(x.c)}:\n${x.list}`).join("\n\n"), countries: parts.map((x) => x.c), kind: "country" };
}

/** Сколько вузов в базе требований по странам (админка, проверки). */
export function uniReqStats(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const u of UNI_REQS) out[u.country] = (out[u.country] ?? 0) + 1;
  return out;
}

/** Вуз из базы требований для карточки вуза: по домену сайта, иначе по названию в той же стране. */
export function uniReqFor(ref: { name: string; country: string; web?: string | null }): UniReq | null {
  const country = ref.country.toUpperCase();
  const same = index().byCountry.get(country) ?? [];
  if (ref.web) {
    const d = baseDomain(ref.web);
    const hit = same.find((u) => [u.site, ...(u.domains ?? [])].some((x) => baseDomain(x) === d));
    if (hit) return hit;
  }
  return findUniReqs(index(), ref.name, 3).find((u) => u.country === country) ?? null;
}
