"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import * as I from "@/components/icons";
import { countryName } from "@/lib/countries";
import { FACT_FIELDS, isFactField } from "@/lib/catalogFacts";

type Row = Record<string, unknown>;
type Overview = {
  sources: Row[];
  runs: Row[];
  coverage: Row[];
  totals: Record<string, number>;
};
type Queue = { rows: Row[]; total: number; page: number; size: number; evidence: Row[]; deadlines: Row[] };
type Kind = "scholarships" | "sources" | "institutions" | "programs" | "facts" | "deadlines";
type Status = "pending" | "approved" | "flagged" | "all";

const KIND_NAME: Record<Kind, string> = { scholarships: "Стипендии", sources: "Источники", institutions: "Вузы", programs: "Программы", facts: "Факты", deadlines: "Сроки" };
// Источники записей вузов и программ — для фильтра и «одобрить всё по фильтру».
const SOURCES: Record<"institutions" | "programs" | "facts", [string, string][]> = {
  facts: [["kr_academyinfo_datagokr", "Корея: academyinfo"], ["it_ustat", "Италия: USTAT"], ["oecd_eag", "OECD"], ["official_pages", "Официальные сайты"], ["europe_universities_dataset", "Europe universities dataset"], ["brightkey", "brightkey"], ["opportunity_insights_data", "Opportunity Insights"], ["opendataset_us", "OpenDataSet"]],
  institutions: [["ror", "ROR"], ["college_scorecard", "College Scorecard"], ["parcoursup", "Parcoursup"], ["mon_master", "Mon Master"], ["cricos", "CRICOS"]],
  programs: [["parcoursup", "Parcoursup"], ["mon_master", "Mon Master"], ["cricos", "CRICOS"], ["college_scorecard", "College Scorecard"]],
};
const LEVEL_NAME = { foundation: "foundation", bachelor: "бакалавриат", master: "магистратура", phd: "докторантура", other: "другое" } as Record<string, string>;
const STATUS_NAME: Record<Status, string> = { pending: "На допроверке", approved: "Одобрено", flagged: "Есть вопросы", all: "Все" };
const RIGHT = { yes: "да", no: "нет", unknown: "?" } as Record<string, string>;
const COVER = { full: "полностью", partial: "частично", none: "нет", unknown: "неизвестно" } as Record<string, string>;
const s = (v: unknown) => (v == null || v === "" ? "—" : String(v));

// Каталог данных о вузах (миграция 0024): источники с лицензиями, запуски импорта, полнота по странам
// и очередь допроверки. Данные из проверенных источников помечены «verified», но каждая запись ждёт взгляда админа.
export default function AdminSources() {
  const [tab, setTab] = useState<"overview" | "queue">("overview");
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[30px] font-extrabold tracking-tight">Источники и допроверка</h1>
        <p className="mt-1 max-w-[820px] text-sm text-body">
          Глобальный каталог: вузы мира (ROR), статистика и стоимость вузов США (College Scorecard), программы национальных баз (Франция — Parcoursup и Mon Master, Австралия — CRICOS, США — College Scorecard), стипендии с официальных страниц.
          У каждой записи — источник, дата проверки и доказательства. Записи из проверенных источников помечены «проверено», но ждут допроверки здесь.
          Импорт — <code>scripts/ingest/run.ts</code>, отчёт об источниках — <code>docs/data-sources/SOURCE_AUDIT.md</code>.
        </p>
      </div>
      <div className="flex gap-2">
        {(["overview", "queue"] as const).map((t) => (
          <button key={t} className="chip px-4 py-2 text-sm" data-on={tab === t} onClick={() => setTab(t)}>{t === "overview" ? "Обзор" : "Допроверка"}</button>
        ))}
      </div>
      {tab === "overview" ? <OverviewTab /> : <QueueTab />}
    </div>
  );
}

