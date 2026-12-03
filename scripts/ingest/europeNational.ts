// Национальные открытые данные Европы (источники владельца): части --part=<id источника>, без --part — все по очереди.
//   se_susa_navet          — Швеция, Skolverket Susa-navet (CC0): программы вузов (уровень, язык, плата для граждан вне ЕС/ЕЭЗ, срок подачи).
//   no_dbh                 — Норвегия, HK-dir DBH (NLOD 2.0): студенты, иностранные студенты, преподаватели; программы, места и баллы.
//   pt_infocursos          — Португалия, DGEEC Infocursos (CC BY): курсы со студентами 2024/25; итоги по вузам.
//   dk_uddannelsesstatistik — Дания: API без данных о вузах и только с ключом — часть сообщает об этом.
//   ee_haridussilm         — Эстония: только отчёты Power BI без выгрузки и лицензии — часть сообщает об этом.
//   pt_dgeec_inscritos     — Португалия, набор dados.gov.pt: ссылки мёртвые (домен DGEEC сменился) — заменён pt_infocursos.
//
//   npm run -s ingest -- europe_national --part=no_dbh [--dry-run] [--limit=N] [--file=<папка кеша>] [--create-missing]
//
// --file — папка кеша ответов (подпапка на часть): повторный запуск не ходит в сеть. --limit — первые N программ (и их вузы).
// Новые вузы создаются, только если после сопоставления недостающих не больше 40 % (иначе нужен --create-missing после проверки).

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  PT_HOST, noAcademicStaff, noInstitutions, noLatestAutumn, noPlaces, noPrograms, ptPrograms, ptRecords, ptTotals,
  sePrograms, seProvider, type DbhRow, type NoInst, type SeProvider, type SusaEvent, type SusaInfo, type SusaProvider,
} from "@/lib/ingest/europeNational";
import type { FactDraft } from "@/lib/ingest/factDraft";
import { buildIndex, matchInstitution } from "@/lib/ingest/match";
import { hostOf, normName } from "@/lib/ingest/normalize";
import type { ProgramRec } from "@/lib/ingest/programs";
import { sharedStrings, sheetRows, unzip } from "@/lib/ingest/xlsxSheet";
import {
  addAliases, addInstitutionIds, aliasesOf, ensureSource, finishRun, idsOf, insertInstitution, institutionsOf, recordRelease, startRun,
  updateReleaseCount, type SourceRow,
} from "@/lib/server/ingest";
import { saveFacts, toRows } from "./openDataCommon";
import type { Ctx } from "./run";

const UA = "Mozilla/5.0 (compatible; catalog-ingest)";
const PARTS = ["se_susa_navet", "no_dbh", "pt_infocursos", "dk_uddannelsesstatistik", "ee_haridussilm", "pt_dgeec_inscritos"] as const;
type Part = (typeof PARTS)[number];
const TODAY = new Date().toISOString().slice(0, 10);
const argv = process.argv.slice(2);
const flag = (name: string) => argv.find((a) => a.startsWith(`--${name}=`))?.split("=").slice(1).join("=") ?? null;
const CREATE_MISSING = argv.includes("--create-missing");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const AUDIT = join(process.cwd(), "docs/data-sources/added/europe_national.json");

/** Карточка источника из аудита (docs/data-sources/added/europe_national.json) — для ensureSource. */
function auditSource(id: Part): SourceRow {
  const all = JSON.parse(readFileSync(AUDIT, "utf8")) as SourceRow[];
  const s = all.find((x) => x.id === id);
  if (!s) throw new Error(`нет записи ${id} в ${AUDIT}`);
  return { ...s, review_status: "pending" };
}

