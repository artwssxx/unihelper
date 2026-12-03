// Узбекистан: вузы, направления бакалавриата с проходными баллами и контрактом, факты о вузах.
//   npm run -s ingest -- uzbekistan [--part=<id>] [--dry-run] [--limit=N] [--file=<папка-кеш страниц>]
// Части (по умолчанию — все по порядку):
//   uz_stat_edu — stat.edu.uz (Минвуз, HEMIS): официальный список вузов → сопоставление с каталогом (ROR), недостающие
//                 создаются; синонимы uz, ID (код HEMIS, ИНН); факты из паспорта вуза (студенты, преподаватели, тип,
//                 год основания, аккредитация NQAAE).
//   uzbmb_otm   — my.uzbmb.uz (Агентство по оценке знаний и навыков): направления вузов → catalog_programs (форма, язык,
//                 предметы теста, проходные баллы по контракту за прошлые годы, контракт у негосударственных), синонимы
//                 uz/ru, факты вуза (число направлений, самый низкий проходной балл, диапазон контракта, языки).
//   uzbmb_gov   — новость агентства на gov.uz о параметрах приёма 2026/27 → факт страны с цитатой.
//   uz_jdpu     — jdpu.uz: квоты и проходные баллы на сайте Джизакского педагогического университета → факты программ.
// Персональные данные не берём (ни результатов абитуриентов, ни ФИО, ни контактов). --file — папка, где страницы
// кешируются (читаются, если уже скачаны): повторный запуск не нагружает сайты. Без --file всё скачивается заново.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { excerptOf, factProblems, factRow, sameKeyBatches, type FactDraft } from "@/lib/ingest/factDraft";
import { buildIndex, matchInstitution } from "@/lib/ingest/match";
import { hostOf } from "@/lib/ingest/normalize";
import type { ProgramRec } from "@/lib/ingest/programs";
import {
  crosswalkUzbmb, hemisCity, parseHemisList, parseJdpuScores, parseUzbmbList, parseUzbmbPage, passportFacts, passportFounded, passportWebsite,
  STAT_BASE, STAT_SOURCE, UZBMB_BASE, UZBMB_SOURCE, cityOf, uzbmbForm, uzbmbInstitutionFacts, uzbmbLanguage, uzbmbNames, uzbmbProgram, uzCoreKey, uzKey,
  type HemisUni, type ManualCrosswalk, type UzbmbCard, type UzbmbUni, type UzbmbUniInfo,
} from "@/lib/ingest/uzbekistan";
import {
  addAliases, addInstitutionIds, aliasesOf, ensureSource, finishRun, idsOf, insertInstitution, institutionsByRor, institutionsOf, recordRelease,
  startRun, upsertFacts, type SourceRow,
} from "@/lib/server/ingest";
import { savePrograms } from "./programsCommon";
import type { Ctx } from "./run";

const UA = "Mozilla/5.0 (compatible; catalog-ingest)";
const DELAY_MS = 700;
const TODAY = new Date().toISOString().slice(0, 10);
const AUDIT = join(process.cwd(), "docs/data-sources/added/uzbekistan.json");
const CROSSWALK = join(process.cwd(), "data/catalog/uzbekistan/hemis_ror.json");
const UZBMB_HEMIS = join(process.cwd(), "data/catalog/uzbekistan/uzbmb_hemis.json");
const manualUzbmb = (): ManualCrosswalk => (existsSync(UZBMB_HEMIS) ? (JSON.parse(readFileSync(UZBMB_HEMIS, "utf8")) as ManualCrosswalk) : {});
const PARTS = ["uz_stat_edu", UZBMB_SOURCE, "uzbmb_gov", "uz_jdpu"] as const;
type Part = (typeof PARTS)[number];

// ── Загрузка с кешем и паузой между запросами ───────────────────────────────

let lastNet = 0;
let netCount = 0;

