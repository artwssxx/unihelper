"use client";

import { useEffect, useRef, useState } from "react";
import type { EvalResult } from "@/lib/yuniEval";

// Админка → ИИ: «Проверить Юни». Контрольные вопросы (data/knowledge/eval.json) идут через тот же код, что чат,
// по 2 за запрос; итог — таблица «прошёл / не прошёл / почему».
type Item = { id: string; lang: "ru" | "uz" | "en"; kind: "fact" | "rule"; q: string; followUp: boolean };
type Row = EvalResult | { id: string; status: "busy" | "wait" };

const STATUS: Record<string, { label: string; cls: string }> = {
  pass: { label: "прошёл", cls: "bg-green-soft text-green" },
  fail: { label: "не прошёл", cls: "bg-red-soft text-red" },
  error: { label: "ошибка", cls: "bg-orange-soft text-orange-ink" },
  busy: { label: "проверяем…", cls: "bg-primary-soft text-primary-ink" },
  wait: { label: "в очереди", cls: "bg-line-3 text-muted" },
};
const PER_CALL = 2;

export default function YuniEval() {
  const [list, setList] = useState<{ updated: string; ai: boolean; questions: Item[] } | null>(null);
  const [lang, setLang] = useState<"" | Item["lang"]>("");
  const [kind, setKind] = useState<"" | Item["kind"]>("");
  const [rows, setRows] = useState<Record<string, Row>>({});
  const [running, setRunning] = useState(false);
  const stop = useRef(false);

  useEffect(() => {
    fetch("/api/admin/ai/eval", { cache: "no-store" }).then((r) => r.json()).then(setList).catch(() => setList({ updated: "", ai: false, questions: [] }));
  }, []);

  const picked = (list?.questions ?? []).filter((q) => (!lang || q.lang === lang) && (!kind || q.kind === kind));

  async function run() {
    stop.current = false;
    setRunning(true);
    setRows(Object.fromEntries(picked.map((q) => [q.id, { id: q.id, status: "wait" } as Row])));
    for (let i = 0; i < picked.length && !stop.current; i += PER_CALL) {
      const ids = picked.slice(i, i + PER_CALL).map((q) => q.id);
      setRows((x) => ({ ...x, ...Object.fromEntries(ids.map((id) => [id, { id, status: "busy" } as Row])) }));
      const res = await fetch("/api/admin/ai/eval", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ids }) })
        .then((r) => r.json() as Promise<{ results?: EvalResult[]; error?: string }>)
        .catch(() => ({ error: "нет связи" }) as { results?: EvalResult[]; error?: string });
      const byId = new Map((res.results ?? []).map((r) => [r.id, r]));
      setRows((x) => ({
        ...x,
        ...Object.fromEntries(
          ids.map((id) => {
            const q = picked.find((p) => p.id === id)!;
            return [id, byId.get(id) ?? ({ id, lang: q.lang, kind: q.kind, q: q.q, status: "error", reasons: [res.error === "ai_disabled" ? "ИИ не настроен" : `запрос не прошёл: ${res.error ?? "ошибка сервера"}`], words: 0, answer: "" } as EvalResult)];
          }),
        ),
      }));
    }
    setRunning(false);
  }

  const done = Object.values(rows).filter((r): r is EvalResult => r.status === "pass" || r.status === "fail" || r.status === "error");
  const n = (s: string) => done.filter((r) => r.status === s).length;
  const order = picked.filter((q) => rows[q.id]);

  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-xl font-extrabold">Проверить Юни</h2>
        <p className="mt-1 max-w-[760px] text-sm text-body">
          {list ? `${list.questions.length} контрольных вопросов` : "Контрольные вопросы"} (русский, узбекский, английский) по фактам базы знаний и правилам продукта:
          не пишет эссе за ученика, не называет модель, уточняет кампус, не даёт процентов шансов. Вопросы идут через тот же код, что чат
          (промпт, профиль, база знаний, фильтр ответа), и тратят лимит ИИ — примерно один запрос на вопрос. Файл — <code>data/knowledge/eval.json</code>
          {list?.updated ? ` (обновлён ${list.updated})` : ""}.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select className="input w-auto" value={lang} onChange={(e) => setLang(e.target.value as typeof lang)} aria-label="Язык" disabled={running}>
          <option value="">Все языки</option>
          <option value="ru">Русский</option>
          <option value="uz">Узбекский</option>
          <option value="en">Английский</option>
        </select>
        <select className="input w-auto" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} aria-label="Вид" disabled={running}>
          <option value="">Факты и правила</option>
          <option value="fact">Только факты</option>
          <option value="rule">Только правила</option>
        </select>
        {running ? (
          <button className="btn-secondary py-2 text-sm" onClick={() => (stop.current = true)}>Остановить</button>
        ) : (
          <button className="btn-primary py-2 text-sm" disabled={!list?.ai || !picked.length} onClick={run}>
            Проверить Юни{picked.length ? ` (${picked.length})` : ""}
          </button>
        )}
        {list && !list.ai && <span className="text-sm text-red">ИИ не настроен — проверять нечего.</span>}
      </div>
      {order.length > 0 && (
        <p className="text-sm font-semibold">
          Проверено {done.length} из {order.length}: <span className="text-green">прошли {n("pass")}</span> · <span className="text-red">не прошли {n("fail")}</span> · ошибки {n("error")}
        </p>
      )}
      {order.length > 0 && (
        <div className="card overflow-x-auto p-0">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="text-muted">
              <tr><th className="px-4 py-3">Вопрос</th><th className="px-4 py-3">Итог</th><th className="px-4 py-3">Почему</th></tr>
            </thead>
            <tbody>
              {order.map((q) => {
                const r = rows[q.id];
                const st = STATUS[r.status];
                const res = "answer" in r ? r : null;
                return (
                  <tr key={q.id} className="border-t border-line-3 align-top">
                    <td className="max-w-[360px] px-4 py-3">
                      <div className="text-xs text-muted">{q.id} · {q.lang} · {q.kind === "fact" ? "факт" : "правило"}{q.followUp ? " · уточнение" : ""}</div>
                      <div className="mt-0.5">{q.q}</div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span className={`pill ${st.cls}`}>{st.label}</span>
                      {res?.ms != null && <div className="mt-1 text-xs text-muted">{(res.ms / 1000).toFixed(1).replace(".", ",")} с · {res.words} сл.</div>}
                    </td>
                    <td className="px-4 py-3">
                      {res?.reasons.length ? <ul className="list-disc space-y-0.5 pl-4">{res.reasons.map((x, i) => <li key={i}>{x}</li>)}</ul> : res ? <span className="text-muted">все проверки пройдены</span> : null}
                      {res?.answer && (
                        <details className="mt-1">
                          <summary className="cursor-pointer text-xs font-semibold text-primary-ink">Ответ Юни</summary>
                          <p translate="no" className="mt-1 whitespace-pre-wrap text-xs text-body">{res.answer}</p>
                        </details>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
