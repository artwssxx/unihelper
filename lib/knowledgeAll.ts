// Все проверенные знания Юни одним списком: исследование (data/knowledge) + стипендии и факты стран каталога.
// Отдельно от lib/server/knowledge, чтобы тесты проверяли те же данные, что видит Юни.
import type { KnowledgeFact } from "./knowledge";
import { countryFact, scholarshipFact, type CountryFactRecord, type ScholarshipRecord } from "./knowledgeSources";
import { KNOWLEDGE_FILES } from "@/data/knowledge";
import schEurope from "@/data/catalog/scholarships/europe.json";
import schWorld from "@/data/catalog/scholarships/world.json";
import schAdded from "@/data/catalog/scholarships/added.json";
import cfAmericas from "@/data/catalog/country_facts/americas.json";
import cfAsia from "@/data/catalog/country_facts/asia.json";
import cfEurope from "@/data/catalog/country_facts/europe.json";
import cfEurope2 from "@/data/catalog/country_facts/europe2.json";
import cfWorld2 from "@/data/catalog/country_facts/world2.json";

export function allKnowledge(): KnowledgeFact[] {
  const sch = [...schEurope, ...schWorld, ...schAdded] as unknown as ScholarshipRecord[];
  const cf = [...cfAmericas, ...cfAsia, ...cfEurope, ...cfEurope2, ...cfWorld2] as unknown as CountryFactRecord[];
  return [...Object.values(KNOWLEDGE_FILES).flat(), ...sch.map(scholarshipFact), ...cf.map(countryFact)];
}
