import "server-only";
import type { Lang } from "@/lib/i18n/translate";
import { uniKey } from "@/lib/uniProfile";
import { altNameOf, hasFacts, KEY_FACT_FIELDS, lookupBases, nameVariants, nameWords, pickInstitution, scorecardRecord, type InstCandidate, type UniFacts, type UsControl } from "@/lib/uniFacts";
import { chunked } from "@/lib/ingest/normalize";
import { supabaseAdmin } from "./supabase";

// Факты для карточек списка «Все вузы мира»: каталог (ROR, College Scorecard) + уже собранные карточки ИИ.
// Одна страница — несколько пакетных запросов; результат держим в памяти час, чтобы листание не нагружало базу.

type Ref = { name: string; country: string; web: string | null };
type Inst = InstCandidate & {
  city: string | null;
  established: number | null;
  admission_statistics: Record<string, unknown>[] | null;
  catalog_costs: { cost_type: string; amount_min: number | string | null }[] | null;
  institution_aliases: { alias: string }[] | null;
  catalog_programs: { count: number }[] | null;
};

const TTL = 60 * 60 * 1000;
const memo = new Map<string, { at: number; f: UniFacts | null }>();
const LANGS: Lang[] = ["ru", "en", "uz"];
const keyOf = (lang: Lang, r: Ref) => `${lang}|${r.country}|${r.name}`;
const sameKey = (a: string, b: string) => nameWords(a).join(" ") === nameWords(b).join(" ");
const n = (v: unknown) => (v == null || v === "" ? null : Number.isFinite(Number(v)) ? Number(v) : null);