/** Части без данных: понятная причина (подробности — в аудите). */
const UNAVAILABLE: Partial<Record<Part, string>> = {
  dk_uddannelsesstatistik:
    "api.uddannelsesstatistik.dk не содержит данных о вузах (только школы, гимназии, профобразование — см. каталог DCAT), а /Api/v1/statistik требует ключ STIL (401 без ключа). Нужен другой источник: UFM «Søgning og optag» / kvotienter.",
  ee_haridussilm:
    "haridussilm.ee показывает высшее образование только отчётами Power BI; на andmed.eesti.ee у наборов лишь HTML-ссылки без лицензии, руководство по API EHIS (projektid.edu.ee) недоступно. Выгрузки нет — ничего не загружаем.",
  pt_dgeec_inscritos:
    "Ресурсы набора dados.gov.pt «Alunos inscritos no Ensino Superior» ведут на w3.dgeec.mec.pt / www.dgeec.mec.pt — домены больше не резолвятся, последний год 2017/18. Используйте --part=pt_infocursos (DGEEC, 2024/25).",
};

// ── Сеть и кеш ──────────────────────────────────────────────────────────────

async function fetchRetry(url: string, init: RequestInit = {}, tries = 4): Promise<Response> {
  let last: unknown = null;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { ...init, headers: { "user-agent": UA, accept: "application/json, */*", ...(init.headers ?? {}) } });
      if (r.status >= 500 || r.status === 429) throw new Error(`HTTP ${r.status} ${url}`);
      if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status} ${url}`), { fatal: true });
      return r;
    } catch (e) {
      last = e;
      if ((e as { fatal?: boolean }).fatal) break;
      await sleep(2000 * (i + 1));
    }
  }
  throw last instanceof Error ? last : new Error(String(last));
}

/** Кеш ответов в --file/<часть>/<имя>: при повторном запуске сеть не нужна. */
function cache(ctx: Ctx, part: Part) {
  const dir = ctx.file ? join(ctx.file, part) : null;
  const path = (name: string) => (dir ? join(dir, name) : null);
  const save = (p: string | null, data: string | Buffer) => {
    if (!p) return;
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, data);
  };
  return {
    async json<T>(name: string, load: () => Promise<T>): Promise<T> {
      const p = path(name);
      if (p && existsSync(p)) return JSON.parse(readFileSync(p, "utf8")) as T;
      const v = await load();
      save(p, JSON.stringify(v));
      return v;
    },
    async file(name: string, load: () => Promise<Buffer>): Promise<Buffer> {
      const p = path(name);
      if (p && existsSync(p)) return readFileSync(p);
      const v = await load();
      save(p, v);
      return v;
    },
  };
}

// ── Вузы: ID источника → домен → название (в т. ч. местное) → создание на допроверку ─────

interface InstRec { key: string; names: string[]; host: string | null; city: string | null; aliases: { alias: string; kind: "label" | "acronym"; lang: string | null }[] }

async function resolveInstitutions(ctx: Ctx, part: Part, source: SourceRow, country: string, list: InstRec[]) {
  const c = { institutions: list.length, inst_by_id: 0, inst_by_host: 0, inst_by_domain: 0, inst_by_name: 0, inst_created: 0, inst_missing: 0, inst_shared: 0 };
  const known = await idsOf(part);
  const insts = await institutionsOf(country);
  const idx = buildIndex(insts, insts.length ? await aliasesOf(insts.map((i) => i.id)) : []);
  const nameOf = new Map(insts.map((i) => [i.id, i.name]));
  const ids = new Map<string, string>();
  const missing: InstRec[] = [];
  for (const r of list) {
    let id = known.get(r.key) ?? null;
    if (id) c.inst_by_id++;
    for (const name of id ? [] : r.names) {
      const m = matchInstitution(idx, { host: r.host, name, city: r.city });
      if (!m) continue;
      id = m.id;
      c[m.by === "host" ? "inst_by_host" : m.by === "domain" ? "inst_by_domain" : "inst_by_name"]++;
      break;
    }
    if (id) ids.set(r.key, id);
    else missing.push(r);
  }
  // Два вуза источника на одну запись каталога — второй не привязываем (кампус/подразделение — на допроверку).
  const owner = new Map<string, string>();
  for (const [k, id] of ids) {
    if (owner.has(id) && !known.has(k)) {
      ctx.log(`  ${k} → ${nameOf.get(id)}: уже занят ${owner.get(id)} — не привязываем`);
      ids.delete(k);
      missing.push(list.find((r) => r.key === k)!);
      c.inst_shared++;
    } else owner.set(id, k);
  }
  for (const r of list) if (ids.has(r.key)) ctx.log(`  ${r.key} ${r.names[0]} → ${nameOf.get(ids.get(r.key)!) ?? ids.get(r.key)}`);
  ctx.log(`вузов: ${list.length}, сопоставлено: ${ids.size}, нет в каталоге: ${missing.length}${missing.length ? ` — ${missing.map((r) => r.names[0]).join("; ")}` : ""}`);
  const share = list.length ? missing.length / list.length : 0;
  const mayCreate = share <= 0.4 || CREATE_MISSING;
  if (!mayCreate) ctx.log(`новых вузов было бы ${Math.round(share * 100)}% (> 40%) — не создаю; проверьте сопоставление и запустите с --create-missing`);
  if (ctx.dryRun) {
    c.inst_missing = missing.length;
    return { ids, c };
  }
  const verifiedAt = new Date().toISOString();
  for (const r of mayCreate ? missing : []) {
    try {
      const id = await insertInstitution({
        name: r.names[0], country_code: country, city: r.city, website: r.host ? `https://${r.host}` : null, domains: r.host ? [r.host] : [],
        types: ["education"], source_id: source.id, verified_at: verifiedAt,
      });
      ids.set(r.key, id);
      c.inst_created++;
    } catch (e) {
      ctx.log("вуз не создан:", r.key, String(e).slice(0, 160));
    }
  }
  c.inst_missing = list.length - ids.size;
  await addInstitutionIds([...ids].filter(([k]) => !known.has(k)).map(([k, id]) => ({ institution_id: id, namespace: part, value: k })));
  // Местные названия и сокращения — синонимы для поиска (кроме совпадающих с названием в каталоге).
  const aliases = list.flatMap((r) => {
    const id = ids.get(r.key);
    const own = normName(nameOf.get(id ?? "") ?? r.names[0]);
    return id ? r.aliases.filter((a) => normName(a.alias) !== own).map((a) => ({ institution_id: id, ...a })) : [];
  });
  await addAliases(aliases);
  ctx.log(`привязано ID: ${ids.size}, создано вузов: ${c.inst_created}, синонимов: ${aliases.length}`);
  return { ids, c };
}

