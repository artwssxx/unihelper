"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import FoxMascot from "@/components/brand/FoxMascot";
import CareerHint from "@/components/career/CareerHint";
import GpaCard from "@/components/diary/GpaCard";
import TodayLessons from "@/components/diary/TodayLessons";
import DailyCard from "@/components/daily/DailyCard";
import TodayStudy from "@/components/timer/TodayStudy";
import FitPills from "@/components/FitPills";
import MockTrend from "@/components/MockTrend";
import NeedProfile from "@/components/NeedProfile";
import StrengthCard from "@/components/StrengthCard";
import * as I from "@/components/icons";
import DateBadge from "@/components/ui/DateBadge";
import EmptyState from "@/components/ui/EmptyState";
import PageHeader from "@/components/ui/PageHeader";
import { update } from "@/lib/clientStore";
import { buildRoadmap, effectiveStatus } from "@/lib/roadmap";
import { countryName } from "@/lib/countries";
import { matchPrograms } from "@/lib/scoring/match";
import { scoreProfile } from "@/lib/scoring/strength";
import { lessonsForDomainsIn, useContent } from "@/lib/useContent";
import { useProfile } from "@/lib/useProfile";
import { useUniPool } from "@/lib/useUniPool";
import { combinePrograms, effectiveMine } from "@/lib/programMerge";
import { diffMatch } from "@/lib/matchDiff";
import { whatChanged, type Change } from "@/lib/whatChanged";
import { eventFormat, hasDate, upcoming as upcomingEvents } from "@/lib/content/events";