export async function uniFacts(refs: Ref[], lang: Lang): Promise<(UniFacts | null)[]> {
  const now = Date.now();
  const out: (UniFacts | null)[] = refs.map((r) => {
    const m = memo.get(keyOf(lang, r));
    return m && now - m.at < TTL ? m.f : null;
  });
  const todo = refs.map((r, i) => ({ r, i })).filter(({ r }) => {
    const m = memo.get(keyOf(lang, r));
    return !(m && now - m.at < TTL);
  });
  const db = supabaseAdmin();
  if (!todo.length || !db) return out;

  try {
    const bases = lookupBases(todo.map(({ r }) => r.web));
    // Точное название в базе пишется по-разному («&»/«and», «The …», «at», тире у кампуса) — ищем по вариантам,
    // и по другим названиям из реестра (сокращение «MIT», прежнее название).
    const names = [...new Set(todo.flatMap(({ r }) => nameVariants(r.name)))];
    const countries = [...new Set(todo.map(({ r }) => r.country))];
    // Одним запросом — запись каталога со статистикой, стоимостью и сокращением (вложенные таблицы по внешним ключам):
    // время уходит на сеть, а не на базу.
    const cols =
      "id, name, city, established, domains, base_domains, country_code, parent_ror, admission_statistics(acceptance_rate, sat_25, sat_75, enrolled, extra), catalog_costs(cost_type, amount_min), institution_aliases(alias), catalog_programs(count)";
    const inst = () =>
      db.from("institutions").select(cols).in("catalog_costs.cost_type", ["tuition", "total"]).eq("institution_aliases.kind", "acronym");
    const byAlias = (part: string[]) =>
      db.from("institution_aliases").select(`alias, institutions!inner(${cols})`).in("alias", part).in("institutions.country_code", countries)
        .in("institutions.catalog_costs.cost_type", ["tuition", "total"]).eq("institutions.institution_aliases.kind", "acronym").limit(200);
    const pKeys = todo.flatMap(({ r }) => LANGS.map((l) => uniKey(l, r.country, r.name)));
    const parts = chunked(names, 120); // длина адреса запроса
    const [byHost, profiles, ...byName] = await Promise.all([
      bases.length ? inst().overlaps("base_domains", bases).limit(400) : Promise.resolve({ data: [] }),
      db.from("uni_profiles").select("key, known:data->known, type:data->>type, qs:data->qsRank, tuition:data->tuitionUsd, students:data->students, summary:data->>summary").in("key", pKeys),
      ...parts.map((part) => inst().in("name", part).in("country_code", countries).limit(200)),
      ...parts.map(byAlias),
    ]);
    // Один вуз мог прийти несколькими запросами: склеиваем, сокращения и совпавшие названия из реестра — в aliases.
    const merged = new Map<string, Inst>();
    const addInst = (c: Inst, alias?: string) => {
      const prev = merged.get(c.id);
      const aliases = [...(prev?.aliases ?? []), ...(c.institution_aliases ?? []).map((x) => x.alias), ...(alias ? [alias] : [])];
      merged.set(c.id, { ...(prev ?? c), aliases: [...new Set(aliases)] });
    };
    for (const res of [byHost, ...byName]) {
      for (const row of (res.data ?? []) as unknown as (Inst & { alias?: string; institutions?: Inst })[]) {
        if (row.institutions) addInst(row.institutions, row.alias);
        else addInst(row);
      }
    }
    const cands = [...merged.values()];

    const statOf = new Map<string, Record<string, unknown>>();
    const costOf = new Map<string, { tuition?: number; total?: number }>();
    const acrOf = new Map<string, string>();
    for (const c of cands) {
      const st = c.admission_statistics?.[0];
      if (st) statOf.set(c.id, st);
      const e: { tuition?: number; total?: number } = {};
      for (const k of c.catalog_costs ?? []) {
        const v = n(k.amount_min);
        if (v != null && (k.cost_type === "tuition" || k.cost_type === "total")) e[k.cost_type] = v;
      }
      if (e.tuition != null || e.total != null) costOf.set(c.id, e);
      // Короткое латинское сокращение (MIT, KAIST), без длинных и локальных вариантов.
      const a = (c.institution_aliases ?? []).map((x) => x.alias).find((x) => /^[A-Z][A-Za-z&-]{1,9}$/.test(x));
      if (a) acrOf.set(c.id, a);
    }
    // Есть ли у записи цифры College Scorecard (строка статистики бывает пустой — у новых кампусов).
    const hasUs = (c: Inst) => {
      const s = statOf.get(c.id);
      return costOf.has(c.id) || Boolean(s && [s.acceptance_rate, s.sat_25, s.enrolled].some((v) => n(v) != null));
    };
    const hasData = (c: Inst) => hasUs(c) || Boolean(c.catalog_programs?.[0]?.count);
    const size = (c: Inst) => n(statOf.get(c.id)?.enrolled);
    const picked = todo.map(({ r }) => pickInstitution(r, cands, hasData, size));
    // Цифры США — у выбранной записи или у её дубля / главного кампуса (Rutgers University → Rutgers University-New Brunswick).
    const usRec = todo.map(({ r }, k) => scorecardRecord(r, picked[k], cands, hasUs, size));

    // Ключевые факты источников по выбранным вузам — до трёх на вуз, подтверждённые источником раньше непроверенных.
    const pickedIds = [...new Set(picked.filter(Boolean).map((p) => p!.id))];
    const keyOf2 = new Map<string, { field: string; value: unknown; unit: string | null; unverified: boolean }[]>();
    if (pickedIds.length) {
      const { data: kf } = await db.from("catalog_facts").select("entity_id, field, value, unit, verification_status").eq("entity_type", "institution").in("entity_id", pickedIds).in("field", [...KEY_FACT_FIELDS]).neq("review_status", "flagged").limit(2000);
      const rank = (f: string) => KEY_FACT_FIELDS.indexOf(f as (typeof KEY_FACT_FIELDS)[number]);
      for (const r of ((kf ?? []) as { entity_id: string; field: string; value: unknown; unit: string | null; verification_status: string }[]).sort((a, b) => rank(a.field) - rank(b.field) || Number(a.verification_status !== "verified") - Number(b.verification_status !== "verified"))) {
        const list = keyOf2.get(r.entity_id) ?? [];
        if (list.length < 3 && !list.some((x) => x.field === r.field)) list.push({ field: r.field, value: r.value, unit: r.unit, unverified: r.verification_status !== "verified" });
        keyOf2.set(r.entity_id, list);
      }
    }

    const prof = new Map(((profiles.data ?? []) as Record<string, unknown>[]).map((p) => [p.key as string, p]));

    todo.forEach(({ r, i }, k) => {
      const u = usRec[k];
      const inst = picked[k] ?? u;
      const s = u ? statOf.get(u.id) : undefined;
      const c = u ? costOf.get(u.id) : undefined;
      // Цифры другого кампуса — подписываем его название (в списке — вуз целиком).
      const campus = u && inst && u.id !== inst.id && !sameKey(u.name, r.name) ? u.name : null;
      const extra = (s?.extra ?? {}) as Record<string, unknown>;
      const p = [lang, ...LANGS.filter((l) => l !== lang)].map((l) => prof.get(uniKey(l, r.country, r.name))).find((x) => x && x.known !== false);
      const f: UniFacts = {
        instId: inst?.id ?? null,
        programs: inst?.catalog_programs?.[0]?.count || null,
        keyFacts: inst ? keyOf2.get(inst.id) ?? null : null,
        altName: campus ?? (inst ? altNameOf(r.name, inst.name) : null),
        city: inst?.city ?? null,
        founded: inst?.established ?? null,
        acronym: inst ? acrOf.get(inst.id) ?? null : null,
        us: u
          ? {
              // 0 в College Scorecard — пропуск в отчёте вуза, не «никого не приняли».
              acceptance: n(s?.acceptance_rate) || null,
              sat25: n(s?.sat_25),
              sat75: n(s?.sat_75),
              undergrads: n(s?.enrolled),
              intlShare: n(extra.intl_share),
              tuition: c?.tuition ?? null,
              total: c?.total ?? null,
              control: (extra.control as UsControl | undefined) ?? null,
              release: typeof extra.release === "string" ? extra.release : null,
              campus,
            }
          : null,
        ai: p
          ? {
              type: p.type === "public" || p.type === "private" ? p.type : null,
              qsRank: n(p.qs),
              tuitionUsd: n(p.tuition),
              students: n(p.students),
              summary: typeof p.summary === "string" && p.summary.trim() ? p.summary.trim().slice(0, 400) : null,
            }
          : null,
      };
      out[i] = hasFacts(f) ? f : null;
      memo.set(keyOf(lang, r), { at: now, f: out[i] });
    });
    if (memo.size > 20000) memo.clear();
  } catch {
    // Каталог недоступен — список работает и без фактов.
  }
  return out;
}

/** Сбросить кеш вуза, когда для него собрали новую карточку ИИ. */
export function forgetUniFacts(r: Ref) {
  for (const l of LANGS) memo.delete(keyOf(l, r));
}
