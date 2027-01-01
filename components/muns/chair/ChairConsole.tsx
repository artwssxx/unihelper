"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import * as I from "@/components/icons";
import {
  AUTO_NEXT_GRACE_MS, canVote, rollCallView, rollState, activeClocks, activeVoteOf, clockRaw, clockRunning, delegationById, signaturesNeeded,
  type ChairActionBody, type ChairSession,
} from "@/lib/munChair";
import DocsTab from "./DocsTab";
import JournalTab from "./JournalTab";
import MotionsTab from "./MotionsTab";
import NowPanel, { TimerFace, modeTitle, type GotoTab } from "./NowPanel";
import PointsPanel from "./PointsPanel";
import PresentMode from "./PresentMode";
import { ScreenModal, ScreenPanel } from "./ScreenPanel";
import RollCallTab, { QuorumStrip } from "./RollCallTab";
import SpeakersTab from "./SpeakersTab";
import StatsTab from "./StatsTab";
import VotingTab from "./VotingTab";
import { useEndSignal, unlockSound } from "./sound";
import { Btn, Field, Flag, Kbd, Modal, Seg, Toggle, inputCls, quickLabel, soft } from "./ui";
import { chairUid, useChairSession, useNow, type SyncState } from "./useChairSession";
import css from "./chair.module.css";

// Пульт чеира: на ноутбуке и планшете — две колонки («сейчас», points и зал слева, вкладки справа), на телефоне —
// «сейчас» сверху, вкладки ниже и нижняя панель с таймером, когда «сейчас» ушло за экран. Клавиши — как в MUN
// Command: пробел — старт/пауза, N — следующий, 1–7 — вкладки, ? — подсказка.

const TABS: { id: GotoTab; label: string }[] = [
  { id: "roll", label: "Перекличка" },
  { id: "speakers", label: "Спикеры" },
  { id: "motions", label: "Моушены" },
  { id: "voting", label: "Голосование" },
  { id: "docs", label: "Резолюции" },
  { id: "log", label: "Журнал" },
  { id: "stats", label: "Статистика" },
];

const SYNC: Record<SyncState, { label: string; tone: string }> = {
  saved: { label: "Сохранено", tone: "green" },
  saving: { label: "Сохраняем…", tone: "amber" },
  offline: { label: "Нет сети — сохранено на устройстве", tone: "amber" },
  local: { label: "Только на этом устройстве", tone: "amber" },
  readonly: { label: "Только просмотр", tone: "blue" },
  denied: { label: "Ключ не подходит — только просмотр", tone: "red" },
  gone: { label: "Не найдено на сервере", tone: "red" },
};

const SHORTCUTS: [string[], string][] = [
  [["B"], "Затемнить экран зала и вернуть"],
  [["Пробел"], "Старт / пауза таймера (во время вопроса — «Ответ»)"],
  [["N"], "Слово следующему оратору"],
  [["E"], "Закончить выступление без следующего"],
  [["R"], "Сбросить таймер"],
  [["+"], "Добавить 15 секунд"],
  [["−"], "Убавить 15 секунд"],
  [["1", "7"], "Вкладки: перекличка, спикеры, моушены, голосование, резолюции, журнал, статистика"],
  [["P", "V", "A"], "Перекличка по одной: Present, Present and voting, Absent (Backspace — назад)"],
  [["Y", "N", "A", "P"], "Поимённое голосование: за, против, воздержался, pass"],
  [["?"], "Эта подсказка"],
  [["Esc"], "Закрыть окно, выйти из показа на этом экране"],
];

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

function NumField({ label, value, onChange, min, max, suffix }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number; suffix: string }) {
  return (
    <label className="flex min-h-11 items-center justify-between gap-3">
      <span className="text-sm font-semibold">{label}</span>
      <span className="inline-flex items-center gap-1.5 text-sm" style={{ color: "var(--mun-muted)" }}>
        <input
          key={value}
          defaultValue={value}
          inputMode="numeric"
          className={`${inputCls} !w-20 text-center font-bold`}
          onBlur={(e) => {
            const v = Math.max(min, Math.min(max, Number(e.target.value.replace(/\D/g, "")) || 0));
            if (v !== value) onChange(v);
            else e.target.value = String(value);
          }}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        />
        {suffix}
      </span>
    </label>
  );
}

