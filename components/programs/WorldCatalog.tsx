"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as I from "@/components/icons";
import UniDetails, { loadUniProfileRetry, useUniProfile } from "@/components/programs/UniDetails";
import FitPills from "@/components/FitPills";
import { evaluateProgram } from "@/lib/scoring/fit";
import EmptyState from "@/components/ui/EmptyState";
import { fmtOf } from "@/lib/format";
import { countryName } from "@/lib/countries";
import type { Major, Profile, Program } from "@/lib/types";
import { programFromProfile } from "@/lib/uniProfile";
import { withOfficialFacts, type UniFacts } from "@/lib/uniFacts";
import { useLang } from "@/lib/i18n/lang";
import { OfficialFacts, UniFactChips, UniMeta } from "@/components/programs/UniFacts";
import CatalogPrograms from "@/components/programs/CatalogPrograms";
import CatalogFacts from "@/components/programs/CatalogFacts";

type Hit = { name: string; country: string; web: string | null; programId: string | null; programName?: string; facts?: UniFacts | null };
type Res = { items: Hit[]; total: number; page: number; pages: number; totalWorld: number; facets?: { country: string; count: number }[] };

/**
 * «Все вузы мира»: 10 000+ вузов из открытого справочника. Карточку вуза и данные для оценки собирает
 * система (общий кеш, ИИ один раз для всех) — ученик ничего не заполняет. Ручная форма — только если данных нет.
 */
