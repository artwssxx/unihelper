"use client";

import { ScoreBar } from "@/components/ScoreHero";
import { useStore } from "@/lib/clientStore";
import { fmtNum } from "@/lib/format";
import { KIND_LABEL } from "@/lib/interviewBank";
import { cleanInterview, INTERVIEW_SHORT, interviewSeries, interviewStats } from "@/lib/interviewHistory";

// Динамика симулятора интервью: последний и лучший итог, график, критерии и список попыток.
// Только баллы из store.interview — записей и текста ответов в истории нет.

const day = (iso: string) => new Date(iso).toLocaleDateString("ru-RU", { day: "numeric", month: "short", timeZone: "Asia/Tashkent" });
const signed = (d: number) => (d > 0 ? `+${fmtNum(d)}` : d < 0 ? `−${fmtNum(-d)}` : "0");

/** Карточка на странице интервью. Пока попыток нет — ничего. */
export default function InterviewProgress() {
  const store = useStore();
  const list = cleanInterview(store?.interview);
  if (!list.length) return null;
  const st = interviewStats(list);
  const pts = interviewSeries(list, 12);
  return (
    <section id="progress" className="card scroll-mt-24 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="m-0 text-xl font-extrabold">Динамика интервью</h2>
        <span className="pill bg-line-3 text-muted">тренировочная оценка</span>
      </div>
      <div>
        <div className="text-[40px] font-extrabold leading-none tracking-tight tabular-nums">{`${fmtNum(st.last!.overall)} из 5`}</div>
        <p className="mt-1.5 text-xs text-muted">{`Последняя попытка — ${day(st.last!.finishedAt)}`} · {KIND_LABEL[st.last!.kind]}</p>
        <dl className="mt-3 grid grid-cols-3 gap-2.5">
          <Tile label="Лучший" value={st.best ? fmtNum(st.best.overall) : "—"} />
          <Tile label="К прошлой" value={st.delta == null ? "—" : signed(st.delta)} />
          <Tile label="Попыток" value={String(st.count)} />
        </dl>
        {pts.length > 1 && <Chart pts={pts} />}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {st.criteria.map((c) => (
          <ScoreBar
            key={c.key}
            label={c.name}
            value={c.last == null ? "—" : `${fmtNum(c.last)} из 5`}
            share={c.last == null ? null : c.last / 5}
            note={c.last == null ? (c.key === "language" ? "Не оценивалось: интервью было не на английском." : "Нет оценки.") : [c.best != null ? `лучший ${fmtNum(c.best)}` : null, c.delta != null ? `к прошлой ${signed(c.delta)}` : null].filter(Boolean).join(" · ")}
          />
        ))}
      </div>

      <div>
        <h3 className="m-0 text-base font-extrabold">Попытки</h3>
        <ul className="mt-2 divide-y divide-line-3 text-sm">
          {[...list].reverse().slice(0, 8).map((a) => (
            <li key={a.id} className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 py-2.5">
              <span className="min-w-0">
                <span className="block font-semibold">{day(a.finishedAt)} · {KIND_LABEL[a.kind]}</span>
                <span className="block text-xs text-muted">{a.criteria.filter((c) => c.score != null).map((c) => `${INTERVIEW_SHORT[c.key]} ${fmtNum(c.score)}`).join(" · ")}</span>
              </span>
              <span className="flex-none text-right">
                <b className="tabular-nums">{`${fmtNum(a.overall)} из 5`}</b>
                <span className="block text-xs text-muted">{a.typed ? "текстом" : "голосом"} · {a.source === "ai" ? "ИИ" : "по правилам"}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
      <p className="text-xs text-muted">В истории — только баллы, без записей и текста ответов. Интервью — тренировка: в силу профиля и подбор вузов оно не идёт.</p>
    </section>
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

/** Линия итога по попыткам (равный шаг), шкала 1–5. */
function Chart({ pts }: { pts: { id: string; at: string; v: number }[] }) {
  const W = 520, H = 150, L = 24, R = 12, T = 12, B = 10;
  const x = (i: number) => L + (i / (pts.length - 1)) * (W - L - R);
  const y = (v: number) => T + ((5 - v) / 4) * (H - T - B);
  return (
    <div className="mt-4">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Итог интервью: ${pts.map((p) => `${day(p.at)} ${fmtNum(p.v)}`).join(", ")}`}>
        {[1, 2, 3, 4, 5].map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} style={{ stroke: "var(--line)" }} />
            <text x={L - 8} y={y(v) + 4} fontSize="12" textAnchor="end" style={{ fill: "var(--muted)" }}>{v}</text>
          </g>
        ))}
        <polyline fill="none" style={{ stroke: "var(--pri)" }} strokeWidth="2.5" strokeLinejoin="round" points={pts.map((p, i) => `${x(i)},${y(p.v)}`).join(" ")} />
        {pts.map((p, i) => (
          <circle key={p.id} cx={x(i)} cy={y(p.v)} r={i === pts.length - 1 ? 6 : 4} style={{ fill: "var(--pri)" }}>
            <title>{`${day(p.at)}: ${fmtNum(p.v)}`}</title>
          </circle>
        ))}
      </svg>
      <div className="mt-1 flex justify-between gap-3 text-xs text-muted" aria-hidden>
        <span>{day(pts[0].at)}</span>
        <span>{day(pts[pts.length - 1].at)}</span>
      </div>
    </div>
  );
}
