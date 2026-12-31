"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import * as I from "@/components/icons";
import { activeClocks, clockRunning, delegationById, type ChairActionBody, type ChairSession } from "@/lib/munChair";
import JournalTab from "./JournalTab";
import MotionsTab from "./MotionsTab";
import NowPanel, { TimerFace, modeTitle } from "./NowPanel";
import RollCallTab, { QuorumStrip } from "./RollCallTab";
import SpeakersTab from "./SpeakersTab";
import StatsTab from "./StatsTab";
import VotingTab from "./VotingTab";
import { useEndSignal, unlockSound } from "./sound";
import { Btn, Field, Panel, Seg, inputCls, soft } from "./ui";
import { chairUid, useChairSession, useNow, type SyncState } from "./useChairSession";

// Пульт чеира: на ноутбуке — две колонки (таймер и «сейчас» слева, вкладки справа), на телефоне — «сейчас»
// сверху, вкладки ниже и нижняя панель с таймером, когда «сейчас» ушло за экран.
// Пробел — старт/пауза, N — следующий оратор (вне полей ввода).

const TABS = [
  { id: "roll", label: "Перекличка" },
  { id: "speakers", label: "Спикеры" },
  { id: "motions", label: "Моушены" },
  { id: "voting", label: "Голосование" },
  { id: "log", label: "Журнал" },
  { id: "stats", label: "Статистика" },
] as const;
type TabId = (typeof TABS)[number]["id"];

const SYNC: Record<SyncState, { label: string; tone: string }> = {
  saved: { label: "Сохранено", tone: "green" },
  saving: { label: "Сохраняем…", tone: "amber" },
  offline: { label: "Нет сети — сохранено на устройстве", tone: "amber" },
  local: { label: "Только на этом устройстве", tone: "amber" },
  readonly: { label: "Только просмотр", tone: "blue" },
  denied: { label: "Ключ не подходит — только просмотр", tone: "red" },
  gone: { label: "Не найдено на сервере", tone: "red" },
};

function SyncPill({ sync }: { sync: SyncState }) {
  const c = SYNC[sync];
  return (
    <span className="inline-flex min-h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold" style={{ background: soft(c.tone, 14), color: "var(--mun-ink)" }} role="status">
      <span className="h-2 w-2 rounded-full" style={{ background: `var(--mun-${c.tone})` }} />
      {c.label}
    </span>
  );
}

function MetaEditor({ s, dispatch, onClose }: { s: ChairSession; dispatch: (a: ChairActionBody) => void; onClose: () => void }) {
  const [committee, setCommittee] = useState(s.committee);
  const [agenda, setAgenda] = useState(s.agenda);
  const [conference, setConference] = useState(s.conference);
  return (
    <form
      className="mt-3 grid gap-3 rounded-lg border p-3 sm:grid-cols-3"
      style={{ borderColor: "var(--mun-line-2)", background: "var(--mun-surface)" }}
      onSubmit={(e) => {
        e.preventDefault();
        dispatch({ t: "meta", committee, agenda, conference });
        onClose();
      }}
    >
      <Field label="Комитет"><input value={committee} onChange={(e) => setCommittee(e.target.value)} className={inputCls} maxLength={120} translate="no" /></Field>
      <Field label="Повестка"><input value={agenda} onChange={(e) => setAgenda(e.target.value)} className={inputCls} maxLength={400} translate="no" /></Field>
      <Field label="Конференция"><input value={conference} onChange={(e) => setConference(e.target.value)} className={inputCls} maxLength={120} translate="no" /></Field>
      <div className="flex gap-2 sm:col-span-3">
        <Btn kind="gold" type="submit">Сохранить</Btn>
        <Btn kind="ghost" onClick={onClose}>Отмена</Btn>
      </div>
    </form>
  );
}

