"use client";

import { useEffect, useState } from "react";
import * as I from "@/components/icons";
import { FR_APPLY_NOTE } from "@/lib/ingest/programs";

// Программы вуза из национальных баз (официальные данные, без ИИ): Франция — Parcoursup и Mon Master,
// Австралия — CRICOS (стоимость для иностранцев), США — College Scorecard по направлениям.

type Prog = {
  tuition_note?: string | null;
  id: string;
  name: string;
  degree_level: "foundation" | "bachelor" | "master" | "phd" | "other";
  field: string | null;
  city: string | null;
  duration_months: number | null;
  study_mode: string | null;
  official_url: string | null;
  tuition_min: number | null;
  tuition_max: number | null;
  currency: string | null;
  academic_year: string | null;
  source_id: string;
  extra: Record<string, unknown>;
  /** Источник из реестра (для подписи, если нет своей). */
  data_sources?: { name: string; license: string | null } | { name: string; license: string | null }[] | null;
};
type Res = { items: Prog[]; total: number; page: number; levels: Record<string, number> };

const LEVEL: Record<Prog["degree_level"], string> = { foundation: "Foundation", bachelor: "Бакалавриат", master: "Магистратура", phd: "Докторантура", other: "Другое" };
const SOURCE: Record<string, string> = {
  parcoursup: "Parcoursup, Минобрнауки Франции (Licence Ouverte 2.0)",
  mon_master: "Mon Master, Минобрнауки Франции (Licence Ouverte 2.0)",
  cricos: "CRICOS, Australian Government Department of Education (CC BY 2.5 AU); стоимость — для иностранных студентов, в австралийских долларах",
  college_scorecard: "College Scorecard, Минобразования США",
  uzbmb_otm: "Агентство по оценке знаний и навыков Узбекистана (my.uzbmb.uz)",
  nl_duo: "DUO, Open onderwijsdata (CC BY 4.0)",
  pl_radon: "RAD-on / POL-on, Министерство науки и высшего образования Польши",
  studyinfo: "Opintopolku (Studyinfo), Национальное агентство образования Финляндии",
  es_ruct: "RUCT, QEDU и SIIU, Министерство науки, инноваций и университетов Испании",
  onisep: "Onisep, Idéo (ODbL)",
  eacea_erasmus_mundus_catalogue: "Каталог Erasmus Mundus, EACEA (© European Union, CC BY 4.0)",
  se_susa_navet: "Skolverket, Susa-navet (CC0)",
  no_dbh: "HK-dir, DBH-data (NLOD 2.0)",
  pt_infocursos: "DGEEC, Infocursos",
  epvo: "ЕПВО, Министерство науки и высшего образования Казахстана",
  kg_edugate: "EduGate, Министерство образования и науки Кыргызстана",
  tj_ntc: "Национальный центр тестирования Таджикистана (ntc.tj)",
};
/** Подпись источника: своя или из реестра источников (название и лицензия). */
const sourceLabel = (p: Prog) => {
  if (SOURCE[p.source_id]) return SOURCE[p.source_id];
  const ds = Array.isArray(p.data_sources) ? p.data_sources[0] : p.data_sources;
  return ds?.name ? `${ds.name}${ds.license ? ` (${ds.license})` : ""}` : p.source_id;
};
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const fmt = (v: number) => Math.round(v).toLocaleString("ru-RU");

