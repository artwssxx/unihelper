// Центральная Азия (источники владельца): части --part=<id источника>, без --part — все по очереди.
//   kz_ashyq_nobd — Казахстан, НОБД «Организации высшего образования» (ashyq.data.gov.kz, CC BY 4.0): вузы, сайты, названия kk/ru, год основания.
//   epvo          — Казахстан, ЕПВО (epvo.kz): реестр образовательных программ (бакалавриат, магистратура; языки kk/ru/en),
//                   паспорта вузов (стоимость за текущий год, аккредитация), контингент студентов.
//   kg_edugate    — Кыргызстан, EduGate (edugate.ilim.gov.kg): приём иностранных граждан — план, язык, форма, сумма оплаты, заявки.
//   tj_ntc        — Таджикистан, НЦТ (ntc.tj): план приёма по группам специальностей (PDF) — бюджет/платно, сумма, язык, форма.
//   tm_dalasgar   — Туркменистан: открытых данных нет (портал перенаправляет на новостной сайт), часть только сообщает об этом.
//
//   npm run -s ingest -- central_asia --part=epvo [--dry-run] [--limit=N] [--file=<папка кеша>] [--create-missing]
//
// --file — папка для кеша ответов (подпапка на часть): повторный запуск не ходит в сеть. --limit — первые N вузов.
// Новые вузы создаются, только если после сопоставления недостающих не больше 40 % (иначе нужен --create-missing после проверки).
// Персональные данные не берём: из ответов читаются только поля программ и вузов (ни ФИО сотрудников, ни ИИН, ни контактов).

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { excerptOf, type FactDraft } from "@/lib/ingest/factDraft";
import {
  coreName, cleanOrgName, epvoPassportProgs, epvoProgram, epvoRegEntry, EPVO_LANG, kgPlanFor, kgProgram, kzLanguagesText, nobdRecord,
  type EpvoGop, type EpvoPassportProg, type EpvoRegEntry, type EpvoUniv, type KgPlan, type KgSpec, type KzNobdInst,
} from "@/lib/ingest/centralAsia";
import { tjFootnotes, tjInstKey, tjPageRows, tjPrograms, tjSectionOf, type PdfItem, type TjRow } from "@/lib/ingest/centralAsiaTj";
import { buildIndex, matchInstitution } from "@/lib/ingest/match";
import { baseDomain, hostOf, normName } from "@/lib/ingest/normalize";
import type { ProgramRec } from "@/lib/ingest/programs";
import { readXlsx, rowsToRecords } from "@/lib/ingest/xlsxSheet";
import {
  addAliases, addInstitutionIds, aliasesOf, ensureSource, idsOf, insertInstitution, institutionsOf, type SourceRow,
} from "@/lib/server/ingest";
import { saveFacts, toRows } from "./openDataCommon";
import { savePrograms } from "./programsCommon";
import type { Ctx } from "./run";

const UA = "Mozilla/5.0 (compatible; catalog-ingest)";
const PARTS = ["kz_ashyq_nobd", "epvo", "kg_edugate", "tj_ntc", "tm_dalasgar"] as const;
type Part = (typeof PARTS)[number];
const TODAY = new Date().toISOString().slice(0, 10);
const argv = process.argv.slice(2);
const flag = (name: string) => argv.find((a) => a.startsWith(`--${name}=`))?.split("=").slice(1).join("=") ?? null;
const CREATE_MISSING = argv.includes("--create-missing");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Карточка источника из аудита (docs/data-sources/added/central_asia.json) — для ensureSource. */
function auditSource(id: Part): SourceRow {
  const all = JSON.parse(readFileSync(join(process.cwd(), "docs/data-sources/added/central_asia.json"), "utf8")) as SourceRow[];
  const s = all.find((x) => x.id === id);
  if (!s) throw new Error(`нет записи ${id} в docs/data-sources/added/central_asia.json`);
  return { ...s, review_status: "pending" };
}

// ── Сеть и кеш ──────────────────────────────────────────────────────────────

async function fetchRetry(url: string, init: RequestInit = {}, tries = 3): Promise<Response> {
  let last: unknown = null;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { ...init, headers: { "user-agent": UA, accept: "application/json, */*", ...(init.headers ?? {}) } });
      if (r.status >= 500 || r.status === 429) throw new Error(`HTTP ${r.status} ${url}`);
      return r;
    } catch (e) {
      last = e;
      await sleep(2000 * (i + 1));
    }
  }
  throw last instanceof Error ? last : new Error(String(last));
}

/** Кеш ответов в --file/<часть>/<имя>: при повторном запуске сеть не нужна. */
function cache(ctx: Ctx, part: Part) {
  const dir = ctx.file ? join(ctx.file, part) : null;
  if (dir && !existsSync(dir)) mkdirSync(dir, { recursive: true });
  return {
    async json<T>(name: string, load: () => Promise<T>): Promise<T> {
      const p = dir ? join(dir, name) : null;
      if (p && existsSync(p)) return JSON.parse(readFileSync(p, "utf8")) as T;
      const v = await load();
      if (p) {
        mkdirSync(dirname(p), { recursive: true });
        writeFileSync(p, JSON.stringify(v));
      }
      return v;
    },
    async bin(name: string, load: () => Promise<Buffer>): Promise<Buffer> {
      const p = dir ? join(dir, name) : null;
      if (p && existsSync(p)) return readFileSync(p);
      const v = await load();
      if (p) {
        mkdirSync(dirname(p), { recursive: true });
        writeFileSync(p, v);
      }
      return v;
    },
  };
}