function SettingsBody({ s, dispatch }: { s: ChairSession; dispatch: (a: ChairActionBody) => void }) {
  const set = (patch: Partial<ChairSession["settings"]>) => dispatch({ t: "settings", patch });
  const [pause, setPause] = useState(10);
  return (
    <div className="space-y-5">
      <section className="space-y-1">
        <h3 className="text-[13px] font-bold uppercase tracking-wide" style={{ color: "var(--mun-muted)" }}>Таймер и спикеры</h3>
        <Toggle checked={s.settings.sound} onChange={(v) => set({ sound: v })} label="Звук" hint="Короткий сигнал за 10 секунд до конца и двойной — когда время вышло" />
        <Toggle checked={s.settings.autoStart} onChange={(v) => set({ autoStart: v })} label="Таймер стартует сам" hint="«Следующий» и right of reply сразу запускают время" />
        <Toggle checked={s.settings.autoNext} onChange={(v) => set({ autoNext: v })} label="Автопереход к следующему оратору" hint="Через 2 секунды после конца времени" />
        <NumField label="Время выступления в GSL" value={s.settings.speechSec} onChange={(v) => set({ speechSec: v })} min={5} max={900} suffix="с" />
        <NumField label="Время на вопрос (POI), 0 — без таймера" value={s.settings.poiSec} onChange={(v) => set({ poiSec: v })} min={0} max={300} suffix="с" />
        <NumField label="Right of reply" value={s.settings.replySec} onChange={(v) => set({ replySec: v })} min={10} max={300} suffix="с" />
      </section>
      <section className="space-y-2">
        <h3 className="text-[13px] font-bold uppercase tracking-wide" style={{ color: "var(--mun-muted)" }}>Правила</h3>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold">Кворум</span>
          <Seg size="sm" label="Кворум" value={s.settings.quorum} onChange={(v) => set({ quorum: v })} options={[{ value: "third", label: "1/3 членов" }, { value: "half", label: "Больше половины" }]} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold">Большинство по существу</span>
          <Seg size="sm" label="Большинство" value={s.settings.base} onChange={(v) => set({ base: v })} options={[{ value: "present", label: "От присутствующих" }, { value: "voting", label: "От голосовавших" }]} />
        </div>
        <Toggle checked={s.settings.council} onChange={(v) => set({ council: v })} label="Правила Совета Безопасности" hint="9 голосов «за» из 15 (3/5 в комитете другого размера), вето постоянных членов по существу" />
        <NumField label="Авторов документа — от" value={s.settings.sponsorsMin} onChange={(v) => set({ sponsorsMin: v })} min={1} max={10} suffix="" />
        <NumField label="Авторов документа — до" value={s.settings.sponsorsMax} onChange={(v) => set({ sponsorsMax: v })} min={1} max={10} suffix="" />
        <NumField label={`Авторов и подписавших — % комитета (сейчас ${signaturesNeeded(s)})`} value={s.settings.signPct} onChange={(v) => set({ signPct: v })} min={0} max={100} suffix="%" />
      </section>
      <section className="space-y-2">
        <h3 className="text-[13px] font-bold uppercase tracking-wide" style={{ color: "var(--mun-muted)" }}>Экран проектора</h3>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold">Язык экрана</span>
          <Seg size="sm" label="Язык экрана" value={s.settings.screenLang} onChange={(v) => set({ screenLang: v })} options={[{ value: "en", label: "English" }, { value: "ru", label: "Русский" }]} />
        </div>
      </section>
      <section className="space-y-2">
        <h3 className="text-[13px] font-bold uppercase tracking-wide" style={{ color: "var(--mun-muted)" }}>Заседание</h3>
        <p className="text-xs" style={{ color: "var(--mun-muted)" }}>Обычно — моушеном; здесь — решением председателя.</p>
        <div className="flex flex-wrap items-center gap-2">
          {s.mode !== "suspended" && (
            <span className="inline-flex items-center gap-1.5">
              <Btn size="sm" kind="ghost" onClick={() => dispatch({ t: "mode", mode: "suspended", ms: pause * 60_000 })}>Перерыв на</Btn>
              <Seg size="sm" label="Перерыв, минут" value={String(pause)} onChange={(v) => setPause(Number(v))} options={[0, 10, 15, 30, 60].map((m) => ({ value: String(m), label: m ? `${m}` : "—" }))} />
              <span className="text-sm" style={{ color: "var(--mun-muted)" }}>мин</span>
            </span>
          )}
          {s.mode !== "voting" && <Btn size="sm" kind="ghost" onClick={() => dispatch({ t: "mode", mode: "voting" })}>Voting procedure</Btn>}
          {s.mode !== "gsl" && <Btn size="sm" kind="ghost" onClick={() => dispatch({ t: "mode", mode: "gsl" })}>К GSL</Btn>}
          {s.mode !== "adjourned" && <Btn size="sm" kind="danger" onClick={() => window.confirm("Закрыть заседание?") && dispatch({ t: "mode", mode: "adjourned" })}>Закрыть заседание</Btn>}
        </div>
      </section>
    </div>
  );
}