export default function Dashboard() {
  const { profile, store } = useProfile();
  const { programs: PROGRAMS, events: EVENTS, lessons: LESSONS } = useContent();
  // Подбор = каталог + свои вузы + общая база по странам ученика (как на странице «Программы»).
  const pool = useUniPool(profile?.targetCountries ?? [], profile?.major ?? "cs");
  const data = useMemo(() => {
    if (!profile || !store) return null;
    const strength = scoreProfile(profile);
    // Один вуз — одна карточка (свой вуз и тот же вуз из общей базы склеиваются), как на странице «Программы».
    const { custom, pooled, aliasOf } = combinePrograms(PROGRAMS, store.customUnis ?? [], pool.programs);
    const candidates = [...PROGRAMS, ...custom, ...pooled];
    const match = matchPrograms(profile, candidates);
    const all = [...match.abroad, ...match.local];
    const myIds = [...effectiveMine(store.myPrograms ?? [], aliasOf)];
    const mine = myIds.map((id) => all.find((i) => i.program.id === id)).filter(Boolean) as typeof all;
    // Нет своего списка — показываем по одной: реалистичная за рубежом, амбициозная, запасной вариант.
    const picks = mine.length
      ? mine.slice(0, 3)
      : [match.abroad.find((i) => i.fit.admission.label === "realistic"), match.abroad.find((i) => i.fit.admission.label === "ambitious"), all.find((i) => i.fit.isBackup)].filter(Boolean) as typeof all;
    const roadmap = buildRoadmap(profile, myIds, new Date(), candidates);
    const steps = roadmap
      .map((i) => ({ i, st: effectiveStatus(i, store.roadmap?.[i.id]) }))
      .filter((x) => x.st !== "done")
      .slice(0, 4);
    const thisMonth = new Date().toISOString().slice(0, 7);
    const weekCount = roadmap.filter((i) => i.due.startsWith(thisMonth) && effectiveStatus(i, store.roadmap?.[i.id]) !== "done").length;
    const myEvents = Object.entries(store.events ?? {}).filter(([, r]) => r.status !== "cancelled").map(([id]) => EVENTS.find((e) => e.id === id)).filter(Boolean);
    const live = new Set(upcomingEvents(EVENTS).map((e) => e.id));
    const upcoming = (myEvents.some((e) => live.has(e!.id)) ? myEvents.filter((e) => live.has(e!.id)) : EVENTS.filter((e) => e.registrationMode === "unihelper" && live.has(e.id))).slice(0, 2);
    const lastMock = [...(store.mocks ?? [])].filter((m) => m.status === "completed").sort((a, b) => b.finishedAt.localeCompare(a.finishedAt))[0];
    const weak = lastMock?.weakDomains?.[0];
    const matchDiff = diffMatch(store.matchSnap, all);
    return { matchDiff, strength, picks, steps, weekCount, upcoming, myEventIds: new Set(myEvents.map((e) => e!.id)), weak, lessons: weak ? lessonsForDomainsIn(LESSONS, [weak], 1) : [] };
  }, [profile, store, PROGRAMS, EVENTS, LESSONS, pool.programs]);

  // История силы профиля: запоминаем новое значение, чтобы показать рост «+N с даты».
  const hist = store?.strengthHistory ?? [];
  const cur = data?.strength.score;
  const lastSaved = hist[hist.length - 1];
  const prevStrength = lastSaved && cur != null && lastSaved.score !== cur ? lastSaved : hist.length > 1 ? hist[hist.length - 2] : null;
  useEffect(() => {
    if (cur == null || store?.demo?.active || lastSaved?.score === cur) return;
    update((st) => ({ strengthHistory: [...(st.strengthHistory ?? []), { score: cur, at: new Date().toISOString() }].slice(-30) }));
  }, [cur, lastSaved?.score, store?.demo?.active]);

  // «Что изменилось с прошлого входа»: момент прошлого визита запоминаем один раз и обновляем через пару секунд.
  const [since, setSince] = useState<string | null | undefined>(undefined);
  const saved = useRef(false);
  useEffect(() => {
    if (store && since === undefined) setSince(store.dashSeenAt ?? null);
  }, [store, since]);
  useEffect(() => {
    if (since === undefined || saved.current || store?.demo?.active) return;
    saved.current = true;
    const t = setTimeout(() => update(() => ({ dashSeenAt: new Date().toISOString() })), 2000);
    return () => clearTimeout(t);
  }, [since, store?.demo?.active]);
  const changes = useMemo(
    () => (since === undefined || !data ? [] : whatChanged({ since, strengthHistory: store?.strengthHistory, currentScore: data.strength.score, mocks: store?.mocks, speaking: store?.speaking, diarySubjects: store?.diary?.subjects, match: data.matchDiff })),
    // История силы меняется на этом же визите — считаем по состоянию на открытие главной.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [since, data],
  );

  if (profile === undefined) return null;
  if (profile === null || !data) return <NeedProfile />;

  const first = store?.contact?.fullName?.split(/\s+/)[0];
  const today = new Date().toLocaleDateString("ru-RU", { weekday: "long", day: "numeric", month: "long" });
  const hour = new Date().getHours();
  const hello = hour < 5 ? "Доброй ночи" : hour < 12 ? "Доброе утро" : hour < 18 ? "Добрый день" : "Добрый вечер";
  const top = data.steps[0]?.i;

  return (
    <div>
      <section className="flex flex-wrap gap-6">
        <div className="min-w-0 flex-[1_1_300px] pt-2">
          <PageHeader
            eyebrow={<span className="uppercase">{today}</span>}
            title={<>{hello}{first ? <>, <span translate="no">{first}</span></> : null}!</>}
            lead={
              <span className="block max-w-[420px]">
                {data.weekCount > 0 ? <span>{`В этом месяце шагов по плану: ${data.weekCount}.`}</span> : <span>На этот месяц шагов по плану нет.</span>}
                {top ? <> <span>{`Самый важный — «${top.title}».`}</span></> : null}
              </span>
            }
          />
          <div className="mt-5 flex flex-wrap gap-2.5">
            <Link href={top?.link ?? "/mocks"} className="btn-primary">{top?.link === "/mocks" ? "Начать мок" : "Сделать шаг"}</Link>
            <Link href="/roadmap" className="btn-secondary">Открыть план</Link>
          </div>
          <TodayStudy className="mt-4" />
          <GpaCard className="mt-5 max-w-[520px]" />
        </div>
        <StrengthCard s={data.strength} prev={prevStrength} className="flex-[1.4_1_460px]" />
      </section>

      {changes.length > 0 && <WhatChanged changes={changes} />}
      <CareerHint profile={profile} career={store?.career} />
      <DailyCard className="mt-6" />

      <section className="mt-6 grid items-start gap-5 [grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr))]">
        <div className="card min-w-0 xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="m-0 text-xl font-extrabold">Мои программы</h2>
            <Link href="/programs" className="inline-flex min-h-9 items-center gap-1 text-sm font-bold text-primary">Подобрать ещё <I.ChevronRight size={16} /></Link>
          </div>
          <div className="mt-3 flex flex-col">
            {data.picks.length === 0 && (
              <EmptyState
                icon={<I.ListIcon size={20} />}
                title="Нет программ под выбранные страны"
                text="Добавь страны в профиле или посмотри все вузы мира в подборе."
                action={<Link href="/programs" className="btn-secondary py-2.5 text-sm">Открыть подбор</Link>}
              />
            )}
            {data.picks.map((i) => (
              <Link key={i.program.id} href={`/programs?open=${encodeURIComponent(i.program.id)}`} className="group flex items-center gap-3 border-t border-line-3 py-3.5 first:border-t-0">
                <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-extrabold group-hover:text-primary" translate="no">{i.program.university}</div>
                    <div className="mt-0.5 text-[13px] text-muted">{countryName(i.program.country)} · <span translate="no">{i.program.name}</span></div>
                  </div>
                  <FitPills fit={i.fit} />
                </div>
                <I.ChevronRight size={18} className="flex-none text-muted" />
              </Link>
            ))}
          </div>
        </div>

        <div className="card">
          <h2 className="m-0 text-xl font-extrabold">Следующие шаги</h2>
          <div className="mt-4 flex flex-col gap-3.5">
            {data.steps.map(({ i, st }) => (
              <label key={i.id} className="flex items-start gap-3">
                <input
                  type="checkbox"
                  className="mt-0.5 h-5 w-5 flex-none accent-[var(--pri)]"
                  checked={false}
                  onChange={() => update((s) => ({ roadmap: { ...(s.roadmap ?? {}), [i.id]: "done" } }))}
                />
                <span>
                  <span className="font-bold">{i.title}</span>
                  <br />
                  <span className={`text-[13px] ${st === "overdue" ? "font-bold text-orange-ink" : "text-muted"}`}>
                    {st === "overdue" ? "просрочено" : `срок — ${new Date(i.due).toLocaleDateString("ru-RU", { month: "long" })}`}
                    {i.estimated ? " · ориентировочно" : ""}
                  </span>
                </span>
              </label>
            ))}
            {data.steps.length === 0 && <p className="text-sm text-muted">Все шаги выполнены. Новые появятся в плане ближе к срокам.</p>}
          </div>
        </div>

        <div className="card">
          <div className="flex items-center justify-between">
            <h2 className="m-0 text-xl font-extrabold">SAT по мокам</h2>
            <span className="pill bg-line-3 text-muted">примерно</span>
          </div>
          <MockTrend history={store?.mocks ?? []} compact />
          {data.weak && (
            <p className="mt-3 flex flex-wrap items-center gap-x-2 text-[13px] text-muted">
              <span>{`Слабая тема: ${data.weak}`}</span>
              {data.lessons[0] && <Link href={`/lessons/${data.lessons[0].id}`} className="inline-flex min-h-9 items-center gap-1 font-bold text-primary">Урок по теме <I.ChevronRight size={14} /></Link>}
            </p>
          )}
        </div>

        <div className="card">
          <div className="flex items-center justify-between">
            <h2 className="m-0 text-xl font-extrabold">Ивенты</h2>
            <Link href="/events" className="inline-flex min-h-9 items-center gap-1 text-sm font-bold text-primary">Все <I.ChevronRight size={16} /></Link>
          </div>
          <div className="mt-3 flex flex-col gap-1">
            {data.upcoming.length === 0 && <p className="text-sm text-muted">Ближайших ивентов пока нет.</p>}
            {data.upcoming.map((e) => (
              <Link key={e!.id} href={`/events#${e!.id}`} className="group -mx-2 flex items-center gap-3.5 rounded-2xl px-2 py-1.5 hover:bg-line-3">
                <DateBadge date={hasDate(e!) ? new Date(e!.startsAt) : null} end={e!.endDate ? new Date(`${e!.endDate}T12:00:00+05:00`) : null} tone={eventFormat(e!) === "offline" ? "primary" : "orange"} />
                <div className="min-w-0 flex-1">
                  <div className="font-bold group-hover:text-primary" translate="no">{e!.title}</div>
                  <div className="text-[13px] text-muted">
                    <span translate="no">{e!.location}</span> ·{" "}
                    {data.myEventIds.has(e!.id) ? <span className="font-bold text-green">ты записан(а)</span> : <span>{`мест осталось: ${Math.max(0, e!.capacity - e!.registered)}`}</span>}
                  </div>
                </div>
                <I.ChevronRight size={18} className="flex-none text-muted" />
              </Link>
            ))}
          </div>
        </div>

        <div className="advisor-hero relative overflow-hidden rounded-[24px] p-6 text-white">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="m-0 text-xl font-extrabold">Юни — ИИ-советник</h2>
              <p className="mb-4 mt-2.5 text-sm leading-relaxed text-navy-text">Спроси про программы, гранты или эссе — отвечаю с учётом твоего профиля.</p>
            </div>
            <FoxMascot variant="solo" className="fx-on-dark -mb-3 -mt-2 h-auto w-[96px] flex-none" />
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={`/assistant?q=${encodeURIComponent("Хватит ли мне IELTS 6,5?")}`} className="inline-flex min-h-9 items-center rounded-full border border-navy-line bg-navy-2 px-3 py-2 text-[13px] font-semibold">Хватит ли мне IELTS 6,5?</Link>
            <Link href="/essays" className="inline-flex min-h-9 items-center rounded-full border border-navy-line bg-navy-2 px-3 py-2 text-[13px] font-semibold">Проверь моё эссе</Link>
          </div>
        </div>
      </section>
      <TodayLessons />
    </div>
  );
}

