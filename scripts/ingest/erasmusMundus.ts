// Erasmus Mundus Joint Masters (каталог EACEA) → catalog_programs: все текущие программы каталога (≈190), вуз — координатор
// консорциума (сопоставление в каталоге его страны: PIC → сайт → название), партнёры и страны — в extra, стипендия EMJM —
// общий факт со ссылкой на страницу ЕС (без сумм: на официальной странице их нет).
//   npm run ingest -- erasmus_mundus [--dry-run] [--limit=N] [--file=<папка: list/p0..p9.html, rss.xml, prp/<номер>.json>]
// Без --file: страницы списка каталога (проверка «Showing results» — сервер иногда отдаёт кешированную первую страницу),
// RSS каталога и поиск Erasmus+ Project Results по номеру проекта (1 запрос в секунду). Сайты консорциумов не обходим.
// Лицензия: контент ЕС — CC BY 4.0 (Commission legal notice, решение 2011/833/EU).

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  EM_CATALOGUE_URL, EM_PRP_SEARCH, EM_RSS_URL, EM_SOURCES, altNames, catalogueRange, emRow, parseCatalogueCards, parseRss, prpProject, rootSiteOf, rssKey,
  tokenKey, type EmCard, type EmProject, type EmRssItem,
} from "@/lib/ingest/erasmusMundus";
import { buildIndex, matchInstitution, type InstIndex } from "@/lib/ingest/match";
import { hostOf, normName } from "@/lib/ingest/normalize";
import type { ProgramRec } from "@/lib/ingest/programs";
import {
  addInstitutionIds, aliasesOf, ensureSource, finishRun, idsOf, insertInstitution, institutionsOf, recordRelease, startRun, updateReleaseCount, upsertPrograms,
} from "@/lib/server/ingest";
import type { Ctx } from "./run";

const UA = "Mozilla/5.0 (compatible; catalog-ingest)";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Создавать вуз-координатор, которого нет в каталоге страны (на допроверку). */
const CREATE_MISSING = true;

async function http(url: string, init?: RequestInit): Promise<string> {
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await fetch(url, { ...init, headers: { "user-agent": UA, ...(init?.headers ?? {}) } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.text();
    } catch (e) {
      if (attempt >= 3) throw new Error(`${url}: ${String(e)}`);
      await sleep(3000 * attempt);
    }
  }
}

/** Все страницы списка: 20 карточек на странице; страница, отданная не той («Showing results»), повторяется позже. */
async function loadCards(ctx: Ctx): Promise<EmCard[]> {
  const cards: EmCard[] = [];
  if (ctx.file) {
    for (let p = 0; existsSync(join(ctx.file, "list", `p${p}.html`)); p++) cards.push(...parseCatalogueCards(readFileSync(join(ctx.file, "list", `p${p}.html`), "utf8")));
    return cards;
  }
  let total: number | null = null;
  for (let p = 0; total == null || p * 20 < total; p++) {
    let ok = false;
    for (let attempt = 1; attempt <= 6 && !ok; attempt++) {
      const html = await http(`${EM_CATALOGUE_URL}${p ? `?page=${p}` : ""}`);
      const r = catalogueRange(html);
      ok = r.from === (p ? p * 20 : 1) && r.total != null;
      if (ok) {
        total = r.total;
        cards.push(...parseCatalogueCards(html));
      } else await sleep(20_000 * attempt);
    }
    if (!ok) throw new Error(`каталог EACEA: страница ${p} не отдаётся (кеш сервера), повтори позже или передай --file`);
    await sleep(1000);
  }
  return cards;
}

async function loadRss(ctx: Ctx): Promise<EmRssItem[]> {
  const f = ctx.file ? join(ctx.file, "rss.xml") : null;
  if (f && !existsSync(f)) return [];
  return parseRss(f ? readFileSync(f, "utf8") : await http(EM_RSS_URL));
}

async function loadProject(ctx: Ctx, number: string): Promise<EmProject | null> {
  if (ctx.file) {
    const f = join(ctx.file, "prp", `${number}.json`);
    return existsSync(f) ? prpProject(JSON.parse(readFileSync(f, "utf8")), number) : null;
  }
  const body = { from: 0, index: "eplus2021", keyword: number, matchAllCountries: false, organisation: { organisationRole: "COORDINATOR_OR_PARTNER" }, project: {}, coordinator: {}, partner: {}, size: 5, sort: "" };
  const json = JSON.parse(await http(EM_PRP_SEARCH, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));
  await sleep(1000);
  return prpProject(json, number);
}

