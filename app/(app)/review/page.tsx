"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { apiFetch } from "@/lib/auth";
import { track } from "@/lib/analytics";
import { refHref, reviewInput, SECTION_RU, sectionScores, type AppReview } from "@/lib/appReview";
import { update } from "@/lib/clientStore";
import { matchPrograms } from "@/lib/scoring/match";
import { scoreProfile } from "@/lib/scoring/strength";
import { useContent } from "@/lib/useContent";
import { useProfile } from "@/lib/useProfile";

const REF_LABEL = (ref: string, names: Map<string, string>) => names.get(ref) ?? (ref === "grades" ? "оценки" : ref === "tests" ? "тесты" : ref === "profile" ? "анкета" : ref);

/** Разбор всей заявки: оценки разделов считает код, ИИ пишет сводку глазами одного читателя приёмной комиссии. */
export default function ReviewPage() {
  const { profile, store } = useProfile();
  const { programs: PROGRAMS } = useContent();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [limited, setLimited] = useState(false);

  const data = useMemo(() => {
    if (!profile || !store) return null;
    const strength = scoreProfile(profile);
    const items = store.activities ?? [];
    const essays = store.essayDocs ?? [];
    const match = matchPrograms(profile, [...PROGRAMS, ...(store.customUnis ?? [])]);
    const all = [...match.abroad, ...match.local];
    const mine = (store.myPrograms ?? []).map((id) => all.find((i) => i.program.id === id)).filter(Boolean) as typeof all;
    const sections = sectionScores(profile, strength, items, essays, mine);
    const input = reviewInput(profile, sections, items, essays, mine);
    const names = new Map<string, string>([
      ...items.map((i) => [`item:${i.id}`, i.title] as [string, string]),
      ...essays.map((e) => [`essay:${e.id}`, e.title] as [string, string]),
      ...mine.map((m) => [`entry:${m.program.id}`, m.program.university] as [string, string]),
    ]);
    return { sections, input, names, counts: { items: items.length, essays: essays.length, mine: mine.length } };
  }, [profile, store, PROGRAMS]);
  const review = store?.appReview as AppReview | undefined;

  async function run() {
    if (!data) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await apiFetch("/api/ai/review", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: data.input.text, refs: data.input.refs, sections: data.sections }) });
      const j = (await r.json().catch(() => ({}))) as { review?: AppReview; limited?: boolean };
      if (!r.ok || !j.review) throw new Error();
      setLimited(Boolean(j.limited));
      update(() => ({ appReview: j.review }));
      track("app_review", { source: j.review.source });
    } catch {
      setErr("Не получилось сделать разбор. Попробуй через минуту.");
    } finally {
      setBusy(false);
    }
  }

  if (!profile || !data) return <div className="card h-64 animate-pulse" aria-busy />;
  const shown = review?.sections ?? data.sections;

  return (
    <div className="space-y-6">
      <section>
        <div className="eyebrow">РАЗБОР ЗАЯВКИ</div>
        <h1 className="mt-3 text-[28px] font-extrabold leading-tight tracking-tight sm:text-[42px]">Заявка глазами читателя</h1>
        <p className="mt-2 max-w-[720px] text-body">Учёба, тесты, активности, эссе и список вузов вместе: что уже сильное, где риски и что сделать первым. Оценки разделов считает код по твоим данным, ИИ пишет сводку как один читатель приёмной комиссии. Это не шанс поступления.</p>
      </section>

      <section className="card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="m-0 text-lg font-extrabold">Разделы</h2>
          <button className="btn-primary" disabled={busy} onClick={run}>{busy ? "Читаем заявку… до 40 с" : review ? "Обновить разбор" : "Сделать разбор"}</button>
        </div>
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((s) => (
            <li key={s.section} className="rounded-2xl border border-line p-3">
              <div className="flex items-center justify-between gap-2">
                <Link href={SECTION_RU[s.section].href} className="font-bold hover:text-primary">{SECTION_RU[s.section].name}</Link>
                <b className="tabular-nums">{s.score == null ? "—" : `${s.score}/10`}</b>
              </div>
              <div className="mt-1.5 h-[6px] rounded-full bg-line-2"><div className={`h-[6px] rounded-full ${s.score == null ? "" : s.score >= 7 ? "bg-green" : s.score >= 4 ? "bg-primary" : "bg-orange"}`} style={{ width: `${(s.score ?? 0) * 10}%` }} /></div>
              <p className="mt-1.5 text-xs text-muted">{s.note || "нет данных"}</p>
            </li>
          ))}
        </ul>
        {data.counts.essays > 0 && data.sections.find((x) => x.section === "essays")?.score == null && (
          <p className="text-sm text-body">Эссе есть, но ещё не проверено — <Link className="font-bold text-primary" href="/essays">проверь эссе</Link>, и раздел «Эссе» получит оценку.</p>
        )}
        {(data.counts.items === 0 || data.counts.essays === 0 || data.counts.mine === 0) && (
          <p className="text-sm text-body">
            Разбор точнее, когда заполнено всё:{" "}
            {data.counts.items === 0 && <Link className="font-bold text-primary" href="/activities">активности и награды</Link>}
            {data.counts.items === 0 && (data.counts.essays === 0 || data.counts.mine === 0) && ", "}
            {data.counts.essays === 0 && <Link className="font-bold text-primary" href="/essays">эссе</Link>}
            {data.counts.essays === 0 && data.counts.mine === 0 && ", "}
            {data.counts.mine === 0 && <Link className="font-bold text-primary" href="/programs">мой список вузов</Link>}.
          </p>
        )}
        {err && <p className="text-sm font-semibold text-red">{err}</p>}
        {limited && <p className="text-xs text-orange-ink">Лимит разборов на сегодня исчерпан — показана сводка по оценкам разделов.</p>}
      </section>

      {review && (
        <>
          <section className="card space-y-2">
            {review.source === "rules" && <p className="text-xs text-muted">ИИ сейчас недоступен — сводка по оценкам разделов.</p>}
            <p className="text-xl font-extrabold leading-snug" translate="no">{review.headline}</p>
            {review.spike && <p className="text-sm text-body"><b>Главная линия заявки: </b><span translate="no">{review.spike}</span></p>}
            <p className="text-xs text-muted">Разбор от {new Date(review.at).toLocaleString("ru-RU", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}. Данные с тех пор могли измениться.</p>
          </section>

          {review.actions.length > 0 && (
            <section className="card">
              <h2 className="m-0 text-lg font-extrabold">Что сделать</h2>
              <ol className="mt-3 space-y-2.5">
                {review.actions.map((a, i) => (
                  <li key={i} className="flex gap-3">
                    <span className={`flex h-7 w-7 flex-none items-center justify-center rounded-full text-sm font-extrabold ${a.priority === 1 ? "bg-orange-soft text-orange-ink" : "bg-line-3 text-ink-2"}`}>{i + 1}</span>
                    <div className="min-w-0">
                      <b className="block text-[15px]" translate="no">{a.title}</b>
                      <span className="text-xs text-muted"><Link href={SECTION_RU[a.section].href} className="font-bold hover:text-primary">{SECTION_RU[a.section].name}</Link>{a.priority === 1 ? " · срочно" : ""}</span>
                      {a.why && <p className="mt-0.5 text-sm text-body" translate="no">{a.why}</p>}
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            {([["strengths", "Сильные стороны", "text-green"], ["risks", "Риски", "text-red"]] as const).map(([k, title, tone]) => (
              <section key={k} className="card">
                <h2 className={`m-0 text-lg font-extrabold ${tone}`}>{title}</h2>
                {!review[k].length ? <p className="mt-2 text-sm text-muted">Нет.</p> : (
                  <ul className="mt-3 space-y-3">
                    {review[k].map((p, i) => (
                      <li key={i} className="text-sm">
                        <span className="text-xs font-bold text-muted">{SECTION_RU[p.section].name}</span>
                        <p className="text-body" translate="no">{p.text}</p>
                        {p.evidence.length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            {p.evidence.map((r) => <Link key={r} href={refHref(r)} className="pill bg-line-3 text-ink-2 hover:text-primary" translate="no">{REF_LABEL(r, data.names)}</Link>)}
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>

          {Object.keys(review.views).length > 0 && (
            <section className="card">
              <h2 className="m-0 text-lg font-extrabold">Как может прочитать один читатель</h2>
              <dl className="mt-3 space-y-2.5">
                {Object.entries(review.views).map(([s, v]) => (
                  <div key={s}>
                    <dt className="text-sm font-bold">{SECTION_RU[s as keyof typeof SECTION_RU].name}</dt>
                    <dd className="text-sm text-body" translate="no">{v}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 text-xs text-muted">Читатели в разных вузах смотрят по-разному. Это взгляд одного возможного читателя, а не решение комиссии.</p>
            </section>
          )}
        </>
      )}
    </div>
  );
}