/** С прошлого визита: только факты из аккаунта (сила профиля, моки, отметки дневника, сдвиги подбора). */
function WhatChanged({ changes }: { changes: Change[] }) {
  const row = (c: Change): { href: string; text: string; icon: React.ReactNode } => {
    if (c.kind === "strength")
      return { href: "/profile", icon: <I.Chart size={18} />, text: c.to > c.from ? `Сила профиля выросла с ${c.from} до ${c.to} из 100` : `Сила профиля изменилась с ${c.from} до ${c.to} из 100` };
    if (c.kind === "mocks") return { href: "/mocks", icon: <I.Timer size={18} />, text: `Новых моков: ${c.count}` };
    if (c.kind === "marks") return { href: "/diary", icon: <I.Book size={18} />, text: `Новых отметок в дневнике: ${c.count}` };
    const parts = [c.up.length ? `поднялись: ${c.up.length}` : null, c.down.length ? `опустились: ${c.down.length}` : null].filter(Boolean).join(", ");
    return { href: "/programs", icon: <I.ListIcon size={18} />, text: `Подбор обновился — программы ${parts}` };
  };
  return (
    <section className="card mt-6">
      <h2 className="m-0 text-lg font-extrabold">С прошлого визита</h2>
      <ul className="mt-2 divide-y divide-line-3">
        {changes.map((c) => {
          const r = row(c);
          return (
            <li key={c.kind}>
              <Link href={r.href} className="flex min-h-[48px] items-center gap-3 py-2.5">
                <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-primary-soft text-primary">{r.icon}</span>
                <span className="min-w-0 flex-1 text-[15px] font-semibold">{r.text}</span>
                {c.kind === "marks" && c.subjects.length > 0 && <span className="hidden text-sm text-muted sm:inline" translate="no">{c.subjects.join(", ")}</span>}
                <I.ChevronRight size={18} className="flex-none text-muted" />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
