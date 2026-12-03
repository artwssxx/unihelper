// Открытые данные Азии (источники владельца): Тайвань, Япония, Индонезия, Таиланд. Части — флагом --part=<id источника>:
//   tw_moe_directory      справочник вузов Минобразования Тайваня (сайт, государственный/частный) — сопоставление, синонимы zh
//   tw_moe_departments    отделения по уровням → программы (дневные бакалавриат/магистратура/докторантура) и факты о вузе
//   tw_moe_tuition        базовая плата за семестр (бакалавриат) → факт tuition_note
//   jp_niad_basic_info    «大学基本情報» NIAD (государственные и публичные вузы) → факты и программы
//   id_kemdiktisaintek_data  вузы, программы и аккредитация BAN-PT Индонезии → вузы, программы, факты
//   th_mhesi_opendata     программы, студенты и иностранцы Таиланда → программы и факты
// Не загружаются (причина — в аудите docs/data-sources/added/asia_open.json): tw_moe_courses, jp_niad_portraits_api, jp_jpcup,
// id_pddikti, ph_ched_heida. Без --part — все загружаемые части по очереди.
//   npm run ingest -- asia_open [--part=<id>] [--dry-run] [--limit=N] [--file=<папка с ранее скачанными файлами>]
// Вуз: ID источника → сайт → название (и местные варианты) → единственный вуз на домене; создаём недостающие только там, где
// есть сайт (Тайвань, Индонезия) и не больше 40% записей.

import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { creationAllowed, delimiterOf, matchAsia, parseDelimited, readXlsxPlain, type AsiaInst } from "@/lib/ingest/asiaOpen";
import { ID_FILES, ID_NAMESPACE, ID_SOURCE, ID_YEAR, idAkreditasi, idFacts, idInstitution, idInstitutions, idProgramCounts, idPrograms, type IdPt } from "@/lib/ingest/asiaOpenId";
import { JP_FILES, JP_ID_NAMESPACE, JP_PAGE, JP_SOURCE, jpFacts, jpFileName, jpGraduate, jpInstitutions, jpRecords, jpReiwa, jpSchools, jpUndergrad, type JpFile } from "@/lib/ingest/asiaOpenJp";
import { TH_FILES, TH_NAMESPACE, TH_SOURCE, thFacts, thInstitutions, thPrograms, thSchools } from "@/lib/ingest/asiaOpenTh";
import {
  TW_ID_NAMESPACE, TW_SOURCES, TW_URLS, rocYear, twDirectory, twFacts, twInstitutions, twLatestYear, twPrograms, twTotals, twTuitionFacts, twTypeFact,
} from "@/lib/ingest/asiaOpenTw";
import { factProblems, factRow, sameKeyBatches, type FactDraft } from "@/lib/ingest/factDraft";
import { buildIndex, resolveDuplicates } from "@/lib/ingest/match";
import type { ProgramRec } from "@/lib/ingest/programs";
import { readXlsx, rowsToRecords, unzip } from "@/lib/ingest/xlsxSheet";
import {
  addAliases, addInstitutionIds, aliasesOf, ensureSource, finishRun, idsOf, insertInstitution, institutionsOf, recordRelease, startRun,
  updateReleaseCount, upsertFacts, upsertPrograms, type SourceRow,
} from "@/lib/server/ingest";
import type { Ctx } from "./run";

const UA = "Mozilla/5.0 (compatible; catalog-ingest)";
const AUDIT = join(process.cwd(), "docs/data-sources/added/asia_open.json");

/** Причины, по которым источник из списка владельца не загружается (подробно — в аудите). */
const NOT_LOADED: Record<string, string> = {
  tw_moe_courses: "список курсов 2019/20 с именами преподавателей (персональные данные) — программы берутся из tw_moe_departments",
  jp_niad_portraits_api: "Web-API требует регистрации и ключа доступа — те же данные открыты в Excel (jp_niad_basic_info)",
  jp_jpcup: "HTML-портал без открытой лицензии (все права защищены) — массовая выгрузка запрещена",
  id_pddikti: "сайт отвечает 403 «Memverifikasi Browser Anda» (проверка браузера) — защиту не обходим; выгрузки PDDikti берём с портала id_kemdiktisaintek_data",
  ph_ched_heida: "HTML-каталог без лицензии, с персональными данными (руководители, личные почты и телефоны), без выгрузки и API",
};