export default function ChairConsole({ code }: { code: string }) {
  const router = useRouter();
  const chair = useChairSession(code);
  const s = chair.state;
  const [tab, setTab] = useState<GotoTab>("roll");
  const [editMeta, setEditMeta] = useState(false);
  const [copied, setCopied] = useState(false);
  const [uploading, setUploading] = useState<string | null>(null);
  const [nowVisible, setNowVisible] = useState(true);
  const [modal, setModal] = useState<null | "settings" | "keys" | "screen">(null);
  const [presenting, setPresenting] = useState(false);
  const stopPresenting = useCallback(() => {
    setPresenting(false);
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  }, []);
  const nowRef = useRef<HTMLDivElement>(null);
  const tabRef = useRef<HTMLDivElement>(null);
  const { main, total, list, listName } = s ? activeClocks(s) : { main: null, total: null, list: null, listName: null };
  const running = clockRunning(main) || clockRunning(total) || clockRunning(list?.aux);
  const now = useNow(running);
  useEndSignal(main, now, Boolean(s?.settings.sound));
  const dispatch = chair.dispatch;
  const pickedTab = useRef(false);
  const autoFired = useRef<string | null>(null);

  const goto = (t: GotoTab) => {
    setTab(t);
    if (typeof window !== "undefined" && window.innerWidth < 1024) requestAnimationFrame(() => tabRef.current?.scrollIntoView({ block: "start", behavior: "smooth" }));
  };

  // первая вкладка: нет переклички — перекличка, иначе по режиму
  useEffect(() => {
    if (!s || pickedTab.current) return;
    pickedTab.current = true;
    if (s.delegations.length && s.rollAt) setTab(activeVoteOf(s) || s.mode === "voting" ? "voting" : "speakers");
  }, [s]);

  // нижняя панель на телефоне — когда «сейчас» ушло за экран
  useEffect(() => {
    const el = nowRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setNowVisible(e.isIntersecting), { threshold: 0.05 });
    io.observe(el);
    return () => io.disconnect();
  }, [chair.load]);

  // автопереход: время вышло (и 2 секунды сверху) — слово следующему; ifFloor не даст пропустить оратора,
  // если тот же переход сделал пульт сочеира
  useEffect(() => {
    if (!chair.canEdit || !s?.settings.autoNext || !main || !list || !listName || !list.floor || list.floor.asking || !clockRunning(main) || s.reply) return;
    if (clockRaw(main, now) > -AUTO_NEXT_GRACE_MS) return;
    const key = `${list.floor.delegationId}:${list.floor.speechId ?? list.floor.kind}:${main.startedAt}`;
    if (autoFired.current === key) return;
    autoFired.current = key;
    dispatch({ t: "next", list: listName, speechId: chairUid(8), ifFloor: list.floor.speechId });
  }, [now, chair.canEdit, s, main, list, listName, dispatch]);

  // клавиши
  useEffect(() => {
    if (!chair.canEdit || !s) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey || (t && t.closest("input, textarea, select, [contenteditable]"))) return;
      if (document.querySelector("[data-chair-modal]")) return;
      if (e.key === " " && t?.closest("button")) return;
      const k = e.key.toLowerCase();
      // перекличка по одной: P / V / A; поимённое голосование: Y / N / A / P — и на экране зала тоже
      const rc = rollCallView(s);
      const vote = activeVoteOf(s);
      const rv = vote && vote.mode === "roll" && !rc ? rollState(s, vote) : null;
      const voter = rv ? delegationById(s, rv.current) : null;
      const ROLL: Record<string, "present" | "voting" | "absent"> = { p: "present", "з": "present", v: "voting", "м": "voting", a: "absent", "ф": "absent" };
      const VOTE: Record<string, "yes" | "no" | "abstain" | "pass"> = { y: "yes", "н": "yes", n: "no", "т": "no", a: "abstain", "ф": "abstain", p: "pass", "з": "pass" };
      const rollVote = Boolean(voter);
      if (k === "b" || k === "и") {
        dispatch({ t: "screen", patch: { blackout: !s.screen.blackout } });
      } else if (rc?.current && ROLL[k]) {
        dispatch({ t: "rollMark", id: rc.current.id, attendance: ROLL[k] });
      } else if (rc && e.key === "Backspace") {
        dispatch({ t: "rollGoto", index: Math.max(0, (rc.current ? rc.index : rc.total + 1) - 2) });
      } else if (vote && voter && rv && VOTE[k]) {
        const c = VOTE[k];
        const round: 1 | 2 = rv.round === 2 ? 2 : 1;
        if (!(c === "pass" && (vote.type !== "substantive" || round === 2)) && canVote(voter, c, { type: vote.type, round, passedBefore: vote.passed.includes(voter.id) })) {
          dispatch({ t: "voteCast", id: vote.id, delegationId: voter.id, vote: c });
        }
      } else if (e.key === " ") {
        e.preventDefault();
        unlockSound();
        if (list?.floor?.asking) dispatch({ t: "poiAnswer" });
        else dispatch({ t: "timer", op: clockRunning(main) ? "pause" : "start", speechId: chairUid(8) });
      } else if ((k === "n" || k === "т") && !rollVote) {
        if (listName && (list?.queue.length || list?.floor)) dispatch({ t: "next", list: listName, speechId: chairUid(8), ifFloor: list?.floor?.speechId ?? null });
      } else if (k === "e" || k === "у") {
        if (listName && list?.floor) dispatch({ t: "floorEnd", list: listName });
        else if (s.reply) dispatch({ t: "replyEnd" });
      } else if (k === "r" || k === "к") {
        dispatch({ t: "timer", op: "reset" });
      } else if (e.key === "+" || e.key === "=") {
        dispatch({ t: "timerAdd", ms: 15_000 });
      } else if (e.key === "-" || e.key === "_") {
        dispatch({ t: "timerAdd", ms: -15_000 });
      } else if (/^[1-7]$/.test(e.key)) {
        goto(TABS[Number(e.key) - 1].id);
      } else if (e.key === "?" || (e.key === "/" && e.shiftKey)) {
        setModal("keys");
      } else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [chair.canEdit, s, main, list, listName, dispatch]);

  // принятый кокус — вкладка «Спикеры», закрытие дебатов — «Голосование»
  const lastMode = useRef(s?.mode);
  const lastVote = useRef(s?.activeVote);
  const lastRoll = useRef(Boolean(s?.rollCall));
  useEffect(() => {
    if (!s) return;
    if (lastMode.current && lastMode.current !== s.mode) {
      if (s.mode === "caucus" && s.caucus?.kind === "mod") setTab("speakers");
      if (s.mode === "voting") setTab("voting");
    }
    if (s.activeVote && s.activeVote !== lastVote.current) setTab("voting");
    if (s.rollCall && !lastRoll.current) setTab("roll");
    lastMode.current = s.mode;
    lastVote.current = s.activeVote;
    lastRoll.current = Boolean(s.rollCall);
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
        <h1 className="text-3xl font-extrabold">{chair.load === "missing" ? "Заседание не найдено" : "Не удалось загрузить заседание"}</h1>
        <p className="mt-3" style={{ color: "var(--mun-muted)" }}>
          {chair.load === "missing" ? "Проверьте код. Заседания без изменений дольше 60 дней удаляются." : "Нет связи с сервером. Попробуйте ещё раз, когда появится интернет."}
        </p>
        <Link href="/muns/chair" className="mun-btn mun-btn-pri mt-6">К заседаниям</Link>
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
  const speaker = s.reply ? delegationById(s, s.reply.delegationId) : delegationById(s, list?.floor?.delegationId);
  // показ на этом экране: полноэкранный режим просим прямо в нажатии (иначе браузер откажет)
  function present() {
    void document.documentElement.requestFullscreen?.().catch(() => {});
    setModal(null);
    setPresenting(true);
  }
  const pending = s.motions.filter((m) => m.status === "pending").length;
  const voteOpen = Boolean(activeVoteOf(s));
  const docsActive = s.resolutions.filter((r) => r.stage !== "passed" && r.stage !== "failed").length;

  return (
    <div className="mx-auto max-w-[1440px] px-4 pb-32 pt-5 lg:px-6 lg:pb-12">
      {/* шапка заседания */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/muns/chair" className="inline-flex min-h-8 items-center gap-1 text-sm font-semibold" style={{ color: "var(--mun-muted)" }}>
          <I.ChevronLeft size={16} /> Мои заседания
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {!chair.local && (
            <span className="mun-code inline-flex min-h-8 items-center rounded-md border px-2.5 !text-xs font-bold !tracking-[0.18em]" style={{ borderColor: "var(--mun-line)" }} translate="no" title="Код заседания — для экрана проектора">
              {code}
            </span>
          )}
          <SyncPill sync={chair.sync} />
        </div>
      </div>
      <div>
        <div className="min-w-0">
          <div className="mt-1 flex min-w-0 items-start gap-1">
            <h1 className="min-w-0 break-words text-[26px] font-extrabold leading-tight tracking-tight sm:text-[28px]" translate="no">{s.committee}</h1>
            {canEdit && (
              <button type="button" onClick={() => setEditMeta((x) => !x)} className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md" style={{ color: "var(--mun-muted)" }} aria-label="Изменить комитет и повестку">
                <I.Pen size={16} />
              </button>
            )}
          </div>
          {(s.agenda || s.conference) && (
            <p className="text-sm" style={{ color: "var(--mun-muted)" }}>
              {s.agenda && <span translate="no">{s.agenda}</span>}
              {s.agenda && s.conference ? " · " : ""}
              {s.conference && <span translate="no">{s.conference}</span>}
            </p>
          )}
        </div>
      </div>
      {editMeta && <MetaEditor s={s} dispatch={dispatch} onClose={() => setEditMeta(false)} />}

      <div className="mt-3 grid grid-cols-3 gap-2 sm:flex sm:flex-wrap">
        <button type="button" onClick={() => setModal("screen")} className={`${css.btn} inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md border px-3 text-sm font-semibold`} style={{ borderColor: "var(--mun-gold)", color: "var(--mun-ink)", background: soft("gold", 8) }}>
          <I.Expand size={16} /> <span className="sm:hidden">Проектор</span><span className="hidden sm:inline">Экран для проектора</span>
        </button>
        {inviteUrl && canEdit && (
          <Btn size="sm" kind="ghost" onClick={invite}>
            {copied ? <><I.Check size={16} /> <span className="sm:hidden">Готово</span><span className="hidden sm:inline">Ссылка скопирована</span></> : <><I.UserPlus size={16} /> <span className="sm:hidden">Сочеир</span><span className="hidden sm:inline">Пригласить сочеира</span></>}
          </Btn>
        )}
        {canEdit && <Btn size="sm" kind="ghost" onClick={() => setModal("settings")}><I.Shield size={16} /> Настройки</Btn>}
        <span className="hidden md:inline-flex">
          <Btn size="sm" kind="ghost" onClick={() => setModal("keys")} aria-keyshortcuts="?"><I.Keyboard size={16} /> Клавиши</Btn>
        </span>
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

      <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start xl:grid-cols-[minmax(0,4fr)_minmax(0,6fr)]">
        <div className={`space-y-4 ${css.sticky}`}>
          <div ref={nowRef}>
            <NowPanel s={s} now={now} dispatch={dispatch} canEdit={canEdit} onGoto={goto} />
          </div>
          {canEdit && <PointsPanel s={s} dispatch={dispatch} />}
          {canEdit && <ScreenPanel s={s} now={now} dispatch={dispatch} onPresent={present} onOpen={() => setModal("screen")} />}
          <section className="rounded-lg border p-3" style={{ background: "var(--mun-surface)", borderColor: "var(--mun-line-2)" }} aria-label="Зал">
            <QuorumStrip s={s} compact />
          </section>
        </div>

        <div ref={tabRef} className="min-w-0 scroll-mt-24">
          <div role="tablist" aria-label="Разделы пульта" className={`tabs-row -mt-1 gap-1.5 py-2 ${css.tabs}`}>
            {TABS.map((t, i) => {
              const badge = t.id === "motions" && pending ? String(pending) : t.id === "docs" && docsActive ? String(docsActive) : null;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === t.id}
                  aria-keyshortcuts={String(i + 1)}
                  onClick={() => goto(t.id)}
                  className={`${css.btn} inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-md border px-3.5 text-sm font-semibold`}
                  style={tab === t.id ? { background: "var(--mun-gold)", color: "var(--mun-on-gold)", borderColor: "var(--mun-gold)" } : { borderColor: "var(--mun-line-2)", color: "var(--mun-muted)", background: "var(--mun-bg)" }}
                >
                  {t.label}
                  {badge && <span className="rounded px-1.5 text-[11px] font-extrabold tabular-nums" style={{ background: tab === t.id ? "var(--mun-on-gold)" : soft("gold", 18), color: tab === t.id ? "var(--mun-gold)" : "var(--mun-ink)" }}>{badge}</span>}
                  {t.id === "voting" && voteOpen && <span className={css.live} aria-label="идёт голосование" />}
                </button>
              );
            })}
          </div>
          <fieldset disabled={!canEdit} className="mt-2 min-w-0" role="tabpanel">
            {tab === "roll" && <RollCallTab s={s} dispatch={dispatch} />}
            {tab === "speakers" && <SpeakersTab s={s} dispatch={dispatch} />}
            {tab === "motions" && <MotionsTab s={s} dispatch={dispatch} />}
            {tab === "voting" && <VotingTab s={s} dispatch={dispatch} />}
            {tab === "docs" && <DocsTab s={s} dispatch={dispatch} />}
            {tab === "log" && <JournalTab s={s} dispatch={dispatch} />}
            {tab === "stats" && <StatsTab s={s} dispatch={dispatch} />}
          </fieldset>
        </div>
      </div>

      {/* телефон и планшет: таймер внизу, когда «сейчас» не видно */}
      {!nowVisible && main && (
        <div className={`${css.bottomBar} lg:hidden`}>
          <div className="mx-auto flex max-w-xl items-center gap-2">
            {speaker && <Flag iso={speaker.iso} name={speaker.name} size="lg" />}
            <div className="min-w-0 flex-1">
              <div className="mun-code truncate font-bold" style={{ color: "var(--mun-gold)" }}>{modeTitle(s)}</div>
              <div className="truncate text-sm font-bold" translate="no">{speaker?.name ?? "—"}</div>
            </div>
            <div className="text-3xl">
              <TimerFace s={s} now={now} size="sm" />
            </div>
            <Btn
              kind="gold"
              disabled={!canEdit}
              onClick={() => {
                unlockSound();
                if (list?.floor?.asking) dispatch({ t: "poiAnswer" });
                else dispatch({ t: "timer", op: clockRunning(main) ? "pause" : "start", speechId: chairUid(8) });
              }}
              aria-label={clockRunning(main) ? "Пауза" : "Старт"}
              className="!px-3"
            >
              {clockRunning(main) ? <I.Pause size={18} /> : <I.PlayArrow size={18} />}
            </Btn>
            {listName && list && (
              <Btn
                disabled={!canEdit || (!list.queue.length && !list.floor)}
                onClick={() => dispatch({ t: "next", list: listName, speechId: chairUid(8), ifFloor: list.floor?.speechId ?? null })}
                aria-label="Следующий оратор"
                className="!px-3"
              >
                <I.ChevronRight size={18} />
              </Btn>
            )}
          </div>
        </div>
      )}

      <ScreenModal s={s} code={code} local={chair.local} open={modal === "screen"} onClose={() => setModal(null)} dispatch={dispatch} onPresent={present} />
      {presenting && <PresentMode s={s} now={now} dispatch={dispatch} canEdit={canEdit} onExit={stopPresenting} />}
      <Modal open={modal === "settings"} onClose={() => setModal(null)} title="Настройки заседания">
        <SettingsBody s={s} dispatch={dispatch} />
      </Modal>
      <Modal open={modal === "keys"} onClose={() => setModal(null)} title="Клавиши">
        <ul className="space-y-2.5">
          {SHORTCUTS.map(([keys, text]) => (
            <li key={text} className="flex items-start gap-3 text-sm">
              <span className="flex w-28 shrink-0 flex-wrap gap-1">
                {keys.map((k, i) => <Kbd key={`${k}${i}`}>{k}</Kbd>)}
              </span>
              <span>{text}</span>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs" style={{ color: "var(--mun-muted)" }}>Клавиши не срабатывают, пока курсор в поле ввода. Всё то же можно сделать нажатием — на планшете и телефоне.</p>
        <p className="mt-2 text-xs" style={{ color: "var(--mun-muted)" }}>Быстрые значения таймера: {[30, 60, 90].map(quickLabel).join(", ")} — кнопками под таймером.</p>
      </Modal>
    </div>
  );
}
