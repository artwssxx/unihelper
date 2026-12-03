// USTAT (Италия, MUR — Ufficio di Statistica): по каждому университету — студенты (iscritti), иностранные студенты и их доля,
// преподаватели, средняя фактически уплаченная плата (contribuzione media, EUR), тип вуза (statale / non statale).
//   Источник: страницы «Esplora i dati» https://ustat.mur.gov.it/dati/didattica/italia/atenei (+ страница каждого вуза).
//   npm run ingest -- it_ustat [--file=<папка-кеш>] [--dry-run] [--limit=N]
// Лицензия на портале: «I dati disponibili su questo sito sono rilasciati secondo la licenza Italian Open Data License V2.0
// (IODL 2.0) e possono essere utilizzati citando la fonte: "MIUR, Ufficio Statistica e Studi"».
// Открытые CSV (dati-ustat.mur.gov.it) из этой сети недоступны (соединение сбрасывается), поэтому берём те же цифры со страниц
// портала — около сотни страниц, с паузой. Перечня курсов (программ) на портале нет.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ustatFacts, ustatList, ustatPage } from "@/lib/ingest/itUstat";
import { resolveInstitutions, saveFacts, type FactRow } from "./factsCommon";
import type { Ctx } from "./run";

const BASE = "https://ustat.mur.gov.it";
const UA = "Mozilla/5.0 (compatible; catalog-ingest)";
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function html(ctx: Ctx, path: string, cacheName: string): Promise<string> {
  const file = ctx.file ? join(ctx.file, cacheName) : null;
  if (file && existsSync(file)) return readFileSync(file, "utf8");
  for (let attempt = 1; ; attempt++) {
    const r = await fetch(`${BASE}${path}`, { headers: { "User-Agent": UA } }).catch((e) => e as Error);
    if (!(r instanceof Error) && r.ok) {
      const t = await r.text();
      if (file) {
        mkdirSync(join(file, ".."), { recursive: true });
        writeFileSync(file, t);
      }
      await pause(400);
      return t;
    }
    if (attempt >= 3) throw new Error(`USTAT ${path}: ${r instanceof Error ? r.message : r.status}`);
    await pause(2000 * attempt);
  }
}

export async function run(ctx: Ctx) {
  const list = ustatList(await html(ctx, "/dati/didattica/italia/atenei", "atenei.html"));
  const atenei = ctx.limit ? list.slice(0, ctx.limit) : list;
  ctx.log(`вузов в списке USTAT: ${list.length}`);
  const pages = [];
  for (const a of atenei) pages.push({ a, p: ustatPage(await html(ctx, a.path, join("pages", `${a.slug}.html`))) });
  ctx.log(`страниц: ${pages.length}, с сайтом: ${pages.filter((x) => x.p.host).length}`);

  const { ids, counters } = await resolveInstitutions(
    ctx,
    pages.map(({ a, p }) => ({ key: a.slug, name: a.name, city: null, website: p.website })),
    { country: "IT", namespace: "ustat", sourceId: "it_ustat", createMissing: true },
  );
  const facts: FactRow[] = [];
  for (const { a, p } of pages) {
    const id = ids.get(a.slug) ?? (ctx.dryRun ? `?${a.slug}` : null);
    if (!id) continue;
    for (const f of ustatFacts(a, p)) facts.push({ entity_type: "institution", entity_id: id, ...f, source_url: `${BASE}${a.path}` });
  }
  const byField = facts.reduce<Record<string, number>>((m, f) => ({ ...m, [f.field]: (m[f.field] ?? 0) + 1 }), {});
  ctx.log("факты по полям:", JSON.stringify(byField));

  const today = new Date().toISOString().slice(0, 10);
  return saveFacts(
    ctx,
    {
      id: "it_ustat",
      name: "USTAT open data (Italian higher education)",
      publisher: "Ministero dell'Università e della Ricerca, Ufficio di Statistica (USTAT)",
      url: "https://ustat.mur.gov.it/opendata/",
      geography: "IT",
      license: "IODL 2.0 (Italian Open Data License v2.0), as stated on ustat.mur.gov.it/dati",
      attribution: "MIUR, Ufficio Statistica e Studi",
      status: "active",
    },
    { version: today, released_at: today, url: `${BASE}/dati/didattica/italia/atenei` },
    facts,
    { ...counters, pages: pages.length },
  );
}