// ── Загрузка ───────────────────────────────────────────────────────────────

async function fetchBuf(url: string, tries = 4): Promise<Buffer> {
  let last: unknown = null;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(new URL(url).href, { headers: { "user-agent": UA, accept: "*/*" } });
      if (!r.ok) throw new Error(`HTTP ${r.status} ${url}`);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) {
      last = e;
      if (/HTTP 4\d\d/.test(String(e))) break;
      await new Promise((res) => setTimeout(res, 2000 * (i + 1)));
    }
  }
  throw new Error(`${url}: ${String(last)}`);
}

/** Файл с таким именем в папке --file (до 3 уровней вложенности). */
function localFile(ctx: Ctx, name: string): string | null {
  if (!ctx.file) return null;
  const walk = (d: string, depth: number): string | null => {
    for (const e of readdirSync(d)) {
      const p = join(d, e);
      const st = statSync(p);
      if (st.isFile() && e === name) return p;
      if (st.isDirectory() && depth < 3) {
        const hit = walk(p, depth + 1);
        if (hit) return hit;
      }
    }
    return null;
  };
  return walk(ctx.file, 0);
}

async function obtain(ctx: Ctx, name: string, url: () => Promise<string>, tries = 4): Promise<Buffer> {
  const local = localFile(ctx, name);
  if (local) {
    ctx.log(`файл ${name}: ${local}`);
    return readFileSync(local);
  }
  const u = await url();
  ctx.log(`загрузка ${u}`);
  return fetchBuf(u, tries);
}

const csvOf = (buf: Buffer) => {
  const text = buf.toString("utf8");
  return parseDelimited(text, delimiterOf(text));
};

function sourceRow(id: string): SourceRow {
  const all = JSON.parse(readFileSync(AUDIT, "utf8")) as SourceRow[];
  const s = all.find((x) => x.id === id);
  if (!s) throw new Error(`нет источника ${id} в ${AUDIT}`);
  return { ...s, review_status: "pending" };
}

// ── Общая запись: вузы → ID, синонимы, факты, программы ─────────────────────

/** Повтор при таймауте базы (боевая база под нагрузкой других импортов отвечает «statement timeout»). */
async function retry<T>(ctx: Ctx, what: string, fn: () => Promise<T>, tries = 5): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (i >= tries || !/timeout|fetch failed|ECONNRESET|socket/i.test(String(e))) throw e;
      ctx.log(`${what}: ${String(e).slice(0, 120)} — повтор ${i}`);
      await new Promise((res) => setTimeout(res, 3000 * i));
    }
  }
}

/** Запись небольшими пачками с повтором. */
async function inSlices<T>(ctx: Ctx, what: string, rows: T[], size: number, fn: (part: T[]) => Promise<unknown>) {
  for (let i = 0; i < rows.length; i += size) await retry(ctx, what, () => fn(rows.slice(i, i + size)));
}

interface PartInput {
  sourceId: string;
  /** Сопоставлять по единственному вузу на академическом домене (только где у каждого вуза свой домен). */
  baseDomain?: boolean;
  country: string;
  namespace: string;
  release: { version: string; released_at: string | null; url: string | null };
  insts: AsiaInst[];
  facts: Map<string, FactDraft[]>;
  programs: ProgramRec[];
}