async function getJson<T>(url: string): Promise<T> {
  const r = await fetchRetry(url);
  if (!r.ok) throw new Error(`HTTP ${r.status} ${url}`);
  return (await r.json()) as T;
}

async function getBin(url: string): Promise<Buffer> {
  const r = await fetchRetry(url, { headers: { accept: "*/*" } });
  if (!r.ok) throw new Error(`HTTP ${r.status} ${url}`);
  return Buffer.from(await r.arrayBuffer());
}

// ── Сопоставление вузов ─────────────────────────────────────────────────────

interface SrcInst {
  key: string;
  name: string;
  labels: { alias: string; lang: string | null }[];
  host: string | null;
  city: string | null;
  /** Названия только для сопоставления (из другого официального источника), в синонимы не пишутся. */
  matchNames?: string[];
}

/**
 * Вузы источника → id каталога: ID источника → сайт/название (ROR и синонимы) → местные названия → «ядро» названия.
 * Недостающие создаются, если их не больше 40 % (или задан --create-missing). Пишет institution_ids и местные названия (label).
 */
async function resolveInsts(ctx: Ctx, country: string, namespace: string, source: SourceRow, list: SrcInst[], subset: Set<string> | null = null) {
  const c = { institutions: list.length, by_id: 0, by_crosswalk: 0, by_host: 0, by_domain: 0, by_site_label: 0, by_name: 0, by_label: 0, by_core: 0, created: 0, unmatched: 0, create_blocked: 0 };
  const cw = (JSON.parse(readFileSync(join(process.cwd(), "data/catalog/central_asia/crosswalk.json"), "utf8")) as Record<string, Record<string, { host: string }>>)[namespace] ?? {};
  const known = await idsOf(namespace);
  const insts = await institutionsOf(country);
  // aliasesOf отдаёт не больше 1000 строк за запрос (без постраничности) — берём синонимы небольшими пачками вузов.
  const aliases: { institution_id: string; alias: string }[] = [];
  for (let i = 0; i < insts.length; i += 25) aliases.push(...(await aliasesOf(insts.slice(i, i + 25).map((x) => x.id))));
  const idx = buildIndex(insts, aliases);
  const core = new Map<string, Set<string>>();
  const addCore = (s: string, id: string) => {
    const k = coreName(s);
    if (k.length < 12 || !k.includes(" ")) return;
    core.set(k, (core.get(k) ?? new Set()).add(id));
  };
  for (const i of insts) addCore(i.name, i.id);
  for (const a of aliases) addCore(a.alias, a.institution_id);
  // Имя сайта без зоны: «krsu.kg» и «krsu.edu.kg», «adam.kg» и «adam.edu.kg» — один вуз (только внутри страны, имя от 4 букв).
  const siteLabel = (h: string | null) => (h ? baseDomain(h).split(".")[0] : null);
  const bySite = new Map<string, Set<string>>();
  for (const i of insts) {
    for (const h of new Set([...i.domains.map((d) => hostOf(d)), hostOf(i.website)])) {
      const l = siteLabel(h);
      if (l && l.length >= 4) bySite.set(l, (bySite.get(l) ?? new Set()).add(i.id));
    }
  }
  const map = new Map<string, string>();
  const missing: SrcInst[] = [];
  for (const s of list) {
    let id = known.get(s.key) ?? null;
    if (id) c.by_id++;
    if (!id && cw[s.key]) {
      const hit = idx.byHost.get(cw[s.key].host);
      if (hit?.size === 1) { id = [...hit][0]; c.by_crosswalk++; }
      else ctx.log(`сопоставление вручную не сработало: ${s.key} → ${cw[s.key].host}`);
    }
    if (!id) {
      const m = matchInstitution(idx, { host: s.host, name: s.name, city: s.city });
      if (m) { id = m.id; c[m.by === "host" ? "by_host" : m.by === "domain" ? "by_domain" : "by_name"]++; }
    }
    if (!id && s.host) {
      const hit = bySite.get(siteLabel(s.host) ?? "");
      if (hit?.size === 1) { id = [...hit][0]; c.by_site_label++; }
    }
    if (!id) {
      for (const n of [...s.labels.map((l) => l.alias), ...(s.matchNames ?? [])]) {
        const m = matchInstitution(idx, { host: null, name: n, city: s.city });
        if (m) { id = m.id; c.by_label++; break; }
      }
    }
    if (!id) {
      for (const n of [s.name, ...s.labels.map((l) => l.alias), ...(s.matchNames ?? [])]) {
        const hit = core.get(coreName(n));
        if (hit?.size === 1) { id = [...hit][0]; c.by_core++; break; }
      }
    }
    if (id) map.set(s.key, id);
    else missing.push(s);
  }
  // Доля недостающих — по всему источнику (и при --limit), запись — только для выбранных вузов.
  c.unmatched = missing.length;
  const share = list.length ? missing.length / list.length : 0;
  const inSubset = (k: string) => !subset || subset.has(k);
  const allowCreate = CREATE_MISSING || share <= 0.4;
  if (missing.length) ctx.log(`не сопоставлено ${missing.length} из ${list.length} (${Math.round(share * 100)} %)${allowCreate ? "" : " — больше 40 %, новые вузы не создаю (нужен --create-missing)"}:`, missing.slice(0, ctx.dryRun ? 80 : 12).map((m) => m.name).join(" | "));
  if (ctx.dryRun) {
    if (!allowCreate) c.create_blocked = missing.length;
    return { map, c };
  }
  await ensureSource(source);
  const verifiedAt = new Date().toISOString();
  if (allowCreate) {
    for (const s of missing.filter((m) => inSubset(m.key))) {
      try {
        const id = await insertInstitution({
          name: s.name, country_code: country, city: s.city, website: s.host ? `https://${s.host}` : null, domains: s.host ? [s.host] : [],
          types: ["education"], source_id: source.id, verified_at: verifiedAt,
        });
        map.set(s.key, id);
        c.created++;
      } catch (e) {
        ctx.log("вуз не создан:", s.key, String(e).slice(0, 160));
      }
    }
  } else c.create_blocked = missing.length;
  await addInstitutionIds([...map].filter(([k]) => !known.has(k) && inSubset(k)).map(([value, institution_id]) => ({ institution_id, namespace, value })));
  await addAliases(list.filter((s) => inSubset(s.key)).flatMap((s) => {
    const id = map.get(s.key);
    return id ? s.labels.map((l) => ({ institution_id: id, alias: l.alias, kind: "label" as const, lang: l.lang })) : [];
  }));
  return { map, c };
}

