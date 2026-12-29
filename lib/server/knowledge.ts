import "server-only";
import { buildIndex, formatKnowledge, searchFollowUp, searchKnowledge, type KnowledgeIndex } from "@/lib/knowledge";
import { allKnowledge } from "@/lib/knowledgeAll";
import { uniFactsLine, uniMentions } from "@/lib/uniMentions";
import { countryName } from "@/lib/countries";
import { searchUniversities, uniNorm } from "./uniDirectory";
import { uniFacts } from "./uniFacts";

// База знаний Юни: исследование (data/knowledge) + стипендии и факты стран каталога. Индекс строится один раз на инстанс.
let IDX: KnowledgeIndex | null = null;

function index(): KnowledgeIndex {
  IDX ??= buildIndex(allKnowledge());
  return IDX;
}

/** Факты под вопрос: блок для промпта или "" (по теме ничего нет). */
export function knowledgeBlock(query: string, profileCountries: string[] = [], limit = 6, askedCountries: string[] = []): string {
  const facts = searchKnowledge(index(), query, { profileCountries, limit, askedCountries, strictCountries: askedCountries.length > 0 });
  return facts.length ? formatKnowledge(facts) : "";
}

/** Факты под уточняющий вопрос («а в Корее?»): тема — из предыдущего вопроса, страна — из уточнения. */
export function followUpBlock(prev: string, last: string, profileCountries: string[] = [], askedCountries: string[] = [], limit = 6): string {
  const facts = searchFollowUp(index(), prev, last, { profileCountries, limit, askedCountries });
  return facts.length ? formatKnowledge(facts) : "";
}

/** Вузы, названные в вопросе: точное совпадение названия; несколько кампусов без точного — неоднозначно. */
async function resolveUnis(query: string) {
  const names = uniMentions(query, 3);
  return Promise.all(
    names.map(async (n) => {
      const hits = await searchUniversities(n, undefined, 6).catch(() => []);
      const q = uniNorm(n);
      const exact = hits.find((h) => uniNorm(h.name) === q);
      if (exact) return { name: n, hit: exact, campuses: [] as string[] };
      const same = hits.filter((h) => uniNorm(h.name).startsWith(q));
      if (same.length > 1) return { name: n, hit: null, campuses: same.map((h) => h.name), countries: [...new Set(same.map((h) => h.country))] };
      return { name: n, hit: hits[0] ?? null, campuses: [] as string[] };
    }),
  );
}

/** Официальные цифры вузов, названных в вопросе (справочник → каталог) и их страны. */
export async function uniBlock(query: string): Promise<{ text: string; countries: string[] }> {
  const found = await resolveUnis(query).catch(() => []);
  if (!found.length) return { text: "", countries: [] };
  const hits = found.map((f) => f.hit).filter((h): h is NonNullable<typeof h> => Boolean(h));
  const facts = hits.length ? await uniFacts(hits.map((h) => ({ name: h.name, country: h.country, web: h.web })), "ru").catch(() => hits.map(() => null)) : [];
  const lines = found.map((f) => {
    if (!f.hit) {
      return f.campuses.length
        ? `- ${f.name}: в справочнике несколько кампусов (${f.campuses.slice(0, 4).join("; ")}) — цифры разные, спроси, какой кампус имеется в виду, и не называй цифры без этого.`
        : `- ${f.name}: в справочнике вузов не найден — сверяй на официальном сайте.`;
    }
    const i = hits.indexOf(f.hit);
    return uniFactsLine(f.hit.name, f.hit.country, facts[i] ?? null) ?? `- ${f.hit.name} (${f.hit.country}): официальных цифр в каталоге нет — не называй цифры приёма и SAT, предложи сверить на сайте вуза${f.hit.web ? ` (${f.hit.web})` : ""}.`;
  });
  return { text: lines.join("\n"), countries: [...new Set([...hits.map((h) => h.country), ...found.flatMap((f) => ("countries" in f ? f.countries ?? [] : []))])] };
}

/** Ключевое о странах ученика (аттестат, подготовительный год, гранты) — для советов без вопроса. */
export function countriesBrief(countries: string[], perCountry = 2): string {
  const seen = new Set<string>();
  const facts = countries
    .filter((c) => c !== "UZ")
    .slice(0, 3)
    .flatMap((c) =>
      searchKnowledge(index(), `аттестат 11 лет подготовительный год foundation стипендия грант бакалавриат ${countryName(c)}`, { profileCountries: [c], limit: perCountry + 2 })
        .filter((f) => f.countries?.includes(c))
        .slice(0, perCountry),
    )
    .filter((f) => (seen.has(f.id) ? false : (seen.add(f.id), true)));
  return facts.length ? formatKnowledge(facts, 360) : "";
}