function OverviewTab() {
  const [data, setData] = useState<Overview | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    fetch("/api/admin/catalog", { cache: "no-store" })
      .then(async (r) => (r.ok ? setData(await r.json()) : setErr((await r.json().catch(() => ({}))).error ?? `HTTP ${r.status}`)))
      .catch(() => setErr("Нет связи"));
  }, []);
  if (err) return <p className="rounded-xl bg-red-soft px-4 py-3 text-sm text-red">{err}</p>;
  if (!data) return <p className="text-muted">Загружаем…</p>;
  const t = data.totals;
  const tiles: [string, number, string?][] = [
    ["Вузов в каталоге", t.institutions, `на допроверке ${t.institutionsPending}, с вопросами ${t.institutionsFlagged}`],
    ["Статистика приёма", t.admissionStats, "вузов с данными о приёме"],
    ["Строк стоимости", t.costs],
    ["Стипендий", t.scholarships, `на допроверке ${t.scholarshipsPending}`],
    ["Сроков", t.deadlines],
    ["Доказательств", t.evidence, "URL + цитата"],
    ["Программ", t.programs, `Франция, Австралия, США; на допроверке ${t.programsPending ?? 0}`],
    ["Фактов", t.facts ?? 0, `о вузах и странах; на допроверке ${t.factsPending ?? 0}`],
  ];
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {tiles.map(([label, n, note]) => (
          <div key={label} className="card">
            <div className="text-xs font-bold uppercase tracking-wide text-muted">{label}</div>
            <div className="mt-1 text-2xl font-extrabold tabular-nums">{n.toLocaleString("ru-RU")}</div>
            {note && <div className="mt-1 text-xs text-muted">{note}</div>}
          </div>
        ))}
      </div>

      <section className="card space-y-3">
        <h2 className="m-0 text-lg font-extrabold">{`Источники (${data.sources.length})`}</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead className="text-xs uppercase text-muted">
              <tr><th className="py-2 pr-3">Источник</th><th className="pr-3">Статус</th><th className="pr-3">Лицензия</th><th className="pr-3" title="коммерческое / распространение / RAG / обучение">Права К/Р/RAG/О</th><th className="pr-3">Охват</th><th>Допроверка</th></tr>
            </thead>
            <tbody>
              {data.sources.map((r) => (
                <tr key={String(r.id)} className="border-t border-line align-top">
                  <td className="py-2 pr-3">
                    <b>{s(r.name)}</b>
                    <div className="text-xs text-muted">{s(r.publisher)}</div>
                    {typeof r.url === "string" && r.url && <a className="inline-flex items-center gap-1 text-xs font-semibold text-primary" href={r.url} target="_blank" rel="noreferrer">сайт <I.External size={12} /></a>}
                  </td>
                  <td className="pr-3">{s(r.status)}{r.http_status ? <span className="text-xs text-muted">{` · HTTP ${r.http_status}`}</span> : null}</td>
                  <td className="pr-3">{s(r.license)}</td>
                  <td className="pr-3 tabular-nums">{[r.commercial_use, r.redistribution, r.rag_use, r.training_use].map((x) => RIGHT[String(x)] ?? "?").join(" / ")}</td>
                  <td className="pr-3">{s(r.geography)}</td>
                  <td><ReviewBadge status={String(r.review_status)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!data.sources.length && <p className="text-sm text-muted">Реестр пуст: запустите импорт источников (scripts/ingest/run.ts sources).</p>}
      </section>

      <section className="card space-y-3">
        <h2 className="m-0 text-lg font-extrabold">Последние запуски импорта</h2>
        {data.runs.length ? (
          <ul className="space-y-2 text-sm">
            {data.runs.map((r) => (
              <li key={String(r.id)} className="rounded-xl border border-line px-3 py-2">
                <b>{s(r.source_id)}</b> · {s(r.status)} · {new Date(String(r.started_at)).toLocaleString("ru-RU")}
                <div className="break-all text-xs text-muted">{JSON.stringify(r.counters)}</div>
                {typeof r.error_summary === "string" && r.error_summary && <div className="text-xs text-red">{r.error_summary}</div>}
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted">Запусков ещё не было.</p>}
      </section>

      <section className="card space-y-3">
        <h2 className="m-0 text-lg font-extrabold">Полнота по странам</h2>
        <p className="text-sm text-muted">Сколько вузов в каталоге и у скольких есть статистика приёма и программы. Каталог организаций шире, чем проверенные требования.</p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="text-xs uppercase text-muted"><tr><th className="py-2 pr-3">Страна</th><th className="pr-3">Вузов</th><th className="pr-3">Одобрено</th><th className="pr-3">С приёмом</th><th>С программами</th></tr></thead>
            <tbody>
              {data.coverage.map((c) => (
                <tr key={String(c.country_code)} className="border-t border-line tabular-nums">
                  <td className="py-1.5 pr-3">{c.country_code === "??" ? "без страны" : countryName(String(c.country_code))}</td>
                  <td className="pr-3">{s(c.institutions)}</td>
                  <td className="pr-3">{s(c.approved)}</td>
                  <td className="pr-3">{s(c.with_admissions)}</td>
                  <td>{s(c.with_programs)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function ReviewBadge({ status }: { status: string }) {
  const cls = status === "approved" ? "bg-green-soft text-green" : status === "flagged" ? "bg-red-soft text-red" : "bg-line-3 text-body";
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${cls}`}>{STATUS_NAME[status as Status] ?? status}</span>;
}

function QueueTab() {
  const [kind, setKind] = useState<Kind>("scholarships");
  const [status, setStatus] = useState<Status>("pending");
  const [q, setQ] = useState("");
  const [country, setCountry] = useState("");
  const [source, setSource] = useState("");
  const [page, setPage] = useState(0);
  const [data, setData] = useState<Queue | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const latest = useRef("");
  const load = useCallback(async () => {
    setBusy(true);
    setErr(null);
    const sp = new URLSearchParams({ view: "queue", kind, status, page: String(page) });
    if (q.trim()) sp.set("q", q.trim());
    if (country.trim()) sp.set("country", country.trim());
    if (source && (kind === "institutions" || kind === "programs" || kind === "facts")) sp.set("source", source);
    latest.current = sp.toString();
    // Пока грузится новый фильтр, старые цифры не показываем — «одобрить всё» должно видеть то, к чему применится.
    setData(null);
    const r = await fetch(`/api/admin/catalog?${sp}`, { cache: "no-store" }).catch(() => null);
    const j = r ? await r.json().catch(() => null) : null;
    setBusy(false);
    if (!r?.ok) return setErr(j?.error ?? "Не удалось загрузить");
    // Ответ на старый запрос (вид или фильтр уже сменили) не показываем: иначе «одобрить всё» применится не к тому.
    if (sp.toString() !== latest.current) return;
    setData(j);
  }, [kind, status, page, q, country, source]);
  useEffect(() => { void load(); }, [load]);

  async function review(ids: string[], next: Exclude<Status, "all">) {
    let note: string | null = null;
    if (next === "flagged") {
      note = prompt("Что не так? (видно в админке)") ?? null;
      if (note === null) return;
    }
    const r = await fetch("/api/admin/catalog", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind, ids, status: next, note }) }).catch(() => null);
    if (!r?.ok) return setErr("Не удалось сохранить");
    void load();
  }

  /** Все записи под текущим фильтром — одним запросом (для десятков тысяч вузов и программ из проверенных источников). */
  async function reviewAll(next: Exclude<Status, "all">) {
    if (!data?.total) return;
    if (!confirm(`Поставить «${STATUS_NAME[next]}» всем ${data.total.toLocaleString("ru-RU")} записям под текущим фильтром?`)) return;
    const where = { status, ...(q.trim() ? { q: q.trim() } : {}), ...(country.trim() ? { country: country.trim() } : {}), ...(source && (kind === "institutions" || kind === "programs" || kind === "facts") ? { source } : {}) };
    const r = await fetch("/api/admin/catalog", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind, where, status: next }) }).catch(() => null);
    if (!r?.ok) return setErr("Не удалось сохранить");
    void load();
  }

  const rows = data?.rows ?? [];
  const pages = data ? Math.max(1, Math.ceil(data.total / data.size)) : 1;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {(Object.keys(KIND_NAME) as Kind[]).map((k) => (
          <button key={k} className="chip px-3 py-1.5 text-sm" data-on={kind === k} onClick={() => { setKind(k); setPage(0); setSource(""); setData(null); }}>{KIND_NAME[k]}</button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select className="input w-auto" value={status} onChange={(e) => { setStatus(e.target.value as Status); setPage(0); }} aria-label="Статус">
          {(Object.keys(STATUS_NAME) as Status[]).map((k) => <option key={k} value={k}>{STATUS_NAME[k]}</option>)}
        </select>
        <input className="input min-w-0 flex-[1_1_220px]" placeholder={kind === "deadlines" ? "id стипендии или программы" : "Поиск по названию"} value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} />
        {(kind === "institutions" || kind === "scholarships" || kind === "programs" || kind === "facts") && (
          <input className="input w-24" maxLength={2} placeholder="Страна" aria-label="Код страны" value={country} onChange={(e) => { setCountry(e.target.value.toUpperCase()); setPage(0); }} />
        )}
        {(kind === "institutions" || kind === "programs" || kind === "facts") && (
          <select className="input w-auto" value={source} onChange={(e) => { setSource(e.target.value); setPage(0); }} aria-label="Источник">
            <option value="">Все источники</option>
            {SOURCES[kind].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        )}
        {rows.length > 0 && status === "pending" && (
          <button className="btn-secondary py-2 text-sm" onClick={() => confirm(`Одобрить ${rows.length} записей на этой странице?`) && review(rows.map((r) => String(r.id)), "approved")}>Одобрить показанные</button>
        )}
        {data && data.total > rows.length && status === "pending" && (
          <button className="btn-secondary py-2 text-sm" onClick={() => reviewAll("approved")}>{`Одобрить всё по фильтру · ${data.total.toLocaleString("ru-RU")}`}</button>
        )}
      </div>
      {err && <p className="rounded-xl bg-red-soft px-4 py-3 text-sm text-red">{err}</p>}
      {busy && !data && <p className="text-muted">Загружаем…</p>}
      {data && <p className="text-sm text-muted">{`Найдено: ${data.total.toLocaleString("ru-RU")}`}</p>}

      <div className="space-y-3">
        {rows.map((r) => {
          const id = String(r.id);
          return (
            <article key={id} className="card space-y-2 text-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="m-0 text-base font-extrabold">{kind === "deadlines" ? `${s(r.entity_id)} · ${s(r.deadline_type)}` : kind === "facts" ? factTitle(r) : s(r.name)}</h3>
                  <p className="text-xs text-muted">{rowMeta(kind, r)}</p>
                </div>
                <ReviewBadge status={String(r.review_status)} />
              </div>
              <RowBody kind={kind} r={r} evidence={(data?.evidence ?? []).filter((e) => e.entity_id === id)} deadlines={(data?.deadlines ?? []).filter((d) => d.entity_id === id)} />
              {typeof r.review_note === "string" && r.review_note && <p className="rounded-lg bg-red-soft px-3 py-2 text-xs text-red">{r.review_note}</p>}
              <div className="flex flex-wrap gap-2 pt-1">
                {r.review_status !== "approved" && <button className="btn-primary py-2 text-sm" onClick={() => review([id], "approved")}><I.Check size={16} />Одобрить</button>}
                {r.review_status !== "flagged" && <button className="btn-secondary py-2 text-sm" onClick={() => review([id], "flagged")}>Есть вопросы</button>}
                {r.review_status !== "pending" && <button className="btn-secondary py-2 text-sm" onClick={() => review([id], "pending")}>Вернуть на допроверку</button>}
              </div>
            </article>
          );
        })}
        {data && !rows.length && <p className="text-sm text-muted">Здесь пусто.</p>}
      </div>
      {pages > 1 && (
        <div className="flex items-center gap-2">
          <button className="btn-secondary py-2 text-sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Назад</button>
          <span className="text-sm text-muted">{`${page + 1} из ${pages}`}</span>
          <button className="btn-secondary py-2 text-sm" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Дальше</button>
        </div>
      )}
    </div>
  );
}

function rowMeta(kind: Kind, r: Row): string {
  if (kind === "institutions") return [r.country_code ? countryName(String(r.country_code)) : null, r.city, r.ror_id ? `ROR ${r.ror_id}` : `источник ${s(r.source_id)}`].filter(Boolean).join(" · ");
  if (kind === "scholarships") return [s(r.provider), r.host_country ? countryName(String(r.host_country)) : null, (r.degree_levels as string[] | null)?.join(", ")].filter(Boolean).join(" · ");
  if (kind === "sources") return [s(r.publisher), s(r.license), `статус ${s(r.status)}`].join(" · ");
  if (kind === "facts") return [r.entity_type === "country" ? `страна: ${countryName(String(r.entity_id))}` : `вуз: ${s((r.institution as Row | null)?.name ?? r.entity_id)}`, `источник ${s(r.source_id)}`, r.as_of ? `на ${s(r.as_of)}` : null, r.verification_status !== "verified" ? "не проверено источником" : null].filter(Boolean).join(" · ");
  if (kind === "programs") return [s(r.institution_name), r.country_code ? countryName(String(r.country_code)) : null, r.city, LEVEL_NAME[String(r.degree_level)], `источник ${s(r.source_id)}`].filter(Boolean).join(" · ");
  return [r.entity_type, r.cycle, r.status, r.date_precision].filter(Boolean).join(" · ");
}

function factTitle(r: Row): string {
  const f = String(r.field);
  return isFactField(f) ? FACT_FIELDS[f].label : f;
}

function Link_({ href, children }: { href: unknown; children: React.ReactNode }) {
  if (typeof href !== "string" || !/^https?:\/\//.test(href)) return null;
  return <a className="inline-flex items-center gap-1 break-all font-semibold text-primary" href={href} target="_blank" rel="noreferrer">{children} <I.External size={12} /></a>;
}

function RowBody({ kind, r, evidence, deadlines }: { kind: Kind; r: Row; evidence: Row[]; deadlines: Row[] }) {
  if (kind === "scholarships") {
    return (
      <div className="space-y-2">
        {typeof r.summary === "string" && <p>{r.summary}</p>}
        <p>
          Узбекистан: <b>{r.uz_eligible === "yes" ? "можно" : r.uz_eligible === "no" ? "нельзя" : "неизвестно"}</b>
          {" · "}обучение: {COVER[String(r.tuition_coverage)]} · проживание: {COVER[String(r.living_coverage)]} · перелёт: {COVER[String(r.travel_coverage)]}
        </p>
        {typeof r.amount_text === "string" && <p>Сумма: {r.amount_text}</p>}
        {deadlines.length > 0 && (
          <ul className="list-disc pl-5">
            {deadlines.map((d, i) => <li key={i}>{`${s(d.cycle)} · ${s(d.deadline_type)}: ${d.opens_at ? `${d.opens_at} — ` : ""}${s(d.closes_at)} (${s(d.status)}, точность ${s(d.date_precision)})`}{d.note ? ` — ${d.note}` : ""}</li>)}
          </ul>
        )}
        {evidence.length > 0 && (
          <details>
            <summary className="cursor-pointer font-semibold">{`Доказательства (${evidence.length})`}</summary>
            <ul className="mt-2 space-y-2">
              {evidence.map((e, i) => (
                <li key={i} className="rounded-lg bg-line-3 px-3 py-2">
                  <b>{s(e.field)}</b>: {s(e.value)}
                  {typeof e.excerpt === "string" && e.excerpt && <blockquote className="mt-1 border-l-2 border-line pl-2 text-xs italic">{e.excerpt}</blockquote>}
                  <div className="text-xs"><Link_ href={e.source_url}>источник</Link_></div>
                </li>
              ))}
            </ul>
          </details>
        )}
        <div className="flex flex-wrap gap-3 text-xs"><Link_ href={r.official_url}>официальная страница</Link_><Link_ href={r.apply_url}>подача</Link_></div>
      </div>
    );
  }
  if (kind === "institutions") {
    const st = r.stats as Row | null;
    return (
      <div className="space-y-1">
        <div className="flex flex-wrap gap-3 text-xs"><Link_ href={r.website}>сайт</Link_>{r.ror_id ? <Link_ href={`https://ror.org/${r.ror_id}`}>запись ROR</Link_> : null}</div>
        {st && <p>{`Приём: ${st.acceptance_rate != null ? `${Math.round(Number(st.acceptance_rate) * 1000) / 10}%` : "—"} · SAT ${s(st.sat_25)}–${s(st.sat_75)} · студентов ${s(st.enrolled)}`}</p>}
      </div>
    );
  }
  if (kind === "facts") {
    return (
      <div className="space-y-1">
        <p><b>{`${typeof r.value === "object" ? JSON.stringify(r.value) : s(r.value)}${r.unit ? ` ${s(r.unit)}` : ""}`}</b>{r.note ? ` — ${s(r.note)}` : ""}</p>
        {typeof r.excerpt === "string" && r.excerpt && <blockquote className="border-l-2 border-line pl-2 text-xs italic">{r.excerpt}</blockquote>}
        <Link_ href={r.source_url}>источник</Link_>
      </div>
    );
  }
  if (kind === "programs") {
    const e = (r.extra ?? {}) as Row;
    const facts = [
      r.field ? `направление: ${s(r.field)}` : null,
      r.tuition_min != null ? `стоимость: ${s(r.tuition_min)} ${s(r.currency)}${r.tuition_note ? ` (${s(r.tuition_note)})` : ""}` : null,
      e.access_rate != null ? `предложение получили ${s(e.access_rate)}% кандидатов` : null,
      e.capacity != null ? `мест ${s(e.capacity)}` : null,
      e.applications != null ? `заявок ${s(e.applications)}` : null,
      e.candidates != null ? `кандидатов ${s(e.candidates)}` : null,
      e.annual_tuition != null ? `≈ ${s(e.annual_tuition)} AUD в год` : null,
      e.graduates != null ? `выпускников ${s(e.graduates)}` : null,
      r.academic_year ? `набор ${s(r.academic_year)}` : null,
    ].filter(Boolean);
    return (
      <div className="space-y-1">
        {facts.length > 0 && <p>{facts.join(" · ")}</p>}
        <Link_ href={r.official_url}>страница программы</Link_>
      </div>
    );
  }
  if (kind === "sources") {
    return (
      <div className="space-y-1">
        <p>{`Права: коммерческое ${RIGHT[String(r.commercial_use)]}, распространение ${RIGHT[String(r.redistribution)]}, RAG ${RIGHT[String(r.rag_use)]}, обучение ${RIGHT[String(r.training_use)]}`}{r.http_status ? ` · HTTP ${r.http_status}` : ""}</p>
        {typeof r.limitations === "string" && <p className="text-muted">{r.limitations}</p>}
        <Link_ href={r.url}>сайт источника</Link_>
      </div>
    );
  }
  return (
    <div className="space-y-1">
      <p>{`${r.opens_at ? `${r.opens_at} — ` : ""}${s(r.closes_at)}`}{r.note ? ` · ${r.note}` : ""}</p>
      <Link_ href={r.source_url}>источник</Link_>
    </div>
  );
}
