// Открытые наборы о вузах (источники-кандидаты аудита): факты каталога и Wikidata ID.
//   npm run ingest -- open_institutions [--only=europe,aclas,brightkey] [--file=<папка с выгрузками>] [--limit=N] [--dry-run]
// Без --file файлы скачиваются по закреплённым версиям (коммит GitHub / ревизия Hugging Face):
//   europe_universities_dataset — universities_europe.csv + sources.csv (CC BY 4.0, Ali Soltanhosseini / DataBizex).
//     Факты: студенты (примерно), иностранцы (если число названо), тип вуза, язык обучения. rank_qs/rank_us_news — не берём.
//     Строки без ссылок на первоисточники (17 стран из 22) — verification_status «unverified». Вузы не создаём.
//   aclas_recognition_census — global-recognition-census-2026.csv (CC BY 4.0): только Wikidata QID в institution_ids
//     (по ROR из Wikidata, иначе по домену в стране при совпадении названия); recognition_score не берём, вузы не создаём.
//   brightkey — countries.csv (виза после учёбы, как подавать, ориентир платы) и universities.csv (студенты, доля
//     иностранцев) — CC BY 4.0, всё «unverified»; tier/score авторов не берём, вузы не создаём.
//   listbase_world_universities — не загружаем: 10 152 из 10 239 записей совпадают с Hipo (название + домены),
//     остальное — старые записи Hipo; новых фактов нет (проверено 2026-12-03 по релизу v2026.08).

import {
  aclasRecord, brightkeyCountry, brightkeyUniversity, europeRecord, planWikidata, type AclasRec, type BrightkeyUni, type EuropeRec, type EuropeSource,
} from "@/lib/ingest/openInstitutions";
import { csvRecords } from "@/lib/ingest/stream";
import {
  addInstitutionIds, ensureSource, finishRun, idsOf, institutionsByRor, recordRelease, startRun, updateReleaseCount, type SourceRow,
} from "@/lib/server/ingest";
import { chunksOf, countryIndexes, matchIn, obtain, saveFacts, sha256, toRows } from "./openDataCommon";
import type { Ctx } from "./run";

const EU_COMMIT = "d2be0db7a7db47d9193ba86beae960ec47575a72";
const EU_RAW = `https://raw.githubusercontent.com/DataBizex/Europe-universities-dataset/${EU_COMMIT}/data`;
const EU_FILE = `https://github.com/DataBizex/Europe-universities-dataset/blob/${EU_COMMIT}/data/universities_europe.csv`;
const BK_COMMIT = "20653b9f9e325858dc1e9598e544ba85cd282b80";
const BK_RAW = `https://raw.githubusercontent.com/brightkey-edu/brightkey-university-dataset/${BK_COMMIT}/data`;
const BK_BLOB = `https://github.com/brightkey-edu/brightkey-university-dataset/blob/${BK_COMMIT}/data`;
const ACLAS_REV = "842388e5c3fb2565fbc9dc1ed997fe07d2561dd6";
const ACLAS_URL = `https://huggingface.co/datasets/ACLASCollege/academic-database-recognition-2026/resolve/${ACLAS_REV}/global-recognition-census-2026.csv`;