async function getText(ctx: Ctx, url: string, cache: string, headers: Record<string, string> = {}): Promise<string> {
  const path = ctx.file ? join(ctx.file, cache) : null;
  if (path && existsSync(path)) return readFileSync(path, "utf8");
  let last: unknown = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const wait = lastNet + DELAY_MS * attempt - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    try {
      const r = await fetch(url, { headers: { "user-agent": UA, accept: "*/*", ...headers }, signal: AbortSignal.timeout(60_000) });
      lastNet = Date.now();
      netCount++;
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const text = await r.text();
      if (path) {
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, text);
      }
      return text;
    } catch (e) {
      lastNet = Date.now();
      last = e;
      if (/HTTP 4\d\d/.test(String(e))) break;
    }
  }
  throw new Error(`${url}: ${String(last)}`);
}

/** Сессия русского интерфейса my.uzbmb.uz (язык хранится в cookie). */
async function ruCookie(): Promise<string> {
  const r = await fetch(`${UZBMB_BASE}/language/ru`, { headers: { "user-agent": UA }, redirect: "manual", signal: AbortSignal.timeout(60_000) });
  lastNet = Date.now();
  netCount++;
  return r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
}

// ── Источники (аудит — docs/data-sources/added/uzbekistan.json) ─────────────

function sourceRow(id: string): SourceRow {
  const all = JSON.parse(readFileSync(AUDIT, "utf8")) as Record<string, unknown>[];
  const row = all.find((r) => r.id === id);
  if (!row) throw new Error(`нет записи ${id} в ${AUDIT}`);
  // Статус допроверки ставит база (pending) и админка — не передаём.
  return Object.fromEntries(Object.entries(row).filter(([k]) => k !== "review_status" && k !== "review_note")) as SourceRow;
}

function factRows(ctx: Ctx, entityType: "institution" | "program" | "country", entityId: string, source: string, facts: FactDraft[], c: { invalid: number }) {
  const out: Record<string, unknown>[] = [];
  for (const f of facts) {
    const p = factProblems(f);
    if (p.length) {
      c.invalid++;
      if (c.invalid <= 5) ctx.log("факт отброшен:", entityId, f.field, p.join("; "));
      continue;
    }
    out.push(factRow(entityType, entityId, source, f));
  }
  return out;
}

async function saveFacts(rows: Record<string, unknown>[]): Promise<number> {
  let n = 0;
  for (const b of sameKeyBatches(rows)) n += await upsertFacts(b);
  return n;
}

// ── Данные агентства и Минвуза (общие для частей) ───────────────────────────

async function hemisList(ctx: Ctx): Promise<HemisUni[]> {
  const list = parseHemisList(JSON.parse(await getText(ctx, `${STAT_BASE}/api/public/universityNameAndTin`, "stat/universities.json", { accept: "application/json" })));
  if (list.length < 100) throw new Error(`stat.edu.uz: в списке вузов только ${list.length} записей`);
  return list;
}

async function uzbmbList(ctx: Ctx): Promise<UzbmbUni[]> {
  const list = parseUzbmbList(await getText(ctx, `${UZBMB_BASE}/university/1`, "uzbmb/list-uz.html"));
  if (list.length < 100) throw new Error(`my.uzbmb.uz: в списке вузов только ${list.length} записей`);
  return list;
}

let ruSession: string | null = null;
async function ruHeaders(ctx: Ctx, cache: string): Promise<Record<string, string>> {
  if (ctx.file && existsSync(join(ctx.file, cache))) return {};
  ruSession ??= await ruCookie();
  return { cookie: ruSession };
}

/** Страницы направлений вуза (все страницы списка). */
async function uzbmbPages(ctx: Ctx, id: string, lang: "uz" | "ru"): Promise<{ website: string | null; address: string | null; cards: UzbmbCard[]; ru: Map<string, string> }> {
  const cards: UzbmbCard[] = [];
  const ru = new Map<string, string>();
  let website: string | null = null;
  let address: string | null = null;
  for (let page = 1; page <= 40; page++) {
    const cache = `uzbmb/dir-${id}-p${page}-${lang}.html`;
    const html = await getText(ctx, `${UZBMB_BASE}/university-about-direction/${id}?page=${page}`, cache, lang === "ru" ? await ruHeaders(ctx, cache) : {});
    const p = parseUzbmbPage(html);
    if (page === 1) {
      website = p.website;
      address = p.address;
    }
    if (lang === "ru") for (const [k, v] of uzbmbNames(html)) ru.set(k, v);
    else cards.push(...p.cards);
    if (!p.hasNext || !p.cards.length) break;
  }
  return { website, address, cards, ru };
}

