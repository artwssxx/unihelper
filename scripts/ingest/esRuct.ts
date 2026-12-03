// Испания целиком в одном адаптере (одна степень — одна строка, без дублей между источниками):
//   --part=ruct  RUCT, реестр университетов: карточка каждого университета → факты recognized_by и institution_type (с URL и цитатой);
//                коды RUCT университетов записываются в institution_ids (namespace «ruct») — по ним потом находятся вузы программ.
//   --part=qedu  QEDU: списки степеней grado / doble grado / máster / doble máster по 32 областям (те же данные, что кнопка
//                «скачать csv/xlsx» в приложении) + подробности (места, цена кредита, ссылка) — --details=foreign (по умолчанию,
//                только степени с обучением на иностранном языке) | all | none.
//   --part=siiu  SIIU / EUCT: xlsx «Preinscripción por titulación» — места, зачисленные, минимальный балл (grado, государственные
//                очные университеты), последний учебный год.
//   Без --part — все три. Программы (qedu/siiu) пишутся одним набором строк es_ruct:<вуз>:<степень> из кеша всех частей.
//   npm run ingest -- es_ruct --file=<папка-кеш> [--part=ruct,qedu,siiu] [--details=foreign|all|none] [--dry-run] [--limit=N]
// Условия: Aviso legal Министерства (ciencia.gob.es) — QEDU: «La reutilización de esta información podrá tener objeto comercial
// o no comercial» с указанием источника и даты обновления; портал — воспроизведение только с указанием источника. Массовой выгрузки
// HTML-поиска RUCT по степеням не делаем: степени берём из QEDU (официальная выгрузка), из RUCT — только карточки университетов.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  ES_AMBITO, QEDU_LEVELS, RUCT_BASE, esAltHosts, esPrograms, esUniversity, qeduKey, ructFacts, ructList, ructTotal, ructUniversity, siiuIndex,
  type EsUniversity, type QeduDetail, type QeduItem, type RuctUniversity,
} from "@/lib/ingest/esRuct";
import { chunked, hostOf } from "@/lib/ingest/normalize";
import type { ProgramRec } from "@/lib/ingest/programs";
import { readXlsx } from "@/lib/ingest/xlsx";
import { ensureSource, finishRun, idsOf, recordRelease, startRun, updateReleaseCount, upsertPrograms } from "@/lib/server/ingest";
import { resolveInstitutions, saveFacts, type FactRow } from "./factsCommon";
import { preMatch } from "./previewMatch";
import { savePrograms } from "./programsCommon";
import type { Ctx } from "./run";

const UA = "Mozilla/5.0 (compatible; catalog-ingest)";
const QEDU_URL = "https://www.ciencia.gob.es/home/qedu/main/zona02/0";
// Ссылка на xlsx меняется с каждым выпуском — актуальная на странице https://www.ciencia.gob.es/Ministerio/Estadisticas/SIIU/UCT.html
const SIIU_XLSX = "https://www.ciencia.gob.es/dam/jcr:002463cb-6984-4286-9252-649a69c3863f/PreinscripcionEUCT_2025_26.xlsx";
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const flag = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=").slice(1).join("=") ?? null;

const SOURCES = {
  es_ruct: {
    id: "es_ruct",
    name: "RUCT (Registro de Universidades, Centros y Títulos)",
    publisher: "Ministerio de Ciencia, Innovación y Universidades, Spain",
    url: "https://www.educacion.gob.es/ruct/consultauniversidades?actual=universidades",
    geography: "ES",
    license: "Aviso legal ciencia.gob.es: reproduction allowed only citing the source; no open data licence for the RUCT lookup",
    attribution: "Fuente: Registro de Universidades, Centros y Títulos (RUCT), Ministerio de Ciencia, Innovación y Universidades",
    status: "active",
  },
  es_qedu: {
    id: "es_qedu",
    name: "QEDU — Qué estudiar y dónde en la universidad",
    publisher: "Ministerio de Ciencia, Innovación y Universidades, Spain",
    url: "https://www.ciencia.gob.es/qedu.html",
    geography: "ES",
    license: "Aviso legal ciencia.gob.es (QEDU): reuse for commercial or non-commercial purposes allowed, citing the source and last update date",
    attribution: "Fuente: QEDU, Ministerio de Ciencia, Innovación y Universidades (ciencia.gob.es)",
    status: "active",
  },
  es_siiu_uct: {
    id: "es_siiu_uct",
    name: "SIIU — Estadística de Universidades, Centros y Titulaciones (EUCT)",
    publisher: "Ministerio de Ciencia, Innovación y Universidades, Spain (Sistema Integrado de Información Universitaria)",
    url: "https://www.ciencia.gob.es/Ministerio/Estadisticas/SIIU/UCT.html",
    geography: "ES",
    license: "Aviso legal ciencia.gob.es: reuse allowed citing the source (Catálogo de datos del Ministerio)",
    attribution: "Fuente: Sistema Integrado de Información Universitaria (SIIU). Ministerio de Ciencia, Innovación y Universidades",
    status: "active",
  },
};