/**
 * Программы: вузы уже привязаны резолвером (ID источника → uuid). Пишем сами, пачками по 100 с повторами: общий upsertPrograms
 * шлёт по 500 строк, и под нагрузкой базы такая пачка упирается в statement timeout.
 */
async function writePrograms(ctx: Ctx, source: SourceRow, recs: ProgramRec[], release: { version: string; released_at: string | null; url: string | null }, ids: Map<string, string>) {
  const byLevel = recs.reduce<Record<string, number>>((m, r) => ({ ...m, [r.row.degree_level]: (m[r.row.degree_level] ?? 0) + 1 }), {});
  ctx.log(`программ: ${recs.length} ${JSON.stringify(byLevel)}, на английском: ${recs.filter((r) => r.row.languages.includes("en")).length}`);
  const c = { prog_programs: recs.length, prog_saved: 0, prog_skipped_no_inst: 0, prog_pruned: 0 };
  if (ctx.dryRun) {
    ctx.log("примеры:", JSON.stringify(recs.slice(0, 2).map((r) => r.row)).slice(0, 1500));
    return c;
  }
  const releaseId = await recordRelease(source.id, { ...release, records: recs.length });
  const runId = await startRun(source.id, releaseId);
  try {
    const now = new Date().toISOString();
    const rows = recs.flatMap((r) => {
      const id = ids.get(r.instKey);
      if (!id) { c.prog_skipped_no_inst++; return []; }
      return [{ ...r.row, institution_id: id, verified_at: now, updated_at: now }];
    });
    const uniq = [...new Map(rows.map((r) => [r.external_key, r])).values()];
    const { supabaseAdmin } = await import("@/lib/server/supabase");
    const db = supabaseAdmin();
    if (!db) throw new Error("нет ключей Supabase");
    for (let i = 0; i < uniq.length; i += 100) {
      for (let attempt = 1; ; attempt++) {
        const r = await db.from("catalog_programs").upsert(uniq.slice(i, i + 100), { onConflict: "external_key" });
        if (!r.error) break;
        if (attempt >= 5 || !/timeout|fetch failed|ECONNRESET/i.test(r.error.message)) throw new Error(`catalog_programs upsert: ${r.error.message}`);
        await sleep(3000 * attempt);
      }
      c.prog_saved = Math.min(uniq.length, i + 100);
      if (c.prog_saved % 1000 === 0) ctx.log(`сохранено ${c.prog_saved}`);
    }
    await updateReleaseCount(releaseId, uniq.length);
    if (!ctx.limit && c.prog_saved) c.prog_pruned = await pruneStale(ctx, source.id, [...new Set(ids.values())], new Set(uniq.map((r) => r.external_key)));
    await finishRun(runId, "ok", c);
  } catch (e) {
    await finishRun(runId, "failed", c, String(e).slice(0, 500));
    throw e;
  }
  return c;
}

