// Какие вузы названы в вопросе ученика: «Purdue University», «University of Toronto», «KAIST», «MIT».
// Нужно, чтобы Юни отвечала по официальным цифрам каталога (College Scorecard, национальные базы), а не по памяти.
import type { UniFacts } from "./uniFacts";
import { FACT_FIELDS, formatFact, isFactField } from "./catalogFacts";

/** Сокращения → полное название в справочнике вузов мира. */
export const UNI_ACRONYMS: Record<string, string> = {
  MIT: "Massachusetts Institute of Technology",
  CALTECH: "California Institute of Technology",
  UCLA: "University of California, Los Angeles",
  NYU: "New York University",
  NYUAD: "New York University Abu Dhabi",
  CMU: "Carnegie Mellon University",
  UPENN: "University of Pennsylvania",
  UCL: "University College London",
  KCL: "King's College London",
  LSE: "London School of Economics",
  ETH: "ETH Zurich",
  EPFL: "École Polytechnique Fédérale de Lausanne",
  TUM: "Technical University of Munich",
  LMU: "Ludwig Maximilian University of Munich",
  KIT: "Karlsruhe Institute of Technology",
  RWTH: "RWTH Aachen University",
  KAIST: "Korea Advanced Institute of Science and Technology",
  POSTECH: "Pohang University of Science and Technology",
  UNIST: "Ulsan National Institute of Science and Technology",
  SNU: "Seoul National University",
  HKU: "University of Hong Kong",
  HKUST: "Hong Kong University of Science and Technology",
  CUHK: "Chinese University of Hong Kong",
  NUS: "National University of Singapore",
  NTU: "Nanyang Technological University",
  KAUST: "King Abdullah University of Science and Technology",
  METU: "Middle East Technical University",
  ODTU: "Middle East Technical University",
  ITU: "Istanbul Technical University",
  ELTE: "Eötvös Loránd University",
  BME: "Budapest University of Technology and Economics",
  AUCA: "American University of Central Asia",
  WIUT: "Westminster International University in Tashkent",
  KIMEP: "KIMEP University",
};

const KEYWORD =
  /\b(University|Universit[äaéày]t?|Universiteit|Université|Università|Universidad|Uniwersytet|Universiteti|College|Institute|Institut|Instituto|Politecnico|Polytechnic|Polytechnique|Hochschule|Academy|Akademie|School of)\b/;
const LINK = new Set(["of", "de", "di", "da", "del", "der", "des", "du", "the", "and", "&", "für", "fur", "for", "at", "in", "la", "le", "von"]);
const NOT_START = new Set(["I", "In", "At", "The", "My", "Is", "Can", "What", "How", "Which", "Should", "Do", "Does", "And", "Or", "For", "To", "A"]);

/** Названия вузов в тексте (латиница + известные сокращения), не больше `max`. */
export function uniMentions(text: string, max = 3): string[] {
  const out: string[] = [];
  const push = (s: string) => {
    const v = s.trim().replace(/[,.;:!?]+$/, "");
    if (v.length >= 3 && !out.some((x) => x.toLowerCase() === v.toLowerCase())) out.push(v);
  };
  // Сокращения — целым словом, в любом регистре кроме совсем строчного «mit» внутри предложения.
  for (const m of text.matchAll(/(?<![\p{L}\p{N}])([A-Za-z]{2,7})(?![\p{L}\p{N}])/gu)) {
    const up = m[1].toUpperCase();
    if (UNI_ACRONYMS[up] && (m[1] === up || m[1].length >= 4)) push(UNI_ACRONYMS[up]);
  }
  // Фразы из слов с заглавной (и связок of/de/…) вокруг ключевого слова.
  const words = text.split(/(\s+)/);
  let run: string[] = [];
  const flush = () => {
    while (run.length && LINK.has(run[run.length - 1].toLowerCase())) run.pop();
    while (run.length && (LINK.has(run[0].toLowerCase()) || NOT_START.has(run[0]))) run.shift();
    const phrase = run.join(" ");
    if (run.length >= 2 && KEYWORD.test(phrase)) push(phrase);
    run = [];
  };
  for (const w of words) {
    if (/^\s+$/.test(w) || !w) continue;
    const clean = w.replace(/^[«"“(]+|[»"”),.;:!?]+$/g, "");
    const capital = /^[A-ZÀ-ÖØ-ÞĀ-Ž]/.test(clean) && /^[\p{L}'’.-]+$/u.test(clean);
    if (capital || (run.length && LINK.has(clean.toLowerCase()))) run.push(clean);
    else flush();
    if (/[,.;:!?»")]$/.test(w) && !/^[A-Z]\.$/.test(w)) flush();
  }
  flush();
  return out.slice(0, max);
}

const pct = (v: number | null | undefined) => (v == null ? null : `${Math.round(v * 1000) / 10}%`.replace(".", ","));
const usd = (v: number | null | undefined) => (v == null ? null : `$${Math.round(v).toLocaleString("en-US")}`);

/** Строка для промпта Юни: только официальные цифры каталога, с источником. null — данных нет. */
export function uniFactsLine(name: string, country: string, f: UniFacts | null): string | null {
  if (!f) return null;
  const parts: string[] = [];
  if (f.city) parts.push(`город ${f.city}`);
  if (f.founded) parts.push(`основан в ${f.founded}`);
  if (f.us) {
    const u = f.us;
    const us = [
      u.acceptance != null ? `доля принятых ${pct(u.acceptance)}` : null,
      u.sat25 != null && u.sat75 != null ? `SAT у середины поступивших ${u.sat25}–${u.sat75} (25–75 перцентиль)` : null,
      u.undergrads != null ? `студентов бакалавриата ${u.undergrads.toLocaleString("ru-RU")}` : null,
      u.intlShare != null ? `иностранцев ${pct(u.intlShare)}` : null,
      u.tuition != null ? `обучение и сборы для приезжих ${usd(u.tuition)} в год` : null,
      u.total != null ? `полная стоимость года ${usd(u.total)}` : null,
    ].filter(Boolean);
    if (us.length) parts.push(`${u.campus ? `цифры по кампусу ${u.campus}: ` : ""}${us.join(", ")} [источник: College Scorecard${u.release ? `, ${u.release}` : ""}]`);
  }
  const kf = (f.keyFacts ?? [])
    .filter((x) => !x.unverified && isFactField(x.field))
    .map((x) => {
      const v = formatFact(x);
      return v ? `${FACT_FIELDS[x.field as keyof typeof FACT_FIELDS].label}: ${v}` : null;
    })
    .filter(Boolean);
  if (kf.length) parts.push(`${kf.join("; ")} [источник: национальные базы данных каталога]`);
  if (f.programs) parts.push(`программ в национальных базах: ${f.programs}`);
  if (!parts.length) return null;
  if (!f.us && !kf.length) parts.push("официальных цифр приёма в каталоге нет — не называй долю принятых и баллы SAT, предложи сверить на сайте вуза");
  return `- ${name} (${country}): ${parts.join("; ")}`;
}
