// Проверенные знания Юни из исследования UniHelper (декабрь 2026): факты с официальных страниц — URL и дословная цитата.
// Каждую цитату сверили дважды: исследователь по скачанному тексту страницы и scripts/knowledge/verify.mjs.
// Формат — KnowledgeFact (lib/knowledge.ts); проверка полей — lib/knowledgeData.test.ts. Обновлять раз в сезон.
import type { KnowledgeFact } from "@/lib/knowledge";
import tests from "./tests.json";
import essays from "./essays.json";
import admissionsEurope from "./admissions_europe.json";
import admissionsWorld from "./admissions_world.json";
import uzbekistan from "./uzbekistan.json";
import scholarships from "./scholarships.json";
import germanyOps from "./germany_ops.json";

export const KNOWLEDGE_FILES: Record<string, KnowledgeFact[]> = {
  tests: tests as KnowledgeFact[],
  essays: essays as KnowledgeFact[],
  admissions_europe: admissionsEurope as KnowledgeFact[],
  admissions_world: admissionsWorld as KnowledgeFact[],
  uzbekistan: uzbekistan as KnowledgeFact[],
  scholarships: scholarships as KnowledgeFact[],
  germany_ops: germanyOps as KnowledgeFact[],
};
