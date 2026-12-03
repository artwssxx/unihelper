// Европейские реестры (источники владельца): части --part=eter | deqar | europass_qdr | qqi (без --part — все по очереди).
//   NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=… npm run -s ingest -- europe_registers [--part=…] [--dry-run] [--limit=N] [--file=<папка>]
// --file — папка с ранее скачанными файлами (eter-heis.json, <код>-ttl_N.zip); чего нет — скачивается.
// Аудит и лицензии — docs/data-sources/added/europe_registers.json (карточки источников оттуда же передаются в ensureSource).
//
//   eter — ETER / EHESO Microdata, публичный API eter-project.com/api/4.0 (CC BY 4.0 по политике доступа EHESO).
//     Факты: students_total, students_undergrad, students_intl, intl_share, staff_academic, founded, institution_type.
//     ID: eter, deqar. Синонимы: местное и английское название, сокращение. Сопоставление: ID → ROR → домен/название.
//     Новые вузы — только из ETER, только с бакалавриатом/магистратурой и не в странах других агентов (и не больше 40%).
//   deqar — DEQAR (EQAR) в Europass QDR: наборы «European Union» и профиль AMS (Turtle). Факт qa_result. Вузы не создаём.
//     Прямой Web API DEQAR требует регистрации, страница выгрузок eqar.eu закрыта JS-проверкой — не обходим.
//   europass_qdr — программы EQF 6–7 из страновых наборов QDR: AT, BE (Фландрия), LV, SI, MT, GR. Вузы не создаём.
//   qqi — Ирландия: Irish Register of Qualifications (QQI публикует в QDR): программы + recognized_by и programs_count.

import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import {
  COUNTRY_LANG, dedupeQdr, ETER_FIELDS, eterFacts, eterMerge, eterNames, qaFact, qaRecords, qaSummaries, qdrPrograms, qdrProgramRec,
  qdrQualifications, type EqfFallback, type EterHei, type EterRow, type QaOrg, type QdrQual,
} from "@/lib/ingest/europeRegisters";
import { parseTurtle, zipEntries } from "@/lib/ingest/europeRegistersTtl";
import { factProblems, factRow, sameKeyBatches, type FactDraft } from "@/lib/ingest/factDraft";
import { buildIndex, matchInstitution, type InstIndex } from "@/lib/ingest/match";
import { normName } from "@/lib/ingest/normalize";
import type { ProgramRec } from "@/lib/ingest/programs";
import {
  addAliases, addInstitutionIds, aliasesOf, ensureSource, finishRun, idsOf, insertInstitution, institutionsByRor, institutionsOf, recordRelease,
  startRun, updateReleaseCount, upsertFacts, upsertPrograms, type SourceRow,
} from "@/lib/server/ingest";
import type { Ctx } from "./run";

type Counters = Record<string, number>;

const UA = "Mozilla/5.0 (compatible; catalog-ingest)";
const ETER_API = "https://eter-project.com/api/4.0";
const QDR_DCAT = "https://europa.eu/europass/qdr/open-data/dcat";
const TODAY = new Date().toISOString().slice(0, 10);

/** Страны, где программы и вузы загружают другие агенты (национальные базы): здесь вузы не создаём, программы QDR не берём. */
const OTHER_AGENTS = new Set(["FR", "AU", "US", "PL", "FI", "IT", "ES", "NL", "SE", "NO", "DK", "EE", "PT", "GB"]);

/** Наборы QDR с программами бакалавриата/магистратуры (EQF 6–7) и страна. Остальные — см. отчёт и аудит. */
// fallback — можно ли брать степень только по EQF, когда в названии нет «бакалавр/магистр»: AT (studienwahl.at — только программы
// вузов), SI и IE для EQF 6 («diplomirani … (UN)», «Computer Science»); EQF 7 без «магистра» в SI/LV/IE — ординатура,
// специализации, сертификаты. BE, MT, GR — только по названию.
const QDR_COUNTRIES: Record<string, { country: string; fallback: EqfFallback }> = {
  aut: { country: "AT", fallback: { 6: true, 7: true } },
  bel: { country: "BE", fallback: { 6: false, 7: false } },
  lva: { country: "LV", fallback: { 6: false, 7: false } },
  svn: { country: "SI", fallback: { 6: true, 7: false } },
  mlt: { country: "MT", fallback: { 6: false, 7: false } },
  grc: { country: "GR", fallback: { 6: false, 7: false } },
};

