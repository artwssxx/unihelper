import "server-only";
import { buildIndex, formatKnowledge, searchKnowledge, type KnowledgeFact, type KnowledgeIndex } from "@/lib/knowledge";
import { countryFact, scholarshipFact, type CountryFactRecord, type ScholarshipRecord } from "@/lib/knowledgeSources";
import { uniFactsLine, uniMentions } from "@/lib/uniMentions";
import { KNOWLEDGE_FILES } from "@/data/knowledge";
import schEurope from "@/data/catalog/scholarships/europe.json";
import schWorld from "@/data/catalog/scholarships/world.json";
import cfAmericas from "@/data/catalog/country_facts/americas.json";
import cfAsia from "@/data/catalog/country_facts/asia.json";
import cfEurope from "@/data/catalog/country_facts/europe.json";
import { searchUniversities } from "./uniDirectory";
import { uniFacts } from "./uniFacts";

// База знаний Юни: исследование (data/knowledge) + стипендии и факты стран каталога. Индекс строится один раз на инстанс.
let IDX: KnowledgeIndex | null = null;

export function allKnowledge(): KnowledgeFact[] {
  const sch = [...schEurope, ...schWorld] as unknown as ScholarshipRecord[];
  const cf = [...cfAmericas, ...cfAsia, ...cfEurope] as unknown as CountryFactRecord[];
  return [...Object.values(KNOWLEDGE_FILES).flat(), ...sch.map(scholarshipFact), ...cf.map(countryFact)];
}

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