/** Первая страница вуза: сайт и адрес (для сопоставления). */
async function uzbmbHead(ctx: Ctx, id: string): Promise<{ website: string | null; address: string | null }> {
  const p = parseUzbmbPage(await getText(ctx, `${UZBMB_BASE}/university-about-direction/${id}?page=1`, `uzbmb/dir-${id}-p1-uz.html`));
  return { website: p.website, address: p.address };
}

const hasCyr = (s: string) => /[а-яё]/i.test(s);

// ── Часть 1: stat.edu.uz (HEMIS) ────────────────────────────────────────────

type Manual = Record<string, { ror: string | null; note?: string }>;

async function runStat(ctx: Ctx): Promise<Record<string, number>> {
  const all = await hemisList(ctx);
  const list = ctx.limit ? all.slice(0, ctx.limit) : all;
  const c = { hemis: all.length, processed: list.length, by_id: 0, by_manual: 0, by_host: 0, by_name: 0, created: 0, duplicates: 0, facts: 0, invalid: 0, aliases: 0, failed: 0 };

  // Паспорта (факты, сайт, год основания) и сайты из списка агентства (по сопоставлению названий).
  const passports = new Map<string, unknown>();
  for (const h of list) {
    try {
      passports.set(h.code, JSON.parse(await getText(ctx, `${STAT_BASE}/api/statistic/university-passport?universityCode=${encodeURIComponent(h.code)}`, `stat/passport-${h.code}.json`, { accept: "application/json" })));
    } catch (e) {
      c.failed++;
      ctx.log("паспорт не получен:", h.code, String(e).slice(0, 160));
    }
  }
  const uzbmb = await uzbmbList(ctx);
  const cw = crosswalkUzbmb(uzbmb, all, manualUzbmb());
  const uzbmbOf = new Map<string, UzbmbUni>();
  for (const u of uzbmb) {
    const x = cw.get(u.id);
    if (x && x.by !== "parent" && !uzbmbOf.has(x.code)) uzbmbOf.set(x.code, u);
  }
  const site = new Map<string, string | null>();
  const addr = new Map<string, string | null>();
  for (const h of list) {
    const u = uzbmbOf.get(h.code);
    const head = u ? await uzbmbHead(ctx, u.id) : null;
    site.set(h.code, passportWebsite(passports.get(h.code)) ?? head?.website ?? null);
    addr.set(h.code, head?.address ?? null);
  }

  // Сопоставление: код HEMIS → ручная таблица (ROR) → сайт → название (узбекское, с синонимами каталога).
  const known = await idsOf(STAT_SOURCE);
  const manual: Manual = existsSync(CROSSWALK) ? (JSON.parse(readFileSync(CROSSWALK, "utf8")) as Manual) : {};
  const rorIds = await institutionsByRor(Object.values(manual).map((m) => m.ror).filter((r): r is string => Boolean(r)));
  const insts = await institutionsOf("UZ");
  const aliases = await aliasesOf(insts.map((i) => i.id));
  const idx = buildIndex(insts, aliases);
  const nameIdx = new Map<string, Set<string>>();
  const put = (k: string, id: string) => k && nameIdx.set(k, new Set([...(nameIdx.get(k) ?? []), id]));
  for (const i of insts) { put(uzKey(i.name), i.id); put(uzCoreKey(i.name), i.id); }
  for (const a of aliases) { put(uzKey(a.alias), a.institution_id); put(uzCoreKey(a.alias), a.institution_id); }
  const nameOf = new Map(insts.map((i) => [i.id, i.name]));

  const matched: { h: HemisUni; id: string; by: string }[] = [];
  const unmatched: HemisUni[] = [];
  for (const h of list) {
    const city = hemisCity(h) ?? cityOf(addr.get(h.code), h.region);
    let id: string | null = known.get(h.code) ?? null;
    let by = "id";
    if (!id && manual[h.code]?.ror) { id = rorIds.get(manual[h.code].ror!) ?? null; by = "manual"; }
    if (!id && manual[h.code] && manual[h.code].ror === null) { unmatched.push(h); continue; }
    if (!id) {
      const host = hostOf(site.get(h.code));
      const m = host ? matchInstitution(idx, { host, name: h.name, city }) : null;
      if (m && m.by !== "name") { id = m.id; by = "host"; }
    }
    if (!id) {
      const ids = nameIdx.get(uzKey(h.name)) ?? nameIdx.get(uzCoreKey(h.name));
      if (ids?.size === 1) { id = [...ids][0]; by = "name"; }
    }
    if (id) matched.push({ h, id, by });
    else unmatched.push(h);
  }
  // Один вуз каталога — одна запись HEMIS: филиалы с общим сайтом головного вуза создаются отдельно.
  const groups = new Map<string, typeof matched>();
  for (const m of matched) groups.set(m.id, [...(groups.get(m.id) ?? []), m]);
  const final: typeof matched = [];
  for (const [id, g] of groups) {
    if (g.length === 1) { final.push(g[0]); continue; }
    const keys = new Set([uzKey(nameOf.get(id) ?? ""), ...aliases.filter((a) => a.institution_id === id).map((a) => uzKey(a.alias))]);
    const best = g.find((m) => m.by === "id" || m.by === "manual") ?? g.find((m) => keys.has(uzKey(m.h.name))) ?? g.find((m) => !/filial|fakultet|kampus/i.test(m.h.name)) ?? g[0];
    final.push(best);
    for (const m of g) if (m !== best) { c.duplicates++; unmatched.push(m.h); ctx.log(`  дубль: ${m.h.code} ${m.h.name} → отдельно (сайт/название как у «${nameOf.get(id)}»)`); }
  }
  for (const m of final) c[m.by === "id" ? "by_id" : m.by === "manual" ? "by_manual" : m.by === "host" ? "by_host" : "by_name"]++;
  ctx.log(`HEMIS: ${all.length} вузов; сопоставлено ${final.length} (${JSON.stringify({ id: c.by_id, manual: c.by_manual, host: c.by_host, name: c.by_name })}), без пары в каталоге: ${unmatched.length}`);
  if (ctx.dryRun) {
    for (const m of final.filter((x) => x.by !== "id")) ctx.log(`  ${m.h.code} ${m.h.name} → ${nameOf.get(m.id)} (${m.by})`);
    for (const h of unmatched) ctx.log(`  создать: ${h.code} ${h.name} [${h.ownership}; ${h.region}] ${hostOf(site.get(h.code)) ?? "без сайта"}`);
    const facts = list.flatMap((h) => passportFacts(passports.get(h.code), h.code, TODAY));
    ctx.log(`фактов из паспортов: ${facts.length}; пример:`, JSON.stringify(facts.slice(0, 3)));
    return { ...c, would_create: unmatched.length, facts: facts.length };
  }
  // В ROR ~130 вузов Узбекистана, в официальном списке Минвуза — 234 (много новых негосударственных и филиалов
  // иностранных вузов): создаётся ~47%. Больше половины — признак сломанного сопоставления.
  if (unmatched.length > 0.5 * list.length) throw new Error(`создать пришлось бы ${unmatched.length} из ${list.length} вузов — проверь сопоставление`);

  const source = sourceRow(STAT_SOURCE);
  await ensureSource(source);
  const releaseId = await recordRelease(STAT_SOURCE, { version: `hemis-${TODAY}`, released_at: null, url: `${STAT_BASE}/api/public/universityNameAndTin`, records: list.length });
  const runId = await startRun(STAT_SOURCE, releaseId);
  try {
    const verifiedAt = new Date().toISOString();
    const idOf = new Map(final.map((m) => [m.h.code, m.id]));
    for (const h of unmatched) {
      const website = site.get(h.code) ?? null;
      const host = hostOf(website);
      try {
        const id = await insertInstitution({
          name: h.name, country_code: "UZ", city: hemisCity(h) ?? cityOf(addr.get(h.code), h.region), website: host ? website : null, domains: host ? [host] : [],
          types: ["education"], established: passportFounded(passports.get(h.code)), source_id: STAT_SOURCE, verified_at: verifiedAt,
        });
        idOf.set(h.code, id);
        c.created++;
      } catch (e) {
        c.failed++;
        ctx.log("вуз не создан:", h.code, String(e).slice(0, 160));
      }
    }
    const ids = list.flatMap((h) => {
      const id = idOf.get(h.code);
      if (!id) return [];
      return [{ institution_id: id, namespace: STAT_SOURCE, value: h.code }, ...(h.tin ? [{ institution_id: id, namespace: "uz_tin", value: h.tin }] : [])];
    });
    // Один ИНН у двух записей HEMIS не бывает; если вдруг — оставляем первую (уникальность namespace+value).
    await addInstitutionIds([...new Map(ids.map((x) => [`${x.namespace}:${x.value}`, x])).values()]);
    const al = list.filter((h) => idOf.has(h.code)).map((h) => ({ institution_id: idOf.get(h.code)!, alias: h.name, kind: "label" as const, lang: "uz" }));
    await addAliases(al);
    c.aliases = al.length;
    const rows = list.filter((h) => idOf.has(h.code)).flatMap((h) => factRows(ctx, "institution", idOf.get(h.code)!, STAT_SOURCE, passportFacts(passports.get(h.code), h.code, TODAY), c));
    c.facts = await saveFacts(rows);
    await finishRun(runId, c.failed ? "partial" : "ok", c);
  } catch (e) {
    await finishRun(runId, "failed", c, String(e).slice(0, 500));
    throw e;
  }
  return c;
}