// ── Карточки источников (аудит) ────────────────────────────────────────────

let AUDIT: Record<string, SourceRow> | null = null;
function source(id: string): SourceRow {
  if (!AUDIT) {
    const list = JSON.parse(readFileSync(join(process.cwd(), "docs/data-sources/added/europe_registers.json"), "utf8")) as SourceRow[];
    AUDIT = Object.fromEntries(list.map((r) => [r.id, r]));
  }
  const row = AUDIT[id];
  if (!row) throw new Error(`нет карточки источника ${id} в docs/data-sources/added/europe_registers.json`);
  return row;
}

// ── Загрузка ───────────────────────────────────────────────────────────────

async function fetchBuf(url: string, init: RequestInit = {}, tries = 3): Promise<Buffer> {
  let last: unknown = null;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { ...init, headers: { "user-agent": UA, accept: "*/*", ...(init.headers as Record<string, string> | undefined) } });
      if (!r.ok) throw new Error(`HTTP ${r.status} ${url}`);
      if (/text\/html/i.test(r.headers.get("content-type") ?? "")) throw new Error(`вместо данных HTML (${url})`);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) {
      last = e;
      if (String(e).includes("HTML")) break;
      await new Promise((res) => setTimeout(res, 2000 * (i + 1)));
    }
  }
  throw last instanceof Error ? last : new Error(String(last));
}

function findFile(dir: string, name: string, depth = 0): string | null {
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (e === name && statSync(p).isFile()) return p;
    if (depth < 3 && statSync(p).isDirectory()) {
      const hit = findFile(p, name, depth + 1);
      if (hit) return hit;
    }
  }
  return null;
}

async function obtain(ctx: Ctx, url: string, name: string, init?: RequestInit): Promise<{ buf: Buffer; from: string }> {
  if (ctx.file) {
    const p = findFile(ctx.file, name);
    if (p) return { buf: readFileSync(p), from: p };
  }
  return { buf: await fetchBuf(url, init), from: url };
}

const sha256 = (b: Buffer) => createHash("sha256").update(b).digest("hex");

let DCAT: string | null = null;
/** Ссылки на части набора QDR в Turtle (country/aut, ap/ams …) из DCAT-каталога. */
async function qdrUrls(code: string): Promise<{ url: string; name: string }[]> {
  DCAT ??= (await fetchBuf(QDR_DCAT)).toString("utf8");
  const re = new RegExp(`<(${QDR_DCAT.replace(/[.]/g, "\\.")}/download\\?url=http://data\\.europa\\.eu/snb/data/downloadable/${code}/ttl/[^>]+\\.zip)>`, "g");
  const urls = [...new Set([...DCAT.matchAll(re)].map((m) => m[1]))].sort();
  if (!urls.length) throw new Error(`в каталоге QDR нет набора ${code}`);
  return urls.map((url) => ({ url, name: basename(url) }));
}

/** Графы всех файлов набора QDR по очереди (архив целиком в памяти, файлы распаковываются по одному). */
async function* qdrGraphs(ctx: Ctx, code: string, filter: RegExp, info: { bytes: number; hash: ReturnType<typeof createHash> }) {
  for (const part of await qdrUrls(code)) {
    const { buf, from } = await obtain(ctx, part.url, part.name);
    info.bytes += buf.length;
    info.hash.update(buf);
    ctx.log(`${code}: ${from} (${Math.round(buf.length / 1e6)} МБ)`);
    for (const e of zipEntries(buf)) {
      if (!filter.test(e.name)) continue;
      yield parseTurtle(e.read().toString("utf8"));
    }
  }
}

