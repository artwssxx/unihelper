// Признание вузов государством — официальные реестры: факты recognized_by, license_status, institution_type (catalog_facts).
//   npm run ingest -- recognition [--only=ae,my,cz,in] [--file=<папка-кеш>] [--limit=N] [--dry-run]
// Источники (id в data_sources — из docs/data-sources/sources_catalog.json):
//   ae_caa           — CAA (ОАЭ), список «HE Institutions»: https://www.caa.ae/Pages/Institutes/All.aspx (статус A/P/T/X; X не пишем)
//   my_mqa_mqr       — Malaysian Qualifications Register: списки вузов с аккредитованными программами (гос. и частные университеты,
//                      университетские колледжи, частные колледжи) — https://www2.mqa.gov.my/mqr/
//   cz_msmt_register — Реестр вузов MŠMT: https://regvssp.msmt.cz/registrvssp/ (ASP.NET: форма + сессия, карточка — для сайта и города)
//   in_aishe         — справочник университетов AISHE (Министерство образования Индии): открытый JSON справочника
//                      https://pdf.aishe.nic.in/aishemasterservice/api/university?stateCode=ALL&year=0.
//                      Сертификат сайта выдан новым корнем Let's Encrypt «ISRG Root YR»: если его нет в доверенных, добавьте
//                      официальную кросс-подпись https://letsencrypt.org/certs/gen-y/root-yr-by-x1.pem в NODE_EXTRA_CA_CERTS
//                      (проверка TLS не отключается) или положите ответ API в <папка>/in_universities.json.
// Пишем только факт «вуз есть в реестре», статус и тип со ссылкой — без описаний и контактов. Неактивные записи не пишем.
// Узбекистан и Казахстан — отдельные адаптеры (uzbekistan, central_asia).
// Сопоставление: ID реестра → сайт → название и синонимы (в стране). Новые вузы — только университеты с названием и городом;
// если создалось бы больше 40% активных записей реестра — создание для реестра пропускается (пишем только сопоставленные).

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { factProblems, factRow } from "@/lib/ingest/factDraft";
import { buildIndex, matchInstitution } from "@/lib/ingest/match";
import { normName } from "@/lib/ingest/normalize";
import {
  AISHE_API, CAA_LIST_URL, MQR_PAGES, aisheRecord, mqrNextStart, mqrRecords, msmtRecord, parseCaa, parseMqr, parseMsmtDetail,
  parseMsmtList, recognitionFacts, type AisheUni, type MqrCategory, type RegistryId, type RegistryRec,
} from "@/lib/ingest/recognition";
import {
  addAliases, addInstitutionIds, aliasesOf, ensureSource, finishRun, idsOf, insertInstitution, institutionsOf, recordRelease, startRun,
  updateReleaseCount, upsertFacts, type SourceRow,
} from "@/lib/server/ingest";
import type { Ctx } from "./run";

const UA = "Mozilla/5.0 (compatible; catalog-ingest)";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const REG: Record<RegistryId, { short: string; country: string; ns: string; source: SourceRow; create: boolean; aliasLang: string | null }> = {
  ae_caa: {
    short: "ae", country: "AE", ns: "ae_caa", create: true, aliasLang: "ar",
    source: { id: "ae_caa", name: "Commission for Academic Accreditation (CAA)", publisher: "Ministry of Higher Education and Scientific Research, UAE", url: "https://www.caa.ae/", geography: "AE", license: "Terms & Conditions and Copyright pages exist (not read)", status: "candidate" },
  },
  my_mqa_mqr: {
    // MQR не даёт города (только штат), а английские/малайские варианты названий («University of Geomatika Malaysia» /
    // «Universiti Geomatika Malaysia») уже есть в каталоге — вузы не создаём, только факты для сопоставленных.
    short: "my", country: "MY", ns: "my_mqa", create: false, aliasLang: null,
    source: { id: "my_mqa_mqr", name: "Malaysian Qualifications Register (MQR)", publisher: "Malaysian Qualifications Agency (MQA)", url: "https://www2.mqa.gov.my/mqr/", geography: "MY", license: "No licence statement found", status: "candidate" },
  },
  cz_msmt_register: {
    short: "cz", country: "CZ", ns: "cz_msmt", create: true, aliasLang: "cs",
    source: { id: "cz_msmt_register", name: "Register of higher education institutions and study programmes", publisher: "Ministry of Education, Youth and Sports (MSMT), Czech Republic", url: "https://regvssp.msmt.cz/registrvssp/", geography: "CZ", license: "No licence statement found (footer (c) MSMT)", status: "candidate" },
  },
  in_aishe: {
    short: "in", country: "IN", ns: "in_aishe", create: true, aliasLang: null,
    source: { id: "in_aishe", name: "AISHE (All India Survey on Higher Education)", publisher: "Ministry of Education, Government of India (Department of Higher Education)", url: "https://aishe.gov.in/", geography: "IN", license: "No licence statement found", status: "candidate" },
  },
};

