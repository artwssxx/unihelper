"use client";

import { useMemo } from "react";
import * as I from "@/components/icons";
import EmptyState from "@/components/ui/EmptyState";
import { TZ } from "@/components/ui/DateBadge";
import { update, useStore } from "@/lib/clientStore";
import { fmtMinutes, liveMinutes, studyStats, SUBJECT_LABEL, tashDay } from "@/lib/studyTimer";
import { useStudyTimer } from "@/lib/useStudyTimer";

// Статистика таймера учёбы: сегодня, неделя, серия, 7 дней, предметы за неделю и последние занятия (можно удалить ошибочное).

const WEEKDAY = (day: string) => new Date(`${day}T12:00:00+05:00`).toLocaleDateString("ru-RU", { weekday: "short", timeZone: TZ });
const when = (iso: string) => new Date(iso).toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: TZ });

export default function StudyStats() {
  const store = useStore();
  const { state, now } = useStudyTimer(undefined, true);
  const sessions = useMemo(() => store?.studySessions ?? [], [store?.studySessions]);
  const t = now ?? 0;
  const live = state && t ? { subject: state.subject, min: liveMinutes(state, t) } : null;
  const st = useMemo(() => (t ? studyStats(sessions, t, live) : null), [sessions, t, live?.min, live?.subject]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!store || !st) return <div className="card h-48 animate-pulse" aria-busy />;
  const max = Math.max(30, ...st.days.map((d) => d.min));
  const recent = [...sessions].reverse().slice(0, 8);
  const remove = (id: string) =>
    update((s) => ({ studySessions: (s.studySessions ?? []).filter((x) => x.id !== id), removed: [...new Set([...(s.removed ?? []), id])].slice(-300) }));

  return (
    <div className="space-y-5">
      <section className="card space-y-4">
        <h2 className="m-0 text-xl font-extrabold">Статистика</h2>
        <dl className="grid grid-cols-3 gap-2">
          <Stat label="Сегодня" value={fmtMinutes(st.today)} />
          <Stat label="Неделя" value={fmtMinutes(st.week)} />
          <Stat label="Серия" value={String(st.streak)} note={st.streak === 1 ? "день подряд" : "дней подряд"} icon={<I.Flame size={18} className="text-orange" />} />
        </dl>
        <div>
          <div className="text-xs font-extrabold uppercase tracking-[0.08em] text-muted">Последние 7 дней</div>
          <div className="mt-2 flex h-32 items-end gap-2" role="img" aria-label={`Последние 7 дней: ${st.days.map((d) => `${WEEKDAY(d.day)} ${d.min} мин`).join(", ")}`}>
            {st.days.map((d) => (
              <div key={d.day} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
                <span className="text-[11px] font-bold tabular-nums text-muted">{d.min ? d.min : ""}</span>
                <span className={`w-full max-w-10 rounded-t-lg ${d.day === tashDay(t) ? "bg-primary" : "bg-primary-mid"}`} style={{ height: `${Math.max(d.min ? 6 : 2, (d.min / max) * 88)}%` }} />
                <span className="text-[11px] text-muted">{WEEKDAY(d.day)}</span>
              </div>
            ))}
          </div>
        </div>
        {st.bySubject.length > 0 && (
          <div>
            <div className="text-xs font-extrabold uppercase tracking-[0.08em] text-muted">Предметы за неделю</div>
            <ul className="mt-2 space-y-2">
              {st.bySubject.map((x) => (
                <li key={x.subject}>
                  <div className="flex justify-between text-sm"><span className="font-semibold">{SUBJECT_LABEL[x.subject]}</span><span className="tabular-nums text-muted">{fmtMinutes(x.min)}</span></div>
                  <div className="mt-1 h-[6px] rounded-full bg-line-2" aria-hidden><div className="h-[6px] rounded-full bg-primary" style={{ width: `${Math.round((x.min / st.week) * 100)}%` }} /></div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section className="card space-y-2">
        <h2 className="m-0 text-xl font-extrabold">Последние занятия</h2>
        {recent.length === 0 ? (
          <EmptyState icon={<I.Clock size={20} />} title="Занятий пока нет" text="Запусти таймер — здесь появится, когда и сколько ты учился(-ась)." />
        ) : (
          <ul className="divide-y divide-line-3">
            {recent.map((x) => (
              <li key={x.id} className="flex min-h-[52px] items-center gap-3 py-2">
                <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-primary-soft text-primary"><I.Clock size={18} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-bold">{SUBJECT_LABEL[x.subject]}</span>
                  <span className="block text-xs text-muted">{`${when(x.start)} · ${x.mode === "pomodoro" ? "помидоро" : "секундомер"}`}</span>
                </span>
                <span className="text-sm font-extrabold tabular-nums">{fmtMinutes(x.min)}</span>
                <button type="button" className="flex h-9 w-9 flex-none items-center justify-center rounded-xl text-muted hover:bg-line-3" aria-label="Удалить занятие"
                  onClick={() => confirm("Удалить это занятие из статистики?") && remove(x.id)}>
                  <I.Trash size={16} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value, note, icon }: { label: string; value: string; note?: string; icon?: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-2xl bg-line-3 px-3 py-2.5">
      <dt className="text-xs font-extrabold uppercase tracking-[0.06em] text-muted">{label}</dt>
      <dd className="mt-0.5 flex items-center gap-1.5 text-lg font-extrabold tabular-nums sm:text-2xl">{value}{icon}</dd>
      {note && <dd className="text-xs leading-snug text-muted">{note}</dd>}
    </div>
  );
}