const SOURCES: Record<string, SourceRow> = {
  europe_universities_dataset: {
    id: "europe_universities_dataset", name: "European Universities Reference Dataset", publisher: "Ali Soltanhosseini (DataBizex)",
    url: "https://github.com/DataBizex/Europe-universities-dataset", geography: "global", data_categories: ["institutions"],
    license: "Data CC BY 4.0 (DATA_LICENSE.md); scripts MIT", attribution: "Credit Ali Soltanhosseini (databizex.com), link the licence, note changes",
    commercial_use: "yes", redistribution: "yes", status: "candidate",
  },
  aclas_recognition_census: {
    id: "aclas_recognition_census", name: "Global Recognition Census 2026 (Academic Database Recognition 2026)", publisher: "ACLASCollege (Hugging Face account)",
    url: "https://huggingface.co/datasets/ACLASCollege/academic-database-recognition-2026", geography: "global", data_categories: ["identifiers"],
    license: "CC BY 4.0 (Hugging Face card)", attribution: "Credit ACLASCollege, Academic Database Recognition 2026, CC BY 4.0",
    commercial_use: "yes", redistribution: "yes", status: "candidate",
  },
  brightkey: {
    id: "brightkey", name: "BrightKey Independent University Rankings Dataset", publisher: "BrightKey",
    url: "https://github.com/brightkey-edu/brightkey-university-dataset", geography: "global", data_categories: ["institutions"],
    license: "CC BY 4.0 for data/*.csv, datapackage.json and METHODOLOGY.md; editorial profiles on brightkey.co excluded",
    attribution: "BrightKey (2026), BrightKey Independent University Rankings Dataset, CC BY 4.0", commercial_use: "yes", redistribution: "yes", status: "candidate",
  },
};

type Counters = Record<string, number>;

/** Запуск одного источника: релиз, журнал, запись; в dry-run — только счётчики и примеры. */
async function withRun(ctx: Ctx, sourceId: string, release: { version: string; released_at: string | null; url: string; checksum: string | null; records: number }, c: Counters, body: () => Promise<void>) {
  if (ctx.dryRun) return body();
  await ensureSource(SOURCES[sourceId]);
  const releaseId = await recordRelease(sourceId, release);
  const runId = await startRun(sourceId, releaseId);
  try {
    await body();
    await updateReleaseCount(releaseId, release.records);
    await finishRun(runId, c.failed ? "partial" : "ok", c);
  } catch (e) {
    await finishRun(runId, "failed", c, String(e).slice(0, 500));
    throw e;
  }
}

async function europe(ctx: Ctx, index: ReturnType<typeof countryIndexes>): Promise<Counters> {
  const c: Counters = { rows: 0, kept: 0, with_sources: 0, matched_host: 0, matched_domain: 0, matched_name: 0, unmatched: 0, duplicate: 0, facts: 0, facts_unverified: 0, invalid: 0, failed: 0 };
  const uni = await obtain(ctx, `${EU_RAW}/universities_europe.csv`);
  const src = await obtain(ctx, `${EU_RAW}/sources.csv`);
  const sources = new Map<string, EuropeSource[]>();
  for await (const r of csvRecords(chunksOf(src.buf.toString("utf8")))) {
    const k = r.institution_external_id?.trim();
    if (k && r.url) sources.set(k, [...(sources.get(k) ?? []), { url: r.url.trim(), what: r.what_it_provided ?? "" }]);
  }
  const recs: EuropeRec[] = [];
  for await (const r of csvRecords(chunksOf(uni.buf.toString("utf8")))) {
    c.rows++;
    const rec = europeRecord(r, sources.get(r.external_id?.trim() ?? "") ?? [], EU_FILE);
    if (!rec) continue;
    recs.push(rec);
    if (ctx.limit && recs.length >= ctx.limit) break;
  }
  c.kept = recs.length;
  c.with_sources = recs.filter((r) => r.verified).length;
  ctx.log(`europe: ${uni.from}; строк ${c.rows}, с первоисточниками ${c.with_sources}`);
  if (ctx.dryRun) ctx.log("europe примеры:", JSON.stringify(recs.slice(0, 2)).slice(0, 1500));
  const release = { version: `git-${EU_COMMIT.slice(0, 7)}`, released_at: "2026-09-18", url: "https://github.com/DataBizex/Europe-universities-dataset", checksum: sha256(uni.buf), records: recs.length };
  await withRun(ctx, "europe_universities_dataset", release, c, async () => {
    const rows: Record<string, unknown>[] = [];
    const seen = new Set<string>();
    const missed: string[] = [];
    for (const r of recs) {
      const m = await matchIn(index, r);
      if (!m) { c.unmatched++; missed.push(`${r.country} ${r.name}`); continue; }
      if (seen.has(m.id)) { c.duplicate++; continue; }
      seen.add(m.id);
      c[`matched_${m.by}`]++;
      if (ctx.dryRun && m.by !== "host") ctx.log(`europe (${m.by}): ${r.name} → ${m.catalogName}`);
      rows.push(...toRows(ctx, "institution", m.id, "europe_universities_dataset", r.facts, c as { invalid: number }));
    }
    c.facts_unverified = rows.filter((r) => r.verification_status === "unverified").length;
    if (missed.length) ctx.log(`europe: не сопоставлено ${missed.length}:`, missed.slice(0, 40).join("; "));
    if (ctx.dryRun) c.facts = rows.length;
    else c.facts = await saveFacts(rows);
  });
  return c;
}