// ── Общее: журнал запуска, вузы, факты ─────────────────────────────────────

async function withRun(ctx: Ctx, sourceId: string, release: { version: string; released_at: string | null; url: string; checksum: string | null; records: number }, c: Counters, body: () => Promise<void>) {
  if (ctx.dryRun) return body();
  await ensureSource(source(sourceId));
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

function countryIndexes() {
  const cache = new Map<string, Promise<InstIndex>>();
  return (country: string) => {
    let p = cache.get(country);
    if (!p) {
      p = (async () => {
        const insts = await institutionsOf(country);
        return buildIndex(insts, insts.length ? await aliasesOf(insts.map((i) => i.id)) : []);
      })();
      cache.set(country, p);
    }
    return p;
  };
}
type Index = ReturnType<typeof countryIndexes>;

/** Вуз страны по домену, затем по каждому из названий. */
async function matchByNames(index: Index, country: string, host: string | null, names: string[], city: string | null) {
  const idx = await index(country);
  for (const name of names) {
    const m = matchInstitution(idx, { host, name, city });
    if (m) return m;
  }
  return null;
}

function toRows(ctx: Ctx, entityType: "institution", entityId: string, sourceId: string, facts: FactDraft[], c: Counters) {
  const rows: Record<string, unknown>[] = [];
  for (const f of facts) {
    const p = factProblems(f);
    if (p.length) {
      c.invalid = (c.invalid ?? 0) + 1;
      if (c.invalid <= 5) ctx.log("факт отброшен:", entityId, f.field, p.join("; "));
      continue;
    }
    rows.push(factRow(entityType, entityId, sourceId, f));
  }
  return rows;
}

async function saveFacts(rows: Record<string, unknown>[]): Promise<number> {
  let n = 0;
  for (const batch of sameKeyBatches(rows)) n += await upsertFacts(batch);
  return n;
}

// ── ETER ───────────────────────────────────────────────────────────────────

async function eterPart(ctx: Ctx, index: Index): Promise<Counters> {
  const c: Counters = {
    heis: 0, by_id: 0, by_ror: 0, by_host: 0, by_domain: 0, by_name: 0, duplicate: 0, unmatched: 0, create_candidates: 0, created: 0,
    ids: 0, aliases: 0, facts: 0, facts_unverified: 0, invalid: 0, failed: 0,
  };
  const years = (JSON.parse((await fetchBuf(`${ETER_API}/years`)).toString("utf8")) as { year: number }[]).map((y) => y.year).sort((a, b) => a - b).slice(-4);
  const body = JSON.stringify({ filter: { "BAS.REFYEAR.v": { $in: years } }, fieldIds: [...ETER_FIELDS], searchTerms: [] });
  const { buf, from } = await obtain(ctx, `${ETER_API}/HEIs/query`, "eter-heis.json", { method: "POST", headers: { "content-type": "application/json" }, body });
  let heis = eterMerge(JSON.parse(buf.toString("utf8")) as EterRow[]);
  if (ctx.limit) heis = heis.slice(0, ctx.limit);
  c.heis = heis.length;
  ctx.log(`eter: ${from}; годы ${years.join(", ")}; вузов ${heis.length}`);
  if (ctx.dryRun) ctx.log("eter примеры:", JSON.stringify(heis.slice(0, 2).map((h) => ({ h, facts: eterFacts(h, Number(TODAY.slice(0, 4))) }))).slice(0, 2500));

  // Сопоставление (только чтение — и в dry-run).
  const known = await idsOf("eter");
  const byRor = await institutionsByRor(heis.map((h) => h.ror).filter((x): x is string => Boolean(x)));
  const matched: { h: EterHei; id: string; by: string }[] = [];
  const rest: EterHei[] = [];
  for (const h of heis) {
    let id = known.get(h.eterId) ?? null;
    let by = "id";
    if (!id && h.ror) { id = byRor.get(h.ror) ?? null; by = "ror"; }
    if (!id) {
      const m = await matchByNames(index, h.country, h.host, eterNames(h), h.city);
      if (m) { id = m.id; by = m.by; }
    }
    if (id) matched.push({ h, id, by });
    else rest.push(h);
  }
  // Несколько записей ETER на один вуз каталога: оставляем найденную по ID/ROR, иначе с тем же названием, иначе крупнейшую.
  const groups = new Map<string, { h: EterHei; id: string; by: string }[]>();
  for (const m of matched) groups.set(m.id, [...(groups.get(m.id) ?? []), m]);
  const kept: { h: EterHei; id: string; by: string }[] = [];
  for (const g of groups.values()) {
    const best = g.find((m) => m.by === "id") ?? g.find((m) => m.by === "ror") ?? [...g].sort((a, b) => (b.h.students?.v ?? 0) - (a.h.students?.v ?? 0))[0];
    kept.push(best);
    c.duplicate += g.length - 1;
  }
  for (const m of kept) c[`by_${m.by}`]++;
  c.unmatched = rest.length;
  // Создаём только действующие (есть в последнем году данных своей страны: слитые и закрытые вузы ETER ещё держит в прошлых годах)
  // и дающие бакалавриат или магистратуру; в странах других агентов — не создаём.
  const lastYear = new Map<string, number>();
  for (const h of heis) lastYear.set(h.country, Math.max(lastYear.get(h.country) ?? 0, h.year));
  const candidates = rest.filter((h) => !OTHER_AGENTS.has(h.country) && h.year === lastYear.get(h.country) && ((h.bachelor?.v ?? 0) > 0 || (h.master?.v ?? 0) > 0));
  c.create_candidates = candidates.length;
  const tooMany = candidates.length > heis.length * 0.4;
  if (tooMany) ctx.log(`eter: кандидатов на создание ${candidates.length} из ${heis.length} (> 40%) — вузы НЕ создаём`);
  ctx.log("eter: не сопоставлены (кандидаты на создание):", candidates.slice(0, 40).map((h) => `${h.country} ${h.name}`).join("; "));

  const release = { version: `api-4.0-${years.at(-1)}`, released_at: null, url: `${ETER_API}/HEIs/query`, checksum: sha256(buf), records: heis.length };
  await withRun(ctx, "eter", release, c, async () => {
    const all = [...kept];
    if (!tooMany && !ctx.dryRun) {
      const verifiedAt = new Date().toISOString();
      for (const h of candidates) {
        try {
          const id = await insertInstitution({
            // ROR из ETER: этой записи нет в каталоге (проверено institutionsByRor), будущий импорт ROR обновит её, а не задвоит.
            ror_id: h.ror, name: h.name, country_code: h.country, city: h.city, website: h.website ? (/^https?:\/\//i.test(h.website) ? h.website : `https://${h.website}`) : null,
            domains: h.host ? [h.host] : [], types: ["education"], established: h.founded, source_id: "eter", verified_at: verifiedAt,
          });
          all.push({ h, id, by: "created" });
          c.created++;
        } catch (e) {
          c.failed++;
          ctx.log("вуз не создан:", h.eterId, String(e).slice(0, 160));
        }
      }
    }
    const ids = all.flatMap(({ h, id }) => [
      { institution_id: id, namespace: "eter", value: h.eterId },
      ...(h.deqar ? [{ institution_id: id, namespace: "deqar", value: h.deqar }] : []),
    ]);
    const aliases = all.flatMap(({ h, id }) => {
      const out: { institution_id: string; alias: string; kind: "label" | "alias" | "acronym"; lang?: string | null }[] = [];
      if (h.nameLocal) out.push({ institution_id: id, alias: h.nameLocal, kind: "label", lang: COUNTRY_LANG[h.country] ?? null });
      out.push({ institution_id: id, alias: h.name, kind: "label", lang: "en" });
      if (h.acronym && h.acronym.length <= 20) out.push({ institution_id: id, alias: h.acronym, kind: "acronym", lang: null });
      return out;
    });
    const rows = all.flatMap(({ h, id }) => toRows(ctx, "institution", id, "eter", eterFacts(h, Number(TODAY.slice(0, 4))), c));
    c.ids = ids.length;
    c.aliases = aliases.length;
    c.facts_unverified = rows.filter((r) => r.verification_status === "unverified").length;
    if (ctx.dryRun) {
      c.facts = rows.length;
      return;
    }
    await addInstitutionIds(ids);
    await addAliases(aliases);
    c.facts = await saveFacts(rows);
  });
  return c;
}

// ── DEQAR (через Europass QDR) ─────────────────────────────────────────────

async function deqarPart(ctx: Ctx, index: Index): Promise<Counters> {
  const c: Counters = { files: 0, institutions: 0, with_inst_review: 0, by_deqar: 0, by_eter: 0, by_host: 0, by_domain: 0, by_name: 0, no_country: 0, unmatched: 0, duplicate: 0, ids: 0, facts: 0, invalid: 0, failed: 0 };
  const info = { bytes: 0, hash: createHash("sha256") };
  const acc = qaSummaries([]);
  for (const code of ["country/eur", "ap/ams"]) {
    for await (const g of qdrGraphs(ctx, code, /^accreditations-/, info)) {
      qaSummaries(qaRecords(g), acc);
      c.files++;
    }
  }
  let sums = [...acc.map.values()];
  c.institutions = sums.length;
  c.with_inst_review = sums.filter((s) => s.inst).length;
  if (ctx.limit) sums = sums.slice(0, ctx.limit);
  ctx.log(`deqar: файлов ${c.files}, вузов ${c.institutions}, с институциональной оценкой ${c.with_inst_review}`);
  if (ctx.dryRun) ctx.log("deqar примеры:", JSON.stringify(sums.slice(0, 3).map((s) => ({ org: s.org, fact: qaFact(s, TODAY) }))).slice(0, 2500));

  const byDeqar = await idsOf("deqar");
  const byEter = await idsOf("eter");
  const found = new Map<string, { org: QaOrg; fact: FactDraft; by: string; weight: number }>();
  const missed: string[] = [];
  for (const s of sums) {
    const fact = qaFact(s, TODAY);
    if (!fact) continue;
    const o = s.org;
    let id = o.deqarId ? byDeqar.get(o.deqarId) ?? null : null;
    let by = "deqar";
    if (!id && o.eterId) { id = byEter.get(o.eterId) ?? null; by = "eter"; }
    if (!id) {
      if (!o.country) { c.no_country++; continue; }
      const m = await matchByNames(index, o.country, o.host, [o.name, ...o.altNames], null);
      if (m) { id = m.id; by = m.by; }
    }
    if (!id) { c.unmatched++; if (missed.length < 40) missed.push(`${o.country} ${o.name}`); continue; }
    const weight = (s.inst ? 1000 : 0) + s.programmes;
    const prev = found.get(id);
    if (prev) { c.duplicate++; if (prev.weight >= weight) continue; }
    found.set(id, { org: o, fact, by, weight });
  }
  for (const f of found.values()) c[`by_${f.by}`]++;
  if (missed.length) ctx.log("deqar: не сопоставлены:", missed.join("; "));
  const release = { version: `qdr-${TODAY}`, released_at: null, url: QDR_DCAT, checksum: info.hash.digest("hex"), records: sums.length };
  await withRun(ctx, "deqar", release, c, async () => {
    const ids = [...found].flatMap(([id, { org }]) => [
      ...(org.deqarId ? [{ institution_id: id, namespace: "deqar", value: org.deqarId }] : []),
      ...(org.eterId ? [{ institution_id: id, namespace: "eter", value: org.eterId }] : []),
    ]);
    const rows = [...found].flatMap(([id, { fact }]) => toRows(ctx, "institution", id, "deqar", [fact], c));
    c.ids = ids.length;
    if (ctx.dryRun) { c.facts = rows.length; return; }
    await addInstitutionIds(ids);
    c.facts = await saveFacts(rows);
  });
  return c;
}

// ── Программы Europass QDR (и Ирландия — QQI) ──────────────────────────────

interface QdrLoad { recs: ProgramRec[]; names: Map<string, string[]>; release: { version: string; released_at: null; url: string; checksum: string; records: number } }

async function loadQdr(ctx: Ctx, code: string, country: string, sourceId: string, fallback: EqfFallback): Promise<QdrLoad> {
  const info = { bytes: 0, hash: createHash("sha256") };
  const quals = new Map<string, QdrQual>();
  for await (const g of qdrGraphs(ctx, `country/${code}`, /^qualifications-/, info)) qdrQualifications(g, quals);
  const recs: ProgramRec[] = [];
  const names = new Map<string, string[]>();
  let raw = 0;
  for await (const g of qdrGraphs(ctx, `country/${code}`, /^learning-opportunities-/, { bytes: 0, hash: createHash("sha256") })) {
    for (const p of qdrPrograms(g, quals)) {
      raw++;
      const instKey = (p.provider.ids[0] ?? `name:${normName(p.provider.name)}`).slice(0, 300);
      const rec = qdrProgramRec(p, { sourceId, country, instKey, portal: null, fallback });
      if (!rec) continue;
      recs.push(rec);
      names.set(instKey, [...new Set([...(names.get(instKey) ?? []), ...p.provider.names])]);
    }
  }
  const uniq = dedupeQdr(recs);
  ctx.log(`${code}: квалификаций ${quals.size}, программ EQF 6–7 ${raw}, степеней ${recs.length}, без повторов ${uniq.length}`);
  return { recs: ctx.limit ? uniq.slice(0, ctx.limit) : uniq, names, release: { version: `qdr-${code}-${TODAY}`, released_at: null, url: QDR_DCAT, checksum: info.hash.digest("hex"), records: uniq.length } };
}

/** Сопоставить вузы программ (ID источника → домен → названия; без создания) и записать программы. */
async function savePrograms(ctx: Ctx, index: Index, sourceId: string, country: string, load: QdrLoad): Promise<{ c: Counters; instOf: Map<string, string> }> {
  const c: Counters = { programs: load.recs.length, bachelor: 0, master: 0, institutions: 0, by_id: 0, by_host: 0, by_domain: 0, by_name: 0, unmatched_inst: 0, skipped_no_inst: 0, saved: 0, failed: 0 };
  for (const r of load.recs) c[r.row.degree_level === "bachelor" ? "bachelor" : "master"]++;
  const byKey = new Map<string, ProgramRec>();
  const count = new Map<string, number>();
  for (const r of load.recs) {
    if (!byKey.has(r.instKey)) byKey.set(r.instKey, r);
    count.set(r.instKey, (count.get(r.instKey) ?? 0) + 1);
  }
  c.institutions = byKey.size;
  const known = await idsOf(sourceId);
  const instOf = new Map<string, string>();
  const newIds: { institution_id: string; namespace: string; value: string }[] = [];
  const missed: [string, number][] = [];
  for (const [key, r] of byKey) {
    let id = known.get(key) ?? null;
    if (id) c.by_id++;
    else {
      const m = await matchByNames(index, country, r.host, load.names.get(key) ?? [r.instName], null);
      if (m) { id = m.id; c[`by_${m.by}`]++; newIds.push({ institution_id: m.id, namespace: sourceId, value: key }); }
    }
    if (id) instOf.set(key, id);
    else { c.unmatched_inst++; missed.push([r.instName, count.get(key) ?? 0]); }
  }
  if (missed.length) ctx.log(`${sourceId} ${country}: вузы не найдены в каталоге (программ):`, missed.sort((a, b) => b[1] - a[1]).slice(0, 30).map(([n, k]) => `${n} (${k})`).join("; "));
  const rows = [];
  const verifiedAt = new Date().toISOString();
  for (const r of load.recs) {
    const id = instOf.get(r.instKey);
    if (!id) { c.skipped_no_inst++; continue; }
    rows.push({ ...r.row, institution_id: id, verified_at: verifiedAt, updated_at: verifiedAt });
  }
  const uniq = [...new Map(rows.map((r) => [r.external_key, r])).values()];
  if (ctx.dryRun) {
    ctx.log(`${sourceId} ${country} примеры:`, JSON.stringify(uniq.slice(0, 2)).slice(0, 1500));
    c.saved = uniq.length;
    return { c, instOf };
  }
  await withRun(ctx, sourceId, { ...load.release, records: uniq.length }, c, async () => {
    await addInstitutionIds(newIds);
    c.saved = await upsertPrograms(uniq);
  });
  return { c, instOf };
}

async function qdrPart(ctx: Ctx, index: Index): Promise<Counters> {
  const out: Counters = {};
  for (const [code, { country, fallback }] of Object.entries(QDR_COUNTRIES)) {
    const load = await loadQdr(ctx, code, country, "europass_qdr", fallback);
    const { c } = await savePrograms(ctx, index, "europass_qdr", country, load);
    ctx.log(`europass_qdr ${country}`, JSON.stringify(c));
    for (const [k, v] of Object.entries(c)) out[k] = (out[k] ?? 0) + v;
  }
  return out;
}

async function qqiPart(ctx: Ctx, index: Index): Promise<Counters> {
  const load = await loadQdr(ctx, "irl", "IE", "qqi", { 6: true, 7: false });
  const { c, instOf } = await savePrograms(ctx, index, "qqi", "IE", load);
  // Факты по вузам: есть в реестре QQI и сколько степеней (бакалавриат/магистратура) там опубликовано.
  const perInst = new Map<string, number>();
  for (const r of load.recs) {
    const id = instOf.get(r.instKey);
    if (id) perInst.set(id, (perInst.get(id) ?? 0) + 1);
  }
  const url = "https://www.qqi.ie/what-we-do/the-qualifications-system/irish-register-of-qualifications";
  const facts = [...perInst].flatMap(([id, n]) => toRows(ctx, "institution", id, "qqi", [
    {
      field: "recognized_by", value: "QQI (Quality and Qualifications Ireland): программы вуза — в Irish Register of Qualifications (национальная рамка NFQ)",
      as_of: TODAY, source_url: url, excerpt: "The Irish Register of Qualifications (IRQ) is the national database of qualifications included in the NFQ and the programmes that lead to them.",
      note: "QQI публикует реестр в Europass QDR (набор «Ireland»); у вуза есть опубликованные программы бакалавриата или магистратуры (EQF 6–7).",
    },
    {
      field: "programs_count", value: n, as_of: TODAY, source_url: url, excerpt: null,
      note: "Программ бакалавриата и магистратуры (EQF 6–7) вуза в Irish Register of Qualifications; сертификаты, дипломы и повторы (кампусы, формы) не считаются.",
    },
  ], c));
  c.facts = facts.length;
  if (!ctx.dryRun && facts.length) c.facts = await saveFacts(facts);
  return c;
}

// ── Запуск ─────────────────────────────────────────────────────────────────

const PARTS: Record<string, (ctx: Ctx, index: Index) => Promise<Counters>> = { eter: eterPart, deqar: deqarPart, europass_qdr: qdrPart, qqi: qqiPart };

export async function run(ctx: Ctx): Promise<Record<string, number>> {
  const flag = process.argv.find((a) => a.startsWith("--part="))?.split("=")[1];
  const parts = flag ? flag.split(",").map((s) => s.trim()) : Object.keys(PARTS);
  for (const p of parts) if (!PARTS[p]) throw new Error(`часть ${p}: есть ${Object.keys(PARTS).join(" | ")}`);
  const out: Record<string, number> = {};
  for (const p of parts) {
    // Индекс вузов — заново для каждой части: ETER добавляет синонимы, по ним находятся вузы QDR.
    const c = await PARTS[p](ctx, countryIndexes());
    ctx.log(p, JSON.stringify(c));
    for (const [k, v] of Object.entries(c)) out[`${p}_${k}`] = v;
  }
  return out;
}
