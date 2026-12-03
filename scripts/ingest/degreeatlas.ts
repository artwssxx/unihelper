// DegreeAtlas (https://degreeatlas.org/developers/api/, OpenAPI: /developers/openapi-v1.yaml): программы вузов Великобритании
// (набор Discover Uni от HESA, CC BY 4.0 — лицензия берётся из блока `sources` ответа, закрытые/неизвестные не грузим).
//   DEGREEATLAS_API_KEY=da_live_… npm run ingest -- degreeatlas [--dry-run] [--limit=N вузов] [--budget=900] [--from=<ror>]
//
// Условия API (бета, проверено 2026-12-03): ключ выдаёт человек по заявке на /developers/ (самостоятельной выдачи нет), без ключа — 401;
// 1 000 запросов в день и 30 000 в месяц на ключ, 10 запросов за 10 с с одного IP (Cloudflare) → пауза 1,2 с, по умолчанию
// не больше 900 запросов за запуск; 429 — останавливаемся и сохраняем собранное. Массовых выгрузок нет (только Enterprise),
// поэтому идём по вузам каталога: GET /institutions/da.ror.<ROR>/programs (один запрос на вуз), детали курсов не запрашиваем.
// Страны API: UK (Discover Uni), Австралия (CRICOS), США (Scorecard) — две последние уже загружены из первоисточников.
// Нидерланды, Италия, Польша, Германия через API не отдаются (их берут адаптеры nl_duo, it_ustat, pl_radon из первоисточников).

import { DA_API, DA_SOURCE, daItems, daProgram, daSources, type DaSource } from "@/lib/ingest/degreeatlas";
import type { ProgramRec } from "@/lib/ingest/programs";
import { idsOf, institutionsOf } from "@/lib/server/ingest";
import { savePrograms } from "./programsCommon";
import type { Ctx } from "./run";

const UA = "Mozilla/5.0 (compatible; catalog-ingest)";
const PAUSE_MS = 1200;
const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=").slice(1).join("=") ?? null;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

class Quota extends Error {}

function client(key: string, budget: number) {
  let used = 0;
  return {
    get used() { return used; },
    async get(path: string): Promise<{ status: number; body: unknown }> {
      if (used >= budget) throw new Quota(`исчерпан бюджет запуска (${budget})`);
      if (used > 0) await sleep(PAUSE_MS);
      used++;
      const r = await fetch(`${DA_API}${path}`, { headers: { authorization: `Bearer ${key}`, "user-agent": UA, accept: "application/json" } });
      const text = await r.text();
      let body: unknown = null;
      try { body = JSON.parse(text); } catch { body = text.slice(0, 300); }
      if (r.status === 429) throw new Quota(`429 ${JSON.stringify(body).slice(0, 300)}`);
      if (r.status === 401) throw new Error(`401: ключ не принят — ${JSON.stringify(body).slice(0, 300)}`);
      return { status: r.status, body };
    },
  };
}