/** Текст по URL с повторами (через прокси бывают обрывы); кеш — в папке --file. */
async function cached(ctx: Ctx, name: string, url: string, init: RequestInit = {}, encoding: "utf8" | "latin1" = "utf8"): Promise<string> {
  const path = ctx.file ? join(ctx.file, name) : null;
  if (path && existsSync(path)) return readFileSync(path, encoding);
  let last: unknown;
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(url, { ...init, headers: { "user-agent": UA, ...(init.headers ?? {}) } });
      if (!r.ok) throw new Error(`HTTP ${r.status} ${url}`);
      const buf = Buffer.from(await r.arrayBuffer());
      if (path) { mkdirSync(ctx.file!, { recursive: true }); writeFileSync(path, buf); }
      return buf.toString(encoding);
    } catch (e) {
      last = e;
      await sleep(1500 * (i + 1));
    }
  }
  throw last instanceof Error ? last : new Error(String(last));
}

async function loadCaa(ctx: Ctx): Promise<RegistryRec[]> {
  return parseCaa(await cached(ctx, "ae_caa_institutions.html", CAA_LIST_URL));
}

async function loadMqr(ctx: Ctx): Promise<RegistryRec[]> {
  const out: RegistryRec[] = [];
  for (const cat of Object.keys(MQR_PAGES) as MqrCategory[]) {
    const rows = [];
    let start: number | null = 1;
    while (start != null) {
      const html: string = await cached(ctx, `my_${cat}_${start}.html`, start === 1 ? MQR_PAGES[cat] : `${MQR_PAGES[cat]}?StartRow=${start}`, {}, "latin1");
      rows.push(...parseMqr(html, cat));
      const next = mqrNextStart(html);
      start = next != null && next > start ? next : null;
    }
    out.push(...mqrRecords(rows, cat));
  }
  return out;
}