/**
 * Полный прогон: программы этого же источника, которых больше нет в выгрузке (закрытые; в Швеции — коды прошлых наборов),
 * удаляются. Чужие источники не трогаем.
 */
async function pruneStale(ctx: Ctx, sourceId: string, instIds: string[], keep: Set<string>): Promise<number> {
  const { supabaseAdmin } = await import("@/lib/server/supabase");
  const db = supabaseAdmin();
  if (!db) throw new Error("нет ключей Supabase");
  const stale: string[] = [];
  // По вузам (индекс institution_id): выборка по source_id без индекса упирается в таймаут.
  for (const id of instIds) {
    for (let from = 0; ; from += 1000) {
      const r = await db.from("catalog_programs").select("external_key").eq("institution_id", id).eq("source_id", sourceId).range(from, from + 999);
      if (r.error) throw new Error(`catalog_programs select: ${r.error.message}`);
      const page = (r.data ?? []) as { external_key: string }[];
      stale.push(...page.map((x) => x.external_key).filter((k) => !keep.has(k)));
      if (page.length < 1000) break;
    }
  }
  for (let i = 0; i < stale.length; i += 200) {
    const r = await db.from("catalog_programs").delete().eq("source_id", sourceId).in("external_key", stale.slice(i, i + 200));
    if (r.error) throw new Error(`catalog_programs delete: ${r.error.message}`);
  }
  if (stale.length) ctx.log(`удалено устаревших программ источника: ${stale.length}`);
  return stale.length;
}

/** Факты вузов: строки проверяются по словарю, пишутся пачками; запуск отмечается в журнале. */
async function writeFacts(ctx: Ctx, source: SourceRow, version: string, facts: { id: string; facts: FactDraft[] }[]) {
  const c = { invalid: 0, facts: 0 };
  const rows = facts.flatMap((f) => toRows(ctx, "institution", f.id, source.id, f.facts, c));
  if (ctx.dryRun) {
    ctx.log(`фактов: ${rows.length}, примеры:`, JSON.stringify(rows.slice(0, 3)).slice(0, 1500));
    return { facts: rows.length, facts_invalid: c.invalid };
  }
  const releaseId = await recordRelease(source.id, { version, released_at: null, url: (source.url as string) ?? null, records: rows.length });
  const runId = await startRun(source.id, releaseId);
  try {
    c.facts = await saveFacts(rows);
    await finishRun(runId, "ok", { facts: c.facts, invalid: c.invalid });
  } catch (e) {
    await finishRun(runId, "failed", { facts: 0 }, String(e).slice(0, 500));
    throw e;
  }
  return { facts: c.facts, facts_invalid: c.invalid };
}

// ── Швеция ──────────────────────────────────────────────────────────────────

const SUSA = "https://api.skolverket.se/susa-navet/emil3";