export default function WorldCatalog(props: {
  myCountries?: string[];
  /** Профиль для оценки прямо в «Подробнее» — без добавления вуза в подборку. */
  profile: Profile;
  major: Major;
  onAdd: (p: Program) => void;
  onManual: (h: Hit) => void;
  onOpen: (programId: string) => void;
}) {
  const [adding, setAdding] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [open, setOpen] = useState<Hit | null>(null);
  const [q, setQ] = useState("");
  const [country, setCountry] = useState("");
  const [page, setPage] = useState(1);
  const [res, setRes] = useState<Res | null>(null);
  const [facets, setFacets] = useState<Res["facets"]>();
  const [loading, setLoading] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const lang = useLang();

  useEffect(() => {
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      const sp = new URLSearchParams({ q, country, page: String(page), lang, ...(facets ? {} : { facets: "1" }) });
      const r = await fetch(`/api/universities/browse?${sp}`, { signal: ctrl.signal }).catch(() => null);
      if (r?.ok) {
        const j = (await r.json()) as Res;
        setRes(j);
        if (j.facets) setFacets(j.facets);
      }
      setLoading(false);
    }, q ? 250 : 0);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
    // facets загружаем один раз
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, country, page, lang]);

  const keyOf = (h: Hit) => `${h.country}:${h.name}`;
  async function add(h: Hit) {
    setAdding(keyOf(h));
    setFailed(null);
    const r = await loadUniProfileRetry({ name: h.name, country: h.country, web: h.web });
    setAdding(null);
    if ("error" in r) return setFailed(keyOf(h));
    setOpen(null);
    // Официальные цифры (США) важнее черновика ИИ — оценку по-прежнему считает код подбора.
    props.onAdd(withOfficialFacts(programFromProfile({ name: h.name, country: h.country, web: h.web }, r.profile, props.major), h.facts));
  }

  const go = (p: number) => {
    setPage(p);
    top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <section className="space-y-4" ref={top}>
      <div className="card space-y-3 p-5">
        <div className="grid gap-3 md:grid-cols-[1.6fr_1fr]">
          <input className="input" placeholder="Название вуза: Seoul, Budapest, Technical…" aria-label="Поиск вуза" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
          <select className="input" aria-label="Страна" value={country} onChange={(e) => { setCountry(e.target.value); setPage(1); }}>
            <option value="">Все страны</option>
            {(facets ?? []).map((f) => (
              <option key={f.country} value={f.country}>{countryName(f.country)} ({f.count})</option>
            ))}
          </select>
        </div>
        {(props.myCountries ?? []).length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted">Твои страны:</span>
            {props.myCountries!.map((c) => (
              <button key={c} className="chip min-h-9 px-3 py-1 text-sm" data-on={country === c} onClick={() => { setCountry(country === c ? "" : c); setPage(1); }}>{countryName(c)}</button>
            ))}
          </div>
        )}
        <p className="text-xs text-muted">
          Город и год основания — из открытого реестра вузов, у вузов США — официальная статистика приёма и стоимости. Нажми «Подробнее» — UniHelper соберёт полную карточку: рейтинги, требования, стипендии и сроки. «Добавить и оценить» — вуз попадёт в подборку с оценкой по твоему профилю, заполнять ничего не нужно.
        </p>
      </div>

      <div className="flex items-center justify-between text-sm text-muted">
        <span>{res ? `Найдено: ${res.total.toLocaleString("ru-RU")} из ${res.totalWorld.toLocaleString("ru-RU")}` : "Загружаем…"}</span>
        {loading && <span>обновляем…</span>}
      </div>

      <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
        {res?.items.map((h) => (
          <article key={`${h.name}-${h.country}`} className="card flex flex-col gap-2 p-4">
            <div>
              <div className="font-extrabold leading-snug">
                <span translate="no">{h.name}</span>
                {h.facts?.acronym && !h.name.includes(h.facts.acronym) && <span className="ml-1.5 font-bold text-muted" translate="no">{h.facts.acronym}</span>}
              </div>
              <UniMeta country={h.country} facts={h.facts} />
            </div>
            <UniFactChips facts={h.facts} />
            {h.facts?.programs ? (
              h.programId ? (
                <p className="text-xs font-semibold text-body">{`Программ в официальных базах: ${h.facts.programs.toLocaleString("ru-RU")}`}</p>
              ) : (
                <button type="button" className="inline-flex min-h-9 items-center gap-1 self-start text-left text-xs font-bold text-primary" onClick={() => setOpen(h)}>
                  {`Программ в официальных базах: ${h.facts.programs.toLocaleString("ru-RU")}`} <I.ChevronRight size={14} />
                </button>
              )
            ) : null}
            {h.web && (
              <a href={h.web} target="_blank" rel="noopener noreferrer nofollow" className="flex min-w-0 items-center gap-1 text-xs font-bold text-primary">
                <span className="truncate">{h.web.replace(/^https?:\/\//, "").replace(/\/$/, "")}</span> <I.External size={12} className="flex-none" />
              </a>
            )}
            <div className="mt-auto flex flex-wrap gap-2 pt-2">
              {h.programId ? (
                <button className="btn-secondary w-full py-2 text-sm" onClick={() => props.onOpen(h.programId!)}>
                  <I.Check size={15} /> Есть в каталоге — открыть оценку
                </button>
              ) : (
                <>
                  <button className="btn-secondary flex-1 py-2 text-sm" onClick={() => setOpen(h)}>Подробнее</button>
                  <button className="btn-primary flex-1 py-2 text-sm" disabled={adding === keyOf(h)} onClick={() => add(h)}>
                    {adding === keyOf(h) ? "Собираем данные…" : "Добавить и оценить"}
                  </button>
                </>
              )}
              {failed === keyOf(h) && (
                <p className="w-full text-xs text-muted">
                  Не удалось собрать данные автоматически. <button className="inline-flex min-h-9 items-center font-bold text-primary" onClick={() => props.onManual(h)}>Заполнить вручную</button>
                </p>
              )}
            </div>
          </article>
        ))}
      </div>
      {res && res.total === 0 && (
        <EmptyState
          icon={<I.Globe size={20} />}
          title="Ничего не нашли"
          text="Попробуй другое написание или убери фильтр страны."
          action={country ? <button className="btn-secondary py-2.5 text-sm" onClick={() => { setCountry(""); setPage(1); }}>Все страны</button> : undefined}
        />
      )}

      {open && (
        <div className="fixed inset-0 z-50 flex justify-end bg-[rgba(10,14,28,.5)]" onClick={() => setOpen(null)}>
          <div role="dialog" aria-modal aria-labelledby="uniT" className="h-full w-full max-w-[640px] overflow-y-auto bg-surface-solid p-5 shadow-2xl sm:p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="uniT" className="text-2xl font-extrabold leading-tight" translate="no">{open.name}</h2>
                <UniMeta country={open.country} facts={open.facts} />
              </div>
              <button className="flex h-10 w-10 flex-none items-center justify-center rounded-xl text-muted hover:bg-line-3" aria-label="Закрыть" onClick={() => setOpen(null)}><I.Close size={20} /></button>
            </div>
            <div className="sticky top-0 z-10 -mx-5 mt-4 border-b border-line bg-surface-solid px-5 py-3 sm:-mx-6 sm:px-6">
              <button className="btn-primary w-full" disabled={adding === keyOf(open)} onClick={() => add(open)}>
                {adding === keyOf(open) ? "Добавляем…" : "Добавить в подборку и оценить"}
              </button>
            </div>
            <div className="mt-4 space-y-5">
              <QuickFit hit={open} profile={props.profile} major={props.major} />
              <OfficialFacts country={open.country} facts={open.facts} />
              <CatalogFacts instId={open.facts?.instId ?? null} country={open.country} />
              {open.facts?.instId && open.facts.programs ? <CatalogPrograms instId={open.facts.instId} total={open.facts.programs} /> : null}
              <UniDetails uni={{ name: open.name, country: open.country, web: open.web }} countryFacts={false} />
            </div>
          </div>
        </div>
      )}

      {res && res.pages > 1 && (
        <nav className="flex flex-wrap items-center justify-center gap-2" aria-label="Страницы">
          <button className="btn-secondary px-3 py-2 text-sm" disabled={res.page <= 1} onClick={() => go(res.page - 1)}><I.ChevronLeft size={16} /> Назад</button>
          <span className="text-sm tabular-nums text-muted">{`Страница ${fmtOf(res.page, res.pages)}`}</span>
          <button className="btn-secondary px-3 py-2 text-sm" disabled={res.page >= res.pages} onClick={() => go(res.page + 1)}>Дальше <I.ChevronRight size={16} /></button>
        </nav>
      )}
    </section>
  );
}