async function ingest(ctx: Ctx, p: PartInput): Promise<Record<string, number>> {
  const insts = ctx.limit ? p.insts.slice(0, ctx.limit) : p.insts;
  const keys = new Set(insts.map((i) => i.key));
  const programs = p.programs.filter((r) => keys.has(r.instKey));
  const c = {
    institutions: insts.length, by_id: 0, by_host: 0, by_domain: 0, by_name: 0, by_alt: 0, by_base: 0, duplicates: 0, unmatched: 0,
    created: 0, would_create: 0, create_blocked: 0, aliases: 0, facts: 0, facts_invalid: 0, programs: programs.length, programs_saved: 0, programs_no_inst: 0, failed: 0,
  };

  // Сопоставление (чтение базы — и в --dry-run).
  const known = await retry(ctx, "institution_ids", () => idsOf(p.namespace));
  const keyOfId = new Map<string, string>();
  for (const [k, id] of known) keyOfId.set(id, k);
  const all = await retry(ctx, "institutions", () => institutionsOf(p.country));
  const idx = buildIndex(all, all.length ? await retry(ctx, "aliases", () => aliasesOf(all.map((i) => i.id))) : []);
  const idOf = new Map<string, string>();
  const fresh: { rec: AsiaInst & { size: number | null }; id: string }[] = [];
  const unmatched: AsiaInst[] = [];
  for (const r of insts) {
    const k = known.get(r.key);
    if (k) { idOf.set(r.key, k); c.by_id++; continue; }
    const m = matchAsia(idx, r, { baseDomain: p.baseDomain });
    // Вуз уже привязан к другому ID этого источника — не склеиваем (кампус, переименование).
    if (m && keyOfId.has(m.id) && keyOfId.get(m.id) !== r.key) { c.duplicates++; continue; }
    if (m) {
      fresh.push({ rec: r, id: m.id });
      c[`by_${m.by}` as "by_host"]++;
    } else unmatched.push(r);
  }
  const { kept, dropped } = resolveDuplicates(idx, fresh);
  c.duplicates += dropped.length;
  // Сопоставления по общему домену — для глаз: «запись → вуз каталога».
  const risky = kept.filter((m) => m.rec.host && !idx.byHost.get(m.rec.host)?.has(m.id) && matchAsia(idx, { ...m.rec, altNames: [], host: null }) == null);
  if (risky.length) ctx.log(`по общему домену (${risky.length}):`, risky.slice(0, 15).map((m) => `${m.rec.name} (${m.rec.host}) → ${idx.info.get(m.id)?.name}`).join("; "));
  if (dropped.length) ctx.log(`дубли (${dropped.length}), не записываем:`, dropped.slice(0, 10).map((d) => d.name).join("; "));
  for (const m of kept) idOf.set(m.rec.key, m.id);
  c.unmatched = unmatched.length;
  const toCreate = unmatched.filter((r) => r.create);
  const allowed = creationAllowed(insts.length, toCreate.length);
  if (!allowed && toCreate.length) {
    c.create_blocked = toCreate.length;
    ctx.log(`СТОП создания: не найдено ${toCreate.length} из ${insts.length} (> 40%) — вузы не создаются, проверь сопоставление`);
  }
  if (unmatched.length) ctx.log(`не найдены в каталоге (${unmatched.length}), примеры:`, unmatched.slice(0, 12).map((u) => `${u.key} ${u.name}${u.host ? ` (${u.host})` : ""}${u.create ? " *" : ""}`).join("; "));

  const factRows = (id: string, key: string) => {
    const out: Record<string, unknown>[] = [];
    for (const f of p.facts.get(key) ?? []) {
      const pr = factProblems(f);
      if (pr.length) {
        c.facts_invalid++;
        if (c.facts_invalid <= 5) ctx.log("факт отброшен:", key, f.field, pr.join("; "));
        continue;
      }
      out.push(factRow("institution", id, p.sourceId, f));
    }
    return out;
  };

  if (ctx.dryRun) {
    c.would_create = allowed ? toCreate.length : 0;
    c.facts = [...p.facts.entries()].filter(([k]) => keys.has(k)).reduce((s, [, f]) => s + f.filter((x) => !factProblems(x).length).length, 0);
    c.facts_invalid = [...p.facts.entries()].filter(([k]) => keys.has(k)).reduce((s, [, f]) => s + f.filter((x) => factProblems(x).length).length, 0);
    const ex = [...p.facts.entries()].find(([k, f]) => keys.has(k) && f.length);
    if (ex) ctx.log("пример фактов:", ex[0], JSON.stringify(ex[1]).slice(0, 1200));
    if (programs.length) ctx.log("пример программ:", JSON.stringify(programs.slice(0, 2).map((r) => r.row)).slice(0, 1400));
    if (toCreate.length && allowed) ctx.log("будут созданы, примеры:", toCreate.slice(0, 8).map((u) => `${u.name} (${u.host})`).join("; "));
    return c;
  }

  await ensureSource(sourceRow(p.sourceId));
  const releaseId = await recordRelease(p.sourceId, { ...p.release, records: insts.length });
  const runId = await startRun(p.sourceId, releaseId);
  try {
    const verifiedAt = new Date().toISOString();
    if (allowed) {
      for (const r of toCreate) {
        try {
          const id = await insertInstitution({
            name: r.name, country_code: p.country, city: r.city, website: r.website, domains: r.host ? [r.host] : [], types: ["education"],
            established: r.established ?? null, source_id: p.sourceId, verified_at: verifiedAt,
          });
          idOf.set(r.key, id);
          c.created++;
        } catch (e) {
          c.failed++;
          ctx.log("вуз не создан:", r.key, r.name, String(e).slice(0, 160));
        }
      }
    }
    await inSlices(ctx, "institution_ids", [...idOf].filter(([k]) => !known.has(k)).map(([k, id]) => ({ institution_id: id, namespace: p.namespace, value: k })), 200, addInstitutionIds);
    const aliases = insts.filter((r) => idOf.has(r.key)).map((r) => ({ institution_id: idOf.get(r.key)!, alias: r.name, kind: "label" as const, lang: r.lang }));
    await inSlices(ctx, "aliases", aliases, 200, addAliases);
    c.aliases = aliases.length;

    const facts: Record<string, unknown>[] = [];
    for (const [k, id] of idOf) facts.push(...factRows(id, k));
    for (const b of sameKeyBatches(facts)) await inSlices(ctx, "facts", b, 250, async (part) => (c.facts += await upsertFacts(part)));

    const rows: Record<string, unknown>[] = [];
    for (const r of programs) {
      const id = idOf.get(r.instKey);
      if (!id) { c.programs_no_inst++; continue; }
      rows.push({ ...r.row, institution_id: id, verified_at: verifiedAt, updated_at: verifiedAt });
    }
    const uniq = [...new Map(rows.map((r) => [r.external_key as string, r])).values()];
    await inSlices(ctx, "programs", uniq, 100, async (part) => {
      c.programs_saved += await upsertPrograms(part);
      if (c.programs_saved % 5000 < 100) ctx.log(`программ сохранено ${c.programs_saved}`);
    });
    await updateReleaseCount(releaseId, insts.length);
    await finishRun(runId, c.failed ? "partial" : "ok", c);
  } catch (e) {
    await finishRun(runId, "failed", c, String(e).slice(0, 500));
    throw e;
  }
  return c;
}