async function susaAll<T>(ctx: Ctx, kind: "educationInfos" | "educationEvents" | "educationProviders", file: string): Promise<T[]> {
  const ch = cache(ctx, "se_susa_navet");
  const out: T[] = [];
  for (let page = 0; ; page++) {
    const j = await ch.json<Record<string, unknown>>(`${file}-${page}.json`, async () =>
      (await fetchRetry(`${SUSA}/${kind}?schoolType=HS&size=2000&page=${page}`)).json() as Promise<Record<string, unknown>>);
    const items = (j[kind] as T[] | undefined) ?? [];
    out.push(...items);
    const pg = j.page as { totalPages?: number } | undefined;
    if (!items.length || page + 1 >= (pg?.totalPages ?? 0)) break;
  }
  return out;
}

async function runSweden(ctx: Ctx) {
  const source = auditSource("se_susa_navet");
  const provs = await susaAll<SusaProvider>(ctx, "educationProviders", "providers");
  const providers = new Map<string, SeProvider>();
  for (const p of provs) {
    const x = seProvider(p, hostOf);
    if (x) providers.set(x.id, x);
  }
  const infos = await susaAll<SusaInfo>(ctx, "educationInfos", "infos");
  const events = await susaAll<SusaEvent>(ctx, "educationEvents", "events");
  ctx.log(`Susa-navet HS: организаторов ${provs.length} (вузов ${providers.size}), infos ${infos.length}, events ${events.length}`);
  const { recs: all, skipped } = sePrograms(infos, events, providers, TODAY);
  const recs = ctx.limit ? all.slice(0, ctx.limit) : all;
  const used = new Set(recs.map((r) => r.instKey));
  const list: InstRec[] = [...providers.values()].filter((p) => used.has(p.id)).map((p) => ({
    key: p.id, names: [p.nameEn, p.nameSv].filter((n): n is string => Boolean(n)), host: p.host, city: p.city,
    aliases: [{ alias: p.nameSv, kind: "label" as const, lang: "sv" }, ...(p.nameEn ? [{ alias: p.nameEn, kind: "label" as const, lang: "en" }] : [])],
  }));
  if (!ctx.dryRun) await ensureSource(source);
  const inst = await resolveInstitutions(ctx, "se_susa_navet", source, "SE", list);
  const prog = await writePrograms(ctx, source, recs, { version: `susa-navet-emil3-${TODAY}`, released_at: TODAY, url: `${SUSA}/educationInfos?schoolType=HS` }, inst.ids);
  return { ...inst.c, ...prog, ...Object.fromEntries(Object.entries(skipped).map(([k, v]) => [`skip_${k}`, v])) };
}

// ── Норвегия ────────────────────────────────────────────────────────────────

const DBH = "https://dbh-data.dataporten-api.no/Tabeller/hentJSONTabellData";
type DbhFilter = { variabel: string; selection: { filter: string; values: string[] } };

async function dbh(ctx: Ctx, name: string, body: { tabell_id: number; groupBy?: string[]; variabler?: string[]; filter: DbhFilter[] }): Promise<DbhRow[]> {
  return cache(ctx, "no_dbh").json<DbhRow[]>(`${name}.json`, async () => {
    const r = await fetchRetry(DBH, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ api_versjon: 1, statuslinje: "N", kodetekst: "J", desimal_separator: ".", ...body, ...(body.groupBy ? { sortBy: [body.groupBy[0]] } : {}) }),
    });
    const j = (await r.json()) as unknown;
    if (!Array.isArray(j)) throw new Error(`DBH ${body.tabell_id}: ответ не массив — ${JSON.stringify(j).slice(0, 200)}`);
    return j as DbhRow[];
  });
}
const all = (v: string): DbhFilter => ({ variabel: v, selection: { filter: "all", values: ["*"] } });
const top = (v: string, n: number): DbhFilter => ({ variabel: v, selection: { filter: "top", values: [String(n)] } });
const item = (v: string, values: string[]): DbhFilter => ({ variabel: v, selection: { filter: "item", values } });