/** Цифры программы — только из источника, у каждого источника свои. */
function statsOf(p: Prog): { k: string; v: string }[] {
  const e = p.extra ?? {};
  const out: { k: string; v: string }[] = [];
  const add = (k: string, v: string | null) => v && out.push({ k, v });
  if (p.source_id === "parcoursup") {
    const rate = num(e.access_rate);
    add("Предложение получили", rate != null ? `${Math.round(rate)}% кандидатов` : null);
    add("Мест", num(e.capacity) != null ? fmt(num(e.capacity)!) : null);
    add("Заявок", num(e.applications) != null ? fmt(num(e.applications)!) : null);
  } else if (p.source_id === "mon_master") {
    add("Мест", num(e.capacity) != null ? fmt(num(e.capacity)!) : null);
    add("Кандидатов", num(e.candidates) != null ? fmt(num(e.candidates)!) : null);
    add("Предложений", num(e.offers) != null ? fmt(num(e.offers)!) : null);
  } else if (p.source_id === "cricos") {
    add("Обучение", num(e.annual_tuition) != null ? `≈ A$${fmt(num(e.annual_tuition)!)} в год` : null);
    add("Весь курс", p.tuition_min != null ? `A$${fmt(p.tuition_min)}` : null);
  } else if (p.source_id === "college_scorecard") {
    add("Выпускников за год", num(e.graduates) ? fmt(num(e.graduates)!) : null);
    add("Медианный доход через год", num(e.median_earnings_1y) != null ? `$${fmt(num(e.median_earnings_1y)!)}` : null);
  }
  // Приём в странах СНГ и Центральной Азии (квоты, проходные баллы, контракт) — общие поля extra для любых источников.
  if (num(e.quota_grant) != null) add("Грантовых мест", fmt(num(e.quota_grant)!));
  if (num(e.quota_contract) != null) add("Контрактных мест", fmt(num(e.quota_contract)!));
  if (num(e.quota_total) != null && num(e.quota_grant) == null) add("План приёма", fmt(num(e.quota_total)!));
  if (num(e.passing_score_grant) != null) add("Проходной балл (грант)", String(num(e.passing_score_grant)));
  if (num(e.passing_score_contract) != null) add("Проходной балл (контракт)", String(num(e.passing_score_contract)));
  if (num(e.applicants) != null && p.source_id !== "parcoursup") add("Заявлений", fmt(num(e.applicants)!));
  if (num(e.admitted) != null && p.source_id !== "parcoursup") add("Зачислено", fmt(num(e.admitted)!));
  if (num(e.applicants_foreign_degree) != null) add("Заявлений с зарубежным дипломом", fmt(num(e.applicants_foreign_degree)!));
  if (num(e.admitted_foreign_degree) != null) add("Зачислено с зарубежным дипломом", fmt(num(e.admitted_foreign_degree)!));
  const studentsN = num(e.students) ?? num(e.students_enrolled);
  if (studentsN != null) add("Студентов", fmt(studentsN));
  if (e.international === true) add("Программа", "международная");
  if (num(e.cutoff_score) != null) add(p.source_id === "es_ruct" ? "Проходная оценка (из 14)" : p.source_id === "no_dbh" ? "Проходной балл (Samordna opptak)" : "Проходная оценка", `${String(num(e.cutoff_score)).replace(".", ",")}${num(e.cutoff_year) ? ` (${num(e.cutoff_year)})` : ""}`);
  if (num(e.scholarship_percent) != null) add("Стипендия вуза", `до ${num(e.scholarship_percent)}% платы`);
  // Период платы — из источника: «за год» только если источник так говорит (иначе — «Плата» и пояснение источника).
  if (p.source_id !== "cricos" && p.tuition_min != null && p.currency) {
    const yearly = !p.tuition_note || (!/не подписан|не указан|not stated/i.test(p.tuition_note) && /год|year/i.test(p.tuition_note));
    add(yearly ? "Плата за год" : "Плата", `${fmt(p.tuition_min)}${p.tuition_max && p.tuition_max !== p.tuition_min ? `–${fmt(p.tuition_max)}` : ""} ${p.currency}`);
  }
  if (typeof e.entrance === "string" && e.entrance) add("Вступительные", e.entrance.length > 40 ? `${e.entrance.slice(0, 38)}…` : e.entrance);
  if (p.source_id === "eacea_erasmus_mundus_catalogue") {
    const countries = Array.isArray(e.consortium_countries) ? e.consortium_countries.length : 0;
    if (countries) add("Стран в консорциуме", String(countries));
    add("Стипендия", "Erasmus Mundus — не у всех программ, сверь на сайте");
  }
  if (p.source_id === "onisep") {
    if (typeof e.certification_ru === "string" && e.certification_ru) add("Диплом", e.certification_ru.length > 40 ? `${e.certification_ru.slice(0, 38)}…` : e.certification_ru);
    if (num(e.cost_total_max) != null && p.tuition_min == null) add("Весь цикл", `до ${fmt(num(e.cost_total_max)!)} EUR`);
  }
  if (typeof e.application_deadline === "string" && /^\d{4}-\d{2}-\d{2}/.test(e.application_deadline)) add("Подача до", new Date(e.application_deadline).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Tashkent" }));
  if (num(e.avg_entry_grade) != null) add("Средний балл поступивших (из 20)", String(num(e.avg_entry_grade)).replace(".", ","));
  if (num(e.completion_on_time) != null && num(e.completion_on_time)! <= 1) add("Заканчивают вовремя", `${Math.round(num(e.completion_on_time)! * 100)}%`);
  if (typeof e.extra_exam === "string" && e.extra_exam) add("Доп. экзамен", e.extra_exam.length > 40 ? `${e.extra_exam.slice(0, 38)}…` : e.extra_exam);
  if (p.duration_months) add("Длительность", `${p.duration_months} мес.`);
  return out;
}

export default function CatalogPrograms({ instId, total }: { instId: string; total: number }) {
  const [level, setLevel] = useState("");
  const [q, setQ] = useState("");
  const [items, setItems] = useState<Prog[]>([]);
  const [res, setRes] = useState<Res | null>(null);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      const sp = new URLSearchParams({ id: instId, page: String(page), ...(level ? { level } : {}), ...(q.trim() ? { q: q.trim() } : {}) });
      const r = await fetch(`/api/universities/programs?${sp}`, { signal: ctrl.signal }).catch(() => null);
      if (r?.ok) {
        const j = (await r.json()) as Res;
        setRes(j);
        setItems((prev) => (page === 0 ? j.items : [...prev, ...j.items]));
      }
      setLoading(false);
    }, q ? 250 : 0);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [instId, level, q, page]);

  const levels = Object.entries(res?.levels ?? {}) as [Prog["degree_level"], number][];
  const sources = [...new Map(items.map((p) => [p.source_id, sourceLabel(p)])).entries()];
  const pick = (l: string) => {
    setLevel(l);
    setPage(0);
  };

  return (
    <section className="rounded-2xl border border-line p-4" aria-label="Программы — официальные данные">
      <h3 className="font-extrabold">{`Программы — официальные данные · ${fmt(total)}`}</h3>
      {levels.length > 1 && (
        <div className="tabs-row mt-3" role="radiogroup" aria-label="Уровень">
          <button type="button" role="radio" aria-checked={!level} className="chip whitespace-nowrap px-3 py-1.5 text-sm" data-on={!level} onClick={() => pick("")}>
            Все <span className="tabular-nums text-muted">{fmt(total)}</span>
          </button>
          {levels.map(([l, n]) => (
            <button key={l} type="button" role="radio" aria-checked={level === l} className="chip whitespace-nowrap px-3 py-1.5 text-sm" data-on={level === l} onClick={() => pick(l)}>
              {LEVEL[l]} <span className="tabular-nums text-muted">{fmt(n)}</span>
            </button>
          ))}
        </div>
      )}
      {total > 8 && (
        <input className="input mt-3" placeholder="Поиск программы: computer, économie, nursing…" aria-label="Поиск программы" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} />
      )}
      <ul className="mt-3 divide-y divide-line-3">
        {items.map((p) => {
          const stats = statsOf(p);
          return (
            <li key={p.id} className="py-2.5">
              <div className="font-semibold leading-snug" translate="no">{p.name}</div>
              <div className="mt-0.5 flex flex-wrap gap-x-1.5 text-xs text-muted">
                <span>{LEVEL[p.degree_level]}</span>
                {p.field && <><span aria-hidden>·</span><span>{p.field}</span></>}
                {p.city && <><span aria-hidden>·</span><span translate="no">{p.city}</span></>}
                {p.academic_year && <><span aria-hidden>·</span><span>набор <span translate="no">{p.academic_year}</span></span></>}
              </div>
              {stats.length > 0 && (
                <ul className="mt-1.5 flex flex-wrap gap-1.5">
                  {stats.map((s) => (
                    <li key={s.k} className="rounded-lg bg-line-3 px-2 py-1 text-xs">
                      <span className="text-muted">{s.k} </span>
                      <b className="tabular-nums">{s.v}</b>
                    </li>
                  ))}
                </ul>
              )}
              {p.tuition_note && p.tuition_min != null && (/не подписан|не указан/i.test(p.tuition_note) || !/год|year/i.test(p.tuition_note)) && <p className="mt-1 text-xs text-muted">{p.tuition_note}</p>}
              {p.official_url && (
                <a href={p.official_url} target="_blank" rel="noopener noreferrer nofollow" className="mt-1 inline-flex min-h-9 items-center gap-1 text-xs font-bold text-primary">
                  Страница программы <I.External size={12} />
                </a>
              )}
            </li>
          );
        })}
      </ul>
      {!loading && res && res.total === 0 && <p className="py-2 text-sm text-muted">Под этот поиск программ нет.</p>}
      {res && items.length < res.total && (
        <button type="button" className="btn-secondary mt-2 w-full py-2 text-sm" disabled={loading} onClick={() => setPage(page + 1)}>
          {loading ? "Загружаем…" : `Показать ещё (${fmt(res.total - items.length)})`}
        </button>
      )}
      {loading && !items.length && <p className="py-2 text-sm text-muted" role="status">Загружаем программы…</p>}
      <div className="mt-3 space-y-1 text-xs text-muted">
        {sources.map(([id, label]) => <p key={id}><span>Источник: </span><span translate={SOURCE[id] ? undefined : "no"}>{label}</span></p>)}
        {items.some((p) => p.source_id === "parcoursup" || p.source_id === "mon_master") && <p>{FR_APPLY_NOTE}</p>}
        {items.some((p) => p.source_id === "parcoursup") && <p>«Предложение получили» — доля кандидатов основной фазы, которым программа предложила место; это не шанс поступления.</p>}
      </div>
    </section>
  );
}