export async function run(ctx: Ctx) {
  const c = { cards: 0, programs: 0, no_project: 0, no_coordinator: 0, rss_matched: 0, by_pic: 0, by_host: 0, by_domain: 0, by_name: 0, created: 0, no_inst: 0, saved: 0, failed: 0 };
  const cards = [...new Map((await loadCards(ctx)).map((x) => [x.project ?? x.title, x])).values()].slice(0, ctx.limit ?? undefined);
  c.cards = cards.length;
  const rss = new Map<string, EmRssItem>();
  for (const it of await loadRss(ctx)) for (const k of [it.project, hostOf(it.link)]) if (k && !rss.has(k)) rss.set(k, it);
  const recs: ProgramRec[] = [];
  for (const card of cards) {
    if (!card.project) { c.no_project++; continue; }
    const prj = await loadProject(ctx, card.project);
    const it = rss.get(card.project) ?? rss.get(rssKey({ url: card.url, project: null }) ?? "") ?? null;
    if (it) c.rss_matched++;
    const rec = emRow(card, prj, it);
    if (!rec) continue;
    if (!prj?.coordinator?.country) c.no_coordinator++;
    recs.push(rec);
  }
  c.programs = recs.length;

  // Сопоставление координатора: PIC (прошлые запуски) → сайт → название в каталоге его страны.
  const known = await idsOf("eu_pic");
  const idx = new Map<string, InstIndex>();
  const tokens = new Map<string, Map<string, Set<string>>>();
  const plan = new Map<string, { id: string | null; how: string }>();
  for (const r of recs) {
    const key = r.instKey;
    const country = r.row.country_code;
    if (!key || !country || plan.has(key)) continue;
    let id = /^\d+$/.test(key) ? known.get(key) ?? null : null;
    let how = id ? "pic" : "";
    if (!id) {
      if (!idx.has(country)) {
        const insts = await institutionsOf(country);
        idx.set(country, buildIndex(insts, await aliasesOf(insts.map((i) => i.id))));
      }
      const ix = idx.get(country)!;
      const m = matchInstitution(ix, { host: r.host, name: r.instName, city: r.city });
      if (m) { id = m.id; how = m.by; }
      // Общий сайт у вуза и его институтов: берём того, у кого сайт — корень домена.
      if (!id && r.host) {
        id = rootSiteOf([...(ix.byHost.get(r.host) ?? [])].map((x) => ix.info.get(x)!), r.host);
        if (id) how = "host";
      }
      // Варианты названия (части через «/», без GMBH, UNIVERSITAET → Universität, II → 2), потом без учёта порядка слов.
      for (const alt of altNames(r.instName)) {
        if (id) break;
        const n = matchInstitution(ix, { host: null, name: alt, city: r.city });
        if (n) { id = n.id; how = "name"; }
      }
      if (!id) {
        if (!tokens.has(country)) {
          const t = new Map<string, Set<string>>();
          for (const [n, ids] of ix.byName) {
            const k = tokenKey(n);
            t.set(k, new Set([...(t.get(k) ?? []), ...ids]));
          }
          tokens.set(country, t);
        }
        for (const alt of altNames(r.instName)) {
          const ids = tokens.get(country)!.get(tokenKey(normName(alt)));
          if (ids?.size === 1) { id = [...ids][0]; how = "name"; break; }
        }
      }
    }
    plan.set(key, { id, how: how || "new" });
    if (ctx.dryRun && id) ctx.log(`  ${how}: ${country} ${r.instName} → ${idx.get(country)?.info.get(id)?.name ?? id}`);
  }
  const toCreate = [...plan.values()].filter((p) => !p.id).length;
  ctx.log(`координаторов: ${plan.size}, найдено в каталоге: ${plan.size - toCreate}, нет в каталоге: ${toCreate}`);
  if (plan.size && toCreate / plan.size > 0.4) throw new Error(`нет в каталоге ${toCreate} из ${plan.size} координаторов (> 40%) — остановлено, проверь сопоставление`);

  if (ctx.dryRun) {
    ctx.log("примеры:", JSON.stringify(recs.slice(0, 2).map((r) => r.row)).slice(0, 2500));
    ctx.log("не найдены:", JSON.stringify(recs.filter((r) => !plan.get(r.instKey)?.id).map((r) => `${r.row.country_code} ${r.instName} ${r.host ?? ""}`).slice(0, 40)));
    for (const p of plan.values()) {
      const k = `by_${p.how}` as keyof typeof c;
      if (k in c) c[k]++;
    }
    return c;
  }

  for (const s of Object.values(EM_SOURCES)) await ensureSource({ ...s });
  const releaseId = await recordRelease(EM_SOURCES.catalogue.id, { version: new Date().toISOString().slice(0, 10), released_at: null, url: EM_CATALOGUE_URL, records: recs.length });
  const runId = await startRun(EM_SOURCES.catalogue.id, releaseId);
  try {
    const verifiedAt = new Date().toISOString();
    const newIds: { institution_id: string; namespace: string; value: string }[] = [];
    const byKey = new Map(recs.map((r) => [r.instKey, r]));
    for (const [key, p] of plan) {
      if (p.id) {
        c[`by_${p.how}` as "by_pic"]++;
      } else if (CREATE_MISSING) {
        const r = byKey.get(key)!;
        try {
          p.id = await insertInstitution({
            name: r.instName, country_code: r.row.country_code, city: r.city, website: r.host ? `https://${r.host}` : null, domains: r.host ? [r.host] : [],
            types: ["education"], source_id: EM_SOURCES.catalogue.id, verified_at: verifiedAt,
          });
          c.created++;
        } catch (e) {
          c.failed++;
          ctx.log("вуз не создан:", r.instName, String(e).slice(0, 160));
        }
      }
      if (p.id && /^\d+$/.test(key) && p.how !== "pic") newIds.push({ institution_id: p.id, namespace: "eu_pic", value: key });
    }
    await addInstitutionIds(newIds);
    const rows = recs.map((r) => {
      const id = plan.get(r.instKey)?.id ?? null;
      if (!id) c.no_inst++;
      return { ...r.row, country_code: r.row.country_code || null, institution_name: r.row.institution_name || null, institution_id: id, verified_at: verifiedAt, updated_at: verifiedAt };
    });
    const uniq = [...new Map(rows.map((r) => [r.external_key, r])).values()];
    c.saved = await upsertPrograms(uniq);
    await updateReleaseCount(releaseId, uniq.length);
    await finishRun(runId, c.failed ? "partial" : "ok", c);
  } catch (e) {
    await finishRun(runId, "failed", c, String(e).slice(0, 500));
    throw e;
  }
  return c;
}