/**
 * Запись программ с повтором: при нагрузке на базу пачка upsert иногда падает по statement timeout. Upsert идемпотентен,
 * поэтому повторяем весь вызов (каждая попытка — отдельный запуск в ingestion_runs, неудачные остаются со статусом failed).
 */
async function saveProgramsRetry(ctx: Ctx, recs: ProgramRec[], o: Parameters<typeof savePrograms>[2]) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await savePrograms(ctx, recs, o);
    } catch (e) {
      if (attempt >= 4 || !/statement timeout/i.test(String(e))) throw e;
      ctx.log(`запись программ: ${String(e).slice(0, 120)} — повтор ${attempt + 1} через ${20 * attempt} с`);
      await sleep(20000 * attempt);
    }
  }
}

const prefixed = (p: string, o: Record<string, number>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [`${p}${k}`, v]));
const uniqLabels = (xs: { alias: string | null | undefined; lang: string | null }[]) => {
  const seen = new Set<string>();
  return xs.flatMap((x) => {
    const a = (x.alias ?? "").replace(/\s+/g, " ").trim();
    if (!a || a.length > 300 || seen.has(normName(a))) return [];
    seen.add(normName(a));
    return [{ alias: a, lang: x.lang }];
  });
};

async function writeFacts(ctx: Ctx, sourceId: string, facts: { id: string; facts: FactDraft[] }[]) {
  const c = { invalid: 0 };
  const rows = facts.flatMap((f) => toRows(ctx, "institution", f.id, sourceId, f.facts, c));
  if (ctx.dryRun) {
    ctx.log("факты (пример):", JSON.stringify(rows.slice(0, 3)).slice(0, 900));
    return { facts: rows.length, facts_invalid: c.invalid };
  }
  return { facts: await saveFacts(rows), facts_invalid: c.invalid };
}

// ── Казахстан: НОБД на ashyq.data.gov.kz ───────────────────────────────────

const ASHYQ_DATASET = "magda-ds-657bcedf-5a1b-4435-9e12-e6950422fde0";
const ASHYQ_PAGE = `https://ashyq.data.gov.kz/dataset/${ASHYQ_DATASET}/details`;

