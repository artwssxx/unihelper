"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import SchoolConnect, { SchoolLoginModal } from "@/components/diary/SchoolConnect";
import type { ImportResult } from "@/components/grades/GradesImport";
import NeedProfile from "@/components/NeedProfile";
import { Calendar, Chart, Check, ChevronLeft, ChevronRight, Pen, Target, Warn } from "@/components/icons";
import PageHeader from "@/components/ui/PageHeader";
import { update } from "@/lib/clientStore";
import { dayLessons, diaryInsights, gpaLabel, homeworkAhead, shiftIso, SOURCE_NAME, todayIso, upcomingHomework, type Diary, type DiarySubject } from "@/lib/diary";
import { fmtNum } from "@/lib/format";
import { gradesSummary, to100 } from "@/lib/grades";
import { profileMajors } from "@/lib/profileConst";
import { applySchoolImport } from "@/lib/schoolImport";
import { profileGpa100 } from "@/lib/scoring/strength";
import { useContent } from "@/lib/useContent";
import { useDiaryAutoRefresh } from "@/lib/useDiaryAutoRefresh";
import { useProfile } from "@/lib/useProfile";
import ClampText from "@/components/ui/ClampText";

const fmtDay = (iso: string, opts: Intl.DateTimeFormatOptions) => { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d).toLocaleDateString("ru-RU", opts); };

/** Оценка: одна цифра после запятой, без хвостов вроде 4.8999999999999995 («4,9»). */
const grade1 = (x: number | null | undefined) => fmtNum(x);

export default function DiaryPage() {
  const { profile, store } = useProfile();
  const { programs } = useContent();
  const [note, setNote] = useState<string | null>(null);
  const diary = store?.diary;
  const done = (r: ImportResult) => {
    applySchoolImport({ ...r, diary: r.diary ? { ...r.diary, auto: Boolean(r.remembered) } : undefined }, { updateGrade: false });
    setNote(`Дневник обновлён: ${r.items.length} предметов с оценками${r.diary ? `, расписание на ${r.diary.days.length} дней` : ""}.`);
  };
  if (profile === undefined) return null;
  if (profile === null) return <NeedProfile text="Дневник показывает оценки и их влияние на поступление по твоему профилю." />;

  return (
    <div className="space-y-6">
      <PageHeader
        title={<>Оценки, расписание и <span className="serif-accent text-primary">домашка</span></>}
        lead={<ClampText>Всё из eMaktab или EMIS в одном месте — и сразу видно, как оценки влияют на поступление и что подтянуть.</ClampText>}
      />
      {note && <p className="rounded-2xl bg-green-soft px-5 py-3 text-sm font-semibold text-green" role="status">{note}</p>}
      {!diary ? <Connect onDone={done} /> : <DiaryView diary={diary} onDone={done} programs={[...programs, ...(store?.customUnis ?? [])]} />}
    </div>
  );
}