async function runNorway(ctx: Ctx) {
  const source = auditSource("no_dbh");
  const insts = noInstitutions(await dbh(ctx, "t211-institusjoner", { tabell_id: 211, variabler: ["*"], filter: [all("Institusjonskode")] }));
  const byCode = new Map<string, NoInst>(insts.map((i) => [i.code, i]));
  const codes = [...byCode.keys()];
  const students = noLatestAutumn(await dbh(ctx, "t123-studenter", { tabell_id: 123, groupBy: ["Institusjonskode", "Årstall", "Semester"], filter: [top("Årstall", 2), item("Institusjonskode", codes)] }));
  const foreign = noLatestAutumn(await dbh(ctx, "t135-utenlandske", { tabell_id: 135, groupBy: ["Institusjonskode", "Årstall", "Semester"], filter: [top("Årstall", 2), item("Institusjonskode", codes)] }));
  const positions = await dbh(ctx, "t220-stillingskoder", { tabell_id: 220, variabler: ["*"], filter: [all("Stillingskode")] });
  const categoryOf = new Map(positions.map((p) => [String(p["Stillingskode"] ?? ""), String(p["Stillingskategorikode"] ?? "")]));
  const staff = noAcademicStaff(await dbh(ctx, "t225-tilsatte", { tabell_id: 225, groupBy: ["Institusjonskode", "Årstall", "Stillingskode"], filter: [top("Årstall", 1), item("Institusjonskode", codes)] }), categoryOf);
  const year = students.year;
  if (!year) throw new Error("DBH: нет данных о студентах за осенний семестр");
  ctx.log(`DBH: вузов ${insts.length}, студенты осень ${students.year} (${students.byInst.size} вузов), иностранцы осень ${foreign.year} (${foreign.byInst.size}), преподаватели ${staff.year} (${staff.byInst.size})`);
  const progRows = await dbh(ctx, `t347-studieprogram-${year}`, { tabell_id: 347, variabler: ["*"], filter: [item("Årstall", [String(year)]), item("Semester", ["3"]), item("Institusjonskode", codes)] });
  const places = noPlaces(await dbh(ctx, `t370-studieplasser-${year}`, {
    tabell_id: 370,
    groupBy: ["Institusjonskode", "Årstall", "Semester", "Studieprogramkode", "Opptakstype", "Poenggrense primærkvote", "Poenggrense ordinær kvote"],
    filter: [top("Årstall", 2), item("Institusjonskode", codes)],
  }));
  const { recs: allRecs, skipped } = noPrograms(progRows, byCode, year, places);
  const recs = ctx.limit ? allRecs.slice(0, ctx.limit) : allRecs;
  // Вузы: с программами или со студентами (при --limit — только вузы выбранных программ).
  const used = ctx.limit ? new Set(recs.map((r) => r.instKey)) : new Set([...recs.map((r) => r.instKey), ...students.byInst.keys()]);
  const list: InstRec[] = insts.filter((i) => used.has(i.code)).map((i) => ({
    key: i.code, names: [i.name, ...(i.short && i.short.length >= 3 ? [i.short] : [])], host: i.host, city: null,
    aliases: [{ alias: i.name, kind: "label" as const, lang: "no" }, ...(i.short ? [{ alias: i.short, kind: "acronym" as const, lang: null }] : [])],
  }));
  if (!ctx.dryRun) await ensureSource(source);
  const inst = await resolveInstitutions(ctx, "no_dbh", source, "NO", list);
  const prog = await writePrograms(ctx, source, recs, { version: `dbh-347-${year}H`, released_at: null, url: "https://dbh.hkdir.no/tall-og-statistikk" }, inst.ids);
  const url = "https://dbh.hkdir.no/tall-og-statistikk";
  const facts = list.flatMap((i) => {
    const id = inst.ids.get(i.key);
    if (!id) return [];
    const total = students.byInst.get(i.key);
    const intl = foreign.byInst.get(i.key);
    const fte = staff.byInst.get(i.key);
    const f: FactDraft[] = [];
    if (total) f.push({ field: "students_total", value: total, as_of: `${students.year}`, source_url: url, note: `Зарегистрированные студенты, осенний семестр ${students.year} (DBH, таблица 123 «Registrerte studenter», все категории). Код DBH ${i.key}.` });
    if (intl != null && foreign.year === students.year) {
      f.push({ field: "students_intl", value: intl, as_of: `${foreign.year}`, source_url: url, note: `Студенты с иностранным гражданством, осенний семестр ${foreign.year} (DBH, таблица 135 «Utenlandske studenter»; включая студентов по обмену). Код DBH ${i.key}.` });
      if (total && intl <= total) f.push({ field: "intl_share", value: Math.round((intl / total) * 1000) / 1000, as_of: `${foreign.year}`, source_url: url, note: `Иностранные студенты (таблица 135) / все зарегистрированные (таблица 123), осень ${foreign.year}; доля рассчитана по двум числам DBH.` });
    }
    if (fte) f.push({ field: "staff_academic", value: fte, as_of: `${staff.year}`, source_url: url, note: `Полные ставки (årsverk) научно-преподавательских должностей ${staff.year} (DBH, таблица 225; категории UN1, UN3, UN4: профессора, доценты, лекторы, исследователи, руководители, прочие преподаватели; без стипендиатов и постдоков). Это ставки, а не число людей.` });
    return f.length ? [{ id, facts: f }] : [];
  });
  const fc = await writeFacts(ctx, source, `dbh-${year}H`, facts);
  return { ...inst.c, ...prog, ...fc, students_year: year, ...Object.fromEntries(Object.entries(skipped).map(([k, v]) => [`skip_${k}`, v])) };
}

