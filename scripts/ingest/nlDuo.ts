// DUO (Нидерланды, открытые данные об образовании): программы бакалавриата и магистратуры WO/HBO из реестра RIO
// (CROHO + предложения вузов: город, форма, язык обучения, ECTS), вузы по BRIN, число студентов на 1 октября.
// Наборы — CKAN onderwijsdata.duo.nl (лицензия CC BY 4.0: в CKAN «cc-by», на data.overheid.nl — CC-BY (4.0)):
//   ho_opleidingsoverzicht (HO Opleidingsoverzicht), adressen_ho (instellingenho.csv), rio_nfo_po_vo_vavo_mbo_ho (связи
//   поставщик → BRIN и правление → поставщик), p01hoinges (ingeschrevenen wo/hbo «niveau opleiding»).
//   npm run ingest -- nl_duo [--dry-run] [--limit=N] [--file=<папка с CSV под именами ниже, вместо скачивания>]
// Вузы — namespace «brin»; факт students_total — сумма по программам последнего года.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildIndex, matchInstitution } from "@/lib/ingest/match";
import { DUO_PROVIDER_ROR, DUO_ROR, DUO_SOURCE, duoBrinMaps, duoInstitution, duoPrograms, duoStudents, type DuoInst } from "@/lib/ingest/nlDuo";
import { csvRecords } from "@/lib/ingest/stream";
import { addAliases, aliasesOf, idsOf, institutionsByRor, institutionsOf, upsertFacts } from "@/lib/server/ingest";
import { savePrograms } from "./programsCommon";
import type { Ctx } from "./run";

const CKAN = "https://onderwijsdata.duo.nl";
const UA = "Mozilla/5.0 (compatible; catalog-ingest)";
const LICENSE = "CC BY 4.0";
const ATTRIBUTION = "Bron: Dienst Uitvoering Onderwijs (DUO), Open onderwijsdata (onderwijsdata.duo.nl), CC BY 4.0";

/** Файл → (набор CKAN, имя ресурса). */
const FILES = {
  "ho_opleidingsoverzicht.csv": ["ho_opleidingsoverzicht", "ho_opleidingsoverzicht"],
  "instellingenho.csv": ["adressen_ho", "Adressen van instellingen in het hoger onderwijs"],
  "relaties_onderwijsaanbieders_onderwijsinstellingserkenningen.csv": ["rio_nfo_po_vo_vavo_mbo_ho", "relaties_onderwijsaanbieders_onderwijsinstellingserkenningen"],
  "relaties_onderwijsbesturen_onderwijsaanbieders.csv": ["rio_nfo_po_vo_vavo_mbo_ho", "relaties_onderwijsbesturen_onderwijsaanbieders"],
  "ingeschrevenenwo.csv": ["p01hoinges", "Ingeschrevenen wetenschappelijk onderwijs niveau opleiding in het domein hoger onderwijs"],
  "ingeschrevenenhbo.csv": ["p01hoinges", "Ingeschrevenen hoger beroepsonderwijs niveau opleiding in het domein hoger onderwijs"],
} as const;
type FileName = keyof typeof FILES;

async function get(url: string): Promise<string> {
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await fetch(url, { headers: { "user-agent": UA } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.text();
    } catch (e) {
      if (attempt >= 3) throw new Error(`${url}: ${String(e)}`);
      await new Promise((res) => setTimeout(res, 2000 * attempt));
    }
  }
}

type Pkg = { metadata_modified?: string; resources: { name: string; url: string }[] };

async function load(ctx: Ctx): Promise<{ data: Record<FileName, Record<string, string>[]>; modified: string | null }> {
  const pkgs = new Map<string, Pkg>();
  const data = {} as Record<FileName, Record<string, string>[]>;
  for (const [file, [pkg, res]] of Object.entries(FILES) as [FileName, readonly [string, string]][]) {
    let text: string;
    if (ctx.file) text = readFileSync(join(ctx.file, file), "utf8");
    else {
      if (!pkgs.has(pkg)) pkgs.set(pkg, (JSON.parse(await get(`${CKAN}/api/3/action/package_show?id=${pkg}`)) as { result: Pkg }).result);
      const url = pkgs.get(pkg)!.resources.find((r) => r.name === res)?.url;
      if (!url) throw new Error(`в наборе ${pkg} нет ресурса «${res}»`);
      text = await get(url);
    }
    const rows: Record<string, string>[] = [];
    for await (const r of csvRecords([text])) rows.push(r);
    data[file] = rows;
    ctx.log(`${file}: ${rows.length} строк`);
  }
  return { data, modified: pkgs.get("ho_opleidingsoverzicht")?.metadata_modified?.slice(0, 10) ?? null };
}