async function kzNobd(ctx: Ctx): Promise<Record<string, number>> {
  const ch = cache(ctx, "kz_ashyq_nobd");
  type Dist = { aspects: { "dcat-distribution-strings": { downloadURL?: string; license?: string; modified?: string } } };
  const rec = await ch.json("record.json", () =>
    getJson<{ aspects: { "dataset-distributions": { distributions: Dist[] }; "dcat-dataset-strings": { modified?: string } } }>(
      `https://ashyq.data.gov.kz/api/v0/registry/records/${ASHYQ_DATASET}?optionalAspect=dcat-dataset-strings&optionalAspect=dataset-distributions&dereference=true`,
    ),
  );
  const dists = rec.aspects["dataset-distributions"].distributions.map((d) => d.aspects["dcat-distribution-strings"]).filter((d) => /\.xlsx$/i.test(d.downloadURL ?? ""));
  const licenses = new Set(dists.map((d) => d.license));
  if (![...licenses].every((l) => /CC BY ?4\.0/i.test(l ?? ""))) throw new Error(`лицензия набора изменилась: ${[...licenses].join(", ")}`);
  const insts: KzNobdInst[] = [];
  for (const d of dists) {
    const name = d.downloadURL!.split("/").pop()!;
    const buf = await ch.bin(name, () => getBin(d.downloadURL!));
    for (const r of rowsToRecords(readXlsx(buf))) {
      const x = nobdRecord(r);
      if (x) insts.push(x);
    }
  }
  const uniq = [...new Map(insts.map((i) => [i.id, i])).values()];
  const list = ctx.limit ? uniq.slice(0, ctx.limit) : uniq;
  ctx.log(`НОБД (${ASHYQ_PAGE}): файлов ${dists.length}, вузов ${uniq.length}, с сайтом ${uniq.filter((i) => i.host).length}`);
  // Мост к ЕПВО: те же официальные названия ru/kk → английское название ЕПВО (для сопоставления с ROR, в синонимы не пишется).
  const epvoStats = await cache(ctx, "epvo").json("stat_students.json", () => getJson<{ universities: EpvoStatUniv[] }>(`${EPVO}/s/statistics/students`));
  const enByName = new Map<string, string>();
  for (const u of epvoStats.universities) {
    const en = u.nameEn && !/[а-яәіңғүұқөһ]/iu.test(u.nameEn) ? cleanOrgName(u.nameEn) : null;
    if (!en) continue;
    for (const n of [u.nameRu, u.nameKz]) if (n) enByName.set(normName(cleanOrgName(n)), en);
  }
  const src: SrcInst[] = uniq.map((i) => ({
    matchNames: [i.nameRu, i.nameKk].map((n) => enByName.get(normName(cleanOrgName(n)))).filter((x): x is string => Boolean(x)),
    key: i.id,
    name: cleanOrgName(i.shortRu && !/^[А-ЯA-Z"«]{2,8}\s*["»]?$/u.test(cleanOrgName(i.shortRu)) && cleanOrgName(i.shortRu).length > 8 ? i.shortRu : i.nameRu) || i.nameRu,
    labels: uniqLabels([
      { alias: i.nameRu, lang: "ru" }, { alias: i.shortRu, lang: "ru" }, { alias: cleanOrgName(i.nameRu), lang: "ru" },
      { alias: i.nameKk, lang: "kk" }, { alias: i.shortKk, lang: "kk" }, { alias: cleanOrgName(i.nameKk), lang: "kk" },
    ]),
    host: i.host,
    city: i.city,
  }));
  // Год основания (ESTABLISH_DATE) не пишем: в НОБД это иногда дата перерегистрации (Yessenov University — 2019, в ROR — 1976;
  // военные институты — 2023). Число студентов и выпускников тоже не берём: свежее — в ЕПВО, «выпускники» неоднозначны.
  const source = auditSource("kz_ashyq_nobd");
  const { c } = await resolveInsts(ctx, "KZ", "kz_ashyq_nobd", source, src, ctx.limit ? new Set(list.map((i) => i.id)) : null);
  return c;
}

// ── Казахстан: ЕПВО ─────────────────────────────────────────────────────────

const EPVO = "https://epvo.kz/api/epvo-app/external";

/** Вуз в статистике ЕПВО (казахское название — в поле nameKz). */
type EpvoStatUniv = Omit<EpvoUniv, "nameKk"> & {
  nameKz: string | null;
  count: number; foreignStudentsCount: number; studentsCountByAcademicDegree: Record<string, number>; studentsCountByLanguage: Record<string, number>;
};

/** Сессия реестра: публичная страница реестра отправляет POST с токеном XSRF из cookie — так же делаем и мы (без входа). */
async function epvoSession(): Promise<{ cookie: string; token: string }> {
  const r = await fetchRetry(`${EPVO}/s/statistics/rep-submission`);
  await r.arrayBuffer();
  const cookies = r.headers.getSetCookie?.() ?? [];
  const xsrf = cookies.map((c) => /XSRF-TOKEN=([^;]+)/.exec(c)?.[1]).find(Boolean);
  if (!xsrf) throw new Error("ЕПВО: нет XSRF-TOKEN в ответе");
  return { cookie: `XSRF-TOKEN=${xsrf}`, token: xsrf };
}

/** Реестр ОП ЕПВО по вузу и языку обучения (бакалавриат + магистратура), постранично; в кеш — только поля программ. */
async function epvoRegistry(sess: { cookie: string; token: string }, univ: number, lang: number): Promise<EpvoRegEntry[]> {
  const out: EpvoRegEntry[] = [];
  for (let page = 0; page < 50; page++) {
    const body = {
      pageNumber: page, size: 500,
      filter: {
        repView: 1, appStatus: "", appStatuses: [], status: "APPROVED", searchText: "", eduType: "", appType: "", catoCode: 0, universityId: univ,
        professionType: 0, degreeTypes: [1, 2, 3], studyLang: lang, centerTrainingDirection: 0, centerProfession: 0, dateRegistrationFrom: null,
        dateRegistrationTo: null, dateUpdateFrom: null, dateUpdateTo: null, actual: true, actualUpdated: false, applicationOfHrTraining: 1,
        universityStatus: "ACTIVE", professionalStandards: [], psEpId: 0, distinctType: "", accreditation: 0, psId: null, okedId: null, profId: null,
        onlineOvpo: null, langId: 1,
      },
    };
    const r = await fetchRetry(`${EPVO}/rep/publication/applications`, {
      method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json", "x-xsrf-token": sess.token, cookie: sess.cookie },
    });
    if (!r.ok) throw new Error(`ЕПВО реестр: HTTP ${r.status} (вуз ${univ}, язык ${lang})`);
    const d = (await r.json()) as { dtoList?: Record<string, unknown>[]; totalElements?: number };
    for (const x of d.dtoList ?? []) {
      const e = epvoRegEntry(x);
      if (e) out.push(e);
    }
    if ((page + 1) * 500 >= (d.totalElements ?? 0)) break;
    await sleep(500);
  }
  return out;
}

