"use client";

import { track } from "@/lib/analytics";
import { useEffect, useMemo, useState } from "react";
import FitPills from "@/components/FitPills";
import NeedProfile from "@/components/NeedProfile";
import { ProGate } from "@/components/ProLock";
import { useCoins } from "@/lib/useCoins";
import AddUniversity, { emptyCustom } from "@/components/programs/AddUniversity";
import UniDetails from "@/components/programs/UniDetails";
import WorldCatalog from "@/components/programs/WorldCatalog";
import CatalogFacts from "@/components/programs/CatalogFacts";
import { apiFetch, usePlan } from "@/lib/auth";
import { update } from "@/lib/clientStore";
import { countryName } from "@/lib/countries";
import { t } from "@/lib/i18n/ru";
import type { ContactInfo } from "@/lib/profileSchema";
import { MAJORS } from "@/lib/profileConst";
import { evaluateProgram, FIT_LABEL_NAMES, FUNDING_LABEL_NAMES, totalCost } from "@/lib/scoring/fit";
import { matchPrograms, type MatchItem } from "@/lib/scoring/match";
import type { FitLabel, FitResult, Major, Profile, Program } from "@/lib/types";
import { useContent } from "@/lib/useContent";
import { uniCountryKey } from "@/lib/uniName";
import { combinePrograms, effectiveMine, idsOf, reconcile } from "@/lib/programMerge";
import { CHECK_DEADLINES, freshDeadline } from "@/lib/deadlines";
import { hasEnglishTrack, LANG_NAME, programLangs, programLangsLabel, type StudyLang } from "@/lib/languages";
import CompareTable from "@/components/compare/CompareTable";
import { CostDetails, CostSummary } from "@/components/programs/CostRows";
import LanguageBlock from "@/components/programs/LanguageBlock";
import RouteBlock from "@/components/programs/RouteBlock";
import { entryRoute } from "@/lib/entryRoutes";
import { useUniPool } from "@/lib/useUniPool";
import { diffMatch, snapChanged, snapOf } from "@/lib/matchDiff";
import { useProfile } from "@/lib/useProfile";
import * as I from "@/components/icons";
import EmptyState from "@/components/ui/EmptyState";
import PageHeader from "@/components/ui/PageHeader";
import ClampText from "@/components/ui/ClampText";

type Tab = "match" | "mine" | "custom" | "world";
type LabelFilter = FitLabel | "all" | "eligible";
type Where = "all" | "abroad" | "local";
/** Строка выдачи: outside — программа из списка ученика, которая не проходит общий фильтр подбора (страны или направления). */
type Row = MatchItem & { outside?: boolean };
/** По умолчанию в подборе скрыты «не соответствует», а в своих списках видно всё, что ученик добавил сам. */
const LABEL_DEFAULT: Record<Tab, LabelFilter> = { match: "eligible", mine: "all", custom: "all", world: "all" };
type Sort = "fit" | "cost" | "funding";
const ADM_ORDER: Record<FitLabel, number> = { high: 0, realistic: 1, ambitious: 2, not_eligible: 3 };
/** Надёжность оценки — целой фразой, чтобы словарь переводил её без склейки кусков. */
const CONFIDENCE_TEXT = { low: "Надёжность оценки низкая", medium: "Надёжность оценки средняя", high: "Надёжность оценки высокая" } as const;
const FUND_ORDER = { self_funded: 0, high: 1, medium: 2, low: 3, none: 4 } as const;