// ── Часть 2: my.uzbmb.uz — направления ──────────────────────────────────────

async function runUzbmb(ctx: Ctx): Promise<Record<string, number>> {
  const all = await uzbmbList(ctx);
  const unis = ctx.limit ? all.slice(0, ctx.limit) : all;
  const ruList = new Map(parseUzbmbList(await getText(ctx, `${UZBMB_BASE}/university/1`, "uzbmb/list-ru.html", await ruHeaders(ctx, "uzbmb/list-ru.html"))).map((u) => [u.id, u.name]));
  const hemis = await hemisList(ctx);
  const hemisBy = new Map(hemis.map((h) => [h.code, h]));
  const cw = crosswalkUzbmb(all, hemis, manualUzbmb());

  const recs: ProgramRec[] = [];
  const cardsOf = new Map<string, UzbmbCard[]>();
  const info = new Map<string, UzbmbUniInfo>();
  const c: Record<string, number> = { universities: unis.length, cards: 0, ru_names: 0, crosswalk: 0, crosswalk_parent: 0 };
  for (const u of unis) {
    const uz = await uzbmbPages(ctx, u.id, "uz");
    const ru = await uzbmbPages(ctx, u.id, "ru").catch((e) => {
      ctx.log("русские названия не получены:", u.id, String(e).slice(0, 120));
      return { ru: new Map<string, string>() };
    });
    const h = cw.get(u.id);
    const hu = h ? hemisBy.get(h.code) : undefined;
    const i: UzbmbUniInfo = { ...u, website: uz.website, address: uz.address, city: cityOf(uz.address, u.region) ?? (hu && h?.by !== "parent" ? hemisCity(hu) : null) };
    info.set(u.id, i);
    cardsOf.set(u.id, uz.cards);
    c.cards += uz.cards.length;
    for (const card of uz.cards) {
      const nameRu = ru.ru.get(card.key) ?? null;
      if (nameRu && hasCyr(nameRu)) c.ru_names++;
      const r = uzbmbProgram(card, i, nameRu && hasCyr(nameRu) ? nameRu : null, TODAY);
      if (r) recs.push(r);
    }
  }
  const forms = recs.reduce<Record<string, number>>((m, r) => ({ ...m, [`${r.row.degree_level}:${r.row.study_mode}`]: (m[`${r.row.degree_level}:${r.row.study_mode}`] ?? 0) + 1 }), {});
  const langs = recs.reduce<Record<string, number>>((m, r) => ({ ...m, [r.row.languages[0] ?? "?"]: (m[r.row.languages[0] ?? "?"] ?? 0) + 1 }), {});
  const withScore = recs.filter((r) => r.row.extra.passing_score_contract != null).length;
  const withFee = recs.filter((r) => r.row.tuition_min != null).length;
  const sessions = recs.reduce<Record<string, number>>((m, r) => ({ ...m, [String(r.row.extra.session ?? "—")]: (m[String(r.row.extra.session ?? "—")] ?? 0) + 1 }), {});
  ctx.log(`направлений: ${recs.length} (формы ${JSON.stringify(forms)}; языки ${JSON.stringify(langs)}); с проходным баллом: ${withScore}, с суммой контракта: ${withFee}; год последнего балла: ${JSON.stringify(sessions)}`);
  const unknownLang = new Set(unis.flatMap((u) => (cardsOf.get(u.id) ?? []).filter((x) => !uzbmbLanguage(x.lang)).map((x) => x.lang)));
  const unknownForm = new Set(unis.flatMap((u) => (cardsOf.get(u.id) ?? []).filter((x) => uzbmbForm(x.form).mode === x.form.trim()).map((x) => x.form)));
  if (unknownLang.size || unknownForm.size) ctx.log(`нераспознанные языки: ${[...unknownLang].join(", ") || "—"}; формы: ${[...unknownForm].join(", ") || "—"}`);

  // Вуз агентства → вуз каталога через код HEMIS (часть uz_stat_edu уже связала коды с каталогом).
  const hemisIds = await idsOf(STAT_SOURCE);
  const pre: { institution_id: string; namespace: string; value: string }[] = [];
  const targetOf = new Map<string, string>();
  for (const u of unis) {
    // Вуз без направлений (страница агентства перенаправляет на главную) не связываем: старое название не нужно в синонимах.
    if (!cardsOf.get(u.id)?.length) continue;
    const x = cw.get(u.id);
    const id = x ? hemisIds.get(x.code) : undefined;
    if (!x || !id) {
      if (ctx.dryRun) ctx.log(`  без пары в HEMIS: ${u.id} ${u.name} [${u.ownership}; ${u.region}] — сопоставление по сайту/названию${x ? " (код HEMIS ещё не в каталоге)" : ""}`);
      continue;
    }
    c[x.by === "parent" ? "crosswalk_parent" : "crosswalk"]++;
    if (x.by !== "name" && x.by !== "core") ctx.log(`  ${u.id} ${u.name} → ${hemisBy.get(x.code)?.name} (${x.by})`);
    targetOf.set(u.id, id);
    pre.push({ institution_id: id, namespace: UZBMB_SOURCE, value: u.id });
  }
  if (!ctx.dryRun) await addInstitutionIds(pre);

  const source = sourceRow(UZBMB_SOURCE);
  const saved = await savePrograms(ctx, recs, {
    source, release: { version: `my.uzbmb.uz-${TODAY}`, released_at: null, url: `${UZBMB_BASE}/university/1` }, country: "UZ", idNamespace: UZBMB_SOURCE, createMissing: true,
  });
  if (ctx.dryRun) return { ...c, ...saved };

  // Синонимы (uz, ru) и факты — по вузу каталога; факультет в другом городе пишет только программы головного вуза.
  const ids = await idsOf(UZBMB_SOURCE);
  const al: { institution_id: string; alias: string; kind: "label"; lang: string }[] = [];
  const byInst = new Map<string, { main: string | null; cards: UzbmbCard[] }>();
  for (const u of unis) {
    const id = ids.get(u.id);
    if (!id) continue;
    const parent = cw.get(u.id)?.by === "parent";
    if (!parent) {
      al.push({ institution_id: id, alias: u.name, kind: "label", lang: "uz" });
      const ru = ruList.get(u.id);
      if (ru && hasCyr(ru)) al.push({ institution_id: id, alias: ru, kind: "label", lang: "ru" });
    }
    const g = byInst.get(id) ?? { main: null, cards: [] };
    if (!parent && !g.main) g.main = u.id;
    g.cards.push(...(cardsOf.get(u.id) ?? []));
    byInst.set(id, g);
  }
  await addAliases(al);
  const fc = { invalid: 0 };
  const rows = [...byInst].flatMap(([id, g]) => factRows(ctx, "institution", id, UZBMB_SOURCE, uzbmbInstitutionFacts(g.cards, { id: g.main ?? unis.find((u) => ids.get(u.id) === id)!.id }, TODAY), fc));
  const facts = await saveFacts(rows);
  return { ...c, ...saved, aliases: al.length, facts, invalid_facts: fc.invalid, prelinked: pre.length };
}