export async function run(ctx: Ctx) {
  const today = new Date().toISOString().slice(0, 10);
  const { data, modified } = await load(ctx);
  const insts = new Map<string, DuoInst>();
  for (const r of data["instellingenho.csv"]) {
    const i = duoInstitution(r);
    if (i) insts.set(i.brin, i);
  }
  const brin = duoBrinMaps(data["relaties_onderwijsaanbieders_onderwijsinstellingserkenningen.csv"], data["relaties_onderwijsbesturen_onderwijsaanbieders.csv"], new Set(insts.keys()), today);
  const students = duoStudents([...data["ingeschrevenenwo.csv"], ...data["ingeschrevenenhbo.csv"]]);
  const providers = new Set(Object.keys(DUO_PROVIDER_ROR));
  // BRIN, часть программ которого привязана к отдельному вузу: число студентов и голландское название к нему не пишем.
  const splitBrins = new Set([...providers].map((p) => brin.aanbieder.get(p)).filter((b): b is string => Boolean(b)));
  const { recs: all, skipped } = duoPrograms(data["ho_opleidingsoverzicht.csv"], { insts, brin, students, today, providers });
  const recs = ctx.limit ? all.slice(0, ctx.limit) : all;
  const byLevel = recs.reduce<Record<string, number>>((m, r) => ({ ...m, [r.row.degree_level]: (m[r.row.degree_level] ?? 0) + 1 }), {});
  const english = recs.filter((r) => r.row.languages.includes("en")).length;
  ctx.log(`вузов HO: ${insts.size}, программ: ${all.length} (${JSON.stringify(byLevel)}, на английском: ${english}), пропущено: ${JSON.stringify(skipped)}, студенты — ${students.year}/${students.year ? String(students.year + 1).slice(2) : ""}`);
  const byBrin = recs.filter((r) => insts.has(r.instKey));
  const byProvider = recs.filter((r) => !insts.has(r.instKey));

  if (ctx.dryRun) {
    // Только чтение: как вузы сопоставятся с каталогом (BRIN → ROR из DUO_ROR → домен → название).
    const known = await idsOf("brin");
    const nl = await institutionsOf("NL");
    const idx = buildIndex(nl, await aliasesOf(nl.map((i) => i.id)));
    const rors = await institutionsByRor([...Object.values(DUO_ROR), ...Object.values(DUO_PROVIDER_ROR)]);
    const nameOf = new Map(nl.map((i) => [i.id, i.name]));
    const miss: string[] = [];
    const seen: Record<string, number> = {};
    for (const b of new Set(byBrin.map((r) => r.instKey))) {
      const i = insts.get(b)!;
      const ror = DUO_ROR[b];
      const m = known.has(b) ? { id: known.get(b)!, by: "brin" } : ror && rors.get(ror) ? { id: rors.get(ror)!, by: "ror" } : matchInstitution(idx, { host: i.host, name: i.name, city: i.city });
      if (!m) { miss.push(`${b} ${i.name} (${i.host ?? "без сайта"})`); continue; }
      seen[m.by] = (seen[m.by] ?? 0) + 1;
      ctx.log(`  ${b} ${i.name} → ${nameOf.get(m.id) ?? m.id} (${m.by})`);
    }
    for (const p of new Set(byProvider.map((r) => r.instKey))) ctx.log(`  поставщик ${p} → ${nameOf.get(rors.get(DUO_PROVIDER_ROR[p]) ?? "") ?? "нет в каталоге: программы не сохранятся"} (ror)`);
    ctx.log(`сопоставление: ${JSON.stringify(seen)}, будет создано ${miss.length}: ${miss.join("; ")}`);
  }

  const source = {
    id: DUO_SOURCE, name: "DUO open education data (incl. CROHO programme register)", publisher: "Dienst Uitvoering Onderwijs (DUO), Ministry of Education, Culture and Science",
    url: "https://onderwijsdata.duo.nl/", geography: "NL", license: LICENSE, attribution: ATTRIBUTION, status: "active",
  };
  const release = { version: `ho_opleidingsoverzicht-${modified ?? today}`, released_at: modified, url: `${CKAN}/datasets/ho_opleidingsoverzicht` };
  const c = await savePrograms(ctx, byBrin, { source, release, country: "NL", idNamespace: "brin", rorOf: (r) => DUO_ROR[r.instKey] ?? null, createMissing: true });
  // Поставщики с отдельным вузом в ROR — только по ROR, новых вузов не создаём.
  const p = byProvider.length
    ? await savePrograms(ctx, byProvider, { source, release, country: "NL", idNamespace: "rio_aanbieder", rorOf: (r) => DUO_PROVIDER_ROR[r.instKey] ?? null, createMissing: false })
    : null;
  const counters: Record<string, number> = { ...c, provider_programs: p?.programs ?? 0, provider_saved: p?.saved ?? 0, ...prefixed(skipped), students_year: students.year ?? 0 };
  if (ctx.dryRun) return counters;

  // Голландские названия — синонимы вузов (поиск), число студентов — факт вуза.
  const ids = await idsOf("brin");
  const linked = [...new Set(byBrin.map((r) => r.instKey))].filter((b) => ids.has(b) && !splitBrins.has(b));
  await addAliases(linked.map((b) => ({ institution_id: ids.get(b)!, alias: insts.get(b)!.name, kind: "label" as const, lang: "nl" })));
  const facts = students.year == null ? [] : linked.filter((b) => students.byInst.get(b)).map((b) => ({
    entity_type: "institution",
    entity_id: ids.get(b)!,
    source_id: DUO_SOURCE,
    field: "students_total",
    value: students.byInst.get(b)!,
    unit: null,
    as_of: `${students.year}-10-01`,
    source_url: `${CKAN}/datasets/p01hoinges`,
    note: `Студенты с основной записью в вузе на 1 октября ${students.year} (бакалавриат, магистратура, associate degree и постмагистерские программы, `
      + `все формы обучения; каждый человек учтён один раз во всём высшем образовании Нидерландов). Сумма по программам: клетки 1–4 DUO публикует как 4, `
      + `поэтому итог может быть завышен на несколько человек. BRIN ${b}.`,
  }));
  const savedFacts = await upsertFacts(facts);
  ctx.log(`синонимов (nl): ${linked.length}, фактов students_total: ${savedFacts}`);
  return { ...counters, aliases: linked.length, facts: savedFacts };
}

const prefixed = (s: Record<string, number>) => Object.fromEntries(Object.entries(s).map(([k, v]) => [`skip_${k}`, v]));