// ── Португалия ──────────────────────────────────────────────────────────────

const INFOCURSOS = "https://infocursos.medu.pt";

function xlsxSheets(buf: Buffer): Map<string, string[][]> {
  const files = unzip(buf);
  const wb = files.get("xl/workbook.xml")?.toString("utf8") ?? "";
  const rels = files.get("xl/_rels/workbook.xml.rels")?.toString("utf8") ?? "";
  const shared = sharedStrings(files.get("xl/sharedStrings.xml")?.toString("utf8") ?? "");
  const out = new Map<string, string[][]>();
  for (const m of wb.matchAll(/<sheet\b[^>]*\bname="([^"]+)"[^>]*\br:id="([^"]+)"/g)) {
    const target = new RegExp(`<Relationship\\b[^>]*Id="${m[2]}"[^>]*Target="([^"]+)"`).exec(rels)?.[1] ?? new RegExp(`<Relationship\\b[^>]*Target="([^"]+)"[^>]*Id="${m[2]}"`).exec(rels)?.[1];
    const path = target ? (target.startsWith("/") ? target.slice(1) : `xl/${target.replace(/^xl\//, "")}`) : null;
    const xml = path ? files.get(path)?.toString("utf8") : null;
    if (xml) out.set(m[1].replace(/&amp;/g, "&"), sheetRows(xml, shared));
  }
  return out;
}

