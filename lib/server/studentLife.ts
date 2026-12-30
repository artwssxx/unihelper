import "server-only";
import { KNOWLEDGE_FILES } from "@/data/knowledge";
import cfAmericas from "@/data/catalog/country_facts/americas.json";
import cfAsia from "@/data/catalog/country_facts/asia.json";
import cfEurope from "@/data/catalog/country_facts/europe.json";
import cfEurope2 from "@/data/catalog/country_facts/europe2.json";
import cfWorld2 from "@/data/catalog/country_facts/world2.json";
import { countryName } from "@/lib/countries";
import type { Lang } from "@/lib/i18n/translate";
import { cleanLife, hostLabel, officialLife, type OfficialLife, type SourceFact, type StudentLifeAi } from "@/lib/studentLife";
import { StudentLifeSchema } from "@/lib/studentLifeSchema";
import { uniKey, type UniRef } from "@/lib/uniProfile";
import { llm } from "./llm";
import { LANG_RULE } from "./replyLang";
import { supabaseAdmin } from "./supabase";
import { uniFacts } from "./uniFacts";

// «Студенческая жизнь» вуза: официальные факты (каталог данных, факты стран, база знаний) и часть, собранная ИИ
// один раз на вуз и язык (кеш uni_student_life, миграция 0054). Пока таблицы нет — кеш только в памяти, всё работает.

const UNI_FIELDS = ["dorm_share", "students_total", "students_undergrad", "students_intl", "intl_share", "students_per_staff"];
const COUNTRY_FIELDS = ["living_cost_month", "work_rights", "post_study_work"];
const COLS = "field, value, unit, as_of, source_id, source_url, note, verification_status, data_sources(name)";

type Row = { field: string; value: unknown; unit: string | null; as_of: string | null; source_id: string; source_url: string | null; note: string | null; verification_status: string; data_sources: { name?: string } | { name?: string }[] | null };
const toSource = (r: Row): SourceFact => {
  const src = Array.isArray(r.data_sources) ? r.data_sources[0] : r.data_sources;
  return { field: r.field, value: r.value, unit: r.unit, as_of: r.as_of, source_url: r.source_url, source_name: src?.name ?? r.source_id, note: r.note, unverified: r.verification_status !== "verified" };
};

/** Факты стран из файлов исследования — если каталог в базе недоступен (те же данные импортирует country_facts). */
type CountryFile = { country: string; field: string; value: unknown; unit?: string | null; as_of?: string | null; source_url: string; note?: string | null };
const COUNTRY_FILES = [...cfAmericas, ...cfAsia, ...cfEurope, ...cfEurope2, ...cfWorld2] as unknown as CountryFile[];
function countryFromFiles(country: string): SourceFact[] {
  return COUNTRY_FILES.filter((f) => f.country === country && COUNTRY_FIELDS.includes(f.field)).map((f) => ({
    field: f.field, value: f.value, unit: f.unit ?? null, as_of: f.as_of ?? null, source_url: f.source_url, source_name: hostLabel(f.source_url), note: f.note ?? null, unverified: false,
  }));
}
const RESEARCH = Object.values(KNOWLEDGE_FILES).flat();

/** Официальная часть: факты о вузе (по записи каталога, найденной как для списка «Все вузы мира») и о стране. */
export async function studentLifeOfficial(ref: UniRef, lang: Lang): Promise<OfficialLife> {
  const country = ref.country.toUpperCase();
  const [facts] = await uniFacts([ref], lang).catch(() => [null]);
  const db = supabaseAdmin();
  let inst: SourceFact[] = [];
  let ctry: SourceFact[] | null = null;
  if (db) {
    const q = (type: "institution" | "country", id: string, fields: string[]) =>
      db.from("catalog_facts").select(COLS).eq("entity_type", type).eq("entity_id", id).in("field", fields).neq("review_status", "flagged").limit(60);
    const [i, c] = await Promise.all([facts?.instId ? q("institution", facts.instId, UNI_FIELDS) : null, q("country", country, COUNTRY_FIELDS)]);
    inst = ((i?.data ?? []) as unknown as Row[]).map(toSource);
    ctry = c.error ? null : ((c.data ?? []) as unknown as Row[]).map(toSource);
  }
  return officialLife({
    country,
    city: facts?.city ?? null,
    us: facts?.us ? { undergrads: facts.us.undergrads, intlShare: facts.us.intlShare, release: facts.us.release } : null,
    inst,
    countryFacts: ctry?.length ? ctry : countryFromFiles(country),
    knowledge: RESEARCH,
  });
}