function Settings({ s, dispatch }: { s: ChairSession; dispatch: (a: ChairActionBody) => void }) {
  return (
    <Panel title="Настройки заседания">
      <div className="space-y-3 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span style={{ color: "var(--mun-muted)" }}>Сигнал в конце времени</span>
          <Seg size="sm" label="Звук" value={s.settings.sound ? "on" : "off"} onChange={(v) => dispatch({ t: "settings", patch: { sound: v === "on" } })} options={[{ value: "on", label: "Вкл." }, { value: "off", label: "Выкл." }]} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span style={{ color: "var(--mun-muted)" }}>Язык экрана проектора</span>
          <Seg size="sm" label="Язык экрана" value={s.settings.screenLang} onChange={(v) => dispatch({ t: "settings", patch: { screenLang: v } })} options={[{ value: "en", label: "English" }, { value: "ru", label: "Русский" }]} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span style={{ color: "var(--mun-muted)" }}>Кворум</span>
          <Seg size="sm" label="Кворум" value={s.settings.quorum} onChange={(v) => dispatch({ t: "settings", patch: { quorum: v } })} options={[{ value: "third", label: "1/3 членов" }, { value: "half", label: "Больше половины" }]} />
        </div>
        <div className="flex flex-wrap gap-2 pt-1">
          {s.mode !== "suspended" && <Btn size="sm" kind="ghost" onClick={() => dispatch({ t: "mode", mode: "suspended" })}>Перерыв</Btn>}
          {s.mode !== "voting" && <Btn size="sm" kind="ghost" onClick={() => dispatch({ t: "mode", mode: "voting" })}>К голосованию</Btn>}
          {s.mode !== "adjourned" && <Btn size="sm" kind="danger" onClick={() => window.confirm("Закрыть заседание?") && dispatch({ t: "mode", mode: "adjourned" })}>Закрыть заседание</Btn>}
        </div>
      </div>
    </Panel>
  );
}

