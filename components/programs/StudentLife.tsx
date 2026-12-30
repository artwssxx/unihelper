"use client";

import { useEffect, useState } from "react";
import * as I from "@/components/icons";
import { apiFetch } from "@/lib/auth";
import { countryName } from "@/lib/countries";
import { LIFE_SECTIONS, type LifeFact, type OfficialLife, type StudentLifeAi } from "@/lib/studentLife";
import type { UniRef } from "@/lib/uniProfile";

// «Студенческая жизнь» в карточке вуза: свёрнута, грузится по нажатию. Сначала официальные факты с источником,
// потом часть, собранная ИИ (без цифр, с пометкой «не проверено экспертом»). Официальное и ИИ не смешиваются.

type AiRes = { life: StudentLifeAi; cached: boolean; updatedAt: string };
const officialCache = new Map<string, Promise<OfficialLife | null>>();
const aiCache = new Map<string, Promise<AiRes | { error: string }>>();
const keyOf = (u: UniRef) => `${u.country}:${u.name}`;
const params = (u: UniRef, part: "official" | "ai") => new URLSearchParams({ name: u.name, country: u.country, part, ...(u.web ? { web: u.web } : {}) });

function loadOfficial(u: UniRef) {
  let p = officialCache.get(keyOf(u));
  if (!p) {
    p = apiFetch(`/api/universities/life?${params(u, "official")}`).then((r) => (r.ok ? (r.json() as Promise<OfficialLife>) : null)).catch(() => null);
    officialCache.set(keyOf(u), p);
    p.then((r) => !r && officialCache.delete(keyOf(u)));
  }
  return p;
}
function loadAi(u: UniRef) {
  let p = aiCache.get(keyOf(u));
  if (!p) {
    p = apiFetch(`/api/universities/life?${params(u, "ai")}`)
      .then(async (r) => (r.ok ? ((await r.json()) as AiRes) : { error: ((await r.json().catch(() => ({}))) as { error?: string }).error ?? "failed" }))
      .catch(() => ({ error: "failed" }));
    aiCache.set(keyOf(u), p);
    p.then((r) => "error" in r && aiCache.delete(keyOf(u)));
  }
  return p;
}

const ERR: Record<string, string> = {
  unknown: "Про студенческую жизнь в этом вузе у ИИ мало надёжных сведений. Загляни на сайт вуза — в разделы для иностранных студентов и общежитий.",
  login_required: "Войди, чтобы собрать описание студенческой жизни.",
  limit: "Сегодня ты уже собрал(а) много описаний вузов — новые соберём завтра. Уже собранные открываются как обычно.",
  ai_unavailable: "Не получилось собрать описание — ИИ сейчас перегружен. Попробуй через минуту.",
};

/** countryFacts = false — факты страны уже показаны рядом (список «Все вузы мира», блок «Поступление: страна»). */
export default function StudentLife({ uni, countryFacts = true }: { uni: UniRef; countryFacts?: boolean }) {
  const [open, setOpen] = useState(false);
  const [official, setOfficial] = useState<OfficialLife | null | undefined>(undefined);
  const [ai, setAi] = useState<AiRes | { error: string } | undefined>(undefined);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setOpen(false);
    setOfficial(undefined);
    setAi(undefined);
  }, [uni.name, uni.country]);

  useEffect(() => {
    if (!open) return;
    let off = false;
    loadOfficial(uni).then((r) => !off && setOfficial(r));
    loadAi(uni).then((r) => !off && setAi(r));
    return () => {
      off = true;
    };
  }, [open, uni.name, uni.country, attempt]); // eslint-disable-line react-hooks/exhaustive-deps

  const hasOfficial = Boolean(official && (official.uni.length || (countryFacts && official.country.length)));
  return (
    <section className="rounded-2xl border border-line" aria-label="Студенческая жизнь">
      <button className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="min-w-0 flex-1">
          <span className="block font-extrabold">Студенческая жизнь</span>
          <span className="block text-xs text-muted">Общежития, город, клубы, подработка, земляки</span>
        </span>
        {open ? <I.ChevronUp size={18} className="flex-none text-muted" /> : <I.ChevronDown size={18} className="flex-none text-muted" />}
      </button>
      {open && (
        <div className="space-y-5 border-t border-line-3 px-4 pb-4 pt-3">
          {official === undefined ? (
            <div className="h-16 animate-pulse rounded-xl bg-line-3" role="status" aria-label="Загружаем официальные данные" />
          ) : hasOfficial ? (
            <div className="space-y-4">
              {official!.uni.length > 0 && <FactBlock title="Официальные данные о вузе" facts={official!.uni} />}
              {countryFacts && official!.country.length > 0 && <FactBlock title={`${countryName(uni.country)}: жизнь и работа студентов`} facts={official!.country} />}
            </div>
          ) : (
            <p className="text-sm text-muted">Официальных данных о жизни студентов этого вуза у нас пока нет.</p>
          )}

          <div>
            <h3 className="mb-1.5 text-xs font-extrabold uppercase tracking-[0.14em] text-muted">Из открытых сведений</h3>
            {ai === undefined ? (
              <div className="space-y-2" role="status">
                <p className="text-sm text-muted">Собираем описание — до 30 секунд, один раз для всех учеников…</p>
                <div className="h-14 animate-pulse rounded-xl bg-line-3" />
              </div>
            ) : "error" in ai ? (
              <div className="space-y-2 text-sm">
                <p className="rounded-xl bg-orange-soft px-3 py-2 font-semibold text-orange-ink-2">{ERR[ai.error] ?? ERR.ai_unavailable}</p>
                {(ai.error === "ai_unavailable" || ai.error === "failed") && (
                  <button className="btn-secondary py-2 text-sm" onClick={() => { setAi(undefined); setAttempt((n) => n + 1); }}><I.Refresh size={16} /> Попробовать ещё раз</button>
                )}
              </div>
            ) : (
              <AiPart res={ai} />
            )}
          </div>
        </div>
      )}
    </section>
  );
}