/** Реестр MŠMT: ASP.NET-форма с сессией (cookie). Список → карточка каждого вуза (сайт, английское название, город). */
async function loadMsmt(ctx: Ctx): Promise<RegistryRec[]> {
  const jar = new Map<string, string>();
  const cookie = () => [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
  const remember = (r: Response) => {
    for (const c of r.headers.getSetCookie?.() ?? []) {
      const [kv] = c.split(";");
      const i = kv.indexOf("=");
      if (i > 0) jar.set(kv.slice(0, i).trim(), kv.slice(i + 1).trim());
    }
  };
  const base = "https://regvssp.msmt.cz";
  const get = async (path: string) => {
    const r = await fetch(base + path, { headers: { "user-agent": UA, cookie: cookie() } });
    remember(r);
    if (!r.ok) throw new Error(`MŠMT HTTP ${r.status} ${path}`);
    return r.text();
  };
  const hidden = (html: string, id: string) => new RegExp(`id="${id}" value="([^"]*)"`).exec(html)?.[1] ?? "";
  /** Нажатие кнопки формы: POST → 302 → GET новой страницы. */
  const press = async (path: string, html: string, button: string) => {
    const body = new URLSearchParams({ __VIEWSTATE: hidden(html, "__VIEWSTATE"), __VIEWSTATEGENERATOR: hidden(html, "__VIEWSTATEGENERATOR"), __EVENTVALIDATION: hidden(html, "__EVENTVALIDATION"), [button]: "x" });
    const r = await fetch(base + path, { method: "POST", redirect: "manual", headers: { "user-agent": UA, cookie: cookie(), "content-type": "application/x-www-form-urlencoded" }, body: body.toString() });
    remember(r);
    const loc = r.headers.get("location");
    if (!loc) throw new Error(`MŠMT: форма ${button} не перешла на страницу (HTTP ${r.status})`);
    return get(loc);
  };
  const listPath = ctx.file ? join(ctx.file, "cz_list.html") : null;
  let list: string;
  if (listPath && existsSync(listPath)) list = readFileSync(listPath, "utf8");
  else {
    const home = await get("/registrvssp/");
    const menu = await press("/registrvssp/", home, "ctl00$ContentPlaceHolder1$cvssp_btn");
    list = await press("/registrvssp/cvssp.aspx", menu, "ctl00$ContentPlaceHolder1$cvs_btn");
    if (listPath) { mkdirSync(ctx.file!, { recursive: true }); writeFileSync(listPath, list); }
  }
  const rows = parseMsmtList(list);
  const out: RegistryRec[] = [];
  for (const r of rows) {
    const detPath = ctx.file ? join(ctx.file, `cz_${r.rid}.html`) : null;
    let det: string | null = detPath && existsSync(detPath) ? readFileSync(detPath, "utf8") : null;
    if (!det) {
      try {
        det = await press("/registrvssp/cvslist.aspx", list, `ctl00$ContentPlaceHolder1$VS_${r.rid}`);
        if (!det.includes(r.rid)) throw new Error("карточка другого вуза");
        if (detPath) writeFileSync(detPath, det);
      } catch (e) {
        ctx.log("MŠMT: карточка не получена", r.rid, String(e).slice(0, 120));
        det = null;
      }
      await sleep(300);
    }
    out.push(msmtRecord(r, det ? parseMsmtDetail(det) : undefined));
  }
  return out;
}

async function loadAishe(ctx: Ctx): Promise<RegistryRec[]> {
  let text: string;
  try {
    text = await cached(ctx, "in_universities.json", AISHE_API, { headers: { accept: "application/json" } });
  } catch (e) {
    throw new Error(`AISHE недоступен (${String(e).slice(0, 120)}). Если это ошибка сертификата — добавьте кросс-подпись ISRG Root YR в NODE_EXTRA_CA_CERTS (см. шапку файла).`);
  }
  return (JSON.parse(text) as AisheUni[]).filter((u) => u.id && u.name).map(aisheRecord);
}

const LOADERS: Record<RegistryId, (ctx: Ctx) => Promise<RegistryRec[]>> = { ae_caa: loadCaa, my_mqa_mqr: loadMqr, cz_msmt_register: loadMsmt, in_aishe: loadAishe };

async function runRegistry(ctx: Ctx, reg: RegistryId): Promise<Record<string, number>> {
  const cfg = REG[reg];
  const all = await LOADERS[reg](ctx);
  // Сопоставляем всегда все активные записи (доля «создать» — по всему реестру); --limit ограничивает только запись в базу.
  const recs = all.filter((r) => r.active);
  const selected = new Set(ctx.limit ? recs.slice(0, ctx.limit) : recs);
  const c: Record<string, number> = { records: all.length, active: recs.length, selected: selected.size, by_id: 0, by_host: 0, by_domain: 0, by_name: 0, duplicates: 0, unmatched: 0, to_create: 0, created: 0, facts: 0, invalid: 0, ids: 0, aliases: 0 };
  const insts = await institutionsOf(cfg.country);
  const idx = buildIndex(insts, await aliasesOf(insts.map((i) => i.id)));
  const known = await idsOf(cfg.ns);
  const matched = new Map<RegistryRec, string>();
  /** Насколько уверенно сопоставление: ID реестра / сайт / полное название / вариант названия (+0,5 — название совпало с каталогом). */
  const strength = new Map<RegistryRec, number>();
  // Название, общее для нескольких записей реестра («Amity University» в разных штатах, «All India Institute of Medical Sciences»),
  // сопоставляем только при совпадении города с каталогом.
  const shared = new Map<string, number>();
  const namesOf = (r: RegistryRec) => [r.name, ...r.aliases, ...(r.matchNames ?? [])];
  for (const r of recs) for (const n of new Set(namesOf(r).map(normName))) shared.set(n, (shared.get(n) ?? 0) + 1);
  const sameCity = (id: string, city: string | null) => Boolean(city && normName(idx.info.get(id)?.city ?? "") === normName(city));
  const byName = (name: string, city: string | null) => {
    const m = matchInstitution(idx, { host: null, name, city });
    return m && ((shared.get(normName(name)) ?? 0) <= 1 || sameCity(m.id, city)) ? m : null;
  };
  for (const r of recs) {
    const k = [r.id, ...r.extraIds].map((x) => known.get(x)).find(Boolean);
    if (k) { matched.set(r, k); strength.set(r, 4); c.by_id++; continue; }
    let m = r.host ? matchInstitution(idx, { host: r.host, name: r.name, city: r.city }) : null;
    if (m?.by === "name" && !byName(r.name, r.city)) m = null;
    m ??= byName(r.name, r.city);
    let s = m ? (m.by === "name" ? 2 : 3) : 0;
    for (const a of [...r.aliases, ...(r.matchNames ?? [])]) {
      if (m) break;
      m = byName(a, r.city);
      s = 1;
    }
    if (!m) continue;
    if (namesOf(r).some((n) => idx.byName.get(normName(n))?.has(m!.id))) s += 0.5;
    matched.set(r, m.id);
    strength.set(r, s);
    c[`by_${m.by}`]++;
  }
  // Одна запись каталога — одна запись реестра: самое уверенное сопоставление, при равенстве — первая по порядку реестра.
  const owner = new Map<string, RegistryRec>();
  for (const [r, id] of matched) {
    const prev = owner.get(id);
    if (!prev || (strength.get(r) ?? 0) > (strength.get(prev) ?? 0)) owner.set(id, r);
  }
  for (const [r, id] of [...matched]) {
    if (owner.get(id) === r) continue;
    matched.delete(r);
    c.duplicates++;
    if (c.duplicates <= 5) ctx.log(`${cfg.short}: дубль`, r.name, "— оставлен", owner.get(id)?.name, "→", idx.info.get(id)?.name);
  }
  const unmatched = recs.filter((r) => !matched.has(r));
  // Кампусы и филиалы отдельными вузами не создаём.
  const creatable = unmatched.filter((r) => cfg.create && r.university && r.city && !/\b(campus|kampus|cawangan|branch)\b/i.test(r.name));
  c.unmatched = unmatched.length;
  c.to_create = creatable.length;
  const tooMany = recs.length > 0 && creatable.length / recs.length > 0.4;
  if (tooMany) ctx.log(`${cfg.short}: создалось бы ${creatable.length} из ${recs.length} (> 40%) — вузы не создаём, пишем только сопоставленные`);
  if (ctx.limit) for (const r of [...matched.keys()]) if (!selected.has(r)) matched.delete(r);
  const toCreate = tooMany ? [] : creatable.filter((r) => selected.has(r));
  ctx.log(`${cfg.short}: записей ${all.length}, активных ${c.active}, сопоставлено ${matched.size}, без пары ${unmatched.length}, к созданию ${tooMany ? 0 : creatable.length}`);
  if (ctx.dryRun) {
    ctx.log(`${cfg.short}: без пары:`, unmatched.slice(0, 25).map((r) => `${r.name} [${r.city ?? r.region ?? ""}]`).join("; "));
    ctx.log(`${cfg.short}: создать:`, creatable.slice(0, 15).map((r) => `${r.name} [${r.city}] ${r.host ?? ""}`).join("; "));
    for (const [r, id] of [...matched].filter(([, id]) => idx.info.get(id)).slice(0, 4)) ctx.log(`${cfg.short}: пример`, r.name, "→", idx.info.get(id)?.name, JSON.stringify(recognitionFacts(r, "").map((f) => [f.field, f.value])));
    c.facts = [...matched.keys()].reduce((n, r) => n + recognitionFacts(r, "").length, 0);
    if (tooMany) c.to_create = 0;
    return c;
  }

  const asOf = new Date().toISOString().slice(0, 10);
  await ensureSource(cfg.source);
  const releaseId = await recordRelease(cfg.source.id, { version: asOf, released_at: null, url: (cfg.source.url as string) ?? null, records: all.length });
  const runId = await startRun(cfg.source.id, releaseId);
  try {
    const verifiedAt = new Date().toISOString();
    {
      for (const r of toCreate) {
        try {
          const id = await insertInstitution({
            name: r.name, country_code: cfg.country, city: r.city, website: r.host ? `https://${r.host}` : null, domains: r.host ? [r.host] : [],
            types: ["education"], source_id: cfg.source.id, verified_at: verifiedAt,
          });
          matched.set(r, id);
          c.created++;
        } catch (e) {
          c.invalid++;
          ctx.log(`${cfg.short}: вуз не создан`, r.name, String(e).slice(0, 160));
        }
      }
    }
    const rows: Record<string, unknown>[] = [];
    const ids: { institution_id: string; namespace: string; value: string }[] = [];
    const aliases: { institution_id: string; alias: string; kind: "label" | "alias"; lang: string | null }[] = [];
    for (const [r, id] of matched) {
      for (const f of recognitionFacts(r, asOf)) {
        const p = factProblems(f);
        if (p.length) { c.invalid++; continue; }
        rows.push(factRow("institution", id, cfg.source.id, f));
      }
      for (const x of [r.id, ...r.extraIds]) if (!known.has(x)) ids.push({ institution_id: id, namespace: cfg.ns, value: x });
      for (const a of r.aliases) {
        if (normalizeAlias(a) === normalizeAlias(r.name)) continue;
        const ar = /[؀-ۿ]/.test(a);
        aliases.push({ institution_id: id, alias: a, kind: ar ? "label" : "alias", lang: ar ? "ar" : cfg.aliasLang === "cs" && /[ěščřžýáíéůú]/i.test(a) ? "cs" : null });
      }
    }
    c.facts = await upsertFacts(rows);
    await addInstitutionIds(ids);
    c.ids = ids.length;
    await addAliases(aliases);
    c.aliases = aliases.length;
    await updateReleaseCount(releaseId, matched.size);
    await finishRun(runId, c.invalid ? "partial" : "ok", c);
  } catch (e) {
    await finishRun(runId, "failed", c, String(e).slice(0, 500));
    throw e;
  }
  return c;
}

const normalizeAlias = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

export async function run(ctx: Ctx): Promise<Record<string, number>> {
  const only = process.argv.find((a) => a.startsWith("--only="))?.split("=")[1]?.split(",") ?? ["ae", "my", "cz", "in"];
  const out: Record<string, number> = {};
  for (const reg of Object.keys(REG) as RegistryId[]) {
    if (!only.includes(REG[reg].short)) continue;
    try {
      const c = await runRegistry(ctx, reg);
      for (const [k, v] of Object.entries(c)) out[`${REG[reg].short}_${k}`] = v;
    } catch (e) {
      ctx.log(`${REG[reg].short}: ошибка —`, String(e).slice(0, 300));
      out[`${REG[reg].short}_failed`] = 1;
    }
  }
  return out;
}