// ── Тайвань ───────────────────────────────────────────────────────────────

/** Ссылка на ресурс набора data.gov.tw (CSV) — из API портала, чтобы не зависеть от года в пути. */
async function twResource(dataset: string): Promise<string> {
  const j = JSON.parse((await fetchBuf(`https://data.gov.tw/api/v2/rest/dataset/${dataset}`)).toString("utf8")) as { result: { distribution: { resourceFormat: string; resourceDownloadUrl: string }[] } };
  const r = j.result.distribution.find((d) => /csv/i.test(d.resourceFormat));
  if (!r) throw new Error(`data.gov.tw ${dataset}: нет CSV`);
  return r.resourceDownloadUrl;
}

async function twLoad(ctx: Ctx) {
  const dirRows = csvOf(await obtain(ctx, "u1_new.csv", () => twResource("6091")));
  const deptRows = csvOf(await obtain(ctx, "sdata.csv", () => twResource("9621")));
  const dir = twDirectory(dirRows);
  const year = twLatestYear(deptRows);
  const totals = twTotals(deptRows, year);
  const dirYear = Math.max(...[...dir.values()].map((d) => d.year));
  const codes = new Set([...[...dir.values()].filter((d) => d.year === dirYear).map((d) => d.code), ...totals.keys()]);
  ctx.log(`Тайвань: справочник ${dir.size} кодов (последний год ${dirYear}), отделения ${deptRows.length} строк, год ${year}, вузов ${totals.size}`);
  return { dir, deptRows, year, totals, insts: twInstitutions(dir, totals, codes) };
}

async function twDirectoryPart(ctx: Ctx) {
  const t = await twLoad(ctx);
  const facts = new Map<string, FactDraft[]>();
  for (const i of t.insts) {
    const d = t.dir.get(i.key);
    const f = d ? twTypeFact(d) : null;
    if (f) facts.set(i.key, [f]);
  }
  return ingest(ctx, { sourceId: TW_SOURCES.directory, baseDomain: true, country: "TW", namespace: TW_ID_NAMESPACE, release: { version: `${Math.max(...[...t.dir.values()].map((d) => d.year))} 學年度`, released_at: null, url: TW_URLS.directory }, insts: t.insts, facts, programs: [] });
}

