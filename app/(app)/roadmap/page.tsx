"use client";

import Link from "next/link";
import * as I from "@/components/icons";
import { refreshCoins } from "@/lib/useCoins";
import { useEffect, useMemo, useState } from "react";
import NeedProfile from "@/components/NeedProfile";
import PageHeader from "@/components/ui/PageHeader";
import { update } from "@/lib/clientStore";
import { fmtOf } from "@/lib/format";
import { TRACKS, buildRoadmap, effectiveStatus, monthLabel, type RoadmapItem, type StepStatus, type Track } from "@/lib/roadmap";
import { useContent } from "@/lib/useContent";
import { useProfile } from "@/lib/useProfile";
import ClampText from "@/components/ui/ClampText";


// Галочка — «готово»; кнопка рядом переключает «в работе».
const setStatus = (i: RoadmapItem, next: "todo" | "doing" | "done") => {
  update((s) => ({ roadmap: { ...(s.roadmap ?? {}), [i.id]: next } }));
  // Шаг выполнен — монеты начислит сервер, когда состояние уйдёт в аккаунт (~2 с).
  if (next === "done") setTimeout(() => refreshCoins(), 3500);
};

export default function RoadmapPage() {
  const { profile, store } = useProfile();
  const { programs } = useContent();
  const [title, setTitle] = useState("");
  const [track, setTrack] = useState<Track>("activities");
  const [month, setMonth] = useState("");
  // Вид на компьютере: список по месяцам (по умолчанию — читается легче) или шкала-таблица с дорожками. Запоминаем.
  const [view, setView] = useState<"list" | "table">("list");
  useEffect(() => {
    try { if (localStorage.getItem("uh-roadmap-view") === "table") setView("table"); } catch {}
  }, []);
  const pickView = (v: "list" | "table") => {
    setView(v);
    try { localStorage.setItem("uh-roadmap-view", v); } catch {}
  };

  const items: RoadmapItem[] = useMemo(() => {
    if (!profile) return [];
    const auto = buildRoadmap(profile, store?.myPrograms ?? [], new Date(), [...programs, ...(store?.customUnis ?? [])]);
    const manual = (store?.customSteps ?? []).map((c) => ({ id: c.id, title: c.title, track: c.track as Track, due: c.month, estimated: false, source: "manual" as const }));
    return [...auto, ...manual].sort((a, b) => a.due.localeCompare(b.due));
  }, [profile, store, programs]);

  if (profile === undefined) return null;
  if (profile === null) return <NeedProfile text="Дорожная карта строится из класса, целей и силы профиля." />;

  const months = [...new Set(items.map((i) => i.due))];
  const status = (i: RoadmapItem) => effectiveStatus(i, store?.roadmap?.[i.id]);
  const toggle = setStatus;
  const doneCount = items.filter((i) => status(i) === "done").length;

  function addStep() {
    if (!title.trim() || !month) return;
    update((s) => ({ customSteps: [...(s.customSteps ?? []), { id: `c-${Date.now()}`, title: title.trim().slice(0, 120), month: `${month}-01`, track }] }));
    setTitle("");
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="План до поступления"
        lead={<ClampText>Строится из твоего класса, целей и силы профиля по шаблонам эксперта. Сроки заявок — ориентировочно, по прошлому году: сверяй на официальных сайтах.</ClampText>}
        actions={
          <div className="flex items-center gap-3 rounded-2xl bg-green-soft px-4 py-2.5 text-green" role="status">
            <I.Check size={18} />
            <span className="text-sm font-extrabold">{`Готово: ${fmtOf(doneCount, items.length)}`}</span>
          </div>
        }
      />

      <div className="hidden justify-end md:flex">
        <div className="tabs-row" role="tablist" aria-label="Вид плана">
          {([["list", "Список"], ["table", "Шкала"]] as const).map(([v, label]) => (
            <button key={v} role="tab" aria-selected={view === v} onClick={() => pickView(v)} className={`min-h-9 rounded-xl px-3.5 text-sm font-bold ${view === v ? "bg-primary text-white" : "border border-line bg-surface text-ink hover:border-primary-mid"}`}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Десктоп, вид «Шкала»: таблица по месяцам с 4 дорожками */}
      <div className={`relative hidden ${view === "table" ? "md:block" : ""}`}>
      <section className="overflow-x-auto rounded-[24px] border border-line bg-surface" aria-label="Дорожная карта по месяцам">
        <div className="grid min-w-max" style={{ gridTemplateColumns: `140px repeat(${months.length}, 220px)` }}>
          <div className="sticky left-0 z-10 border-b border-r border-line bg-surface" />
          {months.map((m) => (
            <div key={m} className="border-b border-line px-4 py-3 text-sm font-extrabold">{monthLabel(m)}</div>
          ))}
          {TRACKS.map((t) => (
            <Lane key={t.id} label={t.label} months={months} items={items.filter((i) => i.track === t.id)} status={status} toggle={toggle} />
          ))}
        </div>
      </section>
      {/* Подсказка, что таблицу можно листать вбок */}
      {months.length > 4 && <div className="pointer-events-none absolute inset-y-px right-px w-16 rounded-r-[24px] bg-gradient-to-l from-surface-solid to-transparent" aria-hidden />}
      </div>

      {/* Список по месяцам: на телефоне всегда, на компьютере — в две колонки, если выбран «Список» */}
      <section className={`space-y-4 ${view === "table" ? "md:hidden" : "md:grid md:grid-cols-2 md:items-start md:gap-4 md:space-y-0"}`}>
        {months.map((m) => (
          <div key={m} className="card p-5">
            <h2 className="text-lg font-extrabold">{monthLabel(m)}</h2>
            <div className="mt-3 space-y-2.5">
              {items.filter((i) => i.due === m).map((i) => (
                <StepCard key={i.id} i={i} st={status(i)} toggle={toggle} showTrack />
              ))}
            </div>
          </div>
        ))}
      </section>

      <section className="card">
        <h2 className="m-0 text-xl font-extrabold">Добавить свой шаг</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_160px_160px_auto]">
          <label className="sr-only" htmlFor="st-title">Название шага</label>
          <input id="st-title" className="input" placeholder="Например: подготовить проект к конкурсу" value={title} onChange={(e) => setTitle(e.target.value)} />
          <label className="sr-only" htmlFor="st-track">Дорожка</label>
          <select id="st-track" className="input" value={track} onChange={(e) => setTrack(e.target.value as Track)}>
            {TRACKS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
          <label className="sr-only" htmlFor="st-month">Месяц</label>
          <input id="st-month" className="input" type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
          <button className="btn-primary" onClick={addStep} disabled={!title.trim() || !month}>Добавить</button>
        </div>
        <p className="mt-3 text-xs text-muted">Напоминания о просроченных шагах и шагах на ближайшие 7 дней приходят в Telegram — <Link href="/profile" className="font-bold text-primary">подключи бота в профиле</Link>.</p>
      </section>
    </div>
  );
}

function Lane(props: { label: string; months: string[]; items: RoadmapItem[]; status: (i: RoadmapItem) => StepStatus; toggle: typeof setStatus }) {
  return (
    <>
      <div className="sticky left-0 z-10 border-b border-r border-line bg-surface px-4 py-4 text-sm font-extrabold text-ink-2">{props.label}</div>
      {props.months.map((m) => (
        <div key={m} className="flex flex-col gap-2 border-b border-line-3 p-2.5">
          {props.items.filter((i) => i.due === m).map((i) => (
            <StepCard key={i.id} i={i} st={props.status(i)} toggle={props.toggle} />
          ))}
        </div>
      ))}
    </>
  );
}

function StepCard({ i, st, toggle, showTrack }: { i: RoadmapItem; st: StepStatus; toggle: typeof setStatus; showTrack?: boolean }) {
  const done = st === "done";
  return (
    <div className={`rounded-2xl border p-3 ${done ? "border-line bg-line-3" : st === "overdue" ? "border-orange/40 bg-surface" : "border-line bg-surface"}`}>
      <label className="flex cursor-pointer items-start gap-2.5">
        <input type="checkbox" className="mt-0.5 h-5 w-5 flex-none accent-[var(--pri)]" checked={done} onChange={() => toggle(i, done ? "todo" : "done")} aria-label={`Готово: ${i.title}`} />
        <span className={`text-sm font-bold leading-snug ${done ? "text-muted line-through" : ""}`}>{i.title}</span>
      </label>
      <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-[30px]">
        {!done && (
          <button
            type="button"
            onClick={() => toggle(i, st === "doing" ? "todo" : "doing")}
            className={`pill min-h-8 border px-3 ${st === "doing" ? "border-primary-mid bg-primary-soft text-primary-ink" : st === "overdue" ? "border-orange/40 bg-orange-soft text-orange-ink-2" : "border-line bg-surface text-ink-2"}`}
            aria-pressed={st === "doing"}
          >
            {st === "doing" ? "в работе" : st === "overdue" ? "просрочено · начать" : "начать"}
          </button>
        )}
        {done && <span className="pill bg-green-soft text-green">готово</span>}
        {i.estimated && <span className="pill bg-line-3 text-muted">ориентировочно</span>}
        {i.source === "manual" && <span className="pill bg-line-3 text-muted">мой шаг</span>}
        {showTrack && <span className="pill bg-line-3 text-muted">{TRACKS.find((t) => t.id === i.track)?.label}</span>}
      </div>
      {i.link && (
        <Link href={i.link} className="ml-[30px] mt-1 inline-flex min-h-9 items-center gap-1 text-xs font-extrabold text-primary">Перейти <I.ChevronRight size={14} /></Link>
      )}
    </div>
  );
}
