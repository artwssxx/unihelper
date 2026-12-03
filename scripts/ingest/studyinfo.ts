// Opintopolku / Studyinfo (Финляндия, Opetushallitus): программы бакалавриата и магистратуры университетов и UAS с обучением
// на английском — язык, длительность, плата для студентов не из ЕС/ЕЭЗ (EUR), стипендия вуза в процентах платы.
//   API konfo-backend: /external/search/koulutukset (поиск), /external/koulutus/{oid}?toteutukset=true, /oppilaitos/{oid}
//   npm run ingest -- studyinfo [--file=<папка-кеш>] [--dry-run] [--limit=N]
// Условия: страница «Opintopolku.fi rajapinnat» — «Julkaistu koulutustarjontadata on avointa dataa» (опубликованные данные
// об образовательном предложении — открытые данные), API для показа в сторонних сервисах. Заголовок Caller-Id обязателен —
// ставим нейтральный идентификатор без названия проекта.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ProgramRec } from "@/lib/ingest/programs";
import { SI_TYPES, siInstitution, siPrograms, type SiInstitution } from "@/lib/ingest/studyinfo";
import { preMatch } from "./previewMatch";
import { savePrograms } from "./programsCommon";
import type { Ctx } from "./run";

const BASE = "https://opintopolku.fi/konfo-backend";
const HEADERS = { "User-Agent": "Mozilla/5.0 (compatible; catalog-ingest)", "Caller-Id": "catalog-ingest", Accept: "application/json" };
type Rec = Record<string, unknown>;
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function get(url: string): Promise<Rec | null> {
  for (let attempt = 1; ; attempt++) {
    const r = await fetch(url, { headers: HEADERS }).catch((e) => e as Error);
    if (!(r instanceof Error) && r.status === 404) return null;
    if (!(r instanceof Error) && r.ok) return (await r.json()) as Rec;
    if (attempt >= 4) throw new Error(`Opintopolku ${url}: ${r instanceof Error ? r.message : r.status}`);
    await pause(2000 * attempt);
  }
}

/** Кеш: файл в --file, иначе загрузка (и запись в --file, если задан). */
async function cached<T>(ctx: Ctx, name: string, load: () => Promise<T>): Promise<T> {
  const path = ctx.file ? join(ctx.file, name) : null;
  if (path && existsSync(path)) return JSON.parse(readFileSync(path, "utf8")) as T;
  const data = await load();
  if (path) {
    mkdirSync(ctx.file!, { recursive: true });
    writeFileSync(path, JSON.stringify(data));
  }
  return data;
}

/** Все программы с обучением на английском по видам (первый вид, в котором нашлась программа). */
async function searchAll(ctx: Ctx): Promise<{ oid: string; type: string }[]> {
  const seen = new Map<string, string>();
  for (const type of Object.keys(SI_TYPES)) {
    let total = 0;
    for (let page = 1; page < 50; page++) {
      const q = `size=100&page=${page}&lng=en&koulutustyyppi=${type}&opetuskieli=oppilaitoksenopetuskieli_4`;
      const j = await get(`${BASE}/external/search/koulutukset?${q}`);
      const hits = (j?.hits as Rec[] | undefined) ?? [];
      total = Number(j?.total) || 0;
      for (const h of hits) if (typeof h.oid === "string" && !seen.has(h.oid)) seen.set(h.oid, type);
      if (hits.length < 100) break;
      await pause(200);
    }
    ctx.log(`поиск ${type}: ${total}`);
  }
  return [...seen].map(([oid, type]) => ({ oid, type }));
}

export async function run(ctx: Ctx) {
  const list = await cached(ctx, "search.json", () => searchAll(ctx));
  const wanted = ctx.limit ? list.slice(0, ctx.limit) : list;
  const koulutukset = await cached(ctx, `koulutukset${ctx.limit ? `-${ctx.limit}` : ""}.json`, async () => {
    const out: { type: string; data: Rec }[] = [];
    for (const [i, x] of wanted.entries()) {
      const data = await get(`${BASE}/external/koulutus/${x.oid}?toteutukset=true`);
      if (data) out.push({ type: x.type, data });
      if (i % 100 === 99) ctx.log(`программ загружено: ${i + 1} из ${wanted.length}`);
      await pause(150);
    }
    return out;
  });
  const instOids = [...new Set(koulutukset.flatMap((k) => ((k.data.toteutukset as Rec[] | undefined) ?? []).map((t) => (t.oppilaitokset as string[] | undefined)?.[0]).filter((x): x is string => Boolean(x))))];
  const oppilaitokset = await cached(ctx, `oppilaitokset${ctx.limit ? `-${ctx.limit}` : ""}.json`, async () => {
    const out: Rec[] = [];
    for (const oid of instOids) {
      const o = await get(`${BASE}/oppilaitos/${oid}`);
      if (o) out.push(o);
      await pause(150);
    }
    return out;
  });
  const insts = new Map<string, SiInstitution>();
  for (const o of oppilaitokset) {
    const i = siInstitution(o);
    if (i) insts.set(i.oid, i);
  }
  const recs: ProgramRec[] = koulutukset.flatMap((k) => siPrograms(k.data, k.type, insts));
  const withFee = recs.filter((r) => r.row.tuition_min != null).length;
  ctx.log(`программ (koulutus): ${koulutukset.length}, строк по вузам: ${recs.length}, с платой для не-ЕС: ${withFee}, вузов: ${insts.size}`);

  await preMatch(ctx, recs, "FI", "oph_oid", (key) => insts.get(key)?.names ?? []);
  const today = new Date().toISOString().slice(0, 10);
  return savePrograms(ctx, recs, {
    source: {
      id: "studyinfo",
      name: "Studyinfo / Opintopolku APIs (konfo-backend)",
      publisher: "Finnish National Agency for Education (Opetushallitus)",
      url: "https://opintopolku.fi/konfo/fi/sivu/opintopolku-fi-rajapinnat",
      geography: "FI",
      license: "Open data per the Opintopolku API page («Julkaistu koulutustarjontadata on avointa dataa»); no specific licence named",
      attribution: "Lähde: Opintopolku.fi, Opetushallitus (Finnish National Agency for Education)",
      status: "active",
    },
    release: { version: today, released_at: today, url: `${BASE}/swagger.yaml` },
    country: "FI",
    idNamespace: "oph_oid",
    createMissing: true,
  });
}