/**
 * Оценка любого вуза из справочника по профилю ученика — сразу в «Подробнее», без добавления в подборку и без лимита своих вузов.
 * Метки ставит код подбора (evaluateProgram) по карточке вуза; у вузов США — по официальной статистике.
 */
function QuickFit({ hit, profile, major }: { hit: Hit; profile: Profile; major: Major }) {
  const ref = useMemo(() => ({ name: hit.name, country: hit.country, web: hit.web }), [hit.name, hit.country, hit.web]);
  const { data } = useUniProfile(ref);
  const fit = useMemo(() => (data ? evaluateProgram(profile, withOfficialFacts(programFromProfile(ref, data.profile, major), hit.facts)) : null), [data, profile, major, ref, hit.facts]);
  if (!fit) return null;
  return (
    <section className="rounded-2xl border border-line p-4" aria-label="Оценка по твоему профилю">
      <h3 className="font-extrabold">Оценка по твоему профилю</h3>
      <div className="mt-2"><FitPills fit={fit} /></div>
      <p className="mt-2 text-xs text-muted">
        {hit.facts?.us
          ? "Считает UniHelper по официальной статистике США и карточке вуза, собранной ИИ, — сверь цифры на сайте. Причины и что усилить — после «Добавить в подборку»."
          : "Считает UniHelper по карточке вуза, собранной ИИ, — сверь цифры на сайте. Причины и что усилить — после «Добавить в подборку»."}
      </p>
    </section>
  );
}