async function epvo(ctx: Ctx): Promise<Record<string, number>> {
  const ch = cache(ctx, "epvo");
  const stats = await ch.json("stat_students.json", () => getJson<{ universities: EpvoStatUniv[] }>(`${EPVO}/s/statistics/students`));
  type Dict = { id: number; nameRu: string; code: string | null };
  const ohpe = await ch.json("stat_ohpe.json", () =>
    getJson<{ universities: { id: number; universityTypeId: number | null }[]; universityTypes: Dict[]; professions: Dict[] }>(
      `${EPVO}/s/statistics/ohpe?universityTypeId=&universityFormId=&regionCode=&professionCode=&specializationId=`,
    ),
  );
  const typeOf = new Map(ohpe.universities.map((u) => [u.id, ohpe.universityTypes.find((t) => t.id === u.universityTypeId)?.nameRu ?? null]));
  const gops = new Map<number, EpvoGop>(ohpe.professions.map((p) => [p.id, { code: p.code, nameRu: p.nameRu }]));
  const univs = [...stats.universities].sort((a, b) => b.count - a.count);
  const list = ctx.limit ? univs.slice(0, ctx.limit) : univs;
  const year = new Date().getUTCMonth() >= 7 ? new Date().getUTCFullYear() : new Date().getUTCFullYear() - 1;

  // Паспорт вуза (программы со стоимостью, языки) и аккредитация — по каждому вузу; общие сведения паспорта (ИИН руководителя) не запрашиваем.
  const passport = new Map<number, { progs: Map<string, EpvoPassportProg>; langs: string | null; acc: { body: string | null; period: string | null } }>();
  let sess: { cookie: string; token: string } | null = null;
  const registry = new Map<string, { e: EpvoRegEntry; langs: Set<string> }>();
  for (const [n, u] of list.entries()) {
    const edu = await ch.json(`edu/${u.id}.json`, async () => {
      await sleep(300);
      return getJson<{ eduPrograms?: unknown; studyLanguages?: { ru?: string } | null }>(`${EPVO}/s/ohpe-passport/edu-process/public/${u.id}`).catch(() => ({}));
    });
    const acc = await ch.json(`acc/${u.id}.json`, async () => {
      await sleep(300);
      return getJson<{ accreditationBody?: { ru?: string } | null; accreditationValidityPeriod?: string | null }>(`${EPVO}/s/ohpe-passport/accreditation/public/${u.id}`).catch(() => ({}));
    });
    passport.set(u.id, {
      progs: epvoPassportProgs(edu as { eduPrograms?: unknown }),
      langs: (edu as { studyLanguages?: { ru?: string } | null }).studyLanguages?.ru ?? null,
      acc: { body: (acc as { accreditationBody?: { ru?: string } | null }).accreditationBody?.ru ?? null, period: (acc as { accreditationValidityPeriod?: string | null }).accreditationValidityPeriod ?? null },
    });
    for (const lang of [2, 1, 3]) {
      const entries = await ch.json(`reg/${u.id}-${lang}.json`, async () => {
        sess ??= await epvoSession();
        const x = await epvoRegistry(sess, u.id, lang);
        await sleep(400);
        return x;
      });
      for (const e of entries) {
        const r = registry.get(e.regNo) ?? { e, langs: new Set<string>() };
        r.langs.add(EPVO_LANG[lang]);
        registry.set(e.regNo, r);
      }
    }
    if ((n + 1) % 10 === 0) ctx.log(`вузов ${n + 1} из ${list.length}, записей реестра ${registry.size}`);
  }

  const byId = new Map(list.map((u) => [u.id, u]));
  const recs: ProgramRec[] = [];
  let excluded = 0;
  for (const { e, langs } of registry.values()) {
    const u = byId.get(e.univId);
    if (!u) continue;
    if (e.excluded) { excluded++; continue; }
    const p = epvoProgram(e, { id: u.id, nameRu: cleanOrgName(u.nameRu) || u.nameRu, nameKk: u.nameKz, nameEn: u.nameEn }, [...langs], e.code ? passport.get(u.id)?.progs.get(e.code) : undefined, e.gop != null ? gops.get(e.gop) : undefined, year);
    if (p) recs.push(p);
  }
  ctx.log(`реестр: записей ${registry.size}, исключённых ${excluded}, программ (бакалавриат/магистратура) ${recs.length}, с английским ${recs.filter((r) => r.row.languages.includes("en")).length}, со стоимостью ${recs.filter((r) => r.row.tuition_min != null).length}`);

  const source = auditSource("epvo");
  const src: SrcInst[] = univs.map((u) => ({
    key: String(u.id),
    name: cleanOrgName(u.nameRu) || u.nameRu,
    labels: uniqLabels([
      { alias: u.nameRu, lang: "ru" }, { alias: cleanOrgName(u.nameRu), lang: "ru" }, { alias: u.nameKz, lang: "kk" }, { alias: cleanOrgName(u.nameKz), lang: "kk" },
      { alias: u.nameEn && !/[а-яәіңғүұқөһ]/iu.test(u.nameEn) ? u.nameEn : null, lang: "en" },
    ]),
    host: null,
    city: null,
  }));
  const { map, c } = await resolveInsts(ctx, "KZ", "epvo", source, src, ctx.limit ? new Set(list.map((u) => String(u.id))) : null);
  const release = { version: `epvo-${TODAY}`, released_at: TODAY, url: "https://epvo.kz/" };
  const pc = await saveProgramsRetry(ctx, recs, { source, release, country: "KZ", idNamespace: "epvo", createMissing: false });

  // Факты вуза: контингент (ЕПВО, на дату запроса), языки, аккредитация, тип, число программ.
  const progCount = new Map<string, number>();
  for (const r of recs) progCount.set(r.instKey, (progCount.get(r.instKey) ?? 0) + 1);
  const statsUrl = `${EPVO}/s/statistics/students`;
  const facts = list.flatMap((u) => {
    const id = map.get(String(u.id));
    if (!id) return [];
    const p = passport.get(u.id);
    const f: FactDraft[] = [];
    const base = { as_of: TODAY, source_url: statsUrl };
    if (u.count > 0) {
      f.push({ field: "students_total", value: u.count, ...base, note: `Обучающиеся по данным ЕПВО на ${TODAY} (все уровни: бакалавриат, магистратура, резидентура, докторантура и др.). ID вуза в ЕПВО ${u.id}.` });
      f.push({ field: "students_intl", value: u.foreignStudentsCount ?? 0, ...base, note: "Иностранные граждане среди обучающихся (ЕПВО, все уровни)." });
      f.push({ field: "intl_share", value: Math.round(((u.foreignStudentsCount ?? 0) / u.count) * 10000) / 10000, ...base, note: "Доля иностранных граждан среди обучающихся (ЕПВО, все уровни)." });
      const bach = u.studentsCountByAcademicDegree?.["1"];
      if (bach) f.push({ field: "students_undergrad", value: bach, ...base, note: "Обучающиеся бакалавриата (ЕПВО)." });
    }
    const langs = kzLanguagesText(p?.langs, u.studentsCountByLanguage);
    if (langs) f.push({ field: "language_of_instruction", value: langs, as_of: TODAY, source_url: `${EPVO}/s/ohpe-passport/edu-process/public/${u.id}`, note: p?.langs ? "Языки обучения из паспорта вуза в ЕПВО." : "Языки обучения по числу студентов (ЕПВО)." });
    if (p?.acc.body) {
      const text = `${p.acc.body}${p.acc.period ? `, срок действия ${p.acc.period}` : ""}`;
      f.push({ field: "qa_result", value: text.slice(0, 400), as_of: TODAY, source_url: `${EPVO}/s/ohpe-passport/accreditation/public/${u.id}`, excerpt: excerptOf(text), note: "Институциональная аккредитация по паспорту вуза в ЕПВО (аккредитационный орган и срок)." });
    }
    const t = typeOf.get(u.id);
    if (t) f.push({ field: "institution_type", value: t, as_of: TODAY, source_url: `${EPVO}/s/statistics/ohpe`, note: "Тип вуза по классификатору ЕПВО." });
    const n = progCount.get(String(u.id));
    if (n) f.push({ field: "programs_count", value: n, as_of: TODAY, source_url: "https://epvo.kz/", note: "Образовательные программы бакалавриата и магистратуры в Реестре ОП ЕПВО (действующие, без исключённых)." });
    return f.length ? [{ id, facts: f }] : [];
  });
  return { ...c, ...prefixed("programs_", pc), registry_entries: registry.size, registry_excluded: excluded, ...(await writeFacts(ctx, source.id, facts)) };
}