async function twDepartmentsPart(ctx: Ctx) {
  const t = await twLoad(ctx);
  const facts = new Map<string, FactDraft[]>();
  for (const [k, tot] of t.totals) facts.set(k, twFacts(tot, t.year));
  const programs = twPrograms(t.deptRows, t.year, t.dir);
  ctx.log(`программ (дневные, бакалавриат и выше): ${programs.length}`);
  return ingest(ctx, { sourceId: TW_SOURCES.departments, baseDomain: true, country: "TW", namespace: TW_ID_NAMESPACE, release: { version: `${t.year} 學年度 (${rocYear(t.year)})`, released_at: null, url: TW_URLS.departments }, insts: t.insts, facts, programs });
}

async function twTuitionPart(ctx: Ctx) {
  const t = await twLoad(ctx);
  const rows = csvOf(await obtain(ctx, "tuition.csv", () => twResource("24726")));
  const fees = twTuitionFacts(rows);
  const facts = new Map<string, FactDraft[]>();
  for (const [k, v] of fees) facts.set(k, [v.fact]);
  const year = Math.max(...[...fees.values()].map((v) => v.year));
  return ingest(ctx, { sourceId: TW_SOURCES.tuition, baseDomain: true, country: "TW", namespace: TW_ID_NAMESPACE, release: { version: `${year} 學年度`, released_at: null, url: TW_URLS.tuition }, insts: t.insts.filter((i) => fees.has(i.key)), facts, programs: [] });
}

// ── Япония ────────────────────────────────────────────────────────────────

async function jpPart(ctx: Ctx) {
  // Последний год — по ссылкам страницы («r08.html» → 2026).
  let year = new Date().getFullYear();
  const files = new Map<JpFile, Buffer>();
  const local = JP_FILES.every((f) => localFile(ctx, jpFileName(year, f))) ? year : JP_FILES.every((f) => localFile(ctx, jpFileName(year - 1, f))) ? year - 1 : null;
  if (local) {
    year = local;
    for (const f of JP_FILES) files.set(f, readFileSync(localFile(ctx, jpFileName(year, f))!));
  } else {
    const page = (await fetchBuf(JP_PAGE)).toString("utf8");
    const reiwa = Math.max(...[...page.matchAll(/r(\d\d)\.html/g)].map((m) => Number(m[1])));
    if (!Number.isFinite(reiwa) || reiwa < 1) throw new Error("NIAD: не нашёл год на странице таблиц");
    year = 2018 + reiwa;
    const zipUrl = `https://portal.niad.ac.jp/ptrt/zip/${jpReiwa(year)}.zip`;
    ctx.log(`загрузка ${zipUrl}`);
    const zip = unzip(await fetchBuf(zipUrl));
    for (const f of JP_FILES) {
      const name = [...zip.keys()].find((k) => k.endsWith(jpFileName(year, f)));
      if (!name) throw new Error(`NIAD ${year}: в архиве нет ${jpFileName(year, f)}`);
      files.set(f, zip.get(name)!);
    }
  }
  const t = Object.fromEntries(JP_FILES.map((f) => [f, jpRecords(readXlsxPlain(files.get(f)!))])) as Record<JpFile, Record<string, string>[]>;
  ctx.log(`Япония ${year}: ${JP_FILES.map((f) => `${f} ${t[f].length}`).join(", ")}`);
  const schools = jpSchools({ A: t["07go_A"], B: t["07go_B"], D: t["08go_D"], F: t["11go_gkssu"] });
  const facts = new Map<string, FactDraft[]>();
  for (const [k, s] of schools) facts.set(k, jpFacts(s, year));
  const programs = [...jpUndergrad(t["08go_D"], year), ...jpGraduate(t["09go_I"], t["09go_H"], year)];
  ctx.log(`вузов ${schools.size}, программ ${programs.length}`);
  return ingest(ctx, { sourceId: JP_SOURCE, country: "JP", namespace: JP_ID_NAMESPACE, release: { version: `${year} (${jpReiwa(year)}), на 1 мая`, released_at: null, url: JP_PAGE }, insts: jpInstitutions(schools), facts, programs });
}