const SYSTEM = `Ты рассказываешь о студенческой жизни в университете школьникам из Узбекистана, которые думают поступать туда на бакалавриат.
Правила:
- Только то, в чём уверен. Не знаешь — пустой список или null. Не выдумывай названия клубов, общежитий и организаций: конкретное название — только если уверен, что оно существует; иначе пиши вид («клуб программистов», «ассоциация иностранных студентов»).
- НИКАКИХ ЧИСЕЛ: ни цен, ни сумм, ни процентов, ни часов, ни температур, ни расстояний, ни дат, ни количеств. Цифры ученик видит только из официальных источников рядом с твоим текстом.
- housing — варианты жилья (общежитие вуза, комната в квартире, семья и т. п.) и как их обычно ищут.
- campus — 2–3 предложения: какой это кампус и город для студента, транспорт, чем заняться.
- clubs — студенческие клубы и организации.
- climate — коротко о климате и что взять из одежды.
- safety — практичные советы по безопасности в этом городе.
- community — есть ли в этом вузе или городе студенты из Узбекистана и Центральной Азии, землячество или диаспора. Только если знаешь это конкретно; общие догадки («учатся студенты из разных стран») не пиши — тогда null.
- work — какую подработку обычно находят студенты (виды работы). Правила работы для иностранцев не пересказывай — они есть в официальных данных.
- Без markdown и ссылок. Это черновик: ученик сверит важное на сайте вуза.`;

const TTL = 24 * 3600_000;
const memo = new Map<string, { at: number; life: StudentLifeAi; updatedAt: string }>();
type AiResult = { life: StudentLifeAi; cached: boolean; updatedAt: string } | { error: "login_required" | "ai_unavailable" | "unknown" };

/** Часть ИИ: общий кеш (uni_student_life), иначе — ИИ один раз для всех. Ошибки базы (таблицы ещё нет) не мешают. */
export async function studentLifeAi(ref: UniRef, lang: Lang, canGenerate: boolean): Promise<AiResult> {
  const key = uniKey(lang, ref.country, ref.name);
  const m = memo.get(key);
  if (m && Date.now() - m.at < TTL) return { life: m.life, cached: true, updatedAt: m.updatedAt };
  const db = supabaseAdmin();
  if (db) {
    const { data, error } = await db.from("uni_student_life").select("data, updated_at").eq("key", key).maybeSingle();
    const life = !error && data ? cleanLife(data.data) : null;
    if (life) {
      memo.set(key, { at: Date.now(), life, updatedAt: data!.updated_at });
      return { life, cached: true, updatedAt: data!.updated_at };
    }
  }
  if (!canGenerate) return { error: "login_required" };
  const model = llm();
  if (!model) return { error: "ai_unavailable" };
  const [facts] = await uniFacts([ref], lang).catch(() => [null]);
  let raw: unknown;
  try {
    raw = await model.json({
      tier: "smart",
      schema: StudentLifeSchema,
      timeoutMs: 45_000,
      maxTokens: 2500,
      system: `${SYSTEM}\n- ${LANG_RULE[lang]}`,
      user: `Вуз: ${ref.name}\nСтрана: ${countryName(ref.country)} (${ref.country.toUpperCase()})\nГород по официальному реестру: ${facts?.city ?? "неизвестен"}\nСайт: ${ref.web ?? "неизвестен"}`,
    });
  } catch (e) {
    console.error("[student life]", (e as Error).message);
    return { error: "ai_unavailable" };
  }
  const life = cleanLife(raw);
  if (!life) return { error: "unknown" };
  const updatedAt = new Date().toISOString();
  memo.set(key, { at: Date.now(), life, updatedAt });
  if (memo.size > 2000) memo.clear();
  if (db) {
    const { error } = await db.from("uni_student_life").upsert({ key, name: ref.name, country: ref.country.toUpperCase(), lang, data: life, updated_at: updatedAt });
    if (error && !/uni_student_life/.test(error.message)) console.error("[student life cache]", error.message);
  }
  return { life, cached: false, updatedAt };
}