// ── Кыргызстан: EduGate ─────────────────────────────────────────────────────

const EDUGATE = "https://edugate.ilim.gov.kg/edugate/api";
type Ok<T> = { error: boolean; message?: string; result: T };

async function kgEdugate(ctx: Ctx): Promise<Record<string, number>> {
  const ch = cache(ctx, "kg_edugate");
  const res = <T>(d: Ok<T>, what: string) => {
    if (d.error) throw new Error(`EduGate ${what}: ${d.message}`);
    return d.result;
  };
  const years = res(await ch.json("years.json", () => getJson<Ok<{ id_years: number; years_education: string; active: number }[]>>(`${EDUGATE}/shared/years`)), "years");
  const ws = res(await ch.json("ws.json", () => getJson<Ok<{ id_ws: number; ws: string; active: number }[]>>(`${EDUGATE}/shared/ws`)), "ws");
  const yr = years.find((y) => y.active === 1) ?? years[0];
  const wsActive = ws.find((w) => w.active === 1) ?? ws[0];
  const year = Number(yr.years_education.slice(0, 4));
  const univs = res(await ch.json("university.json", () => getJson<Ok<{ id_univ: number; university: string; url: string | null }[]>>(`${EDUGATE}/shared/university`)), "university");
  const plans = res(await ch.json(`plan-${yr.id_years}.json`, () => getJson<Ok<KgPlan[]>>(`${EDUGATE}/statistics/plan-admission?id_years=${yr.id_years}`)), "plan-admission");
  const uadm = res(await ch.json(`uadm-${yr.id_years}.json`, () => getJson<Ok<{ id_university: number; kol_plan: number | null; total: number | null }[]>>(`${EDUGATE}/statistics/university-admission?id_years=${yr.id_years}`)), "university-admission");
  const list = ctx.limit ? univs.slice(0, ctx.limit) : univs;
  const recs: ProgramRec[] = [];
  let specs = 0;
  for (const u of list) {
    const rows = res(await ch.json(`spec-${yr.id_years}-${wsActive.id_ws}/${u.id_univ}.json`, async () => {
      await sleep(300);
      return getJson<Ok<KgSpec[]>>(`${EDUGATE}/shared/university/${u.id_univ}/specialty?id_years=${yr.id_years}&id_ws=${wsActive.id_ws}`);
    }), "specialty") ?? [];
    specs += rows.length;
    const host = hostOf(u.url);
    for (const s of rows) {
      const p = kgProgram(s, { id: u.id_univ, name: u.university, host }, kgPlanFor(s, u.id_univ, plans), year);
      if (p) recs.push(p);
    }
  }
  const dupes = recs.length - new Set(recs.map((r) => r.row.external_key)).size;
  ctx.log(`EduGate ${yr.years_education} (${wsActive.ws}): вузов ${list.length}, специальностей ${specs}, программ ${recs.length} (повторов ключа ${dupes}), английский ${recs.filter((r) => r.row.languages.includes("en")).length}, с суммой оплаты ${recs.filter((r) => r.row.tuition_min != null).length}`);
  const source = auditSource("kg_edugate");
  const src: SrcInst[] = univs.map((u) => ({ key: String(u.id_univ), name: u.university, labels: uniqLabels([{ alias: u.university, lang: "ru" }]), host: hostOf(u.url), city: null }));
  const { map, c } = await resolveInsts(ctx, "KG", "kg_edugate", source, src, ctx.limit ? new Set(list.map((u) => String(u.id_univ))) : null);
  const release = { version: `edugate-${yr.years_education}-${TODAY}`, released_at: TODAY, url: "https://edugate.ilim.gov.kg/edugate/opendata" };
  const pc = await saveProgramsRetry(ctx, recs, { source, release, country: "KG", idNamespace: "kg_edugate", createMissing: false });
  const progCount = new Map<string, number>();
  for (const r of recs) progCount.set(r.instKey, (progCount.get(r.instKey) ?? 0) + 1);
  const facts = list.flatMap((u) => {
    const id = map.get(String(u.id_univ));
    if (!id) return [];
    const a = uadm.find((x) => x.id_university === u.id_univ);
    const f: FactDraft[] = [];
    const base = { as_of: TODAY, source_url: "https://edugate.ilim.gov.kg/edugate/opendata/university-admission" };
    if (a?.kol_plan) f.push({ field: "admission_quota", value: a.kol_plan, ...base, note: `План приёма иностранных граждан через EduGate на ${yr.years_education} (сумма мест по специальностям вуза, контракт).` });
    if (a?.total) f.push({ field: "applicants_total", value: a.total, ...base, note: `Заявки иностранных абитуриентов в вуз через EduGate на ${yr.years_education} (на дату запроса, все статусы).` });
    const n = progCount.get(String(u.id_univ));
    if (n) f.push({ field: "programs_count", value: n, as_of: TODAY, source_url: "https://edugate.ilim.gov.kg/edugate/universities", note: `Специальности для иностранных граждан в EduGate, ${yr.years_education}, ${wsActive.ws.toLowerCase()}.` });
    return f.length ? [{ id, facts: f }] : [];
  });
  return { ...c, ...prefixed("programs_", pc), specialties: specs, ...(await writeFacts(ctx, source.id, facts)) };
}