export async function run(ctx: Ctx) {
  const key = process.env.DEGREEATLAS_API_KEY?.trim();
  if (!key) {
    // Открытый маршрут: показать, что API включено и требует ключ.
    const h = await fetch(`${DA_API}/health`, { headers: { "user-agent": UA } }).then((r) => r.json()).catch(() => null) as { catalog_live?: boolean; api_keys_required?: boolean } | null;
    throw new Error(
      `Нужен ключ DegreeAtlas: DEGREEATLAS_API_KEY в .env.local (выдаётся вручную по заявке на https://degreeatlas.org/developers/). `
      + `Без ключа каталог API отвечает 401${h ? ` (health: catalog_live=${h.catalog_live}, api_keys_required=${h.api_keys_required})` : ""}. `
      + `Массовая выгрузка не предусмотрена (только Enterprise-соглашение), поэтому без ключа адаптер ничего не грузит.`,
    );
  }
  const budget = Number(arg("budget") ?? 900);
  const from = arg("from");
  const api = client(key, budget);

  // Лицензии наборов — из описания релиза.
  const rel = await api.get("/releases/current");
  if (rel.status !== 200) throw new Error(`/releases/current: ${rel.status} ${JSON.stringify(rel.body).slice(0, 300)}`);
  const sources = daSources(rel.body);
  const version = (rel.body as { release?: { id?: string; version?: string }; version?: string })?.release?.version ?? (rel.body as { version?: string })?.version ?? new Date().toISOString().slice(0, 10);
  ctx.log(`наборов в релизе: ${sources.size}; Discover Uni: ${JSON.stringify(sources.get("uk-discover-uni-kis") ?? null)}`);

  // Вузы Великобритании из каталога с ROR — их и спрашиваем (маршрута «все вузы страны» в API нет).
  const gbInsts = await institutionsOf("GB");
  const gb = new Set(gbInsts.map((i) => i.id));
  const names = new Map(gbInsts.map((i) => [i.id, i.name]));
  const rors = [...(await idsOf("ror"))].filter(([, id]) => gb.has(id)).sort(([a], [b]) => a.localeCompare(b));
  const todo = rors.filter(([ror]) => !from || ror > from).slice(0, ctx.limit ?? undefined);
  ctx.log(`вузов GB с ROR: ${rors.length}, к запросу: ${todo.length}, бюджет запросов: ${budget}`);

  const c: Record<string, number> = { institutions_asked: 0, not_found: 0, empty: 0, items: 0, skip_dataset: 0, skip_licence: 0, skip_level: 0, errors: 0 };
  const recs: ProgramRec[] = [];
  const seenLic = new Map<string, DaSource>();
  let last: string | null = null;
  try {
    for (const [ror, id] of todo) {
      const r = await api.get(`/institutions/da.ror.${ror}/programs`);
      c.institutions_asked++;
      last = ror;
      if (r.status === 404) { c.not_found++; continue; }
      if (r.status !== 200) { c.errors++; ctx.log(`ошибка ${r.status} для ${ror}: ${JSON.stringify(r.body).slice(0, 200)}`); continue; }
      if (c.institutions_asked === 1 && ctx.dryRun) ctx.log("пример ответа:", JSON.stringify(r.body).slice(0, 1500));
      const local = daSources(r.body);
      for (const [k, v] of local) if (!sources.has(k)) sources.set(k, v);
      const items = daItems(r.body);
      if (!items.length) { c.empty++; continue; }
      c.items += items.length;
      for (const it of items) {
        const p = daProgram(it, { ror, name: names.get(id) ?? ror }, sources);
        if ("skip" in p) { c[`skip_${p.skip}`]++; continue; }
        recs.push(p.rec);
        if (it.source) seenLic.set(it.source, sources.get(it.source)!);
      }
    }
  } catch (e) {
    if (!(e instanceof Quota)) throw e;
    ctx.log(`остановка: ${e.message}. Продолжить: --from=${last ?? ""}`);
  }
  ctx.log(`запросов: ${api.used}, последний вуз: ${last ?? "—"}, программ: ${recs.length}, лицензии: ${JSON.stringify([...seenLic.values()].map((s) => `${s.id}: ${s.licence}`))}`);

  const saved = await savePrograms(ctx, recs, {
    source: {
      id: DA_SOURCE, name: "DegreeAtlas (programmes, What's New, developer API)", publisher: "DegreeAtlas", url: "https://degreeatlas.org/programs/", geography: "global",
      license: "Each value carries its source dataset licence; developer page says commercial use allowed; dataset licences apply to the user directly",
      attribution: "Keep each dataset's attribution, licence link and DegreeAtlas change notice", status: "candidate",
    },
    release: { version: `api-v1-${version}`, released_at: null, url: `${DA_API}/releases/current` },
    country: "GB",
    idNamespace: "degreeatlas",
    rorOf: (r) => r.instKey.replace(/^da\.ror\./, ""),
    createMissing: false,
  });
  return { ...c, requests: api.used, ...saved };
}
