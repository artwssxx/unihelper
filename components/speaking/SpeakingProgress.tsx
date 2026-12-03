"use client";

import { useState } from "react";
import { ScoreBar } from "@/components/ScoreHero";
import { useStore } from "@/lib/clientStore";
import { fmtNum } from "@/lib/format";
import { cleanSpeaking, criteriaLine, SPEAKING_KEYS, SPEAKING_NAME, SPEAKING_SHORT, speakingSeries, speakingStats, type SpeakingAttempt, type SpeakingMetric } from "@/lib/speakingHistory";

// Динамика IELTS Speaking: последний и лучший результат, график итога и 4 критериев, список попыток.
// Только баллы из store.speaking — расшифровок и аудио в истории нет. Всё — примерная оценка.

const fmt = (b: number) => fmtNum(b);
const day = (iso: string) => new Date(iso).toLocaleDateString("ru-RU", { day: "numeric", month: "short" });
const signed = (d: number) => (d > 0 ? `+${fmt(d)}` : d < 0 ? `−${fmt(-d)}` : "0");
const METRICS: [SpeakingMetric, string][] = [["overall", "Итог"], ...SPEAKING_KEYS.map((k): [SpeakingMetric, string] => [k, SPEAKING_SHORT[k]])];

/** Карточка на странице Speaking: динамика, критерии и последние попытки. Пока попыток нет — ничего. */
export default function SpeakingProgress() {
  const store = useStore();
  const list = cleanSpeaking(store?.speaking);
  if (!list.length) return null;
  const st = speakingStats(list);
  return (
    <section id="progress" className="card scroll-mt-24 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="m-0 text-xl font-extrabold">Динамика Speaking</h2>
        <span className="pill bg-line-3 text-muted">примерная оценка</span>
      </div>
      <SpeakingTrend attempts={list} />

      <div className="grid gap-4 sm:grid-cols-2">
        {st.criteria.map((c) => (
          <ScoreBar
            key={c.key}
            label={<span translate="no">{c.name}</span>}
            value={c.last == null ? "—" : fmt(c.last)}
            share={c.last == null ? null : c.last / 9}
            note={c.last == null ? (c.key === "p" ? "Не оценивалось: ответы были напечатаны." : "Нет оценки.") : [c.best != null ? `лучший ≈ ${fmt(c.best)}` : null, c.delta != null ? `к прошлой ${signed(c.delta)}` : null].filter(Boolean).join(" · ")}
          />
        ))}
      </div>

      <div>
        <h3 className="m-0 text-base font-extrabold">Попытки</h3>
        <ul className="mt-2 divide-y divide-line-3 text-sm">
          {[...list].reverse().slice(0, 8).map((a) => (
            <li key={a.id} className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 py-2.5">
              <span className="min-w-0">
                <span className="block font-semibold">{day(a.finishedAt)} · <span translate="no">{a.topic || "IELTS Speaking"}</span></span>
                <span className="block text-xs text-muted" translate="no">{criteriaLine(a, fmt)}</span>
              </span>
              <span className="flex-none text-right">
                <b className="tabular-nums">{`≈ ${fmt(a.overall)}`}</b> <span className="text-muted tabular-nums">{`(${fmt(a.low)}–${fmt(a.high)})`}</span>
                <span className="block text-xs text-muted">{a.typed ? "текстом" : "голосом"} · {a.source === "ai" ? "ИИ" : "по правилам"}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
      <p className="text-xs text-muted">В истории — только баллы, без записей и текста ответов. Мок Speaking — тренировка: в силу профиля и требования вузов он не идёт.</p>
    </section>
  );
}

/** Последний результат, лучший, изменение и график: итог или один из 4 критериев (переключатель). */
export function SpeakingTrend({ attempts }: { attempts: SpeakingAttempt[] }) {
  const [metric, setMetric] = useState<SpeakingMetric>("overall");
  const st = speakingStats(attempts);
  if (!st.last) return null;
  const pts = speakingSeries(attempts, metric, 12);
  const name = metric === "overall" ? "Итог" : SPEAKING_NAME[metric];
  return (
    <div>
      <div className="text-[40px] font-extrabold leading-none tracking-tight tabular-nums">≈ {fmt(st.last.overall)}</div>
      <p className="mt-1.5 text-xs text-muted">{`Последняя попытка, ${day(st.last.finishedAt)}: диапазон ${fmt(st.last.low)}–${fmt(st.last.high)}. Примерная оценка, не официальный балл.`}</p>
      <dl className="mt-3 grid grid-cols-3 gap-2.5">
        <Tile label="Лучший" value={st.best ? `≈ ${fmt(st.best.overall)}` : "—"} />
        <Tile label="К прошлой" value={st.delta == null ? "—" : signed(st.delta)} />
        <Tile label="Попыток" value={String(st.count)} />
      </dl>

      <div className="tabs-row mt-4" role="radiogroup" aria-label="Что показать на графике">
        {METRICS.map(([m, label]) => (
          <button key={m} type="button" role="radio" aria-checked={metric === m} data-on={metric === m} title={m === "overall" ? undefined : SPEAKING_NAME[m]} className="chip min-h-9 whitespace-nowrap px-3.5 py-1.5 text-sm" onClick={() => setMetric(m)}>
            <span translate={m === "overall" ? undefined : "no"}>{label}</span>
          </button>
        ))}
      </div>
      {pts.length ? <Chart pts={pts} name={name} /> : <p className="mt-4 text-sm text-muted">{metric === "p" ? "Произношение не оценивалось: ответы были напечатаны." : "Нет оценок по этому критерию."}</p>}
    </div>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-2xl bg-line-3 px-3 py-2">
      <dt className="text-xs font-semibold text-muted">{label}</dt>
      <dd className="mt-0.5 font-extrabold tabular-nums">{value}</dd>
    </div>
  );
}

/** Линия по попыткам (равный шаг: в один день бывает несколько попыток), шкала band. */
function Chart({ pts, name }: { pts: { id: string; at: string; v: number }[]; name: string }) {
  const W = 520, H = 180, L = 28, R = 12, T = 12, B = 10;
  // Шкала — по данным с запасом в 1 band (не уже 4–8): на телефоне рост на 0,5 должен быть виден.
  const vs = pts.map((p) => p.v);
  const lo = Math.max(0, Math.min(4, Math.floor(Math.min(...vs)) - 1)), hi = Math.min(9, Math.max(8, Math.ceil(Math.max(...vs)) + 1));
  const x = (i: number) => (pts.length === 1 ? (L + W - R) / 2 : L + (i / (pts.length - 1)) * (W - L - R));
  const y = (v: number) => T + ((hi - v) / (hi - lo)) * (H - T - B);
  const ticks = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  return (
    <div className="mt-3">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`${name}: ${pts.map((p) => `${day(p.at)} ${fmt(p.v)}`).join(", ")}`}>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} style={{ stroke: "var(--line)" }} />
            <text x={L - 8} y={y(v) + 4} fontSize="12" textAnchor="end" style={{ fill: "var(--muted)" }}>{v}</text>
          </g>
        ))}
        {pts.length > 1 && <polyline fill="none" style={{ stroke: "var(--pri)" }} strokeWidth="2.5" strokeLinejoin="round" points={pts.map((p, i) => `${x(i)},${y(p.v)}`).join(" ")} />}
        {pts.map((p, i) => (
          <circle key={p.id} cx={x(i)} cy={y(p.v)} r={i === pts.length - 1 ? 6 : 4} style={{ fill: "var(--pri)" }}>
            <title>{`${day(p.at)}: ${fmt(p.v)}`}</title>
          </circle>
        ))}
      </svg>
      <div className={`mt-1 flex gap-3 text-xs text-muted ${pts.length > 1 ? "justify-between" : "justify-center"}`} aria-hidden>
        <span>{day(pts[0].at)}</span>
        {pts.length > 1 && <span>{day(pts[pts.length - 1].at)}</span>}
      </div>
    </div>
  );
}
