// Общее для адаптеров открытых наборов (open_institutions, us_research, oecd_eag): загрузка файла, сопоставление вуза
// внутри страны (домен → название) и запись фактов пачками с одинаковыми колонками.

import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { factProblems, factRow, sameKeyBatches, type FactDraft } from "@/lib/ingest/factDraft";
import { buildIndex, matchInstitution, type InstIndex } from "@/lib/ingest/match";
import { normName } from "@/lib/ingest/normalize";
import { aliasesOf, institutionsOf, upsertFacts } from "@/lib/server/ingest";
import type { Ctx } from "./run";

// Нейтральный User-Agent: без названия проекта и контактов.
const UA = "Mozilla/5.0 (compatible; catalog-ingest)";

/** Файл по URL с повторами (через прокси бывают обрывы). */
export async function download(url: string, tries = 3): Promise<Buffer> {
  let last: unknown = null;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { "user-agent": UA, accept: "*/*" } });
      if (!r.ok) throw new Error(`HTTP ${r.status} ${url}`);
      const ct = r.headers.get("content-type") ?? "";
      // Несуществующий файл бывает HTML-страницей: такой ответ не разбираем.
      if (/text\/html/i.test(ct)) throw new Error(`вместо файла HTML (${ct}) ${url}`);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) {
      last = e;
      if (String(e).includes("HTML")) break;
      await new Promise((res) => setTimeout(res, 1500 * (i + 1)));
    }
  }
  throw last instanceof Error ? last : new Error(String(last));
}

/** Файл с таким именем внутри папки (рекурсивно) — для запуска по ранее скачанным выгрузкам. */
export function findFile(dir: string, name: string): string | null {
  const walk = (d: string, depth: number): string | null => {
    for (const e of readdirSync(d)) {
      if (e === ".git" || e === "node_modules") continue;
      const p = join(d, e);
      if (e === name && statSync(p).isFile()) return p;
      if (depth < 4 && statSync(p).isDirectory()) {
        const hit = walk(p, depth + 1);
        if (hit) return hit;
      }
    }
    return null;
  };
  return walk(dir, 0);
}

/** Локальный файл из --file=<папка> (если есть) или загрузка по URL. */
export async function obtain(ctx: Ctx, url: string, name = basename(decodeURIComponent(new URL(url).pathname))): Promise<{ buf: Buffer; from: string }> {
  if (ctx.file) {
    const p = findFile(ctx.file, name);
    if (p) return { buf: readFileSync(p), from: p };
  }
  return { buf: await download(url), from: url };
}

export const sha256 = (b: Buffer) => createHash("sha256").update(b).digest("hex");

export async function* chunksOf(text: string, size = 1 << 16): AsyncGenerator<string> {
  for (let i = 0; i < text.length; i += size) yield text.slice(i, i + size);
}

/** Индексы вузов по странам (с синонимами), загружаются один раз. */
export function countryIndexes() {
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

/**
 * Вуз страны по домену сайта, затем по названию; `names` — варианты названия по порядку (первый совпавший выигрывает).
 * `strict` — для внешних ID: только по домену и только если название совпадает с названием или синонимом вуза
 * (на общем домене бывают подразделения и подготовительные школы — им чужой ID не присваиваем).
 */
export async function matchIn(
  index: (c: string) => Promise<InstIndex>,
  rec: { country: string; host: string | null; name: string; names?: string[]; city: string | null },
  strict = false,
) {
  const idx = await index(rec.country);
  for (const name of rec.names?.length ? rec.names : [rec.name]) {
    const m = matchInstitution(idx, { host: rec.host, name, city: rec.city });
    if (!m) continue;
    if (strict && (m.by === "name" || !idx.byName.get(normName(name))?.has(m.id))) continue;
    return { ...m, catalogName: idx.info.get(m.id)?.name ?? "" };
  }
  return null;
}

/** Факты → строки; негодные отбрасываются с записью в журнал. */
export function toRows(ctx: Ctx, entityType: "institution" | "country", entityId: string, sourceId: string, facts: FactDraft[], c: { invalid: number }) {
  const rows: Record<string, unknown>[] = [];
  for (const f of facts) {
    const p = factProblems(f);
    if (p.length) {
      c.invalid++;
      if (c.invalid <= 5) ctx.log("факт отброшен:", entityId, f.field, p.join("; "));
      continue;
    }
    rows.push(factRow(entityType, entityId, sourceId, f));
  }
  return rows;
}

/** Запись фактов: пачки с одинаковым набором колонок (иначе недостающие уйдут как NULL). */
export async function saveFacts(rows: Record<string, unknown>[]): Promise<number> {
  let n = 0;
  for (const batch of sameKeyBatches(rows)) n += await upsertFacts(batch);
  return n;
}