// ── Таджикистан: план приёма НЦТ ────────────────────────────────────────────

const NTC_PAGE = "https://ntc.tj/tj/ba-dovtalab/nakshai-kabul";
/** Группы специальностей (11 классов) — файлы плана приёма 2026; ссылки — со страницы «Нақшаи қабул 2026–2027». */
const TJ_GROUPS: { file: string; name: string }[] = [
  { file: "Plan_cluster_1-11_2026.pdf", name: "Естественные и технические науки (группа 1)" },
  { file: "Plan_cluster_2-11_2026.pdf", name: "Экономика и география (группа 2)" },
  { file: "Plan_cluster_3-11_2026.pdf", name: "Филология, педагогика и искусство (группа 3)" },
  { file: "Plan_cluster_4-11_2026.pdf", name: "Обществоведение и право (группа 4)" },
  { file: "Plan_cluster_5-11_2026.pdf", name: "Медицина, биология и спорт (группа 5)" },
];

async function tjNtc(ctx: Ctx): Promise<Record<string, number>> {
  const ch = cache(ctx, "tj_ntc");
  const { getDocumentProxy } = await import("unpdf");
  const rows: TjRow[] = [];
  const footnotes: Record<string, Record<string, string>> = {};
  const c0 = { pdf_pages: 0, pdf_rows: 0, pdf_problems: 0, pdf_empty_pages: 0 };
  for (const g of TJ_GROUPS) {
    const buf = await ch.bin(g.file, () => getBin(`https://ntc.tj/images/file/${g.file}`));
    const pdf = await getDocumentProxy(new Uint8Array(buf));
    let section: string | null = null;
    const problems: string[] = [];
    for (let p = 1; p <= pdf.numPages; p++) {
      const tc = await (await pdf.getPage(p)).getTextContent();
      const items: PdfItem[] = (tc.items as { str?: string; transform?: number[]; width?: number }[])
        .filter((i) => i.str?.trim() && i.transform)
        .map((i) => ({ str: i.str!, x: i.transform![4], y: i.transform![5], w: i.width ?? 0 }));
      section = tjSectionOf(items) ?? section;
      if (section !== "he") continue;
      c0.pdf_pages++;
      Object.assign((footnotes[g.name] ??= {}), tjFootnotes(items));
      const r = tjPageRows(items, problems);
      if (!r.length && !items.some((i) => /Ихтисораҳо дар ҷадвал/u.test(i.str))) c0.pdf_empty_pages++;
      rows.push(...r.map((x) => ({ ...x, group: g.name })));
      c0.pdf_rows += r.length;
    }
    c0.pdf_problems += problems.length;
    if (problems.length) ctx.log(`${g.file}: не разобрано строк ${problems.length}:`, problems.slice(0, 3).join(" || "));
  }
  const all = tjPrograms(rows, 2026, footnotes);
  const instNames = [...new Set(all.map((p) => p.instName))];
  const keep = new Set((ctx.limit ? instNames.slice(0, ctx.limit) : instNames).map(tjInstKey));
  const recs = all.filter((p) => keep.has(p.instKey));
  ctx.log(`НЦТ 2026: строк плана ${rows.length}, программ ${all.length}, вузов ${instNames.length}; бюджетных мест ${all.reduce((s, p) => s + Number(p.row.extra.quota_grant ?? 0), 0)}, платных ${all.reduce((s, p) => s + Number(p.row.extra.quota_contract ?? 0), 0)}`);
  const cityOf = new Map<string, string | null>();
  for (const r of rows) {
    const k = tjInstKey(r.institution);
    if (!cityOf.has(k)) cityOf.set(k, r.city);
  }
  const source = auditSource("tj_ntc");
  const allKeys = [...new Set(all.map((p) => p.instKey))];
  const src: SrcInst[] = allKeys.map((k) => {
    const name = all.find((p) => p.instKey === k)!.instName;
    return { key: k, name, labels: uniqLabels([{ alias: name, lang: "tg" }]), host: null, city: cityOf.get(k) ?? null };
  });
  const { map, c } = await resolveInsts(ctx, "TJ", "tj_ntc", source, src, ctx.limit ? keep : null);
  const release = { version: "nakshai-kabul-2026-2027", released_at: "2026-01-29", url: NTC_PAGE };
  const pc = await saveProgramsRetry(ctx, recs, { source, release, country: "TJ", idNamespace: "tj_ntc", createMissing: false });
  const agg = new Map<string, { grant: number; contract: number; n: number }>();
  for (const p of recs) {
    const a = agg.get(p.instKey) ?? { grant: 0, contract: 0, n: 0 };
    a.grant += Number(p.row.extra.quota_grant ?? 0);
    a.contract += Number(p.row.extra.quota_contract ?? 0);
    a.n++;
    agg.set(p.instKey, a);
  }
  const note = "План приёма на 2026/27 на базе 11 классов по данным НЦТ (сумма по специальностям вуза во всех формах обучения; первая волна регистрации).";
  const facts = [...agg].flatMap(([k, a]) => {
    const id = map.get(k);
    if (!id) return [];
    const base = { as_of: "2026-01-29", source_url: NTC_PAGE };
    return [{ id, facts: [
      { field: "admission_quota" as const, value: a.grant + a.contract, ...base, note },
      { field: "admission_quota_grant" as const, value: a.grant, ...base, note: `${note} Бюджетные места («ройгон»).` },
      { field: "admission_quota_contract" as const, value: a.contract, ...base, note: `${note} Платные места («пулакӣ»).` },
      { field: "programs_count" as const, value: a.n, ...base, note: "Программы (специальность × форма × язык обучения) в плане приёма НЦТ на 2026/27." },
    ] }];
  });
  return { ...c0, ...c, ...prefixed("programs_", pc), ...(await writeFacts(ctx, source.id, facts)) };
}