function cachePath(ctx: Ctx, name: string) {
  return join(ctx.file!, name);
}
function readCache<T>(ctx: Ctx, name: string): T | null {
  const p = cachePath(ctx, name);
  return existsSync(p) ? (JSON.parse(readFileSync(p, "utf8")) as T) : null;
}
function writeCache(ctx: Ctx, name: string, data: unknown) {
  const p = cachePath(ctx, name);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, typeof data === "string" || Buffer.isBuffer(data) ? data : JSON.stringify(data));
}

/** Запрос с повторами: сервера министерства иногда сбрасывают соединение. */
async function request(url: string, init: RequestInit = {}, binary = false): Promise<string | Buffer> {
  for (let attempt = 1; ; attempt++) {
    // Таймаут: отдельные запросы к серверу министерства зависают на минуты без ответа.
    const r = await fetch(url, { ...init, headers: { "User-Agent": UA, ...(init.headers ?? {}) }, signal: AbortSignal.timeout(20_000) }).catch((e) => e as Error);
    if (!(r instanceof Error) && r.ok) {
      if (binary) return Buffer.from(await r.arrayBuffer());
      const buf = Buffer.from(await r.arrayBuffer());
      const ct = r.headers.get("content-type") ?? "";
      return new TextDecoder(/iso-8859-1/i.test(ct) ? "latin1" : "utf-8").decode(buf);
    }
    if (attempt >= 5) throw new Error(`${url}: ${r instanceof Error ? r.message : r.status}`);
    await pause(2000 * attempt);
  }
}

// ── RUCT ────────────────────────────────────────────────────────────────────

async function ructUniversities(ctx: Ctx): Promise<RuctUniversity[]> {
  const cached = readCache<RuctUniversity[]>(ctx, "ruct/universities.json");
  if (cached) return cached;
  const listUrl = (p: number) => `${RUCT_BASE}/listauniversidades?actual=universidades&cccaa=&tipo_univ=&textoCodigoUniversidad=&codigoUniversidad=&consulta=1&d-8320336-p=${p}`;
  const first = String(await request(listUrl(1)));
  const pages = Math.ceil((ructTotal(first) ?? 10) / 10);
  const list = ructList(first);
  for (let p = 2; p <= pages; p++) {
    await pause(1500);
    list.push(...ructList(String(await request(listUrl(p)))));
  }
  ctx.log(`RUCT: в реестре ${ructTotal(first)} записей, университетов ${list.length}`);
  const out: RuctUniversity[] = [];
  for (const u of list) {
    await pause(1500);
    const html = String(await request(`${RUCT_BASE}/universidad.action?codigoUniversidad=${u.code}&actual=universidades`));
    const parsed = ructUniversity(html, u.code);
    if (parsed) out.push(parsed);
    else ctx.log("RUCT: карточка не разобрана:", u.code, u.name);
  }
  writeCache(ctx, "ruct/universities.json", out);
  return out;
}

async function partRuct(ctx: Ctx) {
  const all = await ructUniversities(ctx);
  const unis = ctx.limit ? all.slice(0, ctx.limit) : all;
  const { ids, counters } = await resolveInstitutions(
    ctx,
    unis.map((u) => ({ key: u.code, name: u.name, city: u.locality, website: u.website, altHosts: esAltHosts(hostOf(u.website)) })),
    { country: "ES", namespace: "ruct", sourceId: "es_ruct", createMissing: true },
  );
  const facts: FactRow[] = [];
  for (const u of unis) {
    const id = ids.get(u.code) ?? (ctx.dryRun ? `?${u.code}` : null);
    if (!id) continue;
    for (const f of ructFacts(u)) facts.push({ entity_type: "institution", entity_id: id, ...f, unit: null, as_of: new Date().toISOString().slice(0, 10) });
  }
  const today = new Date().toISOString().slice(0, 10);
  return saveFacts(ctx, SOURCES.es_ruct, { version: today, released_at: today, url: SOURCES.es_ruct.url }, facts, { ...counters, universities: unis.length });
}

