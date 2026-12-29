import "server-only";
import { buildIndex, formatKnowledge, searchKnowledge, type KnowledgeIndex } from "@/lib/knowledge";
import { allKnowledge } from "@/lib/knowledgeAll";
import { uniFactsLine, uniMentions } from "@/lib/uniMentions";
import { countryName } from "@/lib/countries";
import { searchUniversities } from "./uniDirectory";
import { uniFacts } from "./uniFacts";

// База знаний Юни: исследование (data/knowledge) + стипендии и факты стран каталога. Индекс строится один раз на инстанс.
let IDX: KnowledgeIndex | null = null;

function index(): KnowledgeIndex {
  IDX ??= buildIndex(allKnowledge());
  return IDX;
}

/** Факты под вопрос: блок для промпта или "" (по теме ничего нет). */
export function knowledgeBlock(query: string, profileCountries: string[] = [], limit = 6): string {
  const facts = searchKnowledge(index(), query, { profileCountries, limit });
  return facts.length ? formatKnowledge(facts) : "";
}

/** Официальные цифры вузов, названных в вопросе (справочник → каталог). "" — вузов нет или данных нет. */
export async function uniBlock(query: string): Promise<string> {
  const names = uniMentions(query, 3);
  if (!names.length) return "";
  const hits = (await Promise.all(names.map((n) => searchUniversities(n, undefined, 1).then((h) => h[0] ?? null).catch(() => null)))).filter(
    (h): h is NonNullable<typeof h> => Boolean(h),
  );
  if (!hits.length) return "";
  const facts = await uniFacts(hits.map((h) => ({ name: h.name, country: h.country, web: h.web })), "ru").catch(() => hits.map(() => null));
  return hits
    .map((h, i) => uniFactsLine(h.name, h.country, facts[i]) ?? `- ${h.name} (${h.country}): официальных цифр в каталоге нет — сверяй на сайте вуза${h.web ? ` (${h.web})` : ""}.`)
    .join("\n");
}

/** Ключевое о странах ученика (аттестат, подготовительный год, гранты) — для советов без вопроса. */
export function countriesBrief(countries: string[], perCountry = 2): string {
  const seen = new Set<string>();
  const facts = countries
    .filter((c) => c !== "UZ")
    .slice(0, 3)
    .flatMap((c) => searchKnowledge(index(), `аттестат 11 лет подготовительный год foundation стипендия грант бакалавриат ${countryName(c)}`, { profileCountries: [c], limit: perCountry + 2 }).filter((f) => f.countries?.includes(c)).slice(0, perCountry))
    .filter((f) => (seen.has(f.id) ? false : (seen.add(f.id), true)));
  return facts.length ? formatKnowledge(facts, 360) : "";
}