async function aclas(ctx: Ctx, index: ReturnType<typeof countryIndexes>): Promise<Counters> {
  const c: Counters = { rows: 0, kept: 0, by_ror: 0, by_host: 0, by_domain: 0, no_country: 0, unmatched: 0, qid_added: 0, qid_added_by_host: 0, qid_known: 0, qid_taken: 0, inst_has_other_qid: 0, failed: 0 };
  const file = await obtain(ctx, ACLAS_URL);
  const recs: AclasRec[] = [];
  for await (const r of csvRecords(chunksOf(file.buf.toString("utf8")), ["qid", "name", "country", "domain", "website", "ror_id"])) {
    c.rows++;
    const rec = aclasRecord(r);
    if (!rec) continue;
    recs.push(rec);
    if (ctx.limit && recs.length >= ctx.limit) break;
  }
  c.kept = recs.length;
  ctx.log(`aclas: ${file.from}; строк ${c.rows}, с ROR ${recs.filter((r) => r.ror).length}`);
  const release = { version: `hf-${ACLAS_REV.slice(0, 7)}`, released_at: "2026-10-18", url: SOURCES.aclas_recognition_census.url as string, checksum: sha256(file.buf), records: recs.length };
  await withRun(ctx, "aclas_recognition_census", release, c, async () => {
    const existing = await idsOf("wikidata");
    const byRor = await institutionsByRor(recs.map((r) => r.ror).filter((x): x is string => Boolean(x)));
    const pairs: { qid: string; instId: string }[] = [];
    const rest: AclasRec[] = [];
    const viaHost = new Map<string, string>(); // QID → «название ACLAS → название каталога» (для проверки в dry-run)
    for (const r of recs) {
      const id = r.ror ? byRor.get(r.ror) : undefined;
      if (id) { c.by_ror++; pairs.push({ qid: r.qid, instId: id }); } else rest.push(r);
    }
    // Без ROR в каталоге — по домену сайта в той же стране и только при совпадении названия (или синонима) вуза.
    for (const r of rest) {
      if (!r.country) { c.no_country++; continue; }
      const m = await matchIn(index, { country: r.country, host: r.host, name: r.name, city: null }, true);
      if (!m) { c.unmatched++; continue; }
      c[m.by === "host" ? "by_host" : "by_domain"]++;
      pairs.push({ qid: r.qid, instId: m.id });
      viaHost.set(r.qid, `${r.country} ${r.name} → ${m.catalogName} [${r.host}]`);
    }
    const plan = planWikidata(pairs, existing);
    c.qid_known = plan.known;
    c.qid_taken = plan.taken;
    c.inst_has_other_qid = plan.otherQid;
    c.qid_added = plan.add.length;
    c.qid_added_by_host = plan.add.filter((a) => viaHost.has(a.value)).length;
    if (ctx.dryRun) {
      ctx.log("aclas примеры новых QID:", JSON.stringify(plan.add.slice(0, 5)));
      ctx.log("aclas новые QID по домену:\n" + plan.add.filter((a) => viaHost.has(a.value)).slice(0, 60).map((a) => `  ${a.value} ${viaHost.get(a.value)}`).join("\n"));
    }
    else await addInstitutionIds(plan.add);
  });
  return c;
}