// ── Индонезия ─────────────────────────────────────────────────────────────

async function idPart(ctx: Ctx) {
  const sheet = async (k: keyof typeof ID_FILES) => rowsToRecords(readXlsx(await obtain(ctx, ID_FILES[k].file, async () => ID_FILES[k].download)));
  const ptRows = await sheet("pt");
  const prodi = await sheet("prodi");
  const akred = idAkreditasi(await sheet("akreditasi"));
  const pts = new Map<string, IdPt>();
  for (const r of ptRows) {
    const pt = idInstitution(r);
    if (pt) pts.set(pt.npsn, pt);
  }
  const counts = idProgramCounts(prodi);
  const programs = idPrograms(prodi, pts);
  const insts = idInstitutions(pts, counts);
  const facts = new Map<string, FactDraft[]>();
  for (const i of insts) facts.set(i.key, idFacts(pts.get(i.key)!, counts.get(i.key), akred.get(i.key) ?? null));
  ctx.log(`Индонезия: вузов ${pts.size} (с программами ${insts.length}), программ всего ${prodi.length}, S1/D4/S2/S3 ${programs.length}, аккредитаций ${akred.size}`);
  return ingest(ctx, { sourceId: ID_SOURCE, country: "ID", namespace: ID_NAMESPACE, release: { version: `${ID_YEAR}/${ID_YEAR + 1 - 2000} (публикация 2025)`, released_at: null, url: ID_FILES.prodi.page }, insts, facts, programs });
}

// ── Таиланд ───────────────────────────────────────────────────────────────

async function thPart(ctx: Ctx) {
  const name = (u: string) => decodeURIComponent(new URL(u).pathname.split("/").pop()!);
  const get = (k: keyof typeof TH_FILES) => obtain(ctx, name(TH_FILES[k].url), async () => TH_FILES[k].url, 12);
  const cur = csvOf(await get("curricula"));
  const std = csvOf(await get("students"));
  const foreign = csvOf(await get("foreign"));
  const programs = thPrograms(cur, "2025");
  const schools = thSchools(std, foreign, programs);
  const sem = std[0]?.SEMESTER ? `${std[0].SEMESTER}-й семестр` : null;
  const facts = new Map<string, FactDraft[]>();
  for (const [k, s] of schools) facts.set(k, thFacts(s, { students: sem }));
  ctx.log(`Таиланд: программ ${cur.length} (бакалавриат и выше ${programs.length}), студенты ${std.length} строк, иностранцы ${foreign.length} строк, вузов ${schools.size}`);
  return ingest(ctx, { sourceId: TH_SOURCE, country: "TH", namespace: TH_NAMESPACE, release: { version: "univ_cur_11_01 (2025), univ_std_11_01 2567/2, univ_std_11_03 2566–2568", released_at: null, url: TH_FILES.curricula.page }, insts: thInstitutions(schools), facts, programs });
}

// ── Части ─────────────────────────────────────────────────────────────────

const PARTS: Record<string, (ctx: Ctx) => Promise<Record<string, number>>> = {
  tw_moe_directory: twDirectoryPart,
  tw_moe_departments: twDepartmentsPart,
  tw_moe_tuition: twTuitionPart,
  jp_niad_basic_info: jpPart,
  id_kemdiktisaintek_data: idPart,
  th_mhesi_opendata: thPart,
};

export async function run(ctx: Ctx): Promise<Record<string, number>> {
  const part = process.argv.find((a) => a.startsWith("--part="))?.slice(7) ?? null;
  if (part && NOT_LOADED[part]) throw new Error(`${part} не загружается: ${NOT_LOADED[part]}`);
  if (part && !PARTS[part]) throw new Error(`Часть: ${Object.keys(PARTS).join(" | ")} (не загружаются: ${Object.keys(NOT_LOADED).join(", ")})`);
  const list = part ? [part] : Object.keys(PARTS);
  const out: Record<string, number> = {};
  for (const p of list) {
    ctx.log(`── ${p}`);
    const c = await PARTS[p](ctx);
    ctx.log(`${p}:`, JSON.stringify(c));
    for (const [k, v] of Object.entries(c)) out[list.length > 1 ? `${p}.${k}` : k] = v;
  }
  return out;
}
