"use client";

import Link from "next/link";
import { useState } from "react";
import FoxMascot from "@/components/brand/FoxMascot";
import * as I from "@/components/icons";
import { ScoreBar } from "@/components/ScoreHero";
import { track } from "@/lib/analytics";
import { apiFetch } from "@/lib/auth";
import {
  addMajor, careerSummary, careerTemplate, DIRECTION_LEVEL_RU, INTEREST_LEVEL_RU, interestLevel, makeMainMajor, RIASEC, RIASEC_INFO, withChosen,
  type CareerResult, type CareerState, type Direction,
} from "@/lib/career";
import { update } from "@/lib/clientStore";
import { t } from "@/lib/i18n/ru";
import { MAX_MAJORS, profileMajors } from "@/lib/profileConst";
import type { Major, Profile } from "@/lib/types";

const LEVEL_PILL: Record<Direction["level"], string> = { strong: "bg-green-soft text-green", possible: "bg-primary-soft text-primary-ink", weak: "bg-line-3 text-muted" };
const STRENGTH_PILL = { strong: "bg-green-soft text-green", ok: "bg-line-3 text-body", weak: "bg-orange-soft text-orange-ink-2" } as const;
const STRENGTH_RU = { strong: "сильная сторона", ok: "в порядке", weak: "стоит подтянуть" } as const;
/** Причины посчитаны строчными — для показа с заглавной. */
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Результат профориентации: код интересов, сильные стороны, направления с причинами и профессиями. Без процентов. */
export default function CareerResultView({ result: r, career, profile, onRestart }: {
  result: CareerResult;
  career: CareerState;
  profile: Profile;
  onRestart: () => void;
}) {
  const [more, setMore] = useState(false);
  const top = r.directions.slice(0, 3);
  const rest = r.directions.slice(3);
  return (
    <div className="space-y-6">
      <section className="card">
        <p className="lbl">ТВОЙ КОД ИНТЕРЕСОВ</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {r.types.slice(0, 3).map((x, i) => (
            <div key={x} className={`rounded-2xl border p-4 ${i === 0 ? "border-primary bg-primary-soft" : "border-line"}`}>
              <div className="flex items-baseline gap-2">
                <b className="text-3xl font-extrabold tabular-nums" translate="no">{x}</b>
                <span className="font-extrabold">{RIASEC_INFO[x].name}</span>
              </div>
              <p className="mt-1.5 text-sm text-body">{RIASEC_INFO[x].about}</p>
            </div>
          ))}
        </div>
        {r.flat && (
          <p className="mt-4 rounded-xl bg-orange-soft px-3 py-2 text-sm font-semibold text-orange-ink-2">
            Интересы пока почти ровные — ни один тип заметно не выделяется. Так бывает: попробуй разные занятия и пройди тест снова через пару месяцев.
          </p>
        )}
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {RIASEC.map((x) => (
            <ScoreBar key={x} label={<><span translate="no">{x}</span> · {RIASEC_INFO[x].name}</>} value={INTEREST_LEVEL_RU[interestLevel(r.scores[x])]} share={r.scores[x] / 100} />
          ))}
        </div>
      </section>

      <Explanation result={r} career={career} />

      <section className="card">
        <h2 className="m-0 text-xl font-extrabold">Сильные стороны</h2>
        <p className="mt-1 text-sm text-muted">Из того, что уже есть в аккаунте: оценки по предметам, SAT и IELTS (официальные и моки).</p>
        {r.strengths.length ? (
          <ul className="mt-3 divide-y divide-line-3">
            {r.strengths.map((s) => (
              <li key={s.skill} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div className="min-w-0">
                  <div className="font-bold">{s.label}</div>
                  <div className="text-xs text-muted">{s.evidence.join(" · ")}</div>
                </div>
                <span className={`pill ${STRENGTH_PILL[s.level]}`}>{STRENGTH_RU[s.level]}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-body">Оценок и результатов тестов пока нет — направления посчитаны только по интересам.</p>
        )}
        {(r.missing.includes("grades") || r.missing.includes("tests")) && (
          <div className="mt-3 flex flex-wrap gap-2">
            {r.missing.includes("grades") && <Link href="/profile" className="btn-secondary py-2 text-sm">Добавить оценки</Link>}
            {r.missing.includes("tests") && <Link href="/mocks" className="btn-secondary py-2 text-sm">Пройти мок</Link>}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="m-0 text-xl font-extrabold">Направления для тебя</h2>
        <p className="text-sm text-muted">Порядок считает код: интересы, профильные предметы и опыт. Причины — под каждым направлением.</p>
        {top.map((d, i) => <DirectionCard key={d.major} d={d} first={i === 0} profile={profile} career={career} />)}
        {rest.length > 0 && (
          <div className="card p-4 sm:p-5">
            <button className="flex min-h-10 w-full items-center justify-between gap-3 text-left font-extrabold" aria-expanded={more} onClick={() => setMore(!more)}>
              {`Другие направления: ${rest.length}`}
              {more ? <I.ChevronUp size={18} /> : <I.ChevronDown size={18} />}
            </button>
            {more && <div className="mt-3 space-y-3">{rest.map((d) => <DirectionCard key={d.major} d={d} profile={profile} career={career} compact />)}</div>}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-line p-4 text-sm text-body">
        <b>Это ориентир, а не вердикт.</b> Тест показывает, что тебе интересно сейчас, — интересы меняются. Проверь направление делом: олимпиадой, кружком,
        своим проектом. Выбор и подбор вузов всегда можно поменять в профиле.
        <div className="mt-3">
          <button className="btn-secondary py-2 text-sm" onClick={onRestart}><I.Refresh size={16} /> Пройти тест заново</button>
        </div>
      </section>
    </div>
  );
}

/** Объяснение: сразу — по шаблону (без ИИ), по кнопке — личное от Юни. */
function Explanation({ result: r, career }: { result: CareerResult; career: CareerState }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const saved = career.explanation?.code === r.code && career.explanation.source === "ai" ? career.explanation : null;
  const ask = async () => {
    setBusy(true);
    setNote(null);
    try {
      const res = await apiFetch("/api/ai/career", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ summary: careerSummary(r) }) });
      const j = (await res.json().catch(() => ({}))) as { source?: "ai" | "rules"; text?: string; limited?: boolean };
      if (j.source === "ai" && j.text) {
        const text = j.text;
        update((s) => ({ career: { ...(s.career ?? career), explanation: { text, source: "ai", code: r.code, at: new Date().toISOString() }, updatedAt: new Date().toISOString() } }));
        track("career_test", { kind: "explain", ai: true });
      } else setNote(j.limited ? "Юни уже объяснял результат 5 раз сегодня — ниже объяснение по шаблону." : "Юни сейчас недоступен — ниже объяснение по шаблону.");
    } catch {
      setNote("Не получилось связаться с Юни — ниже объяснение по шаблону.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="card">
      <div className="flex items-center gap-3">
        <FoxMascot variant="solo" className="-my-1 h-auto w-[52px] flex-none" />
        <h2 className="m-0 text-xl font-extrabold">Что это значит</h2>
      </div>
      <p className="mt-3 text-body" translate={saved ? "no" : undefined}>{saved ? saved.text : careerTemplate(r)}</p>
      <p className="mt-2 text-xs text-muted">{saved ? "Объяснил Юни (ИИ) по итогам, которые посчитал код." : "Объяснение по шаблону: итоги посчитал код."}</p>
      {note && <p className="mt-2 text-xs font-semibold text-orange-ink-2">{note}</p>}
      {!saved && (
        <button className="btn-secondary mt-3 py-2 text-sm" disabled={busy} onClick={ask}>
          <I.Spark size={16} /> {busy ? "Юни думает…" : "Попросить Юни объяснить"}
        </button>
      )}
    </section>
  );
}

function DirectionCard({ d, first = false, compact = false, profile, career }: { d: Direction; first?: boolean; compact?: boolean; profile: Profile; career: CareerState }) {
  const [done, setDone] = useState<string | null>(null);
  const chosen = profileMajors(profile);
  const isMain = profile.major === d.major;
  const inList = chosen.includes(d.major);
  const canAdd = !inList && chosen.length < MAX_MAJORS;

  const save = (patch: Pick<Profile, "major" | "majors">, kind: "main" | "add", msg: string) => {
    update((s) => (s.profile ? { profile: { ...s.profile, ...patch }, career: withChosen(s.career ?? career, d.major as Major) } : {}));
    track("career_test", { kind, major: d.major });
    setDone(msg);
  };
  const makeMain = () => {
    const { patch, dropped } = makeMainMajor(profile, d.major);
    if (dropped && !window.confirm(`Направлений уже ${MAX_MAJORS}. «${t.majors[dropped]}» уберём из профиля, чтобы освободить место. Продолжить?`)) return;
    save(patch, "main", "Теперь это основное направление — подбор вузов и план пересчитаны.");
  };
  const add = () => {
    const patch = addMajor(profile, d.major);
    if (patch) save(patch, "add", "Добавили в направления — подбор покажет и эти программы.");
  };

  return (
    <article className={`card ${compact ? "p-4 sm:p-5" : ""} ${first ? "ring-2 ring-primary-soft-2" : ""}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="m-0 text-lg font-extrabold">{d.label}</h3>
        <div className="flex flex-wrap gap-1.5">
          {isMain ? <span className="pill bg-primary text-white">основное</span> : inList ? <span className="pill bg-primary-soft text-primary-ink">в профиле</span> : null}
          <span className={`pill ${LEVEL_PILL[d.level]}`}>{DIRECTION_LEVEL_RU[d.level]}</span>
        </div>
      </div>
      <p className="mt-2 font-semibold">{cap(d.reasons[0])}</p>
      {d.reasons.length > 1 && (
        <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-body">
          {d.reasons.slice(1).map((x) => <li key={x}>{cap(x)}</li>)}
        </ul>
      )}
      {d.cautions.map((c) => (
        <p key={c} className="mt-2 flex gap-1.5 text-sm font-semibold text-orange-ink-2"><I.Warn size={16} className="mt-0.5 flex-none" />{c}</p>
      ))}

      <h4 className="lbl mt-4">ПРОФЕССИИ</h4>
      <ul className="mt-1.5 flex flex-wrap gap-1.5">
        {d.professions.map((p) => <li key={p.name} className="rounded-lg bg-line-3 px-2.5 py-1.5 text-sm">{p.name}</li>)}
      </ul>

      {!compact && (
        <>
          <h4 className="lbl mt-4">ЧТО ПОПРОБОВАТЬ</h4>
          <ul className="mt-1 divide-y divide-line-3">
            {d.tries.map((x) => (
              <li key={x.title}>
                <Link href={x.href} className="group flex min-h-11 items-center gap-3 py-2">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold group-hover:text-primary">{x.title}</span>
                    <span className="block text-xs text-muted">{x.text}</span>
                  </span>
                  <I.ChevronRight size={16} className="flex-none text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}

      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        {!isMain && <button className="btn-primary py-2.5 text-sm" onClick={makeMain}>Сделать основным направлением</button>}
        {canAdd && <button className="btn-secondary py-2.5 text-sm" onClick={add}>Добавить направлением</button>}
        <Link href={`/programs?major=${d.major}`} className="btn-secondary py-2.5 text-sm">Программы по направлению</Link>
      </div>
      {!isMain && !inList && !canAdd && <p className="mt-2 text-xs text-muted">{`Выбрано уже ${MAX_MAJORS} направления — лишнее можно убрать в профиле.`}</p>}
      {done && <p className="mt-2 text-sm font-bold text-green" role="status">{done}</p>}
    </article>
  );
}