async function brightkey(ctx: Ctx, index: ReturnType<typeof countryIndexes>): Promise<Counters> {
  const c: Counters = { countries: 0, country_facts: 0, universities: 0, matched_host: 0, matched_domain: 0, matched_name: 0, unmatched: 0, uni_facts: 0, invalid: 0, failed: 0 };
  const ctry = await obtain(ctx, `${BK_RAW}/countries.csv`);
  const unis = await obtain(ctx, `${BK_RAW}/universities.csv`);
  const asOf = "2026";
  const countryRows: Record<string, unknown>[] = [];
  for await (const r of csvRecords(chunksOf(ctry.buf.toString("utf8")))) {
    const x = brightkeyCountry(r, `${BK_BLOB}/countries.csv`, asOf);
    if (!x) continue;
    c.countries++;
    countryRows.push(...toRows(ctx, "country", x.country, "brightkey", x.facts, c as { invalid: number }));
  }
  const recs: BrightkeyUni[] = [];
  for await (const r of csvRecords(chunksOf(unis.buf.toString("utf8")))) {
    const u = brightkeyUniversity(r, `${BK_BLOB}/universities.csv`, asOf);
    if (!u) continue;
    recs.push(u);
    if (ctx.limit && recs.length >= ctx.limit) break;
  }
  c.universities = recs.length;
  ctx.log(`brightkey: ${ctry.from}; стран ${c.countries}, вузов ${recs.length}`);
  if (ctx.dryRun) ctx.log("brightkey примеры:", JSON.stringify(countryRows.slice(0, 3)).slice(0, 1500));
  const release = { version: `git-${BK_COMMIT.slice(0, 7)}`, released_at: "2026-07-26", url: SOURCES.brightkey.url as string, checksum: sha256(Buffer.concat([ctry.buf, unis.buf])), records: c.countries + recs.length };
  await withRun(ctx, "brightkey", release, c, async () => {
    const rows: Record<string, unknown>[] = [];
    const seen = new Set<string>();
    for (const u of recs) {
      const m = await matchIn(index, u);
      if (!m || seen.has(m.id)) {
        c.unmatched++;
        if (ctx.dryRun) ctx.log(`brightkey: не сопоставлено ${u.country} ${u.name}`);
        continue;
      }
      seen.add(m.id);
      c[`matched_${m.by}`]++;
      if (ctx.dryRun && m.by !== "host") ctx.log(`brightkey (${m.by}): ${u.name} → ${m.catalogName}`);
      rows.push(...toRows(ctx, "institution", m.id, "brightkey", u.facts, c as { invalid: number }));
    }
    if (ctx.dryRun) {
      c.country_facts = countryRows.length;
      c.uni_facts = rows.length;
    } else {
      c.country_facts = await saveFacts(countryRows);
      c.uni_facts = await saveFacts(rows);
    }
  });
  return c;
}

export async function run(ctx: Ctx): Promise<Record<string, number>> {
  const only = (process.argv.find((a) => a.startsWith("--only="))?.split("=")[1] ?? "europe,aclas,brightkey").split(",").map((s) => s.trim());
  const index = countryIndexes();
  const out: Record<string, number> = {};
  const steps: [string, (ctx: Ctx, index: ReturnType<typeof countryIndexes>) => Promise<Counters>][] = [["europe", europe], ["brightkey", brightkey], ["aclas", aclas]];
  for (const [name, step] of steps) {
    if (!only.includes(name)) continue;
    const c = await step(ctx, index);
    ctx.log(name, JSON.stringify(c));
    for (const [k, v] of Object.entries(c)) out[`${name}_${k}`] = v;
  }
  ctx.log("listbase_world_universities: не загружается — копия списка Hipo без новых фактов");
  return out;
}