/** Пояснения источника — только там, где без них цифру легко понять неверно (у числа студентов это методика подсчёта). */
const NOTE_KEYS = new Set(["dorm_share", "living_cost_month", "work_rights", "post_study_work"]);

function FactBlock({ title, facts }: { title: string; facts: LifeFact[] }) {
  return (
    <div>
      <h3 className="mb-1 text-xs font-extrabold uppercase tracking-[0.14em] text-muted">{title}</h3>
      <ul className="divide-y divide-line-3">
        {facts.map((f) => (
          <li key={f.key} className="py-2 text-sm">
            <div className="flex flex-wrap justify-between gap-x-4 gap-y-0.5">
              <span className="text-muted">{f.label}</span>
              <span className={`font-semibold ${f.value.length > 40 ? "w-full" : "text-right"}`} translate={f.key === "city" || f.value.length > 40 ? "no" : undefined}>{f.value}</span>
            </div>
            {f.note && NOTE_KEYS.has(f.key) && <p className="mt-0.5 text-xs text-muted">{f.note}</p>}
            <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-muted">
              <span translate="no">{f.source}</span>
              {f.asOf && <><span aria-hidden>·</span><span>{f.asOf}</span></>}
              {f.unverified && <><span aria-hidden>·</span><span>не проверено — сверь</span></>}
              {f.url && /^https?:\/\//.test(f.url) && (
                <a href={f.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-h-6 items-center gap-0.5 font-bold text-primary">
                  источник <I.External size={11} />
                </a>
              )}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AiPart({ res }: { res: AiRes }) {
  const l = res.life;
  return (
    <div className="space-y-4">
      <p className="rounded-xl bg-line-3 px-3 py-2 text-xs text-muted">
        {`Собрано ИИ ${new Date(res.updatedAt).toLocaleDateString("ru-RU")}, не проверено экспертом`}{l.confidence === "low" ? " · уверенность низкая" : ""}. Без цифр: суммы, часы и доли — только в официальных данных выше. Важное сверь на сайте вуза.
      </p>
      {LIFE_SECTIONS.map(({ key, title }) => {
        const v = l[key];
        if (!v || (Array.isArray(v) && !v.length)) return null;
        return (
          <div key={key}>
            <h4 className="text-sm font-extrabold">{title}</h4>
            {Array.isArray(v) ? (
              <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-body" translate="no">
                {v.map((x) => <li key={x}>{x.charAt(0).toUpperCase() + x.slice(1)}</li>)}
              </ul>
            ) : (
              <p className="mt-1 text-sm text-body" translate="no">{v}</p>
            )}
            {key === "community" && <p className="mt-1 text-xs text-muted">Проверь: спроси в офисе для иностранных студентов вуза или в чатах землячества.</p>}
          </div>
        );
      })}
    </div>
  );
}