function Connect({ onDone }: { onDone: (r: ImportResult) => void }) {
  const items = [
    { Icon: Chart, t: "GPA и его оценка", d: "средний балл и что он значит для твоих вузов" },
    { Icon: Target, t: "Оценки с разбивкой", d: "текущие, контрольные и итоговые по каждому предмету" },
    { Icon: Calendar, t: "Расписание", d: "на сегодня и на любой день — листай" },
    { Icon: Pen, t: "Домашние задания", d: "что задали и к какому дню" },
    { Icon: Warn, t: "Пропуски", d: "сколько и по каким предметам" },
  ];
  return (
    <section className="card space-y-5">
      <div>
        <h2 className="m-0 text-xl font-extrabold">Подключи электронный дневник</h2>
        <p className="mt-1 text-sm text-body">Дневник работает через eMaktab (школы) или EMIS (лицеи). Войди своим логином ученика — пароль используется один раз и не сохраняется.</p>
      </div>
      <SchoolConnect onDone={onDone} />
      <ul className="grid gap-2 sm:grid-cols-2">
        {items.map(({ Icon, t, d }) => (
          <li key={t} className="flex items-start gap-3 rounded-2xl bg-line-3 p-3">
            <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-primary-soft text-primary-ink"><Icon size={18} /></span>
            <span><b className="block text-sm">{t}</b><span className="text-sm text-muted">{d}</span></span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function DiaryView({ diary, onDone, programs }: { diary: Diary; onDone: (r: ImportResult) => void; programs: Parameters<typeof diaryInsights>[1] }) {
  const { profile } = useProfile();
  const s = profile ? gradesSummary(profile.grades, profileMajors(profile)) : null;
  const g100 = profile ? profileGpa100(profile) : null;
  const lab = g100 != null ? gpaLabel(g100) : null;
  const insights = useMemo(() => (profile ? diaryInsights(profile, programs, diary) : []), [profile, programs, diary]);
  const [refresh, setRefresh] = useState(false);
  const auto = useDiaryAutoRefresh();
  const today = todayIso();
  const onRefresh = async () => {
    // Автообновление включено — обновляем по сохранённой сессии; кончилась — просим войти.
    if (diary.auto && (await auto.refresh()) === "done") return;
    setRefresh(true);
  };
  const ago = Math.round((Date.now() - Date.parse(diary.fetchedAt)) / 60_000);
  const agoText = ago < 1 ? "только что" : ago < 60 ? `${ago} мин назад` : ago < 1440 ? `${Math.round(ago / 60)} ч назад` : new Date(diary.fetchedAt).toLocaleDateString("ru-RU", { day: "numeric", month: "long" });
  const graded = diary.subjects.filter((x) => x.grade != null).sort((a, b) => (b.grade as number) - (a.grade as number));
  const best = graded[0];
  const worst = graded.length > 1 ? graded[graded.length - 1] : null;
  const hwWeek = homeworkAhead(diary, today);
  const disconnect = () => {
    if (!confirm("Отключить дневник? Расписание и домашка исчезнут, оценки в профиле останутся.")) return;
    auto.disableAuto().finally(() => update(() => ({ diary: undefined })));
  };
  return (
    <section className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-4">
        <div className="card space-y-4">
          <div className="flex flex-wrap items-end gap-x-5 gap-y-2">
            <div>
              <div className="text-xs font-bold uppercase tracking-wide text-muted">GPA</div>
              <div className="mt-1 text-[44px] font-extrabold leading-none">{s ? fmtNum(s.average, 2) : "—"}<span className="text-lg text-muted"> из {s?.scale ?? 5}</span></div>
            </div>
            {lab && g100 != null && <div className={`gpa-${lab.tone} mb-1 rounded-full px-3 py-1 text-sm font-extrabold`}>{`${lab.label} · ≈ ${Math.round(g100)} по 100-балльной шкале`}</div>}
          </div>
          {lab && <p className="text-sm text-body first-letter:uppercase">{lab.hint}.</p>}
          <div className="grid grid-cols-2 gap-2.5">
            <Tile label="Сильнейший предмет" value={best ? grade1(best.grade) : "—"} sub={best?.subject} subIsName tone="good" />
            <Tile label="Подтянуть" value={worst ? grade1(worst.grade) : "—"} sub={worst?.subject} subIsName tone={worst && to100(worst.grade as number, 5) < 80 ? "warn" : undefined} />
            <Tile label="Пропуски" value={diary.absences ? String(diary.absences.total) : "—"} sub={diary.absences ? "за семестр" : "нет данных"} tone={diary.absences && diary.absences.total >= 10 ? "warn" : undefined} />
            <Tile label="Домашка на неделю" value={String(hwWeek)} sub="заданий на 7 дней" />
          </div>
          <div className="space-y-2 border-t border-line pt-3">
            {/* Каждая часть — своим узлом: период «2026/27 учебный год» переводится словарём целиком. */}
            <p className="text-xs text-muted">
              <span>{`Из ${SOURCE_NAME[diary.source]}`}</span>
              {diary.period && <> · <span>{diary.period}</span></>} · <span>обновлено</span> <span>{agoText}</span>
            </p>
            <p className={`text-xs font-semibold ${diary.auto ? "text-green" : "text-muted"}`} role="status">
              {auto.state === "refreshing" ? "Обновляем дневник…" : auto.state === "expired" ? `Сессия ${SOURCE_NAME[diary.source]} закончилась — войди снова, чтобы дневник обновлялся сам.` : auto.state === "error" ? "Не получилось обновить — попробуй позже." : diary.auto ? "Обновляется автоматически, когда открываешь сайт." : "Автообновление выключено — обновляй вручную."}
            </p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <button className="btn-secondary py-2 text-sm" disabled={auto.state === "refreshing"} onClick={onRefresh}>{auto.state === "refreshing" ? "Обновляем…" : "Обновить"}</button>
              {diary.auto && <button className="inline-flex min-h-9 items-center text-sm font-semibold text-muted underline" onClick={auto.disableAuto}>Выключить автообновление</button>}
              <button className="inline-flex min-h-9 items-center text-sm font-semibold text-muted underline" onClick={disconnect}>Отключить</button>
            </div>
          </div>
        </div>
        <DaySchedule diary={diary} />
        <Homework diary={diary} />
      </div>
      <div className="min-w-0 space-y-4">
        <Insights items={insights} />
        <Subjects subjects={diary.subjects} scale={s?.scale ?? 5} source={diary.source} />
        {diary.absences && <Absences absences={diary.absences} />}
      </div>
      {refresh && <SchoolLoginModal system={diary.source} onClose={() => setRefresh(false)} onDone={onDone} />}
    </section>
  );
}

/** subIsName — подпись это название предмета из дневника (не переводится). */
function Tile({ label, value, sub, subIsName, tone }: { label: string; value: string; sub?: string; subIsName?: boolean; tone?: "good" | "warn" }) {
  return (
    <div className={`rounded-2xl p-3 ${tone === "good" ? "bg-green-soft" : tone === "warn" ? "bg-orange-soft" : "bg-line-3"}`}>
      <div className="text-[11px] font-bold uppercase tracking-wide text-muted">{label}</div>
      <div className="mt-0.5 text-2xl font-extrabold leading-tight">{value}</div>
      {sub && <div className="truncate text-xs text-muted" translate={subIsName ? "no" : undefined} title={sub}>{sub}</div>}
    </div>
  );
}

function Insights({ items }: { items: ReturnType<typeof diaryInsights> }) {
  if (!items.length) return null;
  const tone = { good: "border-l-green", warn: "border-l-orange", bad: "border-l-red", info: "border-l-primary" } as const;
  return (
    <section className="card space-y-3" aria-labelledby="insT">
      <h2 id="insT" className="m-0 text-lg font-extrabold">Как это влияет на поступление</h2>
      {items.map((i) => (
        <div key={`${i.subject ?? ""}${i.title}`} className={`rounded-xl border-l-4 bg-line-3 px-4 py-3 ${tone[i.tone]}`}>
          {i.subject && <span className="block text-xs font-bold uppercase tracking-wide text-muted" translate="no">{i.subject}</span>}
          <b className="block text-[15px]">{i.title}</b>
          <p className="mt-0.5 text-sm text-body">{i.text.map((t, k) => <span key={k}>{k ? " " : ""}{t}</span>)}</p>
        </div>
      ))}
      <p className="text-xs text-muted">Считает код по твоему профилю и подбору: сила профиля из 100 и метки вузов. Это не шанс поступления.</p>
    </section>
  );
}

function DaySchedule({ diary }: { diary: Diary }) {
  const today = todayIso();
  const [date, setDate] = useState(today);
  const touch = useRef<number | null>(null);
  const { lessons, projected } = dayLessons(diary, date);
  const go = (n: number) => setDate((d) => shiftIso(d, n));
  return (
    <section className="card space-y-4" aria-labelledby="schT2"
      onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => { if (touch.current == null) return; const dx = e.changedTouches[0].clientX - touch.current; if (Math.abs(dx) > 60) go(dx < 0 ? 1 : -1); touch.current = null; }}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="schT2" className="m-0 text-lg font-extrabold">Расписание</h2>
        <div className="flex items-center gap-1.5">
          <button className="btn-secondary h-10 w-10 p-0" aria-label="Предыдущий день" onClick={() => go(-1)}><ChevronLeft size={18} /></button>
          <button className="btn-secondary h-10 px-3 text-sm" disabled={date === today} onClick={() => setDate(today)}>Сегодня</button>
          <button className="btn-secondary h-10 w-10 p-0" aria-label="Следующий день" onClick={() => go(1)}><ChevronRight size={18} /></button>
        </div>
      </div>
      <WeekStrip diary={diary} date={date} today={today} onPick={setDate} />
      <p className="text-sm font-semibold text-ink-2">{date === today ? "Сегодня, " : date === shiftIso(today, 1) ? "Завтра, " : ""}{fmtDay(date, { weekday: "long", day: "numeric", month: "long" })}</p>
      {projected && <p className="rounded-xl bg-line-3 px-3 py-2 text-xs text-muted">Обычное расписание этого дня недели. Темы и домашка появятся, когда обновишь дневник ближе к дате.</p>}
      {!lessons.length ? (
        <p className="text-sm text-muted">Уроков нет.</p>
      ) : (
        <ol className="space-y-2">
          {lessons.map((l, i) => (
            <li key={i} className={`flex gap-3 rounded-2xl border border-line p-3 ${l.absent ? "bg-red-soft" : ""}`}>
              <div className="w-[52px] flex-none text-center">
                <div className="text-sm font-extrabold">{l.start ?? (l.n ? `${l.n}` : "—")}</div>
                {l.end && <div className="text-xs text-muted">{l.end}</div>}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <b className="text-[15px]" translate="no">{l.subject}</b>
                  {l.kind && <span className="pill bg-line-3 text-muted" translate="no">{l.kind}</span>}
                  {l.absent && <span className="pill bg-red-soft text-red">пропуск</span>}
                  {l.marks.map((m, j) => <span key={j} className="rounded-lg bg-primary-soft px-2 py-0.5 text-sm font-extrabold text-primary-ink">{m}</span>)}
                </div>
                <p className="text-xs text-muted">{l.room ? `каб. ${l.room}` : ""}{l.room && l.topic ? " · " : ""}<span translate="no">{l.topic ?? ""}</span></p>
                {(l.homework || l.homeworkUrl) && (
                  <p className="mt-1 text-sm"><b>Д/з:</b> <span translate="no">{l.homework ?? ""}</span>{l.homeworkUrl && <> <a className="font-semibold text-primary underline" href={l.homeworkUrl} target="_blank" rel="noopener noreferrer">файл задания</a></>}</p>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
      <p className="text-xs text-muted sm:hidden">Листай влево и вправо, чтобы сменить день.</p>
    </section>
  );
}

/** Неделя выбранного дня: пн–сб, число уроков точками; сегодня обведено. */
function WeekStrip({ diary, date, today, onPick }: { diary: Diary; date: string; today: string; onPick: (d: string) => void }) {
  const [y, m, d] = date.split("-").map(Number);
  const wd = (new Date(y, m - 1, d).getDay() + 6) % 7;
  const monday = shiftIso(date, -wd);
  const days = Array.from({ length: 6 }, (_, i) => shiftIso(monday, i));
  return (
    <div className="grid grid-cols-6 gap-1.5" role="tablist" aria-label="Дни недели">
      {days.map((x) => {
        const n = dayLessons(diary, x).lessons.length;
        const on = x === date;
        return (
          <button key={x} role="tab" aria-selected={on} onClick={() => onPick(x)}
            className={`flex min-h-[56px] flex-col items-center justify-center rounded-xl border text-center ${on ? "border-primary bg-primary text-white" : x === today ? "border-primary bg-primary-soft text-primary-ink" : "border-line bg-surface"}`}>
            <span className={`text-[11px] font-bold uppercase ${on ? "" : "opacity-80"}`}>{fmtDay(x, { weekday: "short" })}</span>
            <span className="text-base font-extrabold leading-tight">{Number(x.slice(8))}</span>
            <span className="mt-0.5 flex h-1.5 gap-0.5">{Array.from({ length: Math.min(n, 6) }, (_, i) => <i key={i} className={`h-1.5 w-1.5 rounded-full ${on ? "bg-white" : "bg-primary"}`} />)}</span>
          </button>
        );
      })}
    </div>
  );
}

function Homework({ diary }: { diary: Diary }) {
  const [all, setAll] = useState(false);
  const full = upcomingHomework(diary, todayIso(), 40);
  const list = all ? full : full.slice(0, 6);
  return (
    <section className="card space-y-3" aria-labelledby="hwT">
      <h2 id="hwT" className="m-0 text-lg font-extrabold">Домашние задания</h2>
      {!list.length ? (
        <p className="text-sm text-muted">{diary.source === "emis" ? "Пока ничего не задано (в EMIS домашка приходит файлом к теме урока)." : "Пока ничего не задано."}</p>
      ) : (
        <ul className="space-y-2">
          {list.map((h, i) => (
            <li key={i} className="flex gap-3 rounded-2xl bg-line-3 p-3">
              <span className="w-[86px] flex-none text-xs font-bold uppercase text-muted">{fmtDay(h.date, { weekday: "short", day: "numeric", month: "short" })}</span>
              <span className="min-w-0 text-sm"><b translate="no">{h.subject}</b>{h.text && <> — <span translate="no">{h.text}</span></>}{h.url && <> <a className="font-semibold text-primary underline" href={h.url} target="_blank" rel="noopener noreferrer">файл задания</a></>}</span>
            </li>
          ))}
        </ul>
      )}
      {full.length > list.length && <button className="btn-secondary py-2 text-sm" onClick={() => setAll(true)}>{`Показать все (${full.length})`}</button>}
    </section>
  );
}

function Subjects({ subjects, scale, source }: { subjects: DiarySubject[]; scale: number; source: Diary["source"] }) {
  const [open, setOpen] = useState<string | null>(null);
  const sorted = [...subjects].sort((a, b) => (b.grade ?? 0) - (a.grade ?? 0));
  const color = (g: number | null) => (g == null ? "text-muted" : to100(g, scale as 5) >= 90 ? "text-green" : to100(g, scale as 5) >= 70 ? "text-ink" : "text-red");
  return (
    <section className="card space-y-3" aria-labelledby="subT">
      <h2 id="subT" className="m-0 text-lg font-extrabold">Оценки по предметам</h2>
      <ul className="divide-y divide-line">
        {sorted.map((x) => (
          <li key={x.subject}>
            <button className="flex w-full items-center justify-between gap-3 py-3 text-left" aria-expanded={open === x.subject} onClick={() => setOpen(open === x.subject ? null : x.subject)}>
              <span className="min-w-0">
                <b className="text-[15px]" translate="no">{x.subject}</b>
                {x.special && <span className="pill ml-2 bg-primary-soft text-primary-ink">спецпредмет</span>}
                {x.parts.length > 0 && <span className="block text-xs text-muted" translate="no">{x.parts.map((p) => `${p.name}: ${grade1(p.avg)}`).join(" · ")}</span>}
              </span>
              <span className={`flex-none text-xl font-extrabold ${color(x.grade)}`}>{grade1(x.grade)}</span>
            </button>
            {open === x.subject && (
              <div className="space-y-2 pb-3">
                {x.parts.map((p) => (
                  <div key={p.name}>
                    <div className="text-xs font-bold uppercase tracking-wide text-muted" translate="no">{p.name} · среднее {grade1(p.avg)}</div>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {p.marks.map((m, i) => (
                        <span key={i} title={fmtDay(m.date, { day: "numeric", month: "long" })} className="rounded-lg border border-line px-2 py-1 text-center text-sm font-bold">
                          {m.value}<span className="block text-[10px] font-normal text-muted">{fmtDay(m.date, { day: "numeric", month: "short" })}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
                {source === "emis" && x.semesterRating != null && <p className="text-xs text-muted">Рейтинг семестра в EMIS: {x.semesterRating}. Пока нет итогового контроля, он неполный — оценка выше считается по текущему и промежуточному контролю.</p>}
                {!x.parts.length && <p className="text-xs text-muted">Подробных отметок нет — только итог за период.</p>}
              </div>
            )}
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted">Оценки сохранены и в профиле: от них считаются GPA, сила профиля и подбор. Изменить вручную — в <Link href="/profile" className="font-semibold underline">профиле</Link>.</p>
    </section>
  );
}

function Absences({ absences }: { absences: NonNullable<Diary["absences"]> }) {
  const by = new Map<string, number>();
  for (const a of absences.items) by.set(a.subject, (by.get(a.subject) ?? 0) + 1);
  return (
    <section className="card space-y-3" aria-labelledby="absT">
      <div className="flex items-center justify-between gap-3">
        <h2 id="absT" className="m-0 text-lg font-extrabold">Пропуски</h2>
        <span className={`rounded-full px-3 py-1 text-sm font-extrabold ${absences.total >= 10 ? "bg-red-soft text-red" : absences.total ? "bg-orange-soft text-orange-ink-2" : "bg-green-soft text-green"}`}>
          {absences.total ? `${absences.total} за семестр` : <><Check size={14} className="inline" /> без пропусков</>}
        </span>
      </div>
      {absences.total > 0 && (
        <>
          <div className="flex flex-wrap gap-2" translate="no">
            {[...by].sort((a, b) => b[1] - a[1]).map(([k, v]) => <span key={k} className="rounded-full bg-line-3 px-3 py-1 text-sm">{k}: <b>{v}</b></span>)}
          </div>
          <p className="text-xs text-muted">Последние: {absences.items.slice(0, 6).map((a) => `${fmtDay(a.date, { day: "numeric", month: "short" })} — ${a.subject}`).join("; ")}</p>
        </>
      )}
    </section>
  );
}