// ── Туркменистан ────────────────────────────────────────────────────────────

async function tmDalasgar(ctx: Ctx): Promise<Record<string, number>> {
  const r = await fetchRetry("https://dalasgar.bilim.tm/", { redirect: "manual" }).catch(() => null);
  const where = r?.headers.get("location") ?? null;
  ctx.log(`dalasgar.bilim.tm: HTTP ${r?.status ?? "нет ответа"}${where ? ` → ${where}` : ""}. Открытого списка вузов и специальностей нет (портал «Sanly bilim», «Все права защищены»), данные не загружаются.`);
  return { unavailable: 1 };
}

export async function run(ctx: Ctx): Promise<Record<string, number>> {
  const part = flag("part");
  if (part && !(PARTS as readonly string[]).includes(part)) throw new Error(`--part: ${PARTS.join(" | ")}`);
  const parts = (part ? [part] : PARTS) as Part[];
  const fns: Record<Part, (ctx: Ctx) => Promise<Record<string, number>>> = { kz_ashyq_nobd: kzNobd, epvo, kg_edugate: kgEdugate, tj_ntc: tjNtc, tm_dalasgar: tmDalasgar };
  const out: Record<string, number> = {};
  for (const p of parts) {
    ctx.log(`── ${p}`);
    const c = await fns[p](ctx);
    Object.assign(out, parts.length > 1 ? prefixed(`${p}.`, c) : c);
  }
  return out;
}
