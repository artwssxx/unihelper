// ONISEP (Франция, Idéo, ODbL) → catalog_programs: формации высшего образования в конкретных школах и вузах, которых нет
// в Parcoursup (бакалавриат после школы) и Mon Master (национальные мастера): дипломы инженерных школ, школ бизнеса с визой,
// MSc / Mastère spécialisé (CGE), IEP, школы искусств и архитектуры, licence pro, бакалавры школ с grade de licence.
// Только дипломы, признанные государством (см. lib/ingest/onisep.ts); бакалавры школ, уже показанные Parcoursup в том же
// месте обучения, пропускаются. Вуз: UAI места обучения → UAI вуза, к которому относится UFR/IUT → ROR из справочника ESR →
// сайт/название; недостающие создаются (на допроверку), но не больше 40% — иначе остановка.
//   npm run ingest -- onisep --file=<папка> [--dry-run] [--limit=N]
// В папке: parcoursup-2025.json, etablissements.json, carto.json (как для parcoursup — см. frShared.ts); наборы ONISEP
// (605344579a7d7.json, 5fa586da5c4b6.json) — оттуда же, если есть, иначе скачиваются с data.onisep.fr.
// Лицензия ODbL 1.0: атрибуция «Onisep, Idéo» и share-alike для производной базы.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { buildIndex, matchInstitution } from "@/lib/ingest/match";
import { chunked, normName } from "@/lib/ingest/normalize";
import {
  ONISEP_DATASETS, ONISEP_SOURCE, etabTypeRu, isParcoursupDuplicate, onisepDownloadUrl, onisepParents, onisepRow,
} from "@/lib/ingest/onisep";
import { parcoursupRow, type ProgramRec } from "@/lib/ingest/programs";
import {
  addInstitutionIds, aliasesOf, ensureSource, finishRun, idsOf, insertInstitution, institutionsByRor, institutionsOf, recordRelease, startRun,
  updateReleaseCount, upsertFacts, upsertPrograms,
} from "@/lib/server/ingest";
import { frLookup } from "./frShared";
import type { Ctx } from "./run";

const UA = "Mozilla/5.0 (compatible; catalog-ingest)";
/** Больше этой доли новых вузов — не создаём (вероятно, сломалось сопоставление). */
const MAX_NEW_SHARE = 0.4;

async function dataset(ctx: Ctx, code: string): Promise<Record<string, unknown>[]> {
  const f = join(ctx.file!, `${code}.json`);
  if (existsSync(f)) return JSON.parse(readFileSync(f, "utf8"));
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await fetch(onisepDownloadUrl(code), { headers: { "user-agent": UA } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return (await r.json()) as Record<string, unknown>[];
    } catch (e) {
      if (attempt >= 3) throw new Error(`ONISEP ${code}: ${String(e)}`);
      await new Promise((res) => setTimeout(res, 3000 * attempt));
    }
  }
}

type Way = "uai" | "parent_uai" | "ror" | "parent_ror" | "host" | "domain" | "name" | "new";