// ── QEDU ────────────────────────────────────────────────────────────────────

async function qeduPost(form: Record<string, string>): Promise<unknown> {
  const body = new URLSearchParams(form).toString();
  const t = String(await request(QEDU_URL, { method: "POST", body, headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8", "X-Requested-With": "XMLHttpRequest", Accept: "application/json" } }));
  return JSON.parse(t || "null");
}

async function qeduItems(ctx: Ctx): Promise<QeduItem[]> {
  const items = new Map<string, QeduItem>();
  for (const ambito of Object.keys(ES_AMBITO)) {
    const name = `qedu/list_${ambito}.json`;
    let list = readCache<QeduItem[]>(ctx, name);
    if (!list) {
      await pause(1500);
      const r = await qeduPost({ action: "tarjeta", offset: "0", consulta: "", niveles: QEDU_LEVELS.map((l) => `'${l}'`).join(","), ambitos: ambito });
      list = Array.isArray(r) ? (r as QeduItem[]) : [];
      writeCache(ctx, name, list);
    }
    for (const it of list) {
      const k = qeduKey(it.codUniv, it.codTitula, it.codCentro);
      if (!items.has(k)) items.set(k, { ...it, ambito });
    }
  }
  ctx.log(`QEDU: записей «степень в центре»: ${items.size}`);
  return [...items.values()];
}

async function qeduDetails(ctx: Ctx, items: QeduItem[], mode: string): Promise<Map<string, QeduDetail>> {
  const name = "qedu/details.json";
  const store = readCache<Record<string, QeduDetail>>(ctx, name) ?? {};
  const wanted = mode === "none" ? [] : items.filter((it) => mode === "all" || String(it.idiomaextranjero) === "1");
  const todo = wanted.filter((it) => !store[qeduKey(it.codUniv, it.codTitula, it.codCentro)]);
  if (todo.length && !ctx.dryRun) {
    ctx.log(`QEDU: подробностей нужно загрузить ${todo.length} (уже есть ${wanted.length - todo.length})`);
    for (const [i, it] of todo.entries()) {
      await pause(500);
      const d = (await qeduPost({ action: "detalle", codTit: String(it.codTitula), codCentro: String(it.codCentro), codUniv: String(it.codUniv) })) as QeduDetail | null;
      store[qeduKey(it.codUniv, it.codTitula, it.codCentro)] = d ?? {};
      if (i % 50 === 49) {
        writeCache(ctx, name, store);
        ctx.log(`QEDU подробности: ${i + 1} из ${todo.length}`);
      }
    }
    writeCache(ctx, name, store);
  } else if (todo.length) ctx.log(`QEDU: подробностей к загрузке ${todo.length} (в --dry-run не загружаем)`);
  return new Map(Object.entries(store));
}

// ── SIIU ────────────────────────────────────────────────────────────────────

async function siiuRows(ctx: Ctx, download: boolean): Promise<string[][] | null> {
  const file = cachePath(ctx, "siiu/preinscripcion.xlsx");
  if (!existsSync(file)) {
    if (!download) return null;
    writeCache(ctx, "siiu/preinscripcion.xlsx", await request(flag("siiu") ?? SIIU_XLSX, {}, true));
  }
  const sheets = readXlsx(readFileSync(file), (n) => /Preinscripci.n Rama/i.test(n));
  return [...sheets.values()][0] ?? null;
}

/** Запись программ вузов с известным кодом RUCT: пачки по 100 строк, до 4 попыток на пачку. */
async function saveDirect(ctx: Ctx, recs: ProgramRec[], ids: Map<string, string>, release: { version: string; released_at: string | null; url: string | null }) {
  await ensureSource(SOURCES.es_ruct);
  const releaseId = await recordRelease("es_ruct", { ...release, records: recs.length });
  const runId = await startRun("es_ruct", releaseId);
  const now = new Date().toISOString();
  const rows = [...new Map(recs.map((r) => [r.row.external_key, { ...r.row, institution_id: ids.get(r.instKey)!, verified_at: now, updated_at: now }])).values()];
  let saved = 0;
  try {
    for (const part of chunked(rows, 100)) {
      for (let attempt = 1; ; attempt++) {
        try {
          saved += await upsertPrograms(part);
          break;
        } catch (e) {
          if (attempt >= 4) throw e;
          ctx.log(`пачка не записалась (${String(e).slice(0, 90)}), повтор ${attempt}`);
          await pause(5000 * attempt);
        }
      }
      if (saved % 2000 === 0) ctx.log(`сохранено ${saved}`);
    }
    await updateReleaseCount(releaseId, rows.length);
    await finishRun(runId, "ok", { programs: rows.length, saved });
  } catch (e) {
    await finishRun(runId, "failed", { programs: rows.length, saved }, String(e).slice(0, 500));
    throw e;
  }
  return saved;
}

// ── Запуск ─────────────────────────────────────────────────────────────────

export async function run(ctx: Ctx) {
  if (!ctx.file) throw new Error("--file=<папка-кеш>: части es_ruct делят загруженные данные (ruct/, qedu/, siiu/)");
  const parts = new Set((flag("part") ?? "ruct,qedu,siiu").split(",").map((p) => p.trim()));
  const counters: Record<string, number> = {};

  if (parts.has("ruct")) Object.assign(counters, Object.fromEntries(Object.entries(await partRuct(ctx)).map(([k, v]) => [`ruct_${k}`, v])));
  if (!parts.has("qedu") && !parts.has("siiu")) return counters;

  if (!ctx.dryRun) {
    if (parts.has("qedu")) await ensureSource(SOURCES.es_qedu);
    if (parts.has("siiu")) await ensureSource(SOURCES.es_siiu_uct);
  }
  const haveLists = readCache<QeduItem[]>(ctx, "qedu/list_480.json");
  if (!parts.has("qedu") && !haveLists) throw new Error("нет кеша QEDU: сначала --part=qedu (степени берутся из QEDU, SIIU их только дополняет)");
  const items = await qeduItems(ctx);
  const details = await qeduDetails(ctx, items, parts.has("qedu") ? (flag("details") ?? "foreign") : "none");
  const rows = await siiuRows(ctx, parts.has("siiu"));
  const siiu = rows ? siiuIndex(rows) : new Map();
  if (rows) ctx.log(`SIIU: пар «степень:центр» за последний год: ${siiu.size}`);
  const unis = new Map<string, EsUniversity>((readCache<RuctUniversity[]>(ctx, "ruct/universities.json") ?? []).map((u) => [u.code, esUniversity(u)]));

  let recs = esPrograms(items, details, siiu, unis);
  if (ctx.limit) recs = recs.slice(0, ctx.limit);
  const n = (f: (r: (typeof recs)[number]) => boolean) => recs.filter(f).length;
  ctx.log(
    `программ: ${recs.length} (бакалавриат ${n((r) => r.row.degree_level === "bachelor")}, магистратура ${n((r) => r.row.degree_level === "master")}); ` +
      `с проходным баллом ${n((r) => r.row.extra.cutoff_score != null)}, с местами ${n((r) => r.row.extra.quota_total != null)}, ` +
      `с ценой ${n((r) => r.row.tuition_min != null)}, с иностранным языком ${n((r) => r.row.extra.foreign_language === true)}`,
  );
  await preMatch(ctx, recs, "ES", "ruct");
  const today = new Date().toISOString().slice(0, 10);
  const release = { version: `${today}${parts.has("siiu") ? "+siiu" : ""}`, released_at: today, url: QEDU_URL };
  // Вузы, уже найденные частью ruct (коды RUCT в institution_ids), пишем напрямую небольшими пачками с повтором:
  // при нагрузке на базу пачка из 500 строк с длинным extra упирается в statement timeout. Остальные — обычным savePrograms.
  const known = ctx.dryRun ? new Map<string, string>() : await idsOf("ruct");
  const direct = recs.filter((r) => known.has(r.instKey));
  const rest = recs.filter((r) => !known.has(r.instKey));
  const saved: Record<string, number> = rest.length || ctx.dryRun
    ? await savePrograms(ctx, ctx.dryRun ? recs : rest, { source: SOURCES.es_ruct, release, country: "ES", idNamespace: "ruct", hostOf: (r) => unis.get(r.instKey)?.host ?? null, createMissing: true })
    : {};
  if (direct.length) Object.assign(saved, { direct: await saveDirect(ctx, direct, known, release) });
  return { ...counters, ...saved };
}