// ── Часть 3: новость агентства (gov.uz) ─────────────────────────────────────

const NEWS_URL = "https://gov.uz/ru/uzbmb/news/view/195197";
const NEWS_QUOTE = "дополнительные 10-процентные квоты государственного гранта для детей из семей, включенных в «Социальный реестр»";

async function runGov(ctx: Ctx): Promise<Record<string, number>> {
  const html = await getText(ctx, NEWS_URL, "gov/news-195197-ru.html");
  const text = html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");
  const title = /Утверждены общие параметры приема в государственные высшие образовательные организации на 2026\/2027 учебный год/.test(text);
  const quote = text.includes(NEWS_QUOTE);
  const c = { checked: 1, facts: 0, invalid: 0 };
  if (!title || !quote) {
    ctx.log("в новости не найдена ожидаемая цитата — факт не пишем");
    return c;
  }
  const fact: FactDraft = {
    field: "admission_by_income",
    value: "Приём 2026/27 в государственные вузы: дополнительная квота государственного гранта 10% для детей из семей, включённых в «Социальный реестр».",
    as_of: "2026-07-17",
    source_url: NEWS_URL,
    excerpt: excerptOf(`${NEWS_QUOTE};`),
    note: "Решение Государственной комиссии по приёму в образовательные организации (новость агентства от 17.07.2026); размер квоты по вузам и направлениям в новости не указан.",
  };
  const rows = factRows(ctx, "country", "UZ", "uzbmb_gov", [fact], c);
  if (ctx.dryRun) {
    ctx.log("факт:", JSON.stringify(rows[0]));
    return { ...c, facts: rows.length };
  }
  await ensureSource(sourceRow("uzbmb_gov"));
  c.facts = await saveFacts(rows);
  return c;
}