export async function run(ctx: Ctx) {
  if (!ctx.file) throw new Error("--file=<папка с parcoursup-2025.json, etablissements.json, carto.json (и наборами ONISEP, если скачаны)>");
  const actions = await dataset(ctx, ONISEP_DATASETS.actions);
  const structures = await dataset(ctx, ONISEP_DATASETS.structures);
  const ps = JSON.parse(readFileSync(join(ctx.file, "parcoursup-2025.json"), "utf8")) as Record<string, unknown>[];
  const fr = frLookup(ctx.file);
  ctx.log(`ONISEP: формаций ${actions.length}, мест обучения ${structures.length}; Parcoursup: ${ps.length}`);

  const c = { rows: actions.length, selected: 0, dup_parcoursup: 0, programs: 0, institutions: 0, by_uai: 0, by_parent_uai: 0, by_ror: 0, by_parent_ror: 0, by_host: 0, by_domain: 0, by_name: 0, created: 0, facts: 0, saved: 0, failed: 0 };
  const psAt = new Map<string, { name: string; type: string | null }[]>();
  for (const r of ps) {
    const p = parcoursupRow(r);
    if (p) psAt.set(p.instKey, [...(psAt.get(p.instKey) ?? []), { name: p.row.name, type: (p.row.extra.type as string) ?? null }]);
  }
  const recs: ProgramRec[] = [];
  for (const a of actions) {
    const rec = onisepRow(a);
    if (!rec) continue;
    c.selected++;
    if (isParcoursupDuplicate(rec, psAt.get(rec.instKey) ?? [])) { c.dup_parcoursup++; continue; }
    recs.push(rec);
  }
  const uniqRecs = [...new Map(recs.map((r) => [r.row.external_key, r])).values()].slice(0, ctx.limit ?? undefined);
  c.programs = uniqRecs.length;

  // Сопоставление мест обучения с вузами каталога.
  const parents = onisepParents(structures);
  const struct = new Map(structures.map((s) => [String(s.code_uai ?? "").toUpperCase(), s]));
  const byKey = new Map<string, ProgramRec>();
  for (const r of uniqRecs) if (!byKey.has(r.instKey)) byKey.set(r.instKey, r);
  c.institutions = byKey.size;
  const known = await idsOf("uai");
  const rorOf = (uai: string | undefined) => (uai ? fr.rorOf({ instKey: uai } as ProgramRec) : null);
  const rors = await institutionsByRor([...byKey.keys()].flatMap((u) => [rorOf(u), rorOf(parents.get(u))]).filter((x): x is string => Boolean(x)));
  const insts = await institutionsOf("FR");
  const idx = buildIndex(insts, await aliasesOf(insts.map((i) => i.id)));
  const plan = new Map<string, { id: string | null; how: Way }>();
  for (const [uai, r] of byKey) {
    const parent = parents.get(uai);
    const host = r.host ?? fr.hostOf(r);
    let id: string | null = null;
    let how: Way = "new";
    const tryWay = (v: string | null | undefined, w: Way) => {
      if (!id && v) { id = v; how = w; }
    };
    tryWay(known.get(uai), "uai");
    tryWay(parent ? known.get(parent) : null, "parent_uai");
    tryWay(rors.get(rorOf(uai) ?? ""), "ror");
    tryWay(rors.get(rorOf(parent) ?? ""), "parent_ror");
    if (!id) {
      const m = matchInstitution(idx, { host, name: r.instName, city: r.city });
      // Лицеи: одинаковые названия («Lycée Marie Curie») и общие сайты сетей (ORT) — только в том же городе.
      const lycee = /^lycée/i.test(String(struct.get(uai)?.type_detablissement ?? r.instName));
      if (m && (!lycee || normName(idx.info.get(m.id)?.city ?? "") === normName(r.city ?? "-"))) tryWay(m.id, m.by);
    }
    plan.set(uai, { id, how });
    if (ctx.dryRun && ["host", "domain", "name", "ror"].includes(how)) ctx.log(`  ${how}: ${uai} ${r.instName} (${host ?? "—"}) → ${idx.info.get(id!)?.name ?? id}`);
  }
  const toCreate = [...plan.values()].filter((p) => !p.id).length;
  ctx.log(`мест обучения: ${plan.size}, найдено в каталоге: ${plan.size - toCreate}, нужно создать: ${toCreate} (${Math.round((100 * toCreate) / Math.max(1, plan.size))}%)`);
  if (plan.size && toCreate / plan.size > MAX_NEW_SHARE) throw new Error(`нужно создать ${toCreate} из ${plan.size} вузов (> 40%) — остановлено`);
  for (const p of plan.values()) if (p.id) c[`by_${p.how}` as "by_uai"]++;

  if (ctx.dryRun) {
    ctx.log("примеры:", JSON.stringify(uniqRecs.slice(0, 2).map((r) => r.row)).slice(0, 2500));
    const lv = new Map<string, number>();
    for (const r of uniqRecs) lv.set(r.row.degree_level, (lv.get(r.row.degree_level) ?? 0) + 1);
    ctx.log("уровни:", JSON.stringify(Object.fromEntries(lv)), "с платой в год:", uniqRecs.filter((r) => r.row.tuition_min != null).length);
    return c;
  }

  await ensureSource({ ...ONISEP_SOURCE });
  const released = actions.map((a) => String(a.af_date_de_modification ?? "")).filter((d) => /^\d{2}\/\d{2}\/\d{4}$/.test(d)).map((d) => d.split("/").reverse().join("-")).sort().pop() ?? null;
  const releaseId = await recordRelease(ONISEP_SOURCE.id, { version: `ideo-${ONISEP_DATASETS.actions}-${released ?? "latest"}`, released_at: released, url: onisepDownloadUrl(ONISEP_DATASETS.actions), records: uniqRecs.length });
  const runId = await startRun(ONISEP_SOURCE.id, releaseId);
  try {
    const verifiedAt = new Date().toISOString();
    const newIds: { institution_id: string; namespace: string; value: string }[] = [];
    const facts: Record<string, unknown>[] = [];
    for (const [uai, p] of plan) {
      const r = byKey.get(uai)!;
      if (!p.id) {
        const host = r.host ?? fr.hostOf(r);
        try {
          p.id = await insertInstitution({
            name: r.instName, country_code: "FR", city: r.city, website: host ? `https://${host}` : null, domains: host ? [host] : [],
            types: ["education"], source_id: ONISEP_SOURCE.id, verified_at: verifiedAt,
          });
          c.created++;
        } catch (e) {
          c.failed++;
          ctx.log("вуз не создан:", uai, String(e).slice(0, 160));
          continue;
        }
      }
      if (p.how !== "uai") newIds.push({ institution_id: p.id!, namespace: "uai", value: uai });
      // Тип и статус — только у самого места обучения (не у вуза, к которому привязали его UFR/IUT).
      const s = struct.get(uai);
      const type = etabTypeRu(s?.type_detablissement as string, s?.statut as string);
      if (type && (p.how === "uai" || p.how === "ror" || p.how === "new")) {
        facts.push({
          entity_type: "institution", entity_id: p.id, source_id: ONISEP_SOURCE.id, field: "institution_type", value: type,
          as_of: typeof s?.date_de_modification === "string" ? s.date_de_modification.split("/").reverse().join("-") : null,
          source_url: typeof s?.url_et_id_onisep === "string" ? s.url_et_id_onisep : null,
          excerpt: `${s?.type_detablissement ?? ""}; statut : ${s?.statut ?? ""}`.slice(0, 250),
          note: `Тип и статус места обучения UAI ${uai} в справочнике ONISEP «Idéo-Structures d'enseignement supérieur» (ODbL).`,
        });
      }
    }
    await addInstitutionIds(newIds);
    c.facts = await upsertFacts(facts);
    const rows = uniqRecs.flatMap((r) => {
      const id = plan.get(r.instKey)?.id;
      return id ? [{ ...r.row, institution_id: id, verified_at: verifiedAt, updated_at: verifiedAt }] : [];
    });
    // Пачками по 100 с повтором: на общей базе пачка в 500 строк упиралась в statement timeout.
    for (const part of chunked(rows, 100)) {
      for (let attempt = 1; ; attempt++) {
        try {
          c.saved += await upsertPrograms(part);
          break;
        } catch (e) {
          if (attempt >= 3) throw e;
          ctx.log(`повтор пачки (${String(e).slice(0, 80)})`);
          await new Promise((res) => setTimeout(res, 5000 * attempt));
        }
      }
      if (c.saved % 1000 === 0) ctx.log(`сохранено ${c.saved}`);
    }
    await updateReleaseCount(releaseId, rows.length);
    await finishRun(runId, c.failed ? "partial" : "ok", c);
  } catch (e) {
    await finishRun(runId, "failed", c, String(e).slice(0, 500));
    throw e;
  }
  return c;
}
