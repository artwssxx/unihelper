// RAD-on / POL-on (Польша): действующие направления бакалавриата, магистратуры и единой магистратуры — язык, форма,
// длительность в семестрах, плата для иностранцев (публичный реестр платы POL-on, PLN).
//   API: https://radon.nauka.gov.pl/opendata/polon/{courses,institutions,courseFees} (без ключа, обновление раз в сутки)
//   npm run ingest -- pl_radon [--file=<папка-кеш>] [--dry-run] [--limit=N]
// --file: если в папке есть courses.json / institutions.json / courseFees.json — берём их, иначе скачиваем и сохраняем туда.
// Условия: Regulamin serwisu RAD-on (v2, 30.09.2020) — услуга №2 «машинный доступ к ресурсам» даёт «свободный и открытый доступ»
// через REST API, использование бесплатно; отдельной лицензии на данные нет. Указываем источник: RAD-on, OPI PIB / MNiSW.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { plNameVariants, radonInstitution, radonNextToken, radonProgram, type RadonInstitution } from "@/lib/ingest/plRadon";
import type { ProgramRec } from "@/lib/ingest/programs";
import { preMatch } from "./previewMatch";
import { savePrograms } from "./programsCommon";
import type { Ctx } from "./run";

const API = "https://radon.nauka.gov.pl/opendata/polon";
const UA = "Mozilla/5.0 (compatible; catalog-ingest)";
type Rec = Record<string, unknown>;

async function page(endpoint: string, query: string, token: string | null): Promise<{ results: Rec[]; maxCount: number | null }> {
  const url = `${API}/${endpoint}?resultNumbers=100${query ? `&${query}` : ""}${token ? `&token=${encodeURIComponent(token)}` : ""}`;
  for (let attempt = 1; ; attempt++) {
    const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" } }).catch((e) => e as Error);
    if (!(r instanceof Error) && r.ok) {
      const j = (await r.json()) as { results?: Rec[]; pagination?: { maxCount?: number } };
      return { results: j.results ?? [], maxCount: j.pagination?.maxCount ?? null };
    }
    if (attempt >= 4) throw new Error(`RAD-on ${endpoint}: ${r instanceof Error ? r.message : r.status}`);
    await new Promise((res) => setTimeout(res, 2000 * attempt));
  }
}

/** Все записи сервиса: токен-пагинация с перекрытием на 1 мс, повторы — по ключу. */
async function fetchAll(ctx: Ctx, endpoint: string, query: string, keyOf: (r: Rec) => string): Promise<Rec[]> {
  const all = new Map<string, Rec>();
  let token: string | null = null;
  let max: number | null = null;
  for (let i = 0; i < 5000; i++) {
    const p = await page(endpoint, query, token);
    max ??= p.maxCount;
    for (const r of p.results) all.set(keyOf(r), r);
    const next = radonNextToken(p.results, token);
    if (!next || p.results.length < 100) break;
    token = next;
    if (i % 20 === 19) ctx.log(`${endpoint}: ${all.size} из ${max ?? "?"}`);
    await new Promise((res) => setTimeout(res, 150));
  }
  ctx.log(`${endpoint}: ${all.size} записей (сервис сообщает ${max ?? "?"})`);
  return [...all.values()];
}

async function load(ctx: Ctx, name: string, endpoint: string, query: string, keyOf: (r: Rec) => string): Promise<Rec[]> {
  const path = ctx.file ? join(ctx.file, `${name}.json`) : null;
  if (path && existsSync(path)) return JSON.parse(readFileSync(path, "utf8")) as Rec[];
  const rows = await fetchAll(ctx, endpoint, query, keyOf);
  if (path) {
    mkdirSync(ctx.file!, { recursive: true });
    writeFileSync(path, JSON.stringify(rows));
  }
  return rows;
}

export async function run(ctx: Ctx) {
  const institutions = await load(ctx, "institutions", "institutions", "", (r) => String(r.institutionUuid));
  const courses = await load(ctx, "courses", "courses", "currentStatusCode=3", (r) => String(r.courseUuid));
  const fees = await load(ctx, "courseFees", "courseFees", "", (r) => String(r.id ?? r.courseUuid));

  const insts = new Map<string, RadonInstitution>();
  for (const r of institutions) {
    const i = radonInstitution(r);
    if (i) insts.set(i.uuid, i);
  }
  const feeOf = new Map(fees.map((f) => [String(f.courseUuid), f]));
  const recs: ProgramRec[] = [];
  let skipped = 0;
  for (const c of courses) {
    const rec = radonProgram(c, insts.get(String(c.mainInstitutionUuid)), feeOf.get(String(c.courseUuid)));
    if (rec) recs.push(rec);
    else skipped++;
    if (ctx.limit && recs.length >= ctx.limit) break;
  }
  const withFee = recs.filter((r) => r.row.tuition_min != null).length;
  const english = recs.filter((r) => r.row.languages.includes("en")).length;
  ctx.log(`направлений: ${recs.length} (пропущено ${skipped} — без действующих запусков или вуз не действует); с платой для иностранцев: ${withFee}; с обучением на английском: ${english}`);
  // Переименованные вузы: в каталоге (ROR) часто прежнее польское название или имя без патрона — ищем и по ним.
  await preMatch(ctx, recs, "PL", "polon", (key) => {
    const i = insts.get(key);
    return i ? [...plNameVariants(i.name), ...i.oldNames.flatMap((n) => [n, ...plNameVariants(n)])] : [];
  });

  const today = new Date().toISOString().slice(0, 10);
  return savePrograms(ctx, recs, {
    source: {
      id: "pl_radon",
      name: "RAD-on / POL-on open data (course and institution registers)",
      publisher: "Ministry of Science and Higher Education, Poland (RAD-on run by OPI PIB)",
      url: "https://radon.nauka.gov.pl/",
      geography: "PL",
      license: "RAD-on Terms (Regulamin v2, 2020-09-30): free and open REST API access to public data; no separate data licence",
      attribution: "Źródło: RAD-on / POL-on, Ministerstwo Nauki i Szkolnictwa Wyższego (operator OPI PIB)",
      status: "active",
    },
    release: { version: today, released_at: today, url: `${API}/courses` },
    country: "PL",
    idNamespace: "polon",
    createMissing: true,
  });
}