// ── Часть 4: jdpu.uz — квоты и проходные баллы одного вуза ──────────────────

const JDPU_URL = "https://jdpu.uz/abiturientlarga/otish-ballari/";

async function runJdpu(ctx: Ctx): Promise<Record<string, number>> {
  const html = await getText(ctx, JDPU_URL, "jdpu/otish-ballari-uz.html");
  const rows = parseJdpuScores(html);
  const c = { rows: rows.length, matched: 0, facts: 0, invalid: 0 };
  ctx.log(`строк в таблице: ${rows.length}`);
  // Вуз — по сайту в каталоге; программы — направления агентства этого вуза (название, форма, язык).
  const insts = await institutionsOf("UZ");
  const m = matchInstitution(buildIndex(insts), { host: "jdpu.uz", name: "Jizzax davlat pedagogika universiteti", city: "Jizzakh" });
  if (!m) {
    ctx.log("Джизакский педагогический университет не найден в каталоге по домену jdpu.uz — сначала часть uz_stat_edu / uzbmb_otm");
    return c;
  }
  const { supabaseAdmin } = await import("@/lib/server/supabase");
  const db = supabaseAdmin();
  if (!db) throw new Error("нет ключей Supabase");
  const progs = ((await db.from("catalog_programs").select("id, name, study_mode, languages, extra").eq("institution_id", m.id).eq("source_id", UZBMB_SOURCE)).data ?? []) as { id: string; name: string; study_mode: string | null; languages: string[]; extra: Record<string, unknown> }[];
  const LANG: Record<string, string> = { ozbek: "uz", rus: "ru", qoraqalpoq: "kaa", qozoq: "kk", tojik: "tg", qirgiz: "ky", turkman: "tk" };
  const FORM: Record<string, string> = { kunduzgi: "очная", sirtqi: "заочная", kechki: "вечерняя" };
  const facts: Record<string, unknown>[] = [];
  // Год таблицы на странице не указан: определяем по совпадению проходных баллов с таблицей агентства (тот же вуз,
  // направление, форма, язык). Пишем только квоту — проходные баллы уже есть в программах агентства.
  const hits: { r: (typeof rows)[number]; id: string; year: number | null }[] = [];
  for (const r of rows) {
    const lang = LANG[uzKey(r.lang.replace(/ö/g, "o").replace(/ğ/g, "g"))] ?? null;
    const mode = FORM[uzKey(r.form).split(" ")[0]] ?? null;
    const key = uzKey(r.name.replace(/ç/g, "ch").replace(/ş/g, "sh").replace(/ö/g, "o").replace(/ğ/g, "g"));
    const hit = progs.filter((p) => uzKey(String(p.extra.name_uz ?? p.name)) === key && p.study_mode === mode && (!lang || p.languages.includes(lang)));
    if (hit.length !== 1) continue;
    const scores = (Array.isArray(hit[0].extra.passing_scores) ? hit[0].extra.passing_scores : []) as { year: number; contract: number | null }[];
    hits.push({ r, id: hit[0].id, year: r.score != null ? scores.find((s) => s.contract === r.score)?.year ?? null : null });
  }
  c.matched = hits.length;
  const years = hits.map((h) => h.year).filter((y): y is number => y != null);
  const top = [...new Set(years)].map((y) => ({ y, n: years.filter((x) => x === y).length })).sort((a, b) => b.n - a.n)[0];
  const year = top && top.n >= 0.8 * hits.length ? top.y : null;
  ctx.log(`совпало с программами агентства: ${hits.length}; год по проходным баллам: ${year ?? "не определён"} (${top?.n ?? 0} из ${hits.length})`);
  for (const { r, id } of hits) {
    if (r.quota == null) continue;
    const excerpt = excerptOf(`${r.code} ${r.name} — ${r.form}, ${r.lang}: ajratilgan kvota ${r.quota}, o‘tish bali ${r.score ?? "—"}`);
    facts.push(...factRows(ctx, "program", id, "uz_jdpu", [{
      field: "admission_quota", value: r.quota, source_url: JDPU_URL, excerpt, as_of: year ? String(year) : null,
      note: `«Ajratilgan kvota» — выделенная квота (мест) на направление по таблице на сайте вуза (грант и контракт на странице не разделены).${year ? ` Год приёма на странице не указан; ${year} — по совпадению проходных баллов в таблице с данными агентства за ${year} год.` : " Год приёма на странице не указан."}`,
    }], c));
  }
  if (ctx.dryRun) {
    ctx.log("пример:", JSON.stringify(facts.slice(0, 2)));
    return { ...c, facts: facts.length };
  }
  await ensureSource(sourceRow("uz_jdpu"));
  c.facts = await saveFacts(facts);
  return c;
}

// ── Запуск ──────────────────────────────────────────────────────────────────

export async function run(ctx: Ctx): Promise<Record<string, number>> {
  const arg = process.argv.find((a) => a.startsWith("--part="))?.slice("--part=".length) ?? null;
  if (arg && !(PARTS as readonly string[]).includes(arg)) throw new Error(`часть: ${PARTS.join(" | ")}`);
  const parts: Part[] = arg ? [arg as Part] : [...PARTS];
  const out: Record<string, number> = {};
  for (const p of parts) {
    ctx.log(`— часть ${p}`);
    const c = p === "uz_stat_edu" ? await runStat(ctx) : p === UZBMB_SOURCE ? await runUzbmb(ctx) : p === "uzbmb_gov" ? await runGov(ctx) : await runJdpu(ctx);
    for (const [k, v] of Object.entries(c)) out[parts.length > 1 ? `${p}.${k}` : k] = v;
  }
  out.requests = netCount;
  return out;
}