export default function ProgramsPage() {
  const { profile, store } = useProfile();
  const { programs } = useContent();
  const { limits, isPro } = usePlan();
  const coins = useCoins();
  const [tab, setTab] = useState<Tab>("match");
  const [q, setQ] = useState("");
  const [countries, setCountries] = useState<string[]>([]);
  const [major, setMajor] = useState<Major | null>(null);
  const [maxCost, setMaxCost] = useState<number | "">("");
  const [funding, setFunding] = useState<"any" | "full" | "some">("any");
  const [studyLang, setStudyLang] = useState<StudyLang | "any">("any");
  const [labels, setLabels] = useState<Record<Tab, LabelFilter>>(LABEL_DEFAULT);
  const label = labels[tab];
  const setLabel = (v: LabelFilter) => setLabels((x) => ({ ...x, [tab]: v }));
  const [where, setWhere] = useState<Where>("all");
  const [backupOnly, setBackupOnly] = useState(false);
  const [sort, setSort] = useState<Sort>("fit");
  const [detailId, setDetailId] = useState<string | null>(null);
  const [adding, setAdding] = useState<Program | true | null>(null);
  const [leadFor, setLeadFor] = useState<MatchItem | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  // «Ещё фильтры»: направление, стоимость, финансирование, страны (метки и «где» — быстрыми кнопками).
  const activeFilters = countries.length + (major ? 1 : 0) + (maxCost !== "" ? 1 : 0) + (funding !== "any" ? 1 : 0) + (studyLang !== "any" ? 1 : 0);

  // Свои вузы ученика; вузы из общей базы, которые он добавил в список, хранятся рядом (pooled) и в лимит не входят.
  // Один вуз — одна карточка: «Universität Vienna» (свой) и «University of Vienna» (общая база) склеиваются,
  // свой вуз остаётся и берёт у дубля недостающие данные (lib/programMerge.ts).
  const pool = useUniPool(profile?.targetCountries ?? [], profile?.major ?? "cs");
  const { custom, pooled, aliasOf } = useMemo(() => combinePrograms(programs, store?.customUnis ?? [], pool.programs), [programs, store?.customUnis, pool.programs]);
  // Фильтр направления: по умолчанию — все направления ученика, иначе одно выбранное.
  const effProfile = useMemo<Profile | null>(() => (profile ? (major ? { ...profile, major, majors: [major] } : profile) : null), [profile, major]);
  const all = useMemo(() => {
    if (!effProfile) return [];
    const m = matchPrograms(effProfile, [...programs, ...custom, ...pooled]);
    return [...m.abroad, ...m.local];
  }, [effProfile, programs, custom, pooled]);

  // Ссылка с главной (/programs?open=<id>) — сразу открыть подробности программы.
  useEffect(() => {
    const id = new URLSearchParams(location.search).get("open");
    if (id) setDetailId(id);
    // Из профориентации (/programs?major=<направление>) — подбор по этому направлению.
    const m = new URLSearchParams(location.search).get("major");
    if (m && (MAJORS as readonly string[]).includes(m)) setMajor(m as Major);
  }, []);

  // «Подбор обновился»: сравниваем метки с прошлым визитом (оценки, IELTS, страны изменились — метки тоже).
  const [changes, setChanges] = useState<ReturnType<typeof diffMatch> | null>(null);
  const fullMatch = useMemo(() => {
    if (!profile || !major) return all;
    const m = matchPrograms(profile, [...programs, ...custom, ...pooled]);
    return [...m.abroad, ...m.local];
  }, [all, major, profile, programs, custom, pooled]);
  useEffect(() => {
    if (!fullMatch.length || pool.loading) return;
    const t = setTimeout(() => {
      const prev = store?.matchSnap;
      const d = diffMatch(prev, fullMatch);
      if (d.up.length || d.down.length) setChanges(d);
      const next = snapOf(fullMatch);
      if (snapChanged(prev, next)) update(() => ({ matchSnap: next }));
    }, 800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fullMatch, pool.loading]);

  if (profile === undefined) return null;
  if (profile === null || !effProfile) return <NeedProfile text="Подбор вузов считается по твоему профилю." />;

  // «Мой список» с учётом склеенных дублей: вуз, добавленный из общей базы, остаётся в списке и под карточкой своего вуза.
  const mine = effectiveMine(store?.myPrograms ?? [], aliasOf);
  // Свои вузы и «Мой список» видны всегда: даже если вуз не по направлениям или странам ученика, оценка считается.
  const have = new Set(all.map((i) => i.program.id));
  const outside: Row[] = [...programs, ...custom, ...pooled]
    .filter((p, i, arr) => !have.has(p.id) && (p.isCustom || mine.has(p.id)) && arr.findIndex((x) => x.id === p.id) === i)
    .map((p) => ({ program: p, fit: evaluateProgram(effProfile, p), outside: true }));
  const rows: Row[] = tab === "match" ? all : [...all, ...outside];
  const tabRows = rows.filter((i) => (tab === "mine" ? mine.has(i.program.id) : tab === "custom" ? i.program.isCustom : true));
  const presentCountries = [...new Set(tabRows.map((i) => i.program.country))].sort((a, b) => countryName(a).localeCompare(countryName(b), "ru"));
  // Оценку можно открыть для любой программы: не из подбора (другие страны или направления) — считаем на месте.
  // Ссылка на скрытый дубль (?open=pool-…) открывает карточку, которая его заменила.
  const openId = detailId ? aliasOf.get(detailId) ?? detailId : null;
  const detail: Row | null = (() => {
    if (!openId) return null;
    const hit = [...all, ...outside].find((i) => i.program.id === openId);
    if (hit) return hit;
    const p = [...programs, ...custom, ...pooled].find((x) => x.id === openId);
    return p ? { program: p, fit: evaluateProgram(effProfile, p), outside: true } : null;
  })();
  const closeDetail = () => {
    setDetailId(null);
    // Убираем ?open= из адреса, чтобы карточка не открывалась снова при обновлении страницы.
    if (location.search.includes("open=")) history.replaceState(null, "", location.pathname);
  };

  // Все фильтры, кроме метки и «запасных», — чтобы быстрые кнопки показывали честные числа.
  const base = tabRows.filter((i) => {
    const p = i.program;
    if (q && !`${p.university} ${p.name} ${p.city}`.toLowerCase().includes(q.toLowerCase())) return false;
    if (countries.length && !countries.includes(p.country)) return false;
    if (where === "abroad" && p.isLocal) return false;
    if (where === "local" && !p.isLocal) return false;
    if (major && p.majors !== "any" && !p.majors.includes(major)) return false;
    // Стоимость неизвестна — под лимит не подходит: не можем обещать, что уложится.
    if (maxCost !== "" && (totalCost(p) ?? Infinity) > maxCost) return false;
    if (funding === "full" && p.funding.type !== "full") return false;
    if (funding === "some" && p.funding.type === "none") return false;
    if (studyLang !== "any" && !programLangs(p).some((t) => t.lang === studyLang)) return false;
    return true;
  });
  const byLabel = (l: LabelFilter, i: Row) => (l === "all" ? true : l === "eligible" ? i.fit.admission.label !== "not_eligible" : i.fit.admission.label === l);
  const counts = {
    eligible: base.filter((i) => byLabel("eligible", i)).length,
    all: base.length,
    high: base.filter((i) => byLabel("high", i)).length,
    realistic: base.filter((i) => byLabel("realistic", i)).length,
    ambitious: base.filter((i) => byLabel("ambitious", i)).length,
    not_eligible: base.filter((i) => byLabel("not_eligible", i)).length,
    backup: base.filter((i) => i.fit.isBackup).length,
  };
  const tabCount = (k: Tab) =>
    k === "match" ? all.filter((i) => i.fit.admission.label !== "not_eligible").length
      : k === "mine" ? [...all, ...outside].filter((i) => mine.has(i.program.id)).length
        : [...all, ...outside].filter((i) => i.program.isCustom).length;

  const filtered = base
    .filter((i) => byLabel(label, i) && (!backupOnly || i.fit.isBackup))
    .sort((a, b) =>
      sort === "cost"
        ? // Неизвестная стоимость — в конце списка.
          (totalCost(a.program) ?? Infinity) - (totalCost(b.program) ?? Infinity) || 0
        : sort === "funding"
          ? FUND_ORDER[a.fit.funding.label] - FUND_ORDER[b.fit.funding.label] || ADM_ORDER[a.fit.admission.label] - ADM_ORDER[b.fit.admission.label]
          : // Запасные варианты — страховка: в общем порядке они после программ в целевых странах.
            Number(a.fit.isBackup) - Number(b.fit.isBackup) || ADM_ORDER[a.fit.admission.label] - ADM_ORDER[b.fit.admission.label] || FUND_ORDER[a.fit.funding.label] - FUND_ORDER[b.fit.funding.label],
    );

  const hasBackup = all.some((i) => i.fit.isBackup);
  /** Добавить в «Мой список» или убрать. false — упёрлись в лимит Free. */
  const toggleMine = (id: string): boolean => {
    const on = mine.has(id);
    if (!on && mine.size >= limits.myPrograms) {
      setNote(`В Free можно держать в списке до ${limits.myPrograms} программ. В Pro — без лимита.`);
      return false;
    }
    setNote(null);
    // Убрать — вместе со скрытыми дублями этого вуза и их сохранёнными копиями.
    const group = idsOf(id, aliasOf);
    // Вуз из общей базы сохраняем копией: он нужен дорожной карте, главной и родителю, даже если база обновится.
    const fromPool = pooled.find((p) => p.id === id);
    if (!on) track("program_add", { source: fromPool ? "pool" : id.startsWith("custom-") ? "custom" : "catalog" });
    update((s) => {
      const list = s.myPrograms ?? [];
      const rest = (s.customUnis ?? []).filter((x) => !(x.pooled && group.includes(x.id)));
      return on
        ? { myPrograms: list.filter((x) => !group.includes(x)), customUnis: rest }
        : { myPrograms: [...list, id], ...(fromPool ? { customUnis: [...rest, fromPool] } : {}) };
    });
    return true;
  };
  const saveCustom = (raw: Program) => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { fresh: _f, ...p0 } = raw as Program & { fresh?: boolean };
    const stored = store?.customUnis ?? [];
    // Тот же вуз уже есть среди своих (под другим названием) — обновляем его, а не добавляем вторую копию.
    const dup = stored.some((x) => x.id === p0.id) ? undefined : custom.find((x) => uniCountryKey(x) === uniCountryKey(p0));
    const p = dup ? { ...p0, id: dup.id } : p0;
    const exists = stored.some((x) => x.id === p.id);
    if (!exists && custom.length >= limits.customUniversities) {
      setNote(`В Free можно добавить до ${limits.customUniversities} своих вузов, в Pro — до 50.`);
      setAdding(null);
      return;
    }
    update((s) => ({ customUnis: [...(s.customUnis ?? []).filter((x) => x.id !== p.id), p] }));
    setAdding(null);
    setTab("custom");
    setNote(dup ? "Этот вуз уже был в твоих вузах — обновили его данные, второй копии нет." : exists ? "Вуз обновлён, оценка пересчитана." : "Вуз добавлен и оценён по твоему профилю.");
  };
  /** «Добавить и оценить» из «Все вузы мира»: если вуз уже есть в каталоге, своих или общей базе — без второй копии. */
  const addFromWorld = (p: Program) => {
    const k = uniCountryKey(p);
    const cat = programs.find((x) => uniCountryKey(x) === k);
    if (cat) {
      setDetailId(cat.id);
      setNote("Этот вуз уже есть в каталоге UniHelper — открыли его оценку.");
      return;
    }
    const own = custom.find((x) => uniCountryKey(x) === k);
    if (own) {
      update((s) => ({ customUnis: (s.customUnis ?? []).map((x) => (x.id === own.id ? reconcile(x, p) : x)) }));
      setTab("custom");
      setNote("Этот вуз уже есть в твоих вузах — дополнили его данные, второй копии нет.");
      return;
    }
    const inPool = pooled.find((x) => uniCountryKey(x) === k);
    if (inPool) {
      if (!mine.has(inPool.id) && !toggleMine(inPool.id)) return;
      setTab("mine");
      setNote("Этот вуз уже есть в подборе из общей базы — он в «Моём списке», второй копии нет.");
      return;
    }
    saveCustom(p);
  };
  const removeCustom = (id: string) => {
    update((s) => ({ customUnis: (s.customUnis ?? []).filter((x) => x.id !== id), myPrograms: (s.myPrograms ?? []).filter((x) => x !== id) }));
    setDetailId(null);
  };
  const resetFilters = () => {
    setQ(""); setCountries([]); setMajor(null); setMaxCost(""); setFunding("any"); setStudyLang("any"); setLabels(LABEL_DEFAULT); setBackupOnly(false); setWhere("all");
  };
  const anyFilter = Boolean(q) || activeFilters > 0 || label !== LABEL_DEFAULT[tab] || backupOnly || where !== "all";
  const moreCount = activeFilters + (sort !== "fit" ? 1 : 0);
  // Быстрые фильтры меток: чипы без программ не показываем (кроме выбранного сейчас).
  const labelChips = (
    [
      ["eligible", "Подходящие", counts.eligible],
      ["high", FIT_LABEL_NAMES.high, counts.high],
      ["realistic", FIT_LABEL_NAMES.realistic, counts.realistic],
      ["ambitious", FIT_LABEL_NAMES.ambitious, counts.ambitious],
      ["not_eligible", FIT_LABEL_NAMES.not_eligible, counts.not_eligible],
      ["all", "Все", counts.all],
    ] as const
  ).filter(([k, , n]) => n > 0 || (label === k && !backupOnly));

  return (
    <div className="space-y-6">
      <PageHeader
        title={<>Программы и <span className="serif-accent text-primary">гранты</span></>}
        lead={<ClampText>Две отдельные оценки — поступление и финансирование — по каждой программе, без процентов. Каталог обновляет эксперт; свои вузы ты можешь добавить сам.</ClampText>}
      />

      {!hasBackup && (
        <p className="rounded-2xl bg-orange-soft px-5 py-3 text-sm font-semibold text-orange-ink-2">
          В подборке нет запасного варианта — программы, которая тебе подходит по требованиям и которую семья может оплатить без гранта. Посмотри вузы Узбекистана или пересмотри бюджет в профиле.
        </p>
      )}
      {note && <p className="rounded-2xl bg-primary-soft px-5 py-3 text-sm font-semibold text-primary-ink">{note}</p>}
      {changes && (
        <div className="rounded-2xl bg-green-soft px-5 py-3 text-sm text-ink" role="status">
          <div className="flex items-start justify-between gap-3">
            <b>Подбор обновился после изменений в профиле</b>
            <button className="flex h-9 w-9 flex-none items-center justify-center rounded-lg text-muted" aria-label="Скрыть" onClick={() => setChanges(null)}><I.Close size={16} /></button>
          </div>
          <ul className="mt-1 space-y-0.5">
            {[...changes.up, ...changes.down].slice(0, 4).map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-x-1.5"><span translate="no">{c.university}</span>: <span>{FIT_LABEL_NAMES[c.from]}</span> <I.ArrowRight size={14} className="flex-none" aria-hidden /> <b>{FIT_LABEL_NAMES[c.to]}</b></li>
            ))}
          </ul>
          {changes.up.length + changes.down.length > 4 && <p className="mt-1 text-muted">{`и ещё ${changes.up.length + changes.down.length - 4}`}</p>}
        </div>
      )}

      <div className="tabs-row" role="tablist">
        {(
          [
            ["match", `Подбор · ${tabCount("match")}`],
            ["mine", isPro ? `Мой список · ${tabCount("mine")}` : `Мой список · ${tabCount("mine")} из ${limits.myPrograms}`],
            ["custom", `Свои вузы · ${tabCount("custom")}`],
            ["world", "Все вузы мира · 10 000+"],
          ] as const
        ).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} className="chip whitespace-nowrap px-4 py-2.5 text-sm" data-on={tab === k} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>

      {tab === "world" ? (
        <WorldCatalog
          myCountries={profile.targetCountries}
          profile={effProfile}
          major={major ?? profile.major}
          onAdd={addFromWorld}
          onManual={(h) => setAdding({ ...emptyCustom(h.name, h.country, h.web, major ?? profile.major), fresh: true } as Program)}
          onOpen={(id) => setDetailId(id)}
        />
      ) : (
      <>
      {/* «Добавить свой вуз» — во вкладке «Свои вузы» (пустая вкладка показывает ту же кнопку в пустом состоянии). */}
      {tab === "custom" && tabRows.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-body">Вуза нет в подборе? Найди его в справочнике — стоимость и требования соберутся сами.</p>
          <button className="btn-primary py-2.5 text-sm" onClick={() => setAdding(true)}><I.Plus size={16} /> Добавить свой вуз</button>
        </div>
      )}

      <section className="card space-y-3 p-4 sm:p-5" aria-label="Фильтры">
        <input className="input" placeholder="Поиск по вузу, программе или городу" aria-label="Поиск" value={q} onChange={(e) => setQ(e.target.value)} />

        {/* Быстрые фильтры: метка поступления с числом программ и запасные варианты — одной строкой */}
        <div className="tabs-row" role="radiogroup" aria-label="Соответствие">
          {labelChips.map(([k, l, n]) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={label === k && !backupOnly}
              className="chip gap-1.5 whitespace-nowrap px-3 py-2 text-sm"
              data-on={label === k && !backupOnly}
              onClick={() => { setLabel(k); setBackupOnly(false); }}
            >
              {l} <span className="tabular-nums text-muted">{n}</span>
            </button>
          ))}
          {(counts.backup > 0 || backupOnly) && (
            <button
              type="button"
              role="radio"
              aria-checked={backupOnly}
              className="chip gap-1.5 whitespace-nowrap px-3 py-2 text-sm"
              data-on={backupOnly}
              onClick={() => setBackupOnly(!backupOnly)}
              title="Куда ты проходишь и что семья может оплатить без гранта"
            >
              Запасные <span className="tabular-nums text-muted">{counts.backup}</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl bg-line-3 p-1" role="radiogroup" aria-label="Где учиться">
            {([["all", "Везде"], ["abroad", "За рубежом"], ["local", "Узбекистан"]] as const).map(([k, l]) => (
              <button key={k} type="button" role="radio" aria-checked={where === k} onClick={() => setWhere(k)} className={`min-h-9 rounded-lg px-3 text-sm font-bold ${where === k ? "bg-primary text-white" : "text-muted"}`}>{l}</button>
            ))}
          </div>
          <button type="button" className="btn-secondary min-h-9 px-3 py-2 text-sm" aria-expanded={showFilters} onClick={() => setShowFilters(!showFilters)}>
            {moreCount ? `Ещё фильтры · ${moreCount}` : "Ещё фильтры"} {showFilters ? <I.ChevronUp size={16} /> : <I.ChevronDown size={16} />}
          </button>
          {(anyFilter || sort !== "fit") && <button type="button" className="min-h-9 px-2 text-sm font-bold text-primary" onClick={() => { resetFilters(); setSort("fit"); }}>Сбросить</button>}
        </div>

        {showFilters && (
          <div className="space-y-3 border-t border-line pt-3">
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              <select className="input" aria-label="Сортировка" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                <option value="fit">Сначала лучшее соответствие</option>
                <option value="funding">Сначала с финансированием</option>
                <option value="cost">Сначала дешевле</option>
              </select>
              <select className="input" aria-label="Направление" value={major ?? ""} onChange={(e) => setMajor((e.target.value || null) as Major | null)}>
                <option value="">Все мои направления</option>
                {MAJORS.map((m) => <option key={m} value={m}>{t.majors[m]}</option>)}
              </select>
              <input className="input" type="number" min={0} step={1000} placeholder="Макс. обучение + проживание, $/год" aria-label="Максимальная стоимость в год: обучение и проживание" value={maxCost} onChange={(e) => setMaxCost(e.target.value === "" ? "" : Number(e.target.value))} />
              <select className="input" aria-label="Финансирование" value={funding} onChange={(e) => setFunding(e.target.value as typeof funding)}>
                <option value="any">Любое финансирование</option>
                <option value="some">Есть финансирование</option>
                <option value="full">Только полный грант</option>
              </select>
              <select className="input" aria-label="Язык обучения" value={studyLang} onChange={(e) => setStudyLang(e.target.value as StudyLang | "any")}>
                <option value="any">Любой язык обучения</option>
                <option value="en">На английском</option>
                {(profile.languages ?? []).map((l) => <option key={l.lang} value={l.lang}>{`На языке: ${LANG_NAME[l.lang]}`}</option>)}
              </select>
            </div>
            {presentCountries.length > 1 && (
              <div className="flex flex-wrap items-center gap-2" aria-label="Страны">
                {presentCountries.map((c) => (
                  <button key={c} type="button" className="chip px-3 py-1.5 text-sm" data-on={countries.includes(c)} aria-pressed={countries.includes(c)} onClick={() => setCountries(countries.includes(c) ? countries.filter((x) => x !== c) : [...countries, c])}>
                    {countryName(c)}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      <p className="text-sm text-muted" role="status">
        <span>{`Найдено: ${filtered.length}`}</span>
        {tab === "match" && pooled.length > 0 && <> · <span>{`из них из общей базы вузов: ${filtered.filter((i) => i.program.pooled).length}`}</span></>}
        {tab === "match" && pool.loading && <> · <span>подгружаем вузы из общей базы…</span></>}
        {tab === "match" && !pool.loading && pool.growing && <> · <span>база по твоим странам пополняется, новые вузы появятся сами</span></>}
      </p>
      {filtered.length === 0 &&
        (tabRows.length > 0 ? (
          <EmptyState
            icon={<I.ListIcon size={20} />}
            title="Под эти фильтры ничего нет"
            text="Сними часть фильтров или поищи по-другому."
            action={<button type="button" className="btn-secondary py-2.5 text-sm" onClick={() => { resetFilters(); setSort("fit"); }}>Сбросить фильтры</button>}
          />
        ) : tab === "mine" ? (
          <EmptyState
            icon={<I.ListIcon size={20} />}
            title="В твоём списке пока пусто"
            text="Добавь программы из подбора — они появятся здесь, на главной и в дорожной карте."
            action={<button type="button" className="btn-primary py-2.5 text-sm" onClick={() => setTab("match")}>Открыть подбор</button>}
          />
        ) : tab === "custom" ? (
          <EmptyState
            icon={<I.Globe size={20} />}
            title="Своих вузов пока нет"
            text="Найди вуз в справочнике из 10 000+ вузов — данные соберутся сами."
            action={<button type="button" className="btn-primary py-2.5 text-sm" onClick={() => setAdding(true)}><I.Plus size={16} /> Добавить свой вуз</button>}
          />
        ) : (
          <EmptyState
            icon={<I.Globe size={20} />}
            title="Под твои страны и направления программ пока нет"
            text="Посмотри все вузы мира или поменяй страны в профиле."
            action={<button type="button" className="btn-primary py-2.5 text-sm" onClick={() => setTab("world")}>Все вузы мира</button>}
          />
        ))}

      {tab === "mine" && tabRows.length >= 2 && <ComparePanel rows={tabRows} />}

      <div className="grid gap-4 xl:grid-cols-2">
        {filtered.map((item) => (
          <ProgramCard key={item.program.id} item={item} outside={item.outside} inList={mine.has(item.program.id)} onToggle={() => toggleMine(item.program.id)} onOpen={() => setDetailId(item.program.id)} />
        ))}
      </div>
      </>
      )}

      {detail && (
        <Detail
          item={detail}
          profile={effProfile}
          canSeeReasons={limits.fitReasons || Boolean(coins.state?.unlocks.fitReasons.includes(detail.program.id))}
          inList={mine.has(detail.program.id)}
          onToggle={() => toggleMine(detail.program.id)}
          onClose={closeDetail}
          onLead={() => setLeadFor(detail)}
          onEdit={() => {
            setAdding(detail.program);
            setDetailId(null);
          }}
          onRemove={() => removeCustom(detail.program.id)}
        />
      )}
      {adding && (
        <AddUniversity
          major={major ?? profile.major}
          initial={adding === true ? undefined : adding}
          onSave={saveCustom}
          onClose={() => setAdding(null)}
          onOpenCatalog={(id) => {
            setAdding(null);
            setDetailId(id);
          }}
        />
      )}
      {leadFor && (
        <LeadModal item={leadFor} profile={profile} profileId={store?.profileId ?? null} contact={store?.contact ?? null} demo={Boolean(store?.demo?.active)} onClose={() => setLeadFor(null)} />
      )}
    </div>
  );
}

function ProgramCard({ item, inList, onToggle, onOpen, outside }: { item: MatchItem; inList: boolean; onToggle: () => void; onOpen: () => void; outside?: boolean }) {
  const { program: p, fit } = item;
  const grant = p.isFullGrant || p.funding.type === "full" ? "Полный грант" : p.funding.type === "partial" ? "Частичное финансирование" : "Без гранта";
  // Сроки — только действующие и с датой; прошедшие наборы («Winter 2025») не показываем как текущие.
  const fresh = freshDeadline(p.deadlineNote);
  const deadline = fresh && /\d/.test(fresh) ? fresh : null;
  // Язык обучения — в карточке, если можно учиться не только на английском (иначе он подразумевается).
  const langLine = hasEnglishTrack(p) && programLangs(p).length === 1 ? null : programLangsLabel(p);
  // «Мало данных» — только при низкой надёжности: средняя у большинства программ и не должна повторяться на каждой карточке.
  const unsure = fit.admission.confidence === "low";
  return (
    <article className="card flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <button className="min-w-0 flex-1 text-left" onClick={onOpen}>
          <h2 className="text-lg font-extrabold leading-snug hover:text-primary" translate="no">{p.university}</h2>
          <p className="text-[13px] text-muted"><span translate="no">{p.name}</span> · {countryName(p.country)}{p.city ? <>, <span translate="no">{p.city}</span></> : ""}</p>
        </button>
        {/* Плашки — отдельной строкой на телефоне, чтобы не сжимать подзаголовок в столбик. */}
        <div className="flex basis-full flex-wrap gap-1.5 empty:hidden sm:basis-auto">
          {inList && <span className="pill bg-primary-soft text-primary-ink">в моём списке</span>}
          {p.isCustom && <span className="pill bg-line-3 text-muted">{p.aiDraft ? "свой · черновик ИИ" : "свой вуз"}</span>}
          {p.pooled && <span className="pill bg-line-3 text-muted">общая база · собрано ИИ</span>}
          {p.isPartner && <span className="pill border border-line text-muted">партнёр</span>}
          {p.verifiedAt && <span className="pill bg-green-soft text-green">проверено</span>}
        </div>
      </div>
      <FitPills fit={fit}>{unsure && <span className="pill bg-line-3 text-muted" title="Подробности — в «Подробнее»">мало данных</span>}</FitPills>
      <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
        <CostSummary program={p} />
        <div><dt className="inline text-muted">Грант: </dt><dd className="inline font-semibold">{grant}</dd></div>
        {langLine && <div className="sm:col-span-2"><dt className="inline text-muted">Язык обучения: </dt><dd className="inline">{langLine}</dd></div>}
        {deadline ? (
          <div className="sm:col-span-2"><dt className="inline text-muted">Сроки: </dt><dd className="inline" translate="no">{deadline.length > 90 ? `${deadline.slice(0, 88)}…` : deadline}</dd></div>
        ) : (p.isCustom || p.pooled) && (
          <div className="sm:col-span-2"><dt className="inline text-muted">Сроки: </dt><dd className="inline">{CHECK_DEADLINES}</dd></div>
        )}
      </dl>
      {outside && <p className="rounded-xl bg-line-3 px-3 py-2 text-xs text-body">Не по твоим странам или направлениям из профиля — в подборе не показывается, но оценка посчитана.</p>}
      <div className="mt-auto flex flex-wrap gap-2 pt-1">
        <button className={inList ? "btn-secondary py-2.5 text-sm" : "btn-primary py-2.5 text-sm"} onClick={onToggle}>{inList ? "Убрать из списка" : "В мой список"}</button>
        <button className="btn-secondary py-2.5 text-sm" onClick={onOpen}>Подробнее</button>
      </div>
    </article>
  );
}

function Detail(props: {
  item: Row; profile: Profile; canSeeReasons: boolean; inList: boolean;
  onToggle: () => void; onClose: () => void; onLead: () => void; onEdit: () => void; onRemove: () => void;
}) {
  const { program: p, fit } = props.item;
  // Без английского трека IELTS и SAT не показываем как требования: экзамены программы — экзамены языка обучения.
  const english = hasEnglishTrack(p);
  const localLang = programLangs(p).find((t) => t.lang !== "en");
  const typical = [p.typical.gpa100 ? `GPA ${p.typical.gpa100}` : null, english && p.typical.ielts ? `IELTS ${p.typical.ielts}` : null, p.typical.sat ? `SAT ${p.typical.sat}` : null].filter(Boolean).join(" · ");
  const deadline = freshDeadline(p.deadlineNote);
  const [sent, setSent] = useState<string | null>(null);
  async function suggest() {
    const r = await apiFetch("/api/universities/suggest", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ program: p }) }).catch(() => null);
    setSent(r?.ok ? "Отправлено эксперту. После проверки вуз появится в общем каталоге для всех." : "Не удалось отправить. Проверь, что заполнены сайт (https://…) и страна.");
  }
  const row = (k: string, v: React.ReactNode) => (
    <div className="flex justify-between gap-4 border-t border-line-3 py-2 text-sm"><span className="text-muted">{k}</span><span className="text-right font-semibold">{v}</span></div>
  );
  const nd = "нет данных";
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[rgba(10,14,28,.5)]" onClick={props.onClose}>
      <div role="dialog" aria-modal aria-labelledby="detT" className="h-full w-full max-w-[640px] overflow-y-auto bg-surface-solid p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="detT" className="text-2xl font-extrabold">{p.university}</h2>
            <p className="text-sm text-muted">{p.name} · {countryName(p.country)}{p.city ? `, ${p.city}` : ""}</p>
          </div>
          <button className="flex h-10 w-10 flex-none items-center justify-center rounded-xl text-muted hover:bg-line-3" aria-label="Закрыть" onClick={props.onClose}><I.Close size={20} /></button>
        </div>
        <div className="mt-4"><FitPills fit={fit} /></div>
        {props.item.outside && <p className="mt-3 rounded-xl bg-line-3 px-3 py-2 text-xs text-body">Не по твоим странам или направлениям из профиля — в подборе не показывается, но оценка посчитана.</p>}

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl bg-primary-soft p-4">
            <div className="text-xs font-bold uppercase text-primary-ink">Поступление</div>
            <div className="mt-1 text-lg font-extrabold text-primary-ink">{FIT_LABEL_NAMES[fit.admission.label]}</div>
            <div className="text-xs text-body">{CONFIDENCE_TEXT[fit.admission.confidence]}</div>
          </div>
          <div className="rounded-2xl bg-orange-soft p-4">
            <div className="text-xs font-bold uppercase text-orange-ink-2">Финансирование</div>
            <div className="mt-1 text-lg font-extrabold text-orange-ink-2">{FUNDING_LABEL_NAMES[fit.funding.label]}</div>
            <div className="text-xs text-body">{p.funding.note || "—"}</div>
          </div>
        </div>

        <h3 className="mt-6 font-extrabold">Почему такая оценка и что усилить</h3>
        {props.canSeeReasons ? (
          <ul className="mt-2 list-disc space-y-1 pl-5 text-[15px] leading-relaxed">
            {[...fit.admission.reasons, ...fit.funding.reasons].map((r, i) => <li key={i}>{r}</li>)}
          </ul>
        ) : (
          <ProGate
            className="mt-2"
            title="Причины оценок — в Pro"
            text="Что именно мешает поступлению и финансированию и что усилить в первую очередь. Можно открыть для этой программы за UniCoins."
            coins="fit_reasons"
            refId={p.id}
            preview={
              <ul className="list-disc space-y-1.5 pl-5 text-[15px]">
                <li>{english || !localLang ? "IELTS на уровне типичного профиля поступивших, но ниже желательного для гранта" : `Уровень языка (${LANG_NAME[localLang.lang]}) нужно подтвердить сертификатом`}</li>
                <li>GPA выше минимального порога программы</li>
                <li>Финансирование: грант покрывает обучение, проживание — частично</li>
                <li>Сильнее всего заявку поднимут эссе и рекомендации</li>
              </ul>
            }
          />
        )}
        {fit.admission.unknown.length > 0 && <p className="mt-2 text-sm text-muted">{`Не хватает данных: ${fit.admission.unknown.join(", ")}.`}</p>}

        {!p.isLocal && entryRoute(String(p.country)) && (
          <>
            <h3 className="mt-6 font-extrabold">Путь из Узбекистана</h3>
            <div className="mt-2"><RouteBlock program={p} applicant={props.profile} /></div>
          </>
        )}

        <h3 className="mt-6 font-extrabold">Язык обучения</h3>
        <div className="mt-2"><LanguageBlock program={p} profile={props.profile} /></div>
        {!english && <p className="mt-2 text-xs text-muted">Обучения на английском здесь нет — IELTS для этой программы не нужен. Вступительные экзамены и требования страны — в блоке «Поступление» ниже, если они есть в официальных источниках.</p>}

        <h3 className="mt-6 font-extrabold">Требования</h3>
        <div className="mt-2">
          {(english || p.requirements.satRequired) && row("SAT", p.requirements.satRequired ? "обязателен" : "не обязателен / нет данных")}
          {row("Типичный профиль поступивших", typical || nd)}
          {row("Доля принятых", p.acceptanceRate != null ? `≈ ${Math.round(p.acceptanceRate * 100)}%` : nd)}
          {row("Сроки", deadline ? <span translate={p.isCustom || p.pooled ? "no" : undefined}>{deadline}</span> : CHECK_DEADLINES)}
          {row("Данные", p.verifiedAt ? `проверены ${p.verifiedAt.slice(0, 10)}` : p.pooled ? "собрано ИИ, не проверено экспертом — сверить" : p.isCustom ? (p.aiDraft ? "черновик ИИ — сверить" : "введены тобой") : "ориентировочно — сверить")}
        </div>

        <h3 className="mt-6 font-extrabold">Стоимость в год</h3>
        <div className="mt-2"><CostDetails program={p} /></div>
        <p className="mt-2 text-xs text-muted">Обучение и проживание — разные статьи: грант может покрывать только одну из них. Официальные суммы в местной валюте пересчитаны в доллары по примерному курсу.</p>

        <div className="mt-6 flex flex-wrap gap-2">
          <button className={props.inList ? "btn-secondary" : "btn-primary"} onClick={props.onToggle}>{props.inList ? "Убрать из списка" : "В мой список"}</button>
          {p.url && <a className="btn-secondary" href={p.url} target="_blank" rel="noopener noreferrer">Официальный сайт <I.External size={15} /></a>}
          {p.isLocal && !p.isCustom && <button className="btn-secondary" onClick={props.onLead}>Хочу консультацию</button>}
        </div>
        {p.isCustom && (
          <div className="mt-6 rounded-2xl border border-line p-4">
            <h3 className="font-extrabold">Свой вуз</h3>
            <p className="mt-1 text-sm text-body">Данные собраны автоматически (или введены тобой) и не проверены экспертом. Чтобы вуз появился у всех с проверенными цифрами — отправь его эксперту.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button className="btn-secondary py-2.5 text-sm" onClick={props.onEdit}>Изменить данные</button>
              <button className="btn-secondary py-2.5 text-sm" onClick={suggest}>Предложить в каталог</button>
              <button className="btn-secondary py-2.5 text-sm text-red" onClick={props.onRemove}>Удалить</button>
            </div>
            {sent && <p className="mt-2 text-sm font-semibold text-primary-ink">{sent}</p>}
          </div>
        )}

        <div className="mt-6"><CatalogFacts country={p.country} show="country" /></div>

        <h3 className="mt-8 text-xl font-extrabold">О вузе</h3>
        <div className="mt-3"><UniDetails uni={{ name: p.university, country: p.country, web: p.url }} compact /></div>
      </div>
    </div>
  );
}

function LeadModal(props: { item: MatchItem; profile: Profile; profileId: string | null; contact: ContactInfo | null; demo: boolean; onClose: () => void }) {
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const p = props.item.program;
  async function send() {
    if (!props.contact) return setState("error");
    if (props.demo) return setState("done");
    setState("sending");
    const res = await fetch("/api/leads", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ programId: p.id, profileId: props.profileId, profile: props.profile, contact: props.contact, consent: true }),
    }).catch(() => null);
    setState(res?.ok ? "done" : "error");
    if (res?.ok) track("lead_submit", { program: p.id });
  }
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-[rgba(10,14,28,.5)] p-4 sm:items-center" onClick={props.onClose}>
      <div className="w-full max-w-md space-y-4 rounded-[24px] bg-surface-solid p-6" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal aria-labelledby="leadT">
        {state === "done" ? (
          <>
            <h2 id="leadT" className="text-lg font-extrabold">Заявка отправлена</h2>
            <p className="text-sm text-body">{props.demo ? "В демо заявка не отправляется." : `Приёмная комиссия ${p.university} свяжется с тобой по телефону.`}</p>
            <button className="btn-primary w-full" onClick={props.onClose}>Готово</button>
          </>
        ) : (
          <>
            <h2 id="leadT" className="text-lg font-extrabold">Консультация в {p.university}</h2>
            <p className="text-sm text-body">Передадим вузу имя, телефон и краткий профиль. Без этой кнопки вуз твои данные не получает. Оценка и порядок в подборке от оплаты вузов не зависят.</p>
            {!props.contact && <p className="text-sm text-red">В профиле нет контактов — пройди анкету заново.</p>}
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" className="mt-1 h-4 w-4" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              <span>Согласен(на) передать мои контакты и профиль в {p.university}</span>
            </label>
            {state === "error" && <p className="text-sm text-red">Не получилось отправить. Попробуй ещё раз.</p>}
            <div className="flex gap-2">
              <button className="btn-secondary flex-1" onClick={props.onClose}>Отмена</button>
              <button className="btn-primary flex-1" disabled={!consent || state === "sending"} onClick={send}>{state === "sending" ? "Отправляем…" : "Отправить"}</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** «Сравнить» в «Моём списке»: выбрать 2–3 программы и посмотреть деньги, метки, требования и сроки рядом. */
function ComparePanel({ rows }: { rows: { program: Program; fit: FitResult }[] }) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string[]>(() => rows.slice(0, 3).map((r) => r.program.id));
  const chosen = rows.filter((r) => picked.includes(r.program.id));
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= 3 ? [...p.slice(1), id] : [...p, id]));
  if (!open)
    return (
      <button type="button" className="btn-secondary self-start" onClick={() => setOpen(true)}>
        <I.Compare size={18} /> Сравнить программы
      </button>
    );
  return (
    <section className="card space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="m-0 text-xl font-extrabold">Сравнение</h2>
        <button type="button" className="inline-flex min-h-9 items-center gap-1 text-sm font-bold text-muted" onClick={() => setOpen(false)}><I.Close size={16} /> Скрыть</button>
      </div>
      <p className="text-sm text-body">Выбери до трёх программ из своего списка.</p>
      <div className="tabs-row flex gap-2">
        {rows.map((r) => (
          <button key={r.program.id} type="button" className="chip flex-none px-3 py-2 text-sm" data-on={picked.includes(r.program.id)} aria-pressed={picked.includes(r.program.id)} onClick={() => toggle(r.program.id)}>
            <span translate="no">{r.program.university}</span>
          </button>
        ))}
      </div>
      {chosen.length >= 2 ? <CompareTable items={chosen} /> : <p className="text-sm text-muted">Отметь хотя бы две программы.</p>}
    </section>
  );
}