async function runPortugal(ctx: Ctx) {
  const source = auditSource("pt_infocursos");
  // Последнее издание базы: год — из списка на bds.asp (Infocursos_<год>.xlsx).
  const bds = await cache(ctx, "pt_infocursos").file("bds.html", async () => Buffer.from(await (await fetchRetry(`${INFOCURSOS}/bds.asp`)).arrayBuffer()));
  const edition = [...bds.toString("latin1").matchAll(/Infocursos_(\d{4})\.xlsx/g)].map((m) => m[1]).sort().pop();
  if (!edition) throw new Error("Infocursos: на bds.asp нет ссылки на базу XLSX");
  const file = `Infocursos_${edition}.xlsx`;
  const buf = await cache(ctx, "pt_infocursos").file(file, async () => Buffer.from(await (await fetchRetry(`${INFOCURSOS}/${file}`)).arrayBuffer()));
  const sheets = xlsxSheets(buf);
  const sheet = (n: string) => ptRecords(sheets.get(n) ?? []);
  const nationality = sheet("Inscritos por Nacionalidade");
  if (!nationality.length) throw new Error(`Infocursos ${edition}: нет листа «Inscritos por Nacionalidade»`);
  const { recs: allRecs, year, skipped } = ptPrograms({ nationality, completion: sheet("Taxa de Conclusao"), entry: sheet("Percentil Entrada"), unemployment: sheet("Desemprego Registado") });
  const totals = ptTotals(nationality);
  ctx.log(`Infocursos ${edition}: курсов ${nationality.length}, программ ${allRecs.length}, вузов ${totals.size}, год студентов ${year}`);
  const recs = ctx.limit ? allRecs.slice(0, ctx.limit) : allRecs;
  const names = new Map(nationality.map((r) => [r.CodigoEstabelecimento, r.Estabelecimento]));
  const used = new Set(recs.map((r) => r.instKey));
  const list: InstRec[] = [...used].map((k) => ({ key: k, names: [names.get(k)!], host: PT_HOST[k] ?? null, city: null, aliases: [{ alias: names.get(k)!, kind: "label" as const, lang: "pt" }] }));
  if (!ctx.dryRun) await ensureSource(source);
  const inst = await resolveInstitutions(ctx, "pt_infocursos", source, "PT", list);
  const prog = await writePrograms(ctx, source, recs, { version: `infocursos-${edition}`, released_at: null, url: `${INFOCURSOS}/${file}` }, inst.ids);
  const url = `${INFOCURSOS}/bds.asp`;
  const facts = list.flatMap((i) => {
    const id = inst.ids.get(i.key);
    const t = totals.get(i.key);
    if (!id || !t || !t.total) return [];
    const scope = `сумма по ${t.courses} курсам Infocursos (CTeSP, licenciatura, mestrado integrado, mestrado), ${t.year}; без докторантуры и студентов на этапе стажировки/диссертации — настоящее число студентов вуза больше. Код DGES ${i.key}.`;
    const f: FactDraft[] = [
      { field: "students_total", value: t.total, as_of: t.year, source_url: url, note: `Студенты: ${scope}` },
      { field: "students_intl", value: t.foreign, as_of: t.year, source_url: url, note: `Студенты с иностранным гражданством (включая обмен): ${scope}` },
      { field: "intl_share", value: Math.round((t.foreign / t.total) * 1000) / 1000, as_of: t.year, source_url: url, note: `Доля иностранцев среди студентов тех же курсов, ${t.year}; рассчитана по двум суммам Infocursos.` },
    ];
    return [{ id, facts: f }];
  });
  const fc = await writeFacts(ctx, source, `infocursos-${edition}`, facts);
  return { ...inst.c, ...prog, ...fc, ...Object.fromEntries(Object.entries(skipped).map(([k, v]) => [`skip_${k}`, v])) };
}

// ── Запуск ──────────────────────────────────────────────────────────────────

const RUN: Partial<Record<Part, (ctx: Ctx) => Promise<Record<string, number>>>> = { se_susa_navet: runSweden, no_dbh: runNorway, pt_infocursos: runPortugal };

export async function run(ctx: Ctx): Promise<Record<string, number>> {
  const part = flag("part");
  if (part && !(PARTS as readonly string[]).includes(part)) throw new Error(`--part: ${PARTS.join(" | ")}`);
  const parts = (part ? [part] : PARTS) as Part[];
  const out: Record<string, number> = {};
  for (const p of parts) {
    const why = UNAVAILABLE[p];
    if (why) {
      // Отдельно вызванная часть без данных — ошибка; в общем прогоне — запись в журнал.
      if (part) throw new Error(`${p}: ${why}`);
      ctx.log(`${p}: пропуск — ${why}`);
      out[`${p}.unavailable`] = 1;
      continue;
    }
    ctx.log(`── ${p}`);
    const c = await RUN[p]!({ ...ctx, log: (...a) => ctx.log(`[${p}]`, ...a) });
    Object.assign(out, parts.length > 1 ? Object.fromEntries(Object.entries(c).map(([k, v]) => [`${p}.${k}`, v])) : c);
  }
  return out;
}