export default function ChairConsole({ code }: { code: string }) {
  const router = useRouter();
  const chair = useChairSession(code);
  const s = chair.state;
  const [tab, setTab] = useState<TabId>("roll");
  const [editMeta, setEditMeta] = useState(false);
  const [copied, setCopied] = useState(false);
  const [uploading, setUploading] = useState<string | null>(null);
  const [nowVisible, setNowVisible] = useState(true);
  const nowRef = useRef<HTMLDivElement>(null);
  const tabRef = useRef<HTMLDivElement>(null);
  const { main, total } = s ? activeClocks(s) : { main: null, total: null };
  const running = clockRunning(main) || clockRunning(total);
  const now = useNow(running);
  useEndSignal(main, now, Boolean(s?.settings.sound));
  const dispatch = chair.dispatch;
  const pickedTab = useRef(false);

  // первая вкладка: нет переклички — перекличка, иначе спикеры
  useEffect(() => {
    if (!s || pickedTab.current) return;
    pickedTab.current = true;
    if (s.delegations.length && s.rollAt) setTab(s.mode === "voting" ? "voting" : "speakers");
  }, [s]);

  // нижняя панель на телефоне — когда «сейчас» ушло за экран
  useEffect(() => {
    const el = nowRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setNowVisible(e.isIntersecting), { threshold: 0.05 });
    io.observe(el);
    return () => io.disconnect();
  }, [chair.load]);

  // клавиши: пробел — старт/пауза, N — следующий
  useEffect(() => {
    if (!chair.canEdit || !s) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey || (t && (t.closest("input, textarea, select, [contenteditable]") || (e.key === " " && t.closest("button"))))) return;
      if (e.key === " ") {
        e.preventDefault();
        unlockSound();
        dispatch({ t: "timer", op: running ? "pause" : "start" });
      } else if (e.key === "n" || e.key === "N" || e.key === "т" || e.key === "Т") {
        const list = s.mode === "caucus" && s.caucus && !s.caucus.ended && s.caucus.kind === "mod" ? "caucus" : s.mode === "gsl" ? "gsl" : null;
        if (list) dispatch({ t: "next", list, speechId: chairUid(8) });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [chair.canEdit, s, running, dispatch]);

  // принятый кокус — сразу вкладка «Спикеры», закрытие дебатов — «Голосование»
  const lastMode = useRef(s?.mode);
  useEffect(() => {
    if (!s) return;
    if (lastMode.current && lastMode.current !== s.mode) {
      if (s.mode === "caucus" && s.caucus?.kind === "mod") setTab("speakers");
      if (s.mode === "voting") setTab("voting");
    }
    lastMode.current = s.mode;
  }, [s]);

  if (chair.load === "loading") {
    return (
      <div className="mx-auto max-w-7xl px-4 py-10">
        <div className="h-8 w-64 animate-pulse rounded-md" style={{ background: "var(--mun-surface)" }} />
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <div className="h-72 animate-pulse rounded-lg" style={{ background: "var(--mun-surface)" }} />
          <div className="h-72 animate-pulse rounded-lg" style={{ background: "var(--mun-surface)" }} />
        </div>
      </div>
    );
  }
  if (chair.load !== "ready" || !s) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="font-[family-name:var(--font-mag)] text-3xl font-semibold">{chair.load === "missing" ? "Заседание не найдено" : "Не удалось загрузить заседание"}</h1>
        <p className="mt-3" style={{ color: "var(--mun-muted)" }}>
          {chair.load === "missing" ? "Проверьте код. Заседания без изменений дольше 60 дней удаляются." : "Нет связи с сервером. Попробуйте ещё раз, когда появится интернет."}
        </p>
        <Link href="/muns/chair" className="mt-6 inline-flex min-h-11 items-center rounded-md px-5 font-bold" style={{ background: "var(--mun-gold)", color: "var(--mun-on-gold)" }}>
          К заседаниям
        </Link>
      </div>
    );
  }

  const canEdit = chair.canEdit;
  const inviteUrl = chair.key ? `${window.location.origin}/muns/chair/${code}?key=${chair.key}` : null;
  const invite = async () => {
    if (!inviteUrl) return;
    try {
      if (navigator.share && window.matchMedia("(max-width: 640px)").matches) {
        await navigator.share({ title: `Пульт чеира: ${s.committee}`, url: inviteUrl });
        return;
      }
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {}
  };
  const listFloor = s.mode === "caucus" && s.caucus?.kind === "mod" && !s.caucus.ended ? s.caucus.list : s.mode === "gsl" ? s.gsl : null;
  const speaker = delegationById(s, listFloor?.floor?.delegationId);

  return (
    <div className="mx-auto max-w-7xl px-4 pb-32 pt-5 lg:pb-12">
      {/* шапка заседания */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <Link href="/muns/chair" className="inline-flex min-h-8 items-center gap-1 text-sm font-semibold" style={{ color: "var(--mun-muted)" }}>
            <I.ChevronLeft size={16} /> Мои заседания
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h1 className="min-w-0 truncate font-[family-name:var(--font-mag)] text-3xl font-semibold leading-tight" translate="no">{s.committee}</h1>
            {canEdit && (
              <button type="button" onClick={() => setEditMeta((x) => !x)} className="inline-flex h-10 w-10 items-center justify-center rounded-md" style={{ color: "var(--mun-muted)" }} aria-label="Изменить комитет и повестку">
                <I.Pen size={16} />
              </button>
            )}
          </div>
          {(s.agenda || s.conference) && (
            <p className="mt-0.5 text-sm" style={{ color: "var(--mun-muted)" }}>
              {s.agenda && <span translate="no">{s.agenda}</span>}
              {s.agenda && s.conference ? " · " : ""}
              {s.conference && <span translate="no">{s.conference}</span>}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!chair.local && (
            <span className="inline-flex min-h-8 items-center rounded-md border px-2.5 text-xs font-bold tracking-[0.18em]" style={{ borderColor: "var(--mun-line)" }} translate="no" title="Код заседания">
              {code}
            </span>
          )}
          <SyncPill sync={chair.sync} />
        </div>
      </div>
      {editMeta && <MetaEditor s={s} dispatch={dispatch} onClose={() => setEditMeta(false)} />}

      <div className="mt-3 flex flex-wrap gap-2">
        {!chair.local && (
          <a href={`/muns/chair/${code}/display`} target="_blank" rel="noopener" className="inline-flex min-h-10 items-center gap-1.5 rounded-md border px-3 text-sm font-semibold" style={{ borderColor: "var(--mun-line)", color: "var(--mun-ink)" }}>
            <I.Expand size={16} /> Экран для проектора <I.External size={14} />
          </a>
        )}
        {chair.local && (
          <a href={`/muns/chair/${code}/display`} target="_blank" rel="noopener" className="inline-flex min-h-10 items-center gap-1.5 rounded-md border px-3 text-sm font-semibold" style={{ borderColor: "var(--mun-line)", color: "var(--mun-ink)" }}>
            <I.Expand size={16} /> Экран (на этом компьютере) <I.External size={14} />
          </a>
        )}
        {inviteUrl && canEdit && (
          <Btn size="sm" kind="ghost" onClick={invite}>
            {copied ? <><I.Check size={16} /> Ссылка скопирована</> : <><I.UserPlus size={16} /> Пригласить сочеира</>}
          </Btn>
        )}
      </div>

      {chair.local && (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-lg border px-4 py-3 text-sm" style={{ borderColor: soft("amber", 50), background: soft("amber", 10) }}>
          <span className="min-w-0 flex-1">Заседание сохранено только на этом устройстве: не было связи с сервером. Получите код — тогда заработают экран проектора с другого устройства и приглашение сочеира.</span>
          <Btn
            size="sm"
            kind="gold"
            disabled={uploading === "…"}
            onClick={async () => {
              setUploading("…");
              const r = await chair.upload();
              if ("code" in r) router.replace(`/muns/chair/${r.code}`);
              else setUploading(r.error);
            }}
          >
            Получить код
          </Btn>
          {uploading && uploading !== "…" && <span className="w-full text-xs" style={{ color: "var(--mun-red)" }}>{uploading}</span>}
        </div>
      )}
      {!canEdit && (
        <div className="mt-3 rounded-lg border px-4 py-3 text-sm" style={{ borderColor: soft("blue", 45), background: "var(--mun-blue-soft)" }}>
          {chair.sync === "denied"
            ? "Ключ редактирования не подходит. Попросите у чеира новую ссылку-приглашение."
            : "Только просмотр. Чтобы вести заседание вместе с чеиром, откройте его ссылку-приглашение."}
        </div>
      )}

      <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start">
        <div className="space-y-4 lg:sticky lg:top-20">
          <div ref={nowRef}>
            <NowPanel s={s} now={now} dispatch={dispatch} canEdit={canEdit} />
          </div>
          <div className="hidden lg:block">
            <Panel title="Зал">
              <QuorumStrip s={s} />
            </Panel>
          </div>
          {canEdit && (
            <div className="hidden lg:block">
              <Settings s={s} dispatch={dispatch} />
            </div>
          )}
        </div>

        <div ref={tabRef} className="min-w-0 scroll-mt-20">
          <div role="tablist" aria-label="Разделы пульта" className="tabs-row sticky top-16 z-10 -mt-1 py-2 lg:static" style={{ background: "var(--mun-bg)" }}>
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => {
                  setTab(t.id);
                  if (window.innerWidth < 1024) tabRef.current?.scrollIntoView({ block: "start" });
                }}
                className="min-h-10 shrink-0 rounded-md border px-3.5 text-sm font-semibold"
                style={tab === t.id ? { background: "var(--mun-gold)", color: "var(--mun-on-gold)", borderColor: "var(--mun-gold)" } : { borderColor: "var(--mun-line-2)", color: "var(--mun-muted)" }}
              >
                {t.label}
                {t.id === "motions" && s.motions.some((m) => m.status === "pending") ? ` · ${s.motions.filter((m) => m.status === "pending").length}` : ""}
              </button>
            ))}
          </div>
          <fieldset disabled={!canEdit} className="mt-2 min-w-0" role="tabpanel">
            {tab === "roll" && <RollCallTab s={s} dispatch={dispatch} />}
            {tab === "speakers" && <SpeakersTab s={s} dispatch={dispatch} />}
            {tab === "motions" && <MotionsTab s={s} dispatch={dispatch} />}
            {tab === "voting" && <VotingTab s={s} dispatch={dispatch} />}
            {tab === "log" && <JournalTab s={s} dispatch={dispatch} />}
            {tab === "stats" && <StatsTab s={s} dispatch={dispatch} />}
          </fieldset>
          {canEdit && (
            <div className="mt-4 lg:hidden">
              <Settings s={s} dispatch={dispatch} />
            </div>
          )}
        </div>
      </div>

      {/* телефон: таймер внизу, когда «сейчас» не видно */}
      {!nowVisible && main && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t px-3 pb-[calc(env(safe-area-inset-bottom)+8px)] pt-2 lg:hidden" style={{ background: "var(--mun-surface)", borderColor: "var(--mun-line)" }}>
          <div className="mx-auto flex max-w-xl items-center gap-2">
            <div className="min-w-0 flex-1">
              <div className="truncate text-[11px] font-bold uppercase tracking-wider" style={{ color: "var(--mun-gold)" }}>{modeTitle(s)}</div>
              <div className="truncate text-sm font-semibold" translate="no">{speaker?.name ?? "—"}</div>
            </div>
            <div className="text-3xl">
              <TimerFace s={s} now={now} size="sm" />
            </div>
            <Btn
              kind="gold"
              disabled={!canEdit}
              onClick={() => {
                unlockSound();
                dispatch({ t: "timer", op: clockRunning(main) ? "pause" : "start" });
              }}
              aria-label={clockRunning(main) ? "Пауза" : "Старт"}
              className="!px-3"
            >
              {clockRunning(main) ? <I.Pause size={18} /> : <I.PlayArrow size={18} />}
            </Btn>
            {listFloor && (
              <Btn
                disabled={!canEdit || (!listFloor.queue.length && !listFloor.floor)}
                onClick={() => dispatch({ t: "next", list: s.mode === "gsl" ? "gsl" : "caucus", speechId: chairUid(8) })}
                aria-label="Следующий оратор"
                className="!px-3"
              >
                <I.ChevronRight size={18} />
              </Btn>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
